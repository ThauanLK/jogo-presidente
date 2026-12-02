import type { OverviewItem } from '@jogo/api-client';
import { Injectable } from '@nestjs/common';
import { apiError } from '../../../errors';
import type { Prisma } from '../../../generated/prisma/client';
import { PrismaService } from '../../../persistence/prisma.service';
import { dateKey } from '../../../persistence/save-access';
import { availableBudget, budgetCategories, budgetLabels, percentageOf, type BudgetPercentages } from '../domain/budget';
import { monthlyWage } from '../domain/payroll';
import { readBalances } from '../infrastructure/finance.read';
import type { CashStatementDto } from './cash-statement.dto';

function nextMonth(date: Date): Date {
  const next = new Date(date);
  next.setUTCMonth(next.getUTCMonth() + 1, 1);
  return next;
}

const accountLabels: Record<string, string> = { cash: 'Caixa', reserve: 'Reserva', debt: 'Dívida' };

@Injectable()
export class FinanceService {
  constructor(private readonly db: PrismaService) {}

  async economy(tx: Prisma.TransactionClient, saveId: string, clubId: string, season: number) {
    const [totals] = await tx.$queryRaw<{
      income: string; expenses: string; payroll: string; gates: string; sponsorships: string;
    }[]>`
      SELECT COALESCE(SUM("amountCents") FILTER (WHERE "amountCents" > 0), 0)::text AS income,
             COALESCE(-SUM("amountCents") FILTER (WHERE "amountCents" < 0), 0)::text AS expenses,
             COALESCE(-SUM("amountCents") FILTER (WHERE source LIKE 'payroll:%'), 0)::text AS payroll,
             COALESCE(SUM("amountCents") FILTER (WHERE source LIKE 'gate:%'), 0)::text AS gates,
             COALESCE(SUM("amountCents") FILTER (WHERE source LIKE 'sponsor:%'), 0)::text AS sponsorships
      FROM "LedgerEntry"
      WHERE "saveId" = ${saveId}::uuid AND "clubId" = ${clubId}::uuid AND account = 'cash'
        AND "gameDate" >= make_date(${season}::int,1,1) AND "gameDate" < make_date(${season + 1}::int,1,1)
        AND source <> 'opening-balance' AND source NOT LIKE 'reserve:%' AND source NOT LIKE 'budget-debt:%'
    `;
    return { season, incomeCents: totals.income, expensesCents: totals.expenses,
      payrollCents: totals.payroll, gateCents: totals.gates, sponsorshipCents: totals.sponsorships };
  }

  async openSeason(tx: Prisma.TransactionClient, saveId: string, clubId: string) {
    const key = { saveId, clubId };
    const pending = await tx.financialCommitment.findMany({
      where: { ...key, paidAt: null, amountCents: { lt: 0n } }, select: { source: true, amountCents: true },
    });
    for (const [category, prefix] of [['football', 'transfer:'], ['operations', 'work:']]) {
      const committedCents = pending.reduce((total, { source, amountCents }) => source.startsWith(prefix) ? total - amountCents : total, 0n);
      await tx.budget.updateMany({ where: { ...key, category }, data: { committedCents } });
    }
  }

  async recordCupPrize(tx: Prisma.TransactionClient, saveId: string, clubId: string, gameDate: Date, kind: string) {
    const prizes: Record<string, { amount: bigint; label: string }> = {
      national: { amount: 6_000_000n, label: 'Copa Nacional' },
      continental: { amount: 12_000_000n, label: 'Copa Continental' },
      atlantic: { amount: 7_500_000n, label: 'Copa Atlântica' },
      intercontinental: { amount: 5_000_000n, label: 'Desafio Intercontinental' },
    };
    const prize = prizes[kind];
    if (!prize) return;
    await tx.ledgerEntry.create({ data: {
      saveId, clubId, gameDate, source: `cup-prize:${kind}:${gameDate.getUTCFullYear()}`,
      description: `Premiação da competição · ${prize.label}`, amountCents: prize.amount,
    } });
  }

