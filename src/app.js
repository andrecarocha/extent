import { fact, rank, rounds, unrank, METHODS, ring, compose } from './engine.js';
import { EXTENTS, RECORDS } from './touches.js';
import { bellSamples, bellFreq } from './bells.js';

const $ = id => document.getElementById(id);
const el = (tag, props = {}) => Object.assign(document.createElement(tag), props);
const ROW = 22, WORDS = { P: 'Plain', B: 'Bob', S: 'Single' };
const GRID = { 5: [10, 12], 6: [24, 30], 7: [70, 72], 8: [192, 210] };
const still = matchMedia('(prefers-reduced-motion: reduce)');
const num = x => x.toLocaleString('en-GB');

let method, calling, touch, firstAt, mine = 2, bells = 6;
let shown = 0;          // rows of the touch marked on the board
let mode = 'idle';      // idle | ringing | filling
let taking = false;
let current = null;     // { i, place } of the last blow heard
let hits = new Map();   // row index -> error in beats, or null for a missed blow
let run = null, colours = {};

/* ---------- sound ---------- */
let ctx; const buffers = new Map();
function audio() {
  if (!ctx) ctx = new (window.AudioContext || window.webkitAudioContext)({ latencyHint: 'interactive' });
  if (ctx.state !== 'running') ctx.resume();
  for (let b = 1; b <= bells; b++) {
    const key = bells + ':' + b; if (buffers.has(key)) continue;
    const s = bellSamples(bellFreq(b, bells), ctx.sampleRate), buf = ctx.createBuffer(1, s.length, ctx.sampleRate);
    buf.copyToChannel(s, 0); buffers.set(key, buf);
  }
}
function toll(bell, when, out) {
  const src = ctx.createBufferSource(), pan = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
  src.buffer = buffers.get(bells + ':' + bell);
  if (pan) { pan.pan.value = ((bell - 1) / (bells - 1) - .5) * .9; src.connect(pan).connect(out); } else src.connect(out);
  src.start(Math.max(when, ctx.currentTime));
}

/* ---------- time ---------- */
const beat = () => .5 * (.07 / .5) ** ($('speed').value / 100);
const rowTime = () => (bells + .5) * beat();
function duration(s) {
  if (s < 90) return `${Math.round(s)} seconds`;
  if (s < 5400) return `${Math.round(s / 60)} minutes`;
  const m = Math.round(s / 60); return `${Math.floor(m / 60)} h ${m % 60} min`;
}

