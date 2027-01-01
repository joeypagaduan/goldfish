// Choosing what a spell or ability is aimed at, and the arrows that show it.
import { fingers } from './touch.js';
import { $, esc, toast, modal, closeModal } from './ui.js';
import { legal, modesOf, kicks } from './spells.js';

const NS = 'http://www.w3.org/2000/svg';
let now = null, T = null, lines = () => [], raf = 0, mouse = { x: 0, y: 0 };
/** T: { state(), defs(), el(id), color(seat), name(id) } from the table. arrows() gives [{ from, to, color }], where each end is an element. */
export function connect(table, arrows) { T = table; lines = arrows; now = null; }
export const aiming = () => !!now;
/** Already picked as a target? */
export const chosen = w => !!now && now.picks.flat().includes(w);
/** Where the pointer is. */
export const pointer = () => mouse;
/** The card being cast, while its targets are being chosen. */
export const source = () => (now && !now.free ? now.src : null); // a trigger's card may be gone already
const seatEl = p => $('.life[data-seat="' + p + '"]') || $('[data-opp="' + p + '"] .big') || $('[data-opp="' + p + '"] .head');
export const endOf = w => (/^p\d/.test(w) ? seatEl(+w.slice(1)) : T.el(w));
/** The same, but the card itself, also when its board isn't showing and arrows go to its player's name instead. */
const spotOf = w => (/^p\d/.test(w) ? seatEl(+w.slice(1)) : T.own(w));

/**
 * Asks for each target in turn. o: { src, seat, name, slots, hint: a target already dropped on, done(picks) }.
 * picks is null when the player goes on without targets. Cancelling puts the card back.
 */
