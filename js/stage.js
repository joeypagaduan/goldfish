// Shows what another player is doing with cards nobody else can see: a deck in the middle of the table, and where its cards end up.
// Every card is a card back unless it went somewhere everyone can see. tale.js decides what may be shown.
import { esc } from './ui.js';
import { tell, during } from './tale.js';
import { play as sound } from './sound.js';
const calm = matchMedia('(prefers-reduced-motion: reduce)'), W = 84, H = 117, DY = 50, EASE = 'cubic-bezier(.22, .9, .28, 1)', NAMES = { hand: 'Hand', graveyard: 'Graveyard', exile: 'Exile', battlefield: 'Battlefield', command: 'Command zone', library: 'Library' };
const EYES = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 12s3.600-6.500 10-6.500S22 12 22 12s-3.600 6.500-10 6.500S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>', GLASS = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.500" cy="10.500" r="6.500"/><path d="M15.500 15.500L21 21"/></svg>';
let env = null, queue = [], now = null, doing = new Map(), retry = 0, run = 0;

/** e: { name(p), tint(p), face(p), home(p): their place on screen, pile(p): their library there, or null, middle(): the table's, card(id): a card's front, slim(): keep out of the way?, ready() } */
export function stageAt(e) { stageOff(); env = e; }
export function stageOff() { run++; clearTimeout(retry); if (now) now.wake(); queue = []; now = null; doing.clear(); env = null; const l = document.getElementById('acts'); if (l) l.remove(); }
const layer = () => { let l = document.getElementById('acts'); if (!l) { l = document.createElement('div'); l.id = 'acts'; l.setAttribute('role', 'status'); document.body.append(l); } return l; };

/** Something that just happened. */
export function stageTales(l) { if (!env) return; l.forEach(t => queue.push({ p: t.p, tale: t })); if (queue.length > 5) queue = queue.filter(x => x.tale).slice(-4); if (now) now.wake(); next(); }
/** Everyone who is looking at hidden cards right now. */
export function stageDoing(l) {
  if (!env) return; const was = doing; doing = new Map(l.map(d => [d.p, d])); queue = queue.filter(x => x.tale || doing.has(x.p));
  l.forEach(d => { const w = was.get(d.p); if (!w || w.what !== d.what || w.n !== d.n) queue.push({ p: d.p, doing: d }); }); if (now) now.wake(); pills(); next();
}
/** A small sign on the side of everyone still busy, once the big one has been seen. */
function pills() {
  const l = layer(), keep = [...doing.values()].filter(d => !(now && now.p === d.p) && !queue.some(x => x.p === d.p && x.doing));
  l.querySelectorAll('.busy').forEach(e => { if (!keep.some(d => e.dataset.key === d.p + d.what + d.n)) e.remove(); });
  keep.forEach(d => { const key = d.p + d.what + d.n; let e = [...l.querySelectorAll('.busy')].find(x => x.dataset.key === key); if (!e) { e = document.createElement('div'); e.className = 'busy'; e.dataset.key = key; e.style.cssText = env.tint(d.p); e.innerHTML = '<i class="back"></i><i class="back"></i><i class="back"></i><span>' + esc(env.name(d.p) + ' ' + ours(during(d, env.whose))) + '</span>'; l.append(e); } at(e, d.p); });
}
function at(e, p) { const r = env.home(p) || env.middle(); e.style.left = r.left + 10 + 'px'; e.style.maxWidth = Math.max(150, r.width - 150) + 'px'; e.style.top = r.top + r.height - 34 + 'px'; }
/** The table was redrawn, so the players' places may have moved. */
export function stageMoved() { if (env && document.querySelector('#acts .busy')) pills(); }

function next() {
  clearTimeout(retry); if (now || !queue.length || !env) return; if (!env.ready()) { retry = setTimeout(next, 200); return; }
  const x = queue.shift(), id = run; now = { p: x.p, wake: () => {} }; pills();
  perform(x, id).catch(e => console.error(e)).then(() => { if (id !== run) return; now = null; pills(); next(); });
}
/** Waits, or stops early when early() is true. Fast when more is coming. */
const wait = (ms, early) => new Promise(ok => { const t0 = Date.now(), t = setTimeout(ok, ms * (queue.length > 1 ? .55 : 1)); if (now) now.wake = () => { if (early && early() || !env) { clearTimeout(t); setTimeout(ok, Math.max(0, 700 - (Date.now() - t0))); } }; });
/** Puts something in its final place, and plays the way there. */
function to(el, pos, frames, o) { const f = p => 'translate(' + p[0] + 'px,' + p[1] + 'px) rotate(' + (p[2] || 0) + 'deg) scale(' + (p[3] == null ? 1 : p[3]) + ')'; el.style.transform = f(pos); el._pos = pos; if (!calm.matches && frames) el.animate(frames.map(p => ({ transform: f(p) })).concat({ transform: f(pos) }), Object.assign({ duration: 420, easing: EASE, fill: 'backwards' }, o)); }

