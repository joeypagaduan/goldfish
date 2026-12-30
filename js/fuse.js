// The fuse under the steps of the turn: how long a player still has to respond. It stops burning while they're in the middle of something.
const LINES = ['0,8 9,4 17,10 28,5 36,9 47,3 58,10 66,6 78,9 89,4 98,10 110,5 119,8 131,3 140,10 152,6 161,9 173,4 184,10 192,6 200,8', '0,7 7,10 19,4 26,8 39,3 49,9 60,5 71,10 80,4 92,8 101,3 113,10 124,6 133,9 146,4 155,10 166,5 178,9 187,3 200,7', '0,8 12,6 22,9 33,3 44,8 55,4 63,9 75,5 86,10 95,6 107,9 117,3 128,7 137,4 149,9 158,5 170,10 181,6 200,8'];
export const cord = () => '<div class="fuse" id="fz" aria-hidden="true"><svg class="cord" viewBox="0 0 200 14" preserveAspectRatio="none"><path d="M0 7H200" vector-effect="non-scaling-stroke"/></svg><div class="bolt"><svg viewBox="0 0 200 14" preserveAspectRatio="none">' + LINES.map(p => '<polyline vector-effect="non-scaling-stroke" points="' + p + '"/>').join('') + '</svg></div><i class="spark"></i></div>';
let rope = null, tick = 0;
/** Lights it, or keeps it burning if it's the same question. then: what happens when it's burnt down. busy: whether they're in the middle of something. */
export function burn(key, time, color, busy, then) {
  if (rope && rope.key === key && rope.time === time) { rope.then = then; rope.busy = busy; return paint(); }
  clearInterval(tick); rope = { key, time, left: time, color, busy, then, at: Date.now() }; paint();
  tick = setInterval(() => { const now = Date.now(), d = now - rope.at; rope.at = now; if (rope.busy && rope.busy()) rope.left = Math.max(rope.left, Math.min(rope.time, 3000)); else rope.left -= d; if (rope.left <= 0) { const f = rope.then; if (f) { quench(); return f(); } rope.left = 0; } paint(); }, 100);
}
export function quench() { clearInterval(tick); rope = null; paint(); }
/** They did something: they get at least this long from now. */
export const breathe = t => { if (rope && rope.then) rope.left = Math.max(rope.left, Math.min(rope.time, t)); };
export function paint() {
  const e = document.getElementById('fz'); if (!e) return; e.classList.toggle('lit', !!rope); if (!rope) return; const k = Math.max(0, Math.min(1, rope.left / rope.time));
  e.style.setProperty('--left', (k * 100).toFixed(2) + '%'); e.style.setProperty('--fc', rope.color); e.classList.toggle('low', rope.left < Math.min(3000, rope.time * .3));
}