  async recordDivisionRights(tx: Prisma.TransactionClient, saveId: string, clubId: string, gameDate: Date, division?: string) {
    const amount = division === 'league' ? 40_000_000n : division === 'second-division' ? 26_000_000n : division === 'third-division' ? 16_000_000n : 0n;
    if (amount === 0n) return;
    await tx.ledgerEntry.create({ data: {
      saveId, clubId, gameDate, source: `division-rights:${gameDate.getUTCFullYear()}`,
      description: 'Cota anual de transmissão da divisão', amountCents: amount,
    } });
  }

  async recordMaintenance(tx: Prisma.TransactionClient, saveId: string, clubId: string, gameDate: Date) {
    if (gameDate.getUTCDate() !== 1 || gameDate.getUTCFullYear() < 2028) return;
    const facilities = await tx.facility.findMany({ where: { saveId, clubId }, select: { kind: true, level: true } });
    const cost = facilities.reduce((total, { kind, level }) => total + BigInt(level) * (kind === 'Estádio' ? 300_000n : 100_000n), 0n);
    if (cost === 0n) return;
    await tx.ledgerEntry.create({ data: {
      saveId, clubId, gameDate, source: `maintenance:${dateKey(gameDate).slice(0, 7)}`,
      description: 'Manutenção mensal das instalações', amountCents: -cost,
    } });
  }

  async dashboard(db: Prisma.TransactionClient, saveId: string, clubId: string) {
    const { cashCents, reserveCents, debtCents, heldCashCents, budgets } = await readBalances(db, saveId, clubId);
    const football = budgets.find(({ category }) => category === 'football');
    const operations = budgets.find(({ category }) => category === 'operations');
    return {
      cashCents: cashCents.toString(),
      heldCashCents: heldCashCents.toString(),
      reserveCents: reserveCents.toString(),
      debtCents: debtCents.toString(),
      footballBudgetCents: (football ? availableBudget(football) : 0n).toString(),
      operationsBudgetCents: (operations ? availableBudget(operations) : 0n).toString(),
      salaryBudgetCents: (budgets.find(({ category }) => category === 'salaries')?.allocatedCents ?? 0n).toString(),
      reserveBudgetCents: (budgets.find(({ category }) => category === 'reserve')?.allocatedCents ?? 0n).toString(),
    };
  }

  async projection(db: Prisma.TransactionClient, saveId: string, clubId: string) {
    const [{ cashCents, heldCashCents }, pending] = await Promise.all([
      readBalances(db, saveId, clubId),
      db.financialCommitment.findMany({ where: { saveId, clubId, paidAt: null }, orderBy: [{ dueDate: 'asc' }, { source: 'asc' }] }),
    ]);
    const dates = new Map<string, typeof pending>();
    for (const item of pending) {
      const date = dateKey(item.dueDate);
      const day = dates.get(date) ?? [];
      day.push(item);
      dates.set(date, day);
    }
    let balance = cashCents;
    const days = [...dates].map(([date, items]) => {
      const change = items.reduce((sum, { amountCents }) => sum + amountCents, 0n);
      balance += change;
      return { date, changeCents: change.toString(), balanceCents: balance.toString(),
        entries: items.map(({ id, description, amountCents }) => ({ id, description, amountCents: amountCents.toString() })) };
    });
    return { cashCents: cashCents.toString(), heldCashCents: heldCashCents.toString(), days };
  }

