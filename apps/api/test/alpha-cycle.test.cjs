const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { test } = require('node:test');
const { NestFactory } = require('@nestjs/core');
const { AppModule } = require('../dist/app.module.js');
const { EventsService } = require('../dist/modules/events/events.module.js');
const { SavesService } = require('../dist/modules/saves/saves.service.js');
const { TurnService } = require('../dist/modules/turn/turn.service.js');
const { PrismaService } = require('../dist/persistence/prisma.service.js');

test('processa a liga, preserva o save e confirma cada avanço uma única vez', async (t) => {
  process.env.JWT_SECRET ||= 'alpha-test-local-secret-at-least-32-bytes';
  const app = await NestFactory.createApplicationContext(AppModule, { logger: false, abortOnError: false });
  const db = app.get(PrismaService);
  const saves = app.get(SavesService);
  const turns = app.get(TurnService);
  const events = app.get(EventsService);
  const users = [randomUUID(), randomUUID()];
  t.after(async () => {
    try {
      await db.user.deleteMany({ where: { id: { in: users } } });
    } finally {
      await app.close();
    }
  });
  await db.user.createMany({ data: users.map((id) => ({ id, email: `${id}@alpha.test`, passwordHash: 'integration-test' })) });

  const [owner, other] = users;
  const save = await saves.create(owner, 'Alfa');
  const isolated = await saves.create(other, 'Outro mandato');
  const club = await db.club.findFirstOrThrow({ where: { saveId: save.id, isManaged: true } });
  const roster = await db.person.groupBy({
    by: ['position'], where: { saveId: save.id, clubId: club.id, active: true, position: { not: null }, role: { not: 'Atleta da base' } },
    _count: { _all: true },
  });
  assert.deepEqual(Object.fromEntries(roster.map(({ position, _count }) => [position, _count._all])), {
    Goleiro: 3, Zagueiro: 5, Lateral: 4, Volante: 3, Meia: 4, Atacante: 4,
  });
  const contractedRosters = await db.playerContract.groupBy({
    by: ['clubId'], where: { saveId: save.id, closedOn: null }, _count: { _all: true },
  });
  assert.equal(contractedRosters.length, 18);
  assert.ok(contractedRosters.every(({ _count }) => _count._all === 23));
  const advance = (day, key = randomUUID()) => turns.advance(owner, save.id, key, {
    expectedDate: day.currentDate, expectedRevision: day.revision,
  });
  const [openingLeague] = await saves.leagues(owner, save.id);
  assert.equal(openingLeague.standings.length, 4);
  assert.equal(openingLeague.fixtures.length, 12);
  assert.ok(openingLeague.fixtures.every(({ score }) => score === null));
  await assert.rejects(turns.advance(other, save.id, randomUUID(), {
    expectedDate: save.currentDate, expectedRevision: save.revision,
  }), (error) => error.getStatus() === 404);

  let day = await advance(save);
  day = await advance(day);
  assert.ok(day.commitments.includes('Reunião da diretoria'));
  for (let index = 0; index < 3; index++) day = await advance(day);
  assert.equal(day.currentDate, '2027-01-09');

  const recordDay = events.recordDay.bind(events);
  const failure = t.mock.method(events, 'recordDay', async (...args) => {
    await recordDay(...args);
    throw new Error('Falha induzida após registrar os eventos');
  });
  const beforeRound = { where: { saveId: save.id } };
  const counts = async () => Promise.all([
    db.matchResult.count(beforeRound), db.ledgerEntry.count(beforeRound), db.gameEvent.count(beforeRound),
  ]);
  const beforeCounts = await counts();
  try {
    await assert.rejects(advance(day), /Falha induzida/);
  } finally {
    failure.mock.restore();
  }
  assert.deepEqual(await counts(), beforeCounts);
  const afterFailure = await saves.dashboard(owner, save.id);
  assert.equal(afterFailure.currentDate, day.currentDate);
  assert.equal(afterFailure.revision, day.revision);
  const openingRound = await db.scheduledItem.findUniqueOrThrow({
    where: { saveId_source: { saveId: save.id, source: 'opening-round' } },
  });
  assert.equal(openingRound.completedAt, null);

  const keys = [randomUUID(), randomUUID()];
  const race = await Promise.allSettled(keys.map((key) => advance(day, key)));
  assert.equal(race.filter(({ status }) => status === 'fulfilled').length, 1);
  assert.equal(race.find(({ status }) => status === 'rejected').reason.getStatus(), 409);
  const winner = race.findIndex(({ status }) => status === 'fulfilled');
  const round = race[winner].value;
  assert.deepEqual(await advance(day, keys[winner]), round);
  await assert.rejects(advance(round, keys[winner]), (error) => error.getStatus() === 409);
  assert.equal(round.currentDate, '2027-01-10');
  assert.equal(round.matches.length, 2);
  assert.ok(round.matches.every(({ score }) => score !== null));
  assert.ok(round.position >= 1 && round.position <= 4);
  assert.equal(round.payrollCents, '0');
  assert.ok(BigInt(round.gateCents) > 0n);
  assert.equal(BigInt(round.cashCents), BigInt(afterFailure.cashCents) + BigInt(round.gateCents));
  assert.deepEqual((await saves.dashboard(owner, save.id)).lastTurn, round);

  day = round;
  while (day.currentDate < '2027-01-31') day = await advance(day);
  const closing = await advance(day);
  assert.equal(closing.currentDate, '2027-02-01');
  assert.equal(closing.matches.length, 0);
  assert.equal(closing.payrollCents, '13694400');
  assert.equal(BigInt(closing.cashCents), BigInt(day.cashCents) - 13_694_400n);
  day = closing;
  while (day.currentDate < '2027-02-14') day = await advance(day);
  const [league] = await saves.leagues(owner, save.id);
  assert.ok(league.standings.every(({ played }) => played === 6));
  assert.ok(league.fixtures.every(({ score }) => score !== null));
  assert.equal(await db.matchResult.count({ where: { saveId: save.id, editionId: openingLeague.id } }), 12);
  assert.equal(await db.matchResult.count(beforeRound), 36);
  assert.equal(await db.ledgerEntry.count({ where: { saveId: save.id, source: { startsWith: 'payroll:' } } }), 1);
  assert.equal(await db.ledgerEntry.count({ where: { saveId: save.id, source: { startsWith: 'gate:' } } }), 3);
  assert.equal((await saves.dashboard(other, isolated.id)).currentDate, isolated.currentDate);
});
