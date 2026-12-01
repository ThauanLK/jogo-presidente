import type { OverviewItem } from '@jogo/api-client';
import { Injectable, Module } from '@nestjs/common';
import { apiError } from '../../errors';
import type { Prisma } from '../../generated/prisma/client';
import { PrismaService } from '../../persistence/prisma.service';
import { dateKey, type SaveRecord } from '../../persistence/save-access';
import type { FixtureDto, LeagueDto } from './competitions.dto';
import { leagueSchedule, leagueStandings, simulateMatch, type Fixture, type Score } from './league';

function describeFixture(fixture: Fixture, score?: Score): FixtureDto {
  return {
    ...fixture,
    gameDate: dateKey(fixture.gameDate),
    score: score ? { homeGoals: score.homeGoals, awayGoals: score.awayGoals } : null,
  };
}

@Injectable()
export class CompetitionsService {
  constructor(private readonly db: PrismaService) {}

  private async loadEditions(db: Prisma.TransactionClient, saveId: string, clubId: string) {
    const editions = await db.competitionEdition.findMany({
      where: { saveId, entries: { some: { clubId } } },
      select: {
        id: true, name: true, season: true,
        entries: { select: { club: { select: { id: true, name: true, isManaged: true } }, objective: { select: { targetPosition: true } } } },
        results: true,
      },
      orderBy: [{ season: 'desc' }, { name: 'asc' }, { id: 'asc' }],
    });

    return editions.map(({ entries, ...edition }) => {
      const clubs = entries.map(({ club }) => club);
      const target = entries.find(({ club }) => club.id === clubId)?.objective?.targetPosition ?? Math.min(2, clubs.length);
      return { ...edition, clubs, target, schedule: leagueSchedule(edition.id, edition.season, clubs) };
    });
  }

  async seasonObjective(db: Prisma.TransactionClient, saveId: string, clubId: string) {
    const editions = await this.loadEditions(db, saveId, clubId);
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

  async leagues(db: Prisma.TransactionClient, saveId: string, clubId: string): Promise<LeagueDto[]> {
    const editions = await this.loadEditions(db, saveId, clubId);
    return editions.map(({ id, name, season, clubs, schedule, results }) => {
      const scores = new Map(results.map((result) => [`${id}:${result.homeClubId}:${result.awayClubId}`, result]));
      return {
        id, name, season,
        standings: leagueStandings(clubs, results),
        fixtures: schedule.map((fixture) => describeFixture(fixture, scores.get(fixture.id))),
      };
    });
  }

  async playDay(
    tx: Prisma.TransactionClient,
    save: Pick<SaveRecord, 'id' | 'seed' | 'rulesetVersion'>,
    clubId: string,
    gameDate: Date,
    strengths: ReadonlyMap<string, number>,
  ) {
    const editions = await this.loadEditions(tx, save.id, clubId);
    const played = editions.flatMap(({ id, schedule }) => schedule.filter((fixture) =>
      fixture.gameDate.getTime() === gameDate.getTime(),
    ).map((fixture) => {
      const homeStrength = strengths.get(fixture.home.id) ?? 60;
      const awayStrength = strengths.get(fixture.away.id) ?? 60;
      const score = simulateMatch(save.seed, save.rulesetVersion, fixture.id, homeStrength, awayStrength);
      return {
        fixture: describeFixture(fixture, score),
        result: {
          saveId: save.id, editionId: id, homeClubId: fixture.home.id, awayClubId: fixture.away.id,
          gameDate, ...score, homeStrength, awayStrength, rulesetVersion: save.rulesetVersion,
        },
      };
    }));

    if (played.length) await tx.matchResult.createMany({ data: played.map(({ result }) => result) });

    const league = editions.find(({ schedule }) => schedule.length > 0);
    const leagueMatches = played.filter(({ result }) => result.editionId === league?.id).map(({ result }) => result);
    const results = [...(league?.results ?? []), ...leagueMatches];
    const standing = league && leagueStandings(league.clubs, results).find(({ club }) => club.id === clubId);
    return {
      matches: played.map(({ fixture }) => fixture), position: standing?.played ? standing.position : null,
      targetPosition: league?.target ?? null,
      seasonFinished: leagueMatches.length > 0 && results.length === league?.schedule.length,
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
