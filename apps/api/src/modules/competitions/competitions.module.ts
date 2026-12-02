import type { OverviewItem } from '@jogo/api-client';
import { Injectable, Module } from '@nestjs/common';
import { apiError } from '../../errors';
import type { Prisma } from '../../generated/prisma/client';
import { PrismaService } from '../../persistence/prisma.service';
import { dateKey, type SaveRecord } from '../../persistence/save-access';
import type { FixtureDto, LeagueDto } from './competitions.dto';
import { addDays, leagueSchedule, leagueStandings, simulateMatch, type Fixture, type Score } from './league';
import { createEdition, createOpeningStructure, expandCompetitionWorld } from './opening-structure';
import { cupSchedule, isLeague, roundRobinKinds, shootoutWinner, winnerOf, type CompetitionKind } from './regulations';

function describeFixture(fixture: Fixture, score?: Score): FixtureDto {
  return {
    ...fixture,
    gameDate: dateKey(fixture.gameDate),
    score: score ? { homeGoals: score.homeGoals, awayGoals: score.awayGoals, shootoutWinnerId: score.shootoutWinnerId ?? null } : null,
  };
}

const resultKey = ({ homeClubId, awayClubId }: { homeClubId: string; awayClubId: string }) => `${homeClubId}:${awayClubId}`;
const fixtureKey = ({ home, away }: Fixture) => `${home.id}:${away.id}`;

type Simulation = Pick<SaveRecord, 'id' | 'seed' | 'rulesetVersion'>;

function playFixture(save: Simulation, editionId: string, fixture: Fixture, strengths: ReadonlyMap<string, number>) {
  const homeStrength = strengths.get(fixture.home.id) ?? 60;
  const awayStrength = strengths.get(fixture.away.id) ?? 60;
  const score = simulateMatch(save.seed, save.rulesetVersion, fixture.id, homeStrength, awayStrength);
  return {
    saveId: save.id, editionId, homeClubId: fixture.home.id, awayClubId: fixture.away.id,
    gameDate: fixture.gameDate, ...score, homeStrength, awayStrength, rulesetVersion: save.rulesetVersion,
    shootoutWinnerId: shootoutWinner(save.seed, fixture, score),
  };
}

@Injectable()
export class CompetitionsService {
  constructor(private readonly db: PrismaService) {}

  private async loadEditions(db: Prisma.TransactionClient, where: Prisma.CompetitionEditionWhereInput, clubId?: string, take?: number) {
    const editions = await db.competitionEdition.findMany({
      where,
      select: {
        id: true, name: true, kind: true, season: true, opensOn: true,
        entries: { select: { club: { select: { id: true, name: true, isManaged: true } }, objective: { select: { targetPosition: true } } },
          orderBy: [{ seed: 'asc' }, { clubId: 'asc' }] },
        results: true,
      },
      orderBy: [{ season: 'desc' }, { id: 'asc' }],
      take,
    });

    return editions.sort((left, right) => right.season - left.season || Number(isLeague(right.kind)) - Number(isLeague(left.kind))
      || (left.opensOn?.getTime() ?? 0) - (right.opensOn?.getTime() ?? 0) || left.name.localeCompare(right.name, 'pt-BR'))
      .map(({ entries, ...edition }) => {
        const clubs = entries.map(({ club }) => club);
        const target = entries.find(({ club }) => club.id === clubId)?.objective?.targetPosition ?? Math.min(2, clubs.length);
        const schedule = isLeague(edition.kind) ? leagueSchedule(edition.id, edition.season, clubs, edition.opensOn)
          : cupSchedule(edition.id, edition.opensOn!, clubs, edition.results);
        return { ...edition, kind: edition.kind as CompetitionKind, clubs, target, schedule };
      });
  }