/* ---------- ringing ---------- */
// What is being heard now; it trails the audio clock on slow outputs such as Bluetooth.
const heard = () => ctx.currentTime - (ctx.outputLatency || 0);
const rowAt = i => {
  const r = i > 0 && i <= touch.changes ? touch.rows[i] : touch.rows[0];
  return method.stage % 2 ? [...r, bells] : r;
};
function start() {
  stop(); audio();
  const out = ctx.createGain(); out.gain.value = .8;
  const limiter = ctx.createDynamicsCompressor(); out.connect(limiter).connect(ctx.destination);
  hits = new Map(); shown = 0; mode = 'ringing';
  // Two rows of rounds to settle, then the method, then two more rows of rounds.
  run = { out, limiter, early: new Set(), i: -1, place: 0, next: ctx.currentTime + .7, queue: [], due: [], timer: setInterval(schedule, 25) };
  current = { i: -1, place: -1 };
  paintBoard(); refresh(); schedule();
  if (innerWidth <= 700) document.querySelector(".tower").scrollIntoView({ behavior: still.matches ? "auto" : "smooth" });
}
function stop() {
  if (run) {
    clearInterval(run.timer); const { out, limiter } = run;
    out.gain.setTargetAtTime(0, ctx.currentTime, .25); setTimeout(() => { out.disconnect(); limiter.disconnect(); }, 2000); run = null;
  }
  mode = 'idle'; current = null; ropes.forEach(r => { r.at = null; r.up = false; });
}
function halt(lead = '') {
  const words = mode === 'ringing' && taking && hits.size ? lead + score(run.ms || []) : '';
  stop(); shown = touch.changes; paintBoard(); refresh(); if (words) say(words);
}
function schedule() {
  const ahead = document.hidden ? 1.6 : .35;
  while (run && run.next < ctx.currentTime + ahead) {
    const { i, place } = run;
    if (i > touch.changes + 2) return;
    const hand = Math.abs(i % 2) === 1;
    if (place === 0 && hand) run.next += beat();
    const bell = rowAt(i)[place], ev = { t: run.next, i, place, bell, hand, own: taking && bell === mine };
    run.queue.push(ev);
    if (ev.own) { if (!run.early.has(i)) run.due.push({ ...ev, beat: beat(), reach: rowTime() / 2 }); } else toll(bell, ev.t, run.out);
    run.next += beat();
    if (++run.place === bells) { run.place = 0; run.i++; }
  }
}
// The next own blow the scheduler has not reached yet, for strikes that come very early.
function upcoming() {
  let { i, place, next } = run;
  for (let k = 0; k < 2 * bells && i <= touch.changes + 2; k++) {
    if (place === 0 && Math.abs(i % 2) === 1) next += beat();
    if (rowAt(i)[place] === mine && !run.early.has(i)) return { t: next, i, hand: Math.abs(i % 2) === 1, beat: beat(), reach: rowTime() / 2, early: true };
    next += beat();
    if (++place === bells) { place = 0; i++; }
  }
  return null;
}
function strike() {
  const now = heard();
  let best = null;
  for (const d of [...run.due, upcoming()]) if (d && !d.done && Math.abs(d.t - now) < d.reach && (!best || Math.abs(d.t - now) < Math.abs(best.t - now))) best = d;
  toll(mine, ctx.currentTime, run.out);
  if (!best) return;
  best.done = true; if (best.early) run.early.add(best.i);
  hits.set(best.i, (now - best.t) / best.beat);
  pull(mine, best.hand, now); run.ms = run.ms || []; run.ms.push((now - best.t) * 1000);
  say();
}

/* ---------- ropes ---------- */
let ropes = [];
const pull = (bell, hand, t) => { const r = ropes[bell - 1]; r.at = t; r.up = hand; };
const ease = u => u * u * (3 - 2 * u);
function ropeY(r, now) {
  const rest = up => (up ? -205 : 0);
  if (r.at === null) return rest(r.up);
  const u = (now - r.at) / Math.max(.25, Math.min(1.1, rowTime() * .8));
  if (u >= 1 || still.matches) return rest(r.up);
  if (u < 0) return rest(!r.up);
  const from = rest(!r.up), low = r.up ? 55 : 35;
  return u < .3 ? from + (low - from) * ease(u / .3) : low + (rest(r.up) - low) * ease((u - .3) / .7);
}
function buildRopes() {
  $('ropes').replaceChildren(); $('bells').replaceChildren(); ropes = [];
  for (let b = 1; b <= bells; b++) {
    const btn = el('button', { className: 'rope' });
    const line = el('div', { className: 'pull' }); line.append(el('div', { className: 'sally' }));
    btn.append(line, el('b', { textContent: b }));
    const tap = () => {
      if (mode === 'ringing' && taking) { if (b === mine) strike(); return; }
      if (mode === 'idle') { audio(); toll(b, ctx.currentTime, ctx.destination); }
      if (b !== mine) follow(b);
    };
    // Striking has to be instant; otherwise wait for a click, so that scrolling a phone over the ropes rings nothing.
    const live = () => mode === 'ringing' && taking;
    let struck = false;
    btn.addEventListener('pointerdown', e => { struck = live(); if (struck && e.button === 0) tap(); });
    btn.addEventListener('click', e => { if (e.detail === 0 || !(struck || live())) tap(); struck = false; });
    $('ropes').append(btn); ropes.push({ btn, line, at: null, up: false });
    const pick = el('button', { textContent: b }); pick.setAttribute('aria-label', `Bell ${b}`);
    pick.onclick = () => { if (b !== mine && !(mode === 'ringing' && taking)) follow(b); };
    $('bells').append(pick);
  }
}
function follow(b) {
  mine = b;
  ropes.forEach((r, i) => {
    r.btn.className = 'rope' + (i + 1 === mine ? ' mine' : i === 0 ? ' treble' : '');
    r.btn.setAttribute('aria-label', `Rope ${i + 1}${i + 1 === mine ? ', yours' : ''}`);
    $('bells').children[i].setAttribute('aria-pressed', i + 1 === mine);
  });
  hits = new Map(); say(); drawSheet();
}

