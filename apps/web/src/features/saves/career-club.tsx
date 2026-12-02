import { randomUUID } from 'node:crypto';
import type { CareerClub } from '@jogo/api-client';
import { gameDate, money } from '@/lib/format';
import { ManagementAction } from './management-action';

type Player = CareerClub['players'][number];
const statusLabels: Record<Player['status'], string> = {
  academy: 'Em formação', professional: 'Elenco profissional', transferred: 'Transferido', released: 'Sem vínculo',
  'loaned-in': 'Recebido por empréstimo', 'loaned-out': 'Emprestado a outro clube',
};
const endLabels: Record<string, string> = { renewed: 'Renovado', expired: 'Vencido', transferred: 'Transferido' };

function PlayerProfile({ player, saveId, revision }: { player: Player; saveId: string; revision: number }) {
  const current = player.contracts.find(({ id }) => id === player.contractId);
  return (
    <details className="rounded-lg border border-border">
      <summary className="cursor-pointer px-4 py-3">
        <strong>{player.name}</strong>
        <span className="muted ml-3 text-sm">{player.position} · Força {player.skill}/100 · {statusLabels[player.status]}</span>
        {player.canPromote && <span className="ml-3 text-sm font-semibold text-emerald-800">Pronto para promoção</span>}
      </summary>
      <div className="stack border-t border-border p-4">
        {player.loanReturnsOn && <p>Retorno do empréstimo previsto para <time dateTime={player.loanReturnsOn}>{gameDate(player.loanReturnsOn)}</time>.</p>}
        {player.joinedOn && <dl className="day-finances">
          <div><dt>Entrada na base</dt><dd><time dateTime={player.joinedOn}>{gameDate(player.joinedOn)}</time></dd></div>
          {player.technique !== null && <div><dt>Técnica</dt><dd>{player.technique}/100</dd></div>}
          {player.fitness !== null && <div><dt>Físico</dt><dd>{player.fitness}/100</dd></div>}
          {player.promotedOn && <div><dt>Promoção ao profissional</dt><dd><time dateTime={player.promotedOn}>{gameDate(player.promotedOn)}</time></dd></div>}
        </dl>}
        {player.canPromote && <ManagementAction key={`promote:${revision}`} saveId={saveId} revision={revision} requestId={randomUUID()}
          action="academy" choice="promote" entityId={player.id} label="Promover ao profissional" />}
        {player.academyStats.length > 0 && <div>
          <h3 className="font-semibold">Histórico na base</h3>
          <ul className="mt-2 divide-y divide-border">
            {player.academyStats.map(({ season, appearances, goals, assists, initialSkill, finalSkill }) => (
              <li key={season} className="overview-row">
                <strong>{season}</strong>
                <span>{appearances} jogos · {goals} gols · {assists} assistências</span>
                <span className="muted text-sm">Força {initialSkill} → {finalSkill}</span>
              </li>
            ))}
          </ul>
        </div>}
        {current && <div className="grid gap-2">
          <h3 className="font-semibold">Contrato vigente</h3>
          <p>{money(current.monthlyWageCents)} por mês · Até <time dateTime={current.endsOn}>{gameDate(current.endsOn)}</time></p>
          <p className="muted text-sm">Renovação automática {current.autoRenew ? 'ativada' : 'desativada'}. A renovação manual abre nos 60 dias anteriores ao vencimento.</p>
          <div className="flex flex-wrap gap-2">
            {player.canRenew && <ManagementAction key={`renew:${revision}`} saveId={saveId} revision={revision} requestId={randomUUID()}
              action="contract" choice="renew" entityId={player.id} label="Renovar por mais uma temporada" />}
            <ManagementAction key={`auto:${revision}`} saveId={saveId} revision={revision} requestId={randomUUID()}
              action="contract" choice={current.autoRenew ? 'disable-renewal' : 'enable-renewal'} entityId={player.id}
              label={current.autoRenew ? 'Desativar renovação automática' : 'Ativar renovação automática'} />
          </div>
        </div>}
        {player.contracts.length > 0 && <div>
          <h3 className="font-semibold">Histórico contratual</h3>
          <ul className="mt-2 divide-y divide-border">
            {player.contracts.map(({ id, clubName, startsOn, endsOn, closedOn, endReason, monthlyWageCents }) => (
              <li key={id} className="overview-row">
                <div>
                  <strong>{clubName} · {closedOn && endReason ? endLabels[endReason] ?? 'Encerrado' : 'Vigente'}</strong>
                  <p className="muted text-sm">{gameDate(startsOn)} até {gameDate(closedOn ?? endsOn)}</p>
                </div>
                <span>{money(monthlyWageCents)} por mês</span>
              </li>
            ))}
          </ul>
        </div>}
      </div>
    </details>
  );
}

export function CareerClubPanel({ saveId, career }: { saveId: string; career: CareerClub }) {
  const academy = career.players.filter(({ status }) => status === 'academy');
  const professionals = career.players.filter(({ status }) => status === 'professional' || status === 'loaned-in');
  const outgoing = career.players.filter(({ status }) => status === 'loaned-out');
  const formerPlayers = career.players.filter(({ status }) => status === 'released' || status === 'transferred');
  return (
    <>
      <section className="panel stack">
        <div>
          <h2>Categorias de base</h2>
          <p className="muted text-sm">Os atletas evoluem todo mês. O CT da Base melhora o treino e a captação semestral. A promoção exige força 55 e dois jogos pela base.</p>
        </div>
        {academy.length ? academy.map((player) => <PlayerProfile key={player.id} player={player} saveId={saveId} revision={career.revision} />)
          : <p className="muted">A próxima turma chega no primeiro dia de um mês de jogo.</p>}
      </section>
      <section className="panel stack">
        <div>
          <h2>Elenco e contratos</h2>
          <p className="muted text-sm">{professionals.length} {professionals.length === 1 ? 'jogador profissional' : 'jogadores profissionais'}</p>
        </div>
        {professionals.length > 0 && professionals.map((player) => <PlayerProfile key={player.id} player={player} saveId={saveId} revision={career.revision} />)}
        {outgoing.length > 0 && <div className="grid gap-2">
          <h3 className="font-semibold">Emprestados a outros clubes</h3>
          {outgoing.map((player) => <PlayerProfile key={player.id} player={player} saveId={saveId} revision={career.revision} />)}
        </div>}
        {formerPlayers.length > 0 && <details className="border-t border-border pt-3">
          <summary className="cursor-pointer font-semibold">Histórico de ex-jogadores do clube</summary>
          <div className="mt-3 grid gap-2">
            {formerPlayers.map((player) => <PlayerProfile key={player.id} player={player} saveId={saveId} revision={career.revision} />)}
          </div>
        </details>}
      </section>
    </>
  );
}
