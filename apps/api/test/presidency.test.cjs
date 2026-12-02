const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { test } = require('node:test');
const { NestFactory } = require('@nestjs/core');
const { AppModule } = require('../dist/app.module.js');
const { PresidencyService } = require('../dist/modules/presidency/presidency.service.js');
const { CalendarService } = require('../dist/modules/calendar/calendar.module.js');
const { EventsService } = require('../dist/modules/events/events.module.js');
const { ManagementController } = require('../dist/modules/saves/management.controller.js');
const { SavesService } = require('../dist/modules/saves/saves.service.js');
const { TurnService } = require('../dist/modules/turn/turn.service.js');
const { PrismaService } = require('../dist/persistence/prisma.service.js');

test('gestão contextual preserva a reserva, o orçamento, as mensagens e as decisões no save', async (t) => {
  process.env.JWT_SECRET ||= 'alpha-test-local-secret-at-least-32-bytes';
  const app = await NestFactory.createApplicationContext(AppModule, { logger: false, abortOnError: false });
  const db = app.get(PrismaService);
  const saves = app.get(SavesService);
  const turns = app.get(TurnService);
  const presidency = app.get(PresidencyService);
  const calendar = app.get(CalendarService);
  const inbox = app.get(EventsService);
  const management = app.get(ManagementController);
  const users = [randomUUID(), randomUUID()];
  t.after(async () => {
    try {
      await db.user.deleteMany({ where: { id: { in: users } } });
    } finally {
      await app.close();
    }
  });
  await db.user.createMany({ data: users.map((id) => ({ id, email: `${id}@presidencia.test`, passwordHash: 'integration-test' })) });
  const [owner, outsider] = users;
  const save = await saves.create(owner, 'Presidência');
  const read = () => presidency.read(owner, save.id);
  const dashboard = () => saves.dashboard(owner, save.id);
  const decide = (expectedRevision, action, choice, fields = {}, key = randomUUID()) =>
    presidency.execute(owner, save.id, key, { expectedRevision, action, choice, ...fields });
  const advance = (day, key = randomUUID()) => turns.advance(owner, save.id, key, {
    expectedDate: day.currentDate, expectedRevision: day.revision,
  });
  const status = (code) => (error) => error.getStatus?.() === code;

  const { events, coach, objective, budget } = await read();
  const [event] = events;
  const homeClub = await db.club.findFirstOrThrow({ where: { saveId: save.id, isManaged: true } });
  assert.equal(coach.name, 'Elisa Monteiro');
  assert.equal(objective.targetPosition, 2);
  assert.equal((await dashboard()).pendingDecisions, 1);
  assert.equal(budget.totalCents, '145000000');
  assert.equal(budget.unallocatedCents, '0');
  assert.equal((await dashboard()).nextItem.date, '2027-01-10');
  const agenda = await calendar.overview(save.id, homeClub.id);
  assert.equal(agenda.length, 6);
  assert.ok(agenda.every(({ label, detail }) => label.includes(homeClub.name) && detail.startsWith('Rodada ')));
  const messages = await inbox.inbox(owner, save.id, undefined, 1);
  assert.equal(messages.messages[0].id, event.id);
  assert.equal(messages.unreadCount, 2);
  await assert.rejects(inbox.markRead(outsider, save.id, event.id), status(404));
  const opened = await inbox.markRead(owner, save.id, event.id);
  assert.deepEqual(await inbox.markRead(owner, save.id, event.id), opened);
  const filtered = await inbox.inbox(owner, save.id, 'supporters', 1);
  assert.equal(filtered.messages.length, 1);
  assert.equal(filtered.messages[0].readAt, opened.readAt);
  assert.equal((await dashboard()).unreadMessages, 1);
  assert.equal((await dashboard()).revision, 0);
  await assert.rejects(presidency.read(outsider, save.id), status(404));
  await assert.rejects(presidency.execute(outsider, save.id, randomUUID(), {
    expectedRevision: 0, action: 'coach', choice: 'andre-bastos',
  }), status(404));

  const key = randomUUID();
  const allocation = { football: 35, operations: 1, salaries: 15, reserve: 5 };
  await assert.rejects(decide(0, 'budget', 'allocate', { allocations: { ...allocation, operations: 101 } }), status(422));
  const transfer = await decide(0, 'budget', 'allocate', { allocations: allocation }, key);
  assert.equal(transfer.footballChangeCents, '21750000');
  assert.equal(transfer.operationsChangeCents, '-85550000');
  assert.equal(transfer.cashChangeCents, '0');
  assert.equal(transfer.boardChange, -2);
  assert.equal((await read()).budget.unallocatedCents, '63800000');
  assert.deepEqual(await decide(0, 'budget', 'allocate', { allocations: allocation }, key), transfer);
  await assert.rejects(decide(0, 'budget', 'allocate', { allocations: { ...allocation, football: 25 } }, key), status(409));
  await assert.rejects(advance({ currentDate: save.currentDate, revision: transfer.revision }, key), status(409));
  await assert.rejects(advance(save), status(409));

  await assert.rejects(decide(1, 'reserve', 'fixed', { amountCents: '4000000' }), status(400));
  const purpose = 'Ampliação do estádio';
  const fixed = await decide(1, 'reserve', 'fixed', { amountCents: '4000000', purpose });
  assert.equal(fixed.reserveChangeCents, '0');
  assert.equal((await read()).reserve.fixedCents, '4000000');
  await assert.rejects(decide(2, 'event', 'organize-meeting', { eventId: event.id }), status(422));
  assert.equal((await read()).events[0].answer, null);
  assert.equal((await dashboard()).revision, 2);
  await decide(2, 'reserve', 'percentage', { percentage: 5, purpose });
  assert.equal((await read()).reserve.nextDeposit, '2027-02-01');
  await decide(3, 'budget', 'allocate', { allocations: { ...allocation, operations: 35 } });
  const response = await decide(4, 'event', 'organize-meeting', { eventId: event.id });
  assert.equal(response.cashChangeCents, '-3000000');
  assert.equal(response.operationsChangeCents, '-3000000');
  assert.equal(response.fanChange, 6);
  assert.equal((await dashboard()).pendingDecisions, 0);
  await assert.rejects(decide(5, 'event', 'publish-statement', { eventId: event.id }), status(409));

  await decide(5, 'objective', '1');
  const hire = await decide(6, 'coach', 'andre-bastos');
  assert.equal(hire.cashChangeCents, '-12000000');
  assert.equal(hire.footballChangeCents, '-12000000');
  assert.equal(hire.boardChange, -2);
  assert.equal(hire.fanChange, 5);
  assert.equal((await read()).coach.name, 'André Bastos');
  assert.equal((await read()).coach.monthlyWageCents, '8800000');
  assert.equal((await dashboard()).cashCents, '225000000');
  assert.equal((await dashboard()).reserveCents, '0');
  assert.deepEqual((await dashboard()).lastDecision, hire);
  assert.equal((await read()).history.length, 7);
  assert.equal(await db.gameEvent.count({ where: { saveId: save.id, type: { startsWith: 'presidency.' } } }), 7);
  assert.equal(await db.person.count({ where: { saveId: save.id, name: 'Elisa Monteiro', active: false } }), 1);

  const beforeRace = await dashboard();
  await assert.rejects(decide(7, 'budget', 'allocate', { allocations: { ...allocation, football: 0, operations: 35 } }), status(422));
  const race = await Promise.allSettled([advance(beforeRace), decide(7, 'budget', 'allocate', { allocations: { ...allocation, operations: 36 } })]);
  assert.equal(race.filter(({ status }) => status === 'fulfilled').length, 1);
  assert.equal(race.find(({ status }) => status === 'rejected').reason.getStatus(), 409);
  let day = await dashboard();
  while (day.currentDate < '2027-01-09') day = await advance(day);
  const beforeRound = await dashboard();
  const roundKey = randomUUID();
  const round = await advance(day, roundKey);
  assert.equal(round.payrollCents, '0');
  assert.ok(round.reaction);
  const { fanChange, boardChange } = round.reaction;
  const afterRound = await dashboard();
  assert.equal(afterRound.fanSupport, beforeRound.fanSupport + fanChange);
  assert.equal(afterRound.boardConfidence, beforeRound.boardConfidence + boardChange);
  const match = await db.matchResult.findFirstOrThrow({ where: { saveId: save.id, homeClubId: homeClub.id } });
  assert.equal(match.homeStrength, 66);
  await assert.rejects(decide(round.revision, 'objective', '3'), status(422));
  await assert.rejects(decide(round.revision, 'reserve', 'withdraw', { amountCents: '1', purpose: 'Viagem' }, roundKey), status(409));

  await db.ledgerEntry.create({ data: {
    saveId: save.id, clubId: homeClub.id, gameDate: new Date(round.currentDate),
    source: `payroll:${round.currentDate}`, description: 'Folha de pagamento', amountCents: -3_800_000n,
  } });
  day = round;
  while (day.currentDate < '2027-01-31') day = await advance(day);
  const monthKey = randomUUID();
  const monthly = await advance(day, monthKey);
  assert.deepEqual(monthly.reserveDeposit, { objective: purpose, amountCents: '7250000', deposited: true });
  assert.equal(monthly.payrollCents, '15494400');
  assert.equal(BigInt(monthly.cashCents), BigInt(day.cashCents) - 7_250_000n - 15_494_400n);
  assert.deepEqual(await advance(day, monthKey), monthly);
  assert.equal(await db.ledgerEntry.count({ where: { saveId: save.id, source: { startsWith: 'reserve:monthly:2027-02-01' } } }), 2);
  assert.equal((await read()).reserve.nextDeposit, '2027-03-01');
  const beforeWithdrawal = await dashboard();
  await assert.rejects(decide(monthly.revision, 'reserve', 'withdraw', { amountCents: '7250001', purpose: 'Viagem' }), status(422));
  const withdrawal = await decide(monthly.revision, 'reserve', 'withdraw', { amountCents: '2000000', purpose: 'Viagem da equipe' });
  assert.equal(withdrawal.cashChangeCents, '2000000');
  assert.equal(withdrawal.reserveChangeCents, '-2000000');
  assert.equal(withdrawal.boardChange, -4);
  assert.equal(withdrawal.fanChange, -3);
  assert.equal((await dashboard()).unreadMessages, beforeWithdrawal.unreadMessages + 3);
  const financial = await inbox.inbox(owner, save.id, 'financial', 1);
  assert.match(financial.messages[0].message, /Ampliação do estádio.*Viagem da equipe/);
  assert.equal(financial.messages[0].priority, 2);
  assert.ok(financial.messages.every(({ category }) => category === 'financial'));
  day = await dashboard();
  while (day.currentDate < '2027-02-14') day = await advance(day);
  const finalObjective = (await read()).objective;
  assert.equal(finalObjective.targetPosition, 1);
  assert.equal(finalObjective.status, finalObjective.position === 1 ? 'achieved' : 'missed');
  assert.equal(day.reaction.seasonGoalReached, finalObjective.position === 1);
  assert.equal(await db.gameEvent.count({ where: { saveId: save.id, type: 'league.objective' } }), 1);

  const beforeLoan = await dashboard();
  const loanKey = randomUUID();
  const expanded = { football: 75, operations: 40, salaries: 15, reserve: 5 };
  const loan = await decide(beforeLoan.revision, 'budget', 'allocate', { allocations: expanded }, loanKey);
  assert.equal(loan.debtChangeCents, '50750000');
  assert.equal(loan.cashChangeCents, '50750000');
  assert.equal((await read()).budget.unallocatedCents, '0');
  assert.equal((await dashboard()).debtCents, '50750000');
  assert.deepEqual(await decide(beforeLoan.revision, 'budget', 'allocate', { allocations: expanded }, loanKey), loan);
  assert.equal(await db.ledgerEntry.count({ where: { saveId: save.id, source: { startsWith: `budget-debt:${loanKey}:` } } }), 2);

  const cashAfterLoan = BigInt((await dashboard()).cashCents);
  const ledger = { saveId: save.id, clubId: homeClub.id, gameDate: new Date(loan.gameDate) };
  await db.ledgerEntry.create({ data: { ...ledger, source: 'test:expenses', description: 'Despesas', amountCents: 10_000_000n - cashAfterLoan } });
  const reduced = { ...expanded, football: 35 };
  const partial = await decide(loan.revision, 'budget', 'allocate', { allocations: reduced });
  assert.equal(partial.debtChangeCents, '-10000000');
  assert.equal((await dashboard()).debtCents, '40750000');
  assert.equal((await dashboard()).cashCents, '0');
  await db.ledgerEntry.create({ data: { ...ledger, source: 'test:income', description: 'Receita', amountCents: 50_000_000n } });
  const paid = await decide(partial.revision, 'budget', 'allocate', { allocations: reduced });
  assert.equal(paid.debtChangeCents, '-40750000');
  assert.equal((await dashboard()).debtCents, '0');
  assert.equal((await dashboard()).cashCents, '9250000');

  await assert.rejects(management.readCashStatement(outsider, save.id, 1), status(404));
  const firstPage = await management.readCashStatement(owner, save.id, 1);
  const lastPage = await management.readCashStatement(owner, save.id, 999);
  assert.equal(firstPage.entries.length, 10);
  assert.equal(lastPage.page, 2);
  const entries = [...firstPage.entries, ...lastPage.entries];
  assert.ok(lastPage.entries.some(({ description, date }) => description === 'Saldo de abertura' && date === save.currentDate));
  assert.ok(entries.every(({ date }, index) => index === 0 || entries[index - 1].date >= date));
  assert.equal(entries.filter(({ description }) => description === 'Crédito para o orçamento').length, 1);
  assert.equal(entries.find(({ description }) => description === 'Folha salarial mensal').amountCents, '-15494400');
  assert.equal(entries.reduce((sum, { amountCents }) => sum + BigInt(amountCents), 0n), 9_250_000n);
});
