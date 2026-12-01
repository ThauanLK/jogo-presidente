import type { OverviewItem } from '@jogo/api-client';
import { Injectable } from '@nestjs/common';
import { apiError } from '../../../errors';
import type { Prisma } from '../../../generated/prisma/client';
import { PrismaService } from '../../../persistence/prisma.service';
import { dateKey } from '../../../persistence/save-access';
import { availableBudget, budgetCategories, budgetLabels, percentageOf, type BudgetPercentages } from '../domain/budget';
import { readBalances } from '../infrastructure/finance.read';

function nextMonth(date: Date): Date {
  const next = new Date(date);
  next.setUTCMonth(next.getUTCMonth() + 1, 1);
  return next;
}

const accountLabels: Record<string, string> = { cash: 'Caixa', reserve: 'Reserva', debt: 'Dívida' };

@Injectable()
export class FinanceService {
  constructor(private readonly db: PrismaService) {}

  async dashboard(db: Prisma.TransactionClient, saveId: string, clubId: string) {
    const { cashCents, reserveCents, debtCents, budgets } = await readBalances(db, saveId, clubId);
    const football = budgets.find(({ category }) => category === 'football');
    const operations = budgets.find(({ category }) => category === 'operations');
    return {
      cashCents: cashCents.toString(),
      reserveCents: reserveCents.toString(),
      debtCents: debtCents.toString(),
      footballBudgetCents: (football ? availableBudget(football) : 0n).toString(),
      operationsBudgetCents: (operations ? availableBudget(operations) : 0n).toString(),
      salaryBudgetCents: (budgets.find(({ category }) => category === 'salaries')?.allocatedCents ?? 0n).toString(),
      reserveBudgetCents: (budgets.find(({ category }) => category === 'reserve')?.allocatedCents ?? 0n).toString(),
    };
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
    const { cashCents, debtCents } = await readBalances(tx, saveId, clubId);
    const cashAvailable = cashCents > 0n ? cashCents : 0n;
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
    const { cashCents } = await readBalances(tx, saveId, clubId);
    const deposited = cashCents >= amount;
    if (deposited) await this.moveReserve(tx, saveId, clubId, gameDate, `monthly:${dateKey(gameDate)}`, 'Depósito mensal na reserva', amount);
    await tx.reservePlan.update({ where: { saveId_clubId: { saveId, clubId } }, data: { nextDeposit: nextMonth(gameDate) } });
    return { objective: plan.objective, amountCents: amount.toString(), deposited };
  }

  private async moveReserve(
    tx: Prisma.TransactionClient, saveId: string, clubId: string, gameDate: Date, reference: string,
    description: string, change: bigint,
  ) {
    const { cashCents, reserveCents } = await readBalances(tx, saveId, clubId);
    if ((change > 0n && cashCents < change) || (change < 0n && reserveCents < -change)) {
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
    const { cashCents, budgets } = await readBalances(tx, saveId, clubId);
    const budget = budgets.find((item) => item.category === category);
    if (!budget || availableBudget(budget) < amount) throw apiError(422, 'INSUFFICIENT_BUDGET', 'Verba disponível insuficiente.');
    if (cashCents < amount) throw apiError(422, 'INSUFFICIENT_FUNDS', 'O caixa disponível é insuficiente.');
    await tx.budget.update({ where: { id: budget.id }, data: { committedCents: { increment: amount } } });
    await tx.ledgerEntry.create({ data: {
      saveId, clubId, gameDate, source: `decision:${requestId}`, description, amountCents: -amount,
    } });
  }

  async recordMatchday(
    tx: Prisma.TransactionClient,
    saveId: string,
    clubId: string,
    gameDate: Date,
    { payroll, homeMatches, stadiumCapacity, fanSupport }: {
      payroll: bigint;
      homeMatches: { id: string; away: { name: string } }[];
      stadiumCapacity: bigint;
      fanSupport: number;
    },
  ) {
    const gatePerGame = (stadiumCapacity * BigInt(45 + Math.floor(fanSupport / 2)) / 100n) * 4_500n;
    const entries: Prisma.LedgerEntryCreateManyInput[] = homeMatches.map(({ id, away }) => ({
      saveId, clubId, gameDate, source: `gate:${id}`, description: `Bilheteria contra ${away.name}`, amountCents: gatePerGame,
    }));
    if (payroll > 0n) entries.push({
      saveId, clubId, gameDate, source: `payroll:${dateKey(gameDate)}`, description: 'Folha de pagamento', amountCents: -payroll,
    });
    if (entries.length) await tx.ledgerEntry.createMany({ data: entries });
    return { payrollCents: payroll.toString(), gateCents: (gatePerGame * BigInt(homeMatches.length)).toString() };
  }
}
