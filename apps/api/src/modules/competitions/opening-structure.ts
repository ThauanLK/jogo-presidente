import type { Prisma } from '../../generated/prisma/client';
import { fillScenarioRosters } from '../club/scenario-roster';
import { competitionNames, type CompetitionKind } from './regulations';

const clubs = [
  { careerKey: 'aurora', name: 'Aurora Esporte Clube', city: 'Nova Aurora' },
  { careerKey: 'portuario', name: 'Portuário Futebol Clube', city: 'Porto Novo' },
  { careerKey: 'lagoa', name: 'Associação da Lagoa', city: 'Lagoa Alta' },
  { careerKey: 'sertao', name: 'Sertão Atlético', city: 'São Jacinto' },
  { careerKey: 'pacifico', name: 'Atlético do Pacífico', city: 'Porto Azul', international: true },
  { careerKey: 'cordilheira', name: 'União da Cordilheira', city: 'Vila das Neves', international: true },
];

const expansionClubs = [
  { careerKey: 'bosque', name: 'Esporte Clube do Bosque', city: 'Pinhal' },
  { careerKey: 'montanha', name: 'Montanha Futebol Clube', city: 'Pico Alto' },
  { careerKey: 'marfim', name: 'Clube Atlético Marfim', city: 'Vila Branca' },
  { careerKey: 'vila-nova', name: 'Associação Vila Nova', city: 'Vila Nova' },
  { careerKey: 'farol', name: 'Atlético do Farol', city: 'Ponta do Farol', international: true },
  { careerKey: 'estuario', name: 'União do Estuário', city: 'Porto da Foz', international: true },
  { careerKey: 'acacias', name: 'Racing das Acácias', city: 'Cidade das Acácias', international: true },
  { careerKey: 'deserto', name: 'Estrela do Deserto', city: 'Vale das Areias', international: true },
];

export async function createEdition(tx: Prisma.TransactionClient, saveId: string, season: number,
  kind: CompetitionKind, clubIds: string[], opensOn?: Date) {
  return tx.competitionEdition.create({ data: {
    saveId, season, kind, name: competitionNames[kind], opensOn,
    entries: { createMany: { data: clubIds.map((clubId, index) => ({ clubId, seed: index + 1 })) } },
  } });
}

export async function createOpeningStructure(tx: Prisma.TransactionClient, saveId: string, season: number, startsOn: Date, rosterDate = startsOn) {
  await tx.season.create({ data: { saveId, year: season, startsOn } });
  const entrants = await tx.club.createManyAndReturn({ data: clubs.map((club) => ({ ...club, saveId })) });
  await fillScenarioRosters(tx, saveId, entrants.map(({ id }) => id), rosterDate);
  await createEdition(tx, saveId, season, 'second-division', entrants.filter(({ international }) => !international).map(({ id }) => id));
  await expandCompetitionWorld(tx, saveId, season, rosterDate);
}

export async function expandCompetitionWorld(tx: Prisma.TransactionClient, saveId: string, season: number, rosterDate: Date) {
  const entrants = await tx.club.createManyAndReturn({ data: expansionClubs.map((club) => ({ ...club, saveId })) });
  await fillScenarioRosters(tx, saveId, entrants.map(({ id }) => id), rosterDate);
  await createEdition(tx, saveId, season, 'third-division', entrants.filter(({ international }) => !international).map(({ id }) => id));
  await tx.gameSave.update({ where: { id: saveId }, data: { expandedWorld: true } });
}
