import { createHash } from 'node:crypto';
import { addDays, type Fixture, type LeagueClub, type Score } from './league';

export const competitionKinds = ['league', 'second-division', 'third-division', 'national', 'continental', 'atlantic', 'intercontinental'] as const;
export type CompetitionKind = typeof competitionKinds[number];

export const competitionNames: Record<CompetitionKind, string> = {
  league: 'Liga Regional',
  'second-division': 'Liga Regional · Série B',
  'third-division': 'Liga Regional · Série C',
  national: 'Copa Nacional',
  continental: 'Copa Continental',
  atlantic: 'Copa Atlântica',
  intercontinental: 'Desafio Intercontinental',
};

export const roundRobinKinds: CompetitionKind[] = ['league', 'second-division', 'third-division'];

export function isLeague(kind: string) {
  return roundRobinKinds.some((league) => league === kind);
}

type CupResult = Score & { homeClubId: string; awayClubId: string };

export function winnerOf({ homeGoals, awayGoals, shootoutWinnerId, homeClubId, awayClubId }: CupResult) {
  if (homeGoals === awayGoals) return shootoutWinnerId ?? null;
  return homeGoals > awayGoals ? homeClubId : awayClubId;
}

export function shootoutWinner(seed: string, fixture: Fixture, score: Score) {
  if (!fixture.phase || score.homeGoals !== score.awayGoals) return null;
  const coin = createHash('sha256').update(seed + ':shootout:' + fixture.id).digest()[0] % 2;
  return coin === 0 ? fixture.home.id : fixture.away.id;
}

export function cupSchedule(editionId: string, opensOn: Date, clubs: LeagueClub[], results: CupResult[]): Fixture[] {
  if (clubs.length !== 4) return [];
  const fixture = (home: LeagueClub, away: LeagueClub, round: number): Fixture => ({
    id: `${editionId}:${home.id}:${away.id}`, round, gameDate: addDays(opensOn, (round - 1) * 7),
    home, away, phase: round === 1 ? 'Semifinal' : 'Final',
  });
  const semifinals = [fixture(clubs[0], clubs[3], 1), fixture(clubs[1], clubs[2], 1)];
  const finalists = semifinals.map(({ home, away }) => {
    const result = results.find(({ homeClubId, awayClubId }) => homeClubId === home.id && awayClubId === away.id);
    if (!result) return undefined;
    const id = winnerOf(result);
    return clubs.find((club) => club.id === id);
  });
  const [home, away] = finalists;
  return home && away ? [...semifinals, fixture(home, away, 2)] : semifinals;
}
