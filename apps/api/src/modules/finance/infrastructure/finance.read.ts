import type { Prisma } from '../../../generated/prisma/client';

export async function readBalances(db: Prisma.TransactionClient, saveId: string, clubId: string) {
  const [cash, budgets] = await Promise.all([
    db.ledgerEntry.aggregate({ where: { saveId, clubId }, _sum: { amountCents: true } }),
    db.budget.findMany({ where: { saveId, clubId }, orderBy: { category: 'asc' } }),
  ]);
  return { cashCents: cash._sum.amountCents ?? 0n, budgets };
}
