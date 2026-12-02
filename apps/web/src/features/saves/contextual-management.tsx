import { randomUUID } from 'node:crypto';
import type { Presidency } from '@jogo/api-client';
import { money } from '@/lib/format';
import { BudgetEditor } from './budget-editor';
import { DecisionForm } from './decision-form';
import { DecisionHistory, objectiveLabel, objectiveStatus, points } from './decision-impact';
import { ReserveEditor } from './reserve-editor';

export function FinanceManagement({ saveId, state }: { saveId: string; state: Presidency }) {
  const { revision, balances, budget, reserve, history } = state;
  return (
    <>
      <BudgetEditor key={`budget:${revision}`} saveId={saveId} revision={revision} requestId={randomUUID()} budget={budget}
        cashCents={(BigInt(balances.cashCents) - BigInt(balances.heldCashCents)).toString()} debtCents={balances.debtCents} />
      <ReserveEditor key={`reserve:${revision}`} saveId={saveId} revision={revision} reserve={reserve}
        balance={balances.reserveCents} budgetCents={budget.totalCents} planKey={randomUUID()} withdrawalKey={randomUUID()} />
      <DecisionHistory history={history.filter(({ action }) => action === 'budget' || action === 'reserve')} />
    </>
  );
}

export function CoachManagement({ saveId, state }: { saveId: string; state: Presidency }) {
  const { revision, coach, candidates, history } = state;
  return (
    <>
      <section className="panel stack">
        <h2>Comando técnico</h2>
        {coach && <p>Atual <strong>{coach.name}</strong> · Força {coach.skill}/100 · {money(coach.monthlyWageCents)} por mês</p>}
        <ul className="divide-y divide-border">
          {candidates.map((candidate) => (
            <li className="overview-row" key={candidate.id}>
              <div>
                <strong>{candidate.name}</strong>
                <p className="muted text-sm">Força {candidate.skill}/100 · Torcida {points(candidate.fanChange)} · Conselho {points(candidate.boardChange)}</p>
              </div>
              <span className="muted text-sm">{money(candidate.feeCents)} de contratação · {money(candidate.monthlyWageCents)} por mês</span>
            </li>
          ))}
        </ul>
        {candidates.length > 0 && (
          <DecisionForm key={revision} saveId={saveId} revision={revision} action="coach" requestId={randomUUID()} choiceLabel="Candidato"
            submitLabel="Confirmar contratação" options={candidates.map(({ id, name }) => ({ id, label: name }))} />
        )}
      </section>
      <DecisionHistory history={history.filter(({ action }) => action === 'coach')} />
    </>
  );
}

export function ObjectiveManagement({ saveId, state }: { saveId: string; state: Presidency }) {
  const { revision, objective, history } = state;
  if (!objective) return null;
  return (
    <>
      <section className="panel stack">
        <h2>Objetivo da temporada</h2>
        <div>
          <p>{objective.leagueName} {objective.season} · <strong>{objectiveLabel(objective.targetPosition)}</strong></p>
          <p className="muted">{objectiveStatus[objective.status]}{objective.position !== null && ` · ${objective.position}º lugar`}</p>
        </div>
        {objective.status === 'pending' && (
          <DecisionForm key={revision} saveId={saveId} revision={revision} action="objective" requestId={randomUUID()} choiceLabel="Nova meta"
            submitLabel="Revisar meta" options={objective.availableTargets.filter((target) => target !== objective.targetPosition)
              .map((target) => ({ id: String(target), label: objectiveLabel(target) }))} />
        )}
      </section>
      <DecisionHistory history={history.filter(({ action }) => action === 'objective')} />
    </>
  );
}
