const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { test } = require('node:test');
const { NestFactory } = require('@nestjs/core');
const { HttpException } = require('@nestjs/common');
const { lastValueFrom, of, throwError } = require('rxjs');
const { AppModule } = require('../dist/app.module.js');
const { PresidencyService } = require('../dist/modules/presidency/presidency.service.js');
const { ManagementController } = require('../dist/modules/saves/management.controller.js');
const { SavesService } = require('../dist/modules/saves/saves.service.js');
const { TurnService } = require('../dist/modules/turn/turn.service.js');
const { PrismaService } = require('../dist/persistence/prisma.service.js');
const { RuntimeMetrics } = require('../dist/runtime-metrics.js');

test('empréstimos preservam o contrato, retornam na data e registram partidas, e o CT melhora a captação', async (t) => {
  process.env.JWT_SECRET ||= 'world-test-local-secret-at-least-32-bytes';
  const app = await NestFactory.createApplicationContext(AppModule, { logger: false, abortOnError: false });
  const db = app.get(PrismaService);
  const saves = app.get(SavesService);
  const turns = app.get(TurnService);
  const presidency = app.get(PresidencyService);
  const management = app.get(ManagementController);
  const owner = randomUUID();
  t.after(async () => {
    try { await db.user.deleteMany({ where: { id: owner } }); } finally { await app.close(); }
  });
  await db.user.create({ data: { id: owner, email: owner + '@world.test', passwordHash: 'integration-test' } });
  const save = await saves.create(owner, 'Expansão');
  const where = { saveId: save.id };
  const home = await db.club.findFirstOrThrow({ where: { ...where, isManaged: true } });
  const captain = await db.person.findFirstOrThrow({ where: { ...where, name: 'Caio Duarte' } });
  const davi = await db.person.findFirstOrThrow({ where: { ...where, name: 'Davi Leal' } });
  const academy = await db.facility.findFirstOrThrow({ where: { ...where, kind: 'Centro de treinamento da base' } });
  const career = () => management.readCareerClub(owner, save.id);
  const findTerm = (playerId) => db.playerContract.findFirstOrThrow({ where: { ...where, playerId, closedOn: null } });
  const before = await career();
  const youth = before.players.find(({ status }) => status === 'academy');
  const originalCaptain = await findTerm(captain.id);
  const originalDavi = await findTerm(davi.id);
  assert.equal(await db.club.count({ where }), 18);
  const page = await management.readMarket(owner, save.id);
  assert.equal(page.players.filter(({ ownPlayer }) => !ownPlayer).length, 20);
  assert.equal(page.players.filter(({ ownPlayer }) => ownPlayer).length, 23);
  assert.equal(page.pageCount, 20);
  const search = await management.readMarket(owner, save.id, 1, 'Davi Leal');
  assert.deepEqual(search.players.filter(({ ownPlayer }) => !ownPlayer).map(({ id }) => id), [davi.id]);

  let revision = 0;
  const decide = async (action, choice, entityId, amountCents) => {
    const result = await presidency.execute(owner, save.id, randomUUID(), { expectedRevision: revision, action, choice, entityId, amountCents });
    revision = result.revision;
    return result;
  };
  const status = (code) => (error) => error.getStatus?.() === code;
  const advanceUntil = async (day, target) => {
    while (day.currentDate < target) {
      day = await turns.advance(owner, save.id, randomUUID(), { expectedDate: day.currentDate, expectedRevision: day.revision });
    }
    revision = day.revision;
    return day;
  };
  await assert.rejects(decide('market', 'loan-30', davi.id), status(422));
  const outgoing = await decide('market', 'loan-30', captain.id);
  assert.equal(outgoing.cashChangeCents, '675000');
  assert.equal((await career()).players.find(({ id }) => id === captain.id).status, 'loaned-out');
  assert.equal((await findTerm(captain.id)).id, originalCaptain.id);
  await decide('facility', 'expand', academy.id);
  await decide('market', 'scout', davi.id);
  let day = await advanceUntil(await saves.dashboard(owner, save.id), '2027-01-06');
  const quote = (await management.readMarket(owner, save.id, 1, 'Davi Leal')).players.find(({ id }) => id === davi.id);
  assert.deepEqual(quote.loanOptions.map(({ duration }) => duration), [30, 180, 365]);
  const incoming = await decide('market', 'loan-30', davi.id);
  assert.equal(incoming.cashChangeCents, '-550000');
  await assert.rejects(decide('market', 'sell', davi.id, '550000'), status(409));
  await assert.rejects(decide('market', 'loan-30', captain.id), status(409));
  const borrowed = (await career()).players.find(({ id }) => id === davi.id);
  assert.equal(borrowed.status, 'loaned-in');
  assert.equal(borrowed.contractId, null);

  day = await advanceUntil(await saves.dashboard(owner, save.id), '2027-02-01');
  assert.equal(day.payrollCents, '13694400');
  const trained = (await career()).players.find(({ id }) => id === youth.id);
  assert.ok(trained.technique >= youth.technique + 2);
  assert.ok(trained.fitness >= youth.fitness + 2);
  const loansBefore = (await management.readMarket(owner, save.id)).loans;
  assert.equal(loansBefore.length, 2);
  assert.ok(loansBefore.every(({ appearances, averageRating, returnedOn }) => appearances > 0 && averageRating > 0 && !returnedOn));
  day = await advanceUntil(day, '2027-02-06');
  const loansAfter = (await management.readMarket(owner, save.id)).loans;
  assert.deepEqual(loansAfter.map(({ returnedOn }) => returnedOn).sort(), ['2027-02-04', '2027-02-06']);
  assert.equal((await findTerm(davi.id)).id, originalDavi.id);
  assert.equal((await db.person.findUniqueOrThrow({ where: { id: davi.id } })).clubId, davi.clubId);
  assert.equal((await db.person.findUniqueOrThrow({ where: { id: captain.id } })).clubId, home.id);
  assert.ok((await db.gameEvent.count({ where: { ...where, type: { startsWith: 'press.' } } })) > 0);
  await advanceUntil(day, '2027-05-01');
  await assert.rejects(decide('market', 'loan-30', captain.id), status(422));
  day = await advanceUntil(await saves.dashboard(owner, save.id), '2027-07-01');
  const secondIntake = (await career()).players.filter(({ joinedOn }) => joinedOn === '2027-07-01');
  assert.equal(secondIntake.length, 4);
  assert.ok((await management.readMarket(owner, save.id)).loans.every(({ appearances }) => appearances > 0));
  const sponsor = { ...where, clubId: home.id, group: 'Patrocinadores' };
  const beforeCredit = await db.stakeholderStanding.findFirstOrThrow({ where: sponsor });
  await presidency.execute(owner, save.id, randomUUID(), {
    expectedRevision: day.revision, action: 'budget', choice: 'allocate',
    allocations: { football: 75, operations: 40, salaries: 15, reserve: 5 },
  });
  const afterCredit = await db.stakeholderStanding.findFirstOrThrow({ where: sponsor });
  assert.equal(afterCredit.rating, beforeCredit.rating - 4);
  assert.equal(await db.gameEvent.count({ where: { ...where, type: 'sponsors.new-debt' } }), 1);
});

