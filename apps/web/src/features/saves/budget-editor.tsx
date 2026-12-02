'use client';

import type { Presidency } from '@jogo/api-client';
import { useState } from 'react';
import { money } from '@/lib/format';
import { DecisionSubmission } from './decision-form';

const labels = { football: 'Transferências', operations: 'Operações', salaries: 'Salários', reserve: 'Reserva financeira' };

export function BudgetEditor({ saveId, revision, requestId, budget, cashCents, debtCents }: {
  saveId: string; revision: number; requestId: string; budget: Presidency['budget']; cashCents: string; debtCents: string;
}) {
  const [percentages, setPercentages] = useState(() => {
    const values = { football: 0, operations: 0, salaries: 0, reserve: 0 };
    for (const { category, percentage } of budget.allocations) values[category] = percentage;
    return values;
  });
  const [edited, setEdited] = useState(false);
  const base = BigInt(budget.totalCents);
  const rows = budget.allocations.map((allocation) => ({
    ...allocation, value: percentages[allocation.category],
    preview: edited ? base * BigInt(percentages[allocation.category]) / 100n : BigInt(allocation.allocatedCents),
  }));
  const totalPercentage = rows.reduce((sum, row) => sum + row.value, 0);
  const allocated = rows.reduce((sum, row) => sum + row.preview, 0n);
  const unallocated = base > allocated ? base - allocated : 0n;
  const targetDebt = allocated > base ? allocated - base : 0n;
  const debt = BigInt(debtCents);
  const cash = BigInt(cashCents);
  const debtAfterRepayment = debt - (cash > 0n ? cash : 0n);
  const projectedDebt = targetDebt > debtAfterRepayment ? targetDebt : debtAfterRepayment;
  const debtChange = projectedDebt - debt;
  const canAmortize = !edited && debtChange < 0n;
  const belowCommitted = rows.find(({ preview, committedCents }) => preview < BigInt(committedCents));

  function change(category: keyof typeof labels, value: number) {
    setEdited(true);
    setPercentages((previous) => ({ ...previous, [category]: Math.max(0, Math.min(100, Math.trunc(value || 0))) }));
  }

  return (
    <section id="orcamento" className="panel stack scroll-mt-4">
      <div>
        <h2>Alocação do orçamento</h2>
        <p className="muted">Orçamento autorizado de {money(budget.totalCents)}. O excedente entra no caixa como crédito e aumenta a dívida do clube.</p>
      </div>
      <DecisionSubmission saveId={saveId} revision={revision} requestId={requestId} action="budget" submitLabel={canAmortize ? 'Amortizar dívida' : 'Salvar alocação'}
        fields={() => ({ choice: 'allocate', allocations: percentages })} disabled={(!edited && !canAmortize) || Boolean(belowCommitted)}>
        <div className="divide-y divide-border">
          {rows.map(({ category, committedCents, value, preview }) => (
            <div className="grid gap-2 py-3 first:pt-0" key={category}>
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <strong>{labels[category]}</strong>
                <output>{money(preview.toString())}</output>
              </div>
              <div className="budget-inputs">
                <input type="range" min={0} max={100} value={value} aria-label={`${labels[category]} em percentual`}
                  onChange={(event) => change(category, Number(event.target.value))} />
                <label className="field">
                  <span className="sr-only">{labels[category]} em %</span>
                  <input type="number" min={0} max={100} step={1} value={value}
                    onChange={(event) => change(category, Number(event.target.value))} />
                </label>
                <span aria-hidden="true">%</span>
              </div>
              {committedCents !== '0' && <p className="muted text-sm">
                {money(committedCents)} já comprometidos · {money((preview - BigInt(committedCents)).toString())} disponíveis.
              </p>}
              {category === 'salaries' && <p className="muted text-sm">{money(budget.salariesPaidCents)} pagos até agora. A folha do mês anterior é paga no dia 1.</p>}
            </div>
          ))}
        </div>
        <dl className="day-finances" aria-live="polite">
          <div><dt>Total alocado</dt><dd>{totalPercentage}% · {money(allocated.toString())}</dd></div>
          <div><dt>Orçamento sem alocação</dt><dd>{money(unallocated.toString())}</dd></div>
          <div><dt>{edited || canAmortize ? 'Dívida após salvar' : 'Dívida atual'}</dt><dd>{money((edited || canAmortize ? projectedDebt : debt).toString())}</dd></div>
        </dl>
        {edited && debtChange > 0n && <p className="muted text-sm">Ao salvar, {money(debtChange.toString())} entram no caixa e na dívida.</p>}
        {(edited || canAmortize) && debtChange < 0n && <p className="muted text-sm">Ao salvar, {money((-debtChange).toString())} do caixa amortizam a dívida.</p>}
        {belowCommitted && <p className="form-error" role="alert">A alocação de {labels[belowCommitted.category]} deve cobrir os compromissos existentes.</p>}
      </DecisionSubmission>
      <p className="muted text-sm">O conselho espera que pelo menos 40% do orçamento autorizado fique em Operações.</p>
    </section>
  );
}
