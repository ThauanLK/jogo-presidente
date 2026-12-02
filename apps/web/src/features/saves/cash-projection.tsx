import type { CashProjection } from '@jogo/api-client';
import { gameDate, money } from '@/lib/format';

export function CashProjectionPanel({ projection }: { projection: CashProjection }) {
  const free = (BigInt(projection.cashCents) - BigInt(projection.heldCashCents)).toString();
  return (
    <section className="panel stack">
      <div>
        <h2>Projeção de caixa</h2>
        <p className="muted text-sm">Valores de transferências e obras confirmadas, por data de liquidação.</p>
      </div>
      <dl className="day-finances">
        <div><dt>Caixa atual</dt><dd>{money(projection.cashCents)}</dd></div>
        <div><dt>Caixa comprometido</dt><dd>{money(projection.heldCashCents)}</dd></div>
        <div><dt>Livre para novas despesas</dt><dd>{money(free)}</dd></div>
      </dl>
      {projection.days.length > 0 ? (
        <ol className="divide-y divide-border">
          {projection.days.map(({ date, balanceCents, entries }) => (
            <li className="grid gap-2 py-3 first:pt-0 last:pb-0" key={date}>
              <div className="flex flex-wrap justify-between gap-2">
                <strong><time dateTime={date}>{gameDate(date)}</time></strong>
                <span>Saldo projetado {money(balanceCents)}</span>
              </div>
              <ul>{entries.map(({ id, description, amountCents }) => <li key={id} className="muted text-sm">
                {description} · {BigInt(amountCents) > 0n && '+'}{money(amountCents)}
              </li>)}</ul>
            </li>
          ))}
        </ol>
      ) : <p className="muted">Nenhuma movimentação confirmada em aberto.</p>}
    </section>
  );
}