/* ---------- sheet ---------- */
const scroller = $('scroller'), line = $('line');
function fit(canvas, w, h) {
  const d = window.devicePixelRatio || 1, W = Math.round(w * d), H = Math.round(h * d);
  if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; canvas.style.width = w + 'px'; canvas.style.height = h + 'px'; }
  const g = canvas.getContext('2d'); g.setTransform(d, 0, 0, d, 0, 0); return g;
}
const sheetY = i => 26 + i * ROW;
function drawSheet() {
  if (!touch) return;
  const w = scroller.clientWidth, h = scroller.clientHeight, g = fit(line, w, h), top = scroller.scrollTop;
  const col = Math.min(32, (w - 116) / bells), x0 = 52, X = p => x0 + (p + .5) * col, Y = i => sheetY(i) - top;
  const a = Math.max(0, Math.floor((top - 26) / ROW) - 1), z = Math.min(touch.changes, Math.ceil((top + h - 26) / ROW) + 1);
  g.clearRect(0, 0, w, h); g.textBaseline = 'middle'; g.font = '16px "Gill Sans","Gill Sans MT",Optima,sans-serif';
  if (current && current.i >= 0 && current.i <= touch.changes) {
    g.fillStyle = colours.empty; g.fillRect(0, Y(current.i) - ROW / 2, w, ROW);
  }
  for (const m of touch.marks) {
    if (m.at < a - 40 || m.at > z) continue;
    if (m.type === 'lead') {
      g.fillStyle = colours.rule; g.fillRect(x0 - 6, Math.round(Y(m.at) + ROW / 2), bells * col + 12, 1);
      g.fillStyle = colours.soft; g.textAlign = 'right'; g.fillText(m.at, x0 - 12, Y(m.at));
    } else { g.fillStyle = colours.ink; g.textAlign = 'left'; g.fillText(WORDS[m.type], x0 + bells * col + 10, Y(m.at)); }
  }
  g.textAlign = 'center';
  for (let i = a; i <= z; i++) {
    const row = rowAt(i), again = i > 0 && firstAt[touch.ranks[i]] !== i;
    g.fillStyle = again ? colours.red : colours.soft;
    if (again) g.fillRect(x0 - 4, Y(i) - 1, 3, 3);
    row.forEach((b, p) => { if (b !== mine && b !== 1) g.fillText(b, X(p), Y(i) + 1); });
  }
  const trace = (b, colour, width) => {
    g.beginPath(); g.strokeStyle = colour; g.lineWidth = width; g.lineJoin = 'round';
    for (let i = a; i <= z; i++) { const x = X(rowAt(i).indexOf(b)); i === a ? g.moveTo(x, Y(i)) : g.lineTo(x, Y(i)); }
    g.stroke();
  };
  if (mine !== 1) trace(1, colours.red, 1.75);
  trace(mine, colours.blue, 3);
  if (current && current.i >= 0 && current.i <= touch.changes && current.place >= 0) {
    g.strokeStyle = colours.ink; g.lineWidth = 1.5; g.beginPath(); g.arc(X(current.place), Y(current.i), 9, 0, 7); g.stroke();
  }
  for (const [i, err] of hits) {
    if (i < a || i > z) continue;
    const x = X(rowAt(i).indexOf(mine) + (err === null ? 0 : err));
    g.beginPath(); g.arc(x, Y(i), 4.5, 0, 7); g.lineWidth = 2;
    if (err === null) { g.fillStyle = colours.sheet; g.fill(); g.strokeStyle = colours.red; g.stroke(); }
    else { g.fillStyle = colours.ink; g.fill(); }
  }
}
scroller.addEventListener('scroll', () => { if (mode === 'idle') drawSheet(); });
const scrollToRow = i => { scroller.scrollTop = sheetY(i) - scroller.clientHeight * .4; };