function build(p) {
  const s = document.createElement('div'), m = env.middle(), slim = env.slim(); s.className = 'feat' + (slim ? ' slim' : ''); s.style.cssText = env.tint(p) + ';left:' + (slim ? innerWidth / 2 : m.left + m.width / 2) + 'px;top:' + (slim ? 44 : m.top + m.height * .43) + 'px;--z:' + Math.min(1.25, m.width / 720, m.height / 520);
  s.innerHTML = '<div class="dim"></div><div class="plate">' + env.face(p) + '<div><b></b><em></em></div></div><div class="play" aria-hidden="true"></div>'; layer().append(s); s._play = s.querySelector('.play'); s._cards = [];
  if (!calm.matches) { s.querySelector('.plate').animate([{ opacity: 0, transform: 'translateY(-18px) scale(.9)' }, { opacity: 1, transform: 'none' }], { duration: 300, easing: EASE }); s.querySelector('.dim').animate([{ opacity: 0 }, { opacity: 1 }], 260); } return s;
}
/** With one library for everyone, it isn't "theirs". */
const ours = t => (env.shared && env.shared() ? t.replace(/\btheir library\b/, 'the shared library') : t);
const words = (s, name, verb, more) => { const b = s.querySelector('.plate b'), e = s.querySelector('.plate em'); b.innerHTML = '<span>' + esc(name) + '</span> ' + esc(verb); e.textContent = more || ''; e.hidden = !more; };
function piece(s, cls, html) { const e = document.createElement('div'); e.className = cls; e.innerHTML = html || ''; s._play.append(e); return e; }
function deck(s, x) { if (s._deck) return; s._deck = [0, 1, 2, 3, 4, 5, 6, 7].map(k => { const e = piece(s, 'tc back deck_'); e.style.zIndex = 10 + k; to(e, [x - k * .6, DY - k * 1.7], [[x, DY + 60, 0, .6]], { delay: k * 16 }); return e; }); }
/** Slides the deck aside to make room for the piles its cards go to. */
const shift = (s, x) => s._deck && s._deck.forEach((e, k) => to(e, [x - k * .6, DY - k * 1.7], [e._pos], { duration: 300 }));
const arc = (k, n) => { const o = k - (n - 1) / 2, step = Math.min(72, 400 / n); return [o * step, -88 + o * o * (n > 5 ? 3 : 4), o * Math.min(6, 30 / n)]; };
/** Lifts n cards off the deck, into a row above it. off: they come from somewhere else. */
function lift(s, n, x, off) {
  const m = Math.min(n, 9); while (s._cards.length < m) { const k = s._cards.length, e = piece(s, 'tc back up_'); e.style.zIndex = 30 + k; s._cards.push(e); to(e, arc(k, m), [off ? [arc(k, m)[0] * .4, -190, 0, .5] : [x, DY - 14]], { delay: k * 55, duration: 440 }); if (!calm.matches && off) e.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 240, delay: k * 55, fill: 'backwards' }); }
}
const idle = s => { if (!calm.matches) s._cards.forEach((e, k) => { e._idle = e.animate([{ translate: '0 0' }, { translate: '0 -13px', offset: .3 }, { translate: '0 0', offset: .6 }, { translate: '0 0' }], { duration: 1500, delay: 500 + k * 110, iterations: Infinity, easing: 'ease-in-out' }); }); };
function riffle(s, x) {
  if (!s._deck || calm.matches) return; s._deck.forEach((e, k) => { const d = k % 2 ? 1 : -1, y = DY - k * 1.7, h = x - k * .6, f = (a, b, r) => 'translate(' + (h + a) + 'px,' + (y + b) + 'px) rotate(' + r + 'deg)'; e.animate([{ transform: f(0, 0, 0) }, { transform: f(d * 66, -6, d * 9), offset: .34 }, { transform: f(d * 58, -26 - k * 3, d * 4), offset: .56 }, { transform: f(0, -8, 0), offset: .86 }, { transform: f(0, 0, 0) }], { duration: 520, iterations: 3, delay: k * 20, easing: 'ease-in-out' }); });
}

