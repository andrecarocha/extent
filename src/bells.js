// A tuned bell: hum, prime, minor-third tierce, quint, nominal and upper partials.
const PARTIALS = [[.5, .28, 3.2], [1, .5, 1.7], [1.2, .42, 1.3], [1.5, .12, .8], [2, .62, .8], [2.51, .14, .4], [2.98, .3, .4], [4.03, .17, .25], [5.2, .09, .14]];
function bellSamples(freq, rate, seconds = 3.2) {
  const n = Math.floor(rate * seconds), out = new Float32Array(n);
  for (const [ratio, amp, decay] of PARTIALS) {
    const w = 2 * Math.PI * freq * ratio / rate, k = Math.exp(-1 / (decay * rate)), w2 = w * 1.0012;
    if (w > 3) continue;
    let a = amp * .16;
    for (let i = 0; i < n; i++) { out[i] += a * (Math.sin(w * i) + .35 * Math.sin(w2 * i)); a *= k; }
  }
  const attack = rate * .002, tail = rate * .15;
  for (let i = 0; i < attack; i++) out[i] *= i / attack;
  for (let i = 0; i < tail; i++) out[n - 1 - i] *= i / tail;
  return out;
}
const SCALE = [0, 2, 4, 5, 7, 9, 11, 12]; // semitones above the tenor
const bellFreq = (bell, count) => (count === 6 ? 370 : 311.13) * 2 ** (SCALE[count - bell] / 12);
export { bellSamples, bellFreq };
