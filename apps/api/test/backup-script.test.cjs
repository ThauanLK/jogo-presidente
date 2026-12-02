const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const { chmodSync, existsSync, mkdtempSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } = require('node:fs');
const { tmpdir } = require('node:os');
const { join, resolve } = require('node:path');
const { test } = require('node:test');

const script = resolve(__dirname, '../../../scripts/saves-backup.sh');

function sandbox(t) {
  const root = mkdtempSync(join(tmpdir(), 'jogo-backup-test-'));
  const bin = join(root, 'bin');
  mkdirSync(bin);
  const log = join(root, 'docker-args.log');
  writeFileSync(join(bin, 'docker'), `#!/bin/sh\nprintf '%s\\0' "$*" >> "$DOCKER_ARGS_LOG"\ncase "$*" in\n  *pg_dump*) printf 'test-backup-data' ;;\n  *) exit 0 ;;\nesac\n`);
  chmodSync(join(bin, 'docker'), 0o755);
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const run = (...args) => spawnSync('bash', [script, ...args], {
    encoding: 'utf8', env: { ...process.env, PATH: `${bin}:${process.env.PATH}`, DOCKER_ARGS_LOG: log },
  });
  return { root, log, run };
}

test('backup cria arquivo privado e recusa sobrescrever', (t) => {
  const { root, log, run } = sandbox(t);
  const archive = join(root, 'career.dump');
  const created = run('backup', archive);
  assert.equal(created.status, 0, created.stderr);
  assert.equal(readFileSync(archive, 'utf8'), 'test-backup-data');
  assert.equal(statSync(archive).mode & 0o777, 0o600);
  assert.match(readFileSync(log, 'utf8'), /pg_dump.*--format=custom.*--no-owner.*--no-acl/);

  const refused = run('backup', archive);
  assert.equal(refused.status, 2);
  assert.equal(readFileSync(archive, 'utf8'), 'test-backup-data');
  assert.equal(readFileSync(log, 'utf8').split('\0').filter(Boolean).length, 1);
});

test('restore valida o nome do banco e pede restauração transacional em banco novo', (t) => {
  const { root, log, run } = sandbox(t);
  const archive = join(root, 'career.dump');
  writeFileSync(archive, 'test-backup-data');

  const invalid = run('restore', archive, 'Presidencia');
  assert.equal(invalid.status, 2);
  assert.equal(existsSync(log), false);

  const restored = run('restore', archive, 'presidencia_restore');
  assert.equal(restored.status, 0, restored.stderr);
  const calls = readFileSync(log, 'utf8').split('\0').filter(Boolean);
  assert.equal(calls.length, 2);
  assert.match(calls[0], /pg_restore --list/);
  assert.match(calls[1], /--single-transaction.*--exit-on-error/);
  assert.match(calls[1], /createdb.*"\$target"/);
  assert.match(calls[1], /sh presidencia_restore$/);
});
