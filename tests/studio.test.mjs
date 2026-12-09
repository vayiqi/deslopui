import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { plan, compare } from '../deslop-ui/scripts/studio.mjs';

const cli = fileURLToPath(new URL('../deslop-ui/scripts/studio.mjs', import.meta.url));
const run = (...args) => spawnSync(process.execPath, [cli, ...args], { encoding: 'utf8' });
test('brief separates evidence from inference and keeps missing coverage explicit', () => {
  const b = { task: 'Upload', constraint: 'privacy', success: 'retry once', references: [] };
  assert.match(plan(b), /coverage unknown/);
  b.references.push({ source: 'fixture' });
  assert.throws(() => plan(b), /Each reference/);
  Object.assign(b.references[0], {
    state: 'error',
    observed: 'lost preview',
    adapt: 'keep preview',
    reject: 'modal',
    test: 'retry',
  });
  assert.match(plan(b), /Observed — lost preview/);
  assert.match(plan(b), /ThinkUI/);
});
test('comparison rejects missing or mismatched evidence', () => {
  const a = {
    schema: 2,
    options: {},
    runs: [{ id: 'phone', images: [], structure: { floor: [] }, findings: [] }],
  };
  assert.throws(() => compare(a, { ...a, options: { dark: true } }), /Incompatible/);
  assert.throws(() => compare(a, { ...a, runs: [{ id: 'desktop' }] }), /Unmatched/);
  assert.throws(() => compare(a, { ...a, runs: [] }), /Incompatible/);
});
test('real captures distinguish hints, Floor failures and repairs, and embed escaped evidence', (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'deslop-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const fixture = path.join(dir, 'sample.html'),
    bad = path.join(dir, 'bad'),
    good = path.join(dir, 'good');
  const report = path.join(dir, 'report.html');
  const html = (broken) => `<!doctype html><meta name="viewport" content="width=device-width">
    <style>body{font:16px system-ui;background:#fafafa;color:#222}
    button{width:120px;height:48px;background:#222;color:#fafafa;font:inherit}
    button:hover{background:#154937}
    ${broken ? 'main{width:550px}button{transition:all .1s;animation:fade 2s infinite;color:#333;background:#333}@keyframes fade{to{outline-color: red}}' : ''}</style>
    <main><button>Retry</button>${broken ? '<button tabindex="2"></button><img width="40" height="40" src="missing.png">' : ''}</main>`;
  for (const folder of [bad, good]) {
    fs.writeFileSync(fixture, html(folder === bad));
    const r = run(
      'capture',
      pathToFileURL(fixture).href,
      folder,
      '--hover',
      'button:first-child',
      '--ready',
      'main',
      '--focus',
    );
    assert.equal(r.status, 0, r.stderr);
  }
  const file = path.join(bad, 'evidence.json'),
    b = JSON.parse(fs.readFileSync(file));
  assert.equal(b.runs.length, 3);
  assert.equal(b.runs[0].images.length, 3);
  assert.equal(b.runs[0].firstTab.tag, 'button');
  assert.notEqual(b.runs[0].hover.rest.backgroundColor, b.runs[0].hover.sampleAt350ms.backgroundColor);
  for (const key of [
    'overflow',
    'missing-alt',
    'broken-image',
    'name-review',
    'tab-order',
    'transition-all',
    'reduced-motion-review',
  ])
    assert.ok(
      b.runs[2].findings.some((f) => f.rule === key),
      key,
    );
  assert.ok(!b.runs[0].findings.some((f) => f.rule === 'reduced-motion-review'));
  b.runs[0].findings[0].value = '<script>unsafe()</script>';
  fs.writeFileSync(file, JSON.stringify(b));
  const result = run('compare', bad, good, report);
  assert.equal(result.status, 0, result.stderr);
  const board = fs.readFileSync(report, 'utf8');
  assert.match(board, /data:image\/png;base64,/);
  assert.match(board, /&lt;script&gt;/);
  assert.doesNotMatch(board, /<script>/);
  assert.equal(run('compare', good, bad, report + '.reverse').status, 2);
  assert.equal(run('compare', bad, good, report).status, 1);
});