/* ---------- board ---------- */
const cells = $('cells'); let size = 1;
function mix(a, b, t) { return `rgb(${a.map((x, i) => Math.round(x + (b[i] - x) * t))})`; }
const hex = s => [1, 3, 5].map(i => parseInt(s.slice(i, i + 2), 16));
function cell(g, r, colour) {
  const cols = GRID[method.stage][0], gap = size > 5 ? Math.max(1, Math.round(size * .1)) : 0;
  g.fillStyle = colour; g.fillRect((r % cols) * size, Math.floor(r / cols) * size, size - gap, size - gap);
}
function mark(g, i) { const r = touch.ranks[i]; cell(g, r, firstAt[r] === i ? mix(colours.lo, colours.hi, i / touch.changes) : colours.red); }
function paintBoard() {
  const [cols, rows] = GRID[method.stage], d = window.devicePixelRatio || 1;
  const room = cells.parentElement.clientWidth, w = Math.min(room, 520);
  size = Math.max(1, Math.floor(w * d / cols));
  cells.width = cols * size; cells.height = rows * size; cells.style.width = cells.width / d + 'px';
  showSpot();
  const g = cells.getContext('2d');
  if (size > 5) for (let r = 0; r < cols * rows; r++) cell(g, r, colours.empty);
  else { g.fillStyle = colours.empty; g.fillRect(0, 0, cells.width, cells.height); }
  for (let i = 1; i <= shown; i++) mark(g, i);
  tally();
}
function advance(to) {
  const g = cells.getContext('2d');
  to = Math.min(to, touch.changes);
  while (shown < to) mark(g, ++shown);
  tally();
}
function tally() {
  let distinct = shown;
  if (touch.repeats) { distinct = 0; for (let i = 1; i <= shown; i++) if (firstAt[touch.ranks[i]] === i) distinct++; }
  $('count').textContent = `${num(distinct)} of ${num(touch.extent)}`;
  cells.setAttribute('aria-label', `Board of ${num(touch.extent)} possible rows, ${num(distinct)} rung. Arrow keys look up a row, Enter finds it on the sheet.`);
}
function probe(e, jump) {
  const b = cells.getBoundingClientRect(), [cols, rows] = GRID[method.stage];
  const c = Math.floor((e.clientX - b.left) / b.width * cols), r = Math.floor((e.clientY - b.top) / b.height * rows);
  if (c < 0 || r < 0 || c >= cols || r >= rows) return;
  look(r * cols + c, jump);
}
function look(k, jump) {
  const at = firstAt[k];
  $('hover').textContent = `${unrank(k, method.stage).join('')} ${at < 0 ? 'is not in this touch' : `is row ${num(at)}`}`;
  if (jump && at >= 0 && mode === 'idle') scrollToRow(at);
}
let spot = 0;
function showSpot() {
  const [cols] = GRID[method.stage], d = window.devicePixelRatio || 1, s = size / d, c = $('spot');
  c.hidden = document.activeElement !== cells || !cells.matches(':focus-visible');
  c.style.cssText = `width:${s}px;height:${s}px;transform:translate(${(spot % cols) * s}px,${Math.floor(spot / cols) * s}px)`;
}
cells.addEventListener('focus', () => { $('hover').setAttribute('aria-live', 'polite'); spot = Math.min(spot, touch.extent - 1); showSpot(); if (!$('spot').hidden) look(spot); });
cells.addEventListener('blur', () => { $('hover').setAttribute('aria-live', 'off'); $('hover').textContent = ''; showSpot(); });
cells.addEventListener('keydown', e => {
  const [cols] = GRID[method.stage], step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -cols, ArrowDown: cols }[e.key];
  if (step) { e.preventDefault(); if (spot + step >= 0 && spot + step < touch.extent) spot += step; showSpot(); look(spot); }
  if (e.key === 'Enter') look(spot, true);
});
cells.addEventListener('pointermove', e => probe(e));
cells.addEventListener('pointerleave', () => { $('hover').textContent = ''; });
cells.addEventListener('click', e => probe(e, true));

