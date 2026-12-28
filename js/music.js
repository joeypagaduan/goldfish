// Background music: original tunes in the style of old role-playing games, written out as notes below and played live, so there are no audio files.
import { audio } from './sound.js';

/* ---------- the tunes ---------- */
// Melodies are "note.length" in sixteenths, "-" is a rest, "|" ends a bar. chords: one per bar, "D/F#" is D with F# in the bass.
// The rest of the band is worked out from the chords: bass and arp say which steps play which chord note. drums: k kick, s snare, h hat, o open hat, r rim.
export const TUNES = {
  harbor: { name: 'Lantern Harbor', scene: 'home', bpm: 100, bar: 12, lead: ['flute', 'reed'], pad: ['strings', .05], bass: ['round', [[0, 0, 7]], .3], arp: ['harp', [0, 1, 2, 3, 2, 1], 2, .16, 12],
    chords: 'G D/F# Em C G Am D D G D/F# Em C G/D D G G Em Bm C G Am Em C D Em Bm C G Am D G D',
    tune: 'B4.4 D5.4 G5.4|F#5.6 E5.2 D5.4|E5.4 G5.4 B5.4|G5.8 E5.4|D5.6 E5.2 D5.4|C5.6 D5.2 E5.4|D5.4 A4.4 F#5.4|D5.8 C5.4|B4.4 D5.4 G5.4|A5.6 G5.2 F#5.4|G5.4 F#5.2 E5.2 B5.4|E5.8 G5.4|D5.6 G5.2 B5.4|A5.6 G5.2 F#5.4|G5.12|-.12|E5.6 F#5.2 G5.4|F#5.8 D5.4|E5.6 D5.2 C5.4|B4.12|C5.4 E5.4 A5.4|G5.8 E5.4|E5.4 G5.4 C6.4|A5.12|B5.6 A5.2 G5.4|F#5.4 D5.4 B4.4|C5.4 E5.4 G5.4|D5.12|E5.4 C5.4 E5.4|F#5.6 E5.2 D5.4|G5.12|-.4 A4.4 C5.4' },
  overworld: { name: 'Eight-Bit Overworld', era: '80s', scene: 'table', bpm: 126, bar: 16, dry: true, lead: ['pulse', 'square'], second: ['square', .045], bass: ['tri', [[0, 0, 3], [4, 0, 2], [6, 12, 2], [8, 0, 3], [12, 7, 2], [14, 12, 2]], .3], arp: ['thin', [0, 1, 2, 1], 2, .035, 12], drums: ['k..hs..hk.khs..h', .5],
    chords: 'C Bb F C C Bb Ab G C Bb F C Ab Bb C C Am F C G Am F Dm G',
    tune: 'G4.4 C5.6 D5.2 E5.4|F5.6 E5.2 D5.8|C5.4 F5.6 G5.2 A5.4|G5.12 E5.4|G4.4 C5.6 D5.2 E5.4|F5.6 G5.2 F5.4 D5.4|Eb5.6 F5.2 Eb5.4 C5.4|D5.12 G4.4|G4.4 C5.6 D5.2 E5.4|F5.6 E5.2 D5.8|C5.4 F5.6 G5.2 A5.4|G5.12 E5.4|Eb5.6 F5.2 G5.4 Ab5.4|F5.6 G5.2 Ab5.4 Bb5.4|C6.12 G5.4|E5.8 -.8|A5.6 G5.2 E5.4 C5.4|F5.6 E5.2 C5.8|E5.6 F5.2 G5.4 E5.4|D5.16|A5.6 B5.2 C6.4 A5.4|A5.6 G5.2 F5.8|D5.4 F5.4 A5.4 F5.4|G5.12 G4.4' },
  crystal: { name: 'Crystal Road', era: '90s', scene: 'table', bpm: 104, bar: 16, lead: ['flute', 'violin'], pad: ['strings', .05], bass: ['round', [[0, 0, 5], [6, 0, 2], [8, 7, 4], [12, 12, 3]], .3], arp: ['harp', [0, 1, 2, 3, 2, 1, 2, 3], 2, .13, 12], drums: ['k..hr..hk.hhr..h', .24],
    chords: 'D A/C# Bm G D A G A G A F#m Bm G Em A A Bb C D D Bb C Bm A',
    tune: 'F#5.6 E5.2 D5.4 A4.4|C#5.6 D5.2 E5.8|D5.4 F#5.4 B5.6 A5.2|G5.6 A5.2 B5.4 G5.4|A5.8 F#5.4 D5.4|E5.6 F#5.2 E5.4 C#5.4|D5.8 B4.4 D5.4|E5.12 -.4|B5.6 A5.2 G5.4 D5.4|A5.6 B5.2 C#6.4 A5.4|A5.6 F#5.2 C#5.8|D5.4 F#5.4 B5.8|B5.6 A5.2 G5.4 B5.4|G5.6 F#5.2 E5.4 G5.4|A5.8 E5.4 C#5.4|E5.12 -.4|F5.6 D5.2 Bb4.8|G5.6 E5.2 C5.8|A5.12 F#5.4|D5.16|Bb5.6 A5.2 F5.8|G5.6 A5.2 C6.8|B5.8 F#5.8|E5.8 C#5.4 A4.4' },
  savepoint: { name: 'Last Save Point', era: '2000s', scene: 'table', bpm: 80, bar: 16, lead: ['piano', 'violin'], pad: ['strings', .06], bass: ['round', [[0, 0, 14]], .22], arp: ['piano', [0, 1, 2, 3, 4, 3, 2, 1], 2, .1, 0], drums: ['k.......r.......', .14],
    chords: 'Am F C G Am F Dm E F G Em Am F G Am E',
    tune: 'E5.4 A5.6 B5.2 C6.4|A5.12 F5.4|G5.6 E5.2 C5.4 E5.4|D5.16|C5.4 E5.6 F5.2 A5.4|A5.6 G5.2 F5.4 C5.4|D5.6 E5.2 F5.4 A5.4|G#5.12 B5.4|C6.6 B5.2 A5.8|B5.6 A5.2 G5.4 D5.4|E5.4 G5.4 B5.8|A5.12 E5.4|F5.6 G5.2 A5.4 C6.4|B5.6 G5.2 D5.8|C5.6 B4.2 A4.8|B4.8 E5.4 G#4.4' },
  final: { name: 'Final Phase', scene: 'danger', bpm: 152, bar: 16, lead: ['pulse', 'violin'], second: ['brass', .05], pad: ['strings', .035], bass: ['saw', [[0, 0, 2], [2, 0, 1], [3, 0, 1], [4, 0, 2], [6, 0, 1], [7, 0, 1], [8, 0, 2], [10, 0, 1], [11, 0, 1], [12, 7, 2], [14, 12, 2]], .17], arp: ['thin', [0, 2, 1, 2], 2, .025, 12], drums: ['k.hks.h.kkh.s.ho', .5],
    chords: 'Em Em C D Em Em C B Am D G C Am Em B B',
    tune: 'E5.4 B4.2 E5.2 G5.4 F#5.2 E5.2|B5.6 A5.2 G5.4 E5.4|G5.4 E5.2 G5.2 C6.4 B5.2 G5.2|A5.6 F#5.2 D5.8|E5.4 B4.2 E5.2 G5.4 F#5.2 E5.2|B5.6 C6.2 B5.4 G5.4|E5.4 G5.4 C6.4 E6.4|D#6.8 B5.4 F#5.4|C6.6 B5.2 A5.4 E5.4|A5.6 G5.2 F#5.4 D5.4|B5.6 A5.2 G5.4 D5.4|G5.6 F#5.2 E5.4 C5.4|A4.4 C5.4 E5.4 A5.4|G5.6 F#5.2 E5.4 B4.4|D#5.4 F#5.4 B5.4 D#6.4|B5.12 -.4' },
};

