// Change-ringing engine. Rows are arrays of bell numbers (1-based).
const fact = n => (n < 2 ? 1 : n * fact(n - 1));
const rounds = n => Array.from({ length: n }, (_, i) => i + 1);

// "-16-16,12": '-' is a cross, digits are places made, and each
// comma-separated block is a palindrome turning on its last change.
function expand(pn) {
  const out = [];
  for (const block of pn.split(',')) {
    const half = block.match(/-|\d+/g);
    out.push(...half, ...half.slice(0, -1).reverse());
  }
  return out;
}

function change(row, pn) {
  const next = row.slice();
  const places = pn === '-' ? [] : [...pn].map(Number);
  for (let i = 0; i < row.length; ) {
    if (places.includes(i + 1)) { i++; continue; }
    if (i + 1 >= row.length || places.includes(i + 2)) throw new Error(`bad change ${pn} on ${row.length}`);
    next[i] = row[i + 1]; next[i + 1] = row[i]; i += 2;
  }
  return next;
}

// Position of a row among all n! rows in dictionary order.
function rank(row) {
  let r = 0;
  for (let i = 0; i < row.length; i++) {
    let smaller = 0;
    for (let j = i + 1; j < row.length; j++) if (row[j] < row[i]) smaller++;
    r = r * (row.length - i) + smaller;
  }
  return r;
}
function unrank(r, n) {
  const digits = [];
  for (let i = 1; i <= n; i++) { digits.unshift(r % i); r = Math.floor(r / i); }
  const left = rounds(n);
  return digits.map(d => left.splice(d, 1)[0]);
}

const near = n => ({
  5: { B: ['145'], S: ['123'] }, 6: { B: ['14'], S: ['1234'] },
  7: { B: ['147'], S: ['12347'] }, 8: { B: ['14'], S: ['1234'] },
}[n]);
const grandsire = { B: ['3', '1'], S: ['3', '123'] };

const METHODS = [
  { name: 'Plain Bob Doubles', stage: 5, pn: '5.1.5.1.5,125' },
  { name: 'Grandsire Doubles', stage: 5, pn: '3,1.5.1.5.1', calls: grandsire, slots: [8] },
  { name: 'Stedman Doubles', stage: 5, pn: '3.1.5.3.1.3,1', calls: { S: ['345'] }, slots: [2, 8] },
  { name: 'Plain Bob Minor', stage: 6, pn: '-16-16-16,12' },
  { name: "St Clement's College Bob Minor", stage: 6, pn: '-16-36-36,12' },
  { name: 'Kent Treble Bob Minor', stage: 6, pn: '34-34.16-12-16-12-16,16' },
  { name: 'Cambridge Surprise Minor', stage: 6, pn: '-36-14-12-36-14-56,12' },
  { name: 'London Surprise Minor', stage: 6, pn: '36-36.14-12-36.14-14.36,12' },
  { name: 'Plain Bob Triples', stage: 7, pn: '7.1.7.1.7.1.7,127' },
  { name: 'Grandsire Triples', stage: 7, pn: '3,1.7.1.7.1.7.1', calls: grandsire, slots: [12] },
  { name: 'Stedman Triples', stage: 7, pn: '3.1.7.3.1.3,1', calls: { B: ['5'], S: ['567'] }, slots: [2, 8] },
  { name: 'Plain Bob Major', stage: 8, pn: '-18-18-18-18,12' },
  { name: 'Double Norwich Court Bob Major', stage: 8, pn: '-14-36-58-18,18' },
  { name: 'Cambridge Surprise Major', stage: 8, pn: '-38-14-1258-36-14-58-16-78,12' },
  { name: 'Bristol Surprise Major', stage: 8, pn: '-58-14.58-58.36.14-14.58-14-18,18' },
].map(m => {
  const lead = expand(m.pn);
  return { ...m, lead, calls: m.calls || near(m.stage), slots: m.slots || [lead.length - 1] };
});

// Ring a calling (one letter per calling place: P, B or S), repeating it until
// rounds comes back. A repeated pattern is a permutation, so it always does.
function ring(method, calling, { limit = Infinity, stopWhenFalse = false } = {}) {
  const n = method.stage, seen = new Int32Array(fact(n)).fill(-1), home = rank(rounds(n));
  const rows = [rounds(n)], ranks = [home], marks = [];
  let repeats = 0, first = null, c = 0, complete = false;
  seen[home] = 0;
  outer: while (rows.length <= limit) {
    const pns = method.lead.slice();
    const start = rows.length - 1;
    marks.push({ at: start, type: 'lead' });
    for (const slot of method.slots) {
      const letter = calling[c++ % calling.length];
      if (letter === 'P') continue;
      if (!method.calls[letter]) throw new Error(`${method.name} has no ${letter}`);
      method.calls[letter].forEach((p, i) => { pns[slot + i] = p; });
      marks.push({ at: start + slot, type: letter });
    }
    for (const p of pns) {
      const row = change(rows[rows.length - 1], p), k = rank(row);
      rows.push(row); ranks.push(k);
      if (k === home) { complete = true; break outer; }
      if (seen[k] >= 0) {
        repeats++;
        first = first || { row, at: rows.length - 1, earlier: seen[k] };
        if (stopWhenFalse) break outer;
      } else seen[k] = rows.length - 1;
    }
  }
  const last = rows.length - 1;
  return {
    rows, ranks, marks: marks.filter(m => m.at < last), changes: last, complete,
    repeats, first, true: complete && repeats === 0, extent: fact(n),
  };
}

// Random hunt for a true touch longer than the plain course.
function compose(method, { ms = 700, now = () => Date.now(), random = Math.random } = {}) {
  const letters = ['P', 'P', ...Object.keys(method.calls)], t0 = now();
  let best = null;
  while (now() - t0 < ms) {
    const len = 2 + Math.floor(random() * 11);
    const calling = Array.from({ length: len }, () => letters[Math.floor(random() * letters.length)]).join('');
    if (!/[BS]/.test(calling)) continue;
    const t = ring(method, calling, { limit: 6000, stopWhenFalse: true });
    if (t.true && (!best || t.changes > best.changes)) best = { calling, changes: t.changes };
    if (best && best.changes === fact(method.stage)) break;
  }
  return best;
}

export { fact, rounds, expand, change, rank, unrank, METHODS, ring, compose };
