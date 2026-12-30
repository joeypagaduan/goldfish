// Sound effects, all made here from tones and noise, so there are no audio files.
// cues() works out what a move sounds like; play() makes the sound.

/* ---------- which sounds ---------- */
/** The sounds for going from state a to state b: [name, delay in ms, loudness]. acts: the actions that did it. */
export function cues(a, b, acts, isHuman, isLand) {
  const out = [], T = new Set(acts.map(x => x.t)), who = acts[0].seat != null ? acts[0].seat : a.turn.seat, soft = isHuman(a.seats[who]) ? 1 : .65, add = (n, d, g) => { if (!out.some(x => x[0] === n && x[1] === (d || 0))) out.push([n, d || 0, (g || 1) * soft]); };
  const was = Object.values(a.cards), left = z => was.filter(c => c.z === 'battlefield' && ((b.cards[c.i] || { z: c.token ? 'graveyard' : '' }).z === z)), cast = acts.find(x => x.t === 'cast'), solved = acts.filter(x => x.t === 'resolve').map(x => x.id || a.stack[a.stack.length - 1]);
  if (cast) add((a.cards[cast.id] || {}).cmd ? 'chief' : 'cast'); else if (T.has('resolve') && b.stack.length < a.stack.length) add('resolve', 0, .8);
  if (T.has('fire')) add('resolve', 0, .8); if (T.has('attack') && b.combat) add('attack'); if (T.has('block') && b.combat) add('block'); if (T.has('level')) add('resolve', 0, .7); if (T.has('attach') || T.has('equip')) add('block', 0, .6);
  if (T.has('shuffle') || T.has('mulligan')) add('shuffle');
  if (T.has('tap') || T.has('untapAll')) { const n = v => Object.values(b.cards).filter(c => a.cards[c.i] && c.tapped === v && !!a.cards[c.i].tapped !== v).length; if (n(true)) add('tap'); else if (n(false)) add('untap'); }
  if (T.has('counter')) add(acts.find(x => x.t === 'counter').d > 0 ? 'count' : 'uncount');
  if (T.has('flip') || T.has('down')) add('slide');
  // cards on the move
  const came = Object.values(b.cards).filter(c => c.z === 'battlefield' && (a.cards[c.i] || { z: '' }).z !== 'battlefield'); if (came.some(c => !a.cards[c.i])) add('token', cast || T.has('resolve') ? 160 : 0); else if (came.length && !cast && !T.has('resolve')) add(came.some(isLand) ? 'land' : 'place');
  if (!T.has('mulligan') && !T.has('keep')) { const n = was.filter(c => c.z === 'library' && b.cards[c.i] && b.cards[c.i].z === 'hand').length; for (let k = 0; k < Math.min(n, 7); k++) add('draw', k * 70, 1 - k * .06); }
  if (T.has('mill') || (T.has('move') && !came.length && !left('graveyard').length && !left('exile').length)) add('slide');
  if (left('graveyard').length) add('dies', T.has('damage') ? 140 : 60); if (left('exile').length) add('exile', 60); if (left('hand').length && !T.has('move')) add('slide', 60);
  if (a.stack.some(i => !b.stack.includes(i) && !solved.includes(i))) add('fizzle');
  const must = s => Object.values(s.cards).reduce((n, c) => n + (c.must || []).length, 0); if (must(b) > must(a)) add('goad');
  // life
  let down = 0, up = 0; b.seats.forEach((x, p) => { const d = x.life - a.seats[p].life; if (d < 0) down = Math.max(down, -d); if (d > 0) up = Math.max(up, d); });
  if (down) add(T.has('damage') ? 'hit' : 'loss', 0, Math.min(1.25, .7 + down * .05)); if (up) add('life', down ? 180 : 0);
  if (b.seats.some((x, p) => x.lost && !a.seats[p].lost)) add('out', 200);
  if (b.started && (!a.started || a.turn.seat !== b.turn.seat || a.turn.n !== b.turn.n)) { if (isHuman(b.seats[b.turn.seat])) out.push(['turn', 0, 1]); else out.push(['pass', 0, .7]); }
  return out;
}

