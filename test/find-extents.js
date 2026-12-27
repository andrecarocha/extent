// Finds p-part extents: Hamiltonian cycles on calling-place segments modulo a part-end g.
import { METHODS, change, rank, rounds, fact, ring } from '../src/engine.js';
const NODES = +process.argv[4] || 3000;
const budget = +process.argv[2] || 20000, only = process.argv[3];
const mul = (row, g) => row.map(b => g[b - 1]); // relabel bells
const order = g => { let r = g, k = 1; while (rank(r)) { r = mul(r, g); k++; } return k; };
function perms(n) { const o = []; const go = (p, l) => l.length ? l.forEach((x, i) => go([...p, x], l.filter((_, j) => j !== i))) : o.push(p); go([], rounds(n)); return o; }
function search(m, ms) {
  const N = fact(m.stage), n = m.stage, L = m.lead.length, S = m.slots.length;
  if (N % L) return null;
  const letters = ['P', ...Object.keys(m.calls)];
  // whole-lead moves: choose letters for each slot
  let combos = ['']; for (let i = 0; i < S; i++) combos = combos.flatMap(c => letters.map(l => c + l));
  const rel = combos.map(c => { const p = m.lead.slice(); [...c].forEach((l, i) => l !== 'P' && m.calls[l].forEach((x, j) => p[m.slots[i] + j] = x));
    const rs = [rounds(n)]; for (const x of p) rs.push(change(rs.at(-1), x)); return { c, rs: rs.slice(0, L), head: rs[L] }; });
  const app = (row, pos) => pos.map(i => row[i - 1]);
  const trebleFixed = ring(m, 'P').rows[L][0] === 1;
  const gs = perms(n).filter(g => !trebleFixed || g[0] === 1);
  const byOrder = {}; for (const g of gs) (byOrder[order(g)] ||= []).push(g);
  const t0 = Date.now(); const ords = Object.keys(byOrder).map(Number).filter(p => (N / L) % p === 0).sort((a, b) => b - a);
  let tries = 0;
  while (Date.now() - t0 < ms) for (const p of ords) {
    const g = byOrder[p][Math.floor(Math.random() * byOrder[p].length)], need = N / L / p; tries++;
    const pow = [rounds(n)]; for (let i = 1; i < p; i++) pow.push(mul(pow.at(-1), g));
    const used = new Uint8Array(N), path = [], target = rank(g); let nodes = 0;
    const cache = new Map();
    const segs = (h) => { const k = rank(h); let v = cache.get(k); if (!v) { v = rel.map(r => { const s = new Set(); for (const x of r.rs) { const y = app(h, x); for (const q of pow) s.add(rank(mul(y, q))); } return { c: r.c, cells: [...s], ok: s.size === L * p, next: app(h, r.head) }; }); cache.set(k, v); } return v; };
    const free = h => { let f = 0; for (const s of segs(h)) if (s.ok && s.cells.every(x => !used[x])) f++; return f; };
    const go = h => {
      if (path.length === need) return rank(h) === target;
      if (++nodes > NODES) return false;
      const o = segs(h).filter(s => s.ok && s.cells.every(x => !used[x]));
      for (const s of o) { s.cells.forEach(x => used[x] = 1); s.f = path.length + 1 === need ? 0 : free(s.next) + Math.random() * .9; s.cells.forEach(x => used[x] = 0); }
      o.sort((a, b) => a.f - b.f);
      for (const s of o.map(s => ({ ...s }))) {
        s.cells.forEach(x => used[x] = 1); path.push(s.c);
        if (go(s.next)) return true;
        path.pop(); s.cells.forEach(x => used[x] = 0); if (nodes > NODES) return false;
      }
      return false;
    };
    if (go(rounds(n))) { const calling = path.join(''), t = ring(m, calling); if (t.true && t.changes === N) return { calling, parts: p, tries, ms: Date.now() - t0 }; console.log('  !! mismatch', m.name, t.changes, t.true); }
    if (Date.now() - t0 > ms) break;
  }
  return { fail: tries };
}
for (const m of METHODS) if (m.stage < 8 && (!only || m.name.includes(only))) console.log(m.name, JSON.stringify(search(m, budget)));
