import { randomUUID } from 'node:crypto';
import type { Market } from '@jogo/api-client';
import Link from 'next/link';
import { gameDate, money } from '@/lib/format';
import { ManagementAction } from './management-action';

const statusLabels: Record<Market['offers'][number]['status'], string> = {
  countered: 'Contraproposta', agreed: 'Agendada', completed: 'Concluída', rejected: 'Recusada pelo clube',
  expired: 'Vencida', withdrawn: 'Recusada pela presidência',
};

export function MarketManagement({ saveId, market }: { saveId: string; market: Market }) {
  const { revision, windowOpen, closesOn, nextOpening, delegatedLimitCents, transferBudgetCents, purchaseLimitCents,
    effectiveDelegatedLimitCents, players, offers } = market;
  const action = { saveId, revision, action: 'market' as const };
  const groups = [
    { title: 'Jogadores para observar', players: players.filter(({ ownPlayer }) => !ownPlayer) },
    { title: 'Jogadores do clube', players: players.filter(({ ownPlayer }) => ownPlayer) },
  ];
  return (
    <>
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
      {groups.map((group) => (
        <section className="panel stack" key={group.title}>
          <h2>{group.title}</h2>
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
                {player.scouting === 'unseen' && (
                  <ManagementAction key={`${player.id}:${revision}`} {...action} requestId={randomUUID()} choice="scout" entityId={player.id} label="Solicitar observação" />
                )}
                {player.scouting === 'pending' && player.readyOn && (
                  <p className="muted">Relatório previsto para <time dateTime={player.readyOn}>{gameDate(player.readyOn)}</time>.</p>
                )}
                {player.inNegotiation && <p className="muted">Negociação em andamento.</p>}
                {player.scouting === 'ready' && windowOpen && !player.inNegotiation && (
                  <ManagementAction key={`${player.id}:${revision}`} {...action} requestId={randomUUID()}
                    choice={player.ownPlayer ? 'sell' : 'buy'} entityId={player.id} label={player.ownPlayer ? 'Propor venda' : 'Propor compra'}
                    amountLabel="Valor da proposta" suggestedCents={player.marketValueCents ?? undefined}
                    maxAmountCents={player.ownPlayer ? undefined : purchaseLimitCents} />
                )}
              </li>
            ))}
          </ul> : <p className="muted">Nenhum jogador nesta lista.</p>}
        </section>
      ))}
      <section className="panel stack">
        <h2>Propostas e transferências</h2>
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
      </section>
    </>
  );
}
