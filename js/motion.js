// Card movement. The table redraws at once; this then plays each card from where it was to where it is now.
import { compact } from './touch.js';
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const GLIDE = 'cubic-bezier(.22, .9, .28, 1)', flying = new Map();
const mid = r => ({ x: r.left + r.width / 2, y: r.top + r.height / 2 });
const layer = () => { let l = document.getElementById('fly'); if (!l) { l = document.createElement('div'); l.id = 'fly'; document.body.append(l); } return l; };

/** Where every card on screen is right now, mid-flight ones included. Stops whatever was playing. */
export function snapshot(els, zoneOf) {
  const m = new Map();
  Object.entries(els).forEach(([i, el]) => {
    const f = flying.get(i), src = f ? f.box : el; if (!src.isConnected) return;
    const r = src.getBoundingClientRect(); if (r.width) m.set(i, Object.assign(mid(r), { w: f && f.big ? r.width : el.offsetWidth, rot: el._rot || 0, z: f ? 'flying' : zoneOf(i) }));
    el.getAnimations().forEach(a => a.cancel());
  });
  flying.forEach((f, i) => land(i)); return m;
}
function land(i) { const f = flying.get(i); if (!f) return; flying.delete(i); f.box.remove(); if (f.done) f.done(); f.el.style.opacity = ''; }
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
  const box = document.createElement('div'), inner = document.createElement('div'), c = el.cloneNode(true), W = Math.max(to.w, from.w), end = to.w / W; // drawn at its largest, so it stays sharp
  c.removeAttribute('data-i'); c.className = 'card' + (el.classList.contains('down') ? ' down peek' : ''); c.style.cssText = ''; inner.className = 'spin'; box.className = 'flybox';
  box.style.cssText = '--w:' + W + 'px;left:' + (to.x - W / 2) + 'px;top:' + (to.y - W * .697) + 'px'; inner.append(c);
  if (o.slv != null) box.style.setProperty('--slv', 'var(--slv' + o.slv + ')'); if (o.turn) inner.insertAdjacentHTML('beforeend', '<div class="card back flipside"></div>'); box.append(inner); layer().append(box);
  const dx = from.x - to.x, dy = from.y - to.y, k = from.w / W, dist = Math.hypot(dx, dy), ms = o.ms || Math.min(520, 300 + dist * .22), t = { duration: ms, delay: o.delay || 0, easing: GLIDE, fill: 'both' };
  if (o.turn) inner.animate([{ transform: 'rotateY(180deg)' }, { transform: 'rotateY(0deg)' }], Object.assign({}, t, { easing: 'cubic-bezier(.4, 0, .2, 1)' }));
  if (real) { land(i); flying.set(i, { box: box, el: el }); el.style.opacity = '0'; }
  const a = box.animate([{ translate: dx + 'px ' + dy + 'px', rotate: (from.rot || 0) + 'deg', scale: String(k), opacity: o.appear ? 0 : 1 }, { opacity: 1, scale: String((k + end) / 2 * 1.07), offset: .45 }, { translate: '0px 0px', rotate: (to.rot || 0) + 'deg', scale: String(end), opacity: o.vanish ? 0 : 1 }], t);
  const done = () => { if (real && flying.get(i) && flying.get(i).box === box) land(i); else box.remove(); }; a.onfinish = done; a.oncancel = done;
}
/** A card back sliding into someone's hand, one after another. */
export function deal(el, k, from) { if (calm.matches) return; const r = from && el.getBoundingClientRect(), x = r ? from.left + from.width / 2 - r.left - r.width / 2 : -90, y = r ? from.top + from.height / 2 - r.top - r.height / 2 : -46; el.animate([{ translate: x + 'px ' + y + 'px', scale: '1.5', opacity: r ? 1 : 0 }, { translate: x * .25 + 'px ' + (y * .3 - 6) + 'px', opacity: 1, offset: .55 }, { translate: '0px 0px', scale: '1', opacity: 1 }], { duration: 460, delay: k * 90, easing: GLIDE, fill: 'backwards' }); }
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

/* ---------- the big moment when a card is played ---------- */
let onstage = null;
/** True while a card is being shown big and hasn't had its time yet. */
export const showing = () => !!(onstage && !onstage.seen);
/**
 * Brings a card from where it was to the middle of the screen, large, then shrinks it into its place.
 * o: { ac: the player's color, sparks: [colors], who, verb, chief: a commander, hold: ms, stay(): keep it up a little longer?, home(): where it goes when its board isn't showing }
 */