/* ---------- making them ---------- */
/** A tone: from one pitch to another, fading out. */
function tone(x, t, type, f0, f1, len, g, attack) {
  const o = x.c.createOscillator(), v = x.c.createGain(); o.type = type; o.frequency.setValueAtTime(f0, t); if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, t + len);
  v.gain.setValueAtTime(.0001, t); v.gain.exponentialRampToValueAtTime(g, t + (attack || .005)); v.gain.exponentialRampToValueAtTime(.0001, t + len); o.connect(v).connect(x.out); o.start(t); o.stop(t + len + .02);
}
const hiss = new WeakMap();
/** A breath of noise through a filter that moves from one pitch to another. */
function air(x, t, type, f0, f1, len, g, attack, q) {
  let b = hiss.get(x.c); if (!b) { b = x.c.createBuffer(1, x.c.sampleRate * 2, x.c.sampleRate); const d = b.getChannelData(0); for (let k = 0; k < d.length; k++) d[k] = Math.random() * 2 - 1; hiss.set(x.c, b); }
  const n = x.c.createBufferSource(), f = x.c.createBiquadFilter(), v = x.c.createGain(); n.buffer = b; f.type = type; f.Q.value = q || .8; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + len);
  v.gain.setValueAtTime(.0001, t); v.gain.exponentialRampToValueAtTime(g, t + (attack || .004)); v.gain.exponentialRampToValueAtTime(.0001, t + len); n.connect(f).connect(v).connect(x.out); n.start(t, Math.random()); n.stop(t + len + .02);
}
const bell = (x, t, f, len, g) => { tone(x, t, 'sine', f, f, len, g); tone(x, t, 'sine', f * 2.01, f * 2.01, len * .6, g * .3); tone(x, t, 'sine', f * 3.9, f * 3.9, len * .25, g * .12); };
const thump = (x, t, f, len, g) => { tone(x, t, 'sine', f, f * .42, len, g); air(x, t, 'lowpass', 900, 200, len * .4, g * .5); };
const click = (x, t, f, g) => { tone(x, t, 'triangle', f, f * .6, .045, g, .001); air(x, t, 'bandpass', f * 2.2, f * 1.6, .03, g * .8, .001, 1.5); };
export const SOUNDS = {
  slide: (x, t) => air(x, t, 'bandpass', 1500, 3400, .13, .35, .03),
  draw: (x, t) => { air(x, t, 'bandpass', 1800, 4600, .11, .4, .02); click(x, t + .085, 900, .08); },
  shuffle: (x, t) => { for (let k = 0; k < 17; k++) air(x, t + k * .021 + (k > 8 ? .1 : 0), 'bandpass', 2300 + k * 90, 1800, .03, .24, .002, 1.6); air(x, t + .5, 'bandpass', 1400, 2800, .14, .3, .03); },
  place: (x, t) => { thump(x, t, 150, .13, .45); air(x, t, 'bandpass', 2200, 900, .06, .2, .002); },
  land: (x, t) => { thump(x, t, 96, .28, .8); air(x, t, 'lowpass', 1300, 180, .26, .3); },
  cast: (x, t) => { air(x, t, 'bandpass', 420, 3600, .42, .34, .24, 1.1); [523.3, 784, 1046.5].forEach((f, k) => bell(x, t + .2 + k * .055, f, .55, .11)); },
  chief: (x, t) => { air(x, t, 'bandpass', 260, 2800, .55, .34, .34, 1); [130.8, 196, 261.6, 329.6].forEach((f, k) => { tone(x, t + .16 + k * .03, 'sawtooth', f, f, 1, .045, .1); tone(x, t + .16 + k * .03, 'triangle', f, f, 1.1, .1, .08); }); [1046.5, 1318.5, 1568, 2093].forEach((f, k) => bell(x, t + .42 + k * .07, f, .8, .07)); },
  resolve: (x, t) => { bell(x, t, 659.3, .4, .13); bell(x, t + .07, 987.8, .5, .1); },
  fizzle: (x, t) => { air(x, t, 'bandpass', 3400, 300, .5, .4, .01, 1.4); tone(x, t, 'triangle', 620, 120, .42, .2); },
  tap: (x, t) => click(x, t, 620, .32), untap: (x, t) => click(x, t, 940, .24),
  count: (x, t) => { click(x, t, 1250, .3); click(x, t + .055, 1650, .22); }, uncount: (x, t) => { click(x, t, 1250, .26); click(x, t + .055, 860, .22); },
  token: (x, t) => { tone(x, t, 'sine', 330, 760, .1, .3); click(x, t + .08, 1100, .12); },
  attack: (x, t) => { air(x, t, 'bandpass', 700, 5200, .26, .45, .12, 1.2); [2310, 3120, 4470].forEach((f, k) => tone(x, t + .17, 'triangle', f, f * .985, .42 - k * .08, .06)); },
  block: (x, t) => { thump(x, t, 190, .12, .45); [1480, 2230].forEach(f => tone(x, t, 'triangle', f, f * .98, .16, .08)); },
  hit: (x, t) => { thump(x, t, 118, .34, .95); air(x, t, 'bandpass', 1700, 260, .18, .5, .002, .7); },
  loss: (x, t) => { tone(x, t, 'triangle', 294, 208, .26, .28); thump(x, t, 130, .14, .3); },
  life: (x, t) => { bell(x, t, 587.3, .4, .15); bell(x, t + .09, 880, .55, .14); },
  dies: (x, t) => { tone(x, t, 'sawtooth', 210, 52, .5, .11); air(x, t, 'lowpass', 1500, 120, .5, .36, .02); thump(x, t + .05, 90, .3, .4); },
  exile: (x, t) => { air(x, t, 'highpass', 900, 6500, .5, .2, .3); [1174.7, 1760].forEach((f, k) => tone(x, t + k * .08, 'sine', f, f * 1.5, .5, .07, .2)); },
  goad: (x, t) => { [0, .13].forEach((d, k) => { tone(x, t + d, 'sawtooth', 196 * (k ? 1.335 : 1), 192 * (k ? 1.335 : 1), k ? .34 : .11, .13, .015); tone(x, t + d, 'square', 98 * (k ? 1.335 : 1), 97 * (k ? 1.335 : 1), k ? .34 : .11, .06, .015); }); },
  turn: (x, t) => { bell(x, t, 523.3, .7, .18); bell(x, t + .13, 784, .95, .18); },
  pass: (x, t) => bell(x, t, 392, .45, .11),
  alert: (x, t) => { bell(x, t, 880, .22, .15); bell(x, t + .12, 880, .32, .15); },
  undo: (x, t) => air(x, t, 'bandpass', 3000, 900, .15, .28, .05),
  // the die's bounces, in step with throwDie
  dice: (x, t) => { air(x, t, 'bandpass', 900, 1900, .24, .16, .1); [[.546, 1], [.6, .35], [.949, .7], [.99, .3], [1.118, .45], [1.17, .22]].forEach(([d, g], k) => { click(x, t + d, 760 + k % 3 * 170, .5 * g); thump(x, t + d, 210, .06, .4 * g); }); },
  coin: (x, t) => { [2637, 4186].forEach(f => tone(x, t, 'sine', f, f, .6, .1)); for (let k = 0; k < 9; k++) tone(x, t + .12 + k * .1, 'sine', 3500, 3300, .05, .025); [[1.161, 1], [1.25, .5], [1.3, .3]].forEach(([d, g]) => { tone(x, t + d, 'sine', 2093, 2060, .22, .13 * g); click(x, t + d, 1500, .3 * g); }); },
  best: (x, t) => [523.3, 659.3, 784, 1046.5, 1318.5].forEach((f, k) => bell(x, t + k * .075, f, .8, .15)),
  worst: (x, t) => [311.1, 293.7, 277.2, 207.7].forEach((f, k) => tone(x, t + k * .17, 'triangle', f, f * (k === 3 ? .86 : .99), k === 3 ? .6 : .18, .24, .015)),
  out: (x, t) => { tone(x, t, 'sawtooth', 165, 41, .9, .13); thump(x, t + .1, 70, .6, .7); },
  win: (x, t) => { [392, 523.3, 659.3, 784].forEach((f, k) => { bell(x, t + k * .12, f, .7, .17); tone(x, t + k * .12, 'triangle', f / 2, f / 2, .3, .1); }); [523.3, 659.3, 784, 1046.5].forEach(f => { bell(x, t + .54, f, 1.7, .13); tone(x, t + .54, 'triangle', f / 2, f / 2, 1.2, .06, .03); }); },
  lose: (x, t) => { [392, 349.2, 311.1, 261.6].forEach((f, k) => { tone(x, t + k * .24, 'triangle', f, f, k === 3 ? 1.3 : .34, .2, .02); tone(x, t + k * .24, 'sine', f / 2, f / 2, k === 3 ? 1.4 : .34, .16, .02); }); },
};
/** Evens them out, so a hit doesn't drown a card being drawn. */
const MIX = { slide: 2, draw: 1.900, shuffle: 2.600, tap: 1.500, untap: 1.700, count: 1.500, uncount: 1.500, attack: 2, cast: 1.400, resolve: 1.200, undo: 2, goad: 1.700, alert: 1.500, pass: 1.200, land: .65, hit: .6, out: .6, dies: .85 };
/** Draws one sound into an audio context. Also lets a test listen without speakers. */
export function render(c, out, name, t) { const v = c.createGain(); v.gain.value = MIX[name] || 1; v.connect(out); SOUNDS[name]({ c: c, out: v }, t); }

