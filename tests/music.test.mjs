import test from 'node:test';
import assert from 'node:assert/strict';
import { TUNES, chord, midi, score } from '../js/music.js';

test('music: every bar adds up, and there is a chord for each', () => {
  Object.entries(TUNES).forEach(([k, t]) => { const bars = t.tune.split('|'); assert.equal(bars.length, t.chords.split(' ').length, k); bars.forEach((b, n) => assert.equal(b.split(' ').reduce((s, w) => s + +w.split('.')[1], 0), t.bar, k + ' bar ' + (n + 1))); });
});
test('music: the melody agrees with the chords', () => {
  Object.entries(TUNES).forEach(([k, t]) => { let on = 0, all = 0; const ch = t.chords.split(' ').map(chord); t.tune.split('|').forEach((b, n) => { let at = 0; b.split(' ').forEach(w => { const [x, l] = w.split('.'); if (x !== '-') { const p = midi(x) % 12, fits = ch[n].notes.includes(p); if (at % 4 === 0) { all++; if (fits) on++; } if (+l >= 8) assert(fits, k + ' bar ' + (n + 1) + ': long ' + x + ' clashes'); } at += +l; }); }); assert(on / all > .85, k + ' ' + on + '/' + all); });
});
test('music: the band stays in range and in time', () => {
  Object.keys(TUNES).forEach(k => [0, 1].forEach(p => { const s = score(k, p); assert.equal(s.steps, TUNES[k].bar * TUNES[k].chords.split(' ').length); s.forEach(e => { assert(e.at >= 0 && e.at < s.steps && e.len > 0); if (e.who !== 'drum') assert(e.n >= 31 && e.n <= 90, k + ' ' + e.who + ' ' + e.n); }); })); assert.notEqual(score('crystal', 0).find(e => e.g === .17).who, score('crystal', 1).find(e => e.g === .17).who);
  assert.deepEqual(chord('D/F#'), { root: 2, bass: 6, notes: [2, 6, 9] }); assert.equal(midi('A4'), 69);
});
