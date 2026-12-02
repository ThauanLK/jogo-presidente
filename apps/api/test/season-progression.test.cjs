const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { performance } = require('node:perf_hooks');
const { test } = require('node:test');
const { NestFactory } = require('@nestjs/core');
const { AppModule } = require('../dist/app.module.js');
const { PresidencyService } = require('../dist/modules/presidency/presidency.service.js');
const { ManagementController } = require('../dist/modules/saves/management.controller.js');
const { SavesService } = require('../dist/modules/saves/saves.service.js');
const { TurnService } = require('../dist/modules/turn/turn.service.js');
const { PrismaService } = require('../dist/persistence/prisma.service.js');

test('preserva contratos, base, competições e caixa por duas temporadas completas', async (t) => {
  process.env.JWT_SECRET ||= 'career-test-local-secret-at-least-32-bytes';
  const app = await NestFactory.createApplicationContext(AppModule, { logger: false, abortOnError: false });
  const db = app.get(PrismaService);
  const saves = app.get(SavesService);
  const turns = app.get(TurnService);
  const presidency = app.get(PresidencyService);
  const management = app.get(ManagementController);
  const owner = randomUUID();
  t.after(async () => {
    try {
      await db.user.deleteMany({ where: { id: owner } });
    } finally {
      await app.close();
    }
  });
  await db.user.create({ data: { id: owner, email: owner + '@career.test', passwordHash: 'integration-test' } });
  const save = await saves.create(owner, 'Carreira de duas temporadas');
  const home = await db.club.findFirstOrThrow({ where: { saveId: save.id, isManaged: true } });
  const ledgerKey = { saveId: save.id, clubId: home.id, account: 'cash' };
  const career = () => management.readCareerClub(owner, save.id);
  const commercial = () => management.readCommercial(owner, save.id);
  const decide = async (action, choice, entityId, requestId = randomUUID()) => {
    const { revision } = await career();
    return presidency.execute(owner, save.id, requestId, { expectedRevision: revision, action, choice, entityId });
  };
  const times = [];
  const advance = async (day, key = randomUUID()) => {
    const started = performance.now();
    const next = await turns.advance(owner, save.id, key, { expectedDate: day.currentDate, expectedRevision: day.revision });
    times.push(performance.now() - started);
    return next;
  };
  const advanceTo = async (start, date) => {
    let day = start;
    while (day.currentDate < date) day = await advance(day);
    return day;
  };
  const status = (code) => (error) => error.getStatus?.() === code;

  const initial = await career();
  const veteran = initial.players.find(({ name }) => name === 'Caio Duarte');
  const academy = initial.players.filter(({ status }) => status === 'academy');
  assert.equal(academy.length, 3);
  assert.equal(veteran.contracts[0].endsOn, '2027-12-31');
  await assert.rejects(decide('contract', 'renew', veteran.id), status(422));
  await assert.rejects(decide('academy', 'promote', academy[0].id), status(422));
  await decide('contract', 'disable-renewal', veteran.id);

  await decide('sponsor', 'negotiate:horizonte');
  const offer = (await commercial()).offers.find(({ key }) => key === 'horizonte');
  assert.equal(offer.negotiated, true);
  assert.ok(BigInt(offer.monthlyCents) > 2_400_000n);
  await decide('sponsor', 'sign:horizonte');
  await assert.rejects(decide('sponsor', 'sign:vertice'), status(422));
  await decide('membership', 'popular');

  let day = await advanceTo(await saves.dashboard(owner, save.id), '2027-06-01');
  const developed = (await career()).players.filter(({ canPromote }) => canPromote);
  assert.ok(developed.length >= 2);
  const [prospect, teammate] = developed;
  assert.ok(prospect.skill > academy.find(({ id }) => id === prospect.id).skill);
  assert.equal(prospect.academyStats[0].appearances, 5);
  await decide('academy', 'promote', prospect.id);
  await decide('academy', 'promote', teammate.id);
  const promoted = (await career()).players.find(({ id }) => id === prospect.id);
  assert.equal(promoted.status, 'professional');
  assert.equal(promoted.promotedOn, '2027-06-01');
  assert.equal(promoted.skill, prospect.skill);
  assert.equal(promoted.technique, prospect.technique);
  assert.equal(promoted.fitness, prospect.fitness);
  assert.deepEqual(promoted.academyStats, prospect.academyStats);
  assert.equal(promoted.contracts[0].endsOn, '2028-12-31');
  assert.ok((await commercial()).membershipHistory.length >= 5);

  day = await advanceTo(await saves.dashboard(owner, save.id), '2027-11-05');
  await decide('sponsor', 'renew');
  day = await advanceTo(await saves.dashboard(owner, save.id), '2027-12-31');
  const competitionsBefore = await saves.leagues(owner, save.id);
  const opening = competitionsBefore.find(({ kind }) => kind === 'league');
  const openingSecond = competitionsBefore.find(({ kind }) => kind === 'second-division');
  const openingThird = competitionsBefore.find(({ kind }) => kind === 'third-division');
  assert.ok(opening.fixtures.every(({ score }) => score));
  assert.ok(openingSecond.fixtures.every(({ score }) => score));
  assert.ok(openingThird.fixtures.every(({ score }) => score));
  const oldLedgerCount = await db.ledgerEntry.count({ where: ledgerKey });
  const yearKey = randomUUID();
  const newYear = await advance(day, yearKey);
  assert.deepEqual(await advance(day, yearKey), newYear);
  assert.equal(newYear.currentDate, '2028-01-01');
  assert.ok(newYear.activities.some((text) => text.includes('A nova temporada começou')));
  assert.ok(await db.ledgerEntry.count({ where: ledgerKey }) > oldLedgerCount);
  const dayMovement = await db.ledgerEntry.aggregate({
    where: { ...ledgerKey, gameDate: new Date(newYear.currentDate) }, _sum: { amountCents: true },
  });
  assert.equal(BigInt(newYear.cashCents), BigInt(day.cashCents) + (dayMovement._sum.amountCents ?? 0n));
  const ended = (await career()).players.find(({ id }) => id === veteran.id);
  assert.equal(ended.status, 'released');
  assert.equal(ended.contracts[0].endReason, 'expired');
  assert.equal(ended.contracts[0].closedOn, '2028-01-01');
  assert.equal(await db.person.count({ where: { id: veteran.id, active: true } }), 0);

  const secondYear = (await saves.leagues(owner, save.id)).filter(({ season }) => season === 2028);
  const includes = (edition, club) => edition.participants.some(({ id }) => id === club.id);
  const upper = secondYear.find(({ kind }) => kind === 'league');
  const lower = secondYear.find(({ kind }) => kind === 'second-division');
  const third = secondYear.find(({ kind }) => kind === 'third-division');
  const topTeamIds = opening.standings.slice(0, 2).map(({ club }) => club.id);
  assert.ok(includes(upper, openingSecond.standings[0].club));
  assert.ok(!includes(lower, openingSecond.standings[0].club));
  assert.ok(includes(lower, opening.standings.at(-1).club));
  assert.ok(!includes(upper, opening.standings.at(-1).club));
  assert.ok(includes(lower, openingThird.standings[0].club));
  assert.ok(includes(third, openingSecond.standings.at(-1).club));
  assert.equal(new Set([upper, lower, third].flatMap(({ participants }) => participants.map(({ id }) => id))).size, 12);
  assert.deepEqual(secondYear.find(({ kind }) => kind === 'national').participants.map(({ id }) => id),
    [...topTeamIds, ...openingSecond.standings.slice(0, 2).map(({ club }) => club.id)]);
  assert.deepEqual(secondYear.find(({ kind }) => kind === 'continental').participants.slice(0, 2).map(({ id }) => id), topTeamIds);
  assert.deepEqual(secondYear.find(({ kind }) => kind === 'atlantic').participants.slice(0, 2).map(({ id }) => id),
    opening.standings.slice(2).map(({ club }) => club.id));
  assert.deepEqual(secondYear.find(({ kind }) => kind === 'intercontinental').participants.slice(0, 2).map(({ id }) => id),
    [openingSecond.standings[0].club.id, openingThird.standings[0].club.id]);
  assert.equal((await saves.leagues(owner, save.id, 2028)).length, 7);
  assert.deepEqual(await saves.competitionSeasons(owner, save.id), [2028, 2027]);
  const finance = await management.readEconomy(owner, save.id);
  assert.ok(BigInt(finance.incomeCents) > 0n && BigInt(finance.expensesCents) > 0n);
  assert.ok(await db.ledgerEntry.count({ where: { ...ledgerKey, source: 'division-rights:2028' } }));
  assert.ok(await db.ledgerEntry.count({ where: { ...ledgerKey, source: 'maintenance:2028-01' } }));

  day = await advanceTo(newYear, '2028-11-05');
  await decide('contract', 'renew', prospect.id);
  day = await advanceTo(await saves.dashboard(owner, save.id), '2029-01-01');
  const seasons = await db.season.findMany({ where: { saveId: save.id }, orderBy: { year: 'asc' } });
  assert.deepEqual(seasons.map(({ year }) => year), [2027, 2028, 2029]);
  assert.equal(seasons[0].closedOn.toISOString().slice(0, 10), '2027-12-31');
  assert.equal(seasons[1].closedOn.toISOString().slice(0, 10), '2028-12-31');
  const history = await saves.leagues(owner, save.id);
  assert.deepEqual(history.find(({ id }) => id === opening.id), opening);
  for (const kind of ['national', 'continental', 'atlantic', 'intercontinental']) {
    const cup = history.find((edition) => edition.season === 2028 && edition.kind === kind);
    assert.equal(cup.fixtures.length, 3);
    assert.ok(cup.fixtures.every(({ score }) => score));
    const final = cup.fixtures.find(({ phase }) => phase === 'Final');
    const winner = final.score.shootoutWinnerId ?? (final.score.homeGoals > final.score.awayGoals ? final.home.id : final.away.id);
    assert.equal(cup.champion.id, winner);
  }
  const latestCareer = await career();
  const originalProspect = latestCareer.players.find(({ id }) => id === prospect.id);
  const automaticallyRenewed = latestCareer.players.find(({ id }) => id === teammate.id);
  assert.deepEqual(originalProspect.academyStats, prospect.academyStats);
  assert.ok(originalProspect.contracts.some(({ endReason }) => endReason === 'renewed'));
  assert.equal(automaticallyRenewed.contracts.find(({ closedOn }) => !closedOn).endsOn, '2029-12-31');
  assert.ok(automaticallyRenewed.contracts.some(({ endReason }) => endReason === 'renewed'));
  assert.equal((await commercial()).sponsor, null);
  assert.equal((await commercial()).sponsorshipHistory.length, 2);
  assert.ok((await commercial()).membershipHistory.some(({ month }) => month === '2029-01-01'));
  assert.ok((await commercial()).membershipHistory.some(({ month }) => month === '2027-02-01'));
  const histories = await db.ledgerEntry.aggregate({ where: ledgerKey, _sum: { amountCents: true } });
  assert.equal(day.cashCents, histories._sum.amountCents.toString());
  assert.equal(await db.ledgerEntry.count({ where: { ...ledgerKey, source: 'opening-balance' } }), 1);
  const ordered = times.toSorted((a, b) => a - b);
  t.diagnostic(`18 clubes, ${times.length} avanços. Mediana ${ordered[Math.floor(ordered.length * 0.5)].toFixed(1)} ms, p95 ${ordered[Math.floor(ordered.length * 0.95)].toFixed(1)} ms.`);
});