async function perform(x, id) {
  const live = () => id === run && !!env, p = x.p, name = env.name(p), s = build(p); let t = x.tale, still = null;
  if (x.doing) {
    const d = x.doing; words(s, name, ours(during(d, env.whose)), d.by ? 'for ' + d.by : ''); sound('slide', 0, .7);
    if (!s.classList.contains('slim')) { deck(s, 0); lift(s, d.what === 'search' ? 9 : d.n, 0); idle(s); const i = piece(s, 'lens' + (d.what === 'search' ? ' sweep' : ''), d.what === 'search' ? GLASS : EYES); still = i; }
    const mine = () => queue.some(y => y.p === p && y.tale); await wait(2800, () => mine() || !doing.has(p) || queue.length > 1); if (!live()) return;
    if (!mine() && !doing.has(p)) await wait(350, mine); if (!live()) return; const k = queue.findIndex(y => y.p === p && y.tale); if (k < 0) return leave(s, p, live);
    t = queue.splice(k, 1)[0].tale; if (still) still.remove(); s._cards.forEach(e => { if (e._idle) e._idle.cancel(); });
  }
  s._of = t.of; const [head, more] = tell(t, env.whose); words(s, name, ours(head), ours(more));
  if (s.classList.contains('slim')) { await wait(2300); return leave(s, p, live); }
  const slots = t.parts.filter(q => !/^(top|bottom|library)$/.test(q.to)), solo = t.what === 'discard', cols = slots.length + (solo ? 0 : 1), col = k => (k - (cols - 1) / 2) * 132, dx = solo ? 0 : col(0), left = t.parts.some(q => /^(top|bottom|library)$/.test(q.to)), box = {};
  if (!s._deck && !solo) deck(s, dx); else shift(s, dx); if (t.what === 'mulligan') { await wait(420); if (!live()) return; sound('shuffle', 0, .8); riffle(s, dx); await wait(1650); if (!live()) return; }
  // the cards that move: up to nine, shared out between the places they went to
  const total = t.parts.reduce((n, q) => n + q.n, 0), room = Math.min(total, 9); let plan = t.parts.flatMap(q => Array.from({ length: q.n }, (_, k) => ({ q: q, d: (q.d || [])[k] }))); if (plan.length > room) { const seen = new Set(plan.filter((y, k) => t.parts.some(q => q === y.q) && plan.findIndex(z => z.q === y.q) === k)); for (const y of plan) if (seen.size < room) seen.add(y); plan = plan.filter(y => seen.has(y)); }
  if (room) { while (s._cards.length > room && t.what !== 'search') s._cards.pop().remove(); lift(s, t.what === 'search' ? Math.max(room, 9) : room, dx, /^(put|keep|discard)$/.test(t.what)); await wait(x.doing ? 200 : 650); if (!live()) return; } else if (t.what === 'search' && !x.doing) { lift(s, 9, dx); await wait(800); if (!live()) return; }
  slots.forEach((q, k) => { const e = box[q.to] = piece(s, 'goal', '<b>0</b><span>' + NAMES[q.to] + '</span>'), at_ = [col(k + (solo ? 0 : 1)), DY]; e._at = at_; to(e, at_, [[at_[0], at_[1], 0, .6]], { duration: 260 }); });
  ['top', 'library', 'bottom'].forEach(z => { const q = t.parts.find(y => y.to === z); if (q) { const e = box[z] = piece(s, 'tag ' + z, '<b>0</b> ' + { top: 'on top', bottom: 'on the bottom', library: 'shuffled in' }[z]); to(e, [dx - 118, DY + { top: -44, library: 0, bottom: 44 }[z]]); } });
  // a search puts back what wasn't taken
  const go = plan.map((y, k) => { const at_ = t.what === 'search' ? Math.floor((k + .5) * s._cards.length / plan.length) : k; return s._cards[at_]; }), spare = s._cards.filter(e => !go.includes(e)); spare.forEach((e, k) => { e.style.zIndex = 5; to(e, [dx, DY], [e._pos], { delay: k * 25, duration: 330 }); });
  const gap = Math.max(90, 190 - plan.length * 12), n = {}; plan.forEach((y, k) => {
    const e = go[k], z = y.q.to, from = e._pos, j = n[z] = (n[z] || 0) + 1, delay = k * gap, share = y.q.n / plan.filter(v => v.q === y.q).length, count = Math.round(j * share);
    if (z === 'bottom' || z === 'library') { e.style.zIndex = z === 'bottom' ? 4 : 14; to(e, [dx, DY + (z === 'bottom' ? 3 : 0)], [from, [dx - 104, DY + (z === 'bottom' ? 40 : 0), -14]], { delay: delay, duration: 620, easing: 'ease-in-out' }); }
    else if (z === 'top') { to(e, [dx - 5, DY - 15 - j], [from, [dx, DY - 110, 0, 1.06]], { delay: delay, duration: 520 }); }
    else { const c = box[z]._at, o = (j - 1) * Math.min(10, 42 / y.q.n); e.style.zIndex = 40 + k; to(e, [c[0] + o - 2, c[1] - o * .5, (j % 2 ? 1 : -1) * 2], [from, [(from[0] + c[0]) / 2, Math.min(from[1], c[1]) - 30, 0, 1.1]], { delay: delay, duration: 540 }); const f = y.d && env.card(y.d); if (f) setTimeout(() => { if (e.isConnected) turn(e, f); }, delay + 170); }
    setTimeout(() => { if (!e.isConnected || !box[z]) return; box[z].querySelector('b').textContent = count; box[z].classList.add('on'); if (!calm.matches) box[z].animate([{ scale: '1' }, { scale: '1.12' }, { scale: '1' }], 220); if (k < 6) sound('slide', 0, .45); }, calm.matches ? 0 : delay + 400);
  });
  if (plan.length) { await wait(plan.length * gap + 520); if (!live()) return; }
  if (t.shuffled && t.what !== 'mulligan') { if (left) s._cards.forEach(e => { if (go.includes(e) && e._pos[0] < dx + 60) e.style.opacity = 0; }); if (t.what !== 'shuffle') sound('shuffle', 0, .8); await wait(120); if (!live()) return; riffle(s, dx); await wait(1650); if (!live()) return; }
  await wait(plan.some(y => y.d) ? 1700 : 1000); if (live()) await leave(s, p, live);
}
/** Turns a card back over to its front. */
function turn(e, front) { const i = document.createElement('div'); i.className = 'front'; i.append(front); e.append(i); if (calm.matches) return; i.animate([{ transform: 'rotateY(90deg)' }, { transform: 'rotateY(0deg)' }], { duration: 260, easing: 'ease-out' }); }
/** The deck flies back to its player's library on the table, with the cards that went into it. Everything else fades out. */
async function goHome(s, p) {
  const e = s._deck && !s.classList.contains('slim') && !calm.matches && env.pile(s._of == null ? p : s._of); if (!e) return false; const size = 'cubic-bezier(.45, .05, .3, 1)', top = s._deck[s._deck.length - 1], from = top.getBoundingClientRect(), r = e.getBoundingClientRect(), z = new DOMMatrix(getComputedStyle(s._play).transform).a || 1;
  const dx = (r.left + r.width / 2 - from.left - from.width / 2) / z, dy = (r.top + r.height / 2 - from.top - from.height / 2) / z, k = r.width / from.width, [x, y] = top._pos, tilt = Math.max(-16, Math.min(16, dx / 22)), lib = s._deck.concat(s._cards.filter(c => c.isConnected && Math.abs(c._pos[0] - x) < 12 && Math.abs(c._pos[1] - y) < 40));
  [...s._play.children, ...s.children].forEach(c => { if (c !== s._play && !lib.includes(c)) c.animate([{ opacity: getComputedStyle(c).opacity }, { opacity: 0 }], { duration: 260, fill: 'forwards' }); });
  lib.forEach((c, j) => { const [a, b, turn = 0] = c._pos, ax = x + dx + (a - x) * k, ay = y + dy + (b - y) * k; to(c, [ax, ay, 0, k], [[a, b, turn], [a + dx * .45, b + dy * .45 - 26, tilt, (1 + k) / 2 + .06]], { duration: 620, easing: size, delay: Math.min(j, 7) * 14 }); });
  sound('slide', .1, .8); await new Promise(ok => setTimeout(ok, 740)); if (e.isConnected) e.animate([{ scale: '1' }, { scale: '1.13', filter: 'brightness(1.5)' }, { scale: '1' }], { duration: 300, easing: 'ease-out' }); return true;
}
/** Back to the player it's about: the deck to their library, or all of it shrinking into their place. */
async function leave(s, p, live) {
  if (!live() || await goHome(s, p)) return s.remove(); const h = env.home(p), a = s.getBoundingClientRect(); if (!calm.matches) { const dx = h ? h.left + h.width / 2 - a.left : 0, dy = h ? h.top + h.height / 2 - a.top : -40; await Promise.race([s.animate([{ transform: 'none', opacity: 1 }, { transform: 'translate(' + dx + 'px,' + dy + 'px) scale(.16)', opacity: 0 }], { duration: 380, easing: 'cubic-bezier(.5, 0, .8, .4)', fill: 'forwards' }).finished.catch(() => {}), new Promise(ok => setTimeout(ok, 600))]); } s.remove();
}