  async cashStatement(tx: Prisma.TransactionClient, saveId: string, clubId: string, requestedPage: number): Promise<CashStatementDto> {
    const where = { saveId, clubId, account: 'cash' };
    const pageSize = 10;
    const pageCount = Math.max(1, Math.ceil(await tx.ledgerEntry.count({ where }) / pageSize));
    const page = Math.min(requestedPage, pageCount);
    const entries = await tx.ledgerEntry.findMany({
      where, orderBy: [{ gameDate: 'desc' }, { id: 'asc' }], skip: (page - 1) * pageSize, take: pageSize,
      select: { id: true, gameDate: true, description: true, amountCents: true },
    });
    return { page, pageCount, entries: entries.map(({ id, gameDate, description, amountCents }) => ({
      id, date: dateKey(gameDate), description, amountCents: amountCents.toString(),
    })) };
  }

  async canCommit(tx: Prisma.TransactionClient, saveId: string, clubId: string, category: 'football' | 'operations', cost: bigint) {
    const { cashCents, heldCashCents, budgets } = await readBalances(tx, saveId, clubId);
    const budget = budgets.find((item) => item.category === category);
    return Boolean(budget && availableBudget(budget) >= cost && cashCents - heldCashCents >= cost);
  }

  async transferFunding(tx: Prisma.TransactionClient, saveId: string, clubId: string) {
    const { cashCents, heldCashCents, budgets } = await readBalances(tx, saveId, clubId);
    const football = budgets.find(({ category }) => category === 'football');
    const available = football ? availableBudget(football) : 0n;
    const budget = available > 0n ? available : 0n;
    const cash = cashCents - heldCashCents;
    const purchaseLimit = cash <= 0n ? 0n : cash < budget ? cash : budget;
    return { budget, purchaseLimit };
  }

  async commit(
    tx: Prisma.TransactionClient,
    item: Pick<Prisma.FinancialCommitmentUncheckedCreateInput, 'saveId' | 'clubId' | 'source' | 'description' | 'amountCents' | 'dueDate'>,
    category: 'football' | 'operations',
  ) {
    const amount = BigInt(item.amountCents);
    if (amount < 0n) await this.reserveExpense(tx, item.saveId, item.clubId, category, -amount);
    await tx.financialCommitment.create({ data: item });
  }

  async settleDay(tx: Prisma.TransactionClient, saveId: string, gameDate: Date) {
    const where = { saveId, paidAt: null, dueDate: { lte: gameDate } };
    const due = await tx.financialCommitment.findMany({ where });
    if (!due.length) return;
    await tx.ledgerEntry.createMany({ data: due.map(({ clubId, source, description, amountCents }) => ({
      saveId, clubId, gameDate, source: `commitment:${source}`, description, amountCents,
    })) });
    await tx.financialCommitment.updateMany({ where, data: { paidAt: gameDate } });
  }

  async overview(saveId: string, clubId: string): Promise<OverviewItem[]> {
    const [{ cashCents, reserveCents, debtCents, budgets }, entries] = await this.db.$transaction(async (tx) => Promise.all([
      readBalances(tx, saveId, clubId),
      tx.ledgerEntry.findMany({ where: { saveId, clubId }, orderBy: [{ gameDate: 'desc' }, { source: 'asc' }], take: 20 }),
    ]), { isolationLevel: 'RepeatableRead' });
    return [
      { id: 'cash', label: 'Caixa', detail: 'Saldo dos lançamentos realizados', value: cashCents.toString(), valueKind: 'money' },
      { id: 'reserve', label: 'Reserva financeira', detail: 'Saldo separado do caixa disponível', value: reserveCents.toString(), valueKind: 'money' },
      { id: 'debt', label: 'Dívida orçamentária', detail: 'Saldo do crédito contratado para a alocação', value: debtCents.toString(), valueKind: 'money' },
      ...budgets.map((budget): OverviewItem => ({
        id: budget.id,
        label: budgetLabels[budget.category] ?? budget.category,
        detail: 'Verba disponível para novos compromissos',
        value: availableBudget(budget).toString(),
        valueKind: 'money',
      })),
      ...entries.map(({ id, description, gameDate, account, amountCents }): OverviewItem => ({
        id, label: description, detail: `${dateKey(gameDate)} · ${accountLabels[account] ?? account}`,
        value: amountCents.toString(), valueKind: 'money',
      })),
    ];
  }

