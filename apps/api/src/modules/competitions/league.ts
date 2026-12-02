import { createHash } from 'node:crypto';

export interface LeagueClub {
  id: string;
  name: string;
  isManaged: boolean;
}

export interface Fixture {
  id: string;
  round: number;
  gameDate: Date;
  home: LeagueClub;
  away: LeagueClub;
  phase?: 'Semifinal' | 'Final';
}

export interface Score {
  homeGoals: number;
  awayGoals: number;
  shootoutWinnerId?: string | null;
}

interface OfficialScore extends Score {
  homeClubId: string;
  awayClubId: string;
}

export function addDays(date: Date, days: number): Date {
  const next = new Date(date);
  next.setUTCDate(next.getUTCDate() + days);
  return next;
}

function compareClubs(left: LeagueClub, right: LeagueClub): number {
  return left.name.localeCompare(right.name, 'pt-BR') || left.id.localeCompare(right.id);
}

export function leagueSchedule(editionId: string, season: number, clubs: LeagueClub[], opensOn?: Date | null): Fixture[] {
  if (clubs.length < 2) return [];
  const rotation: (LeagueClub | null)[] = [...clubs].sort((left, right) =>
    Number(right.isManaged) - Number(left.isManaged) || compareClubs(left, right),
  );
  if (rotation.length % 2) rotation.push(null);
  const rounds = rotation.length - 1;
  const openingDate = opensOn ?? new Date(Date.UTC(season, 0, 10));
  const firstLeg: Fixture[] = [];

  for (let week = 0; week < rounds; week++) {
    const gameDate = addDays(openingDate, week * 7);
    for (let pair = 0; pair < rotation.length / 2; pair++) {
      const first = rotation[pair];
      const second = rotation[rotation.length - 1 - pair];
      if (!first || !second) continue;
      const [home, away] = (week + pair) % 2 === 0 ? [first, second] : [second, first];
      firstLeg.push({ id: `${editionId}:${home.id}:${away.id}`, round: week + 1, gameDate, home, away });
    }
    rotation.splice(1, 0, rotation.pop()!);
  }

  return firstLeg.concat(firstLeg.map(({ round, gameDate, home, away }) => ({
    id: `${editionId}:${away.id}:${home.id}`,
    round: round + rounds,
    gameDate: addDays(gameDate, rounds * 7),
    home: away,
    away: home,
  })));
}

export function leagueStandings(clubs: LeagueClub[], results: OfficialScore[]) {
  const rows = new Map(clubs.map((club) => [club.id, {
    club, played: 0, won: 0, drawn: 0, lost: 0, goalsFor: 0, goalsAgainst: 0, goalDifference: 0, points: 0,
  }]));

  for (const { homeClubId, awayClubId, homeGoals, awayGoals } of results) {
    for (const [id, scored, conceded] of [[homeClubId, homeGoals, awayGoals], [awayClubId, awayGoals, homeGoals]] as const) {
      const row = rows.get(id)!;
      row.played++;
      row.goalsFor += scored;
      row.goalsAgainst += conceded;
      row.goalDifference += scored - conceded;
      if (scored > conceded) {
        row.won++;
        row.points += 3;
      } else if (scored === conceded) {
        row.drawn++;
        row.points++;
      } else {
        row.lost++;
      }
    }
  }

  return [...rows.values()].sort((left, right) =>
    right.points - left.points || right.goalDifference - left.goalDifference ||
    right.goalsFor - left.goalsFor || compareClubs(left.club, right.club),
  ).map((row, index) => ({ ...row, position: index + 1 }));
}

function goals(mean: number, draw: number): number {
  const rate = Math.max(0.25, Math.min(3.8, mean));
  let probability = Math.exp(-rate);
  let cumulative = probability;
  let count = 0;
  while (draw >= cumulative && count < 9) {
    probability *= rate / ++count;
    cumulative += probability;
  }
  return count;
}

export function simulateMatch(seed: string, rulesetVersion: number, fixtureId: string, homeStrength: number, awayStrength: number): Score {
  const draw = createHash('sha256').update(`${seed}:${rulesetVersion}:${fixtureId}`).digest();
  const advantage = (homeStrength - awayStrength) * 0.035;
  return {
    homeGoals: goals(1.55 + advantage, draw.readUInt32BE(0) / 2 ** 32),
    awayGoals: goals(1.15 - advantage, draw.readUInt32BE(4) / 2 ** 32),
  };
}