/* ---------- from written notes to what plays when ---------- */
const PC = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }, pc = n => (PC[n[0]] + (n[1] === '#' ? 1 : n[1] === 'b' ? 11 : 0)) % 12;
export const midi = n => { const m = n.match(/^([A-G][#b]?)(\d)$/); return pc(m[1]) + 12 * (+m[2] + 1); };
/** A chord's notes as pitch classes, and its bass. */
export function chord(w) { const [c, low] = w.split('/'), m = c.match(/^([A-G][#b]?)(m?)$/), r = pc(m[1]); return { root: r, bass: low ? pc(low) : r, notes: [r, (r + (m[2] ? 3 : 4)) % 12, (r + 7) % 12] }; }
const made = {};
/** Every note of one time through: { at, len (both in sixteenths), who, n: midi note or a drum, g: loudness }. pass: the tune changes instrument each time round. */
export function score(key, pass) {
  const k = key + pass % 2; if (made[k]) return made[k]; const t = TUNES[key], out = [], ch = t.chords.split(' ').map(chord), B = t.bar, add = (at, len, who, n, g) => out.push({ at, len, who, n, g });
  t.tune.split('|').forEach((bar, b) => { let at = b * B; bar.split(' ').forEach(w => { const [n, l] = w.split('.'), len = +l; if (n !== '-') { const m = midi(n); add(at, len, t.lead[pass % 2], m, .17); if (t.second && (at - b * B) % 4 === 0) { let q = m - 3; while (!ch[b].notes.includes(q % 12)) q--; add(at, len, t.second[0], q, t.second[1]); } } at += len; }); });
  ch.forEach((c, b) => {
    const at = b * B, near = c.notes.map(p => 55 + (p - 55 % 12 + 12) % 12).sort((x, y) => x - y), low = 36 + (c.bass - 36 % 12 + 12) % 12, root = low > 43 ? low - 12 : low;
    if (t.pad) near.forEach(n => add(at, B, t.pad[0], n, t.pad[1]));
    t.bass[1].forEach(([s, up, len]) => { let n = root + up; if (up === 7 && c.bass !== c.root) n = root + 12; add(at + s, len, t.bass[0], n, t.bass[2]); });
    const wide = near.concat(near.map(n => n + 12)), [who, steps, every, g, up] = t.arp; for (let s = 0; s < B; s += every) add(at + s, every * 2, who, wide[steps[s / every % steps.length]] + up, g);
    if (t.drums) [...t.drums[0]].forEach((d, s) => { if (d !== '.') add(at + s, 1, 'drum', d, t.drums[1]); }); if (t.drums && b % 8 === 7 && t.drums[1] > .3) [12, 13, 14, 15].forEach(s => add(at + s, 1, 'drum', 's', t.drums[1] * .55));
  });
  return (made[k] = Object.assign(out.sort((a, b) => a.at - b.at), { steps: ch.length * B }));
}

/* ---------- the instruments ---------- */
const kits = new WeakMap();
/** Waves and noise shared by every note. */
function kit(c) {
  let k = kits.get(c); if (k) return k; const wave = duty => { const n = 32, re = new Float32Array(n), im = new Float32Array(n); for (let j = 1; j < n; j++) { re[j] = 2 / (j * Math.PI) * Math.sin(2 * Math.PI * j * duty); im[j] = 2 / (j * Math.PI) * (1 - Math.cos(2 * Math.PI * j * duty)); } return c.createPeriodicWave(re, im); };
  const b = c.createBuffer(1, c.sampleRate, c.sampleRate), d = b.getChannelData(0); for (let j = 0; j < d.length; j++) d[j] = Math.random() * 2 - 1; k = { thin: wave(.125), pulse: wave(.25), noise: b }; kits.set(c, k); return k;
}
const hz = n => 440 * Math.pow(2, (n - 69) / 12);
function osc(c, type, f, t, end, to, det) { const o = c.createOscillator(); if (typeof type === 'string') o.type = type; else o.setPeriodicWave(type); o.frequency.value = f; if (det) o.detune.value = det; o.connect(to); o.start(t); o.stop(end); return o; }
/** A loudness shape: up in a, down to s of the peak over d, held to the end of the note, then gone in r. */
function shape(c, out, t, len, g, a, d, s, r) { const v = c.createGain(), p = v.gain, e = t + Math.max(len, a + .01); p.setValueAtTime(0, t); p.linearRampToValueAtTime(g, t + a); p.setTargetAtTime(g * s, t + a, d); p.setTargetAtTime(0, e, r); v.connect(out); return [v, e + r * 6]; }
const lowpass = (c, out, f, q) => { const x = c.createBiquadFilter(); x.type = 'lowpass'; x.frequency.value = f; x.Q.value = q || .5; x.connect(out); return x; };
/** The gentle wobble on long notes. */
function wobble(c, os, t, len, end, depth) { if (len < .28) return; const l = c.createOscillator(), g = c.createGain(); l.frequency.value = 5.4; g.gain.setValueAtTime(0, t); g.gain.setValueAtTime(0, t + .16); g.gain.linearRampToValueAtTime(depth, t + .4); l.connect(g); os.forEach(o => g.connect(o.detune)); l.start(t); l.stop(end); }
const INST = {
  pulse: (c, o, t, len, f, g) => { const [v, e] = shape(c, o, t, len * .92, g * .62, .004, .12, .7, .02); wobble(c, [osc(c, kit(c).pulse, f, t, e, v)], t, len, e, 14); },
  square: (c, o, t, len, f, g) => { const [v, e] = shape(c, o, t, len * .92, g * .5, .004, .15, .65, .02); wobble(c, [osc(c, 'square', f, t, e, v)], t, len, e, 12); },
  thin: (c, o, t, len, f, g) => { const [v, e] = shape(c, o, t, len * .4, g, .002, .05, .3, .02); osc(c, kit(c).thin, f, t, e, v); },
  tri: (c, o, t, len, f, g) => { const [v, e] = shape(c, o, t, len * .85, g, .003, .3, .8, .015); osc(c, 'triangle', f, t, e, v); },
  flute: (c, o, t, len, f, g) => { const [v, e] = shape(c, o, t, len * .95, g, .035, .2, .8, .05), l = lowpass(c, v, 2600), h = c.createGain(); h.gain.value = .22; h.connect(l); wobble(c, [osc(c, 'triangle', f, t, e, l), osc(c, 'sine', f * 2, t, e, h)], t, len, e, 16); },
  reed: (c, o, t, len, f, g) => { const [v, e] = shape(c, o, t, len * .95, g * .5, .03, .2, .8, .05), l = lowpass(c, v, f * 3.2, 1); wobble(c, [osc(c, kit(c).pulse, f, t, e, l)], t, len, e, 14); },
  violin: (c, o, t, len, f, g) => { const [v, e] = shape(c, o, t, len * .97, g * .4, .06, .3, .85, .07), l = lowpass(c, v, Math.min(5200, f * 4.5)); wobble(c, [osc(c, 'sawtooth', f, t, e, l, -5), osc(c, 'sawtooth', f, t, e, l, 6)], t, len, e, 17); },
  strings: (c, o, t, len, f, g) => { const [v, e] = shape(c, o, t, len * .97, g, .22, .5, .8, .16), l = lowpass(c, v, 1250); osc(c, 'sawtooth', f, t, e, l, -8); osc(c, 'sawtooth', f, t, e, l, 8); },
  brass: (c, o, t, len, f, g) => { const [v, e] = shape(c, o, t, len * .85, g, .025, .15, .7, .04), l = lowpass(c, v, 700, 1); l.frequency.setValueAtTime(500, t); l.frequency.linearRampToValueAtTime(2300, t + .06); l.frequency.setTargetAtTime(1200, t + .06, .2); osc(c, 'sawtooth', f, t, e, l, -4); osc(c, 'sawtooth', f, t, e, l, 5); },
  harp: (c, o, t, len, f, g) => { const [v, e] = shape(c, o, t, .05, g, .002, .05, .75, .22); osc(c, 'triangle', f, t, e, v); const [w, x] = shape(c, o, t, .02, g * .3, .001, .02, .5, .06); osc(c, 'sine', f * 3, t, x, w); },
  piano: (c, o, t, len, f, g) => { const [v, e] = shape(c, o, t, len * 1.1, g, .003, .35, .28, .16), l = lowpass(c, v, Math.min(6000, 1400 + f * 3)); osc(c, 'triangle', f, t, e, l, -2); osc(c, 'triangle', f, t, e, l, 3); const [w, x] = shape(c, o, t, .03, g * .28, .001, .05, .4, .1); osc(c, 'sine', f * 2.003, t, x, w); osc(c, 'sine', f * 4.01, t, x, w); },
  round: (c, o, t, len, f, g) => { const [v, e] = shape(c, o, t, len * .92, g, .008, .35, .6, .05), l = lowpass(c, v, 700); osc(c, 'triangle', f, t, e, l); const h = c.createGain(); h.gain.value = .25; h.connect(l); osc(c, 'sawtooth', f, t, e, h); },
  saw: (c, o, t, len, f, g) => { const [v, e] = shape(c, o, t, len * .8, g, .004, .12, .6, .02), l = lowpass(c, v, 1100, 2); osc(c, 'sawtooth', f, t, e, l); osc(c, 'square', f, t, e, l, 4); },
};
function drum(c, o, t, d, g) {
  const hit = (type, f, len, v) => { const n = c.createBufferSource(), x = c.createBiquadFilter(); n.buffer = kit(c).noise; x.type = type; x.frequency.value = f; const [a, e] = shape(c, o, t, .004, v, .001, len / 3, .2, len / 4); n.connect(x).connect(a); n.start(t, Math.random() * .5); n.stop(e); };
  if (d === 'k') { const [v, e] = shape(c, o, t, .05, g * .9, .002, .05, .5, .05), q = osc(c, 'sine', 140, t, e, v); q.frequency.exponentialRampToValueAtTime(44, t + .11); } else if (d === 's') { hit('bandpass', 1900, .16, g * .62); const [v, e] = shape(c, o, t, .02, g * .3, .001, .03, .4, .03); osc(c, 'triangle', 190, t, e, v); } else if (d === 'r') hit('bandpass', 1500, .05, g * .8); else hit('highpass', 7000, d === 'o' ? .22 : .05, g * .24);
}
/** Plays the notes from one step up to another. t0: when step 0 falls, in the context's time. */
export function perform(c, out, key, pass, from, to, t0) {
  const s = 15 / TUNES[key].bpm; score(key, pass).forEach(e => { if (e.at < from || e.at >= to) return; const t = t0 + e.at * s; if (e.who === 'drum') drum(c, out.dry, t, e.n, e.g); else INST[e.who](c, /^(round|saw|tri)$/.test(e.who) ? out.dry : out.wet, t, e.len * s, hz(e.n), e.g); });
}
/** Evens the tunes out against each other. */
const MIX = { harbor: 1, overworld: 1, crystal: .87, savepoint: 1.030, final: .85 };
/** Where a tune's instruments plug in: straight through, or with the soft echo those consoles had. */
export function desk(c, key, to) {
  const v = c.createGain(), wet = c.createGain(), d = c.createDelay(1), fb = c.createGain(), l = lowpass(c, d, 2400), s = c.createGain(); v.gain.value = MIX[key]; v.connect(to); wet.connect(v); if (TUNES[key].dry) return { dry: v, wet: wet, gain: v };
  d.delayTime.value = 45 / TUNES[key].bpm; fb.gain.value = .34; s.gain.value = .3; wet.connect(l); d.connect(fb).connect(l); d.connect(s).connect(v); return { dry: v, wet: wet, gain: v, end: () => fb.disconnect() };
}

/* ---------- what's playing ---------- */
let level = 0, choice = 'mix', scene = 'home', main = null, now = null, timer = 0, dip = 0; const order = Object.keys(TUNES).filter(k => TUNES[k].scene === 'table'); let turn = Math.floor(Math.random() * order.length);
const wanted = () => (scene === 'table' ? (TUNES[choice] ? choice : order[turn % order.length]) : Object.keys(TUNES).find(k => TUNES[k].scene === scene));
/** What's playing now, or ''. */
export const playing = () => (now ? now.key : '');
function stop() { if (!now) return; const o = now, c = audio(); now = null; o.out.gain.gain.setTargetAtTime(0, c.currentTime, .22); setTimeout(() => { o.out.gain.disconnect(); if (o.out.end) o.out.end(); }, 1600); }
function start(key) {
  const c = audio(); if (!c) return; if (!main) { main = c.createGain(); main.gain.value = 0; main.connect(c.destination); } fade(); stop();
  now = { key: key, pass: 0, step: 0, t0: c.currentTime + .25, out: desk(c, key, main) }; clearInterval(timer); timer = setInterval(tick, 120); tick();
}
/** Writes the next second or so of music into the audio clock, so a busy page doesn't make it stumble. */
function tick() {
  if (!now) return clearInterval(timer); const c = audio(); if (!c || c.state !== 'running') return; const s = 15 / TUNES[now.key].bpm, all = score(now.key, now.pass).steps; if (c.currentTime > now.t0 + now.step * s + .3) now.t0 = c.currentTime + .1 - now.step * s; // after a pause it carries on where it was
  const to = Math.min(all, Math.ceil((c.currentTime + .9 - now.t0) / s)); if (to > now.step) { perform(c, now.out, now.key, now.pass, now.step, to, now.t0); now.step = to; }
  if (now.step >= all) { now.t0 += all * s; now.step = 0; now.pass++; if (scene === 'table' && !TUNES[choice] && now.pass >= 3 && now.key === order[turn % order.length]) { const end = now; setTimeout(() => { if (now === end) { turn++; start(wanted()); } }, Math.max(0, (end.t0 - c.currentTime) * 1000)); } }
}
function fade() { const c = audio(); if (main && c) main.gain.setTargetAtTime(level * (Date.now() < dip ? .12 : 1), c.currentTime, .12); }
function sync() { if (!level) { fade(); stop(); return; } fade(); if (audio() && playing() !== wanted()) start(wanted()); }
/** 0 off, 1 quiet, 2 normal, 3 loud. tune: which one plays at the table, or 'mix'. */
export function setMusic(v, tune) { level = [0, .1, .2, .42][v] || 0; choice = tune; sync(); }
/** 'home', 'table', or 'danger' when your life is low. */
export function setScene(s) { scene = s; sync(); }
/** Plays a tune straight away, to hear what it's like. It lasts until you go somewhere else. */
export function sample(key) { if (level && TUNES[key]) start(key); }
/** Steps back for a moment, for a fanfare. */
export function duck(ms) { dip = Date.now() + ms; fade(); setTimeout(fade, ms + 20); }
if (typeof document !== 'undefined') {
  // browsers allow sound only after a click or a key
  const wake = () => { if (!audio()) return; removeEventListener('pointerup', wake); removeEventListener('keyup', wake); sync(); }; addEventListener('pointerup', wake); addEventListener('keyup', wake);
  document.addEventListener('visibilitychange', () => { const c = audio(); if (c) (document.hidden ? c.suspend() : c.resume()).catch(() => {}); });
}