  async planning(db: Prisma.TransactionClient, saveId: string, clubId: string) {
    const key = { saveId, clubId };
    const [club, entries, reserve, salaries] = await Promise.all([
      db.club.findUniqueOrThrow({ where: { saveId_id: { saveId, id: clubId } }, select: { budgetBaseCents: true } }),
      db.budget.findMany({ where: key }),
      db.reservePlan.findUnique({ where: { saveId_clubId: key } }),
      db.ledgerEntry.aggregate({ where: { ...key, source: { startsWith: 'payroll:' } }, _sum: { amountCents: true } }),
    ]);
    const base = club.budgetBaseCents;
    const allocations = budgetCategories.map((category) => {
      const entry = entries.find((item) => item.category === category);
      const allocated = entry?.allocatedCents ?? 0n;
      return {
        category, percentage: entry?.percentage ?? (base > 0n ? Number(allocated * 100n / base) : 0),
        allocatedCents: allocated.toString(), committedCents: (entry?.committedCents ?? 0n).toString(),
      };
    });
    const allocated = allocations.reduce((total, item) => total + BigInt(item.allocatedCents), 0n);
    return {
      budget: { totalCents: base.toString(), allocations, unallocatedCents: (base > allocated ? base - allocated : 0n).toString(),
        salariesPaidCents: (-(salaries._sum.amountCents ?? 0n)).toString() },
      reserve: reserve ? {
        objective: reserve.objective, fixedCents: reserve.fixedCents?.toString() ?? null, percentage: reserve.percentage,
        monthlyCents: (reserve.fixedCents ?? percentageOf(base, reserve.percentage ?? 0)).toString(),
        nextDeposit: reserve.nextDeposit ? dateKey(reserve.nextDeposit) : null,
      } : null,
    };
  }

  async allocateBudget(
    tx: Prisma.TransactionClient, saveId: string, clubId: string, gameDate: Date, requestId: string, percentages: BudgetPercentages,
  ) {
    const selected = budgetCategories.map((category) => percentages[category]);
    const total = selected.reduce((sum, value) => sum + value, 0);
    if (!selected.every((percentage) => Number.isInteger(percentage) && percentage >= 0 && percentage <= 100)) {
      throw apiError(422, 'INVALID_BUDGET_ALLOCATION', 'Informe um percentual de 0% a 100% para cada categoria.');
    }
    const { budget } = await this.planning(tx, saveId, clubId);
    const base = BigInt(budget.totalCents);
    const revised = budget.allocations.map(({ category, committedCents }) => ({
      category, percentage: percentages[category], allocatedCents: percentageOf(base, percentages[category]),
      committedCents: BigInt(committedCents),
    }));
    const belowCommitted = revised.find(({ allocatedCents, committedCents }) => allocatedCents < committedCents);
    if (belowCommitted) throw apiError(422, 'BUDGET_ALREADY_COMMITTED', `A alocação de ${budgetLabels[belowCommitted.category]} deve cobrir a verba já comprometida.`);
    await Promise.all(revised.map(({ category, percentage, allocatedCents }) => tx.budget.upsert({
      where: { saveId_clubId_category: { saveId, clubId, category } },
      update: { percentage, allocatedCents }, create: { saveId, clubId, category, percentage, allocatedCents },
    })));
    const allocated = revised.reduce((sum, { allocatedCents }) => sum + allocatedCents, 0n);
    const targetDebt = allocated > base ? allocated - base : 0n;
    const debtChange = await this.reconcileBudgetDebt(tx, saveId, clubId, gameDate, requestId, targetDebt);
    const previousOperations = BigInt(budget.allocations.find(({ category }) => category === 'operations')!.allocatedCents);
    const boardChange = (Number(percentages.operations >= 40) - Number(previousOperations >= percentageOf(base, 40))) * 2;
    return { total, boardChange, debtChange };
  }