export function spotlight(i, el, from, o) {
  if (calm.matches) return; if (onstage) onstage.clear(); land(i);
  const small = compact(), H = small ? Math.min(innerHeight * .66, innerWidth * .62) : Math.min(innerHeight * .7, innerWidth * .5), W = H / 1.394, cx = innerWidth * (small ? .3 : .5), cy = innerHeight * .48, /* on a phone, beside what you can answer with */ start = from || { x: cx, y: innerHeight + H / 2, w: W * .4, rot: 0 };
  const stage = document.createElement('div'), box = document.createElement('div'), inner = document.createElement('div'), c = el.cloneNode(true), src = c.querySelector('img');
  stage.className = 'stage' + (o.chief ? ' chief' : ''); stage.style.cssText = '--ac:' + (o.chief ? '#ffd36b' : o.ac) + ';--x:' + cx + 'px;--y:' + cy + 'px;--h:' + H + 'px'; stage.innerHTML = '<div class="rays"></div><div class="ring"></div><div class="ring two"></div>';
  c.removeAttribute('data-i'); c.className = 'card'; c.style.cssText = ''; c.querySelectorAll('.tags, .pt').forEach(x => x.remove()); c.insertAdjacentHTML('beforeend', '<div class="sheen"></div>');
  inner.className = 'spin'; box.className = 'flybox big'; box.style.cssText = '--ac:' + (o.chief ? '#ffd36b' : o.ac) + ';--w:' + W + 'px;left:' + (cx - W / 2) + 'px;top:' + (cy - H / 2) + 'px'; inner.append(c); inner.insertAdjacentHTML('beforeend', '<div class="card back flipside"></div>'); box.append(inner);
  const cap = document.createElement('div'); cap.className = 'cap'; cap.innerHTML = '<b></b><span></span>'; cap.firstChild.textContent = o.verb; cap.lastChild.textContent = o.who; stage.append(cap); layer().append(stage, box);
  if (src && H * devicePixelRatio > 720 && /\/normal\//.test(src.src)) { const l = new Image(); l.onload = () => { src.src = l.src; }; l.src = src.src.replace('/normal/', '/large/'); }
  const me = onstage = { seen: false, clear: () => { clearTimeout(t); stage.remove(); if (onstage === me) onstage = null; } }; let t = 0;
  flying.set(i, { box: box, el: el, big: true, done: me.clear }); el.style.opacity = '0';
  const at = 'translate(' + (start.x - cx) + 'px,' + (start.y - cy) + 'px) rotate(' + (start.rot || 0) + 'deg) scale(' + start.w / W + ')', IN = 460;
  box.animate([{ transform: at }, { transform: 'translate(0,0) rotate(-3deg) scale(1.1)', offset: .72 }, { transform: 'translate(0,0) rotate(0deg) scale(1)' }], { duration: IN, easing: 'cubic-bezier(.3, .8, .3, 1)', fill: 'both' });
  inner.animate([{ transform: 'rotateY(-180deg)' }, { transform: 'rotateY(14deg)', offset: .75 }, { transform: 'rotateY(0deg)' }], { duration: IN, easing: 'ease-out', fill: 'both' });
  for (let k = 0; k < 22; k++) { // sparks in the card's colors
    const s = document.createElement('i'), a = Math.random() * 6.283, d = H * (.55 + Math.random() * .45), z = 5 + Math.random() * 9; s.style.cssText = 'width:' + z + 'px;height:' + z + 'px;background:' + o.sparks[k % o.sparks.length]; stage.append(s);
    s.animate([{ transform: 'translate(0,0) rotate(45deg) scale(0)', opacity: 1 }, { transform: 'translate(' + Math.cos(a) * d + 'px,' + Math.sin(a) * d + 'px) rotate(225deg) scale(1)', opacity: 1, offset: .6 }, { transform: 'translate(' + Math.cos(a) * d * 1.15 + 'px,' + (Math.sin(a) * d * 1.15 + 40) + 'px) rotate(315deg) scale(0)', opacity: 0 }], { duration: 800 + Math.random() * 500, delay: IN * .6, easing: 'cubic-bezier(.15, .7, .3, 1)', fill: 'both' });
  }
  const leave = () => {
    me.seen = true; if (!box.isConnected) return; if (o.stay && o.stay()) { t = setTimeout(leave, 100); return; }
    stage.classList.add('off'); const r = el.isConnected && el.getBoundingClientRect(); if (!r || !r.width) return land(i);
    const away = o.home && o.home(), hr = away && away.getBoundingClientRect(), to = hr && hr.width ? mid(hr) : mid(r), k = hr && hr.width ? 24 : el.offsetWidth, out = box.animate([{ transform: 'translate(0,0) rotate(0deg) scale(1)' }, { transform: 'translate(0,-14px) rotate(2deg) scale(1.05)', offset: .2 }, { transform: 'translate(' + (to.x - cx) + 'px,' + (to.y - cy) + 'px) rotate(' + (el._rot || 0) + 'deg) scale(' + k / W + ')' }], { duration: 460, easing: 'cubic-bezier(.5, 0, .2, 1)', fill: 'both' });
    out.onfinish = () => { if (!flying.get(i) || flying.get(i).box !== box) return; land(i); thud(hr && hr.width ? away : el, o.chief ? '#ffd36b' : o.ac); if (o.down) o.down(); };
  };
  t = setTimeout(leave, IN + o.hold);
}
/** A ripple where a card lands. */
function thud(el, color) {
  const r = el.getBoundingClientRect(), d = document.createElement('div'); d.className = 'thud'; d.style.cssText = 'left:' + r.left + 'px;top:' + r.top + 'px;width:' + r.width + 'px;height:' + r.height + 'px;border-color:' + color; layer().append(d);
  d.animate([{ scale: '1', opacity: 1 }, { scale: '1.6', opacity: 0 }], { duration: 420, easing: 'ease-out' }).onfinish = () => d.remove();
}
