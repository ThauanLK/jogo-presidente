import type { DecisionSummary, SeasonObjective } from '@jogo/api-client';
import { gameDate, money } from '@/lib/format';

export function points(change: number): string {
  return change > 0 ? `+${change}` : String(change);
}

export function objectiveLabel(position: number): string {
  return position === 1 ? 'Conquistar o título' : `Terminar entre os ${position} primeiros`;
}

export const objectiveStatus: Record<SeasonObjective['status'], string> = {
  pending: 'Aguardando a primeira partida', 'in-progress': 'Em disputa', achieved: 'Meta cumprida', missed: 'Meta não cumprida',
};

export function DecisionImpact({ decision }: { decision: DecisionSummary }) {
  const finance = [
    ['Caixa', decision.cashChangeCents], ['Reserva', decision.reserveChangeCents],
    ['Dívida', decision.debtChangeCents ?? '0'],
    ['Verba de transferências', decision.footballChangeCents], ['Verba de operações', decision.operationsChangeCents],
    ['Orçamento de salários', decision.salaryBudgetChangeCents ?? '0'], ['Dotação da reserva', decision.reserveBudgetChangeCents ?? '0'],
  ].filter(([, amount]) => amount !== '0');
  if (!finance.length && decision.fanChange === 0 && decision.boardChange === 0) return null;
  return (
    <dl className="day-finances">
      {finance.map(([label, amount]) => (
        <div key={label}><dt>{label}</dt><dd>{BigInt(amount) > 0n && '+'}{money(amount)}</dd></div>
      ))}
      {decision.fanChange !== 0 && <div><dt>Torcida</dt><dd>{points(decision.fanChange)} pts</dd></div>}
      {decision.boardChange !== 0 && <div><dt>Conselho</dt><dd>{points(decision.boardChange)} pts</dd></div>}
    </dl>
  );
}

export function DecisionHistory({ history }: { history: DecisionSummary[] }) {
  if (!history.length) return null;
  return (
    <section className="panel stack">
      <h2>Histórico de decisões</h2>
      <ol className="divide-y divide-border">
        {history.map((decision) => (
          <li className="grid gap-2 py-3 first:pt-0 last:pb-0" key={decision.id}>
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <strong>{decision.title}</strong>
              <time className="muted text-sm" dateTime={decision.gameDate}>{gameDate(decision.gameDate)}</time>
            </div>
            <p>{decision.message}</p>
            <DecisionImpact decision={decision} />
          </li>
        ))}
      </ol>
    </section>
  );
}