  private async reconcileBudgetDebt(
    tx: Prisma.TransactionClient, saveId: string, clubId: string, gameDate: Date, requestId: string, target: bigint,
  ) {
    const { cashCents, heldCashCents, debtCents } = await readBalances(tx, saveId, clubId);
    const freeCash = cashCents - heldCashCents;
    const cashAvailable = freeCash > 0n ? freeCash : 0n;
    const lowestDebt = debtCents - cashAvailable;
    const change = (target > lowestDebt ? target : lowestDebt) - debtCents;
    if (change !== 0n) {
      const description = change > 0n ? 'Crédito para o orçamento' : 'Amortização da dívida orçamentária';
      await tx.ledgerEntry.createMany({ data: ['cash', 'debt'].map((account) => ({
        saveId, clubId, gameDate, account, description, amountCents: change, source: `budget-debt:${requestId}:${account}`,
      })) });
    }
    return change;
  }

  async configureReserve(
    tx: Prisma.TransactionClient, saveId: string, clubId: string, gameDate: Date, objective: string,
    funding: { fixedCents: bigint; percentage?: never } | { fixedCents?: never; percentage: number },
  ) {
    if (funding.percentage !== undefined) {
      const club = await tx.club.findUniqueOrThrow({ where: { saveId_id: { saveId, id: clubId } }, select: { budgetBaseCents: true } });
      if (percentageOf(club.budgetBaseCents, funding.percentage) === 0n) {
        throw apiError(422, 'EMPTY_RESERVE_PLAN', 'O percentual deve resultar em um depósito maior que zero.');
      }
    }
    const key = { saveId, clubId };
    const data = { objective, fixedCents: funding.fixedCents ?? null, percentage: funding.percentage ?? null, nextDeposit: nextMonth(gameDate) };
    await tx.reservePlan.upsert({ where: { saveId_clubId: key }, update: data, create: { ...key, ...data } });
  }

  async withdrawReserve(tx: Prisma.TransactionClient, saveId: string, clubId: string, gameDate: Date, requestId: string, amount: bigint) {
    const plan = await tx.reservePlan.findUnique({ where: { saveId_clubId: { saveId, clubId } } });
    if (!plan) throw apiError(422, 'RESERVE_PLAN_REQUIRED', 'Defina o objetivo da reserva antes de movimentá-la.');
    await this.moveReserve(tx, saveId, clubId, gameDate, requestId, 'Resgate da reserva', -amount);
    return plan.objective;
  }

  async processReserveDeposit(tx: Prisma.TransactionClient, saveId: string, clubId: string, gameDate: Date) {
    const plan = await tx.reservePlan.findUnique({
      where: { saveId_clubId: { saveId, clubId } }, include: { club: { select: { budgetBaseCents: true } } },
    });
    if (!plan?.nextDeposit || plan.nextDeposit > gameDate) return null;
    const amount = plan.fixedCents ?? percentageOf(plan.club.budgetBaseCents, plan.percentage ?? 0);
    const { cashCents, heldCashCents } = await readBalances(tx, saveId, clubId);
    const deposited = cashCents - heldCashCents >= amount;
    if (deposited) await this.moveReserve(tx, saveId, clubId, gameDate, `monthly:${dateKey(gameDate)}`, 'Depósito mensal na reserva', amount);
    await tx.reservePlan.update({ where: { saveId_clubId: { saveId, clubId } }, data: { nextDeposit: nextMonth(gameDate) } });
    return { objective: plan.objective, amountCents: amount.toString(), deposited };
  }

