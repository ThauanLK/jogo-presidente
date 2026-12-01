export const budgetLabels: Record<string, string> = {
  football: 'Transferências',
  operations: 'Operações',
  salaries: 'Salários',
  reserve: 'Reserva financeira',
};

export const budgetCategories = ['football', 'operations', 'salaries', 'reserve'] as const;
export type BudgetPercentages = Record<typeof budgetCategories[number], number>;

export function percentageOf(base: bigint, percentage: number): bigint {
  return base * BigInt(percentage) / 100n;
}

export function availableBudget(budget: { allocatedCents: bigint; committedCents: bigint }): bigint {
  return budget.allocatedCents - budget.committedCents;
}
