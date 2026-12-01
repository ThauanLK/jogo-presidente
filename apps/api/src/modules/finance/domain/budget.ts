export const budgetLabels: Record<string, string> = {
  football: 'Orçamento de futebol',
  operations: 'Orçamento operacional',
};

export function availableBudget(budget: { allocatedCents: bigint; committedCents: bigint }): bigint {
  return budget.allocatedCents - budget.committedCents;
}