  private async moveReserve(
    tx: Prisma.TransactionClient, saveId: string, clubId: string, gameDate: Date, reference: string,
    description: string, change: bigint,
  ) {
    const { cashCents, heldCashCents, reserveCents } = await readBalances(tx, saveId, clubId);
    if ((change > 0n && cashCents - heldCashCents < change) || (change < 0n && reserveCents < -change)) {
      throw apiError(422, 'INSUFFICIENT_FUNDS', change > 0n ? 'O caixa disponível é insuficiente.' : 'O saldo da reserva é insuficiente.');
    }
    await tx.ledgerEntry.createMany({ data: [
      { saveId, clubId, gameDate, source: `reserve:${reference}:cash`, account: 'cash', description, amountCents: -change },
      { saveId, clubId, gameDate, source: `reserve:${reference}:reserve`, account: 'reserve', description, amountCents: change },
    ] });
  }

  async spend(
    tx: Prisma.TransactionClient, saveId: string, clubId: string, gameDate: Date, requestId: string,
    category: 'football' | 'operations', amount: bigint, description: string,
  ) {
    await this.reserveExpense(tx, saveId, clubId, category, amount);
    await tx.ledgerEntry.create({ data: {
      saveId, clubId, gameDate, source: `decision:${requestId}`, description, amountCents: -amount,
    } });
  }

  private async reserveExpense(tx: Prisma.TransactionClient, saveId: string, clubId: string, category: 'football' | 'operations', amount: bigint) {
    const { cashCents, heldCashCents, budgets } = await readBalances(tx, saveId, clubId);
    const budget = budgets.find((item) => item.category === category);
    if (!budget || availableBudget(budget) < amount) throw apiError(422, 'INSUFFICIENT_BUDGET', 'Verba disponível insuficiente.');
    if (cashCents - heldCashCents < amount) throw apiError(422, 'INSUFFICIENT_FUNDS', 'O caixa livre de compromissos é insuficiente.');
    await tx.budget.update({ where: { id: budget.id }, data: { committedCents: { increment: amount } } });
  }

  async payMonthlyPayroll(tx: Prisma.TransactionClient, saveId: string, clubId: string, gameDate: Date): Promise<string> {
    if (gameDate.getUTCDate() !== 1) return '0';

    const monthStart = new Date(gameDate);
    monthStart.setUTCMonth(monthStart.getUTCMonth() - 1);
    const month = dateKey(monthStart).slice(0, 7);
    const [staff, previousPayments] = await Promise.all([
      tx.person.aggregate({
        where: { saveId, active: true, OR: [
          { clubId, loans: { none: { returnedOn: null } } },
          { loans: { some: { originId: clubId, returnedOn: null } } },
        ] },
        _sum: { weeklyWageCents: true },
      }),
      tx.ledgerEntry.aggregate({
        // Lançamentos de saves anteriores continuam no extrato e abatem a folha do mês de transição.
        where: { saveId, clubId, account: 'cash', source: { startsWith: `payroll:${month}-` } },
        _sum: { amountCents: true },
      }),
    ]);
    const due = monthlyWage(staff._sum.weeklyWageCents ?? 0n) + (previousPayments._sum.amountCents ?? 0n);
    if (due <= 0n) return '0';
    await tx.ledgerEntry.create({ data: {
      saveId, clubId, gameDate, source: `payroll:monthly:${month}`, description: 'Folha salarial mensal', amountCents: -due,
    } });
    return due.toString();
  }

  async recordGateReceipts(
    tx: Prisma.TransactionClient,
    saveId: string,
    clubId: string,
    gameDate: Date,
    { homeMatches, stadiumCapacity, fanSupport }: {
      homeMatches: { id: string; away: { name: string } }[];
      stadiumCapacity: bigint;
      fanSupport: number;
    },
  ) {
    const gatePerGame = (stadiumCapacity * BigInt(45 + Math.floor(fanSupport / 2)) / 100n) * 4_500n;
    await tx.ledgerEntry.createMany({ data: homeMatches.map(({ id, away }) => ({
      saveId, clubId, gameDate, source: `gate:${id}`, description: `Bilheteria contra ${away.name}`, amountCents: gatePerGame,
    })) });
    return (gatePerGame * BigInt(homeMatches.length)).toString();
  }
}