/* ---------- words ---------- */
function score(ms) {
  const missed = [...hits.values()].filter(x => x === null).length, blows = n => `${num(n)} ${n === 1 ? 'blow' : 'blows'}`;
  if (!ms.length) return `${blows(missed)} missed.`;
  return `Average error ${Math.round(ms.reduce((a, b) => a + Math.abs(b), 0) / ms.length)} ms over ${blows(ms.length)}, ${missed ? num(missed) : 'none'} missed.`;
}
function say(text) {
  // Per-blow feedback would talk over the bells in a screen reader.
  $('status').setAttribute('aria-live', mode === 'ringing' && taking && hits.size && !text ? 'off' : 'polite');
  if (text) { $('status').textContent = text; return; }
  let s;
  if (mode === 'ringing' && taking) {
    const ms = run.ms || [], last = ms[ms.length - 1];
    s = hits.size
      ? (ms.length ? `${Math.abs(Math.round(last))} ms ${last < 0 ? 'early' : 'late'}. ` : '') + score(ms)
      : `You have rope ${mine}. Press Space or tap your rope each time the blue line's turn comes. Esc stops.`;
  } else if (mode === 'ringing') s = `Ringing. The whole touch lasts ${duration(touch.changes * rowTime())} at this speed.`;
  else if (mode === 'filling') s = 'Running through the touch in silence.';
  else s = taking ? `Press Ring, then strike bell ${mine} yourself with Space or a tap.` : `${num(touch.changes)} rows, ${duration(touch.changes * rowTime())} at this speed.`;
  if ($('status').textContent !== s) $('status').textContent = s;
}
function showSpeed() {
  const s = `${Math.round(60 / rowTime())} rows a minute`; $('speedOut').textContent = s; $('speed').setAttribute('aria-valuetext', s);
}
function refresh() {
  $('play').textContent = mode === 'ringing' ? 'Stop' : 'Ring';
  $('fill').textContent = mode === 'filling' ? 'Stop filling' : 'Fill the board';
  $('take').disabled = mode === 'ringing';
  $('take').setAttribute('aria-pressed', taking);
  showSpeed(); say(); drawSheet(); highlight(-1);
}
function prove() {
  const t = touch, p = $('proof'); p.className = t.true ? '' : 'false';
  if (!t.true) p.textContent = `False. Row ${num(t.first.at)} (${t.first.row.join('')}) was already rung at row ${num(t.first.earlier)}. In all, ${num(t.repeats)} ${t.repeats === 1 ? 'row is a repeat' : 'rows are repeats'}.`;
  else if (t.changes === t.extent) p.textContent = `True, and complete: all ${num(t.extent)} rows, each exactly once, ending in rounds.`;
  else p.textContent = `True. ${num(t.changes)} rows and back to rounds, with none repeated.`;
}

