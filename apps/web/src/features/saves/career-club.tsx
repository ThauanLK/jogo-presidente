'use client';

import { useState, useEffect, useRef } from 'react';
import { DecisionSubmission, cents } from './decision-form';
import type { CareerClub } from '@jogo/api-client';
import { gameDate, money } from '@/lib/format';
import { ManagementAction } from './management-action';

type ActionKeys = { renew: string; toggle: string; promote: string; decline: string };
type Player = CareerClub['players'][number];
const statusLabels: Record<Player['status'], string> = {
  academy: 'Em formação', professional: 'Elenco profissional', transferred: 'Transferido', released: 'Sem vínculo',
  'loaned-in': 'Recebido por empréstimo', 'loaned-out': 'Emprestado a outro clube',
};
function contractStatus(player: Player) {
  if (player.renewalPending) return 'Renovação proposta';
  if (player.canRenew) return 'Próximo do vencimento';
  if (player.status === 'professional') return 'Contrato vigente';
  return statusLabels[player.status];
}

const endLabels: Record<string, string> = { renewed: 'Renovado', expired: 'Vencido', transferred: 'Transferido' };

function RenewalForm({ player, saveId, revision, keys }: { player: Player; saveId: string; revision: number; keys: ActionKeys }) {
  const current = player.contracts.find(c => c.id === player.contractId)!;
  return <DecisionSubmission saveId={saveId} revision={revision} action="contract" requestId={keys.renew} submitLabel="Aceitar termos"
    fields={form => ({ entityId: player.id, choice: 'renew', terms: {
      seasons: Number(form.get('seasons')), monthlyWageCents: cents(String(form.get('salary'))),
      signingBonusCents: Number(form.get('bonus')) === 0 ? '0' : cents(String(form.get('bonus'))), autoRenew: form.has('auto'),
    } })}>
    <label className="field">Temporadas adicionais<input name="seasons" type="number" min="1" max="5" defaultValue="1" required /></label>
    <label className="field">Salário mensal (R$)<input name="salary" type="number" min=".04" step=".04" defaultValue={Number(current.monthlyWageCents)/100} required /></label>
    <label className="field">Luvas (R$)<input name="bonus" type="number" min="0" step=".01" defaultValue="0" required /></label>
    <label><input name="auto" type="checkbox" defaultChecked={current.autoRenew} /> Renovação automática no próximo contrato</label>
  </DecisionSubmission>;
}