let ctx = null, main = null, level = 0; const last = {};
/** v: from 0, off, to 1. */
export function setVolume(v) { level = v; if (main) main.gain.value = level; }
/** The audio clock everything shares, or null: browsers stay silent until the first click. */
let sink = '';
/** Plays everything through one device, by its id. False when that didn't work, and then nothing changes. */
export async function output(id) { sink = id || ''; if (!ctx || !ctx.setSinkId || ctx.sinkId === sink) return true; try { await ctx.setSinkId(sink); return true; } catch (e) { return false; } }
export function audio() {
  if (typeof window === 'undefined' || !window.AudioContext || (!ctx && navigator.userActivation && !navigator.userActivation.hasBeenActive)) return null;
  try { if (!ctx) { ctx = new AudioContext(); if (sink && ctx.setSinkId) ctx.setSinkId(sink).catch(() => {}); main = ctx.createGain(); main.gain.value = level; const k = ctx.createDynamicsCompressor(); k.threshold.value = -14; k.ratio.value = 5; main.connect(k).connect(ctx.destination); } if (ctx.state === 'suspended' && !document.hidden) ctx.resume().catch(() => {}); return ctx; } catch (e) { return null; } // no sound on this computer; the game goes on
}
export function play(name, delay, g) {
  if (!level || !SOUNDS[name] || document.hidden || !audio()) return;
  const go = () => { const t = ctx.currentTime + .005 + (delay || 0) / 1000; if (Math.abs(t - (last[name] || -9)) < .035) return; last[name] = t; const v = ctx.createGain(); v.gain.value = g || 1; v.connect(main); render(ctx, v, name, t); setTimeout(() => v.disconnect(), (delay || 0) + 3500); };
  if (ctx.state === 'running') go(); else ctx.resume().then(go, () => {});
}
