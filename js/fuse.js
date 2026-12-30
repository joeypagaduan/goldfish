// The fuse under the steps of the turn: how long a player still has to respond. It stops burning while they're in the middle of something.
const W = 200, H = 24, MID = H / 2, rnd = Math.random, still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
export const cord = own => '<div class="fuse"' + (own ? '' : ' id="fz"') + ' aria-hidden="true"><svg class="cord" viewBox="0 0 ' + W + ' ' + H + '" preserveAspectRatio="none"><path d="M0 ' + MID + 'H' + W + '" vector-effect="non-scaling-stroke"/></svg><svg class="bolt" viewBox="0 0 ' + W + ' ' + H + '" preserveAspectRatio="none">' + ['halo', 'body', 'vein', 'forks', 'core'].map(c => '<path class="' + c + '" vector-effect="non-scaling-stroke"/>').join('') + '</svg><svg class="spark" viewBox="-20 -20 40 40"><path class="burst"/><path class="heart"/><path class="embers"/></svg></div>';
/** Lightning from the start of the cord to x: sharp turns, up and down by turns, now and then a long one. */
function jagged(to, wild) { const l = [[0, MID]]; let x = 0, s = rnd() < .5 ? 1 : -1; while ((x += 3 + rnd() * rnd() * 15) < to - 2) { l.push([x, MID + s * (2 + rnd() * wild)]); if (rnd() < .3 && x + 1.5 < to) l.push([x += 1.2, MID - s * (1 + rnd() * wild * .7)]); else s = -s; } l.push([to, MID]); return l; }
const path = l => 'M' + l.map(p => p.map(v => v.toFixed(1)).join(' ')).join('L');
const star = (n, a, b) => path(Array.from({ length: n * 2 }, (z, k) => { const r = k % 2 ? b * (.7 + rnd() * .6) : a * (.55 + rnd() * .6), t = k * Math.PI / n + rnd() * .2; return [Math.cos(t) * r, Math.sin(t) * r]; })) + 'Z';
/** A new shape, a few times a second. */
function strike(e, k) {
  const to = Math.max(1, k * W), main = jagged(to, 8.5), set = (c, d) => { const x = e.querySelector('.' + c); if (x) x.setAttribute('d', d); }, d = path(main); ['halo', 'body', 'core'].forEach(c => set(c, d)); set('vein', path(jagged(to, 11)));
  set('forks', Array.from({ length: Math.min(6, Math.ceil(to / 30)) }, () => { const [x, y] = main[Math.floor(rnd() * main.length)], up = y < MID ? -1 : 1, a = 3 + rnd() * 5, b = 2 + rnd() * 5; return path([[x, y], [x + a, y + up * (3 + rnd() * 4)], [x + a + 1, y + up * (1 + rnd() * 3)], [x + a + b, y + up * (5 + rnd() * 6)]]); }).join(''));
  set('burst', star(7, 19, 4)); set('heart', star(6, 9, 4)); set('embers', Array.from({ length: 5 }, () => { const t = rnd() * 6.283, r = 10 + rnd() * 6, q = r + 2 + rnd() * 4; return path([[Math.cos(t) * r, Math.sin(t) * r], [Math.cos(t) * q, Math.sin(t) * q]]); }).join(''));
}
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
/** The panel of the spell, trigger or step in question. The fuse burns in there, and under the steps of the turn when there's no panel. */
const panel = () => document.querySelector('.stack.ask') || document.querySelector('.stack');
export function paint() {
  const base = document.getElementById('fz'), box = rope && panel(); document.querySelectorAll('.stack .fuse').forEach(x => { if (x.parentNode !== box) x.remove(); }); if (box && base) base.classList.remove('lit');
  if (box && !box.querySelector('.fuse')) { const t = document.createElement('div'); t.innerHTML = cord(true); box.insertBefore(t.firstChild, box.querySelector('.note')); }
  const e = box ? box.querySelector('.fuse') : base; if (!e) return; e.classList.toggle('lit', !!rope); if (!rope) return; const k = Math.max(0, Math.min(1, rope.left / rope.time));
  e.style.setProperty('--left', (k * 100).toFixed(2) + '%'); e.style.setProperty('--fc', rope.color); e.classList.toggle('low', rope.left < Math.min(4000, rope.time * .3)); if (!still() || !e._k || Math.abs(e._k - k) > .02) { e._k = k; strike(e, k); }
}