function PlayerProfile({ player, saveId, revision, keys }: { player: Player; saveId: string; revision: number; keys: ActionKeys }) {
  const current = player.contracts.find(({ id }) => id === player.contractId);
  return (
    <details className="rounded-lg border border-border">
      <summary className="cursor-pointer px-4 py-3">
        <strong>{player.name}</strong>
        <span className="muted ml-3 text-sm">{player.position} · {player.age} anos · Overall {player.skill} · Potencial {player.potential} · {contractStatus(player)}</span>
        {player.canPromote && <span className="ml-3 text-sm font-semibold text-emerald-800">Pronto para promoção</span>}
      </summary>
      <div className="stack border-t border-border p-4">
        <dl className="day-finances">
          <div><dt>Salário mensal</dt><dd>{money(player.monthlyWageCents)}</dd></div>
          <div><dt>Valor de mercado</dt><dd>{player.marketValueCents ? money(player.marketValueCents) : 'Sem avaliação'}</dd></div>
        </dl>
        {player.loanReturnsOn && <p>Retorno do empréstimo previsto para <time dateTime={player.loanReturnsOn}>{gameDate(player.loanReturnsOn)}</time>.</p>}
        {player.joinedOn && <dl className="day-finances">
          <div><dt>Entrada na base</dt><dd><time dateTime={player.joinedOn}>{gameDate(player.joinedOn)}</time></dd></div>
          {player.technique !== null && <div><dt>Técnica</dt><dd>{player.technique}/100</dd></div>}
          {player.fitness !== null && <div><dt>Físico</dt><dd>{player.fitness}/100</dd></div>}
          {player.promotedOn && <div><dt>Promoção ao profissional</dt><dd><time dateTime={player.promotedOn}>{gameDate(player.promotedOn)}</time></dd></div>}
        </dl>}
        {player.canPromote && <ManagementAction key={`promote:${revision}`} saveId={saveId} revision={revision} requestId={keys.promote}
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
          <p>Luvas de {money(current.signingBonusCents)}</p><p className="muted text-sm">Renovação automática {current.autoRenew ? 'ativada' : 'desativada'}. A renovação manual abre nos 60 dias anteriores ao vencimento.</p>
          <div className="flex flex-wrap gap-2">
            {player.canRenew && <RenewalForm keys={keys} key={revision} player={player} saveId={saveId} revision={revision} />}
            <ManagementAction key={`auto:${revision}`} saveId={saveId} revision={revision} requestId={keys.toggle}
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

export function CareerClubPanel({ saveId, career, actionKeys }: { saveId: string; career: CareerClub; actionKeys: Record<string, ActionKeys> }) {
  const [tab, setTab] = useState('professional');
  const [sort, setSort] = useState('name');
  const [reverse, setReverse] = useState(false);
  const [filter, setFilter] = useState('');
  const dialog = useRef<HTMLDialogElement>(null);
  const pending = career.players.filter(p => p.renewalPending);
  const first = pending[0];
  useEffect(() => { if (first && !dialog.current?.open) dialog.current?.showModal(); }, [first?.id]);
  const key = (p: Player) => {
    switch (sort) {
      case 'age': return p.age;
      case 'skill': return p.skill;
      case 'potential': return p.potential;
      case 'salary': return Number(p.monthlyWageCents);
      case 'value': return Number(p.marketValueCents);
      case 'position': return p.position;
      case 'status': return contractStatus(p);
      default: return p.name;
    }
  };
  const sorted = career.players.filter(p => (p.name + ' ' + p.position).toLocaleLowerCase('pt-BR').includes(filter.toLocaleLowerCase('pt-BR')))
    .sort((a,b) => {
      const x = key(a), y = key(b);
      const order = typeof x === 'number' && typeof y === 'number' ? x-y : String(x).localeCompare(String(y),'pt-BR');
      return (reverse ? -order : order) || a.name.localeCompare(b.name,'pt-BR') || a.id.localeCompare(b.id);
    });
  const academy = sorted.filter(({ status }) => status === 'academy');
  const professionals = sorted.filter(({ status }) => status === 'professional' || status === 'loaned-in');
  const outgoing = sorted.filter(({ status }) => status === 'loaned-out');
  const formerPlayers = sorted.filter(({ status }) => status === 'released' || status === 'transferred');
  return (
    <>
      {first && <dialog ref={dialog} className="panel m-auto max-w-lg" aria-label="Renegociação contratual">
        <h2>Renovação de {first.name}</h2><p>Ao vencer, a cláusula renova por uma temporada com o salário atual. Você pode revisar os termos ou recusar a renovação.</p>
        <RenewalForm keys={actionKeys[first.id]} key={career.revision} player={first} saveId={saveId} revision={career.revision} />
        <ManagementAction key={'refuse'+career.revision} saveId={saveId} revision={career.revision} requestId={actionKeys[first.id].decline} action="contract" entityId={first.id} choice="disable-renewal" label="Recusar renovação automática" />
        <button onClick={() => dialog.current?.close()}>Decidir depois</button>
      </dialog>}
      <section className="panel stack">
        <nav className="flex gap-4">{Object.entries({professional:'Profissionais', academy:'Categorias de base'}).map(([id,label]) => <button className={tab === id ? "primary-button" : "text-link"} key={id} aria-pressed={tab === id} onClick={()=>setTab(id)}>{label}</button>)}</nav>
        {first && <button onClick={()=>dialog.current?.showModal()}>Revisar renovações ({pending.length})</button>}
        <label className="field">Filtrar por nome ou posição<input value={filter} onChange={e=>setFilter(e.target.value)} /></label>
        <label className="field">Ordenar por<select value={sort} onChange={e=>setSort(e.target.value)}>{Object.entries({ name:'Nome', age:'Idade', skill:'Overall', potential:'Potencial', salary:'Salário', value:'Valor de mercado', position:'Posição', status:'Status contratual' }).map(([id,label])=><option key={id} value={id}>{label}</option>)}</select></label>
        <button onClick={()=>setReverse(!reverse)}>{reverse ? 'Ordem decrescente' : 'Ordem crescente'}</button>
      </section>
      {tab === 'academy' ? <section className="panel stack">
        <div>
          <h2>Categorias de base</h2>
          <p className="muted text-sm">Os atletas evoluem todo mês. O CT da Base melhora o treino e a captação semestral. A promoção exige força 55 e dois jogos pela base.</p>
        </div>
        {academy.length ? academy.map((player) => <PlayerProfile keys={actionKeys[player.id]} key={player.id} player={player} saveId={saveId} revision={career.revision} />)
          : <p className="muted">Nenhum atleta da base encontrado.</p>}
      </section> : <section className="panel stack">
        <div>
          <h2>Elenco e contratos</h2>
          <p className="muted text-sm">{professionals.length} {professionals.length === 1 ? 'jogador profissional' : 'jogadores profissionais'}</p>
        </div>
        {professionals.map((player) => <PlayerProfile keys={actionKeys[player.id]} key={player.id} player={player} saveId={saveId} revision={career.revision} />)}
        {outgoing.length > 0 && <div className="grid gap-2">
          <h3 className="font-semibold">Emprestados a outros clubes</h3>
          {outgoing.map((player) => <PlayerProfile keys={actionKeys[player.id]} key={player.id} player={player} saveId={saveId} revision={career.revision} />)}
        </div>}
        {formerPlayers.length > 0 && <details className="border-t border-border pt-3">
          <summary className="cursor-pointer font-semibold">Histórico de ex-jogadores do clube</summary>
          <div className="mt-3 grid gap-2">
            {formerPlayers.map((player) => <PlayerProfile keys={actionKeys[player.id]} key={player.id} player={player} saveId={saveId} revision={career.revision} />)}
          </div>
        </details>}
      </section>}
    </>
  );
}
