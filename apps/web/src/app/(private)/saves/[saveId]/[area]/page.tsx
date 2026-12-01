import { randomUUID } from 'node:crypto';
import type { OverviewItem } from '@jogo/api-client';
import { notFound, redirect } from 'next/navigation';
import { AdvanceDay } from '@/features/saves/advance-day';
import { areas } from '@/features/saves/areas';
import { LeagueTable } from '@/features/saves/league-table';
import { CoachManagement, FinanceManagement, ObjectiveManagement } from '@/features/saves/contextual-management';
import { getDashboard, getLeagues, getOverview, getPresidency } from '@/lib/api/saves';
import { gameDate, money } from '@/lib/format';

type AreaPageProps = { params: Promise<{ saveId: string; area: string }> };

export async function generateMetadata({ params }: AreaPageProps) {
  const { area } = await params;
  return { title: areas.find(({ slug }) => slug === area)?.title };
}

function ItemValue({ value, valueKind }: OverviewItem) {
  if (value === undefined) return null;
  switch (valueKind) {
    case 'money': return money(value);
    case 'date': return <time dateTime={value}>{gameDate(value)}</time>;
    case 'score': return `${value}/100`;
    default: return value;
  }
}

export default async function AreaPage({ params }: AreaPageProps) {
  const { saveId, area: slug } = await params;
  if (slug === 'eventos') redirect(`/saves/${encodeURIComponent(saveId)}/caixa-de-entrada`);
  const area = areas.find((item) => item.slug === slug);
  if (!area) notFound();
  if (slug === 'competicoes') {
    const [leagues, state] = await Promise.all([getLeagues(saveId), getPresidency(saveId)]);
    return (
      <>
        <h1>{area.title}</h1>
        <ObjectiveManagement saveId={saveId} state={state} />
        {leagues.length > 0 ? leagues.map((league) => <LeagueTable key={league.id} league={league} />) : (
          <p className="panel muted">{area.empty}</p>
        )}
      </>
    );
  }
  const [items, save, presidency] = await Promise.all([
    getOverview(saveId, area.slug),
    slug === 'calendario' ? getDashboard(saveId) : null,
    slug === 'financas' || slug === 'clube' ? getPresidency(saveId) : null,
  ]);

  return (
    <>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="stack heading-stack">
          <h1>{area.title}</h1>
          {save && <time className="muted" dateTime={save.currentDate}>{gameDate(save.currentDate)}</time>}
        </div>
        {save && <AdvanceDay key={`${save.id}:${save.revision}`} save={save} requestId={randomUUID()} />}
      </div>
      {presidency && slug === 'financas' && <FinanceManagement saveId={saveId} state={presidency} />}
      {presidency && slug === 'clube' && <CoachManagement saveId={saveId} state={presidency} />}
      <div className="panel area-panel">
        {items.length === 0 ? <p className="muted">{area.empty}</p> : (
          <ul className="divide-y divide-border">
            {items.map((item) => (
              <li key={item.id} className="overview-row">
                <div><p className="font-semibold">{item.label}</p><p className="muted">{item.detail}</p></div>
                <span className="overview-value"><ItemValue {...item} /></span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </>
  );
}
