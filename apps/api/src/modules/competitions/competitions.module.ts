import type { OverviewItem } from '@jogo/api-client';
import { Injectable, Module } from '@nestjs/common';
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
        entries: { select: { club: { select: { id: true, name: true, isManaged: true } } } },
        results: true,
      },
      orderBy: [{ season: 'desc' }, { name: 'asc' }, { id: 'asc' }],
    });

    return editions.map(({ entries, ...edition }) => {
      const clubs = entries.map(({ club }) => club);
      return { ...edition, clubs, schedule: leagueSchedule(edition.id, edition.season, clubs) };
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
    const position = league && leagueStandings(league.clubs, [
      ...league.results, ...played.map(({ result }) => result).filter(({ editionId }) => editionId === league.id),
    ]).find(({ club }) => club.id === clubId);
    return { matches: played.map(({ fixture }) => fixture), position: position?.played ? position.position : null };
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
