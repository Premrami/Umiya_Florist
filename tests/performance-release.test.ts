import { expect, it } from 'vitest';
import { spawnSync } from 'node:child_process';
import {
  mkdtempSync,
  writeFileSync,
  readFileSync,
  existsSync,
  mkdirSync,
  statSync,
  rmSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
const script = resolve('scripts/prepare-performance-backup.sh');
it('cannot take a backup without explicit approval and creates no output directory', () => {
  const root = mkdtempSync(join(tmpdir(), 'umiya-backup-guard-'));
  try {
    const target = join(root, 'not-created');
    const result = spawnSync('bash', [script, target], {
      env: { NODE_ENV: 'test', PATH: process.env.PATH },
      encoding: 'utf8',
    });
    expect(result.status).toBe(2);
    expect(result.stderr).toContain('No backup performed');
    expect(existsSync(target)).toBe(false);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
it('prepares a private archive using read-only verified-TLS source sessions without secret arguments', () => {
  const root = mkdtempSync(join(tmpdir(), 'umiya-backup-fixture-'));
  try {
    const bin = join(root, 'bin');
    mkdirSync(bin);
    const log = join(root, 'commands');
    const stub = `#!/usr/bin/env bash\nprintf '%s\\n' "$*" >> "$FIXTURE_COMMAND_LOG"\nfor arg in "$@"; do case "$arg" in --file=*) printf '%s\\n' 'isolated archive fixture' > "\${arg#--file=}";; esac; done\nprintf '%s\\n' 'isolated metadata fixture'\n`;
    for (const name of ['psql', 'pg_dump', 'pg_restore'])
      writeFileSync(join(bin, name), stub, { mode: 0o700 });
    const target = join(root, 'backup');
    const result = spawnSync('bash', [script, target], {
      env: {
        NODE_ENV: 'test',
        PATH: bin + ':' + process.env.PATH,
        PGSERVICE: 'local_fixture',
        APPROVED_DATABASE_BACKUP: '1',
        FIXTURE_COMMAND_LOG: log,
      },
      encoding: 'utf8',
    });
    expect(result.status).toBe(0);
    const calls = readFileSync(log, 'utf8').trim().split('\n');
    expect(
      calls
        .filter((c) => c.includes('--dbname='))
        .every(
          (c) =>
            c.includes('sslmode=verify-full') && c.includes('default_transaction_read_only=on'),
        ),
    ).toBe(true);
    expect(calls.join('\n')).not.toMatch(/postgres(ql)?:\/\//);
    for (const file of [
      'database.dump',
      'submit_inquiry.before.sql',
      'preflight.txt',
      'SHA256SUMS',
    ])
      expect(existsSync(join(target, file))).toBe(true);
    expect(statSync(target).mode & 0o777).toBe(0o700);
    expect(statSync(join(target, 'database.dump')).mode & 0o777).toBe(0o600);
    expect(result.stdout).toContain('Restore rehearsal is still required');
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
