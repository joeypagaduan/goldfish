// Card movement. The table redraws at once; this then plays each card from where it was to where it is now.
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const GLIDE = 'cubic-bezier(.22, .9, .28, 1)', flying = new Map();
const mid = r => ({ x: r.left + r.width / 2, y: r.top + r.height / 2 });
const layer = () => { let l = document.getElementById('fly'); if (!l) { l = document.createElement('div'); l.id = 'fly'; document.body.append(l); } return l; };

/** Where every card on screen is right now, mid-flight ones included. Stops whatever was playing. */
export function snapshot(els, zoneOf) {
  const m = new Map();
  Object.entries(els).forEach(([i, el]) => {
    const f = flying.get(i), src = f ? f.box : el; if (!src.isConnected) return;
    const r = src.getBoundingClientRect(); if (r.width) m.set(i, Object.assign(mid(r), { w: el.offsetWidth, rot: el._rot || 0, z: f ? 'flying' : zoneOf(i) }));
    el.getAnimations().forEach(a => a.cancel());
  });
  flying.forEach((f, i) => land(i)); return m;
}
function land(i) { const f = flying.get(i); if (!f) return; flying.delete(i); f.box.remove(); f.el.style.opacity = ''; }
/** Slides a card from an old spot to its place, in its own layer of the page. */
export function glide(el, from, ms, delay) {
  if (calm.matches) return;
  const r = el.getBoundingClientRect(), to = mid(r), dx = from.x - to.x, dy = from.y - to.y, rot = el._rot || 0, k = from.w / el.offsetWidth;
  if (Math.abs(dx) + Math.abs(dy) < 1 && from.rot === rot && Math.abs(k - 1) < .01) return;
  const cs = getComputedStyle(el), base = cs.translate === 'none' ? '0px 0px' : cs.translate, [bx, by] = base.split(' ').map(parseFloat);
  el.animate([{ translate: dx + (bx || 0) + 'px ' + (dy + (by || 0)) + 'px', rotate: from.rot + 'deg', scale: String(k) }, { translate: (bx || 0) + 'px ' + (by || 0) + 'px', rotate: rot + 'deg', scale: '1' }], { duration: ms || 260, delay: delay || 0, easing: GLIDE, fill: 'backwards' });
}
/** Carries a copy of a card over the top of everything, to its place (or to a pile). turn: it starts face down and turns over. */
export function fly(i, el, from, to, o) {
  if (calm.matches) return;
  o = o || {}; const real = !to; if (real) to = Object.assign(mid(el.getBoundingClientRect()), { w: el.offsetWidth, rot: el._rot || 0 });
  const box = document.createElement('div'), inner = document.createElement('div'), c = el.cloneNode(true), W = to.w;
  c.removeAttribute('data-i'); c.className = 'card' + (el.classList.contains('down') ? ' down peek' : ''); c.style.cssText = ''; inner.className = 'spin'; box.className = 'flybox';
  box.style.cssText = '--w:' + W + 'px;left:' + (to.x - W / 2) + 'px;top:' + (to.y - W * .697) + 'px'; inner.append(c);
  if (o.turn) inner.insertAdjacentHTML('beforeend', '<div class="card back flipside"></div>'); box.append(inner); layer().append(box);
  const dx = from.x - to.x, dy = from.y - to.y, k = from.w / W, dist = Math.hypot(dx, dy), ms = o.ms || Math.min(520, 300 + dist * .22), t = { duration: ms, delay: o.delay || 0, easing: GLIDE, fill: 'both' };
  if (o.turn) inner.animate([{ transform: 'rotateY(180deg)' }, { transform: 'rotateY(0deg)' }], Object.assign({}, t, { easing: 'cubic-bezier(.4, 0, .2, 1)' }));
  if (real) { land(i); flying.set(i, { box: box, el: el }); el.style.opacity = '0'; }
  const a = box.animate([{ translate: dx + 'px ' + dy + 'px', rotate: (from.rot || 0) + 'deg', scale: String(k), opacity: o.appear ? 0 : 1 }, { opacity: 1, scale: String((k + 1) / 2 * 1.07), offset: .45 }, { translate: '0px 0px', rotate: (to.rot || 0) + 'deg', scale: '1', opacity: o.vanish ? 0 : 1 }], t);
  const done = () => { if (real && flying.get(i) && flying.get(i).box === box) land(i); else box.remove(); }; a.onfinish = done; a.oncancel = done;
}
export function pop(el, delay) { if (!calm.matches) el.animate([{ scale: '.4', opacity: 0 }, { scale: '1.08', opacity: 1, offset: .65 }, { scale: '1', opacity: 1 }], { duration: 300, delay: delay || 0, easing: 'ease-out', fill: 'backwards' }); }
/** A riffle for the library when it's shuffled. */
export function riffle(el) { if (el && !calm.matches) el.querySelectorAll('.back').forEach((b, k) => b.animate([{ translate: '0px 0px' }, { translate: (k % 2 ? 1 : -1) * 13 + 'px -3px', rotate: (k % 2 ? 7 : -7) + 'deg' }, { translate: '0px 0px' }], { duration: 170, iterations: 2, delay: k * 25, easing: 'ease-in-out' })); }
/** A life total that changed: a bump, and the amount drifting off it. */
export function bump(el, d) {
  if (!el || calm.matches) return;
  el.animate([{ scale: '1' }, { scale: '1.18' }, { scale: '1' }], { duration: 260, easing: 'ease-out' });
  const r = el.getBoundingClientRect(), f = document.createElement('div'); f.className = 'drift ' + (d > 0 ? 'up' : 'dn'); f.textContent = (d > 0 ? '+' : '\u2212') + Math.abs(d); f.style.cssText = 'left:' + (r.right + 2) + 'px;top:' + r.top + 'px'; layer().append(f);
  f.animate([{ opacity: 0, translate: '0px 8px' }, { opacity: 1, translate: '0px 0px', offset: .2 }, { opacity: 0, translate: '0px -22px' }], { duration: 850, easing: 'ease-out' }).onfinish = () => f.remove();
}
/** The card being dragged: it trails the pointer slightly and leans into the movement. */
export function dragGhost(g, x, y) {
  const s = { x: x, y: y, tx: x, ty: y, rot: 0, on: true }; const k = calm.matches ? 1 : .38;
  (function step() { if (!s.on) return; const vx = (s.tx - s.x) * k; s.x += vx; s.y += (s.ty - s.y) * k; s.rot += ((calm.matches ? 0 : Math.max(-14, Math.min(14, vx * .7))) - s.rot) * .25; g.style.transform = 'translate(' + (s.x - g.offsetWidth / 2) + 'px,' + (s.y - g.offsetHeight / 2) + 'px) rotate(' + s.rot + 'deg) scale(1.06)'; requestAnimationFrame(step); })();
  return { to(a, b) { s.tx = a; s.ty = b; }, stop() { s.on = false; return { x: s.x, y: s.y, rot: s.rot }; } };
}