  async prepareSeason(tx: Prisma.TransactionClient, save: Simulation & Pick<SaveRecord, 'expandedWorld'>, clubId: string, gameDate: Date) {
    let previous = await tx.season.findFirst({ where: { saveId: save.id }, orderBy: { year: 'desc' } });
    if (!previous) {
      const opening = await tx.competitionEdition.findFirst({
        where: { saveId: save.id, kind: 'league' }, orderBy: { season: 'desc' }, select: { season: true },
      });
      const year = opening?.season ?? gameDate.getUTCFullYear();
      if (!opening) {
        const clubs = await tx.club.findMany({ where: { saveId: save.id }, select: { id: true } });
        await createEdition(tx, save.id, year, 'league', clubs.map(({ id }) => id), addDays(gameDate, 6));
      }
      await createOpeningStructure(tx, save.id, year, new Date(Date.UTC(year, 0, 4)), gameDate);
      previous = await tx.season.findUniqueOrThrow({ where: { saveId_year: { saveId: save.id, year } } });
    } else if (!save.expandedWorld) {
      await expandCompetitionWorld(tx, save.id, previous.year, gameDate);
    }
    const year = gameDate.getUTCFullYear();
    if (year <= previous.year) return null;

    const januaryOpening = new Date(Date.UTC(year, 0, 10));
    const opensOn = januaryOpening > gameDate ? januaryOpening : addDays(gameDate, 6);
    if (addDays(opensOn, 91).getUTCFullYear() !== year) return null;

    const previousLeagues = await this.loadEditions(tx, { saveId: save.id, season: previous.year, kind: { in: roundRobinKinds } });
    const rankings = new Map<string, string[]>();
    for (const { id, kind, results, schedule, clubs } of previousLeagues) {
      // Saves importados depois da última rodada podem ainda não ter resultados da divisão dos adversários.
      const recorded = new Set(results.map(resultKey));
      const missing = schedule.filter((fixture) => !recorded.has(fixtureKey(fixture)))
        .map((fixture) => playFixture(save, id, fixture, new Map()));
      if (missing.length) await tx.matchResult.createMany({ data: missing });
      rankings.set(kind, leagueStandings(clubs, [...results, ...missing]).map(({ club }) => club.id));
    }
    const top = rankings.get('league') ?? [];
    const middle = rankings.get('second-division') ?? [];
    const bottom = rankings.get('third-division') ?? [];
    const promoted = middle[0];
    const relegated = top.at(-1);
    const promotedToB = bottom[0];
    const relegatedToC = middle.at(-1);
    const swapAB = Boolean(promoted && relegated && middle.length >= 2);
    const swapBC = Boolean(promotedToB && relegatedToC && middle.length >= 2);
    const nextTop = swapAB ? [...top.slice(0, -1), promoted] : top;
    const nextMiddle = [...middle.slice(Number(swapAB), swapBC ? -1 : middle.length),
      ...(swapAB ? [relegated!] : []), ...(swapBC ? [promotedToB] : [])];
    const nextBottom = swapBC ? [...bottom.slice(1), relegatedToC!] : bottom;
    const guests = await tx.club.findMany({ where: { saveId: save.id, international: true }, select: { id: true, careerKey: true } });
    const cupEntries: [CompetitionKind, string[], string[], number][] = [
      ['national', [...top.slice(0, 2), ...middle.slice(0, 2)], [], 42],
      ['continental', top.slice(0, 2), ['pacifico', 'cordilheira'], 56],
      ['atlantic', top.slice(2, 4), ['farol', 'estuario'], 70],
      ['intercontinental', [...middle.slice(0, 1), ...bottom.slice(0, 1)], ['acacias', 'deserto'], 84],
    ];
    const closingDate = new Date(Date.UTC(previous.year, 11, 31));

    await tx.season.update({ where: { saveId_year: { saveId: save.id, year: previous.year } }, data: { closedOn: closingDate } });
    await tx.season.create({ data: { saveId: save.id, year, startsOn: gameDate } });
    const league = await createEdition(tx, save.id, year, 'league', nextTop, opensOn);
    const second = await createEdition(tx, save.id, year, 'second-division', nextMiddle, opensOn);
    const third = await createEdition(tx, save.id, year, 'third-division', nextBottom, opensOn);
    const qualifications: CompetitionKind[] = [];
    for (const [kind, domestic, invited, offset] of cupEntries) {
      const clubs = [...domestic, ...guests.filter(({ careerKey }) => invited.includes(careerKey ?? '')).map(({ id }) => id)];
      if (clubs.length !== 4) continue;
      await createEdition(tx, save.id, year, kind, clubs, addDays(opensOn, offset));
      if (clubs.includes(clubId)) qualifications.push(kind);
    }

    const managedLeague = nextTop.includes(clubId) ? league : nextMiddle.includes(clubId) ? second : nextBottom.includes(clubId) ? third : undefined;
    if (managedLeague) await tx.seasonObjective.create({
      data: { saveId: save.id, editionId: managedLeague.id, clubId, targetPosition: Math.min(2,
        (managedLeague === league ? nextTop : managedLeague === second ? nextMiddle : nextBottom).length) },
    });
    return {
      year,
      movement: swapAB && clubId === promoted || swapBC && clubId === promotedToB ? 'promoted'
        : swapAB && clubId === relegated || swapBC && clubId === relegatedToC ? 'relegated' : 'stayed',
      division: managedLeague?.kind as CompetitionKind | undefined,
      qualifications,
    } as const;
  }

