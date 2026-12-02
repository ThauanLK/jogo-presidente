import { Injectable } from '@nestjs/common';
import { apiError } from '../../../errors';
import type { Prisma } from '../../../generated/prisma/client';
import { dateKey } from '../../../persistence/save-access';
import { yearEnd } from '../../club/player-contracts';
import { addDays } from '../../competitions/league';
import type { EventsService } from '../../events/events.module';

const sponsors = [
  { key: 'horizonte', name: 'Cooperativa Horizonte', monthlyCents: 2_400_000n },
  { key: 'vertice', name: 'Vértice Energia', monthlyCents: 3_000_000n },
];

export const membershipPlans = ['popular', 'standard', 'premium'] as const;
type MembershipPlan = typeof membershipPlans[number];
const programs: Record<MembershipPlan, { label: string; fee: bigint; expense: bigint; growth: number }> = {
  popular: { label: 'Popular', fee: 1_500n, expense: 300n, growth: 2.5 },
  standard: { label: 'Tradicional', fee: 3_000n, expense: 600n, growth: 1.5 },
  premium: { label: 'Premium', fee: 5_000n, expense: 1_400n, growth: 1 },
};

async function rating(tx: Prisma.TransactionClient, saveId: string, clubId: string, group: string) {
  return (await tx.stakeholderStanding.findUnique({ where: { saveId_clubId_group: { saveId, clubId, group } } }))?.rating ?? 50;
}

@Injectable()
export class CommercialService {
  async view(tx: Prisma.TransactionClient, saveId: string, clubId: string, gameDate: Date) {
    const key = { saveId, clubId };
    const [agreements, program] = await Promise.all([
      tx.sponsorshipAgreement.findMany({ where: key, orderBy: [{ startsOn: 'desc' }, { id: 'asc' }] }),
      tx.supporterProgram.findUnique({
        where: { saveId_clubId: key }, include: { history: { orderBy: { month: 'desc' } } },
      }),
    ]);
    const active = agreements.find(({ status }) => status === 'active');
    return {
      sponsor: active ? {
        name: active.sponsorName, monthlyCents: active.monthlyCents.toString(), endsOn: dateKey(active.endsOn!),
        canRenew: active.endsOn! <= addDays(gameDate, 60),
      } : null,
      offers: active ? [] : sponsors.map(({ key, name, monthlyCents }) => {
        const draft = agreements.find((item) => item.sponsorKey === key && item.season === gameDate.getUTCFullYear() && item.status === 'negotiated');
        return { key, name, monthlyCents: (draft?.monthlyCents ?? monthlyCents).toString(), negotiated: Boolean(draft) };
      }),
      sponsorshipHistory: agreements.flatMap(({ id, status, sponsorName, monthlyCents, startsOn, endsOn, closedOn }) =>
        startsOn && endsOn ? [{ id, status, name: sponsorName, monthlyCents: monthlyCents.toString(),
          startsOn: dateKey(startsOn), endsOn: dateKey(endsOn), closedOn: closedOn ? dateKey(closedOn) : null }] : []),
      plan: program?.plan ?? null, members: program?.members ?? 0,
      plans: membershipPlans.map((key) => ({ key, name: programs[key].label, feeCents: programs[key].fee.toString() })),
      membershipHistory: (program?.history ?? []).map(({ month, plan, members, revenueCents, expenseCents }) => ({
        month: dateKey(month), plan, members, revenueCents: revenueCents.toString(), expenseCents: expenseCents.toString(),
      })),
    };
  }

