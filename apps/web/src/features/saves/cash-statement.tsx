import type { CashStatement } from '@jogo/api-client';
import Link from 'next/link';
import { gameDate, money } from '@/lib/format';

export function CashStatementPanel({ statement }: { statement: CashStatement }) {
  const { entries, page, pageCount } = statement;
  return (
    <section id="extrato-do-caixa" className="panel stack scroll-mt-4" aria-labelledby="cash-statement-title">
      <div>
        <h2 id="cash-statement-title">Extrato do caixa</h2>
        <p className="muted text-sm">Entradas e saídas já registradas, das mais recentes às mais antigas.</p>
      </div>
      {entries.length ? (
        <ol className="divide-y divide-border">
          {entries.map(({ id, date, description, amountCents }) => {
            const amount = BigInt(amountCents);
            return (
              <li className="overview-row" key={id}>
                <div>
                  <p className="font-semibold">{description}</p>
                  <time className="muted text-sm" dateTime={date}>{gameDate(date)}</time>
                </div>
                <div className="text-sm sm:text-right">
                  <p className="muted">{amount < 0n ? 'Saída' : 'Entrada'}</p>
                  <p className={amount < 0n ? 'font-semibold tabular-nums text-red-800' : 'font-semibold tabular-nums text-emerald-800'}>
                    {amount > 0n && '+'}{money(amountCents)}
                  </p>
                </div>
              </li>
            );
          })}
        </ol>
      ) : <p className="muted">Nenhuma movimentação registrada no caixa.</p>}
      {pageCount > 1 && (
        <nav aria-label="Páginas do extrato" className="flex flex-wrap items-center gap-4">
          {page > 1 && <Link className="text-link" href={`?pagina=${page - 1}#extrato-do-caixa`}>Anterior</Link>}
          <span className="muted">Página {page} de {pageCount}</span>
          {page < pageCount && <Link className="text-link" href={`?pagina=${page + 1}#extrato-do-caixa`}>Próxima</Link>}
        </nav>
      )}
    </section>
  );
}
