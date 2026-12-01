import type { Fixture, League } from '@jogo/api-client';
import { gameDate } from '@/lib/format';

export function MatchList({ matches }: { matches: Fixture[] }) {
  return (
    <ul className="divide-y divide-border">
      {matches.map(({ id, gameDate: date, home, away, round, score }) => (
        <li key={id} className="overview-row">
          <div>
            <p className={home.isManaged || away.isManaged ? 'font-semibold' : undefined}>
              {home.name} {score ? `${score.homeGoals} × ${score.awayGoals}` : '×'} {away.name}
            </p>
            <p className="muted text-sm">Rodada {round} · <time dateTime={date}>{gameDate(date)}</time></p>
          </div>
          <span className="muted text-sm">{score ? 'Encerrada' : 'Agendada'}</span>
        </li>
      ))}
    </ul>
  );
}

export function LeagueTable({ league }: { league: League }) {
  return (
    <>
      <section className="panel stack">
        <div>
          <h2>{league.name}</h2>
          <p className="muted text-sm">Temporada {league.season}</p>
        </div>
        <div className="overflow-x-auto">
          <table className="league-table">
            <caption className="sr-only">Classificação da {league.name}</caption>
            <thead>
              <tr>
                <th scope="col">Pos.</th><th scope="col">Clube</th><th scope="col" title="Jogos">J</th>
                <th scope="col" title="Vitórias">V</th><th scope="col" title="Empates">E</th>
                <th scope="col" title="Derrotas">D</th><th scope="col" title="Saldo de gols">SG</th><th scope="col">Pts.</th>
              </tr>
            </thead>
            <tbody>
              {league.standings.map((row) => (
                <tr key={row.club.id} className={row.club.isManaged ? 'managed-club' : undefined}>
                  <td>{row.position}</td><th scope="row">{row.club.name}</th><td>{row.played}</td><td>{row.won}</td>
                  <td>{row.drawn}</td><td>{row.lost}</td><td>{row.goalDifference}</td><td><strong>{row.points}</strong></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="muted text-sm">Desempate por saldo de gols e gols marcados.</p>
      </section>
      <section className="panel stack">
        <h2>Partidas</h2>
        {league.fixtures.length > 0 ? <MatchList matches={league.fixtures} /> : <p className="muted">Nenhuma partida agendada.</p>}
      </section>
    </>
  );
}
