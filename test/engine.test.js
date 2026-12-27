import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
import * as E from '../src/engine.js';
const lib = JSON.parse(fs.readFileSync(new URL('./cccbr.json', import.meta.url)));
for (const m of E.METHODS) test(m.name + ' matches the CCCBR library', () => {
  const l = lib[m.name]; assert.ok(l);
  assert.equal(m.pn, l.pn); assert.equal(m.stage, l.stage); assert.equal(m.lead.length, l.lead);
  const t = E.ring(m, 'P');
  assert.equal(t.rows[l.lead].join(''), l.head);
  assert.ok(t.true, 'plain course is true'); assert.equal(t.changes % l.lead, 0);
  for (const c of ['P', ...Object.keys(m.calls)]) {
    const r = E.ring(m, c + 'P', { limit: 400 }).rows;
    for (let i = 1; i < r.length; i++) r[i].forEach((b, p) => assert.ok(Math.abs(r[i - 1].indexOf(b) - p) <= 1));
  }
});
test('rank and unrank are inverse on all rows', () => {
  for (const n of [5, 6, 7]) { const s = new Set();
    for (let i = 0; i < E.fact(n); i++) { const r = E.unrank(i, n); assert.equal(E.rank(r), i); s.add(r.join('')); }
    assert.equal(s.size, E.fact(n)); }
});
test('truth agrees with a naive set of strings', () => {
  for (const m of E.METHODS) for (const c of ['PB', 'BBP', 'PSB', 'S', 'B', 'PPB', 'SP']) {
    if ([...c].some(x => x !== 'P' && !m.calls[x])) continue;
    const t = E.ring(m, c), body = t.rows.slice(1).map(r => r.join(''));
    assert.ok(t.complete);
    assert.equal(t.true, new Set(body).size === body.length);
    assert.equal(t.repeats, body.length - new Set(body).size);
    if (t.first) assert.equal(t.rows[t.first.at].join(''), t.rows[t.first.earlier].join(''));
  }
});
import { EXTENTS, RECORDS } from '../src/touches.js';
for (const [name, calling] of Object.entries(EXTENTS)) test(name + ' extent is every row exactly once', () => {
  const m = E.METHODS.find(m => m.name === name), t = E.ring(m, calling);
  assert.equal(t.changes, E.fact(m.stage)); assert.equal(new Set(t.rows.slice(1).map(String)).size, E.fact(m.stage)); assert.ok(t.true);
});
test('every method has a record line', () => E.METHODS.forEach(m => assert.ok(RECORDS[m.name])));
test('composer only returns true touches', () => E.METHODS.forEach(m => {
  const b = E.compose(m, { ms: 80 }); if (b) { const t = E.ring(m, b.calling); assert.ok(t.true); assert.equal(t.changes, b.changes); } }));