/* ---------- calling ---------- */
// Whether the ringing gets as far as the i-th call before rounds comes back.
const reached = i => Math.floor(i / method.slots.length) * method.lead.length + method.slots[i % method.slots.length] < touch.changes;
function drawCalls() {
  const six = method.slots.length > 1;
  $('calls').replaceChildren(...calling.map((c, i) => {
    const b = el('button', { textContent: c === 'P' ? '–' : c, className: c });
    b.setAttribute('aria-label', `${six ? 'Six' : 'Lead'} ${i + 1}: ${WORDS[c]}`);
    b.onclick = () => {
      const opts = ['P', ...Object.keys(method.calls)];
      calling[i] = opts[(opts.indexOf(c) + 1) % opts.length]; load(); $('calls').children[i].focus();
    };
    if (!reached(i)) b.classList.add('unrung');
    return b;
  }));
  const leads = calling.length * method.lead.length / method.slots.length, parts = touch.changes / leads;
  const unit = six ? 'six' : 'lead', many = six ? 'sixes' : 'leads';
  const size = `${calling.length} ${calling.length === 1 ? unit : many}`, idle = calling.filter((_, i) => !reached(i)).length;
  const per = method.lead.length / method.slots.length, whole = touch.changes % per === 0, n = Math.ceil(touch.changes / per);
  const story = parts < 1
    ? `${size}, but rounds comes back ${whole ? `after ${n}` : `partway through ${unit} ${n}`}${idle ? `, so ${idle} ${idle === 1 ? 'call is' : 'calls are'} never reached` : ''}.`
    : parts === 1 ? `${size}, rung once, and rounds comes back.`
    : Number.isInteger(parts) ? `${size}, rung ${parts} times over before rounds comes back.`
    : `${size}, repeated until rounds comes back partway through round ${Math.ceil(parts)}.`;
  $('callhelp').textContent = `${story} Tap a ${unit} to change its call.`
    + (EXTENTS[method.name] ? '' : ` The board holds ${num(fact(method.stage))} rows; I have no composition that fills it.`);
  $('less').textContent = `− ${unit}`; $('more').textContent = `+ ${unit}`;
  $('less').setAttribute('aria-label', `Remove the last ${unit}`); $('more').setAttribute('aria-label', `Add a plain ${unit}`);
  $('less').disabled = calling.length < 2; $('more').disabled = calling.length >= 120;
  $('whole').hidden = !EXTENTS[method.name];
}
let lit = -1;
function highlight(k) {
  if (k === lit && k >= 0) return;
  const kids = $('calls').children; if (kids[lit]) kids[lit].classList.remove('now');
  lit = k; if (!kids[k]) return;
  kids[k].classList.add('now');
  const box = $('calls'), y = kids[k].offsetTop - box.offsetTop;
  if (y < box.scrollTop || y + kids[k].offsetHeight > box.scrollTop + box.clientHeight) box.scrollTop = y - 6;
}
function callAt(i) {
  const L = method.lead.length, lead = Math.floor(Math.max(0, i - 1) / L), within = Math.max(0, i - 1) % L;
  let s = method.slots.findIndex(x => within <= x); if (s < 0) s = method.slots.length;
  return (lead * method.slots.length + s) % calling.length;
}

function load() {
  stop();
  touch = ring(method, calling.join(''));
  firstAt = new Int32Array(touch.extent).fill(-1);
  for (let i = 1; i <= touch.changes; i++) if (firstAt[touch.ranks[i]] < 0) firstAt[touch.ranks[i]] = i;
  shown = touch.changes; hits = new Map();
  $('spacer').style.height = sheetY(touch.changes) + 26 + 'px'; $('hover').textContent = '';
  drawCalls(); prove(); paintBoard(); refresh();
}
function choose(m, c) {
  const was = bells; method = m; calling = [...c]; bells = m.stage + m.stage % 2;
  stop(); $('record').textContent = RECORDS[m.name];
  if (!ropes.length || was !== bells) { buildRopes(); }
  touch = null; scroller.scrollTop = 0; load(); follow(Math.min(mine, bells));
}

/* ---------- frame ---------- */
let fillFrom = 0;
function frame(ts) {
  if (mode === 'ringing') {
    const now = heard(); // keep the picture with the sound
    while (run.queue.length && run.queue[0].t - .12 <= now) {
      const e = run.queue[0];
      if (!e.pulled && !e.own) { pull(e.bell, e.hand, e.t - .12); e.pulled = true; }
      if (e.t > now) break;
      run.queue.shift(); current = { i: e.i, place: e.place };
      if (e.i > 0) { advance(e.place === bells - 1 ? e.i : e.i - 1); highlight(e.i <= touch.changes ? callAt(e.i) : -1); }
      if (e.i === touch.changes + 2 && e.place === bells - 1) { run.ending = now + 1.5; }
    }
    // Pulls start slightly before the sound, so look a little past the head of the queue.
    for (const e of run.queue) { if (e.t - .12 > now) break; if (!e.pulled && !e.own) { pull(e.bell, e.hand, e.t - .12); e.pulled = true; } }
    let missed = false;
    run.due = run.due.filter(d => {
      if (!d.done && now - d.t > d.reach) { hits.set(d.i, null); pull(mine, d.hand, now); missed = true; return false; }
      return !d.done;
    });
    if (missed) say();
    const target = sheetY(Math.max(0, current.i)) - scroller.clientHeight * .4;
    scroller.scrollTop += still.matches || Math.abs(target - scroller.scrollTop) > 900 ? target - scroller.scrollTop : (target - scroller.scrollTop) * .12;
    drawSheet();
    if (run.ending && now > run.ending && !run.due.length) halt("That's all. ");
    for (const r of ropes) r.line.style.transform = `translateY(${ropeY(r, now).toFixed(1)}px)`;
  } else {
    for (const r of ropes) r.line.style.transform = '';
    if (mode === 'filling') {
      const secs = still.matches ? .01 : Math.min(9, 2 + touch.changes / 160), u = (ts - fillFrom) / 1000 / secs;
      const i = Math.max(1, Math.min(touch.changes, Math.round(u * touch.changes)));
      advance(i); current = { i, place: -1 }; scrollToRow(i); highlight(callAt(i)); drawSheet();
      if (u >= 1) halt();
    }
  }
  requestAnimationFrame(frame);
}

