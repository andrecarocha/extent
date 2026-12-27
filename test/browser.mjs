// Needs Google Chrome installed; set CHROME to use another Chromium binary.
import fs from 'node:fs'; import { pathToFileURL, fileURLToPath } from 'node:url'; import { chromium } from 'playwright-core';
fs.mkdirSync('shots', { recursive: true });
const b = await chromium.launch({ ...(process.env.CHROME ? { executablePath: process.env.CHROME } : { channel: 'chrome' }), args: ['--autoplay-policy=no-user-gesture-required'] });
const url = pathToFileURL(fileURLToPath(new URL('../extent.html', import.meta.url))).href;
const errs = [], ok = (n, c, x = '') => { if (!c) process.exitCode = 1; console.log(c ? 'ok  ' : 'FAIL', n, x); };
const open = async o => { const p = await (await b.newContext(o)).newPage(); p.on('pageerror', e => errs.push(e.stack)); p.on('console', m => m.type() === 'error' && errs.push(m.text())); p.setDefaultTimeout(8000); await p.goto(url); await p.waitForTimeout(300); return p; };
const T = (p, s) => p.textContent(s);
async function desktop() {
  const p = await open({ viewport: { width: 1360, height: 860 } });
  await p.screenshot({ path: 'shots/desktop.png', fullPage: true });
  ok('opens on a full board', (await T(p, '#count')) === '720 of 720', await T(p, '#proof'));
  for (const v of await p.$$eval('#method option', o => o.map(x => x.value))) {
    await p.selectOption('#method', v); const pr = await T(p, '#proof');
    if (!pr.startsWith('True')) ok('plain course ' + v, false, pr);
    if (await p.isVisible('#whole')) { await p.click('#whole'); const c = await T(p, '#proof'); if (!c.startsWith('True, and complete')) ok('extent ' + v, false, c); }
  }
  ok('all methods load', true);
  await p.selectOption('#method', '9'); await p.click('#whole'); await p.screenshot({ path: 'shots/triples.png', fullPage: true });
  await p.selectOption('#method', '3'); await p.click('#more'); await p.click('#more'); await p.click('#calls button:nth-child(2)');
  for (let i = 0; i < 2; i++) await p.click('#calls button:nth-child(1)');
  console.log('     edited:', await T(p, '#callhelp'), '|', await T(p, '#proof'));
  await p.selectOption('#method', '6'); await p.click('#more'); await p.click('#calls button:nth-child(1)'); await p.click('#calls button:nth-child(1)'); await p.click('#calls button:nth-child(2)');
  console.log('     cambridge:', await T(p, '#proof')); await p.screenshot({ path: 'shots/edited.png', fullPage: true });
  await p.click('#compose'); await p.waitForFunction(() => /Found|Nothing/.test(document.querySelector('#status').textContent)); console.log('     compose:', await T(p, '#status'), await T(p, '#proof'));
  await p.click('#fill'); await p.waitForTimeout(1200); await p.screenshot({ path: 'shots/fill.png' });
  await p.click('#fill'); ok('fill stops', (await T(p, '#fill')) === 'Fill the board');
}
async function listen() {
  const p = await open({ viewport: { width: 1360, height: 860 } });
  await p.selectOption('#method', '0'); await p.fill('#speed', '100'); await p.click('#play'); await p.waitForTimeout(6000);
  await p.screenshot({ path: 'shots/ringing.png' }); console.log('     ringing:', await T(p, '#count'), await T(p, '#status'));
  await p.waitForFunction(() => document.querySelector('#play').textContent === 'Ring', null, { timeout: 40000 }); ok('touch finishes on its own', (await T(p, '#count')) === '40 of 120', await T(p, '#count'));
}
async function rope() {
  const p = await open({ viewport: { width: 1360, height: 860 } });
  await p.selectOption('#method', '3'); await p.fill('#speed', '60'); await p.click('#take');
  // Bell 3's due times: worked out here from the sheet rules, not read from the app.
  await p.locator('#bells button').nth(2).click();
  const order = 'x16'; let row = [1, 2, 3, 4, 5, 6]; const rows = [row, row];
  const ch = (r, pl) => { const n = r.slice(); for (let i = 0; i < 6;) if (pl.includes(i + 1)) i++; else { n[i] = r[i + 1]; n[i + 1] = r[i]; i += 2; } return n; };
  for (let i = 1; i < 12; i++) rows.push(row = ch(row, i % 2 ? [] : i === 12 ? [1, 2] : [1, 6]));
  const beat = .5 * (.07 / .5) ** .6;
  let t = .7; const due = []; rows.forEach((r, i) => { if (i % 2 === 0) t += beat; r.forEach(x => { if (x === 3) due.push(t); t += beat; }); });
  await p.evaluate(due => new Promise(res => {
    const Orig = window.AudioContext; let c; window.AudioContext = class extends Orig { constructor(...a) { super(...a); c = this; } };
    document.querySelector('#play').click(); const t0 = c.currentTime; due.shift(); due.shift(); // leave out two blows
    due.splice(3, 1);
    const id = setInterval(() => { while (due.length && c.currentTime - (c.outputLatency || 0) - t0 >= due[0] + .02) { due.shift(); dispatchEvent(new KeyboardEvent('keydown', { code: 'Space', key: ' ' })); } if (!due.length) { clearInterval(id); res(); } }, 2);
  }), due);
  await p.waitForTimeout(150); const s = await T(p, '#status'); const m = +(s.match(/error (\d+)/) || [])[1];
  ok('simulated ringer 20 ms late, three blows skipped', m >= 15 && m < 50 && /3 missed/.test(s), s);
  await p.screenshot({ path: 'shots/rope.png' }); await p.keyboard.press('Escape'); ok('Esc stops', (await T(p, '#play')) === 'Ring');
}
async function regress() {
  const p = await open({ viewport: { width: 1360, height: 860 } });
  await p.selectOption('#method', '3'); for (let i = 0; i < 6; i++) await p.click('#more'); console.log('     short:', await T(p, '#callhelp')); ok('unrung leads dimmed', (await p.$$('#calls .unrung')).length === 2);
  await p.focus('#cells'); await p.keyboard.press('ArrowRight'); await p.keyboard.press('ArrowDown'); console.log('     keyboard board:', await T(p, '#hover')); ok('spot visible', await p.isVisible('#spot'));
  await p.fill('#speed', '0'); await p.locator('#bells button').nth(5).click(); await p.click('#take'); await p.click('#play');
  await p.waitForTimeout(2600); await p.keyboard.press('Space'); await p.waitForTimeout(50); const s = await T(p, '#status'); // bell 6 is due 3.7 s in
  ok('about 1.1 s early is scored', /^(9|10|11|12)\d+ ms early/.test(s), s); await p.waitForTimeout(3300); const s2 = await T(p, '#status'); ok('early blow not also missed', /none missed/.test(s2), s2); await p.keyboard.press('Escape');
  await p.selectOption('#method', '0'); await p.fill('#speed', '100'); await p.click('#play'); await p.waitForFunction(() => document.querySelector('#play').textContent === 'Ring', null, { timeout: 40000 }); await p.waitForTimeout(100);
  ok('all-missed summary', /That's all\. \d+ blows missed/.test(await T(p, '#status')), await T(p, '#status'));
}
async function latency() {
  const p = await open({ viewport: { width: 1360, height: 860 } });
  await p.selectOption('#method', '0'); await p.click('#calls button'); // PBSPP: rounds comes up partway through lead 5
  await p.click('#calls button'); await p.click('#calls button'); for (let i = 0; i < 4; i++) await p.click('#more');
  await p.click('#calls button:nth-child(2)'); await p.click('#calls button:nth-child(3)'); await p.click('#calls button:nth-child(3)');
  const h = await T(p, '#callhelp'); ok('partway wording and dimming', /partway through lead 5, so 1 call is never/.test(h) && (await p.$$('#calls .unrung')).length === 1, h);
  await p.click('#plain'); await p.fill('#speed', '100'); await p.locator('#bells button').nth(5).click(); await p.click('#take');
  await p.evaluate(() => new Promise(res => { // the cover bell strikes last in every row; ring it exactly as heard, 0.25 s behind the clock
    const Orig = window.AudioContext; let c; window.AudioContext = class extends Orig { constructor(...a) { super(...a); c = this; Object.defineProperty(this, 'outputLatency', { value: .25 }); } };
    document.querySelector('#play').click(); const t0 = c.currentTime, due = []; let t = .7; for (let i = 0; i < 10; i++) { if (i % 2 === 0) t += .07; due.push(t + 5 * .07); t += 6 * .07; }
    const id = setInterval(() => { while (due.length && c.currentTime - .25 - t0 >= due[0]) { due.shift(); dispatchEvent(new KeyboardEvent('keydown', { code: 'Space' })); } if (!due.length) { clearInterval(id); res(); } }, 2);
  }));
  await p.keyboard.press('Escape'); const s = await T(p, '#status'); ok('250 ms output delay scores fairly, and Esc keeps the score', /over 10 blows, none missed/.test(s) && +s.match(/error (\d+)/)[1] < 25, s);
}
async function followSheet() {
  const p = await open({ viewport: { width: 1360, height: 860 } });
  await p.selectOption('#method', '0'); await p.fill('#speed', '60'); await p.click('#take');
  await p.evaluate(() => new Promise(res => { // strike when the drawn ring first appears on bell 2, with 0.25 s of output delay
    const Orig = window.AudioContext; window.AudioContext = class extends Orig { constructor(...a) { super(...a); Object.defineProperty(this, 'outputLatency', { value: .25 }); } };
    const arc = CanvasRenderingContext2D.prototype.arc; let last = '', x2 = null, n = 0; const seen = [];
    CanvasRenderingContext2D.prototype.arc = function (x, y, r, ...z) { if (r === 9) { const k = Math.round(x); if (k !== last) { last = k; seen.push(k); } } return arc.call(this, x, y, r, ...z); };
    // rounds row 0: bell 2 is the second place, 1st change of Plain Bob Doubles (5) puts it first
    let prev = 0; const id = setInterval(() => { if (seen.length > prev) { prev = seen.length; const m = seen.length; if (m === 2 || m === 7) { dispatchEvent(new KeyboardEvent('keydown', { code: 'Space' })); if (++n === 2) { clearInterval(id); res(); } } } }, 1);
    document.querySelector('#play').click();
  }));
  await p.keyboard.press('Escape'); const s = await T(p, '#status'); ok('following the sheet scores well under output delay', +(s.match(/error (\d+)/) || [0, 999])[1] < 45, s);
  await p.locator('.rope').nth(1).click(); ok('tapping your rope afterwards keeps the score', (await T(p, '#status')) === s);
  await p.click('#take'); await p.fill('#speed', '0'); ok('duration follows speed once the rope is down', /40 rows, 2 minutes/.test(await T(p, '#status')), await T(p, '#status'));
}
async function swipe() {
  const p = await open({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
  const c = await p.context().newCDPSession(p), at = await p.locator('.rope').nth(4).boundingBox(), x = at.x + 20, y = at.y + 150;
  await c.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
  for (let k = 1; k <= 8; k++) { await c.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y: y - k * 25 }] }); await p.waitForTimeout(16); }
  await c.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await p.waitForTimeout(200);
  const mine = () => p.$eval('#bells [aria-pressed=true]', e => e.textContent); ok('swipe scrolls without ringing', (await p.evaluate(() => scrollY)) > 50 && (await mine()) === '2');
  await p.evaluate(() => scrollTo(0, 0)); await p.locator('.rope').nth(4).tap(); ok('tap still picks a rope', (await mine()) === '5');
  await p.tap('#take'); await p.fill('#speed', '100'); await p.tap('#play'); await p.waitForTimeout(1100); await p.locator('.rope').nth(4).tap(); await p.waitForTimeout(60); ok('tap strikes once', /over 1 blow/.test(await T(p, '#status')), await T(p, '#status'));
}
async function small(name, o) {
  const p = await open({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true, ...o });
  const wide = () => p.evaluate(() => document.documentElement.scrollWidth); ok(name + ' no overflow', (await wide()) <= 390, await wide());
  await p.screenshot({ path: `shots/${name}.png`, fullPage: true });
  await p.selectOption('#method', '13'); ok(name + ' no overflow on eight', (await wide()) <= 390); await p.tap('#play'); await p.waitForTimeout(2500); await p.screenshot({ path: `shots/${name}-ring.png` });
}
await Promise.all([desktop(), listen(), rope(), regress(), latency(), followSheet(), swipe(), small('mobile', {}), small('mobile-dark', { colorScheme: 'dark' }), (async () => { const p = await open({ viewport: { width: 1360, height: 860 }, colorScheme: 'dark' }); await p.screenshot({ path: 'shots/dark.png' }); })(), (async () => { const p = await open({ viewport: { width: 820, height: 1100 } }); ok('tablet no overflow', await p.evaluate(() => document.documentElement.scrollWidth <= 820)); await p.screenshot({ path: 'shots/tablet.png' }); })()].map(x => x.catch(e => { process.exitCode = 1; console.log('FAIL', e.message.split('\n')[0]); })));
await b.close(); console.log('page errors:', errs.length, errs.slice(0, 3).join('\n'));
if (errs.length) process.exitCode = 1;
