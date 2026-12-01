'use client';

import type { Presidency } from '@jogo/api-client';
import { useState } from 'react';
import { gameDate, money } from '@/lib/format';
import { cents, DecisionSubmission } from './decision-form';

export function ReserveEditor({ saveId, revision, planKey, withdrawalKey, reserve, balance, budgetCents }: {
  saveId: string; revision: number; planKey: string; withdrawalKey: string; reserve: Presidency['reserve']; balance: string; budgetCents: string;
}) {
  const [mode, setMode] = useState(reserve?.percentage ? 'percentage' : 'fixed');
  const [percentage, setPercentage] = useState(reserve?.percentage ?? 5);
  const fixed = BigInt(reserve?.fixedCents ?? '0');
  const common = { saveId, revision, action: 'reserve' as const };
  return (
    <section className="panel stack">
      <h2>Reserva financeira</h2>
      <dl className="day-finances">
        <div><dt>Saldo reservado</dt><dd>{money(balance)}</dd></div>
        {reserve?.nextDeposit && <div><dt>Próximo depósito</dt><dd>{gameDate(reserve.nextDeposit)} · {money(reserve.monthlyCents)}</dd></div>}
      </dl>
      <DecisionSubmission {...common} requestId={planKey} submitLabel="Salvar plano mensal" fields={(form) => ({
        choice: mode, purpose: String(form.get('objective') ?? '').trim(),
        ...(mode === 'fixed' ? { amountCents: cents(String(form.get('amount') ?? '')) } : { percentage }),
      })}>
        <label className="field">
          Objetivo da reserva
          <input name="objective" maxLength={80} defaultValue={reserve?.objective} placeholder="Ex.: Ampliação do estádio" required />
        </label>
        <div className="decision-form">
          <label className="field">
            Depósito mensal
            <select value={mode} onChange={(event) => setMode(event.target.value)}>
              <option value="fixed">Valor fixo</option><option value="percentage">Percentual do orçamento</option>
            </select>
          </label>
          {mode === 'fixed' ? <label className="field">Valor mensal em reais
            <input name="amount" inputMode="decimal" required placeholder="50000,00"
              defaultValue={fixed ? `${fixed / 100n},${String(fixed % 100n).padStart(2, '0')}` : ''} />
          </label> : <label className="field">Percentual mensal
            <input type="number" min={1} max={100} step={1} required value={percentage}
              onChange={(event) => setPercentage(Math.min(100, Math.max(0, Math.trunc(Number(event.target.value) || 0))))} />
          </label>}
        </div>
        {mode === 'percentage' && <p className="muted text-sm">Depósito previsto de {money((BigInt(budgetCents) * BigInt(percentage) / 100n).toString())} por mês.</p>}
      </DecisionSubmission>
      {BigInt(balance) > 0n && (
        <div className="grid gap-3 border-t border-border pt-4">
          <h3 className="font-semibold">Resgatar para outro uso</h3>
          <p className="muted text-sm">Redirecionar recursos reduz a confiança da diretoria e o apoio da torcida.</p>
          <DecisionSubmission {...common} requestId={withdrawalKey} submitLabel="Resgatar para o caixa" fields={(form) => ({
            choice: 'withdraw', amountCents: cents(String(form.get('amount') ?? '')), purpose: String(form.get('purpose') ?? '').trim(),
          })}>
            <div className="decision-form">
              <label className="field">Valor do resgate em reais<input name="amount" inputMode="decimal" required /></label>
              <label className="field">Nova finalidade<input name="purpose" maxLength={80} required /></label>
            </div>
          </DecisionSubmission>
        </div>
      )}
    </section>
  );
}
