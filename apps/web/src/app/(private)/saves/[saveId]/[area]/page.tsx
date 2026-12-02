import { randomUUID } from 'node:crypto';
import type { OverviewItem } from '@jogo/api-client';
import { notFound, redirect } from 'next/navigation';
import { AdvanceDay } from '@/features/saves/advance-day';
import { areas } from '@/features/saves/areas';
import { LeagueTable } from '@/features/saves/league-table';
import { CoachManagement, FinanceManagement, ObjectiveManagement } from '@/features/saves/contextual-management';
import { CashProjectionPanel } from '@/features/saves/cash-projection';
import { CashStatementPanel } from '@/features/saves/cash-statement';
import { FacilityManagement } from '@/features/saves/facilities-management';
import { MarketManagement } from '@/features/saves/market-management';
import { getCashProjection, getCashStatement, getDashboard, getFacilities, getLeagues, getMarket, getOverview, getPresidency } from '@/lib/api/saves';
import { gameDate, money } from '@/lib/format';

type AreaPageProps = { params: Promise<{ saveId: string; area: string }>; searchParams: Promise<{ pagina?: string | string[] }> };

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

export default async function AreaPage({ params, searchParams }: AreaPageProps) {
  const { saveId, area: slug } = await params;
  if (slug === 'eventos') redirect(`/saves/${encodeURIComponent(saveId)}/caixa-de-entrada`);
  const area = areas.find((item) => item.slug === slug);
  if (!area) notFound();
  if (slug === 'mercado') return <><h1>{area.title}</h1><MarketManagement saveId={saveId} market={await getMarket(saveId)} /></>;
  if (slug === 'instalacoes') return <><h1>{area.title}</h1><FacilityManagement saveId={saveId} management={await getFacilities(saveId)} /></>;
  if (slug === 'financas') {
    const { pagina } = await searchParams;
    const requestedPage = typeof pagina === 'string' ? Number(pagina) : 1;
    const page = Number.isSafeInteger(requestedPage) && requestedPage > 0 ? requestedPage : 1;
    const [state, projection, statement] = await Promise.all([
      getPresidency(saveId), getCashProjection(saveId), getCashStatement(saveId, page),
    ]);
    return (
      <>
        <h1>{area.title}</h1>
        <nav className="flex flex-wrap gap-x-5 gap-y-2" aria-label="Nesta página">
          <a className="text-link" href="#extrato-do-caixa">Ver extrato do caixa</a>
          <a className="text-link" href="#orcamento">Ir para alocação do orçamento</a>
        </nav>
        <CashProjectionPanel projection={projection} />
        <CashStatementPanel statement={statement} />
        <FinanceManagement saveId={saveId} state={state} />
      </>
    );
  }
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
    slug === 'clube' ? getPresidency(saveId) : null,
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
