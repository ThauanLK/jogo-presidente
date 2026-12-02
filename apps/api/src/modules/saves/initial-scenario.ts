import type { Prisma } from '../../generated/prisma/client';
import { generateAcademy } from '../club/academy';
import { yearEnd } from '../club/player-contracts';
import { fillScenarioRosters } from '../club/scenario-roster';
import { createOpeningStructure } from '../competitions/opening-structure';
import { createSupportersDecision } from '../events/supporters-decision';
import { budgetCategories, percentageOf, type BudgetPercentages } from '../finance/domain/budget';
import { rivalPlayers } from '../market/scenario-players';

const openingDate = new Date('2027-01-04T00:00:00Z');
const firstMeetingDate = new Date('2027-01-06T00:00:00Z');
const openingDay = new Date('2027-01-10T00:00:00Z');
const budgetBaseCents = 145_000_000n;
const openingAllocations: BudgetPercentages = { football: 20, operations: 60, salaries: 15, reserve: 5 };

export async function createInitialScenario(tx: Prisma.TransactionClient, saveId: string, seed: string) {
  const club = await tx.club.create({
    data: { saveId, name: 'União do Vale', city: 'Santa Aurora', isManaged: true, budgetBaseCents },
  });
  const rivals = await tx.club.createManyAndReturn({
    data: [
      { saveId, name: 'Atlético das Serras', city: 'Vila da Serra' },
      { saveId, name: 'Esportivo Horizonte', city: 'Bela Vista' },
      { saveId, name: 'Ferroviário do Cedro', city: 'Vale do Cedro' },
    ],
    select: { id: true, name: true },
  });
  const edition = await tx.competitionEdition.create({
    data: { saveId, name: 'Liga Regional', season: openingDate.getUTCFullYear() },
  });
  const clubKey = { saveId, clubId: club.id };

  await tx.competitionEntry.createMany({ data: [club, ...rivals].map(({ id: clubId }) => ({
    saveId, clubId, editionId: edition.id,
  })) });
  await tx.gameClock.create({ data: { saveId, currentDate: openingDate } });
  const people = await tx.person.createManyAndReturn({ data: [
    { ...clubKey, name: 'Elisa Monteiro', role: 'Treinadora', skill: 68 },
    { ...clubKey, name: 'Rafael Nogueira', role: 'Diretor de futebol', skill: 64 },
    { ...clubKey, name: 'Caio Duarte', role: 'Capitão do elenco', skill: 71, position: 'Meia', marketValueCents: 13_500_000n },
    ...rivalPlayers.map(({ club: rival, ...player }) => ({
      ...player, saveId, role: 'Jogador', clubId: rivals.find(({ name }) => name === rival)!.id,
    })),
  ] });
  await tx.playerContract.createMany({
    data: people.filter(({ position }) => position !== null).map(({ id, clubId, weeklyWageCents }) => ({
      saveId, playerId: id, clubId, weeklyWageCents, startsOn: openingDate, endsOn: yearEnd(openingDate), autoRenew: true,
    })),
  });
  await fillScenarioRosters(tx, saveId, [club, ...rivals].map(({ id }) => id), openingDate);
  await createOpeningStructure(tx, saveId, openingDate.getUTCFullYear(), openingDate);
  await generateAcademy(tx, saveId, club.id, seed, openingDate);
  await tx.budget.createMany({ data: budgetCategories.map((category) => ({
    ...clubKey, category, percentage: openingAllocations[category],
    allocatedCents: percentageOf(budgetBaseCents, openingAllocations[category]),
  })) });
  await tx.ledgerEntry.create({ data: {
    ...clubKey,
    source: 'opening-balance',
    description: 'Saldo de abertura',
    amountCents: 240_000_000n,
    gameDate: openingDate,
  } });
  await tx.facility.createMany({ data: [
    { ...clubKey, name: 'Estádio do Vale', kind: 'Estádio', level: 2 },
    { ...clubKey, name: 'CT Santa Aurora', kind: 'Centro de treinamento profissional' },
    { ...clubKey, name: 'Núcleo do Vale', kind: 'Centro de treinamento da base' },
  ] });
  await tx.stakeholderStanding.createMany({ data: [
    { ...clubKey, group: 'Torcida', rating: 62 },
    { ...clubKey, group: 'Conselho', rating: 65 },
    { ...clubKey, group: 'Imprensa', rating: 55 },
    { ...clubKey, group: 'Patrocinadores', rating: 60 },
  ] });
  await tx.gameEvent.create({ data: {
    saveId,
    type: 'mandate.started',
    title: 'Início do mandato',
    message: 'O conselho apresentou o orçamento da temporada e marcou a primeira reunião da diretoria.',
    gameDate: openingDate,
  } });
  await createSupportersDecision(tx, saveId, openingDate);
  await tx.scheduledItem.createMany({ data: [
    { saveId, source: 'opening-meeting', kind: 'Conselho', title: 'Reunião da diretoria', dueDate: firstMeetingDate },
    { saveId, source: 'opening-round', kind: 'Competição', title: 'Abertura da Liga Regional', dueDate: openingDay },
  ] });
}
