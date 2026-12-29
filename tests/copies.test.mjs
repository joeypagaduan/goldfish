// The chain that keeps deck copies going, with a stand-in for GitHub's command line
import test from 'node:test'; import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process'; import { mkdtempSync, writeFileSync, readFileSync, existsSync, rmSync } from 'node:fs'; import { tmpdir } from 'node:os'; import { join } from 'node:path'; import { fileURLToPath } from 'node:url';
const script = fileURLToPath(new URL('../scripts/next-copy.sh', import.meta.url));
function run(o, ...args) {
  const d = mkdtempSync(join(tmpdir(), 'gf-')), log = join(d, 'log'), began = Math.floor(Date.now() / 1000) - (o.mins || 0) * 60;
  writeFileSync(join(d, 'gh'), `#!/usr/bin/env bash
case "$1 $2" in
  "run list") case "$*" in *"-s ${o.busy || 'none'} "*) echo 1;; *" -s "*) echo 0;; *) echo ${o.newest};; esac;;
  "run view") echo ${began};;
  "workflow run") echo "$*" >> ${log}; [ $(wc -l < ${log}) -gt ${o.fails || 0} ];;
esac
`, { mode: 0o755 });
  const r = spawnSync('bash', [script, ...args], { encoding: 'utf8', env: { ...process.env, PATH: d + ':' + process.env.PATH, GITHUB_RUN_ID: '7', PAUSE: '0' } }), n = existsSync(log) ? readFileSync(log, 'utf8').trim().split('\n').length : 0; rmSync(d, { recursive: true }); return { code: r.status, n, out: r.stdout };
}
test('the newest copy starts the next, after its wait', () => { const r = run({ newest: 7, mins: 16 }); assert.equal(r.code, 0); assert.equal(r.n, 1); });
test('an older copy leaves it to the newer one', () => { const r = run({ newest: 8, mins: 16 }); assert.equal(r.code, 0); assert.equal(r.n, 0); });
test('without a wait it stops rather than running nonstop', () => { const r = run({ newest: 7, mins: 1 }); assert.equal(r.code, 1); assert.equal(r.n, 0); });
test('it tries again when GitHub refuses, and says so when that never works', () => { assert.deepEqual([run({ newest: 7, mins: 16, fails: 2 })].map(r => [r.code, r.n]), [[0, 3]]); assert.deepEqual([run({ newest: 7, mins: 16, fails: 9 })].map(r => [r.code, r.n]), [[1, 4]]); });
test('after publishing it starts only when nothing is going', () => { assert.equal(run({}, 'check').n, 1); for (const busy of ['queued', 'in_progress', 'waiting']) assert.equal(run({ busy }, 'check').n, 0, busy); });
