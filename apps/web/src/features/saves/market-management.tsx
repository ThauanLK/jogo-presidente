import { randomUUID } from 'node:crypto';
import type { Market } from '@jogo/api-client';
import Link from 'next/link';
import { gameDate, money } from '@/lib/format';
import { ManagementAction } from './management-action';
import { DecisionForm } from './decision-form';

const statusLabels: Record<Market['offers'][number]['status'], string> = {
  countered: 'Contraproposta', agreed: 'Agendada', completed: 'Concluída', rejected: 'Recusada pelo clube',
  expired: 'Vencida', withdrawn: 'Recusada pela presidência',
};
const ratings = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1 });

export function MarketManagement({ saveId, market, search, section }: { saveId: string; market: Market; search: string; section: string }) {
  const { revision, windowOpen, closesOn, nextOpening, delegatedLimitCents, transferBudgetCents, purchaseLimitCents,
    effectiveDelegatedLimitCents, players, offers: allOffers, loans, page, pageCount } = market;
  const offers = allOffers.filter(o => (o.status === "countered" || o.status === "agreed") === (section === "negociacoes"));
  const action = { saveId, revision, action: 'market' as const };
  const groups = [
    { title: section === 'observados' ? 'Jogadores observados' : section === 'compras' ? 'Disponíveis para compra' : 'Jogadores para observar', players: players.filter(({ ownPlayer }) => !ownPlayer), prospects: true },
    { title: 'Jogadores do clube', players: players.filter(({ ownPlayer }) => ownPlayer), prospects: false },
  ];
  const pageLink = (number: number) => `?${new URLSearchParams({ secao: section, q: search, pagina: String(number) })}#jogadores`;
  return (
    <>
      <nav aria-label="Seções do mercado" className="panel flex flex-wrap gap-4">
        {Object.entries({ explorar: 'Explorar', observados: 'Observados', compras: 'Disponíveis para compra', transferencias: 'Lista de transferências', emprestimos: 'Empréstimos', negociacoes: 'Negociações em andamento' }).map(([id, label]) =>
          <Link className={section === id ? "font-bold underline" : "text-link"} aria-current={section === id ? 'page' : undefined} key={id} href={`?secao=${id}`}>{label}</Link>)}
      </nav>
      <section className="panel stack">
        <div>
          <h2>Janela de transferências</h2>
          {windowOpen && closesOn ? <p>Aberta até <time dateTime={closesOn}>{gameDate(closesOn)}</time>.</p> :
            <p>Fechada. {nextOpening && <>Próxima abertura em <time dateTime={nextOpening}>{gameDate(nextOpening)}</time>.</>}</p>}
        </div>
        <div className="grid gap-2 border-t border-border pt-3">
          <dl className="day-finances">
            <div><dt>Verba disponível para transferências</dt><dd>{money(transferBudgetCents)}</dd></div>
            <div><dt>Teto de compra hoje</dt><dd>{money(purchaseLimitCents)}</dd></div>
          </dl>
          <Link className="text-link" href={`/saves/${encodeURIComponent(saveId)}/financas#orcamento`}>Ajustar alocação em Finanças</Link>
        </div>
        <div className="grid gap-2 border-t border-border pt-3">
          <h3 className="font-semibold">Alçada do diretor de futebol</h3>
          <p className="muted text-sm">Defina uma alçada dentro da verba de Transferências. O diretor pode aceitar contrapropostas de compra na janela conforme o caixa livre e a verba restante.</p>
          {delegatedLimitCents !== '0' && <p>Alçada configurada de {money(delegatedLimitCents)} · Teto atual de {money(effectiveDelegatedLimitCents)} por negociação.</p>}
          <div className="flex flex-wrap items-end gap-3">
            <ManagementAction key={`delegate:${revision}`} {...action} requestId={randomUUID()} choice="delegate" label="Salvar alçada"
              amountLabel="Limite por transferência" suggestedCents={delegatedLimitCents} maxAmountCents={transferBudgetCents} />
            {delegatedLimitCents !== '0' && <ManagementAction key={`disable:${revision}`} {...action} requestId={randomUUID()}
              choice="disable-delegation" label="Desativar delegação" />}
          </div>
        </div>
      </section>

      {groups.filter(g => g.prospects ? ['observados','compras','explorar'].includes(section) : section === 'transferencias').map((group) => (
        <section className="panel stack" key={group.title} id={group.prospects ? 'jogadores' : undefined}>
          <h2>{group.title}</h2>
          {group.prospects && <form className="flex flex-wrap items-end gap-3" method="get">
            <input type="hidden" name="secao" value={section} /><label className="field">Buscar por nome, clube ou posição
              <input type="search" name="q" defaultValue={search} maxLength={80} />
            </label>
            <button type="submit" className="primary-button">Buscar</button>
            {search && <Link className="text-link" href={`?secao=${section}#jogadores`}>Limpar busca</Link>}
          </form>}
          {group.players.length ? <ul className="divide-y divide-border">
            {group.players.map((player) => (
              <li key={player.id} className="grid gap-2 py-3 first:pt-0 last:pb-0">
                <div>
                  <strong>{player.name}</strong>
                  <p className="muted text-sm">{player.position} · {player.clubName}</p>
                </div>
                {player.skill !== null && player.marketValueCents && player.monthlyWageCents && (
                  <p className="muted text-sm">Força {player.skill}/100 · Avaliação {money(player.marketValueCents)} · {money(player.monthlyWageCents)} por mês</p>
                )}
                {player.scouting === 'unseen' && !player.onLoan && (
                  <ManagementAction key={`${player.id}:${revision}`} {...action} requestId={randomUUID()} choice="scout" entityId={player.id} label="Solicitar observação" />
                )}
                {player.scouting === 'pending' && player.readyOn && (
                  <p className="muted">Relatório previsto para <time dateTime={player.readyOn}>{gameDate(player.readyOn)}</time>.</p>
                )}
                {player.inNegotiation && <p className="muted">Negociação em andamento.</p>}
                {player.onLoan && <p className="muted">Empréstimo em andamento.</p>}
                {player.scouting === 'ready' && windowOpen && !player.inNegotiation && !player.onLoan && (
                  <ManagementAction key={`${player.id}:${revision}`} {...action} requestId={randomUUID()}
                    choice={player.ownPlayer ? 'sell' : 'buy'} entityId={player.id} label={player.ownPlayer ? 'Propor venda' : 'Propor compra'}
                    amountLabel="Valor da proposta" suggestedCents={player.marketValueCents ?? undefined}
                    maxAmountCents={player.ownPlayer ? undefined : purchaseLimitCents} />
                )}
                {windowOpen && player.loanOptions.length > 0 && <details className="mt-2">
                  <summary className="cursor-pointer font-medium">{player.ownPlayer ? 'Emprestar jogador' : 'Contratar por empréstimo'}</summary>
                  <div className="mt-2">
                    <DecisionForm key={`loan:${player.id}:${revision}`} {...action} requestId={randomUUID()}
                      entityId={player.id} choiceLabel="Prazo e taxa" submitLabel="Confirmar empréstimo"
                      options={player.loanOptions.map(({ duration, feeCents }) => ({ id: `loan-${duration}`, label: `${duration === 30 ? "1 mês" : duration === 180 ? "6 meses" : "Até o fim da temporada"} · ${money(feeCents)}` }))} />
                  </div>
                </details>}
              </li>
            ))}
          </ul> : <p className="muted">Nenhum jogador nesta lista.</p>}
          {group.prospects && pageCount > 1 && <nav className="flex flex-wrap items-center gap-4" aria-label="Páginas de jogadores">
            {page > 1 && <Link className="text-link" href={pageLink(page - 1)}>Anterior</Link>}
            <span className="muted">Página {page} de {pageCount}</span>
            {page < pageCount && <Link className="text-link" href={pageLink(page + 1)}>Próxima</Link>}
          </nav>}
        </section>
      ))}
      {section === 'emprestimos' && <section className="panel stack">
        <div>
          <h2>Empréstimos</h2>
          <p className="muted text-sm">O clube de origem mantém o contrato e os salários. O retorno ocorre na data prevista.</p>
        </div>
        {loans.length === 0 ? <p className="muted">Nenhum empréstimo registrado.</p> : <ul className="divide-y divide-border">
          {loans.map((loan) => <li className="overview-row" key={loan.id}>
            <div>
              <strong>{loan.playerName}</strong>
              <p className="muted text-sm">{loan.origin} → {loan.destination}</p>
              <p className="muted text-sm">{gameDate(loan.startsOn)} · {loan.returnedOn
                ? `Retornou em ${gameDate(loan.returnedOn)}` : `Retorno previsto para ${gameDate(loan.returnsOn)}`}</p>
            </div>
            <div>
              <p>{loan.appearances} jogos · {loan.wins} vitórias · {loan.draws} empates</p>
              <p className="muted text-sm">Taxa de {money(loan.feeCents)}{loan.averageRating !== null
                && ` · Nota média ${ratings.format(loan.averageRating)}/10`}</p>
            </div>
          </li>)}
        </ul>}
      </section>}
      {['transferencias','negociacoes'].includes(section) && <section className="panel stack">
        <h2>{section === 'negociacoes' ? 'Negociações em andamento' : 'Histórico de transferências'}</h2>
        {offers.length ? <ul className="divide-y divide-border">
          {offers.map((offer) => {
            const aboveLimit = offer.direction === 'buy' && BigInt(offer.priceCents) > BigInt(purchaseLimitCents);
            return (
              <li className="grid gap-2 py-3 first:pt-0 last:pb-0" key={offer.id}>
                <strong>{offer.direction === 'buy' ? 'Compra' : 'Venda'} de {offer.playerName} · {statusLabels[offer.status]}</strong>
                <p>{offer.counterparty} · {money(offer.priceCents)}</p>
                {offer.status === 'countered' && <p className="muted text-sm">Proposta inicial de {money(offer.proposedCents)}. Prazo até {gameDate(offer.expiresOn)}.</p>}
                {offer.effectiveOn && <p className="muted text-sm">Transferência em <time dateTime={offer.effectiveOn}>{gameDate(offer.effectiveOn)}</time>.</p>}
                {offer.status === 'countered' && windowOpen && (
                  <>
                    {aboveLimit && <p className="muted text-sm">O valor da contraproposta supera o teto de compra atual.</p>}
                    <div className="flex flex-wrap gap-2">
                      <ManagementAction key={`accept:${offer.id}:${revision}`} {...action} requestId={randomUUID()}
                        choice="accept" entityId={offer.id} label="Aceitar contraproposta" disabled={aboveLimit} />
                      <ManagementAction key={`decline:${offer.id}:${revision}`} {...action} requestId={randomUUID()}
                        choice="decline" entityId={offer.id} label="Recusar contraproposta" />
                    </div>
                  </>
                )}
              </li>
            );
          })}
        </ul> : <p className="muted">Nenhuma proposta registrada.</p>}
      </section>}
    </>
  );
}
