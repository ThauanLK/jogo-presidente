import { randomUUID } from 'node:crypto';
import type { OverviewItem } from '@jogo/api-client';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { AdvanceDay } from '@/features/saves/advance-day';
import { areas } from '@/features/saves/areas';
import { LeagueTable } from '@/features/saves/league-table';
import { CoachManagement, FinanceManagement, ObjectiveManagement } from '@/features/saves/contextual-management';
import { CashProjectionPanel } from '@/features/saves/cash-projection';
import { CashStatementPanel } from '@/features/saves/cash-statement';
import { CareerClubPanel } from '@/features/saves/career-club';
import { CommercialManagementPanel } from '@/features/saves/commercial-management';
import { FacilityManagement } from '@/features/saves/facilities-management';
import { MarketManagement } from '@/features/saves/market-management';
import { getCareerClub, getCashProjection, getCashStatement, getCommercial, getCompetitionSeasons, getDashboard, getEconomy, getFacilities, getLeagues, getMarket, getOverview, getPresidency } from '@/lib/api/saves';
import { gameDate, money } from '@/lib/format';

type AreaPageProps = {
  params: Promise<{ saveId: string; area: string }>;
  searchParams: Promise<{ secao?: string | string[]; pagina?: string | string[]; temporada?: string | string[]; q?: string | string[] }>;
};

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
  if (slug === 'mercado') {
    const { pagina, q } = await searchParams;
    const requestedPage = typeof pagina === 'string' ? Number(pagina) : 1;
    const page = Number.isSafeInteger(requestedPage) && requestedPage > 0 ? requestedPage : 1;
    const rawSection = (await searchParams).secao;
    const section = typeof rawSection === 'string' && ['observados','compras','transferencias','emprestimos','negociacoes'].includes(rawSection) ? rawSection : 'explorar';
    const search = typeof q === 'string' ? q.trim().slice(0, 80) : '';
    return <><h1>{area.title}</h1><MarketManagement saveId={saveId} search={search} section={section} market={await getMarket(saveId, page, search, section)} /></>;
  }
  if (slug === 'instalacoes') return <><h1>{area.title}</h1><FacilityManagement saveId={saveId} management={await getFacilities(saveId)} /></>;
  if (slug === 'financas') {
    const { pagina } = await searchParams;
    const requestedPage = typeof pagina === 'string' ? Number(pagina) : 1;
    const page = Number.isSafeInteger(requestedPage) && requestedPage > 0 ? requestedPage : 1;
    const [state, projection, statement, commercial, economy] = await Promise.all([
      getPresidency(saveId), getCashProjection(saveId), getCashStatement(saveId, page), getCommercial(saveId), getEconomy(saveId),
    ]);
    return (
      <>
        <h1>{area.title}</h1>
        <nav className="flex flex-wrap gap-x-5 gap-y-2" aria-label="Nesta página">
          <a className="text-link" href="#extrato-do-caixa">Ver extrato do caixa</a>
          <a className="text-link" href="#orcamento">Ir para alocação do orçamento</a>
          <a className="text-link" href="#patrocinio">Patrocínio e sócio-torcedor</a>
        </nav>
        <section className="panel stack">
          <h2>Balanço da temporada {economy.season}</h2>
          <dl className="day-finances">
            <div><dt>Receitas</dt><dd>{money(economy.incomeCents)}</dd></div>
            <div><dt>Despesas</dt><dd>{money(economy.expensesCents)}</dd></div>
            <div><dt>Resultado</dt><dd>{money((BigInt(economy.incomeCents) - BigInt(economy.expensesCents)).toString())}</dd></div>
            <div><dt>Folha salarial</dt><dd>{money(economy.payrollCents)}</dd></div>
            <div><dt>Bilheteria</dt><dd>{money(economy.gateCents)}</dd></div>
            <div><dt>Patrocínios</dt><dd>{money(economy.sponsorshipCents)}</dd></div>
          </dl>
        </section>
        <CashProjectionPanel projection={projection} />
        <CashStatementPanel statement={statement} />
        <FinanceManagement saveId={saveId} state={state} />
        <CommercialManagementPanel saveId={saveId} commercial={commercial} />
      </>
    );
  }
  if (slug === 'competicoes') {
    const [seasons, query] = await Promise.all([getCompetitionSeasons(saveId), searchParams]);
    const requested = typeof query.temporada === 'string' ? Number(query.temporada) : NaN;
    const selected = seasons.includes(requested) ? requested : seasons[0];
    const [leagues, state] = await Promise.all([getLeagues(saveId, selected), selected === seasons[0] ? getPresidency(saveId) : null]);
    return (
      <>
        <h1>{area.title}</h1>
        {seasons.length > 1 && <nav aria-label="Temporadas" className="inbox-filters">
          {seasons.map((year) => <Link key={year} href={`?temporada=${year}`} aria-current={year === selected ? 'page' : undefined}>{year}</Link>)}
        </nav>}
        {state && <ObjectiveManagement saveId={saveId} state={state} />}
        {leagues.length > 0 ? leagues.map((league) => <LeagueTable key={league.id} league={league} />) : (
          <p className="panel muted">{area.empty}</p>
        )}
      </>
    );
  }
  const [items, save, presidency, career] = await Promise.all([
    getOverview(saveId, area.slug),
    slug === 'calendario' ? getDashboard(saveId) : null,
    slug === 'clube' ? getPresidency(saveId) : null,
    slug === 'clube' ? getCareerClub(saveId) : null,
  ]);
  const playerIds = new Set(career?.players.map(({ id }) => id));
  const overview = items.filter(({ id }) => !playerIds.has(id));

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
      {career && <CareerClubPanel saveId={saveId} career={career} actionKeys={Object.fromEntries(
        career.players.map(({ id }) => [id, { renew: randomUUID(), toggle: randomUUID(), promote: randomUUID(), decline: randomUUID() }])
      )} />}
      <div className="panel stack area-panel">
        {career && <h2>Comissão e direção</h2>}
        {overview.length === 0 ? <p className="muted">{area.empty}</p> : (
          <ul className="divide-y divide-border">
            {overview.map((item) => (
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