test('métricas usam rotas fixas e contam erros do cliente e do servidor', async () => {
  const metrics = new RuntimeMetrics();
  class ExampleController { read() {} }
  const context = { getClass: () => ExampleController, getHandler: () => ExampleController.prototype.read };
  assert.equal(await lastValueFrom(metrics.intercept(context, { handle: () => of('ok') })), 'ok');
  await assert.rejects(lastValueFrom(metrics.intercept(context, { handle: () => throwError(() => new HttpException('conflito', 409)) })));
  await assert.rejects(lastValueFrom(metrics.intercept(context, { handle: () => throwError(() => new Error('servidor')) })));
  const [route] = metrics.snapshot().routes;
  assert.equal(route.route, 'ExampleController.read');
  assert.equal(route.requests, 3);
  assert.equal(route.clientErrors, 1);
  assert.equal(route.serverErrors, 1);
  assert.ok(route.p95UpperBoundMs > 0);
});

test('abre a renegociação uma vez e registra salário, luvas e cláusula escolhidos', async t => {
  process.env.JWT_SECRET ||= 'world-test-local-secret-at-least-32-bytes';
  const app = await NestFactory.createApplicationContext(AppModule, { logger: false, abortOnError: false });
  const db = app.get(PrismaService);
  const owner = randomUUID();
  t.after(async () => {
    try { await db.user.deleteMany({ where: { id: owner } }); } finally { await app.close(); }
  });
  await db.user.create({ data: { id: owner, email: owner + '@terms.test', passwordHash: 'test' } });
  const save = await app.get(SavesService).create(owner, 'Renovação');
  const where = { saveId: save.id };
  await db.gameClock.update({ where, data: { currentDate: new Date('2027-11-01') } });
  const turn = await app.get(TurnService).advance(owner, save.id, randomUUID(), { expectedDate: '2027-11-01', expectedRevision: 0 });
  assert.equal(turn.renewalAvailable, true);
  const read = () => app.get(ManagementController).readCareerClub(owner, save.id);
  const player = (await read()).players.find(p => p.renewalPending);
  const command = { expectedRevision: turn.revision, action: 'contract', choice: 'renew', entityId: player.id,
    terms: { monthlyWageCents: '2800000', signingBonusCents: '100000', seasons: 2, autoRenew: false } };
  const key = randomUUID();
  const decide = () => app.get(PresidencyService).execute(owner, save.id, key, command);
  const decision = await decide();
  assert.deepEqual(await decide(), decision);
  assert.equal(decision.cashChangeCents, '-100000');
  const renewed = (await read()).players.find(p => p.id === player.id);
  const term = renewed.contracts.find(c => !c.closedOn);
  assert.equal(renewed.renewalPending, false);
  assert.equal(renewed.monthlyWageCents, '2800000');
  assert.equal(term.signingBonusCents, '100000');
  assert.equal(term.endsOn, '2029-12-31');
  assert.equal(term.autoRenew, false);
  const tomorrow = await app.get(TurnService).advance(owner, save.id, randomUUID(), {
    expectedDate: turn.currentDate, expectedRevision: decision.revision,
  });
  assert.equal(tomorrow.renewalAvailable, undefined);
});