  async seasonObjective(db: Prisma.TransactionClient, saveId: string, clubId: string) {
    const editions = await this.loadEditions(db, { saveId, kind: { in: roundRobinKinds }, entries: { some: { clubId } } }, clubId, 1);
    const league = editions.find(({ schedule }) => schedule.length > 0);
    if (!league) return null;
    const position = leagueStandings(league.clubs, league.results).find(({ club }) => club.id === clubId)?.position ?? null;
    const finished = league.results.length === league.schedule.length;
    const status = finished ? (position !== null && position <= league.target ? 'achieved' : 'missed') :
      league.results.length ? 'in-progress' : 'pending';
    return {
      editionId: league.id, leagueName: league.name, season: league.season, targetPosition: league.target,
      position: league.results.length ? position : null, status,
      availableTargets: Array.from({ length: Math.min(3, league.clubs.length) }, (_, index) => index + 1),
    } as const;
  }

  async setObjective(tx: Prisma.TransactionClient, saveId: string, clubId: string, targetPosition: number) {
    const objective = await this.seasonObjective(tx, saveId, clubId);
    if (!objective || objective.status !== 'pending') {
      throw apiError(422, 'OBJECTIVE_LOCKED', 'A meta só pode ser revisada antes da primeira partida.');
    }
    if (!objective.availableTargets.includes(targetPosition) || objective.targetPosition === targetPosition) {
      throw apiError(422, 'INVALID_OBJECTIVE', 'Escolha uma meta diferente entre as posições disponíveis.');
    }
    const entry = { saveId, editionId: objective.editionId, clubId };
    await tx.seasonObjective.upsert({
      where: { saveId_editionId_clubId: entry }, update: { targetPosition }, create: { ...entry, targetPosition },
    });
  }

  async leagues(db: Prisma.TransactionClient, saveId: string, clubId: string, includeAll = false, season?: number): Promise<LeagueDto[]> {
    const editions = await this.loadEditions(db, { saveId, season, ...(includeAll ? {} : { entries: { some: { clubId } } }) });
    return editions.map(({ id, name, kind, season, clubs, schedule, results }) => {
      const scores = new Map(results.map((result) => [resultKey(result), result]));
      const final = schedule.find(({ phase }) => phase === 'Final');
      const finalScore = final && scores.get(fixtureKey(final));
      return {
        id, name, kind, season, participants: clubs,
        champion: finalScore ? clubs.find((club) => club.id === winnerOf(finalScore)) ?? null : null,
        standings: isLeague(kind) ? leagueStandings(clubs, results) : [],
        fixtures: schedule.map((fixture) => describeFixture(fixture, scores.get(fixtureKey(fixture)))),
      };
    });
  }

  async playDay(tx: Prisma.TransactionClient, save: Simulation, clubId: string, gameDate: Date, resolveStrengths: () => Promise<ReadonlyMap<string, number>>) {
    const editions = await this.loadEditions(tx, { saveId: save.id, season: gameDate.getUTCFullYear() }, clubId);
    const gameTime = gameDate.getTime();
    const strengths = editions.some(({ schedule }) => schedule.some((fixture) => fixture.gameDate.getTime() === gameTime))
      ? await resolveStrengths() : new Map<string, number>();
    const played = editions.flatMap(({ id, kind, schedule, clubs }) => schedule.filter((fixture) =>
      fixture.gameDate.getTime() === gameTime,
    ).map((fixture) => {
      const result = playFixture(save, id, fixture, strengths);
      return { kind, fixture: describeFixture(fixture, result), result, managedEdition: clubs.some((club) => club.id === clubId) };
    }));

    if (played.length) await tx.matchResult.createMany({ data: played.map(({ result }) => result) });

    const league = editions.find(({ kind, clubs }) => isLeague(kind) && clubs.some((club) => club.id === clubId));
    const leagueMatches = played.filter(({ result }) => result.editionId === league?.id).map(({ result }) => result);
    const results = [...(league?.results ?? []), ...leagueMatches];
    const standing = league && leagueStandings(league.clubs, results).find(({ club }) => club.id === clubId);
    return {
      matches: played.filter(({ managedEdition }) => managedEdition).map(({ fixture }) => fixture),
      playedMatches: played.map(({ fixture }) => fixture),
      position: standing?.played ? standing.position : null, targetPosition: league?.target ?? null,
      seasonFinished: leagueMatches.length > 0 && results.length === league?.schedule.length,
      cupTitles: played.filter(({ fixture, result }) => fixture.phase === 'Final' && winnerOf(result) === clubId)
        .map(({ kind }) => kind),
    };
  }

  async overview(saveId: string, clubId: string): Promise<OverviewItem[]> {
    const editions = await this.db.competitionEdition.findMany({
      where: { saveId, entries: { some: { clubId } } },
      include: { _count: { select: { entries: true } } },
      orderBy: [{ season: 'desc' }, { name: 'asc' }],
    });
    return editions.map(({ id, name, season, _count }) => ({
      id, label: name, detail: `Temporada ${season}`, value: `${_count.entries} clubes`, valueKind: 'text',
    }));
  }
}

@Module({ providers: [CompetitionsService], exports: [CompetitionsService] })
export class CompetitionsModule {}
