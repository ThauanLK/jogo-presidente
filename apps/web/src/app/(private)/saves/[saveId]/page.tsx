import { randomUUID } from 'node:crypto';
import Link from 'next/link';
import type { Metadata } from 'next';
import { AdvanceDay } from '@/features/saves/advance-day';
import { DaySummary } from '@/features/saves/day-summary';
import { DecisionImpact, objectiveLabel, objectiveStatus } from '@/features/saves/decision-impact';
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
          <dt>Caixa atual</dt><dd>{money(save.cashCents)}</dd>
          {save.heldCashCents !== '0' && <dd className="muted !text-sm">{money((BigInt(save.cashCents) - BigInt(save.heldCashCents)).toString())} livres</dd>}
        </div>
        <div className="panel stack metric">
          <dt>Verba para transferências</dt><dd>{money(save.footballBudgetCents)}</dd>
        </div>
        <div className="panel stack metric">
          <dt>Reserva financeira</dt><dd>{money(save.reserveCents)}</dd>
        </div>
        {save.debtCents !== '0' && <div className="panel stack metric">
          <dt>Dívida orçamentária</dt><dd>{money(save.debtCents)}</dd>
        </div>}
        <div className="panel stack metric">
          <dt>Apoio da torcida</dt><dd>{save.fanSupport}<span className="muted text-base">/100</span></dd>
        </div>
        <div className="panel stack metric">
          <dt>Confiança do conselho</dt><dd>{save.boardConfidence}<span className="muted text-base">/100</span></dd>
        </div>
      </dl>
      <section className="panel stack">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2>Presidência</h2>
          <Link className="text-link" href={`/saves/${save.id}/caixa-de-entrada`}>
            {save.pendingDecisions ? (save.pendingDecisions === 1 ? '1 solicitação pendente' : `${save.pendingDecisions} solicitações pendentes`) : 'Caixa de Entrada'}
          </Link>
        </div>
        {save.objective && (
          <p><strong>{objectiveLabel(save.objective.targetPosition)}</strong> · {objectiveStatus[save.objective.status]}
            {save.objective.position !== null && ` · ${save.objective.position}º lugar`}</p>
        )}
        {save.lastDecision && (
          <div className="grid gap-2 border-t border-border pt-3">
            <p><strong>{save.lastDecision.title}</strong> · <time dateTime={save.lastDecision.gameDate}>{gameDate(save.lastDecision.gameDate)}</time></p>
            <p className="muted">{save.lastDecision.message}</p>
            <DecisionImpact decision={save.lastDecision} />
          </div>
        )}
      </section>
      <section className="panel stack">
        <h2>Próximo jogo</h2>
        {save.nextItem ? (
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <p className="font-semibold">{save.nextItem.title}</p>
              <time className="muted" dateTime={save.nextItem.date}>{gameDate(save.nextItem.date)}</time>
            </div>
            <Link className="text-link" href={`/saves/${save.id}/calendario`}>Ver calendário</Link>
          </div>
        ) : <p className="muted">Nenhum jogo agendado.</p>}
      </section>
      {save.lastTurn && <DaySummary day={save.lastTurn} saveId={save.id} />}
    </>
  );
}
