const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { test } = require('node:test');
const { NestFactory } = require('@nestjs/core');
const { AppModule } = require('../dist/app.module.js');
const { EventsService } = require('../dist/modules/events/events.module.js');
const { FacilitiesService } = require('../dist/modules/facilities/facilities.module.js');
const { FinanceService } = require('../dist/modules/finance/application/finance.service.js');
const { MarketService } = require('../dist/modules/market/market.module.js');
const { PresidencyService } = require('../dist/modules/presidency/presidency.service.js');
const { SavesService } = require('../dist/modules/saves/saves.service.js');
const { TurnService } = require('../dist/modules/turn/turn.service.js');
const { PrismaService } = require('../dist/persistence/prisma.service.js');

test('fecha negócios e obras com alçadas, caixa projetado e liquidação no avanço', async (t) => {
  process.env.JWT_SECRET ||= 'alpha-test-local-secret-at-least-32-bytes';
  const app = await NestFactory.createApplicationContext(AppModule, { logger: false, abortOnError: false });
  const db = app.get(PrismaService);
  const saves = app.get(SavesService);
  const turns = app.get(TurnService);
  const presidency = app.get(PresidencyService);
  const facilities = app.get(FacilitiesService);
  const finance = app.get(FinanceService);
  const market = app.get(MarketService);
  const events = app.get(EventsService);
  const owner = randomUUID();
  t.after(async () => {
    try {
      await db.user.deleteMany({ where: { id: owner } });
    } finally {
      await app.close();
    }
  });
  await db.user.create({ data: { id: owner, email: `${owner}@etapa4.test`, passwordHash: 'integration-test' } });
  const save = await saves.create(owner, 'Etapa 4');
  const other = await saves.create(owner, 'Outro save');
  const club = await db.club.findFirstOrThrow({ where: { saveId: save.id, isManaged: true } });
  const key = { saveId: save.id, clubId: club.id };
  const dashboard = () => saves.dashboard(owner, save.id);
  const projection = () => finance.projection(db, save.id, club.id);
  const marketView = async () => {
    const day = await dashboard();
    return market.view(db, save.id, club.id, new Date(day.currentDate), day.revision);
  };
  const decide = (revision, action, choice, fields = {}, requestId = randomUUID()) => presidency.execute(owner, save.id, requestId,
    { expectedRevision: revision, action, choice, ...fields });
  const advance = (day, requestId = randomUUID()) => turns.advance(owner, save.id, requestId, {
    expectedRevision: day.revision, expectedDate: day.currentDate,
  });
  const status = (code) => (error) => error.getStatus?.() === code;
  const opening = await marketView();
  const davi = opening.players.find(({ name }) => name === 'Davi Leal');
  const bruno = opening.players.find(({ name }) => name === 'Bruno Nascimento');
  const caio = opening.players.find(({ name }) => name === 'Caio Duarte');
  assert.equal(opening.windowOpen, true);
  assert.equal(opening.transferBudgetCents, '29000000');
  assert.equal(opening.purchaseLimitCents, '29000000');
  assert.equal(davi.marketValueCents, null);
  assert.equal(caio.ownPlayer, true);
  await assert.rejects(decide(0, 'market', 'delegate', { amountCents: '29000001' }),
    (error) => error.getResponse().code === 'TRANSFER_BUDGET_EXCEEDED');
  await assert.rejects(decide(0, 'market', 'buy', { entityId: davi.id, amountCents: '11000000' }), status(422));
  const foreign = await db.person.findFirstOrThrow({ where: { saveId: other.id, position: { not: null } } });
  await assert.rejects(decide(0, 'market', 'scout', { entityId: foreign.id }), status(404));

  const { facilities: structures } = await facilities.view(db, save.id, club.id, 0);
  const stadium = structures.find(({ kind }) => kind === 'Estádio');
  const ct = structures.find(({ kind }) => kind === 'Centro de treinamento profissional');
  const stadiumPlan = stadium.stadiumPlan;
  assert.equal(ct.stadiumPlan, null);
  assert.equal(stadiumPlan.currentCapacity, 7000);
  assert.equal(stadiumPlan.addedSeats, 3500);
  assert.deepEqual(stadiumPlan.areas.map(({ title }) => title), [
    'Setor Sul', 'Setor Norte', 'Setor Leste', 'Setor Oeste', 'Estacionamento', 'Alimentação e Comércio', 'Infraestrutura Geral',
  ]);
  const interventions = stadiumPlan.areas.flatMap(({ interventions }) => interventions);
  assert.equal(interventions.length, 23);
  assert.deepEqual(interventions.flatMap(({ addedSeats }) => addedSeats === null ? [] : [addedSeats]), [1200, 1000, 1300]);
  assert.equal(interventions.reduce((total, { costCents }) => total + BigInt(costCents), 0n), BigInt(stadium.quote.costCents));
  assert.equal(Math.max(...interventions.map(({ durationDays }) => durationDays)), stadium.quote.durationDays);
  assert.ok(interventions.every(({ benefit, supporterImpact }) => benefit && supporterImpact));
  const race = await Promise.allSettled([stadium, ct].map(({ id }) => decide(0, 'facility', 'expand', { entityId: id })));
  assert.equal(race.filter(({ status }) => status === 'fulfilled').length, 1);
  assert.equal(race.find(({ status }) => status === 'rejected').reason.getStatus(), 409);
  const missing = race[0].status === 'fulfilled' ? ct : stadium;
  const workKey = randomUUID();
  const work = await decide(1, 'facility', 'expand', { entityId: missing.id }, workKey);
  assert.deepEqual(await decide(1, 'facility', 'expand', { entityId: missing.id }, workKey), work);
  const ongoingStadium = (await facilities.view(db, save.id, club.id, 2)).facilities.find(({ id }) => id === stadium.id);
  assert.equal(ongoingStadium.quote, null);
  assert.equal(ongoingStadium.stadiumPlan.currentCapacity, 7000);
  assert.ok(ongoingStadium.stadiumPlan.areas.every(({ dueDate, completedOn }) => dueDate === '2027-01-11' && completedOn === null));
  assert.equal((await projection()).heldCashCents, '38000000');
  assert.equal((await dashboard()).cashCents, '240000000');
  await assert.rejects(decide(2, 'budget', 'allocate', { allocations: { football: 20, operations: 20, salaries: 15, reserve: 5 } }), status(422));
  await assert.rejects(decide(2, 'facility', 'expand', { entityId: stadium.id }), status(409));
  await assert.rejects(decide(2, 'facility', 'stage:south', { entityId: stadium.id }), status(409));

  await decide(2, 'market', 'scout', { entityId: davi.id });
  await decide(3, 'market', 'scout', { entityId: bruno.id });
  let day = await advance(await dashboard());
  assert.equal((await marketView()).players.find(({ id }) => id === davi.id).scouting, 'pending');
  day = await advance(day);
  assert.equal(day.currentDate, '2027-01-06');
  assert.equal((await marketView()).players.find(({ id }) => id === davi.id).marketValueCents, '11000000');
  assert.equal((await marketView()).players.find(({ id }) => id === davi.id).monthlyWageCents, '2600000');
  const proposal = await decide(day.revision, 'market', 'buy', { entityId: davi.id, amountCents: '9000000' });
  const counter = (await marketView()).offers.find(({ playerName }) => playerName === davi.name);
  assert.equal(counter.status, 'countered');
  assert.equal(counter.priceCents, '11000000');
  const lowLimit = await decide(proposal.revision, 'market', 'delegate', { amountCents: '10000000' });
  day = await advance({ currentDate: day.currentDate, revision: lowLimit.revision });
  assert.equal((await marketView()).offers.find(({ id }) => id === counter.id).status, 'countered');
  const allowed = await decide(day.revision, 'market', 'delegate', { amountCents: '11000000' });
  day = await advance({ currentDate: day.currentDate, revision: allowed.revision });
  assert.equal(day.currentDate, '2027-01-08');
  assert.equal((await marketView()).offers.find(({ id }) => id === counter.id).effectiveOn, '2027-01-09');
  const scheduled = await projection();
  assert.equal(scheduled.heldCashCents, '49000000');
  assert.deepEqual(scheduled.days.map(({ date, changeCents, balanceCents }) => [date, changeCents, balanceCents]), [
    ['2027-01-09', '-27000000', '213000000'], ['2027-01-11', '-22000000', '191000000'],
  ]);

  const original = events.recordDay.bind(events);
  const failure = t.mock.method(events, 'recordDay', async (...args) => {
    await original(...args);
    throw new Error('Falha após liquidação');
  });
  try {
    await assert.rejects(advance(day), /Falha após liquidação/);
  } finally {
    failure.mock.restore();
  }
  assert.deepEqual(await projection(), scheduled);
  assert.equal((await dashboard()).currentDate, day.currentDate);
  assert.equal((await marketView()).players.find(({ id }) => id === davi.id).ownPlayer, false);

  const settlementKey = randomUUID();
  const delivered = await advance(day, settlementKey);
  assert.deepEqual(await advance(day, settlementKey), delivered);
  assert.equal(delivered.cashCents, '213000000');
  assert.equal((await marketView()).players.find(({ id }) => id === davi.id).ownPlayer, true);
  assert.equal((await facilities.view(db, save.id, club.id, delivered.revision)).facilities.find(({ id }) => id === ct.id).level, 2);
  assert.equal(delivered.activities.length, 2);
  day = await advance(delivered);
  assert.equal(day.payrollCents, '0');
  const firstMatch = await db.matchResult.findFirstOrThrow({ where: { saveId: save.id, homeClubId: club.id } });
  assert.equal(firstMatch.homeStrength, 67);
  day = await advance(day);
  assert.equal(await facilities.stadiumCapacity(db, save.id, club.id), 10_500n);
  const expandedStadium = (await facilities.view(db, save.id, club.id, day.revision)).facilities.find(({ id }) => id === stadium.id);
  assert.equal(expandedStadium.stadiumPlan.currentCapacity, 10500);
  assert.equal(expandedStadium.stadiumPlan.areas.flatMap(({ interventions }) => interventions)
    .reduce((total, { costCents }) => total + BigInt(costCents), 0n), BigInt(expandedStadium.quote.costCents));
  assert.equal((await projection()).days.length, 0);

  const sell = await decide(day.revision, 'market', 'sell', { entityId: caio.id, amountCents: '13000000' });
  const sale = (await marketView()).offers.find(({ playerName, direction }) => playerName === caio.name && direction === 'sell');
  assert.equal(sale.status, 'countered');
  assert.equal(sale.priceCents, '12150000');
  const accepted = await decide(sell.revision, 'market', 'accept', { entityId: sale.id });
  assert.equal((await projection()).days[0].changeCents, '12150000');
  day = await advance({ currentDate: day.currentDate, revision: accepted.revision });
  assert.equal((await marketView()).players.find(({ id }) => id === caio.id).ownPlayer, false);
  assert.equal(await db.financialCommitment.count({ where: { ...key, paidAt: { not: null } } }), 4);
  assert.equal(await db.ledgerEntry.count({ where: { ...key, source: { startsWith: 'commitment:' } } }), 4);
  assert.equal((await marketView()).transferBudgetCents, '18000000');
  await assert.rejects(decide(day.revision, 'market', 'buy', { entityId: bruno.id, amountCents: '18500000' }),
    (error) => error.getResponse().code === 'TRANSFER_BUDGET_EXCEEDED');
  assert.ok(!(await marketView()).offers.some(({ playerName }) => playerName === bruno.name));

  while (day.currentDate < '2027-02-01') day = await advance(day);
  await assert.rejects(decide(day.revision, 'market', 'sell', { entityId: davi.id, amountCents: '10000000' }), status(422));
  assert.equal((await marketView()).nextOpening, '2027-07-01');
  await decide(day.revision, 'budget', 'allocate', { allocations: { football: 10, operations: 60, salaries: 15, reserve: 5 } });
  const reallocated = await marketView();
  assert.equal(reallocated.transferBudgetCents, '3500000');
  assert.equal(reallocated.delegatedLimitCents, '11000000');
  assert.equal(reallocated.effectiveDelegatedLimitCents, '3500000');
  assert.equal((await saves.dashboard(owner, other.id)).cashCents, '240000000');

  await t.test('entrega etapas independentes e conclui o nível após a última área', async () => {
    const otherClub = await db.club.findFirstOrThrow({ where: { saveId: other.id, isManaged: true } });
    const financeKey = { saveId: other.id, clubId: otherClub.id };
    const otherDashboard = () => saves.dashboard(owner, other.id);
    const otherProjection = () => finance.projection(db, other.id, otherClub.id);
    const stadiumView = async () => {
      const view = await facilities.view(db, other.id, otherClub.id, (await otherDashboard()).revision);
      return view.facilities.find(({ kind }) => kind === 'Estádio');
    };
    const initial = await stadiumView();
    const approve = (revision, choice, requestId = randomUUID()) => presidency.execute(owner, other.id, requestId, {
      expectedRevision: revision, action: 'facility', choice, entityId: initial.id,
    });
    const advanceOther = (day, requestId = randomUUID()) => turns.advance(owner, other.id, requestId, {
      expectedRevision: day.revision, expectedDate: day.currentDate,
    });
    const south = initial.stadiumPlan.areas.find(({ key }) => key === 'south');
    const east = initial.stadiumPlan.areas.find(({ key }) => key === 'east');
    assert.equal(south.costCents, '3960000');
    assert.equal(east.durationDays, 6);
    await assert.rejects(approve(0, 'stage:invalid'), status(422));
    const southKey = randomUUID();
    const first = await approve(0, 'stage:south', southKey);
    assert.equal(first.operationsChangeCents, '-3960000');
    assert.deepEqual(await approve(0, 'stage:south', southKey), first);
    await assert.rejects(approve(0, 'stage:east', southKey), status(409));
    await assert.rejects(approve(first.revision, 'expand'), status(409));
    const second = await approve(first.revision, 'stage:east');
    assert.equal((await stadiumView()).quote, null);
    assert.equal((await stadiumView()).stadiumPlan.currentCapacity, 7000);
    assert.deepEqual((await otherProjection()).days.map(({ date, changeCents }) => [date, changeCents]), [
      ['2027-01-10', '-3080000'], ['2027-01-11', '-3960000'],
    ]);
    assert.equal(second.cashChangeCents, '0');
    let turn = await otherDashboard();
    while (turn.currentDate < '2027-01-10') turn = await advanceOther(turn);
    assert.equal(await facilities.stadiumCapacity(db, other.id, otherClub.id), 7_000n);
    const deliveryKey = randomUUID();
    const southDelivered = await advanceOther(turn, deliveryKey);
    assert.deepEqual(await advanceOther(turn, deliveryKey), southDelivered);
    turn = southDelivered;
    const partial = await stadiumView();
    assert.equal(partial.level, 2);
    assert.equal(partial.stadiumPlan.currentCapacity, 8200);
    assert.equal(partial.stadiumPlan.addedSeats, 2300);
    assert.equal(await facilities.stadiumCapacity(db, other.id, otherClub.id), 8_200n);
    assert.equal(partial.stadiumPlan.areas.find(({ key }) => key === 'south').completedOn, '2027-01-11');
    assert.equal(await db.ledgerEntry.count({ where: { ...financeKey, description: 'Obra em Estádio do Vale · Setor Sul' } }), 1);
    await assert.rejects(approve(turn.revision, 'stage:south'), status(409));
    const available = partial.stadiumPlan.areas.filter(({ dueDate }) => dueDate === null);
    assert.equal(available.length, 5);
    for (const { key } of available) turn = await approve(turn.revision, `stage:${key}`);
    turn = await otherDashboard();
    while (turn.currentDate < '2027-01-18') turn = await advanceOther(turn);
    const complete = await stadiumView();
    assert.equal(complete.level, 3);
    assert.equal(complete.stadiumPlan.currentCapacity, 10500);
    assert.ok(complete.stadiumPlan.areas.every(({ dueDate }) => dueDate === null));
    assert.equal(await db.financialCommitment.count({ where: { ...financeKey, paidAt: { not: null } } }), 7);
    assert.equal(await facilities.stadiumCapacity(db, other.id, otherClub.id), 10_500n);
  });
});
