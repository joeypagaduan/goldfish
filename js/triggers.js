// Triggers on every player's cards: reads the "when" of each triggered ability, and works out which ones a move sets off.
// What the ability then does is read by spells.js, like any other effect.
import { reading, fits } from './read.js';
import { facts, faceOf, combatResult, isHuman, stats, stranded } from './engine.js';
import { ways, parse } from './spells.js';
import { keyed, keysIn } from './keywords.js';
import { script } from './pool.js';
import { rung, levelOf } from './levels.js';
import { isRoom, openSides } from './rooms.js';
import { subject, suits, inPlay, muted, again, never } from './rules.js';

/* ---------- reading the "when" ---------- */
const about = (w, who, more) => { const s = subject(who); return s && Object.assign({ w }, s, more); };
/** One event in words, as a list of things to watch for, or null when it isn't one the game can see. */
export function eventOf(t) {
  t = t.replace(/^(?:when|whenever|at) /, '').trim(); let m; if (/ of the chosen type\b/.test(t)) { const e = eventOf(t.replace(/ of the chosen type\b/g, '')); return e && e.map(x => (x.on ? Object.assign(x, { chosen: true }) : x)); } const two = t.match(/^(.+?) and (?:when|whenever|at) (.+)$/); if (two) { const l = [eventOf(two[1]), eventOf(two[2])].filter(Boolean).flat(); return l.length ? l : null; }
  if (/ enters(?: the battlefield)? during the declare attackers step$/.test(t)) { const e = eventOf(t.replace(/ during the declare attackers step$/, '')); return e && e.map(x => Object.assign(x, { war: true })); }
  const l = (...x) => (x.every(Boolean) ? x : null); let once = false; t = t.replace(/ for the first time each turn$/, () => { once = true; return ''; }); const o = { once };
  if ((m = t.match(/^the beginning of (?:(your|each|each player's|each opponent's|the) )?(upkeep|draw step|end step|combat|(?:first |second |precombat |postcombat )?main phase)( on your turn)?$/))) return [{ w: { upkeep: 'upkeep', 'draw step': 'draw', 'end step': 'end', combat: 'combat' }[m[2]] || (/second|post/.test(m[2]) ? 'main2' : 'main1'), whose: m[3] || m[1] === 'your' ? 'you' : /opponent/.test(m[1] || '') ? 'foe' : 'any' }];
  if (t === 'you unlock this door') return [{ w: 'unlock', self: true, at: [0] }]; if (/^you (fully )?unlock an? (door|room)$/.test(t)) return [{ w: /fully/.test(t) ? 'full' : 'unlock', any: true }];
  if ((m = t.match(/^~ becomes level (\d+)$/))) return [{ w: 'level', self: true, at: [+m[1]] }]; if (t === 'you cast ~') return [{ w: 'cast', self: true }]; if (t === 'you gain life') return [{ w: 'gain', once }]; if ((m = t.match(/^(you draw|an opponent draws) (?:a|(?:your|their) (second|third)) card(?: each turn)?$/))) return [{ w: 'drew', foe: m[1] !== 'you draw', nth: { second: 2, third: 3 }[m[2]] }];
  if ((m = t.match(/^(you|an opponent|a player) casts? (?:your|their) (first|second) spell each turn$/))) return [{ w: 'cast', by: m[1], nth: m[2] === 'first' ? 1 : 2, on: { any: [], not: [], all: true }, sub: '' }];
  if ((m = t.match(/^(you|an opponent|a player) casts?(?: or copy| or copies)? (?:an?|another) (.*?) ?spell( from your hand)?$/))) { const hand_ = !!m[3]; const on = m[2] ? reading(m[2] + ' spell') : { any: [], not: [], all: true }, ok = on || /^[a-z]+$/.test(m[2]); return ok ? [{ w: 'cast', by: m[1], hand: hand_, on: on || { any: [], not: [], all: true }, sub: on ? '' : m[2] }] : null; }
  if ((m = t.match(/^(~) (enters|attacks) or (deals combat damage to a player)$/))) return l(about(m[2] === 'enters' ? 'enter' : 'attack', m[1]), about('hits', m[1], o));
  if ((m = t.match(/^(.+?) (connive|explore)s?(?: a (non)?land card)?$/))) return l(about(m[2], m[1], Object.assign({ land: / land card$/.test(t) ? true : m[3] ? false : null }, o))); if ((m = t.match(/^(.+?) becomes the target of a spell( you control| an opponent controls)?$/))) return l(about('aimed', m[1], Object.assign(m[2] ? { by: /you/.test(m[2]) ? 'you' : 'an opponent' } : {}, o)));
  if ((m = t.match(/^(you|an opponent|a player) sacrifices? an? ([a-z]+) or ([a-z]+)$/)) && !reading(m[2] + ' or ' + m[3])) return l(about('sac', 'a ' + m[2], { by: m[1] }), about('sac', 'a ' + m[3], { by: m[1] }));
  if ((m = t.match(/^(you|an opponent|a player) sacrifices? (.+)$/))) return l(about('sac', m[2], Object.assign({ by: m[1] }, o))); if ((m = t.match(/^(you|an opponent|a player) discards? (?:a|an|one or more) (?:([a-z]+) )?cards?$/))) { const on = m[2] ? reading(m[2]) : { any: [], not: [], all: true }; return on && [{ w: 'discard', by: m[1], on, sub: '', many: / one or more /.test(t) }]; }
  if ((m = t.match(/^(.+?) becomes? tapped$/))) return l(about('tap', m[1], o)); if ((m = t.match(/^one or more (?:([a-z]+) )?cards leave your graveyard$/))) { const on = m[1] ? reading(m[1]) : { any: [], not: [], all: true }; return on && [{ w: 'ungrave', on, sub: '', mine: true, many: true }]; }
  if ((m = t.match(/^you attack(?: with (one|two|three) or more creatures)?$/))) return [{ w: 'swing', n: { two: 2, three: 3 }[m[1]] || 1 }];
  if ((m = t.match(/^(.+?) deals? (?:combat )?damage to (a player|an opponent|one of your opponents|a player or planeswalker|one or more players)$/))) return l(about('hits', m[1], o));
  if ((m = t.match(/^(.+?) enters?(?: the battlefield)?( untapped| tapped)?( under your control)?(?: or (attacks|dies|leaves the battlefield))?$/))) { const a = about('enter', m[1], Object.assign({ up: m[2] === ' untapped', low: m[2] === ' tapped' }, o)); if (a && m[3]) a.mine = true; return m[4] ? l(a, about({ a: 'attack', d: 'die', l: 'leave' }[m[4][0]], m[1])) : l(a); }
  if ((m = t.match(/^(.+?) attacks?( alone)?( you(?: or a planeswalker you control)?| a player| one of your opponents)?$/))) return l(about('attack', m[1], Object.assign({ alone: !!m[2], me: /^ you/.test(m[3] || '') }, o)));
  if ((m = t.match(/^(.+?) (attacks?|blocks?) or (blocks?|dies|becomes? blocked)(?: (?:by )?an? creature)?$/))) { const k = z => (/^att/.test(z) ? 'attack' : /^bl/.test(z) ? 'block' : /^d/.test(z) ? 'die' : 'blocked'); return l(about(k(m[2]), m[1]), about(k(m[3]), m[1])); }
  if ((m = t.match(/^(.+?) blocks?(?: a creature)?$/))) return l(about('block', m[1], o)); if ((m = t.match(/^(.+?) becomes? blocked(?: by a creature)?$/))) return l(about('blocked', m[1], o));
  if ((m = t.match(/^(.+?) (?:dies?|(?:is|are) put into (?:a|your) graveyard from the battlefield)$/))) return l(about('die', m[1], o)); if ((m = t.match(/^(.+?) leaves? the battlefield$/))) return l(about('leave', m[1], o)); return null;
}
const memo = new Map(), ROMAN = ['', 'i', 'ii', 'iii', 'iv', 'v', 'vi', 'vii', 'viii', 'ix', 'x'];
/** One line of a card as a triggered ability, or null. more: the lines under it, for a choice of modes. */
function readLine(raw, n, more) {
  const chap = raw.match(/^([ivx]+(?:, [ivx]+)*) \u2014 (.+)$/), line = chap ? raw : raw.replace(/^[^\u2014:.{"]{3,40} \u2014 (?=(?:when|whenever|at) )/, ''); let ev = null, text = '', at = -1;
  if (chap) { const l = chap[1].split(', ').map(x => ROMAN.indexOf(x)); if (l.includes(-1)) return null; ev = [{ w: 'lore', self: true, at: l }]; text = chap[2].replace(/^[^\u2014."{]{3,40} \u2014 (?=\S)/, ''); }
  else { if (!/^(when|whenever|at the beginning) /.test(line)) return null; while (!ev && (at = line.indexOf(', ', at + 1)) !== -1) { ev = eventOf(line.slice(0, at)); if (ev) text = line.slice(at + 2); } if (!ev) text = line.slice(line.indexOf(', ') + 2); }
  const o = { n, ev, label: line, may: false, cost: '', once: false, modes: false }; for (let k = 0; k < more.length && /^\s*\u2022/.test(more[k]); k++) { text += '\n' + more[k].trim(); o.modes = true; }
  text = text.replace(/ unless (?:that player|they) pays? (?:\{[^}]+\})+/, () => { o.may = true; return ''; }); // whoever plays the other side can say if they paid
  text = text.replace(/\s*(?:this ability triggers|do this) only once each turn\.?/, () => { o.once = true; return ''; }); if (ev && ev.some(e => e.once)) o.once = true;
  const p = text.match(/^(?:you may )(pay [^.]+|sacrifice [^.]+|discard [^.]+)\. if you do, (.+)$/); if (p) { o.may = true; o.cost = p[1]; text = p[2]; } else if (/^you may /.test(text)) { o.may = true; text = text.replace(/^you may (?!pay|sacrifice|discard|cast|play)/, ''); }
  const me = !!ev && !chap && ev.every(e => e.self && !e.on && !e.host), it = me ? '~' : '%'; // % is the card it happened to
  if (ev && !chap && ev.every(e => e.self || e.host || e.on)) { text = text.replace(/^have (it|them|that creature) (connive|explore)\b/, '$1 $2s').replace(/^(?:it|he|she|they) (?=connives?\b|explores?\b)/, it + ' ').replace(/^(~|%) (connive|explore)(?= |\.|,|$)/, '$1 $2s'); text = text.replace(/^it (?=gets |deals )/, me ? '~ ' : 'it ').replace(/^(return|untap|tap|exile|sacrifice|put) it\b/, '$1 ' + it); if (!/target/.test(text)) text = text.replace(/ on it\b/, ' on ' + it).replace(/\bcopy of it\b/, 'copy of ' + it); if (me) text = text.replace(/\bits power\b/g, "~'s power").replace(/^create a number of (tapped )?(.+? tokens) equal to (.+)$/, 'create x $1$2, where x is $3'); if (!me) text = text.replace(/^it (?=gets )/, '% ').replace(/\bthat (creature|permanent|artifact|enchantment|land|token)\b(?!'s)/g, '%'); }
  const un = text.match(/^sacrifice (?:it|~) unless you ([^.]+?)\.?$/); if (un && ev && ev.every(e => e.self || !e.on)) { o.may = true; o.unless = un[1]; text = 'sacrifice ~.'; }
  return Object.assign(o, { text });
}
/** Every triggered ability printed on a card's face: { n, ev: what sets it off or null, text: what it does, label, may, cost, once, modes }. */
export function triggers(def, side) {
  const w = ways(def, side); if (isRoom(def)) { // both sides' abilities, each marked with its door
    const key = 'room\n' + def.name + '\n' + def.text; if (!memo.has(key)) memo.set(key, w.flatMap((x, k) => listed(x).map(t => Object.assign({}, t, { door: k, n: typeof t.n === 'number' ? t.n + k * 100 : t.n + 'd' + k, ev: t.ev && t.ev.map(e => (e.w === 'unlock' && e.self ? Object.assign({}, e, { at: [k] }) : e)) })))); return memo.get(key);
  }
  return listed(w[0]);
}
function listed(h) {
  const id = h.type + '\n' + h.text; if (memo.has(id)) return memo.get(id); const out = [], saga = /\bsaga\b/i.test(h.type); let lv = 1;
  h.text.split('\n').forEach((raw, n, all) => { const l = raw.trim(), up = rung(l); if (up) { lv = up.n; return; } if (!saga && /^[ivx]+(, [ivx]+)* \u2014 /.test(l)) return; const t = readLine(l, n, all.slice(n + 1)); if (t) return out.push(lv > 1 ? Object.assign(t, { lv }) : t); keysIn(l).forEach((w, k) => keyed(w).forEach((a, j) => out.push(Object.assign({}, a, { n: n + 'k' + k + j }, lv > 1 ? { lv } : {})))); });
  memo.set(id, out); return out;
}
/** The triggered abilities a card on the battlefield has right now: a Class only has those up to its level. */
export const own = (def, c) => triggers(def, c.face).filter(t => !(t.lv > levelOf(c)) && (t.door == null || !!(openSides(c) & (1 << t.door))));
/** A saga's last chapter, or 0. */
export const chapters = (def, side) => Math.max(0, ...triggers(def, side).flatMap(t => (t.ev || []).filter(e => e.w === 'lore').flatMap(e => e.at)));
/** Abilities a card has from other cards, such as an Equipment that gives myriad. They travel with the trigger, in ab. */
function given(l, c, s, defs) {
  const out = [], add = (a, k) => out.push(Object.assign({}, a, { n: k, lent: true })); l.forEach(({ me, r }) => { if (r.k !== 'give' || !suits(r.on, me, c, s, defs)) return; r.keys.forEach((w, k) => keyed(w).forEach((a, j) => add(a, 'g' + me.i + k + j))); r.said.forEach((q, k) => { const t = readLine(q.trim(), 0, []); if (t) add(t, 'q' + me.i + k); }); });
  (c.lent || []).forEach((w, k) => keyed(w).forEach((a, j) => add(a, 'l' + k + j))); return out;
}

/* ---------- what a move sets off ---------- */
/** What happened between two states, as [{ w, c: the card it happened to, seat, to }]. */
const SAGA = (c, defs) => !c.down && /\bSaga\b/.test(String((faceOf(defs[c.d] || {}, c) || {}).type || ''));
const still = z => z === 'battlefield' || z === 'phased'; // phasing out isn't leaving, and phasing in isn't entering
function happenings(a, b, acts, defs) {
  const out = [], T = new Set(acts.map(x => x.t)), add = (w, x) => out.push(Object.assign({ w }, x)), at = (s, c) => s.cards[c.i], stayed = c => { const o = a.cards[c.i], n = b.cards[c.i]; return !!o && !!n && still(o.z) && still(n.z) && o.nth === n.nth; };
  Object.values(b.cards).forEach(c => { if (c.z === 'battlefield' && !stayed(c)) add('enter', { c }); });
  const old = new Set((a.dead || []).map(x => x.k)); (b.dead || []).forEach(x => { if (old.has(x.k)) return; add('die', { c: x.c, seat: x.c.c }); if (x.sac) add('sac', { c: x.c, seat: x.c.c, to: x.c.c }); });
  Object.values(a.cards).forEach(c => { if (c.z === 'battlefield' && !stayed(c)) add('leave', { c }); });
  Object.values(b.cards).forEach(c => {
    const o = at(a, c), field = stayed(c); if (c.z === 'battlefield' && SAGA(c, defs)) for (let k = ((field && o.face === c.face && o.counters.lore) || 0) + 1; k <= (c.counters.lore || 0); k++) add('lore', { c, n: k });
    if (c.z === 'battlefield') for (let k = field ? levelOf(o) + 1 : 2; k <= levelOf(c); k++) add('level', { c, n: k });
    if (c.z === 'battlefield' && c.open) { const had = field ? openSides(o) : 0; [0, 1].forEach(k => { if (c.open & ~had & (1 << k)) add('unlock', { c, n: k, seat: c.c }); }); if (c.open === 3 && had !== 3) add('full', { c, seat: c.c }); }
    if (o && c.z === 'battlefield' && field && c.tapped && !o.tapped) add('tap', { c }); if (o && o.z === 'hand' && c.z === 'graveyard') add('discard', { c, seat: c.o, to: c.o }); if (o && o.z === 'graveyard' && c.z !== 'graveyard') add('ungrave', { c });
  });
  const told = new Set((a.deeds || []).map(x => x.k)); (b.deeds || []).forEach(x => { if (!told.has(x.k)) add(x.w, { c: x.c, seat: x.c.c, land: !!x.land }); });
  acts.filter(x => x.t === 'cast' && Array.isArray(x.aims)).forEach(x => new Set(x.aims.map(y => y && y.i).filter(i => b.cards[i] && b.cards[i].z === 'battlefield')).forEach(i => add('aimed', { c: b.cards[i], seat: x.seat != null ? x.seat : (a.cards[x.id] || {}).o })));
  acts.filter(x => x.t === 'cast').forEach(x => { const c = a.cards[x.id]; if (c && (x.copy || !/^(stack|battlefield)$/.test(c.z))) { const p = x.seat != null ? x.seat : c.o; add('cast', { c: Object.assign({}, c, { c: p, face: x.face || 0 }, x.half != null ? { half: x.half } : {}, x.kick ? { kick: x.kick } : {}), seat: p, nth: ((b.turn.casts || {})[p] || 0) }); } });
  if (T.has('attack') && b.combat) { b.combat.atk.forEach(x => add('attack', { c: b.cards[x.id], to: x.to, alone: b.combat.atk.length === 1 })); add('swing', { seat: b.combat.seat, n: b.combat.atk.length }); }
  // an opponent's blocks are settled at once; the player's when they go on to damage
  if (b.combat && (T.has('blocked') || T.has('told'))) b.combat.atk.forEach(x => { const l = x.by.filter(i => isHuman(b.seats[b.cards[i].c]) === T.has('told')); l.forEach(i => add('block', { c: b.cards[i] })); if (l.length) add('blocked', { c: b.cards[x.id], to: x.to }); });
  const last = a.log && a.log[a.log.length - 1], run = last && acts.some(x => x.t === 'life' && x.run != null && x.run === last.run) ? last : null; // more clicks on the same total are one gain
  if (T.has('damage') && a.combat) { const over = (acts.find(x => x.t === 'damage') || {}).over || {}, r = combatResult(a, defs); r.hits.forEach(h => { if (over[h.to] !== 0) add('hits', { c: a.cards[h.from], to: h.to, n: over[h.to] != null && r.hits.filter(x => x.to === h.to).length === 1 ? over[h.to] : h.n }); }); Object.entries(r.gain).forEach(([p, n]) => { if (n > 0) add('gain', { seat: +p }); }); }
  else b.seats.forEach((x, p) => { if (x.life > a.seats[p].life && !(run && run.p === p && (run.sum > 0 || run.sum + x.life - a.seats[p].life <= 0))) add('gain', { seat: p }); });
  b.seats.forEach((x, p) => { const was = a.turn === b.turn || (a.turn.seat === b.turn.seat && a.turn.n === b.turn.n) ? (a.turn.drawn || {})[p] || 0 : 0, n = (b.turn.drawn || {})[p] || 0; for (let k = was + 1; k <= n; k++) add('drew', { seat: p, to: p, nth: k }); });
  const turned = b.started && (!a.started || a.clock !== b.clock || a.turn.seat !== b.turn.seat || a.turn.n !== b.turn.n), step = (w, seat) => add(w, { step: true, seat, to: seat });
  if (turned) { if (a.started && !(a.turn.seen || {}).end) step('end', a.turn.seat); step('upkeep', b.turn.seat); } else if (!b.started) return out;
  const was = turned ? {} : a.turn.seen || {}, now = b.turn.seen || {}; ['draw', 'main1', 'combat', 'main2', 'end'].forEach(w => { if (now[w] && !was[w]) step(w, b.turn.seat); }); return out;
}
/** The extra conditions some keywords have. */
function holds(when, h, me, s, defs) {
  const st = c => stats(c, defs[c.d] || {}); if (when === 'time') return (me.counters.time || 0) > 0; if (when === 'squad' || when === 'offspring') return !!(me.kick && me.kick[when]);
  if (when === 'echo') { const u = s.seats[me.c].ups; return !u || me.since >= u[0]; } /* new since your last upkeep */ if (/^no /.test(when)) return !(h.c.counters || {})[when.slice(3)];
  if (when === 'bigger') return st(h.c).p > st(me).p || st(h.c).q > st(me).q; if (when === 'led') return !!s.combat && s.combat.atk.some(x => x.id !== me.i && s.cards[x.id] && st(s.cards[x.id]).p > st(me).p); if (when === 'top') return s.seats.every(x => x.lost || x.life <= s.seats[h.to].life); return true;
}
/** Is an "if ..." true right now for seat p? Null when the app can't tell. */
function met(q, p, s, defs, c) {
  let m; if ((m = q.match(/^(?:it|he|she|they|~) was kicked(?: with its (\{.+\}) kicker)?$/))) return !!c.kick && (m[1] ? (c.kick.with || []).includes(m[1]) : c.kick.n > 0);
  const N = { a: 1, an: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10 }, T = s.turn, field = s.seats[p].battlefield.map(i => s.cards[i]);
  if (/^you attacked this turn$/.test(q)) return !!T.fought && T.seat === p; if ((m = q.match(/^you gained (?:(\d+) or more )?life this turn$/))) return ((T.gained || {})[p] || 0) >= (+m[1] || 1); if (/^a creature died this turn$/.test(q)) return !!T.died;
  if ((m = q.match(/^you control (no|an?|two|three|four|five|six|seven|eight|nine|ten)(?: or more)? (.+)$/)) && !/ (with|named|and|than|other|another) |other than/.test(' ' + m[2] + ' ')) { const o = subject(m[2].replace(/s$/, '') + ' you control'); if (!o) return null; const n = field.filter(c => suits(o, { i: '', c: p }, c, s, defs)).length; return m[1] === 'no' ? !n : n >= N[m[1]]; }
  return null;
}
function fitting(e, h, me, s, defs) {
  if (e.war && !s.combat) return false; if (e.w !== h.w || (e.when && !holds(e.when, h, me, s, defs))) return false; if (h.step) return e.whose === 'any' || (e.whose === 'you') === (h.seat === me.c); if (e.w === 'lore' || e.w === 'level') return h.c.i === me.i && e.at.includes(h.n);
  if (e.w === 'unlock' || e.w === 'full') return e.self ? h.c.i === me.i && e.at.includes(h.n) : h.seat === me.c;
  if (e.w === 'gain' || e.w === 'drew') return (h.seat === me.c) === !e.foe && (!e.nth || e.nth === h.nth); if (e.w === 'swing') return h.seat === me.c && h.n >= e.n;
  if ((e.up && h.c.tapped) || (e.low && !h.c.tapped)) return false; if (e.alone && !h.alone) return false; if (e.me && h.to !== me.c) return false; if (e.by && (e.by === 'you' ? h.seat !== me.c : e.by === 'an opponent' ? h.seat === me.c : false)) return false;
  if (e.land != null && e.land !== h.land) return false; if (e.hand && h.c.z !== 'hand') return false; if (e.w === 'cast' && ((e.nth && e.nth !== h.nth) || (h.c.down && !e.self))) return false; return suits(e, me, h.c, s, defs);
}
/**
 * The triggers a move sets off: { list: [{ i, d, face, seat, n, to, at, by, ab }], stopped: [[card that stopped it, card that didn't trigger]] }.
 * n is the ability's place on the card; to is "that player"; at is "that creature"; by names the card that made it happen again; ab is the ability itself when another card gave it.
 */
export function fired(a, b, acts, defs) {
  const out = [], stopped = []; if (!b.started) return { list: out, stopped }; const ev = happenings(a, b, acts, defs); if (!ev.length && !b.shared) return { list: out, stopped }; const done = b.turn.once || [], L = inPlay(b, defs), were = a.seats.some((x, p) => x.battlefield.some(i => !b.seats[p].battlefield.includes(i))) ? inPlay(a, defs) : L, add = (c, t, h, cast) => {
    const key = c.i + ':' + t.n, same = x => x.i + ':' + x.n === key; if (t.once && (done.includes(key) || out.some(same) || (b.trig || []).some(same))) return; const q = t.text.match(/^if ([^,]+), /), yes = q ? met(q[1], c.c, b, defs, c) : null; if (yes === false) return; const rule = /^(die|leave|sac)$/.test(h.w) ? were : L, no = cast ? '' : never(rule, h, c, b, defs); if (no) return stopped.push([no, faceOf(defs[c.d], c).name]);
    const rivals = b.seats.map((z, k) => k).filter(k => k !== c.c && !b.seats[k].lost), x = Object.assign({ i: c.i, d: c.d, face: c.face || 0, seat: c.c, n: t.n }, h.to != null ? { to: h.to } : {}, h.c && (h.c.i !== c.i || /%/.test(t.text)) ? { at: h.c.i } : {}, h.w === 'hits' && h.n > 0 && !(t.ev || []).some(z => z.many) ? { amt: h.n } : {}, t.lent ? { ab: t } : {}, c.kind ? { kind: c.kind } : {}, b.shared ? { pool: true } : {}, b.shared && rivals.length === 1 ? { foe: rivals[0] } : {}, yes ? { met: true } : {}, h.c && h.c.i === c.i && /^(die|leave|sac)$/.test(h.w) ? { last: { p: stats(c, defs[c.d]).p, n: (c.counters || {})['+1/+1'] || 0 } } : {}); out.push(x); if (!cast) again(rule, h, c, b, defs).forEach(by => out.push(Object.assign({}, x, { by })));
  };
  // Dandân: its controller has just run out of Islands
  if (b.shared && !b.quiet) { const was = new Set(stranded(a, defs).map(x => x.c.i + ':' + x.c.c + ':' + x.c.nth)); stranded(b, defs).forEach(({ c }) => { const t = triggers(defs[c.d], c.face).find(y => /^when you control no /.test(y.label)); if (t && !was.has(c.i + ':' + c.c + ':' + c.nth)) out.push({ i: c.i, d: c.d, face: c.face || 0, seat: c.c, n: t.n, pool: true }); }); }
  // Sneaky Snacker: every one that was in the shared graveyard when a player drew their third card of the turn comes back for that player
  if (b.shared && !b.quiet) Object.entries(b.turn.third || {}).forEach(([p, l]) => { if ((a.turn.third || {})[p] && a.clock === b.clock) return; l.forEach(([i, nth]) => { const c = b.cards[i], t = c && (defs[c.d] || {}).name === 'Sneaky Snacker' && triggers(defs[c.d], 0)[0]; if (t && !b.seats[p].lost) out.push({ i, d: c.d, face: 0, seat: +p, n: t.n, pool: true, nth }); }); });
  // cards that just left still see everything that left with them
  const here = new Map(); b.seats.forEach(x => x.battlefield.forEach(i => here.set(i, { c: b.cards[i] }))); a.seats.forEach(x => x.battlefield.forEach(i => { const o = a.cards[i], c = b.cards[i], h = o.att && b.cards[o.att]; if (c && c.z === 'phased') return; if (!c || c.z !== 'battlefield') here.set(i, { c: o, gone: true }); else if (o.att && c.att !== o.att && (!h || h.z !== 'battlefield')) here.set(i, { c: Object.assign({}, c, { att: o.att }) }); }));
  acts.filter(x => x.t === 'cast').forEach(x => { const h = ev.find(e => e.w === 'cast' && e.c.i === x.id); if (h && !here.has(x.id)) here.set(x.id, { c: h.c, cast: true }); });
  here.forEach(({ c, gone, cast }) => {
    if (c.down || b.seats[c.c].lost || (b.quiet && isHuman(b.seats[c.c]))) return; const def = defs[c.d]; if (!def) return; const S = gone ? a : b, R = gone ? were : L; if (!cast && muted(R, c, S, defs)) return;
    own(def, c).concat(cast ? [] : given(R, c, S, defs)).forEach(t => (t.ev || []).forEach(e => { if (gone && !/^(die|leave|hits|sac)$/.test(e.w)) return; if (cast && !(e.w === 'cast' && e.self)) return; let l = ev.filter(h => fitting(e, h, c, /^(die|leave|hits|sac)$/.test(h.w) ? a : b, defs)); if (e.many || e.w === 'gain') l = e.w === 'hits' ? l.filter((h, k) => l.findIndex(z => z.to === h.to) === k) : l.slice(0, 1); l.forEach(h => add(c, t, h, cast)); }));
  });
  return { list: out, stopped };
}
export const abilityOf = (x, defs) => x.ab || triggers(defs[x.d], x.face).find(y => y.n === x.n) || null;
/** Sagas whose last chapter has happened, so they're sacrificed. */
export const finished = (s, defs) => s.seats.flatMap((x, p) => (x.lost || (s.quiet && isHuman(x)) ? [] : x.battlefield)).map(i => s.cards[i]).filter(c => { if (!c.counters.lore || !SAGA(c, defs)) return false; const n = chapters(defs[c.d], c.face); return n > 0 && c.counters.lore >= n && !(s.trig || []).concat(s.hung || []).some(t => t.i === c.i); });
/** What a waiting trigger does. simple: nothing to choose and nothing the app can't do itself. */
export function outcome(x, defs, token, chosen) {
  const t = abilityOf(x, defs); if (!t) return null; let text = chosen != null ? chosen : t.text; if (x.met) text = text.replace(/^if [^,]+, /, ''); if (x.kind) text = text.replace(/ of (?:the chosen|that) type\b/g, ' of type ' + x.kind); if (x.to == null) text = text.replace(/\battacks that player\b/, 'attacks target player'); else text = text.replace(/\b(the )?defending player\b/g, 'that player'); if (x.at == null) text = text.replace(/%/g, 'that card');
  if (x.amt && /\blibrary\b|\bconnives x\b/.test(text)) { const q = /,? where x is the amount of (?:combat )?damage (?:~ |it |% )?dealt(?: to that player)?(?: this way)?/; if (q.test(text)) text = text.replace(q, '').replace(/\bx\b/g, x.amt); text = text.replace(/\bthat many cards\b/, x.amt + ' cards'); }
  let r = parse(text, null, { ability: true, self: x.i, it: x.at, that: x.to, token }); if (x.pool) r = script(defs[x.d], r, { nth: x.nth, foe: x.foe }); if (x.last) r.fx.forEach(f => { if (f.count) f.count.last = x.last; }); return Object.assign({ t, r, text, simple: !t.may && !t.cost && !t.modes && !r.slots.length && !r.left.length && r.fx.length > 0 });
}