/* ---------- wiring ---------- */
const STAGES = { 5: 'Doubles, five bells and a cover', 6: 'Minor, six bells', 7: 'Triples, seven bells and a cover', 8: 'Major, eight bells' };
for (const n of [5, 6, 7, 8]) {
  const g = el('optgroup', { label: STAGES[n] });
  METHODS.forEach((m, i) => { if (m.stage === n) g.append(el('option', { value: i, textContent: m.name })); });
  $('method').append(g);
}
$('method').onchange = e => choose(METHODS[e.target.value], 'P');
$('play').onclick = () => { if (mode === 'ringing') halt(); else start(); };
$('take').onclick = () => { taking = !taking; hits = new Map(); refresh(); };
$('fill').onclick = () => {
  if (mode === 'filling') return halt();
  stop(); mode = 'filling'; shown = 0; hits = new Map(); fillFrom = performance.now(); paintBoard(); refresh();
};
$('speed').oninput = () => { showSpeed(); if (!hits.size && !(mode === 'ringing' && taking)) say(); };
$('less').onclick = () => { calling.pop(); load(); if ($('less').disabled) $('more').focus(); };
$('more').onclick = () => { calling.push('P'); load(); if ($('more').disabled) $('less').focus(); };
$('plain').onclick = () => { calling = ['P']; load(); };
$('whole').onclick = () => { calling = [...EXTENTS[method.name]]; load(); };
$('compose').onclick = () => {
  if (mode !== 'idle') halt();
  say('Composing.');
  setTimeout(() => {
    const found = compose(method, { now: () => performance.now() });
    if (!found) return say('Nothing true turned up this time. Try again.');
    calling = [...found.calling]; load();
    say(`Found a true touch of ${num(found.changes)} rows, ${duration(found.changes * rowTime())} at this speed.`);
  }, 30);
};
addEventListener('keydown', e => {
  if (e.key === 'Escape' && mode !== 'idle') halt();
  if (e.code === 'Space' && mode === 'ringing' && taking) { e.preventDefault(); if (!e.repeat) strike(); }
}, true);
addEventListener('keyup', e => { if (e.code === 'Space' && mode === 'ringing' && taking) e.preventDefault(); }, true);

function theme() {
  const s = getComputedStyle(document.documentElement), v = k => s.getPropertyValue('--' + k).trim();
  colours = { sheet: v('sheet'), ink: v('ink'), soft: v('soft'), rule: v('rule'), empty: v('empty'), blue: v('blue'), red: v('red'), lo: hex(v('lo')), hi: hex(v('hi')) };
}
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => { theme(); paintBoard(); drawSheet(); });
let width = 0;
new ResizeObserver(() => { if (innerWidth !== width) { width = innerWidth; paintBoard(); drawSheet(); } }).observe(document.body);

theme();
const first = METHODS.find(m => m.name === 'Plain Bob Minor');
$('method').value = METHODS.indexOf(first);
choose(first, EXTENTS[first.name]);
requestAnimationFrame(frame);