export function pickTargets(o) {
  closeModal(); now = Object.assign({ k: 0, picks: o.slots.map(() => []), sure: '' }, o); const h = o.hint; o.hint = null;
  if (h && can(h) !== 'no') { now.sure = h; choose(h); } else { sole(); show(); }
}
const can = w => legal(T.state(), T.defs(), now.seat, now.src, now.slots[now.k], w, now.picks.flat());
const every = () => { const s = T.state(); return s.seats.map((x, p) => 'p' + p).concat([...new Set(s.seats.flatMap(x => x.battlefield.concat(x.graveyard)))], s.stack).filter(w => can(w) !== 'no'); };
/** With one spell on the stack, a counterspell doesn't need to ask; nor does "target opponent" in a shared deck game for two. */
function sole() { const s = now && now.slots[now.k]; if (s && s.kinds[0] === 'spell' && s.min === 1 && s.max === 1) { const l = every(); if (l.length === 1) { now.sure = l[0]; choose(l[0]); } } else if (s && T.state().shared && s.foe && s.kinds.length === 1 && s.kinds[0] === 'player' && s.max === 1) { const l = every(); if (l.length === 1) choose(l[0]); } }
/** A click on a card or player while aiming. */
export function choose(w) {
  if (!now) return; const l = now.picks[now.k], slot = now.slots[now.k], ok = can(w); if (l.includes(w)) { l.splice(l.indexOf(w), 1); return show(); }
  if (ok !== 'yes' && now.sure !== w) { const c = T.state().cards[w]; if (w === now.src || (c && !/^(battlefield|stack|graveyard)$/.test(c.z))) return; now.sure = w; return toast(ok === 'guard' ? T.name(w) + ' has hexproof or shroud. Click it again to choose it anyway.' : 'That doesn\u2019t look like ' + (/^any|^up|^\d/.test(slot.label) ? slot.label : 'a ' + slot.label) + '. Click it again to choose it anyway.'); }
  if (l.length >= slot.max) l.shift(); l.push(w); toast(''); if (l.length >= slot.max) next(); else show();
}
export function next() { if (!now) return; now.sure = ''; if (now.slots[now.k].kinds[0] === 'card') closeModal(); if (++now.k >= now.slots.length) return finish(now.picks); sole(); if (now) show(); }
function finish(picks) { const f = now.done; now = null; closeModal(); show(); f(picks); }
export const skipTargets = () => now && finish(null);
export function cancelAim() { if (!now) return; now = null; closeModal(); show(); toast(''); }
/** Lights up what can be chosen. Runs after every redraw. */
export function show() {
  document.querySelectorAll('.legal, .aimed').forEach(x => x.classList.remove('legal', 'aimed')); const old = $('#aimbar'), tb = $('.table'); if (tb && tb.classList.contains('aiming') !== !!now) { tb.classList.toggle('aiming', !!now); if (tb.classList.contains('foe_')) T.fit(); } if (!now) { if (old) old.remove(); T.seek(); return keep(); }
  const slot = now.slots[now.k], l = now.picks[now.k], b = old || document.createElement('div'), all = every(), cards = slot.kinds[0] === 'card', many = slot.max > 1 || !slot.min; all.forEach(w => { const e = spotOf(w); if (e) e.classList.add('legal'); }); now.picks.flat().forEach(w => { const e = spotOf(w); if (e) e.classList.add('aimed'); });
  b.id = 'aimbar'; b.style.setProperty('--ac', T.color(now.seat)); b.innerHTML = '<div><b>' + esc(now.name) + '</b><span>' + (all.length || slot.loose ? 'Choose ' : 'Nothing here is ') + esc(slot.label) + (now.slots.length > 1 ? ' (' + (now.k + 1) + ' of ' + now.slots.length + ')' : '') + '</span></div>' + (many ? '<button class="go" data-aim="next"' + (l.length || !slot.min ? '' : ' disabled') + '>Done' + (l.length ? ' (' + l.length + ')' : '') + '</button>' : '') + '<button data-aim="skip" title="Esc">No target</button><button class="plain" data-aim="cancel">Cancel</button>';
  T.seek(); fingers(b); b.onclick = e => { const x = e.target.closest('[data-aim]'); if (x) ({ next, skip: skipTargets, cancel: cancelAim })[x.dataset.aim](); }; if (!old) document.body.append(b);
  if (cards) graves(all); keep();
}
/** Targets in graveyards are chosen from a list. */
function graves(all) {
  const slot = now.slots[now.k], s = T.state(), l = now.picks[now.k];
  const m = modal('<h2>' + esc(now.name) + '</h2><p class="soft">' + (all.length ? 'Choose ' : 'There is no ') + esc(slot.label) + '</p><div class="grid"></div><div class="row"><button class="go" data-do="ok"' + (l.length || !slot.min ? '' : ' disabled') + '>Done</button><button data-do="skip">No target</button><button class="plain" data-do="cancel">Cancel</button></div>', { ok: () => { closeModal(); next(); }, skip: skipTargets, cancel: cancelAim }, { stay: true });
  all.forEach(i => { const c = s.cards[i], e = T.copy(i); delete e.dataset.i; e.classList.toggle('sel', l.includes(i)); e.title = s.shared ? 'Shared graveyard' : s.seats[c.o].name; e.onclick = () => choose(i); $('.grid', m).append(e); });
}