  async decideSponsor(tx: Prisma.TransactionClient, saveId: string, clubId: string, gameDate: Date, choice: string) {
    const key = { saveId, clubId };
    const active = await tx.sponsorshipAgreement.findFirst({ where: { ...key, status: 'active' } });
    if (choice === 'renew') {
      if (!active?.endsOn || active.endsOn > addDays(gameDate, 60) || active.endsOn < gameDate) {
        throw apiError(422, 'SPONSOR_RENEWAL_UNAVAILABLE', 'A renovação de patrocínio abre nos 60 dias anteriores ao vencimento.');
      }
      const endsOn = yearEnd(active.endsOn, 1);
      const sponsorRating = await rating(tx, saveId, clubId, 'Patrocinadores');
      const monthlyCents = active.monthlyCents * BigInt(sponsorRating >= 65 ? 108 : 103) / 100n;
      await tx.sponsorshipAgreement.update({ where: { id: active.id }, data: { status: 'renewed', closedOn: gameDate } });
      const { sponsorKey, sponsorName } = active;
      await tx.sponsorshipAgreement.create({ data: {
        ...key, sponsorKey, sponsorName, season: endsOn.getUTCFullYear(), status: 'active', startsOn: gameDate, endsOn, monthlyCents,
      } });
      return `Patrocínio com ${sponsorName} renovado até dezembro de ${endsOn.getUTCFullYear()}.`;
    }
    const [operation, sponsorKey] = choice.split(':');
    const offer = sponsors.find(({ key }) => key === sponsorKey);
    if (!offer || !['negotiate', 'sign'].includes(operation) || choice !== `${operation}:${sponsorKey}`) {
      throw apiError(400, 'INVALID_SPONSOR_OFFER', 'Escolha uma proposta de patrocínio válida.');
    }
    if (active) throw apiError(422, 'SPONSOR_ALREADY_ACTIVE', 'Já existe um patrocínio principal vigente.');
    const season = gameDate.getUTCFullYear();
    const draft = await tx.sponsorshipAgreement.findFirst({ where: { ...key, season, sponsorKey, status: 'negotiated' } });
    if (operation === 'negotiate') {
      if (draft) throw apiError(422, 'SPONSOR_ALREADY_NEGOTIATED', 'A contraproposta deste patrocinador já está disponível.');
      const sponsorRating = await rating(tx, saveId, clubId, 'Patrocinadores');
      await tx.sponsorshipAgreement.create({ data: {
        ...key, sponsorKey, season, sponsorName: offer.name, status: 'negotiated',
        monthlyCents: offer.monthlyCents * BigInt(sponsorRating >= 65 ? 110 : 105) / 100n,
      } });
      return `A contraproposta de ${offer.name} está disponível em Finanças.`;
    }

    const term = { startsOn: gameDate, endsOn: yearEnd(gameDate), status: 'active' };
    if (draft) await tx.sponsorshipAgreement.update({ where: { id: draft.id }, data: term });
    else await tx.sponsorshipAgreement.create({
      data: { ...key, ...term, season, sponsorKey, sponsorName: offer.name, monthlyCents: offer.monthlyCents },
    });
    return `O clube assinou com ${offer.name}. Os repasses ocorrem no primeiro dia de cada mês de vigência.`;
  }

  async decideMembership(tx: Prisma.TransactionClient, saveId: string, clubId: string, plan: string) {
    if (!membershipPlans.some((choice) => choice === plan)) {
      throw apiError(400, 'INVALID_MEMBERSHIP_PLAN', 'Escolha um plano de sócio-torcedor válido.');
    }
    const key = { saveId, clubId };
    const existing = await tx.supporterProgram.findUnique({ where: { saveId_clubId: key } });
    if (existing?.plan === plan) throw apiError(422, 'MEMBERSHIP_PLAN_UNCHANGED', 'Este plano já está ativo.');
    const members = existing?.members ?? Math.max(0, (await rating(tx, saveId, clubId, 'Torcida')) * 4);
    await tx.supporterProgram.upsert({ where: { saveId_clubId: key }, create: { ...key, plan, members }, update: { plan } });
    return `O programa de sócio-torcedor adotou o plano ${programs[plan as MembershipPlan].label}.`;
  }

  async processDay(tx: Prisma.TransactionClient, saveId: string, clubId: string, gameDate: Date): Promise<Parameters<EventsService['recordDay']>[3]> {
    if (gameDate.getUTCDate() !== 1) return [];
    const key = { saveId, clubId };
    const [active, program] = await Promise.all([
      tx.sponsorshipAgreement.findFirst({ where: { ...key, status: 'active' } }),
      tx.supporterProgram.findUnique({ where: { saveId_clubId: key } }),
    ]);
    const notes: Parameters<EventsService['recordDay']>[3] = [];
    const month = dateKey(gameDate).slice(0, 7);
    if (active?.endsOn && active.endsOn < gameDate) {
      await tx.sponsorshipAgreement.update({ where: { id: active.id }, data: { status: 'expired', closedOn: gameDate } });
      notes.push({ type: 'sponsors.expired', title: 'Patrocínio encerrado', message: `O contrato com ${active.sponsorName} terminou. Há propostas em Finanças.` });
    } else if (active) {
      await tx.ledgerEntry.create({ data: {
        ...key, gameDate, source: `sponsor:${month}`, description: `Patrocínio · ${active.sponsorName}`, amountCents: active.monthlyCents,
      } });
    }
    if (program) {
      const plan = programs[program.plan as MembershipPlan];
      const supporters = await rating(tx, saveId, clubId, 'Torcida');
      const members = Math.max(0, Math.min(50_000, program.members + Math.round((supporters - 48) * plan.growth)));
      const revenueCents = BigInt(members) * plan.fee;
      const expenseCents = BigInt(members) * plan.expense;
      await tx.supporterProgram.update({ where: { saveId_clubId: key }, data: { members } });
      await tx.supporterProgramMonth.create({ data: { ...key, month: gameDate, plan: program.plan, members, revenueCents, expenseCents } });
      await tx.ledgerEntry.createMany({ data: [
        { ...key, gameDate, source: `members:${month}:revenue`, description: 'Mensalidades de sócio-torcedor', amountCents: revenueCents },
        { ...key, gameDate, source: `members:${month}:expense`, description: 'Custos do programa de sócio-torcedor', amountCents: -expenseCents },
      ] });
    }
    return notes;
  }
}
