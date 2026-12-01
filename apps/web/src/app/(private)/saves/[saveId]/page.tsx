import { randomUUID } from 'node:crypto';
import Link from 'next/link';
import type { Metadata } from 'next';
import { AdvanceDay } from '@/features/saves/advance-day';
import { DaySummary } from '@/features/saves/day-summary';
import { getDashboard } from '@/lib/api/saves';
import { gameDate, money } from '@/lib/format';

export const metadata: Metadata = { title: 'Visão geral' };

export default async function DashboardPage({ params }: { params: Promise<{ saveId: string }> }) {
  const { saveId } = await params;
  const save = await getDashboard(saveId);

  return (
    <>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="stack heading-stack">
          <h1>Visão geral</h1>
          <time className="muted" dateTime={save.currentDate}>{gameDate(save.currentDate)}</time>
        </div>
        <AdvanceDay key={`${save.id}:${save.revision}`} save={save} requestId={randomUUID()} />
      </div>
      <dl className="metrics-grid">
        <div className="panel stack metric">
          <dt>Caixa disponível</dt><dd>{money(save.cashCents)}</dd>
        </div>
        <div className="panel stack metric">
          <dt>Orçamento de futebol</dt><dd>{money(save.footballBudgetCents)}</dd>
        </div>
        <div className="panel stack metric">
          <dt>Apoio da torcida</dt><dd>{save.fanSupport}<span className="muted text-base">/100</span></dd>
        </div>
      </dl>
      <section className="panel stack">
        <h2>Próximo compromisso</h2>
        {save.nextItem ? (
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <p className="font-semibold">{save.nextItem.title}</p>
              <time className="muted" dateTime={save.nextItem.date}>{gameDate(save.nextItem.date)}</time>
            </div>
            <Link className="text-link" href={`/saves/${save.id}/calendario`}>Ver calendário</Link>
          </div>
        ) : <p className="muted">Nenhum compromisso agendado.</p>}
      </section>
      {save.lastTurn && <DaySummary day={save.lastTurn} saveId={save.id} />}
    </>
  );
}