/* ---------- arrows ---------- */
document.addEventListener('pointermove', e => { mouse = { x: e.clientX, y: e.clientY }; });
/** Keeps the arrows on their cards for as long as there are any. */
function keep() { if (!raf) raf = requestAnimationFrame(tick); }
function tick() {
  raf = 0; const l = $('.table') ? lines() : []; if (now) { const from = T.el(now.src), c = T.color(now.seat); now.picks.flat().forEach(w => l.push({ from: from, to: endOf(w), color: c })); if (now.slots[now.k].kinds[0] !== 'card') l.push({ from: from, to: mouse, color: c, loose: true }); }
  let v = $('#arrows'); if (!l.length) { if (v) v.remove(); return; } if (!v) { v = document.createElementNS(NS, 'svg'); v.id = 'arrows'; document.body.append(v); }
  const h = l.map(draw).join(''); if (v._was !== h) { v._was = h; v.innerHTML = h; } keep();
}
const mid = e => { if (e.x != null && !e.getBoundingClientRect) return e; const r = e.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, r: Math.min(r.width, r.height) * .3 }; };
const chance = seed => { let s = (seed * 2654435761) >>> 0 || 1; return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; };
const still = matchMedia('(prefers-reduced-motion: reduce)'), line = l => 'M' + l.map(p => p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join('L');
/** A bolt of lightning from one card to another. It takes a new shape a few times a second, but always along the same curve, so it's easy to follow. */
function draw(a, nth) {
  if (!a.from || !a.to || a.from.isConnected === false || a.to.isConnected === false) return ''; const p = mid(a.from), q = mid(a.to), dx = q.x - p.x, dy = q.y - p.y, d = Math.hypot(dx, dy); if (d < 30) return '';
  const lift = Math.min(90, d * .22), cx = p.x + dx / 2 - dy / d * lift * Math.sign(dx || 1) * -1, cy = p.y + dy / 2 - Math.abs(dx / d) * lift, ang = Math.atan2(q.y - cy, q.x - cx), off = q.r || 0, tx = q.x - Math.cos(ang) * off, ty = q.y - Math.sin(ang) * off, h = 32, bx = tx - Math.cos(ang) * h * .7, by = ty - Math.sin(ang) * h * .7;
  const rnd = chance((still.matches ? 7 : Math.floor(performance.now() / 85)) * 31 + (nth || 0) * 977 + 5), n = Math.max(6, Math.min(26, Math.round(d / 24))), wild = Math.min(17, 5 + d * .03);
  const spot = t => { const u = 1 - t, x = u * u * p.x + 2 * u * t * cx + t * t * bx, y = u * u * p.y + 2 * u * t * cy + t * t * by, gx = 2 * u * (cx - p.x) + 2 * t * (bx - cx), gy = 2 * u * (cy - p.y) + 2 * t * (by - cy), g = Math.hypot(gx, gy) || 1; return [x, y, -gy / g, gx / g]; };
  const bolt = k => Array.from({ length: n + 1 }, (z, j) => { const t = j / n, [x, y, nx, ny] = spot(t), o = j && j < n ? (rnd() * 2 - 1) * wild * k * Math.min(1, Math.sin(Math.PI * t) * 1.6) : 0; return [x + nx * o, y + ny * o]; });
  const main = bolt(1), thin = bolt(1.7), forks = Array.from({ length: d > 130 ? 3 : 1 }, () => { const j = 1 + Math.floor(rnd() * (n - 2)), [x, y] = main[j], way = Math.atan2(main[j + 1][1] - y, main[j + 1][0] - x) + (rnd() < .5 ? -1 : 1) * (.5 + rnd() * .6), len = 9 + rnd() * 10; let fx = x, fy = y; return line([[x, y]].concat([1, 2, 3].map(() => { const w = way + (rnd() - .5) * 1.1; fx += Math.cos(w) * len; fy += Math.sin(w) * len; return [fx, fy]; }))); }).join('');
  const pt = (t, k) => (tx + Math.cos(ang + t) * k).toFixed(1) + ' ' + (ty + Math.sin(ang + t) * k).toFixed(1), path = line(main), head = 'M' + pt(0, 0) + 'L' + pt(Math.PI - .52, h) + 'L' + pt(Math.PI, h * .62) + 'L' + pt(Math.PI + .52, h) + 'Z';
  const sparks = Array.from({ length: 5 }, () => { const w = ang + Math.PI + (rnd() - .5) * 3.6, r = 8 + rnd() * 9, e = r + 7 + rnd() * 11; return 'M' + (tx + Math.cos(w) * r).toFixed(1) + ' ' + (ty + Math.sin(w) * r).toFixed(1) + 'L' + (tx + Math.cos(w) * e).toFixed(1) + ' ' + (ty + Math.sin(w) * e).toFixed(1); }).join('');
  return '<g style="--ac:' + a.color + '"' + (a.loose ? ' class="loose"' : '') + '><path class="under" d="' + path + '"/><path class="under" d="' + head + '"/><path class="halo" d="' + path + '"/><path class="fork" d="' + line(thin) + forks + sparks + '"/><path class="shaft" d="' + path + '"/><path class="core" d="' + path + '"/><path class="head" d="' + head + '"/></g>';
}

/* ---------- questions before the targets. Each goes straight on when there's nothing to ask ---------- */
export function askWay(name, l, go) {
  if (l.length < 2) return go(l[0]);
  modal('<h2>' + esc(name) + '</h2><div class="modes">' + l.map((w, k) => '<button data-do="way" data-k="' + k + '"><b>' + esc(w.label) + ' ' + esc(w.cost.replace(/[{}]/g, '')) + '</b><span>' + w.text.split('\n').filter(x => x.trim() && !/^(overload|kicker|multikicker)/.test(x)).map(x => esc(x.trim().replace(/~/g, 'this').replace(/(^|\. |: )[a-z]/g, z => z.toUpperCase()).replace(/\{[^}]+\}/g, z => z.toUpperCase()))).join('<br>') + '</span></button>').join('') + '</div><button class="plain" data-do="close">Cancel</button>', { way: b => { closeModal(); go(l[+b.dataset.k]); } });
}
/** Kicker, squad and offspring: what's paid on top. Gives { n: times kicked, with: [costs], squad, offspring }, or null for none. */
export function askKick(name, text, go) {
  const l = kicks(text), bare = c => c.toUpperCase().replace(/[{}]/g, ''), all = c => { const k = { n: 0, with: [], squad: 0, offspring: 0 }; l.forEach((o, j) => { if (!c[j]) return; if (o.w === 'kicker') { k.n += c[j]; k.with.push(o.cost); } else k[o.w] = c[j]; }); return c.some(Boolean) ? k : null; }; if (!l.length) return go(null);
  if (l.length === 1 && !l[0].many) return modal('<h2>' + esc(name) + '</h2><div class="modes"><button data-do="y"><b>' + (l[0].w === 'kicker' ? 'Kick it' : 'With offspring') + ', for ' + esc(bare(l[0].cost)) + ' more</b></button><button data-do="n"><b>' + (l[0].w === 'kicker' ? 'Without the kicker' : 'Without offspring') + '</b></button></div><button class="plain" data-do="close">Cancel</button>', { y: () => { closeModal(); go(all([1])); }, n: () => { closeModal(); go(null); } });
  const m = modal('<h2>' + esc(name) + '</h2><p class="soft">' + (l.some(o => o.many) ? 'How many times do you pay for it?' : 'Which kickers do you pay?') + '</p><form class="shares">' + l.map((o, k) => '<div><span>' + (o.w === 'squad' ? 'Squad ' : 'Kicker ') + esc(bare(o.cost)) + '</span>' + step(0, k) + '</div>').join('') + '</form><div class="row"><button class="go" data-do="ok">Continue</button><button data-do="close">Cancel</button></div>', { up: b => nudge(m, b, 1), dn: b => nudge(m, b, -1), ok });
  const f = [...m.querySelectorAll('input')]; f.forEach((i, k) => { i.max = l[k].many ? 20 : 1; i.oninput = () => { if (+i.value > +i.max) i.value = i.max; }; }); f[0].focus(); f[0].select(); function ok() { const v = f.map(i => Math.max(0, Math.min(+i.max, Math.floor(+i.value) || 0))); closeModal(); go(all(v)); } $('form', m).onsubmit = e => { e.preventDefault(); ok(); };
}
/** A creature type: one of those in your deck, or any other typed in. later: it can also be put off. */
export function askKind(name, list, go, later) {
  const m = modal('<h2>Choose a creature type</h2><p class="soft">' + esc(name) + '</p><div class="kinds">' + list.slice(0, 14).map(k => '<button data-do="k" data-k="' + esc(k) + '">' + esc(k) + '</button>').join('') + '</div><form class="row"><input id="kd" maxlength="20" placeholder="Another type" autocomplete="off" autofocus aria-label="Another creature type"><button class="go">Choose</button></form><p class="soft" id="kw" role="alert"></p><button class="plain" data-do="no">' + (later ? 'Not now' : 'Cancel') + '</button>', { k: b => { closeModal(); go(b.dataset.k); }, no: () => { closeModal(); if (later) later(); } }, { stay: !!later });
  $('form', m).onsubmit = e => { e.preventDefault(); const v = $('#kd', m).value.trim(); if (!/^[A-Za-z][A-Za-z'-]+$/.test(v)) { $('#kw', m).textContent = 'Type one creature type, like Goblin.'; return; } closeModal(); go(v[0].toUpperCase() + v.slice(1).toLowerCase()); };
}
/** Gives the text of the chosen modes, with the lines that always happen. */
export function askModes(name, text, go) {
  const o = modesOf(text); if (!o) return go(text); const n = o.modes.map(() => 0), sum = () => n.reduce((a, b) => a + b, 0), cap = t => t[0].toUpperCase() + t.slice(1);
  const m = modal('<h2>' + esc(name) + '</h2><p class="soft">Choose ' + (o.max === 1 ? 'one' : o.min === o.max ? ['', 'one', 'two', 'three', 'four', 'five'][o.max] || o.max : o.max >= o.modes.length && !o.again ? (o.min ? 'one or more' : 'any number') : 'up to ' + o.max) + (o.again ? '. You can choose the same one more than once.' : '') + '</p><div class="modes">' + o.modes.map((t, k) => '<button data-do="mode" data-k="' + k + '" aria-pressed="false"><span>' + esc(cap(t.replace(/~/g, 'this'))) + '</span></button>').join('') + '</div><div class="row"><button class="go" data-do="ok">Continue</button><button data-do="close">Cancel</button></div>', {
    mode: b => { const k = +b.dataset.k; if (o.max === 1) { closeModal(); return go([o.rest, o.modes[k]].join('\n')); } n[k] = sum() < o.max && (!n[k] || o.again) ? n[k] + 1 : 0; paint(); }, ok: () => { closeModal(); go([o.rest].concat(o.modes.flatMap((t, k) => Array(n[k]).fill(t))).join('\n')); } });
  const paint = () => { m.querySelectorAll('[data-k]').forEach((b, k) => { b.setAttribute('aria-pressed', n[k] > 0); b.dataset.n = n[k] > 1 ? '\u00d7' + n[k] : ''; }); $('.go', m).disabled = sum() < o.min || !sum(); }; paint(); if (o.max === 1) $('.go', m).remove();
}
const step = (v, id) => '<div class="stepper"><button type="button" data-do="dn" data-k="' + id + '" aria-label="Less">\u2212</button><input type="number" min="0" max="999" value="' + v + '" data-k="' + id + '"' + (id ? '' : ' autofocus') + '><button type="button" data-do="up" data-k="' + id + '" aria-label="More">+</button></div>';
const nudge = (m, b, d) => { const i = $('input[data-k="' + b.dataset.k + '"]', m); i.value = Math.max(+i.min, +i.value + d); i.dispatchEvent(new Event('input')); };
export function askX(name, x, most, go) {
  if (!x) return go(null);
  const m = modal('<h2>What is X?</h2><p class="soft">' + esc(name) + (x.life ? '. You pay X life, and it\u2019s taken off for you.' : x.per ? '. You can afford up to ' + most + ' with the mana I can see.' : '') + '</p><form>' + step(x.life ? 1 : most, 0) + '</form><div class="row"><button class="go" data-do="ok">Continue</button><button data-do="close">Cancel</button></div>', { up: b => nudge(m, b, 1), dn: b => nudge(m, b, -1), ok });
  const i = $('input', m); i.focus(); i.select(); function ok() { const v = Math.max(0, Math.floor(+i.value) || 0); closeModal(); go(v); } $('form', m).onsubmit = e => { e.preventDefault(); ok(); };
}
/** Splits damage between targets: every one gets at least 1, and it has to add up. */
export function askShares(name, total, list, go) {
  if (list.length < 2) return go(list.map(() => total)); const each = Math.floor(total / list.length), extra = total - each * list.length;
  const m = modal('<h2>Divide ' + total + ' damage</h2><p class="soft">' + esc(name) + '</p><div class="shares">' + list.map((w, k) => '<div><span>' + esc(T.name(w)) + '</span>' + step(each + (k < extra ? 1 : 0), k) + '</div>').join('') + '</div><p class="soft" id="sh"></p><div class="row"><button class="go" data-do="ok">Continue</button><button data-do="close">Cancel</button></div>', { up: b => nudge(m, b, 1), dn: b => nudge(m, b, -1), ok: () => { const v = vals(); closeModal(); go(v); } });
  const vals = () => [...m.querySelectorAll('input')].map(i => Math.max(0, Math.floor(+i.value) || 0)), upd = () => { const d = total - vals().reduce((a, b) => a + b, 0); $('#sh', m).textContent = d ? (d > 0 ? d + ' left to give' : -d + ' too much') : 'That adds up.'; $('.go', m).disabled = d !== 0; }; m.querySelectorAll('input').forEach(i => { i.oninput = upd; }); upd();
}
