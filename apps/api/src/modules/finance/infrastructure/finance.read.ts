import type { Prisma } from '../../../generated/prisma/client';

export async function readBalances(db: Prisma.TransactionClient, saveId: string, clubId: string) {
  const [accounts, budgets, commitments] = await Promise.all([
    db.ledgerEntry.groupBy({ by: ['account'], where: { saveId, clubId }, _sum: { amountCents: true } }),
    db.budget.findMany({ where: { saveId, clubId }, orderBy: { category: 'asc' } }),
    db.financialCommitment.aggregate({ where: { saveId, clubId, paidAt: null, amountCents: { lt: 0n } }, _sum: { amountCents: true } }),
  ]);
  return {
    cashCents: accounts.find(({ account }) => account === 'cash')?._sum.amountCents ?? 0n,
    reserveCents: accounts.find(({ account }) => account === 'reserve')?._sum.amountCents ?? 0n,
    debtCents: accounts.find(({ account }) => account === 'debt')?._sum.amountCents ?? 0n,
    heldCashCents: -(commitments._sum.amountCents ?? 0n),
    budgets,
  };
}
