// The game itself, with no screen code: a plain state object, and reduce(state, action) which returns the next one.
// Everything (even shuffles) comes from the state, so the same actions always give the same game. That is what will let
// simulated opponents and live games send actions instead of touching the screen.
// Card details ("defs", from Scryfall) live outside the state; the state only holds their ids.
import { venture, shed, wanted, landCard } from './venture.js';
import { reading, fits, matches, ofKind } from './read.js';
import { waved } from './steps.js';
import { fired, finished } from './triggers.js';
import { minted, counted, lending, gaining, inPlay, swellsHost } from './rules.js';
import { isClass, levelOf, upTo, after } from './levels.js';
import { arrive, open } from './lands.js';
import { bearer } from './marks.js';
import { SPOTS, settled } from './dig.js';
import { isRoom, bothSides, doors, openSides } from './rooms.js';

export const PHASES = [['untap', 'Untap'], ['upkeep', 'Upkeep'], ['draw', 'Draw'], ['main1', 'Main 1'], ['combat', 'Combat'], ['main2', 'Main 2'], ['end', 'End']];
export const PILES = ['library', 'hand', 'graveyard', 'exile', 'command'];
export const ZONE_NAMES = { library: 'library', hand: 'hand', battlefield: 'battlefield', graveyard: 'graveyard', exile: 'exile', command: 'command zone', stack: 'stack' };
export const FORMATS = { commander: { name: 'Commander', life: 40 }, sixty: { name: '60-card', life: 20 }, limited: { name: 'Limited', life: 20 }, shared: { name: 'Shared deck', life: 20 } };
/** In a shared-deck game (Dandân and the like) everyone uses one library and one graveyard. Every seat then holds the very same two lists. */
const COMMON = /^(library|graveyard)$/;
export const common = (s, z) => !!s.shared && COMMON.test(z);
/** Who may look at a face-down card: whoever put it into exile, or controls it on the battlefield. -1 is nobody. */
export const seer = c => (c.eyes != null ? c.eyes : /^(battlefield|stack)$/.test(c.z) ? c.c : c.o);
/** Whether a player may cast a card another card let them have, from exile. */
export const mayPlay = (c, p) => !!c && c.z === 'exile' && !!c.may && c.may.p === p;
/** Whether a card in a pile is a player's to use: their own, or in a pile everyone shares. */
export const holds = (s, c, p) => c.o === p || common(s, c.z);
/** Makes the shared piles one list again: a copy that went through JSON has one for each seat. */
function join(s) { if (s.shared) s.seats.forEach(x => { x.library = s.seats[0].library; x.graveyard = s.seats[0].graveyard; }); return s; }

/** One half of a split card, or a card's adventure, as if it were a card. */
const cut = new WeakMap(), halfOf = (def, k) => { let l = cut.get(def); if (!l) { const t = String(def.type || '').split(' // '), n = String(def.name || '').split(' // '); l = String(def.text || '').split(/\n\n+/).map((x, j) => { const [head, ...rest] = x.split('\n'); return { name: n[j] || def.name, type: t[j] || t[0], cost: (head.match(/\{.*\}/) || [''])[0], text: rest.join('\n'), img: def.img }; }); cut.set(def, l); } return l[k] || def; };
const plain = (def, c) => (def && !def.faces && c && c.half != null && halfOf(def, c.half)) || (def && def.faces && def.faces[(c && c.face) || 0]) || def || {};
/** A card whose land types were changed by Magical Hack or Crystal Spray: c.hack is [{ w: [from, to], eot }]. Its type and text read differently, and a basic land type brings its own mana. */
const TAPS = { Plains: 'W', Island: 'U', Swamp: 'B', Mountain: 'R', Forest: 'G' }, said = new WeakMap();
export function reworded(f, c) {
  if (!f || !c || !c.hack || !c.hack.length) return f; const key = c.hack.map(h => h.w.join('>')).join(); let m = said.get(f); if (!m) said.set(f, (m = new Map())); if (m.has(key)) return m.get(key);
  let type = String(f.type || ''), text = String(f.text || ''); c.hack.forEach(({ w: [a, b] }) => { const re = new RegExp('\\b' + a + '(s?)\\b', 'g'), to = (z, q) => (b === 'Plains' ? b : b + q); type = type.replace(re, to); text = text.replace(re, to); });
  const own = Object.keys(TAPS).filter(w => /Land/.test(type) && type.includes(w)); if (own.length) text = text.replace(/\(\{T\}: Add [^)]*\)/, '({T}: Add ' + own.map(w => '{' + TAPS[w] + '}').join(' or ') + '.)');
  const x = Object.assign({}, f, { type, text }); m.set(key, x); return x;
}
/** A Class on the battlefield only has the abilities up to its level. */
const steps = new WeakMap(), climbed = (f, c) => { if (!c || c.z !== 'battlefield' || !isClass(f.type)) return f; const n = levelOf(c); let m = steps.get(f); if (!m) steps.set(f, (m = {})); return m[n] || (m[n] = Object.assign({}, f, { text: upTo(f.text, n) })); };
/** The next level of a Class, as { cost, n }, or null. */
export const nextLevel = (def, c) => { const f = plain(def, c); return c && c.z === 'battlefield' && !c.down && isClass(f.type) ? after(f.text, levelOf(c)) : null; };
/** A Room on the battlefield has the abilities, and the name, of its unlocked doors. */
const halls = new WeakMap(), roomed = (def, c) => { const on = openSides(c); let m = halls.get(def); if (!m) halls.set(def, (m = {})); return m[on] || (m[on] = bothSides(def, on, k => halfOf(def, k))); };
export const face = (def, c) => (def && c && c.z === 'battlefield' && !c.down && !def.faces && isRoom(def) ? reworded(roomed(def, c), c) : climbed(reworded(plain(def, c), c), c));
export const faceOf = face;
/** Played from this screen. In a live game everyone else's seat is marked friend, on each player's own copy. */
export const isHuman = x => !!x && x.kind === 'deck' && !x.bot && !x.friend;
export const isPermanent = f => !/\b(Instant|Sorcery)\b/.test(String(f.type || '').split(' // ')[0]);
/** Which battlefield row a card belongs in: 0 creatures, 1 everything else, 2 lands. */
export function rowOf(f) {
  const t = String(f.type || '').split(' // ')[0];
  return /Creature/.test(t) ? 0 : /Land/.test(t) ? 2 : 1;
}

function rnd(s) { // mulberry32
  s.rng = (s.rng + 0x6D2B79F5) | 0;
  let t = Math.imul(s.rng ^ (s.rng >>> 15), 1 | s.rng);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
function shuffle(s, a) { if (s.shared && a === s.seats[0].library) s.seats.forEach(x => { if (x.knows) x.knows = []; }); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd(s) * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } }
function log(s, p, text) { s.log.push({ n: s.turn.n, p: p, text: text }); if (s.log.length > 400) s.log.shift(); }

/** Quick clicks on the same total are one line in the log: a.run is the same for all of them, and say(n) words it for everything so far. */
function tick(s, p, a, d, say) {
  const l = s.log[s.log.length - 1], on = a.run != null && l && l.run === a.run && l.p === p, n = (on ? l.sum : 0) + d, text = say(n); if (!on) { log(s, p, text); if (a.run != null) Object.assign(s.log[s.log.length - 1], { run: a.run, sum: n }); return; }
  if (text) Object.assign(l, { sum: n, text }); else s.log.pop();
}

/* ---------- reading cards ---------- */
/** Keywords printed on their own on a card ("Flying, vigilance"), and a few phrases that matter in combat. */
const KW = new Map();
export function has(c, def, word) {
  if (c.lent && c.lent.includes(word)) return true; if (c.z === 'battlefield' && ((c.got && c.got.includes(word)) || (c.counters && c.counters[word] > 0))) return true; if (c.down || c.hush) return false;
  return printed(face(def, c).text || '').has(word);
}
function printed(t) {
  let k = KW.get(t);
  if (!k) { k = new Set(); t.replace(/\([^)]*\)/g, '').split('\n').filter(l => !/\b(has|have|gets?|gains?|loses?|when|whenever|until|target)\b|[:"\u201c]/i.test(l)).forEach(l => l.split(/[,;]/).forEach(x => k.add(x.trim().toLowerCase()))); KW.set(t, k); }
  return k;
}
const given = (l, gain) => { const no = l.filter(w => /^(unblockable|can't|can block)/.test(w)).map(w => (w === 'unblockable' ? "can't be blocked" : w)), got = l.filter(w => !/^(unblockable|can't|can block)/.test(w)); return (got.length ? [gain + ' ' + got.join(' and ')] : []).concat(no).join(' and ').replace(/'/g, '\u2019'); };
/** Every keyword it has, its own and what it was given. */
export const words = (c, def) => [...new Set((c.lent || []).concat(c.z === 'battlefield' ? (c.got || []).concat(Object.keys(c.counters || {}).filter(k => c.counters[k] > 0)) : [], c.down || c.hush ? [] : [...printed(face(def, c).text || '')]))];
const lead = t => { const m = String(t).match(/[+-]?\d+/g); return m ? m.reduce((a, b) => a + +b, 0) : 0; };
export function stats(c, def) { const x = ptOf(c, def); return x ? { p: Math.max(0, lead(x.p)), q: lead(x.q) } : { p: 0, q: 0 }; }
export const isCreature = (c, def) => c.down || /Creature/.test(String(face(def, c).type || '').split(' // ')[0]);
export const isLand = (c, def) => !c.down && rowOf(face(def, c)) === 2;

/** Dandân and its kin can only attack a player who has a certain land. */
export function landHeld(s, defs, c, k) { const m = !c.down && (face(defs[c.d], c).text || '').match(/can(?:\u2019|')t attack unless defending player controls an? (Plains|Island|Swamp|Mountain|Forest)\b/); return !m || s.seats[k].battlefield.some(i => !s.cards[i].down && (face(defs[s.cards[i].d], s.cards[i]).type || '').includes(m[1])); }
/** Permanents to sacrifice because their controller has none of the land they need, as [{ c, land }]. The player confirms it, since a card like Magical Hack can change which land that is. */
export function stranded(s, defs) {
  return s.seats.filter(x => !x.lost).flatMap(x => x.battlefield).map(i => s.cards[i]).filter(c => !c.down).flatMap(c => { const m = (face(defs[c.d], c).text || '').match(/^When you control no (Plains|Island|Swamp|Mountain|Forest)s?, sacrifice /m); return m && !s.seats[c.c].battlefield.some(i => !s.cards[i].down && (face(defs[s.cards[i].d], s.cards[i]).type || '').includes(m[1])) ? [{ c, land: m[1] }] : []; });
}

/* ---------- creatures that have to attack ---------- */
const GOADED = /\b(?:enchanted|equipped) creature\b[^.\n]*\bgoaded\b/i;
/**
 * What makes a creature attack: { goad, by, to, until, src }. Goad: it attacks, and someone other than by if it can. to: the player it has to
 * attack, or null for anyone. until: 'turn', 'next' (by's next turn), 'end' (the end of by's next turn), 'stay', or 'on' while src is attached.
 */
export function orders(s, defs, c) {
  if (!c || c.z !== 'battlefield' || !isCreature(c, defs[c.d] || {})) return [];
  const on = Object.values(s.cards).filter(x => x.att === c.i && x.z === 'battlefield' && !x.down && GOADED.test(face(defs[x.d], x).text || '')).map(x => ({ goad: true, by: x.c, to: null, until: 'on', src: x.i }));
  return (c.must || []).filter(o => o.to == null || (o.to !== c.c && s.seats[o.to] && !s.seats[o.to].lost)).concat(on);
}
/** Who a creature that has to attack may attack: as many of its orders as possible are followed. Null when it's free to choose. */
export function forced(s, defs, c) {
  const l = orders(s, defs, c); if (!l.length) return null;
  const score = k => l.reduce((n, o) => n + (o.goad ? (k === o.by ? 1 : 2) : o.to == null || o.to === k ? 1 : 0), 0), foes = s.seats.map((x, k) => k).filter(k => k !== c.c && !s.seats[k].lost), top = Math.max(0, ...foes.map(score));
  return top ? foes.filter(k => score(k) === top) : null;
}
/** Can it attack right now? Tapped creatures, defenders, and ones that arrived this turn without haste can't. */
export const canAttack = (s, c, def) => c.z === 'battlefield' && isCreature(c, def) && !c.tapped && (c.since !== s.clock || has(c, def, 'haste')) && !has(c, def, 'defender');
function command(c, o) { c.must = (c.must || []).filter(x => !(x.goad === o.goad && x.by === o.by && x.to === o.to)).concat(o); }
/** The turn passes to seat n (or past it, when that player is out): orders that were only good until then end. */
function relent(s, n) {
  Object.values(s.cards).forEach(c => { if (!c.must) return; const l = c.must.filter(o => o.until !== 'turn' && !o.last && !(o.until === 'next' && o.by === n)); l.forEach(o => { if (o.until === 'end' && o.by === n) o.last = true; }); c.must = l.length ? l : null; });
}

/* ---------- gaining life ---------- */
/** Seat p gains n life, unless something on the table says otherwise. Gives how much it really was. */
function heal(s, p, n, defs, from) {
  const g = gaining(s, defs, p, n), x = s.seats[p]; if (!g.n) { log(s, p, g.by === 'a spell' ? 'Can\u2019t gain life this turn' : 'Can\u2019t gain life (' + g.by + ')'); return 0; } x.life += g.n;
  log(s, p, (g.n > 0 ? 'Gained ' : 'Lost ') + Math.abs(g.n) + ' life' + (from ? ' from ' + from : '') + (g.by ? ', because of ' + g.by : '') + ' (' + x.life + ')'); return g.n;
}
/** Damage from a card with lifelink. */
function drink(s, c, n, defs) { if (n > 0 && s.seats[c.c] && has(c, defs[c.d] || {}, 'lifelink')) heal(s, c.c, n, defs, 'lifelink'); }

/* ---------- combat ---------- */
/** What the combat on the table would do: damage to each seat and by whom, life gained, commander damage, and which creatures die. */
export function combatResult(s, defs) {
  const out = { life: {}, gain: {}, cmd: [], dies: [], hits: [] }, cb = s.combat; if (!cb) return out;
  const D = c => defs[c.d] || {}, info = {}; let rules_ = null; const link = (x, n) => { if (x.k('lifelink')) add(out.gain, x.c.c, gaining(s, defs, x.c.c, n, rules_ = rules_ || inPlay(s, defs)).n); };
  const get = i => info[i] || (info[i] = (c => Object.assign(stats(c, D(c)), { c: c, hurt: c.dmg || 0, dead: false, k: w => has(c, D(c), w) }))(s.cards[i]));
  const add = (o, k, n) => { if (n) o[k] = (o[k] || 0) + n; };
  const hit = (x, y, n) => { if (n <= 0) return; y.hurt += n; if (x.k('deathtouch')) y.doom = true; link(x, n); };
  const turn1 = x => x.k('first strike') || x.k('double strike'), turn2 = x => !x.k('first strike') || x.k('double strike');
  [turn1, turn2].forEach(now => {
    const blows = [];
    cb.atk.forEach(a => {
      const x = get(a.id), bl = a.by.map(get); if (x.dead) return;
      const live = bl.filter(b => !b.dead);
      if (now(x)) {
        let left = x.p;
        live.forEach((b, k) => { const need = Math.max(0, x.k('deathtouch') ? 1 : b.q - b.hurt), n = k === live.length - 1 && !x.k('trample') ? left : Math.min(left, need); blows.push([x, b, n]); left -= n; });
        if (left > 0 && (!a.by.length || x.k('trample'))) { add(out.life, a.to, left); out.hits.push({ to: a.to, from: a.id, n: left }); link(x, left); if (x.c.cmd) out.cmd.push({ to: a.to, from: a.id, n: left }); }
      }
      live.forEach(b => { if (now(b)) blows.push([b, x, b.p]); });
    });
    blows.forEach(b => hit(...b));
    Object.values(info).forEach(x => { if (!x.dead && ((x.q > 0 ? x.hurt >= x.q : x.hurt > 0) || x.doom) && !(x.k('indestructible') && x.q > 0)) { x.dead = true; out.dies.push(x.c.i); } });
  });
  return out;
}

/**
 * seats: [{ name, kind: 'deck' | 'life', deck: { commanders: [defId], main: [defId] } }]. A 'life' seat has no cards: just totals to attack.
 * A seat with bot: { aggro, inter } is played by bot.js; its deck lists which cards are lands, for a fair opening hand.
 * opts: { format, life, seed, skipFirstDraw, first, rolled }. rolled: who goes first was left to the dice. format 'shared': everyone plays the first seat's deck, from one library
 */
export function newGame(seats, opts) {
  const s = { v: 1, rng: (opts.seed || 1) | 0, format: opts.format || 'commander', startLife: +opts.life || 40, skipFirstDraw: !!opts.skipFirstDraw,
    seats: [], cards: {}, stack: [], nextId: 1, log: [], turn: { n: 0, seat: 0, phase: 'main1', drew: false }, started: false };
  if (s.format === 'shared') s.shared = true; const lib = [], grave = [];
  seats.forEach((x, p) => {
    const seat = { name: x.name, kind: x.kind, life: s.startLife, counters: {}, cmd: {}, tax: {}, mana: {}, mulls: 0, kept: x.kind !== 'deck' || !!x.bot, lost: false, battlefield: [] };
    if (x.bot) seat.bot = x.bot;
    PILES.forEach(z => { seat[z] = []; });
    if (s.shared) Object.assign(seat, { library: lib, graveyard: grave }); s.seats.push(seat);
    if (x.kind !== 'deck') return;
    if (s.shared) { if (!Object.keys(s.cards).length) { (x.deck.commanders || []).concat(x.deck.main).forEach(d => { lib.push(make(s, d, p, 'library').i); }); shuffle(s, lib); } } else {
    (x.deck.commanders || []).forEach(d => { const c = make(s, d, p, 'command'); c.cmd = true; seat.command.push(c.i); });
    x.deck.main.forEach(d => { seat.library.push(make(s, d, p, 'library').i); });
    shuffle(s, seat.library); }
    take(s, p, 7);
    // an opponent takes its own mulligans: up to five tries for two to five lands
    for (let k = 0; x.bot && k < 5; k++) { const n = seat.hand.filter(i => x.deck.lands.includes(s.cards[i].d)).length; if (n >= 2 && n <= 5) break; seat.hand.splice(0).forEach(i => { s.cards[i].z = 'library'; seat.library.push(i); }); shuffle(s, seat.library); take(s, p, 7); }
  });
  s.turn.seat = opts.first != null && s.seats[opts.first].kind === 'deck' ? opts.first : Math.max(0, s.seats.findIndex(x => x.kind === 'deck'));
  if (opts.rolled) { s.rolled = true; log(s, s.turn.seat, 'Won the roll and goes first'); } return s;
}
function make(s, def, owner, z) {
  const c = { i: 'c' + s.nextId++, d: def, o: owner, c: owner, z: z, tapped: false, face: 0, down: false, counters: {}, mod: [0, 0], att: null, row: null, token: false, cmd: false };
  s.cards[c.i] = c; return c;
}
function take(s, p, n) {
  const seat = s.seats[p], got = seat.library.splice(0, n);
  got.forEach(i => { const c = s.cards[i]; if (s.shared) c.o = c.c = p; c.z = 'hand'; seat.hand.push(i); });
  return got.length;
}
const listOf = (s, c) => (c.z === 'stack' ? s.stack : c.z === 'phased' ? (s.seats[c.c].phased = s.seats[c.c].phased || []) : s.seats[c.z === 'battlefield' ? c.c : c.o][c.z]);
/** On the battlefield, or phased out: either way it hasn't left. */
export const remains = z => z === 'battlefield' || z === 'phased';
/** Takes a card off wherever it is, forgetting what only matters there (tapped, counters, attachments). */
function lift(s, c) {
  if (s.combat) { s.combat.atk = s.combat.atk.filter(x => x.id !== c.i); s.combat.atk.forEach(x => { x.by = x.by.filter(i => i !== c.i); }); }
  const l = listOf(s, c), at = l.indexOf(c.i);
  if (at !== -1) l.splice(at, 1);
  if (remains(c.z)) { unboost(s, c); Object.values(s.cards).forEach(x => { if (x.att === c.i) { unboost(s, x); x.att = null; } }); }
}
/* ---------- phasing: the card waits in its controller's phased list, where nothing in the game can see it. It keeps its counters, what's attached to it, and whether it's tapped ---------- */
/** hold: the card that keeps it away. Without one it comes back as its controller's next turn begins. */
function fade(s, c, hold) {
  if (c.z !== 'battlefield') return false; const crew = Object.values(s.cards).filter(x => x.att === c.i && x.z === 'battlefield'), h = c.att && c.boost && s.cards[c.att]; if (h && h.z === 'battlefield') h.mod = [h.mod[0] - c.boost.p, h.mod[1] - c.boost.q];
  [c, ...crew].forEach(x => {
    if (s.combat) { s.combat.atk = s.combat.atk.filter(y => y.id !== x.i); s.combat.atk.forEach(y => { y.by = y.by.filter(i => i !== x.i); }); } const l = s.seats[x.c].battlefield, k = l.indexOf(x.i); l.splice(k, 1);
    x.z = 'phased'; x.out = Object.assign({ k }, x === c ? {} : { with: c.i }, hold ? { hold } : {}); listOf(s, x).push(x.i);
  }); return true;
}
function unfade(s, c) {
  if (c.z !== 'phased') return false; const crew = Object.values(s.cards).filter(x => x.z === 'phased' && x.out && x.out.with === c.i);
  [c, ...crew].reverse().forEach(x => { const p = listOf(s, x), l = s.seats[x.c].battlefield, k = x.out ? x.out.k : l.length; p.splice(p.indexOf(x.i), 1); x.z = 'battlefield'; x.out = null; l.splice(Math.min(k, l.length), 0, x.i); });
  const h = c.att && s.cards[c.att]; if (h && c.boost && h.z === 'battlefield') h.mod = [h.mod[0] + c.boost.p, h.mod[1] + c.boost.q]; return true;
}
/** As a turn begins: whatever is phased out comes back, and cards with phasing go. Both at once, before anything untaps. */
function drift(s, p) {
  const x = s.seats[p], nm = l => (l.length > 3 ? l.length + ' cards' : l.map(c => (c.down ? 'a face-down card' : face((s.defs_ || {})[c.d], c).name || 'a card')).join(', ')), back = (x.phased || []).map(i => s.cards[i]).filter(c => c.out && !c.out.with && !c.out.hold), off = x.battlefield.map(i => s.cards[i]).filter(c => !c.down && !c.hush && /^phasing\b/im.test(face((s.defs_ || {})[c.d], c).text || ''));
  back.reverse().forEach(c => unfade(s, c)); off.forEach(c => fade(s, c)); if (back.length) log(s, p, 'Phased in: ' + nm(back)); if (off.length) log(s, p, 'Phased out: ' + nm(off));
}
/** Takes back the power and toughness an opponent's aura or equipment gave. */
function unboost(s, x) { const h = x.boost && s.cards[x.boost.to]; if (h) h.mod = [h.mod[0] - x.boost.p, h.mod[1] - x.boost.q]; x.boost = null; }
function boost(s, x, h, b) { unboost(s, x); x.att = h.i; h.mod = [h.mod[0] + b.p, h.mod[1] + b.q]; x.boost = { to: h.i, p: b.p, q: b.q }; }
function clean(c) { Object.assign(c, { tapped: false, counters: {}, mod: [0, 0], att: null, row: null, down: false, face: 0, c: c.o, frozen: false, dmg: 0, tgt: null, fx: null, enter: null, boost: null, aura: false, eot: null, aims: null, x: null, left: null, must: null, fate: null, lent: null, saga: null, half: null, adv: null, kick: null, kind: null, size: null, held: null, back: false, hack: null, base: null, dug: null, slip: null, got: null, plus: null, hush: false, upon: null, door: null, bear: null, eyes: null, may: null, open: null, at: null, out: null }); }
/** Nobody knows where in the shared library these are any more. Whoever placed them is told afterwards. */
function forget(s, l) { s.seats.forEach(x => { if (x.knows) x.knows = x.knows.filter(i => !l.includes(i)); }); }
function put(s, c, to, a) {
  if (c.z === 'battlefield' && c.fate && c.fate.leave && to !== 'battlefield') { to = 'exile'; a = {}; } // unearthed: it's exiled, wherever it was going
  if (c.z === 'stack' && c.dug && to !== 'exile') { to = 'exile'; a = {}; } // cast with flashback or jump-start: it's exiled, whatever happens to it
  const from = c.z; if (from === 'hand' && s.bare) s.bare = s.bare.filter(i => i !== c.i); if (from === 'hand' && to === 'graveyard') { const T = s.turn; T.tossed = T.tossed || {}; T.tossed[c.o] = (T.tossed[c.o] || 0) + 1; } if (from === 'battlefield' && (to === 'graveyard' || a.died)) (s.dead = (s.dead || []).slice(-60)).push(Object.assign({ k: s.nextId++, c: structuredClone(c) }, a.sac ? { sac: true } : {})); // remembered for "when this dies"
  lift(s, c); if (s.shared && to === 'library') forget(s, [c.i]); if (common(s, from) && !common(s, to)) c.o = c.c = a.seat != null ? a.seat : s.by != null ? s.by : c.o; // a shared card belongs to whoever takes it
  if (remains(from) && to !== 'battlefield') Object.values(s.cards).forEach(x => { if (x.held === c.i) x.held = 'free'; }); const kick = from === 'stack' && to === 'battlefield' ? c.kick : null, hack = from === 'stack' && to === 'battlefield' ? c.hack : null, spentX = from === 'stack' && to === 'battlefield' ? c.x : null;
  if (to !== 'battlefield' || from !== 'battlefield') {
    const keepFace = from === 'stack' && to === 'battlefield' ? c.face : 0, keepCtl = from === 'stack' && to === 'battlefield' ? c.c : c.o;
    clean(c); c.face = keepFace; c.c = keepCtl; if (kick) c.kick = kick; if (hack) c.hack = hack; if (spentX) c.x = spentX; if (s.shared && /^(stack|graveyard)$/.test(to)) c.nth = s.nextId++; // cast again, it's a new spell: what was aimed at it before doesn't follow
  }
  // tokens and copies stop existing anywhere but the battlefield (or the stack)
  if (c.token && to !== 'battlefield' && to !== 'stack') { if (to === 'exile') (s.turn.ash = (s.turn.ash || []).slice(-40)).push(c.i); delete s.cards[c.i]; return; }
  if (to === 'battlefield') {
    if (from !== 'battlefield') { c.since = s.clock; c.nth = s.nextId++; } // nth tells a card that left and came back at once from one that stayed
    if (a.seat != null) c.c = a.seat;
    if (from !== 'battlefield' && s.seats[c.c].bot) c.fresh = s.nextId++;
    if (a.face != null) c.face = a.face;
    if (a.tapped) c.tapped = true;
    if (a.down) c.down = true;
    if (a.row != null) c.row = a.row; if (typeof a.at === 'number') c.at = Math.max(0, Math.min(1, a.at));
  }
  if (to === 'exile' && a.down) { c.down = true; c.eyes = a.by != null ? a.by : s.by != null ? s.by : c.o; }
  c.z = to; if (c.cmd && from !== to && (to === 'graveyard' || to === 'exile') && isHuman(s.seats[c.o])) c.back = true; // its owner is asked about the command zone
  const l = listOf(s, c);
  if (to === 'library') { if (a.pos === 'bottom') l.push(c.i); else l.splice(Math.max(0, +a.pos || 0), 0, c.i); }
  else if (a.before && l.indexOf(a.before) !== -1) l.splice(l.indexOf(a.before), 0, c.i);
  else l.push(c.i);
}
function startTurn(s, a) {
  const seat = s.seats[s.turn.seat];
  s.seats.forEach(x => { x.mana = {}; }); drift(s, s.turn.seat);
  seat.battlefield.map(i => s.cards[i]).forEach(c => { if (c.tapped && c.counters.stun) { if (!--c.counters.stun) delete c.counters.stun; } else if (!c.frozen) c.tapped = false; });
  Object.values(s.cards).forEach(c => { if (c.dmg) c.dmg = 0; if (c.fresh) c.fresh = 0; if (c.lent) c.lent = null; if (c.hack) c.hack = c.hack.filter(h => !h.eot); if (c.eot) { c.mod = [c.mod[0] - c.eot[0], c.mod[1] - c.eot[1]]; c.eot = null; } });
  lapse(s); s.clock = (s.clock || 0) + 1; s.combat = null; seat.ups = [seat.ups ? seat.ups[1] : 0, s.clock]; // when their last two turns began
  Object.assign(s.turn, { drew: false, phase: 'upkeep', land: false, fought: false, acted: {}, done: [], seen: {}, casts: {}, drawn: {}, once: [], fires: {}, lored: false, past: [], gained: {}, dry: [], died: 0, raided: {}, tossed: {}, third: {}, thieves: [], over: false, extra: !!a.extra });
  log(s, s.turn.seat, 'Turn ' + s.turn.n + ': ' + seat.name + (a.extra ? ', an extra turn' : ''));
  if (!a.stopAtUpkeep) { s.turn.phase = 'draw'; if (drawStep(s, a.manualDraw)) s.turn.phase = 'main1'; reach(s); }
}
/** Cards that could only be cast from exile for a while: that time is up. */
function lapse(s) {
  Object.values(s.cards).forEach(c => { const m = c.may; if (!m || !m.until) return; if (m.until === 'next' && !m.last) { if (s.turn.seat === m.p) m.last = true; return; } c.may = null; if (m.back && c.z === 'exile') put(s, c, 'library', { pos: 'bottom' }); });
}
/** Lets seat p cast these cards from exile. m: how, as mayOf() in dig.js reads it. */
function allow(s, p, l, m, defs) {
  const set = s.nextId++; l.filter(c => c && s.cards[c.i] && c.z === 'exile').forEach(c => { const d = defs[c.d] || {}, land = /\bLand\b/.test((d.faces ? d.faces[0].type : d.type) || ''); if ((land && !m.play) || (typeof m.max === 'number' && (d.cmc || 0) > m.max)) return; c.may = Object.assign({}, m, { p, set }); });
}
/** What was exiled together: when only one of them could be cast, the others can't be any more. */
function spentOne(s, m) { if (m && m.one) Object.values(s.cards).forEach(c => { if (c.may && c.may.set === m.set) c.may = null; }); }
/** Notes which steps this turn has got to, so each one's triggers happen once. */
function reach(s) { if (s.turn.phase === 'end' && !(s.turn.seen || {}).end) { fates(s, 'end'); reign(s); } const k = PHASES.findIndex(x => x[0] === s.turn.phase); s.turn.seen = s.turn.seen || {}; if (k >= 2) s.turn.seen.draw = true; const glow = k >= 3 && !s.turn.seen.main1; if (k >= 3) s.turn.seen.main1 = true; s.turn.seen[s.turn.phase] = true; if (glow) decay(s); }
/** The monarch's card, at the end of their turn. */
function reign(s) { const p = s.turn.seat; if (!s.started || s.crown !== p || s.seats[p].lost || s.seats[p].kind !== 'deck') return; log(s, p, 'Draws a card as the monarch'); drawCards(s, p, 1); }
/** Rad counters, as the first main phase starts: mill that many, and each nonland card costs 1 life and one counter. */
function decay(s) {
  const p = s.turn.seat, x = s.seats[p], n = x.counters.Rad || 0; if (!n || x.lost || x.kind !== 'deck') return; const l = x.library.slice(0, n).map(i => s.cards[i]), hot = l.filter(c => !isLand(c, (s.defs_ || {})[c.d] || {})).length; l.forEach(c => put(s, c, 'graveyard', {}));
  x.life -= hot; if (n - hot > 0) x.counters.Rad = n - hot; else delete x.counters.Rad; log(s, p, 'Rad: milled ' + l.length + (hot ? ', lost ' + hot + ' life (life ' + x.life + ')' : ''));
}
/** An attacker goes for someone else. Its blockers stay behind, and a computer opponent it now attacks gets to block. */
function swerve(s, c, to) {
  const cb = s.combat, a = c && cb && cb.atk.find(x => x.id === c.i), x = s.seats[to]; if (!a || !x || x.lost || to === cb.seat || a.to === to) return false;
  a.to = to; a.by = []; cb.told = false; cb.turns = (cb.turns || 0) + 1; if (x.bot) cb.step = 'declare'; return true;
}
/** Someone becomes the monarch, or takes the initiative. */
function title(s, p, k) { if (s[k] === p || s.seats[p].lost) return; s[k] = p; log(s, p, k === 'crown' ? 'Became the monarch' : 'Took the initiative'); if (k === 'lead' && isHuman(s.seats[p])) ask(s, p, 'Go into the next room of the Undercity (the initiative)'); }
/** The Ring tempts a player: one more ability, up to four, and a creature to carry it. */
function tempt(s, p, defs) {
  const x = s.seats[p]; x.ring = Math.min(4, (x.ring || 0) + 1); log(s, p, 'The Ring tempts ' + x.name + ' (' + x.ring + ')'); const l = x.battlefield.map(i => s.cards[i]).filter(c => isCreature(c, defs[c.d] || {})); x.bear = false; if (!l.length) return;
  if (l.length === 1) return carryRing(s, p, l[0], defs); if (isHuman(x)) { x.bear = true; return; } carryRing(s, p, l.sort((a, b) => stats(b, defs[b.d]).p - stats(a, defs[a.d]).p)[0], defs);
}
function carryRing(s, p, c, defs) { const x = s.seats[p]; x.bear = false; Object.values(s.cards).forEach(o => { if (o.bear === p) o.bear = null; }); c.bear = p; log(s, p, (face(defs[c.d] || {}, c).name || 'A creature') + ' is the Ring-bearer'); }
/** The turn's draw. On turn one (or always, with manual) it waits for the player to draw. Returns true once it's dealt with. */
function drawStep(s, manual) {
  if (s.turn.drew) return true;
  if (s.skipFirstDraw && !s.turn.extra && s.turn.n === 1 && s.turn.seat === s.first) { s.turn.drew = true; log(s, s.turn.seat, 'No draw: going first'); return true; }
  if (manual || s.turn.n === 1 || (s.shared && !isHuman(s.seats[s.turn.seat]))) return false;
  s.turn.drew = true; drawCards(s, s.turn.seat, 1); return true;
}
/** True while the turn's draw is waiting for the player. */
export const drawWaiting = s => s.started && s.turn.phase === 'draw' && !s.turn.drew;
/** Who really draws when seat p would: Plagiarize gives it to someone else, and each one counts once for a draw. */
function drawer(s, p) { const l = (s.turn.thieves || []).slice(); let q = p, k; while ((k = l.findIndex(x => x.from === q && !s.seats[x.to].lost)) !== -1) q = l.splice(k, 1)[0].to; return q; }
function drawCards(s, p, n) {
  if (s.shared) { // one at a time, noting what was in the graveyard at anyone's third card
    const T = s.turn, got = {}, dry = new Set(); T.drawn = T.drawn || {}; for (let k = 0; k < n; k++) { const q = drawer(s, p); if (!take(s, q, 1)) { dry.add(q); continue; } got[q] = (got[q] || 0) + 1; T.drawn[q] = (T.drawn[q] || 0) + 1; if (T.drawn[q] === 3) (T.third = T.third || {})[q] = s.seats[q].graveyard.map(i => [i, s.cards[i].nth]); }
    Object.entries(got).forEach(([q, m]) => log(s, +q, 'Drew ' + m + (m === 1 ? ' card' : ' cards') + (+q !== p ? ' instead of ' + s.seats[p].name : ''))); dry.forEach(q => { log(s, q, 'Tried to draw from an empty library'); s.seats[q].dry = true; }); return;
  }
  const got = take(s, p, n); s.turn.drawn = s.turn.drawn || {}; s.turn.drawn[p] = (s.turn.drawn[p] || 0) + got;
  if (got) log(s, p, 'Drew ' + got + (got === 1 ? ' card' : ' cards'));
  if (got < n) { log(s, p, 'Tried to draw from an empty library'); if (s.shared) s.seats[p].dry = true; }
}
const landsIn = (s, p, defs) => s.seats[p].hand.filter(i => isLand(s.cards[i], defs[s.cards[i].d] || {})).length;
/** With a shared deck, a hand with fewer than two lands or fewer than two spells goes back for free, until you've paid for a mulligan. */
export function freeHand(s, p, defs) { const n = landsIn(s, p, defs); return !!s.shared && !s.seats[p].mulls && (n < 2 || s.seats[p].hand.length - n < 2); }
/** Stands in for a card that no longer exists, such as a token that died, while its trigger happens. */
const ghost = (a, p) => ({ i: a.id, d: a.d2, o: p, c: p, z: 'gone', face: a.face || 0, down: false, counters: {}, mod: [0, 0] });
/** Destroyed, exiled or killed in combat. An opponent's commander goes back to its command zone. */
function perish(s, c, to, sac) { put(s, c, c.cmd && s.seats[c.o].bot ? 'command' : to || 'graveyard', { died: !to || to === 'graveyard', sac: !!sac }); }
/** Tokens that were only made for a while: exiled when combat ends, or sacrificed at the next end step. */
function fates(s, when) { Object.values(s.cards).forEach(c => { if (c.fate && c.z === 'phased' && (when === 'end' || c.fate.at === when)) { c.fate = c.fate.leave ? Object.assign({}, c.fate, { at: null }) : null; return; } if (c.fate && !c.fate.at) return; if (!c.fate || c.z !== 'battlefield' || (when !== 'end' && c.fate.at !== when)) return; if (c.fate.do === 'sac') perish(s, c, null, true); else put(s, c, 'exile', {}); }); }
/** Makes tokens, as many as other cards say there should be. o: { tapped, atk: attacking, at: whom, face, haste, fate }. Gives the new cards. */
function mint(s, p, src, def, n, o, defs) {
  const out = [], cb = s.combat, mine = cb && src && cb.atk.find(x => x.id === src.i), to = o.at != null ? o.at : mine ? mine.to : cb && cb.atk.length ? cb.atk[0].to : null; minted(s, defs, p, def, Math.min(20, n)).forEach(([d, k]) => { for (let j = 0; j < Math.min(40, k); j++) {
    const c = make(s, d, p, 'battlefield'); c.token = true; c.since = o.haste ? -1 : s.clock; c.fresh = s.nextId++; c.tapped = !!(o.tapped || o.atk); if (d === def) c.face = o.face || 0; if (o.fate) c.fate = o.fate; if (o.size && d === def) c.size = o.size; s.seats[p].battlefield.push(c.i); out.push(c);
    if (o.atk && cb && cb.seat === p && to != null) cb.atk.push({ id: c.i, to, by: [] });
  } }); return out;
}
/** What a player could sacrifice for "a nonland permanent" and the like, as cards. */
export function offered(s, p, what, defs) { const on = reading(what); return on ? s.seats[p].battlefield.map(i => s.cards[i]).filter(c => fits(on, facts(s, c, defs[c.d]))) : []; }
/** "Two lands", "a creature". */
export const amount = (n, what) => { const [w, ...r] = what.split(' or '), s_ = x => (n === 1 ? x : x + 's'); return (n === 1 ? (/^[aeiou]/.test(what) ? 'an ' : 'a ') : n + ' ') + [w, ...r].map(s_).join(' or '); };
/** A player has to sacrifice something. People choose for themselves (seat.owe); the computer gives up what it will miss least. */
function demand(s, p, n, what, by, defs, nm) {
  const x = s.seats[p], why = by ? ' (' + by + ')' : '', l = offered(s, p, what, defs); if (x.lost) return; if (!l.length) return log(s, p, 'Has no ' + what + ' to sacrifice' + why); if (isHuman(x)) { (x.owe = x.owe || []).push({ k: s.nextId++, n: Math.min(n, l.length), what, by }); return; }
  const v = c => { const d = defs[c.d] || {}, q = stats(c, d); return (c.token ? 0 : isLand(c, d) ? 3.5 : 1 + (d.cmc || 0)) + (c.cmd ? 5 : 0) + (isCreature(c, d) ? (q.p + q.q) / 10 : 0); }, out = l.sort((a, b) => v(a) - v(b)).slice(0, n), names = out.map(nm).join(', ');
  out.forEach(c => { if (s.cards[c.i]) perish(s, c, null, true); }); log(s, p, 'Sacrificed ' + names + why);
}
/** Counts something for a spell: { field | grave: with on, hand, best, or of: a card whose power it is }. */
export function tally(s, p, w, defs, src) {
  if (w.war) return s.combat ? s.combat.atk.length : 0; if (w.fell) return +s.turn.died || 0; if (w.paid) return src && src.kick && src.kick[w.paid] || 0;
  if (w.own || w.ctr) return src && src.z === 'battlefield' ? (w.own ? stats(src, defs[src.d]).p : src.counters[w.ctr === true ? '+1/+1' : w.ctr] || 0) : w.last ? (w.own ? w.last.p : w.last.n) : 0; if (w.rivals) return s.seats.filter((x, k) => k !== p && !x.lost).length; if (w.fought) return s.combat ? new Set(s.combat.atk.map(x => x.to)).size : 0;
  if (w.namesake) { const n = src && (defs[src.d] || {}).name; return new Set(s.seats.flatMap(x => x.graveyard).filter(i => n && (defs[s.cards[i].d] || {}).name === n)).size; }
  if (w.is != null) return w.is; if (w.hand) return s.seats[p].hand.length; if (w.of) return s.cards[w.of] ? stats(s.cards[w.of], defs[s.cards[w.of].d]).p : 0;
  const all = (w.grave ? s.seats[p].graveyard : s.seats.flatMap(x => x.battlefield)).map(i => s.cards[i]); if (w.best) return Math.max(0, ...all.filter(c => c.c === p && isCreature(c, defs[c.d])).map(c => stats(c, defs[c.d]).p));
  return all.filter(c => (w.grave || ((!w.on.mine || c.c === p) && (!w.on.foe || c.c !== p))) && fits(w.on, facts(s, c, defs[c.d]))).length;
}
/* ---------- choices in the middle of a spell or ability ---------- */
/** Whether something still is what was aimed at: in the same place, and the same object. */
const same = (s, x) => !!s.cards[x.i] && s.cards[x.i].z === x.z && (x.nth == null || s.cards[x.i].nth === x.nth);
/** Does the effects in order. When one needs a choice the rest waits in s.todo, for the 'decide' action. True once everything is done. */
function run(s, p, src, fx, defs, nm, spell) {
  for (let k = 0; k < fx.length; k++) {
    if (/^(connive|explore)$/.test(fx[k].k)) { // taken apart into the steps it's made of
      const f = fx[k], n = f.count ? (f.count.ex ? src.x || 0 : tally(s, p, f.count, defs, src)) : f.n, l = f.on ? s.seats[p].battlefield.filter(i => isCreature(s.cards[i], defs[s.cards[i].d] || {}) && fits(f.on, facts(s, s.cards[i], defs[s.cards[i].d] || {}))) : [f.tgt]; if (!n) log(s, p, nm(src) + ': ' + f.k + 's 0 times, so nothing happens');
      fx = fx.slice(0, k).concat(l.flatMap(i => venture(s, p, { k: f.k, n, tgt: i }, defs)), fx.slice(k + 1)); k--; continue;
    }
    if (fx[k].k !== 'ask') { effect(s, p, src, fx[k], defs, nm); continue; } const q = pose(s, p, src, fx[k], defs, nm); if (!q) continue; s.todo = Object.assign({ k: s.nextId++, p, seat: p, i: src.i, d: src.d, face: src.face || 0, spell: !!spell, rest: fx.slice(k + 1) }, q); return false; } return true;
}
const BASICS = Object.keys(TAPS);
/** What a player is asked, or null when there's nothing to choose. */
function pose(s, p, src, f, defs, nm) {
  const x = s.seats[p], what = f.what;
  if (what === 'dig') { // the top of someone's library, for this player's eyes only
    const q = s.seats[f.to]; if (!q || q.lost) return null; const ids = q.library.slice(0, f.n); if (!ids.length) { log(s, p, nm(src) + ': ' + q.name + '\u2019s library is empty'); return null; }
    const t = { what, ids, foe: f.to, back: f.rest || 'top' }; if (f.pick) t.pick = Object.assign({}, f.pick, { n: Math.min(f.pick.n, ids.length) }); if (f.say) t.say = f.say; if (f.may) t.may = f.may; if (x.bot) { dug(s, Object.assign({ p }, t), settled(t, s, defs), defs, nm, src); return null; } return t;
  }
  if (what === 'order' || what === 'tell') { const ids = x.library.slice(0, f.n); return ids.length ? { what, ids } : null; }
  if (what === 'sift' && f.who_ != null) { const q = f.who_, i = s.seats[q].library[0]; if (!i) return null; const t = { what, ids: [i], to: f.to, p: q }; if (!s.seats[q].bot || s.shared) return t; const ok = wanted(s, q, i, defs); decided(s, t, ok ? { ids: [i] } : { ids: [], off: [i] }, defs, nm, src); return null; }
  if (what === 'trek') return trek(s, src, f, defs, nm);
  if (what === 'sift') { const ids = x.library.slice(0, f.n); return ids.length ? { what, ids, to: f.to } : null; }
  if (what === 'wake') { const l = x.battlefield.filter(i => s.cards[i].tapped && isLand(s.cards[i], defs[s.cards[i].d] || {})); if (l.length > f.n) return { what, ids: l, n: f.n }; l.forEach(i => { s.cards[i].tapped = false; }); if (l.length) log(s, p, nm(src) + ': untapped ' + l.length + (l.length === 1 ? ' land' : ' lands')); return null; }
  if (what === 'home') { const l = x.battlefield.filter(i => isLand(s.cards[i], defs[s.cards[i].d] || {})); if (l.length > 1) return { what, ids: l }; l.forEach(i => { log(s, p, nm(src) + ': ' + nm(s.cards[i]) + ' went back to hand'); put(s, s.cards[i], 'hand', {}); }); return null; }
  if (what === 'pluck' || what === 'peek') { // another player's hand, shown to everyone
    const q = s.seats[f.to]; if (!q || q.lost) return null; if (what === 'pluck') bared(s, f.to, nm); const ids = q.hand.slice(), ok = what === 'pluck' ? ids.filter(i => /Instant|Sorcery/.test((defs[s.cards[i].d] || {}).type || '')) : []; return !ids.length || f.to === p || (x.bot && !ok.length) ? null : { what, ids, ok, foe: f.to };
  }
  if (what === 'toss' && f.unless === 'five') { const v = new Set(x.graveyard.map(i => (defs[s.cards[i].d] || {}).cmc || 0)); if (v.size >= 5) { log(s, p, nm(src) + ': ' + v.size + ' mana values in the graveyard, so nothing is discarded'); return null; } }
  if (what === 'toss' && f.to != null) { const q = s.seats[f.to]; if (!q || q.lost) return null; const n = Math.min(f.n, q.hand.length), t = Object.assign({ what, n, p: f.to }, f.of ? { at: f.of.i, nth: f.of.nth } : {}); if (!n) return null; if (!q.bot || s.shared) return t; decided(s, t, { ids: shed(s, f.to, n, defs, !!f.of) }, defs, nm, src); return null; }
  if (what === 'name' && f.to != null) return s.seats[f.to].lost ? null : { what, foe: f.to };
  if (what === 'toss' && f.raid && (s.turn.raided || {})[p]) { log(s, p, nm(src) + ': attacked this turn, so nothing is discarded'); return null; }
  if (what === 'back' || what === 'toss') { const n = Math.min(f.n, x.hand.length); return n ? { what, n } : null; } if (what === 'name') return { what };
  if (what === 'drop') { const q = s.seats[f.to]; return q && !q.lost && q.hand.some(i => mayDrop(s, defs, s.cards[i])) ? { what, p: f.to } : null; }
  const t = s.cards[f.tgt], y = t && /^(battlefield|stack)$/.test(t.z) && !t.down ? face(defs[t.d], t) : null, words = y ? BASICS.filter(w => new RegExp('\\b' + w + 's?\\b').test(y.type + ' ' + y.text)) : []; if (!words.length) { if (t) log(s, p, nm(src) + ': no land type to change on ' + nm(t)); return null; } return { what, at: t.i, words, eot: !!f.eot };
}
/** Something happened that other cards watch for. The card is remembered as it was. */
function deed(s, w, of, more) { const c = s.cards[of.i], on = c && c.z === 'battlefield' && c.nth === of.nth ? c : ((s.dead || []).filter(x => x.c.i === of.i).pop() || {}).c || c; if (on) (s.deeds = (s.deeds || []).slice(-30)).push(Object.assign({ k: s.nextId++, w, c: structuredClone(on) }, more)); }
/** Puts +1/+1 counters on a creature that connived or explored, if it's still there. */
function grown(s, p, of, n, defs, nm) { const c = s.cards[of.i]; if (n && c && c.z === 'battlefield' && c.nth === of.nth) effect(s, p, c, { k: 'count', name: '+1/+1', n, tgt: of.i }, defs, nm); }
/** A creature explores: a land goes to hand, and anything else makes it bigger and may go to the graveyard. */
function trek(s, src, f, defs, nm) {
  const q = f.to, x = s.seats[q], i = x.library[0], c = i && s.cards[i], who = s.cards[f.of.i] ? nm(s.cards[f.of.i]) : nm(src); if (x.lost) return null;
  if (!c) { log(s, q, who + ' explored an empty library'); grown(s, q, f.of, 1, defs, nm); deed(s, 'explore', f.of); return null; } const land = landCard(c, defs); log(s, q, who + ' explored: ' + nm(c) + (land ? ', to hand' : ''));
  if (land) { put(s, c, 'hand', { seat: q }); deed(s, 'explore', f.of, { land: true }); return null; } grown(s, q, f.of, 1, defs, nm);
  const t = { what: 'trek', ids: [i], p: q, at: f.of.i, nth: f.of.nth }; if (!x.bot || s.shared) return t; decided(s, t, { ids: wanted(s, q, i, defs) ? [i] : [] }, defs, nm, src); return null;
}
const mayDrop = (s, defs, c) => { const t = String((defs[c.d] || {}).type || ''); return /\b(Artifact|Creature|Enchantment|Land)\b/.test(t) && (!/\bAura\b/.test(t) || s.seats.some(x => x.battlefield.some(i => isCreature(s.cards[i], defs[s.cards[i].d] || {})))); };
/** A player's hand is shown to everyone. s.bare: the cards that have been seen, for as long as they stay there. */
function bared(s, p, nm) { const l = s.seats[p].hand; s.bare = [...new Set((s.bare || []).concat(l))]; log(s, p, l.length ? 'Showed their hand: ' + l.map(i => nm(s.cards[i])).join(', ') : 'Showed an empty hand'); }
/** The cards someone looked at go where they said. a: lists of ids, by where they go (see SPOTS), and may: true to be able to cast what was exiled. */
function dug(s, t, a, defs, nm, src) {
  const p = t.p, q = s.seats[t.foe], l = SPOTS.map(z => (Array.isArray(a[z]) ? a[z] : [])), all = l.flat(); if (!q || all.length !== t.ids.length || new Set(all).size !== all.length || !all.every(i => t.ids.includes(i) && q.library.includes(i))) return false;
  if (t.pick && !a.free) { const n = (a[t.pick.to] || []).length; if (n > t.pick.n || (n < t.pick.n && !t.pick.may)) return false; }
  const at = Object.fromEntries(SPOTS.map((z, k) => [z, l[k].map(i => s.cards[i])])), some = (z, to) => at[z].length && (/^(top|bottom|hand|veil)$/.test(z) ? at[z].length : at[z].map(nm).join(', ')) + ' ' + to, who = t.foe === p ? 'their own' : q.name + '\u2019s';
  log(s, p, (src.d ? nm(src) + ': l' : 'L') + 'ooked at the top ' + (all.length === 1 ? 'card' : all.length + ' cards') + ' of ' + who + ' library: ' + [some('top', 'back on top'), some('bottom', 'on the bottom'), some('hand', 'to hand'), some('graveyard', 'to the graveyard'), some('exile', 'exiled'), some('veil', 'exiled face down'), some('battlefield', 'onto the battlefield')].filter(Boolean).join(', '));
  shuffle(s, at.bottom); at.bottom.forEach(c => put(s, c, 'library', { pos: 'bottom' })); at.top.slice().reverse().forEach(c => put(s, c, 'library', { pos: 0 })); forget(s, all);
  at.hand.forEach(c => put(s, c, 'hand', { seat: p })); at.graveyard.forEach(c => put(s, c, 'graveyard', {})); at.exile.forEach(c => put(s, c, 'exile', {})); at.veil.forEach(c => put(s, c, 'exile', { down: true, by: p })); at.battlefield.forEach(c => put(s, c, 'battlefield', { seat: p }));
  const m = t.may || (a.may ? { play: true, any: true, until: null } : null); if (m) allow(s, p, at.exile.concat(at.veil), m, defs); return true;
}
/** A choice was made: does it, or gives false when it isn't one that was offered. */
function decided(s, t, a, defs, nm, src) {
  const p = t.p, x = s.seats[p], L = x.library, ids = a.ids || [], one = new Set(ids).size === ids.length, by = nm(src) + ': ', from = l => one && ids.every(i => l.includes(i)), saw = l => { x.knows = [...new Set((x.knows || []).concat(l))].filter(i => s.cards[i] && s.cards[i].z === 'library'); }, some = n => n + (n === 1 ? ' card' : ' cards');
  if (t.what === 'dig') return dug(s, t, a, defs, nm, src);
  if (t.what === 'order') { if (!from(t.ids) || ids.length !== t.ids.length) return false; L.splice(0, ids.length, ...ids); forget(s, ids); saw(ids); log(s, p, by + 'looked at the top ' + some(ids.length) + ' and put ' + (ids.length === 1 ? 'it' : 'them') + ' back'); return true; }
  if (t.what === 'tell') { if (!from(t.ids) || ids.length !== t.ids.length) return false; put(s, s.cards[ids[0]], 'hand', { seat: p }); if (ids[2]) put(s, s.cards[ids[2]], 'library', { pos: 'bottom' }); forget(s, ids); saw(ids.slice(1)); log(s, p, by + ['1 to hand', '1 on top', '1 on the bottom'].slice(0, ids.length).join(', ')); return true; }
  if (t.what === 'back') { if (!from(x.hand) || ids.length !== t.n) return false; ids.slice().reverse().forEach(i => put(s, s.cards[i], 'library', { pos: 0 })); saw(ids); log(s, p, by + 'put ' + some(ids.length) + ' on top of the library'); return true; }
  if (t.what === 'toss') { if (!from(x.hand) || ids.length !== t.n) return false; const l = ids.map(i => s.cards[i]); const up = t.at ? l.filter(c => !landCard(c, defs)).length : 0; log(s, p, 'Discarded ' + l.map(nm).join(', ')); l.forEach(c => put(s, c, 'graveyard', {})); grown(s, p, { i: t.at, nth: t.nth }, up, defs, nm); return true; }
  if (t.what === 'trek') { if (ids.length > 1 || (ids.length && ids[0] !== t.ids[0]) || L[0] !== t.ids[0]) return false; if (ids.length) { saw(ids); log(s, p, 'Left ' + nm(s.cards[ids[0]]) + ' on top'); } else { log(s, p, 'Put ' + nm(s.cards[t.ids[0]]) + ' into the graveyard'); put(s, s.cards[t.ids[0]], 'graveyard', {}); } deed(s, 'explore', { i: t.at, nth: t.nth }); return true; }
  if (t.what === 'sift') { // ids: what stays on top, in order. off: the rest
    const off = a.off || [], all = ids.concat(off), low = t.to === 'bottom'; if (!Array.isArray(off) || all.length !== t.ids.length || new Set(all).size !== all.length || !all.every(i => t.ids.includes(i))) return false; off.forEach(i => put(s, s.cards[i], low ? 'library' : 'graveyard', { pos: 'bottom' })); L.splice(0, ids.length, ...ids); forget(s, ids); saw(low ? all : ids);
    log(s, p, by + (low ? 'scried ' : 'surveilled ') + all.length + ': ' + [ids.length && ids.length + ' on top', off.length && (low ? off.length + ' on the bottom' : off.map(i => nm(s.cards[i])).join(', ') + ' to the graveyard')].filter(Boolean).join(', ')); return true;
  }
  if (t.what === 'wake') { if (!from(t.ids) || ids.length > t.n) return false; ids.forEach(i => { s.cards[i].tapped = false; }); log(s, p, by + 'untapped ' + ids.length + (ids.length === 1 ? ' land' : ' lands')); return true; }
  if (t.what === 'home') { if (ids.length !== 1 || !from(t.ids) || !x.battlefield.includes(ids[0])) return false; log(s, p, by + nm(s.cards[ids[0]]) + ' went back to hand'); put(s, s.cards[ids[0]], 'hand', {}); return true; }
  if (t.what === 'peek') return true;
  if (t.what === 'pluck') { if (ids.length !== (t.ok.length ? 1 : 0) || !from(t.ok)) return false; ids.forEach(i => { log(s, t.foe, 'Discarded ' + nm(s.cards[i])); put(s, s.cards[i], 'graveyard', {}); }); return true; }
  if (t.what === 'name' && t.foe != null) {
    const word = String(a.name || ''); if (!Object.values(s.cards).some(c => { const d = defs[c.d] || {}; return d.name === word && !c.token && !/\bLand\b/.test(d.type || ''); })) return false; log(s, p, by + 'named ' + word); bared(s, t.foe, nm);
    const l = s.seats[t.foe].hand.map(i => s.cards[i]).filter(c => (defs[c.d] || {}).name === word); log(s, t.foe, l.length ? 'Discarded ' + l.map(nm).join(', ') : 'Has no ' + word); l.forEach(c => put(s, c, 'graveyard', {})); return true;
  }
  if (t.what === 'name') {
    const said_ = String(a.name || ''); if (!Object.values(s.cards).some(c => (defs[c.d] || {}).name === said_)) return false; const c = s.cards[L[0]], hit = !!c && (defs[c.d] || {}).name === said_; log(s, p, by + 'named ' + said_); if (c) { const n = nm(c); put(s, c, 'graveyard', {}); log(s, p, 'Milled ' + n + (hit ? ': right' : '')); } drawCards(s, p, hit ? 2 : 1); return true;
  }
  if (t.what === 'drop') {
    if (!ids.length) { log(s, p, by + 'put nothing onto the battlefield'); return true; } const c = s.cards[ids[0]], h = s.cards[a.host], aura = c && /\bAura\b/.test((defs[c.d] || {}).type || ''); if (ids.length > 1 || !from(x.hand) || !mayDrop(s, defs, c) || (aura && !(h && h.z === 'battlefield' && isCreature(h, defs[h.d] || {})))) return false;
    put(s, c, 'battlefield', { seat: p }); if (aura) { c.aura = true; boost(s, c, h, { p: 0, q: 0 }); } log(s, p, by + 'put ' + nm(c) + ' onto the battlefield' + (aura ? ', on ' + nm(h) : '')); return true;
  }
  if (t.what === 'word') { const [w, to] = a.w || [], c = s.cards[t.at]; if (!t.words.includes(w) || !BASICS.includes(to) || to === w) return false; if (c) { c.hack = (c.hack || []).concat({ w: [w, to], eot: t.eot }); log(s, p, by + w + ' became ' + to + ' on ' + nm(c) + (t.eot ? ' until end of turn' : '')); } return true; }
  return false;
}
/** A spell that has done everything it says leaves the stack. */
function through(s, by, c, defs, nm) { log(s, by, nm(c) + ' resolved'); if (s.cards[c.i] && c.z === 'stack') spent(s, c, defs); }
/** What a spell was pointed at, in words. */
const aimNames = (s, aims, nm) => aims.map(a => (a.p != null ? s.seats[a.p].name : s.cards[a.i] ? nm(s.cards[a.i]) : '')).filter(Boolean).join(', ');
/** A player's spell or ability doing what it says. Powers are looked at first, since the creature may be about to leave. */
function carry(s, p, c, a, defs, nm, spell) {
  if (a.aims && a.aims.length && a.aims.every(x => (x.p != null ? s.seats[x.p].lost : !same(s, x)))) { log(s, p, nm(c) + ' does nothing: ' + (a.aims.length > 1 ? 'its targets are' : 'its target is') + ' gone'); return false; }
  const l = (a.fx || []).map(f => (f.count && f.count.of ? Object.assign({}, f, { count: Object.assign({}, f.count, { is: tally(s, p, f.count, defs) }) }) : f)).map(f => { // with several targets, those that are gone are left out
    if (!s.shared || !a.aims) return f; const lost = i => a.aims.some(x => x.i === i && !same(s, x)); if (f.ids) return Object.assign({}, f, { ids: f.ids.filter(i => !lost(i)), any: f.ids.length > 0 }); return f.tgt && lost(f.tgt) ? null : f;
  }).filter(Boolean); run(s, p, c, l, defs, nm, spell);
  if (a.left && a.left.length) ask(s, p, a.left.join('. ') + ' (' + nm(c) + ')'); return true;
}
const sturdy = (c, defs) => has(c, defs[c.d], 'indestructible');
function wound(s, c, n, defs, to) { const k = !isCreature(c, defs[c.d]) && ['loyalty', 'defense'].find(x => c.counters[x]); if (k) { c.counters[k] = Math.max(0, c.counters[k] - n); if (c.counters[k]) return false; delete c.counters[k]; perish(s, c, to); return true; } c.dmg = (c.dmg || 0) + n; const q = stats(c, defs[c.d]).q; if (c.dmg >= q && !sturdy(c, defs)) { perish(s, c, to); return true; } return false; }
/** What fits() needs to know about a card. */
const ALSO = /is the chosen type in addition/i;
export const facts = (s, c, def) => { const f = face(def || {}, c), x = stats(c, def || {}), l = String(f.type || '').split(' // '), type = l.length > 1 && !/Instant|Sorcery/.test(l[0]) ? l[0] : f.type || ''; return { every: !c.down && (has(c, def || {}, 'changeling') || (!!s.seats[c.c].hive && c.z === 'battlefield' && /Creature/.test(type))), type: c.down ? 'Creature' : type + (c.kind && ALSO.test(f.text || '') ? ' ' + c.kind : ''), cost: c.down || /^devoid\b/im.test(f.text || '') ? '' : f.cost || (/^Token/.test(type) ? String((def || {}).colors || '') : ''), cmc: (def || {}).cmc || 0, p: x.p, q: x.q, fly: has(c, def || {}, 'flying'), tapped: c.tapped, token: c.token, fighting: !!s.combat && s.combat.atk.some(a => a.id === c.i || a.by.includes(c.i)) }; };
/** Every card a board wipe from this seat would hit. */
export function wiped(s, p, fx, defs) {
  return s.seats.flatMap(x => x.battlefield).map(i => s.cards[i]).filter(c => (!fx.on.foe || c.c !== p) && fits(fx.on, facts(s, c, defs[c.d])) && (fx.by === 'dmg' || fx.by === 'shrink' ? isCreature(c, defs[c.d]) && stats(c, defs[c.d]).q - (c.dmg || 0) <= fx.n : true) && (fx.by === 'exile' || fx.by === 'bounce' || fx.by === 'shrink' || !sturdy(c, defs)));
}
function pay(s, a) { const p = a.seat != null ? a.seat : s.turn.seat, m = s.seats[p].mana; (a.tap || []).forEach(i => { const c = s.cards[i]; if (c && c.z === 'battlefield' && c.c === p) c.tapped = true; }); Object.entries(a.mana || {}).forEach(([k, n]) => { if (m[k]) { m[k] -= n; if (!(m[k] > 0)) delete m[k]; } }); if (a.hurt > 0) { s.seats[p].life -= a.hurt; log(s, p, 'Took ' + a.hurt + ' from tapping lands (life ' + s.seats[p].life + ')'); } (a.use || []).forEach(i => { if (s.cards[i]) perish(s, s.cards[i], null, true); }); }
/** Something a player has to do by hand; the table shows it to them. */
function ask(s, p, text) { log(s, p, text); s.log[s.log.length - 1].seq = s.nextId++; }
/** One effect of a card. bot.js picks targets for opponents; spells.js reads what a player's card does. */
function effect(s, p, src, fx, defs, nm) {
  s.by = p;
  const me = s.seats[p], say = t => log(s, p, nm(src) + ': ' + t), t = fx.tgt && s.cards[fx.tgt], foes = () => s.seats.map((x, k) => k).filter(k => !s.seats[k].lost && (fx.to == null ? k !== p || !!fx.all : k === fx.to)); if (fx.count) { const v = tally(s, p, fx.count, defs, src); fx = Object.assign({}, fx); [...fx.count.f].forEach(k => { fx[k] = fx.count.neg ? -v : v; }); if (!v) return; }
  const crew = k => s.seats[k].battlefield.map(i => s.cards[i]).filter(c => isCreature(c, defs[c.d]));
  if (fx.k === 'tuck') { // onto a library, or under it
    if (!t || !/^(battlefield|graveyard|stack)$/.test(t.z)) return say('nothing happens, its target is gone'); const n = nm(t); put(s, t, t.cmd && s.seats[t.o].bot ? 'command' : 'library', { pos: fx.pos === 'bottom' ? 'bottom' : 0 }); if (s.shared) s.seats.forEach(x => { x.knows = (x.knows || []).concat(t.i); }); return say(n + ' went ' + (fx.pos === 'bottom' ? 'to the bottom' : 'on top') + ' of the library');
  }
  if (fx.k === 'renew') { // everyone starts again from a fresh library
    const l = s.seats.map((x, k) => k).filter(k => s.seats[k].kind === 'deck' && !s.seats[k].lost); l.forEach(k => { const x = s.seats[k]; x.hand.concat(x.graveyard).forEach(i => put(s, s.cards[i], 'library', {})); }); l.forEach(k => shuffle(s, s.seats[k].library)); say('hands and graveyards shuffled into the library'); return l.forEach(k => drawCards(s, k, fx.n));
  }
  if (fx.when === 'faerie' && !s.seats[p].battlefield.some(i => /Faerie/.test(face(defs[s.cards[i].d], s.cards[i]).type || ''))) return say('no Faerie, so no card');
  if (fx.k === 'snack') { if (src.z !== 'graveyard' || src.nth !== fx.nth) return say('it isn\u2019t in the graveyard any more'); put(s, src, 'battlefield', { seat: p, tapped: true }); return say('came back tapped'); }
  if (fx.k === 'heap') { const l = fx.ids.map(i => s.cards[i]).filter(c => c && c.z === 'graveyard'); l.slice().reverse().forEach(c => put(s, c, 'library', { pos: 0 })); s.seats.forEach(x => { x.knows = (x.knows || []).concat(l.map(c => c.i)); }); return say(l.length ? l.map(nm).join(', ') + ' went on top of the library' : 'nothing went on top of the library'); }
  if (fx.k === 'mix') { if (!fx.ids.length && !fx.any) return; const l = fx.ids.map(i => s.cards[i]).filter(c => c && c.z === 'graveyard'), n = l.map(nm).join(', '); l.forEach(c => put(s, c, 'library', {})); shuffle(s, me.library); return say((n || 'nothing') + ' shuffled into the library'); }
  if (fx.k === 'spiral') { const l = me.graveyard.map(i => s.cards[i]); l.forEach(c => put(s, c, 'library', {})); shuffle(s, me.library); const m = me.library.slice(0, l.length).map(i => s.cards[i]); m.forEach(c => put(s, c, 'graveyard', {})); return say(l.length + (l.length === 1 ? ' card' : ' cards') + ' shuffled into the library, and as many milled'); }
  if (fx.k === 'dream') { const n = (s.turn.tossed || {})[fx.to] || 0; if (!n) return say(s.seats[fx.to].name + ' hasn\u2019t discarded this turn'); return drawCards(s, p, n); }
  if (fx.k === 'thief') { (s.turn.thieves = s.turn.thieves || []).push({ from: fx.to, to: p }); return say(s.seats[fx.to].name + '\u2019s draws go to ' + me.name + ' until end of turn'); }
  if (fx.k === 'pulse') { if (src.z !== 'stack' || src.dug || !foes().some(k => s.seats[k].hand.length > me.hand.length)) return; put(s, src, 'hand', { seat: p }); return say('came back to hand'); }
  if (fx.k === 'endTurn') { // nothing on the stack happens, this spell included
    if (s.turn.seat !== p) return; s.stack.slice().forEach(i => put(s, s.cards[i], 'exile', {})); s.hung = []; s.trig = []; s.combat = null; s.turn.phase = 'end'; s.turn.seen = Object.assign({}, s.turn.seen, { end: true }); s.turn.over = true; return say('the turn ends');
  }
  if (fx.k === 'again') { (s.extra = s.extra || []).push(p); return say('takes an extra turn after this one'); }
  if (fx.k === 'salvage') { const l = me.graveyard.map(i => s.cards[i]).filter(c => isCreature(c, defs[c.d] || {})); if (!l.length) return say('no creature to return'); const c = l[Math.floor(rnd(s) * l.length)], n = nm(c); put(s, c, 'hand', { seat: p }); return say(n + ' came back to hand'); }
  if (/^(counter|kill|exile|bounce|dmg|shrink)$/.test(fx.k)) {
    if (!t || (t.z !== (fx.k === 'counter' ? 'stack' : 'battlefield') && !(fx.pile && t.z === 'graveyard') && !((isHuman(me) || s.shared) && /^(exile|bounce)$/.test(fx.k) && t.z === 'stack'))) return say('nothing happens, its target is gone');
    const n = nm(t), d = defs[t.d];
    if (fx.k === 'counter' && (fx.exile || t.dug)) { perish(s, t, 'exile'); return say(n + ' was countered and exiled'); } if (fx.k === 'counter') { if (fx.top) put(s, t, t.cmd && s.seats[t.o].bot ? 'command' : 'library', { pos: 0 }); else perish(s, t); if (fx.top && s.shared) s.seats.forEach(x => { x.knows = (x.knows || []).concat(t.i); }); return say(n + ' was countered' + (fx.top ? ' and went on top of the library' : '')); } if (fx.k === 'bounce') { put(s, t, t.cmd && s.seats[t.o].bot ? 'command' : 'hand', {}); return say(n + ' went back to hand'); } if (fx.k === 'exile' && fx.hold) { if (src.z !== 'battlefield') return say('nothing happens, it already left'); const i = t.i; perish(s, t, 'exile'); if (s.cards[i] && s.cards[i].z === 'exile') s.cards[i].held = src.i; return say(n + ' is exiled until it leaves'); } if (fx.k === 'exile') { perish(s, t, 'exile'); return say(n + ' was exiled'); }
    if (fx.k === 'dmg') { s.way = s.way || { dmg: 0, lost: 0 }; s.way.dmg += fx.n; const dead = wound(s, t, fx.n, defs); say(fx.n + ' damage to ' + n + (dead ? ', which died' : '')); return drink(s, src, fx.n, defs); }
    if (fx.k === 'shrink') { if (stats(t, d).q <= fx.n) { perish(s, t); return say(n + ' died'); } t.mod = [t.mod[0] - fx.n, t.mod[1] - fx.n]; t.eot = [(t.eot || [0, 0])[0] - fx.n, (t.eot || [0, 0])[1] - fx.n]; return say(n + ' gets -' + fx.n + '/-' + fx.n); }
    if (sturdy(t, defs)) return say(n + ' is indestructible'); perish(s, t); return say(n + ' was destroyed');
  }
  if (fx.k === 'wipe') { const l = wiped(s, p, fx, defs), n = l.length; if (fx.by === 'dmg') { s.way = s.way || { dmg: 0, lost: 0 }; s.way.dmg += fx.n * s.seats.flatMap(x => x.battlefield).map(i => s.cards[i]).filter(c => isCreature(c, defs[c.d]) && (!fx.on.foe || c.c !== p) && fits(fx.on, facts(s, c, defs[c.d]))).length; } if (fx.by === 'dmg' || fx.by === 'shrink') s.seats.flatMap(x => x.battlefield).map(i => s.cards[i]).filter(c => !l.includes(c) && isCreature(c, defs[c.d]) && (!fx.on.foe || c.c !== p) && fits(fx.on, facts(s, c, defs[c.d]))).forEach(c => { if (fx.by === 'dmg') c.dmg = (c.dmg || 0) + fx.n; else ebb(c, -fx.n, -fx.n); }); l.forEach(c => { if (s.cards[c.i]) { if (fx.by === 'bounce') put(s, c, c.cmd && s.seats[c.o].bot ? 'command' : 'hand', {}); else perish(s, c, fx.by === 'exile' ? 'exile' : 'graveyard'); } }); return say(n + (n === 1 ? ' permanent is' : ' permanents are') + ' gone'); }
  if (fx.k === 'title') return title(s, fx.to == null ? p : fx.to, fx.what); if (fx.k === 'tempt') return tempt(s, p, defs);
  if (fx.k === 'mark') return foes().forEach(k => { const o = s.seats[k].counters; o[fx.name] = (o[fx.name] || 0) + fx.n; log(s, k, fx.name + ': ' + o[fx.name]); });
  if (fx.k === 'gain' && fx.way) { const n = (s.way || {})[fx.way] || 0; if (n) heal(s, p, n, defs, nm(src)); return; }
  const hurt_ = (n, lost) => { s.way = s.way || { dmg: 0, lost: 0 }; s.way.dmg += lost && !fx.dmg ? 0 : n; if (lost) s.way.lost += n; }; // for "the damage dealt this way"
  if (fx.k === 'dry') { s.turn.dry = [...new Set((s.turn.dry || []).concat(s.seats.map((x, k) => k).filter(k => fx.all || k !== p)))]; return say((fx.all ? 'nobody' : 'no opponent') + ' can gain life this turn'); }
  if (fx.k === 'drain') { const l = foes(); l.forEach(k => { hurt_(fx.n, true); s.seats[k].life -= fx.n; log(s, k, 'Lost ' + fx.n + ' to ' + nm(src) + ' (life ' + s.seats[k].life + ')'); }); if (fx.dmg) drink(s, src, fx.n * l.length, defs); return; }
  if (fx.k === 'edict') return foes().forEach(k => demand(s, k, fx.n || 1, fx.what || (fx.any ? 'permanent' : 'creature'), nm(src), defs, nm));
  if (fx.k === 'discard') return foes().forEach(k => { const h = s.seats[k].hand; if (!h.length) return; if (isHuman(s.seats[k])) return ask(s, k, 'Discard ' + Math.min(fx.n, h.length) + ' (' + nm(src) + ')'); for (let j = 0; j < fx.n && h.length; j++) put(s, s.cards[h[Math.floor(rnd(s) * h.length)]], 'graveyard', {}); log(s, k, 'Discarded to ' + nm(src)); });
  if (fx.k === 'goad' && fx.on) { const l = s.seats.flatMap(x => x.battlefield).map(i => s.cards[i]).filter(c => isCreature(c, defs[c.d]) && (!fx.on.foe || c.c !== p) && fits(fx.on, facts(s, c, defs[c.d]))); l.forEach(c => command(c, { goad: true, by: p, to: null, until: 'next' })); return say('goaded ' + l.length + (l.length === 1 ? ' creature' : ' creatures')); }
  if (/^(pump|turn|count|steal|goad|must)$/.test(fx.k)) {
    if (!t || t.z !== 'battlefield') return say('nothing happens, its target is gone'); const n = nm(t), sign = v => (v < 0 ? '-' : '+') + Math.abs(v), weak = () => isCreature(t, defs[t.d]) && stats(t, defs[t.d]).q <= 0;
    if (fx.k === 'goad') { command(t, { goad: true, by: p, to: null, until: 'next' }); return say('goaded ' + n); }
    if (fx.k === 'must') { command(t, { goad: false, by: p, to: fx.to == null ? null : fx.to, until: fx.until }); return say(n + ' has to attack' + (fx.to == null ? '' : ' ' + s.seats[fx.to].name)); }
    if (fx.k === 'turn') { t.tapped = fx.val; return say((fx.val ? 'tapped ' : 'untapped ') + n); }
    if (fx.k === 'steal') { lift(s, t); t.c = p; t.since = s.clock; t.att = null; me.battlefield.push(t.i); return say('took control of ' + n); }
    if (fx.k === 'pump') { ebb(t, fx.p, fx.q); const dead = weak(); if (dead) perish(s, t); return say(n + (dead ? ' died' : ' gets ' + sign(fx.p) + '/' + sign(fx.q))); }
    fx = Object.assign({}, fx, { n: counted(s, defs, p, t, fx.name, fx.n) }); const e = { '+1/+1': '-1/-1', '-1/-1': '+1/+1' }[fx.name], off = Math.min(e && t.counters[e] || 0, fx.n); if (off) { t.counters[e] -= off; if (!t.counters[e]) delete t.counters[e]; } if (fx.n > off) t.counters[fx.name] = (t.counters[fx.name] || 0) + fx.n - off; const dead = weak(); if (dead) perish(s, t); return say(fx.n + ' ' + fx.name + ' on ' + n + (dead ? ', which died' : ''));
  }
  if (fx.k === 'back') { if (t && t.z === 'exile') { put(s, t, 'battlefield', { seat: t.o, tapped: fx.tapped }); say(nm(t) + ' came back'); } return; }
  if (fx.k === 'self') { src.gone = 'exile'; return; }
  if (fx.k === 'fadeAll') { const l = s.seats.flatMap(x => x.battlefield).map(i => s.cards[i]).filter(c => (!fx.on.mine || c.c === p) && (!fx.on.foe || c.c !== p) && !(fx.on.other && c.i === src.i) && fits(fx.on, facts(s, c, defs[c.d]))), hosts = l.filter(c => !(c.att && l.some(h => h.i === c.att))); hosts.forEach(c => fade(s, c, fx.hold && src.i)); return say(l.length + (l.length === 1 ? ' permanent' : ' permanents') + ' phased out'); }
  if (fx.k === 'fade') { if (!t || t.z !== 'battlefield') return say('nothing happens, its target is gone'); const n = nm(t); fade(s, t, fx.hold && src.i !== t.i && s.cards[src.i] && src.i); return say(n + ' phased out'); }
  if (fx.k === 'swerve') { if (!swerve(s, t, fx.to)) return say('nothing changes'); return say(nm(t) + ' now attacks ' + s.seats[fx.to].name); }
  if (fx.k === 'turnAll') { const l = s.seats.flatMap(x => x.battlefield).map(i => s.cards[i]).filter(c => (!fx.on.mine || c.c === p) && (!fx.on.foe || c.c !== p) && !(fx.on.other && c.i === src.i) && fits(fx.on, facts(s, c, defs[c.d]))); l.forEach(c => { c.tapped = fx.val; }); return say((fx.val ? 'tapped ' : 'untapped ') + l.length + (l.length === 1 ? ' permanent' : ' permanents')); }
  if (fx.k === 'mana') { [...fx.list].forEach(z => { me.mana[z] = (me.mana[z] || 0) + 1; }); return say('added ' + fx.list); }
  if (fx.k === 'reshuffle') { const l = me.graveyard.slice(); l.forEach(i => put(s, s.cards[i], 'library', {})); shuffle(s, me.library); return say('graveyard shuffled into library'); }
  if (fx.k === 'sink') { if (s.cards[src.i] && src.z !== 'battlefield') { const n = nm(src); put(s, src, 'library', { pos: 'bottom' }); log(s, p, n + ' went to the bottom of the library'); } return; }
  if (fx.k === 'seek') { // the player picks from their library; an opponent takes the best there is
    const q = { k: s.nextId++, by: nm(src), n: fx.n, words: fx.words, want: fx.want, to: fx.to, tapped: !!fx.tapped, show: !!fx.show }; if (isHuman(me)) { (me.find = me.find || []).push(q); return; }
    const ids = me.library.filter(i => fx.want && matches(fx.want, defs[s.cards[i].d] || {})).sort((a, b) => ((defs[s.cards[b].d] || {}).cmc || 0) - ((defs[s.cards[a].d] || {}).cmc || 0)).slice(0, fx.n); return fetched(s, p, q, ids, nm);
  }
  if (fx.k === 'dredge') return foes().forEach(k => { // exiled from the top of a library, maybe for this player to cast
    const l = s.seats[k].library.slice(0, fx.n).map(i => s.cards[i]), n = fx.down ? l.length + (l.length === 1 ? ' card' : ' cards') + ' face down' : l.map(nm).join(', '); if (!l.length) return say(s.seats[k].name + '\u2019s library is empty'); l.forEach(c => put(s, c, 'exile', fx.down ? { down: true, by: fx.may ? p : -1 } : {})); say('exiled ' + n + ' from ' + s.seats[k].name + '\u2019s library'); if (fx.may) allow(s, p, l, fx.may, defs);
  });
  if (fx.k === 'until') return foes().forEach(k => {
    const on = reading(fx.want), L = s.seats[k].library, l = []; let hit = null; if (!on) return; while (L[l.length] && !hit) { const c = s.cards[L[l.length]]; l.push(c); const d = defs[c.d] || {}; if (fits(on, facts(s, c, d.faces ? Object.assign({}, d, d.faces[0]) : d))) hit = c; } if (!l.length) return say(s.seats[k].name + '\u2019s library is empty');
    const rest = l.filter(c => c !== hit), n = hit ? nm(hit) : ''; if (fx.rest === 'bottom') { shuffle(s, rest); rest.forEach(c => put(s, c, 'library', { pos: 'bottom' })); } else rest.forEach(c => put(s, c, fx.rest, {})); if (hit) put(s, hit, fx.goes, fx.goes === 'battlefield' ? { seat: p } : {});
    say((hit ? 'found ' + n : 'found nothing') + ' in ' + s.seats[k].name + '\u2019s library' + (rest.length ? ', after ' + rest.length + (rest.length === 1 ? ' other card' : ' other cards') : '')); if (hit && fx.may) allow(s, p, [hit], fx.rest === 'bottom' ? Object.assign({}, fx.may, { back: true }) : fx.may, defs);
  });
  if (fx.k === 'dump') return (fx.to == null ? foes() : [fx.to]).forEach(k => { const l = s.seats[k].hand.slice(); l.forEach(i => put(s, s.cards[i], 'graveyard', {})); if (l.length) log(s, k, 'Discarded their hand, ' + l.length + (l.length === 1 ? ' card' : ' cards')); });
  if (fx.k === 'mill') return (fx.to == null ? foes() : [fx.to]).forEach(k => { const l = s.seats[k].library.slice(0, fx.n).map(i => s.cards[i]); l.forEach(c => put(s, c, 'graveyard', {})); if (l.length) log(s, k, 'Milled ' + l.length); });
  if ((isHuman(me) || fx.to != null) && fx.k === 'draw') return (fx.to == null ? foes() : [fx.to]).forEach(k => { if (s.seats[k].kind === 'deck') drawCards(s, k, fx.n); });
  if ((isHuman(me) || fx.to != null) && fx.k === 'gain') return (fx.to == null ? foes() : [fx.to]).forEach(k => heal(s, k, fx.n, defs, nm(src)));
  if (fx.k === 'token' && fx.to != null && fx.to !== p) { p = fx.to; if (s.seats[p].kind !== 'deck') return; }
  if (fx.k === 'gain') { if (fx.n > 0) return heal(s, p, fx.n, defs, nm(src)); me.life += fx.n; return say('lost ' + -fx.n + ' life (' + me.life + ')'); }
  if (fx.k === 'draw') return drawCards(s, p, Math.min(20, fx.n));
  if (fx.k === 'drop') { (fx.ids || []).forEach(i => { if (s.cards[i] && s.cards[i].z === 'hand') put(s, s.cards[i], 'graveyard', {}); }); return; }
  if (fx.k === 'token') {
    const l = mint(s, p, src, fx.def, fx.n, fx, defs), names = [...new Set(l.map(c => c.d))].map(d => l.filter(c => c.d === d).length + ' ' + ((defs[d] || {}).name || 'token')).join(' and '); if (!l.length) return;
    if (fx.wear && src.z === 'battlefield') { const g = String(face(defs[src.d], src).text || '').match(/quipped creature gets \+(\d+)\/\+(\d+)(?! for)/); boost(s, src, l[0], { p: g ? +g[1] : 0, q: g ? +g[2] : 0 }); } return say('made ' + names + (fx.atk && l[0].tapped && s.combat ? ', attacking' : ''));
  }
  if (fx.k === 'clone') { const o = t || src; if (!o.d || (t == null && fx.tgt)) return say('nothing happens, there\u2019s nothing to copy'); const l = mint(s, p, src, o.d, fx.n, Object.assign({ face: o.face }, fx), defs); return say('made ' + (l.length === 1 ? 'a copy' : l.length + ' copies') + ' of ' + nm(o)); }
  if (fx.k === 'myriad') { // a copy attacking each other opponent, exiled when combat ends
    const at = s.combat && s.combat.atk.find(x => x.id === src.i); if (!at || s.combat.seat !== p) return say('nothing happens, it isn\u2019t attacking any more'); const l = s.seats.map((x, k) => k).filter(k => k !== p && k !== at.to && !s.seats[k].lost).flatMap(k => mint(s, p, src, src.d, 1, { atk: true, at: k, face: src.face, fate: { do: 'exile', at: 'combat' } }, defs)); return say(l.length ? 'myriad made ' + l.length + (l.length === 1 ? ' copy' : ' copies') + ', attacking' : 'myriad: no other opponents to attack');
  }
  if (fx.k === 'raiseAll') { const l = me.graveyard.map(i => s.cards[i]).filter(c => fits(fx.on, facts(s, c, defs[c.d]))); l.forEach(c => put(s, c, 'battlefield', { seat: p, tapped: fx.tapped })); return say(l.length ? l.length + (l.length === 1 ? ' card' : ' cards') + ' came back' : 'nothing to bring back'); }
  if (fx.k === 'purge') return foes().forEach(k => { const l = s.seats[k].graveyard.slice(); l.forEach(i => put(s, s.cards[i], 'exile', {})); if (l.length) log(s, k, 'Graveyard exiled by ' + nm(src)); });
  if (fx.k === 'give') { if (t && t.z === 'battlefield') { const n = nm(t); perish(s, t, null, true); say('sacrificed ' + n); } return; }
  if (fx.k === 'vanish') { if (src.z !== 'battlefield' || !src.counters.time) return; src.counters.time--; if (src.counters.time) return say(src.counters.time + ' time counters left'); delete src.counters.time; say('its time ran out'); return perish(s, src, null, true); }
  if (fx.k === 'turnover') { const d = defs[src.d]; if (src.z !== 'battlefield') return; if (src.token || !d || (!d.faces && !fx.front)) { put(s, src, 'exile', {}); return say('exiled'); } put(s, src, 'exile', {}); put(s, src, 'battlefield', { face: fx.front ? 0 : 1, seat: p }); return say('came back as ' + nm(src)); }
  if (fx.k === 'lend') { if (fx.all) { const l = (fx.every ? s.seats.flatMap((x, k) => crew(k)) : crew(p)).filter(c => !fx.on || (!(fx.on.other && c.i === src.i) && fits(fx.on, facts(s, c, defs[c.d])))); l.forEach(c => { c.lent = (c.lent || []).concat(fx.words); }); return say(l.length + (l.length === 1 ? ' creature ' : ' creatures ') + given(fx.words, l.length === 1 ? 'gains' : 'gain')); } if (t && t.z === 'battlefield') { t.lent = (t.lent || []).concat(fx.words); say(nm(t) + ' ' + given(fx.words, 'gains')); } return; }
  if (fx.k === 'ramp' || fx.k === 'tutor') { const l = fx.ids.map(i => s.cards[i]).filter(c => c && c.z === 'library'), n = l.map(nm).join(', '); l.forEach(c => put(s, c, fx.k === 'ramp' && !fx.hand ? 'battlefield' : 'hand', { tapped: fx.tapped })); shuffle(s, me.library); return say(l.length ? 'found ' + n : 'found nothing'); }
  if (fx.k === 'raise') { if (t && t.z === 'battlefield' && fx.hand) { put(s, t, 'hand', {}); return say(nm(t) + ' went back to hand'); } if (!t || t.z !== 'graveyard') return say('nothing happens'); const n = nm(t); put(s, t, fx.hand ? 'hand' : 'battlefield', fx.hand ? {} : { seat: p, tapped: fx.tapped }); if (fx.plus) t.counters[fx.plus] = 1; return say(n + ' came back'); }
  if (fx.k === 'deed') { const c = s.cards[fx.of.i]; log(s, fx.to, (c ? nm(c) : nm(src)) + ' connived'); return deed(s, fx.w, fx.of); }
  if (fx.k === 'grow') { const l = fx.who === 'all' ? crew(p).filter(c => (!fx.other || c.i !== src.i) && (!fx.on || fits(fx.on, facts(s, c, defs[c.d])))) : [fx.who === 'self' ? src : t]; l.filter(c => c && c.z === 'battlefield').forEach(c => { c.counters['+1/+1'] = (c.counters['+1/+1'] || 0) + counted(s, defs, p, c, '+1/+1', fx.n); }); return say('+' + fx.n + ' +1/+1 on ' + (l.length === 1 && l[0] ? nm(l[0]) : l.length + ' creatures')); }
  if (fx.k === 'rally') { crew(p).filter(c => !fx.on || (!(fx.on.other && c.i === src.i) && fits(fx.on, facts(s, c, defs[c.d])))).filter(c => !fx.atk || (c.i !== src.i && s.combat && s.combat.atk.some(x => x.id === c.i))).forEach(c => { c.mod = [c.mod[0] + fx.p, c.mod[1] + fx.q]; const e = c.eot || [0, 0]; c.eot = [e[0] + fx.p, e[1] + fx.q]; }); return say((fx.atk ? 'attacking creatures' : 'creatures') + ' get +' + fx.p + '/+' + fx.q); }
}
/** Cards found in a library go where they should, and it's shuffled. */
function fetched(s, p, q, ids, nm) {
  const l = ids.map(i => s.cards[i]).filter(c => c && holds(s, c, p) && c.z === 'library').slice(0, q.n), names = l.map(nm).join(', '), open = q.show || !/^(hand|top)$/.test(q.to), top = q.to === 'top' ? l : []; if (!top.length) l.forEach((c, k) => put(s, c, q.to === 'split' ? (k ? 'hand' : 'battlefield') : q.to, { seat: p, tapped: q.tapped }));
  shuffle(s, s.seats[p].library); top.forEach(c => put(s, c, 'library', {})); log(s, p, q.by + ': ' + (l.length ? 'found ' + (open ? names : l.length === 1 ? 'a card' : l.length + ' cards') : 'found nothing') + ' and shuffled');
}
/** What a card in a graveyard can still do: { how, cost, size }. */
export function rises(def) {
  const f = face(def, null), m = String(f.text || '').match(/^(Encore|Unearth|Eternalize|Embalm)(?: |\u2014)\s*((?:\{[^}]+\})+|[^(\n]+)/m); return m ? { how: m[1].toLowerCase(), cost: m[2].trim() } : null;
}
/** Does it ask for a creature type as it enters? */
export const asksKind = (def, c) => !c.down && /\bAs [^.\n]* enters, choose a creature type/i.test(face(def, c).text || '');
/** The creature types on a type line. */
export const kindsOf = type => { const t = String(type || '').split(' // ')[0], m = /Creature|Kindred|Tribal/.test(t) && t.split(' — ')[1]; return m ? m.split(' ').filter(w => /^[A-Z][A-Za-z'-]+$/.test(w)) : []; };
/** How many of a seat's cards are each creature type, most first. */
export function kindsIn(s, p, defs) { const n = {}; Object.values(s.cards).forEach(c => { if ((c.o === p || s.shared) && defs[c.d] && !c.down) kindsOf(face(defs[c.d], null).type).forEach(k => { n[k] = (n[k] || 0) + 1; }); }); return Object.entries(n).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(x => x[0]); }
/** A creature type is chosen for a card, which may enter with counters for it. */
function typed(s, c, kind, defs) {
  c.kind = kind.toLowerCase(); const f = face(defs[c.d], c), m = String(f.text || '').match(/enters with an? (\w+) counter on it for each creature you control of the chosen type/i), n = m ? s.seats[c.c].battlefield.map(i => s.cards[i]).filter(x => isCreature(x, defs[x.d]) && ofKind(facts(s, x, defs[x.d]), c.kind)).length : 0; if (n) c.counters[m[1]] = n; log(s, c.c, f.name + ': ' + kind);
}
/** Where a spell goes once it's done: an adventure waits in exile for the rest of its card, an omen is shuffled away. */
function spent(s, c, defs) {
  const t = c.half ? face(defs[c.d], c).type : '', to = c.gone || (/Adventure/.test(t) ? 'exile' : /Omen/.test(t) ? 'library' : 'graveyard'), o = c.o; delete c.gone; put(s, c, to, {}); if (/Adventure/.test(t) && to === 'exile' && s.cards[c.i]) c.adv = true; if (/Omen/.test(t) && to === 'library') shuffle(s, s.seats[o].library);
}
/** Power and toughness until end of turn. */
function ebb(c, p, q) { c.mod = [c.mod[0] + p, c.mod[1] + q]; const e = c.eot || [0, 0]; c.eot = [e[0] + p, e[1] + q]; }
/** Tidying after every action: combat with nobody left in it, and opponents who have lost. */
function settle(s, defs) {
  // a saga arrives with its first lore counter, and gets one more as its player's main phase begins
  const sagas = Object.values(s.cards).filter(c => c.z === 'battlefield' && !c.down && /\bSaga\b/.test(face(defs[c.d], c).type || '')); sagas.forEach(c => { if (!c.saga) { c.saga = true; if (!c.counters.lore) c.counters.lore = 1; } });
  if (s.started && (s.turn.seen || {}).main1 && !s.turn.lored) { s.turn.lored = true; sagas.filter(c => c.c === s.turn.seat && c.since !== s.clock).forEach(c => { c.counters.lore = (c.counters.lore || 0) + 1; log(s, c.c, (face(defs[c.d], c).name || 'A saga') + ': chapter ' + c.counters.lore); }); }
  // a Class comes in at level 1
  Object.values(s.cards).forEach(c => { if (c.z === 'battlefield' && !c.down && !c.counters.level && isClass(face(defs[c.d], c).type)) c.counters.level = 1; });
  if (s.combat && !s.combat.atk.length) { s.combat = null; s.turn.phase = 'main2'; reach(s); }
  Object.values(s.cards).forEach(c => { if (c.z !== 'phased' || !c.out || !c.out.hold || c.out.with) return; const h = s.cards[c.out.hold]; if (h && remains(h.z)) return; unfade(s, c); log(s, c.c, 'Phased in: ' + (face(defs[c.d], c).name || 'a card')); }); // kept away by a card that has left
  // what was exiled until a card left comes back; creature types are chosen for opponents; and does anything make every creature every type?
  Object.values(s.cards).forEach(c => { if (!c.held) return; if (c.z !== 'exile') { c.held = null; return; } const h = s.cards[c.held]; if (h && remains(h.z)) return; c.held = null; put(s, c, 'battlefield', { seat: c.o }); log(s, c.o, (face(defs[c.d], c).name || 'A card') + ' came back from exile'); });
  s.seats.forEach((x, p) => { x.battlefield.forEach(i => { const c = s.cards[i]; if (x.bot && !c.kind && asksKind(defs[c.d], c)) typed(s, c, kindsIn(s, p, defs)[0] || 'Human', defs); }); const h = x.battlefield.some(i => !s.cards[i].down && /^creatures you control are every creature type/im.test(face(defs[s.cards[i].d], s.cards[i]).text || '')); if (h || x.hive) x.hive = h; });
  Object.values(s.cards).forEach(c => { if (c.aura && c.z === 'battlefield' && !c.att) perish(s, c); }); if (s.shared) { charmed(s, defs); lone(s, defs); }
  if (!s.end) { const gone = s.seats.map((x, p) => p).filter(p => !s.seats[p].lost && doomed(s.seats[p])); if (gone.length && !s.on && finale(s, gone)) return s; gone.filter(p => !isHuman(s.seats[p])).forEach(p => fall(s, p)); }
  if (!s.combat) fates(s, 'combat'); return s;
}
/** Two of the same legendary permanent: one goes, a tapped one first. */
function lone(s, defs) { s.seats.forEach((x, p) => { const l = x.battlefield.map(i => s.cards[i]).filter(c => !c.down && /\bLegendary\b/.test(face(defs[c.d], c).type || '')); l.forEach(c => { const same_ = l.filter(y => y.z === 'battlefield' && y.d === c.d); if (same_.length < 2) return; const y = same_.sort((g, h) => (h.tapped ? 1 : 0) - (g.tapped ? 1 : 0))[0]; log(s, p, 'Can only keep one ' + (face(defs[y.d], y).name || 'legend')); perish(s, y); }); }); }
/** Control Magic: whoever has the newest one on a creature controls it, and it goes back once none is left. */
function charmed(s, defs) {
  const on = {}; Object.values(s.cards).forEach(c => { if (c.aura && c.att && c.z === 'battlefield' && /^You control enchanted creature/m.test(face(defs[c.d], c).text || '') && !(on[c.att] && on[c.att].nth > c.nth)) on[c.att] = c; });
  Object.values(s.cards).forEach(h => {
    if (h.z !== 'battlefield' || !(on[h.i] || h.base != null)) return; const to = on[h.i] ? on[h.i].c : h.base; if (on[h.i] && h.base == null) h.base = h.c; if (!on[h.i]) h.base = null; if (to === h.c || !s.seats[to] || s.seats[to].lost) return;
    const l = s.seats[h.c].battlefield; l.splice(l.indexOf(h.i), 1); if (s.combat) { s.combat.atk = s.combat.atk.filter(x => x.id !== h.i); s.combat.atk.forEach(x => { x.by = x.by.filter(i => i !== h.i); }); } h.c = to; h.since = s.clock; s.seats[to].battlefield.push(h.i); log(s, to, 'Controls ' + (face(defs[h.d], h).name || 'a creature'));
  });
}
/** Whose turn comes after this one: an extra turn first, and then the next player still in. */
export function nextUp(s) { const e = (s.extra || []).filter(p => !s.seats[p].lost); if (e.length) return e[e.length - 1]; let n = s.turn.seat; for (let k = 0; k < s.seats.length; k++) { n = (n + 1) % s.seats.length; if (s.seats[n].kind === 'deck' && !s.seats[n].lost) break; } return n; }
/** Has this player lost, by life, poison, commander damage or an empty library? */
export const doomed = x => x.life <= 0 || !!x.dry || (x.counters.Poison || 0) >= 10 || Object.values(x.cmd).some(v => v >= 21);
/** The game is over once the players in gone are out and at most one is left. Their cards stay where they are, so everyone can look at the battlefield. */
function finale(s, gone) {
  const left = s.seats.map((x, p) => p).filter(p => !s.seats[p].lost && !gone.includes(p)); if (!s.started || s.end || s.seats.length < 2 || left.length > 1) return false;
  gone.forEach(p => { const x = s.seats[p]; x.lost = x.fell = true; log(s, p, x.name + ' is out of the game'); }); s.end = { w: left.length ? left[0] : null }; if (left.length) log(s, left[0], 'Wins the game');
  s.combat = s.todo = null; s.trig = []; s.hung = []; s.seats.forEach(x => { x.owe = []; x.find = []; }); return true;
}
/** A player leaves the game, and takes their cards along. */
function fall(s, p) {
  const x = s.seats[p]; x.lost = true; log(s, p, x.name + ' is out of the game'); if (s.todo && (s.todo.p === p || s.todo.seat === p || s.todo.foe === p)) { const c = s.cards[s.todo.i]; s.todo = null; if (c && c.z === 'stack') put(s, c, 'graveyard', {}); }
  Object.values(s.cards).forEach(c => { if (common(s, c.z)) return; if (c.o === p) { lift(s, c); delete s.cards[c.i]; } else if (c.c === p && remains(c.z)) { lift(s, c); c.c = c.o; c.z = 'battlefield'; c.out = null; s.seats[c.o].battlefield.push(c.i); } });
  ['crown', 'lead'].forEach(k => { if (s[k] === p) { s[k] = null; const q = s.seats[s.turn.seat].lost ? nextUp(s) : s.turn.seat; if (!s.seats[q].lost) title(s, q, k); } });
  // whatever they were attacking or blocking with is gone too
  if (s.combat) { s.combat.atk = s.combat.seat === p ? [] : s.combat.atk.filter(a => a.to !== p && s.cards[a.id]); s.combat.atk.forEach(a => { a.by = a.by.filter(i => s.cards[i]); }); if (!s.combat.atk.length) { s.combat = null; s.turn.phase = 'main2'; } }
}
/** The next state. defs is only read, for names and card types. Unknown or impossible actions change nothing. */
export function reduce(state, a, defs) {
  const s = step(state, a, defs); if (s === state) return s; delete s.by; delete s.way; arrive(state, s, a, defs, (p, t) => log(s, p, t));
  // what a trigger waits above: whatever has left the stack since doesn't count, so a later spell always goes first
  [s.trig, s.hung].forEach(l => (l || []).forEach(x => { if (x.sl > s.stack.length) x.sl = s.stack.length; }));
  if (!/^(await|quiet)$/.test(a.t)) watch(state, s, a, defs);
  // a saga whose last chapter is done with goes to the graveyard, which can set off something else
  for (let k = 0; k < 6; k++) { const l = s.started ? finished(s, defs) : []; if (!l.length) break; const was = structuredClone(s); l.forEach(c => { log(s, c.c, 'Sacrificed ' + (face(defs[c.d], c).name || 'a saga') + ': its last chapter is done'); perish(s, c, null, true); }); watch(was, s, { t: 'sac' }, defs); }
  lend(s, defs); return s;
}
/** Works out which keywords every permanent has from other cards, and how much bigger or smaller they make it. A second look, since one can depend on another. */
function lend(s, defs) {
  s.seats.forEach(x => x.battlefield.forEach(i => { const c = s.cards[i]; if (c.boost && swellsHost(defs[c.d], c)) unboost(s, c); })); // its text is followed from here on, so it isn't counted twice
  for (let k = 0; k < 3; k++) {
    const { got, plus, hush } = lending(s, defs); let same_ = true;
    s.seats.forEach(x => x.battlefield.forEach(i => { const c = s.cards[i], l = got[i] || null; if (String(c.got || '') !== String(l || '')) { c.got = l; same_ = false; } const z = plus[i] && (plus[i][0] || plus[i][1]) ? plus[i] : null; if (String(c.plus || '') !== String(z || '')) { c.plus = z; same_ = false; } if (!!c.hush !== hush.has(i)) { c.hush = hush.has(i); same_ = false; } })); if (same_) return;
  }
}
/** Puts the triggers a move set off in line. */
function watch(a, b, act, defs) {
  const old = new Set((a.dead || []).map(x => x.k)), T = b.turn, up = b.seats.map((x, p) => x.life - a.seats[p].life); if (up.some(n => n > 0)) { T.gained = T.gained || {}; up.forEach((n, p) => { if (n > 0) T.gained[p] = (T.gained[p] || 0) + n; }); } (b.dead || []).forEach(x => { if (!old.has(x.k) && isCreature(x.c, defs[x.c.d])) T.died = (T.died || 0) + 1; });
  const { list, stopped } = fired(a, b, [act], defs); if (list.length) (b.trig = (b.trig || []).slice(-150)).push(...list.map(x => Object.assign({ k: b.nextId++, sl: b.stack.length }, x)));
  [...new Set(stopped.map(x => x[0] + ' kept ' + x[1] + ' from triggering'))].forEach(t => log(b, b.turn.seat, t)); if (b.trig) b.trig = b.trig.filter(x => !b.seats[x.seat].lost); if (b.hung) b.hung = b.hung.filter(x => !b.seats[x.seat].lost);
}
function step(state, a, defs) {
  const s = join(structuredClone(state)); Object.defineProperty(s, 'defs_', { value: defs, enumerable: false, configurable: true });
  const p = a.seat != null ? a.seat : s.turn.seat, seat = s.seats[p];
  const cards = (a.ids || (a.id ? [a.id] : [])).map(i => s.cards[i]).filter(Boolean);
  const nm = c => (c.down ? 'a face-down card' : face(defs[c.d], c).name || 'a card');
  const names = l => (l.length > 3 ? l.length + ' cards' : l.map(nm).join(', '));
  if (!seat || (s.todo && !/^(decide|out|life|roll|order|handOrder|sortHand|seatCounter|counter|tap|mana|quiet|door|title|tempt|bearer|layout)$/.test(a.t))) return state; if (s.shared) s.by = p;
  switch (a.t) {
    case 'draw': {
      const forTurn = drawWaiting(s) && p === s.turn.seat; if (forTurn && s.shared && (s.stack.length || (s.hung || []).length)) return state; // someone's response could still change what's on top
      const n0 = s.log.length; drawCards(s, p, a.n || 1); if (a.line != null && s.log.length === n0 + 1 && !forTurn) { const l = s.log[n0], o = s.log[n0 - 1], m = l.text.match(/^Drew (\d+) cards?$/), q = o && o.run === a.line && o.p === p ? o.sum : 0; if (m) { if (q) s.log.pop(); Object.assign(q ? o : l, { run: a.line, sum: q + +m[1], text: 'Drew ' + (q + +m[1]) + (q + +m[1] === 1 ? ' card' : ' cards') }); } } if (forTurn) { s.turn.drew = true; if (!a.linger) { s.turn.phase = 'main1'; reach(s); } } break;
    }
    case 'shuffle': shuffle(s, seat.library); log(s, p, 'Shuffled'); break;
    case 'mulligan':
      if (seat.kept) return state;
      if (freeHand(s, p, defs)) { seat.spared = (seat.spared || 0) + 1; log(s, p, 'Showed a hand with ' + landsIn(s, p, defs) + ' lands, so this mulligan is free'); } else seat.mulls++;
      seat.hand.splice(0).forEach(i => { s.cards[i].z = 'library'; seat.library.push(i); });
      shuffle(s, seat.library); take(s, p, 7); if (seat.mulls) log(s, p, 'Mulligan ' + seat.mulls); break;
    case 'keep': {
      if (seat.kept) return state;
      cards.filter(c => c.z === 'hand' && c.o === p).forEach(c => put(s, c, 'library', { pos: 'bottom' }));
      seat.kept = true; log(s, p, 'Kept ' + seat.hand.length);
      if (s.seats.every(x => x.kept)) { s.started = true; s.first = s.turn.seat; s.turn.n = 1; startTurn(s, a); }
      break;
    }
    case 'move': {
      if (!cards.length) return state;
      const hidden = z => z === 'library' || z === 'hand', from = cards[0].z;
      const secret = hidden(from) && hidden(a.to), what = secret ? (cards.length === 1 ? 'a card' : cards.length + ' cards') : a.down && (hidden(from) || cards.some(c => c.down)) ? (cards.length === 1 ? 'a face-down card' : cards.length + ' face-down cards') : names(cards);
      const allowed = cards.map(c => mayPlay(c, p) && c.may).filter(Boolean); cards.forEach(c => put(s, c, a.to, a)); allowed.forEach(m => spentOne(s, m)); if (a.land) s.turn.land = true;
      if (from !== a.to) log(s, p, what + ': ' + ZONE_NAMES[from] + ' to ' + (a.to === 'library' ? (a.pos === 'bottom' ? 'bottom' : a.pos ? 'position ' + (+a.pos + 1) : 'top') + ' of library' : ZONE_NAMES[a.to]) + (a.to === 'exile' && a.down ? ', face down' : ''));
      break;
    }
    // casting: tax is counted for a commander, and it waits on the stack until it's resolved
    case 'cast': {
      let c = cards[0]; if (a.copy && c && c.z === 'battlefield' && c.c === p && a.half) { const o = c; c = make(s, o.d, p, 'stack'); c.token = true; s.stack.push(c.i); } // a prepared creature's spell
      if (!c || (c.z === 'stack' && !a.copy) || c.z === 'battlefield') return state;
      const fromCmd = c.z === 'command' && c.cmd, tax = (seat.tax[c.i] || 0) * 2, from = c.z;
      // cards given up to pay for it, and casting it again from a shared graveyard
      const pays = (l, f) => (Array.isArray(l) ? [...new Set(l)] : []).map(i => s.cards[i]).filter(q => q && q !== c && f(q)), G = a.costs || {}, toss = pays(G.toss, q => q.z === 'hand' && q.o === p), sac = pays(G.sac, q => q.z === 'battlefield' && q.c === p && isCreature(q, defs[q.d] || {})), dug = s.shared && from === 'graveyard' && (String((defs[c.d] || {}).text || '').match(/^(Flashback\u2014Sacrifice|Flashback|Jump-start)/m) || [])[1]; if (dug && ((/^Jump/.test(dug) && !toss.length) || (/Sac/.test(dug) && !sac.length))) return state;
      const may = mayPlay(c, p) ? c.may : null; put(s, c, 'stack', a); spentOne(s, may); if (dug) c.dug = true; c.c = p; c.face = a.face || 0; if (a.down) c.down = true; if (a.half != null) c.half = a.half; if (a.kick) c.kick = a.kick;
      if (a.tgt) c.tgt = a.tgt; if (a.x != null) c.x = a.x; if (a.aims && a.aims.length) c.aims = a.aims; if (a.left) c.left = a.left; if (a.life) { seat.life -= a.life; log(s, p, 'Paid ' + a.life + ' life (' + seat.life + ')'); }
      if (a.fx) c.fx = a.fx; if (a.enter) c.enter = a.enter; pay(s, a);
      if (p !== s.turn.seat) (s.turn.acted = s.turn.acted || {})[p] = (s.turn.acted[p] || 0) + 1;
      s.turn.casts = s.turn.casts || {}; s.turn.casts[p] = (s.turn.casts[p] || 0) + 1; if (fromCmd) seat.tax[c.i] = (seat.tax[c.i] || 0) + 1;
      log(s, p, 'Cast ' + nm(c) + (c.x != null ? ', X = ' + c.x + (c.aims ? ',' : '') : '') + (c.aims ? ' on ' + aimNames(s, c.aims, nm) : c.tgt && s.cards[c.tgt] ? ' on ' + nm(s.cards[c.tgt]) : '') + (fromCmd && tax ? ' (tax ' + tax + ')' : '') + (c.kick && c.kick.n ? c.kick.n > 1 ? ', kicked ' + c.kick.n + ' times' : ', kicked' : c.kick && c.kick.squad ? ', squad ' + c.kick.squad : c.kick && c.kick.offspring ? ', with offspring' : '') + (from === 'hand' || from === 'command' ? '' : ' from ' + ZONE_NAMES[from])); if (toss.length) { log(s, p, 'Discarded ' + names(toss)); toss.forEach(q => put(s, q, 'graveyard', {})); } if (sac.length) { log(s, p, 'Sacrificed ' + names(sac)); sac.forEach(q => perish(s, q, null, true)); } break;
    }
    case 'resolve': {
      const c = cards[0] || s.cards[s.stack[s.stack.length - 1]]; if (!c || c.z !== 'stack') return state;
      const en = c.enter || {}, by = c.c, host = en.host && s.cards[en.host];
      if (c.fx && (isHuman(s.seats[by]) || s.shared)) { const ok = carry(s, by, c, c, defs, nm, true); if (s.todo) break; if (ok) through(s, by, c, defs, nm); else if (s.cards[c.i] && c.z === 'stack') put(s, c, 'graveyard', {}); break; }
      if (c.fx) { const l = c.fx; l.forEach(fx => effect(s, by, c, fx, defs, nm)); if (s.cards[c.i] && c.z === 'stack') put(s, c, 'graveyard', {}); break; }
      if (en.host && (!host || host.z !== 'battlefield' || (c.aims || []).some(x => !same(s, x)))) { log(s, by, nm(c) + ' does nothing: its target is gone'); put(s, c, 'graveyard', {}); break; }
      const perm = c.down || isPermanent(face(defs[c.d], c)), n = nm(c), down = c.down, side = c.half;
      if (perm) put(s, c, 'battlefield', { down: down }); else spent(s, c, defs); if (perm && !down && side != null && isRoom(defs[c.d])) c.open = 1 << side; log(s, by, n + ' resolved');
      const f0 = face(defs[c.d], c); if (perm && !down && !en.count) { if (+f0.loyalty > 0) c.counters[/Battle/.test(f0.type) ? 'defense' : 'loyalty'] = +f0.loyalty; else if (/\bSaga\b/.test(f0.type || '')) c.counters.lore = 1; }
      if (en.count) Object.keys(en.count).forEach(k => { c.counters[k] = en.count[k]; }); if (en.mod) c.mod = en.mod; if (perm && en.on != null && s.seats[en.on]) c.upon = en.on; if (host) { c.aura = true; boost(s, c, host, en); } break;
    }
    // a player's answer to s.todo. ids: cards, in order; name; w: [land type, what it becomes]; host: what an Aura goes on
    case 'decide': {
      const t = s.todo; if (!t || t.k !== a.k || t.p !== p) return state; s.todo = null; const c = s.cards[t.i] || ghost({ id: t.i, d2: t.d, face: t.face }, t.seat); if (!decided(s, t, a, defs, nm, c)) return state;
      if (run(s, t.seat, c, t.rest, defs, nm, t.spell) && t.spell) through(s, t.seat, c, defs, nm); break;
    }
    case 'cycle': { const c = cards[0]; if (!c || c.z !== 'hand' || c.o !== p || !/^Cycling /m.test((defs[c.d] || {}).text || '')) return state; pay(s, a); log(s, p, 'Cycled ' + nm(c)); put(s, c, 'graveyard', {}); drawCards(s, p, 1); break; }
    case 'tap': {
      const l = cards.filter(c => c.z === 'battlefield'); if (!l.length) return state;
      const v = a.val != null ? a.val : !l.every(c => c.tapped), was = s.log[s.log.length - 1], on = a.line != null && was && was.run === a.line && was.p === p, net = on ? was.net : {};
      l.forEach(c => { if (!!c.tapped !== !!v) { net[c.i] = (net[c.i] || 0) + (v ? 1 : -1); if (!net[c.i]) delete net[c.i]; } c.tapped = v; }); if (a.line == null) { log(s, p, (v ? 'Tapped ' : 'Untapped ') + names(l)); break; }
      // one after another: a single line for all of them, without those that ended up as they were
      const part = n => Object.keys(net).filter(i => net[i] === n && s.cards[i]).map(i => s.cards[i]), up = part(1), dn = part(-1), text = [up.length && 'Tapped ' + names(up), dn.length && (up.length ? 'untapped ' : 'Untapped ') + names(dn)].filter(Boolean).join('; ');
      if (!on) { if (text) { log(s, p, text); Object.assign(s.log[s.log.length - 1], { run: a.line, net }); } } else if (text) was.text = text; else s.log.pop(); break;
    }
    case 'untapAll': seat.battlefield.forEach(i => { s.cards[i].tapped = false; }); log(s, p, 'Untapped everything'); break;
    case 'must': { // by hand: goad, or to: who they have to attack. off: they're free again
      const l = cards.filter(c => c.z === 'battlefield' && isCreature(c, defs[c.d]) && (a.off ? c.must : a.to !== c.c)); if (!l.length) return state;
      l.forEach(c => { if (a.off) c.must = null; else command(c, { goad: !!a.goad, by: p, to: a.goad || a.to == null ? null : a.to, until: a.until || 'next' }); });
      log(s, p, a.off ? names(l) + ': free to attack or not' : a.goad ? 'Goaded ' + names(l) : names(l) + ' must attack' + (a.to == null ? '' : ' ' + s.seats[a.to].name)); break;
    }
    case 'freeze': cards.forEach(c => { c.frozen = !c.frozen; }); break;
    case 'order': { // drag within the battlefield: a new row or a new place in it
      const c = cards[0]; if (!c || c.z !== 'battlefield') return state;
      cards.forEach(x => { if (a.row != null) x.row = a.row; if (a.at && typeof a.at[x.i] === 'number') x.at = Math.max(0, Math.min(1, a.at[x.i])); x.att = null; const l = listOf(s, x); l.splice(l.indexOf(x.i), 1); const at = a.before ? l.indexOf(a.before) : -1; if (at === -1) l.push(x.i); else l.splice(at, 0, x.i); });
      break;
    }
    case 'handOrder': {
      const c = cards[0]; if (!c || c.z !== 'hand') return state;
      const l = listOf(s, c); l.splice(l.indexOf(c.i), 1); const at = a.before ? l.indexOf(a.before) : -1; if (at === -1) l.push(c.i); else l.splice(at, 0, c.i); break;
    }
    case 'sortHand': seat.hand.sort((x, y) => { const X = defs[s.cards[x].d] || {}, Y = defs[s.cards[y].d] || {}; const lx = rowOf(face(X)) === 2, ly = rowOf(face(Y)) === 2; return ly - lx || (X.cmc || 0) - (Y.cmc || 0) || String(X.name).localeCompare(Y.name); }); break;
    case 'phase':
      if (!PHASES.some(x => x[0] === a.to)) return state;
      if (a.to !== s.turn.phase) s.seats.forEach(x => { x.mana = {}; });
      s.turn.phase = a.to; if (a.to === 'draw') drawStep(s, a.manualDraw); reach(s); break;
    case 'wave': if (waved(s)) return state; s.turn.past = (s.turn.past || []).concat(s.turn.phase); break; // everyone who paused here lets the turn go on
    case 'edict': if (!reading(a.what) || seat.kind !== 'deck' || seat.lost) return state; demand(s, p, a.n || 1, a.what, a.by || '', defs, nm); break;
    case 'waive': if (!(seat.owe || []).some(x => x.k === a.k)) return state; seat.owe = seat.owe.filter(x => x.k !== a.k); log(s, p, 'Didn\u2019t sacrifice anything'); break;
    case 'nextTurn': {
      if (!s.started) return state; if (!(s.turn.seen || {}).end) { fates(s, 'end'); reign(s); }
      let n = s.turn.seat; if ((s.extra || []).some(q => !s.seats[q].lost)) { s.turn.seat = nextUp(s); s.extra = s.extra.slice(0, s.extra.lastIndexOf(s.turn.seat)); relent(s, s.turn.seat); startTurn(s, Object.assign({}, a, { extra: true })); break; }
      for (let k = 0; k < s.seats.length; k++) { n = (n + 1) % s.seats.length; relent(s, n); if (n === s.first) s.turn.n++; if (s.seats[n].kind === 'deck' && !s.seats[n].lost) break; }
      s.turn.seat = n; startTurn(s, a); break;
    }
    case 'life': seat.life += a.d; tick(s, p, a, a.d, n => (n ? 'Life ' + (n > 0 ? '+' : '') + n + ' (' + seat.life + ')' : '')); break;
    case 'title': if (a.off) { if (s[a.what] !== p) return state; s[a.what] = null; log(s, p, a.what === 'crown' ? 'Is no longer the monarch' : 'No longer has the initiative'); break; } if (s[a.what] === p) return state; title(s, p, a.what); break;
    case 'tempt': if (a.d < 0) { if (!seat.ring) return state; seat.ring--; if (!seat.ring) { seat.bear = false; Object.values(s.cards).forEach(o => { if (o.bear === p) o.bear = null; }); } log(s, p, 'The Ring: ' + seat.ring); break; } tempt(s, p, defs); break;
    case 'bearer': { const c = cards[0]; if (!c || c.z !== 'battlefield' || c.c !== p || !seat.ring) return state; carryRing(s, p, c, defs); break; }
    case 'cmdDamage': { // commander damage also costs that much life
      const v = Math.max(0, (seat.cmd[a.from] || 0) + a.d), d = v - (seat.cmd[a.from] || 0); if (!d) return state;
      seat.cmd[a.from] = v; seat.life -= d; tick(s, p, a, d, () => 'Commander damage ' + v + ' from ' + (s.cards[a.from] ? nm(s.cards[a.from]) : 'a commander') + ' (life ' + seat.life + ')'); break;
    }
    case 'seatCounter': { const was = seat.counters[a.name] || 0, v = Math.max(0, was + a.d); if (v === was) return state; if (v) seat.counters[a.name] = v; else delete seat.counters[a.name]; if (a.run == null) log(s, p, a.name + ': ' + v); else tick(s, p, a, v - was, n => (n ? a.name + ' ' + (n > 0 ? '+' : '') + n + ' (' + v + ')' : '')); break; }
    case 'tax': seat.tax[a.id] = Math.max(0, (seat.tax[a.id] || 0) + a.d); break;
    case 'mana': { const v = Math.max(0, (seat.mana[a.c] || 0) + a.d); if (v) seat.mana[a.c] = v; else delete seat.mana[a.c]; break; }
    case 'counter':
      if (!cards.some(c => (c.counters[a.name] || 0) + Math.min(0, a.d) >= 0 && (a.d > 0 || c.counters[a.name]))) return state;
      cards.forEach(c => { const v = Math.max(0, (c.counters[a.name] || 0) + a.d); if (v) c.counters[a.name] = v; else delete c.counters[a.name]; });
      tick(s, p, a, a.d, n => (n ? (n > 0 ? '+' : '') + n + ' ' + a.name + ' on ' + names(cards) : '')); break;
    case 'mod': cards.forEach(c => { c.mod = [c.mod[0] + (a.p || 0), c.mod[1] + (a.q || 0)]; }); break;
    case 'clearMod': cards.forEach(c => { c.mod = [0, 0]; }); break;
    case 'flip': cards.forEach(c => { const d = defs[c.d]; if (d && d.faces) { c.face = c.face ? 0 : 1; c.row = null; } }); log(s, p, 'Turned over ' + names(cards)); break;
    case 'down': cards.forEach(c => { c.down = !c.down; c.eyes = c.down && c.z === 'exile' ? (a.by != null ? a.by : p) : null; }); break;
    case 'attach': {
      const c = cards[0], h = s.cards[a.to]; if (!c || !h || c === h || h.z !== 'battlefield' || c.z !== 'battlefield') return state;
      const root = h.att || h.i; if (root === c.i) return state;
      unboost(s, c); c.att = root; Object.values(s.cards).forEach(x => { if (x.att === c.i) x.att = root; });
      log(s, p, 'Attached ' + nm(c) + ' to ' + nm(s.cards[root])); break;
    }
    case 'detach': cards.forEach(c => { unboost(s, c); c.att = null; }); break;
    case 'control': cards.forEach(c => { if (c.z !== 'battlefield' || c.c === a.to || !s.seats[a.to]) return; lift(s, c); c.c = a.to; c.since = s.clock; c.att = null; c.at = null; c.row = null; s.seats[a.to].battlefield.push(c.i); }); log(s, a.to, 'Took control of ' + names(cards)); break;
    case 'token': { const n = Math.min(100, Math.max(1, a.n || 1)); for (let k = 0; k < n; k++) { const c = make(s, a.def, p, 'battlefield'); c.token = true; c.since = s.clock; if (seat.bot) c.fresh = s.nextId++; c.tapped = !!a.tapped; seat.battlefield.push(c.i); }
      log(s, p, 'Made ' + n + ' ' + ((defs[a.def] || {}).name || 'token')); break; }
    case 'copy': cards.forEach(o => { const z = o.z === 'stack' ? 'stack' : 'battlefield', c = make(s, o.d, p, z); c.token = true; c.since = s.clock; c.face = o.face; if (z === 'stack') ['fx', 'aims', 'left', 'x', 'enter', 'tgt', 'half', 'kick'].forEach(k => { if (o[k] != null) c[k] = structuredClone(o[k]); }); else if (o.size) c.size = o.size; (z === 'stack' ? s.stack : seat.battlefield).push(c.i); }); log(s, p, 'Copied ' + names(cards)); break;
    case 'mill': { const l = seat.library.slice(0, a.n || 1).map(i => s.cards[i]); l.forEach(c => put(s, c, a.to || 'graveyard', a.down ? { down: true, by: a.by } : {})); log(s, p, ({ exile: 'Exiled from the top: ', battlefield: 'Put onto the battlefield from the top: ' }[a.to] || 'Milled ') + names(l)); break; }
    // after looking at the top cards: where each one went. top is in the order they'll be drawn.
    case 'arrange': {
      const go = (ids, to, pos) => (ids || []).map(i => s.cards[i]).filter(c => c && holds(s, c, p) && c.z === 'library').forEach(c => put(s, c, to, { pos: pos }));
      go((a.top || []).slice().reverse(), 'library', 0); go(a.bottom, 'library', 'bottom');
      ['hand', 'graveyard', 'exile', 'battlefield'].forEach(z => go(a[z], z));
      log(s, p, (a.as === 'scry' ? 'Scried ' : a.as === 'surveil' ? 'Surveilled ' : 'Looked at the top ') + a.n + ': ' + ['top', 'bottom', 'hand', 'graveyard', 'exile', 'battlefield'].filter(z => (a[z] || []).length).map(z => a[z].length + ' ' + z).join(', ')); break;
    }
    /* combat: attackers are declared, then blockers, then damage happens all at once */
    case 'attack': {
      const l = (a.list || []).filter(x => s.cards[x.id] && s.cards[x.id].z === 'battlefield' && s.cards[x.id].c === p && s.seats[x.to] && x.to !== p && (!s.shared || landHeld(s, defs, s.cards[x.id], x.to))); if (!l.length || s.combat) return state; (s.turn.raided = s.turn.raided || {})[p] = true;
      s.turn.phase = 'combat'; s.turn.fought = true; s.combat = { seat: p, step: 'declare', atk: l.map(x => ({ id: x.id, to: x.to, by: [] })) };
      l.forEach(x => { const c = s.cards[x.id]; if (!has(c, defs[c.d], 'vigilance')) c.tapped = true; });
      [...new Set(l.map(x => x.to))].forEach(to => log(s, p, 'Attacked ' + s.seats[to].name + ' with ' + names(l.filter(x => x.to === to).map(x => s.cards[x.id]))));
      if (seat.ring > 1 && l.some(x => bearer(s.cards[x.id]))) { log(s, p, 'The Ring: draw a card, then discard a card'); drawCards(s, p, 1); if (isHuman(seat)) ask(s, p, 'Discard a card (the Ring)'); else { const c = seat.hand.map(i => s.cards[i]).sort((x, y) => ((defs[y.d] || {}).cmc || 0) - ((defs[x.d] || {}).cmc || 0))[0]; if (c) { log(s, p, 'Discarded ' + nm(c)); put(s, c, 'graveyard', {}); } } } break;
    }
    case 'block': { // on: the attacker to block, or nothing to stop blocking
      const c = cards[0], cb = s.combat; if (!cb || !c || c.z !== 'battlefield' || c.c === cb.seat) return state;
      cb.atk.forEach(x => { x.by = x.by.filter(i => i !== c.i); }); const at = a.on && cb.atk.find(x => x.id === a.on); if (at && at.to === c.c) at.by.push(c.i); break;
    }
    case 'playon': if (!s.end) return state; s.end = null; s.on = true; s.seats.forEach((x, k) => { if (!x.fell) return; x.fell = false; x.lost = false; if (!isHuman(x)) fall(s, k); }); break; // everyone agrees the game isn't over
    case 'out': if (seat.lost) return state; seat.kept = true; if (!finale(s, [p])) fall(s, p); break; // a player gives up, or accepts they've lost
    case 'told': if (!s.combat) return state; s.combat.told = true; break; // the player's blocks are final, so their triggers can happen
    case 'blocked': if (!s.combat) return state; s.combat.step = 'damage'; break;
    case 'damage': { // over: { seat: n } replaces the damage worked out for a seat
      if (!s.combat) return state;
      const r = combatResult(s, defs), by = s.combat.seat, life = Object.assign({}, r.life, a.over);
      Object.keys(life).forEach(k => { if (life[k]) { s.seats[k].life -= life[k]; log(s, +k, 'Took ' + life[k] + ' in combat (life ' + s.seats[k].life + ')'); } });
      Object.keys(r.gain).forEach(k => { const n = r.gain[k]; if (!n) return; s.seats[k].life += n; log(s, +k, (n > 0 ? 'Gained ' : 'Lost ') + Math.abs(n) + ' life from lifelink (life ' + s.seats[k].life + ')'); });
      r.cmd.forEach(x => { const o = s.seats[x.to].cmd; o[x.from] = (o[x.from] || 0) + (a.over && a.over[x.to] != null ? Math.min(x.n, a.over[x.to]) : x.n); });
      const struck = r.hits.filter(h => !(a.over && a.over[h.to] === 0)), doomed = s.combat.atk.filter(x => bearer(s.cards[x.id]) && s.seats[by].ring > 2).flatMap(x => x.by);
      ['crown', 'lead'].forEach(k => { const h = struck.find(x => x.to === s[k]); if (h) title(s, s.cards[h.from].c, k); });
      if (s.seats[by].ring > 3 && struck.some(h => bearer(s.cards[h.from]))) s.seats.forEach((x, k) => { if (k !== by && !x.lost) { x.life -= 3; log(s, k, 'Lost 3 to the Ring (life ' + x.life + ')'); } });
      const l = r.dies.map(i => s.cards[i]); if (l.length) log(s, by, 'Died in combat: ' + l.map(nm).join(', '));
      s.combat = null; l.forEach(c => perish(s, c)); doomed.map(i => s.cards[i]).filter(c => c && c.z === 'battlefield').forEach(c => { log(s, c.c, 'Sacrificed ' + nm(c) + ' (the Ring)'); perish(s, c, null, true); }); fates(s, 'combat'); s.turn.phase = 'main2'; reach(s); break;
    }
    case 'redirect': { const c = cards[0]; if (!c || !swerve(s, c, a.to)) return state; log(s, p, nm(c) + ' now attacks ' + s.seats[a.to].name); break; }
    // by hand. in: they come back instead
    case 'phaseout': {
      const l = cards.filter(c => c.z === (a.in ? 'phased' : 'battlefield')), done = l.filter(c => (a.in ? unfade(s, c.out && c.out.with && s.cards[c.out.with] || c) : fade(s, c))); if (!l.length) return state; log(s, p, (a.in ? 'Phased in: ' : 'Phased out: ') + names(done.length ? done : l)); break;
    }
    case 'endCombat': s.combat = null; fates(s, 'combat'); s.turn.fought = true; s.turn.phase = 'main2'; reach(s); break;
    case 'hurt': cards.filter(c => c.z === 'battlefield').forEach(c => { const n = nm(c); log(s, p, a.n + ' damage to ' + n + (wound(s, c, a.n, defs) ? ', which died' : '')); }); break;
    /* what opponents do besides casting: triggers, planeswalkers, fetch lands, equipping */
    case 'trigger': {
      const c = cards[0] || (a.d2 && ghost(a, p)); if (!c) return state; (s.turn.done = s.turn.done || []).push(a.key); pay(s, a);
      if (a.life) seat.life -= a.life; if (a.d) c.counters.loyalty = Math.max(0, (c.counters.loyalty || 0) + a.d);
      a.fx.forEach(fx => effect(s, p, c, fx, defs, nm)); if (s.cards[c.i] && (a.sac || (a.d && !c.counters.loyalty)) && c.z === 'battlefield') perish(s, c, null, !!a.sac); break;
    }
    case 'sac': { const l = cards.filter(c => c.z === 'battlefield'); if (!l.length) return state; if (a.owe != null) { const o = (seat.owe || []).find(x => x.k === a.owe), ok = o ? offered(s, p, o.what, defs) : []; if (!o || l.length !== Math.min(o.n, ok.length) || l.some(c => !ok.includes(c))) return state; seat.owe = seat.owe.filter(x => x !== o); } log(s, p, 'Sacrificed ' + names(l)); l.forEach(c => { if (s.cards[c.i]) perish(s, c, null, true); }); break; }
    case 'quiet': if (!!s.quiet === !!a.val) return state; s.quiet = !!a.val; if (a.val) s.trig = (s.trig || []).filter(x => !isHuman(s.seats[x.seat])); break; // the player wants no help with triggers
    /* triggers wait in s.trig: { k, i, d, face, seat, n, to, at, by, ab }. See triggers.js. Players answer theirs at the table, opponents in bot.js */
    case 'await': (s.trig = s.trig || []).push(...a.list.map(x => Object.assign({ k: s.nextId++ }, x))); break;
    case 'pass': { const l = (s.trig || []).filter(x => !a.ks.includes(x.k)); if (l.length === (s.trig || []).length) return state; s.trig = l; break; }
    case 'fire': case 'hang': { // one of them happens. Its card may be gone by now. hang: it waits in s.hung first, so players can respond. all: it affects others
      const x = (s.trig || []).find(y => y.k === a.k); if (!x) return state; s.trig = s.trig.filter(y => y !== x); const f = s.turn.fires = s.turn.fires || {}, id = x.i + ':' + x.n; f[id] = (f[id] || 0) + 1; if (a.once) (s.turn.once = s.turn.once || []).push(x.i + ':' + x.n); const c = s.cards[x.i] || ghost({ id: x.i, d2: x.d, face: x.face }, x.seat);
      log(s, x.seat, nm(c) + ' triggered' + ((a.aims || []).length ? ' on ' + aimNames(s, a.aims, nm) : ''));
      if (a.t === 'hang') (s.hung = s.hung || []).push(Object.assign({}, x, { sl: s.stack.length, fx: a.fx || [], aims: a.aims || [], left: a.left || [], all: !!a.all })); else carry(s, x.seat, c, a, defs, nm); break;
    }
    case 'land': case 'stop': { // the trigger that was waiting last happens, or is countered
      const x = (s.hung || []).pop(); if (!x) return state; const c = s.cards[x.i] || ghost({ id: x.i, d2: x.d, face: x.face }, x.seat); if (a.t === 'stop') log(s, p, 'Countered the trigger from ' + nm(c)); else carry(s, x.seat, c, x, defs, nm); break;
    }
    case 'use': { // a player's ability, with its targets chosen. d: loyalty; tap, sac: parts of the cost the app can pay
      const c = cards[0]; if (!c || c.z !== 'battlefield') return state; const n = nm(c); if (a.tap) c.tapped = true; if (a.d) c.counters.loyalty = Math.max(0, (c.counters.loyalty || 0) + a.d);
      log(s, p, 'Used ' + n + (a.x != null ? ', X = ' + a.x + (a.aims.length ? ',' : '') : '') + (a.aims.length ? ' on ' + aimNames(s, a.aims, nm) : '')); carry(s, p, c, a, defs, nm); if (s.cards[c.i] && c.z === 'battlefield' && (a.sac || (a.d && !c.counters.loyalty))) perish(s, c, null, !!a.sac); break;
    }
    case 'door': { const c = cards[0], w = c && c.door; if (!w || c.z !== 'battlefield' || c.c !== p) return state; c.door = null; if (!a.yes || (w.pay && seat.life < w.pay)) { log(s, p, nm(c) + ' enters tapped'); break; } open(s, c, w, defs, (q, t) => log(s, q, t)); break; } // life paid or a card shown, so a land isn't tapped
    case 'stay': { const c = cards[0]; if (!c || !c.back || c.o !== p) return state; c.back = false; log(s, p, nm(c) + ' stays in ' + (c.z === 'exile' ? 'exile' : 'the graveyard')); break; } // a commander that isn't going back to the command zone
    case 'kind': { const c = cards[0], k = String(a.kind || '').trim(); if (!c || c.z !== 'battlefield' || c.c !== p || !/^[A-Za-z][A-Za-z'-]{1,19}$/.test(k)) return state; typed(s, c, k[0].toUpperCase() + k.slice(1), defs); break; } // its creature type
    case 'found': { const q = (seat.find || []).find(x => x.k === a.k); if (!q) return state; seat.find = seat.find.filter(x => x !== q); fetched(s, p, q, a.ids || [], nm); break; }
    case 'rise': { // encore, unearth and the like, from the graveyard. The cost is up to the player
      const c = cards[0], r = c && c.z === 'graveyard' && holds(s, c, p) && rises(defs[c.d]); if (!r) return state; const n = nm(c), d = c.d; log(s, p, r.how[0].toUpperCase() + r.how.slice(1) + ': ' + n);
      if (r.how === 'unearth') { put(s, c, 'battlefield', { seat: p }); c.since = -1; c.fate = { do: 'exile', at: 'end', leave: true }; break; }
      put(s, c, 'exile', {}); if (r.how !== 'encore') { mint(s, p, c, d, 1, r.how === 'eternalize' ? { size: [4, 4] } : {}, defs); break; }
      s.seats.forEach((x, k) => { if (k !== p && !x.lost) mint(s, p, c, d, 1, { haste: true, fate: { do: 'sac', at: 'end' } }, defs).forEach(t => command(t, { goad: false, by: p, to: k, until: 'turn' })); }); break;
    }
    // a door of a Room: paid for, or (hand) just opened or shut by a player
    case 'unlock': {
      const c = cards[0], d = c && defs[c.d], k = a.side; if (!c || c.z !== 'battlefield' || c.down || !isRoom(d) || (k !== 0 && k !== 1) || (c.c !== p && !a.hand)) return state; const on = openSides(c), bit = 1 << k, open = !(on & bit); if (!a.hand && !open) return state;
      pay(s, a); c.open = on ^ bit; const n = doors(d)[k].name; log(s, p, (open ? 'Unlocked ' : 'Locked ') + n + (open && c.open === 3 ? ': the whole Room is open' : '')); break;
    }
    // cards put where a player likes, or back in line. at: how far along its row each one is
    case 'layout': { seat.free = !!a.free; seat.battlefield.forEach(i => { const c = s.cards[i], v = (a.at || {})[i]; c.at = a.free && typeof v === 'number' ? Math.max(0, Math.min(1, v)) : null; }); if (Array.isArray(a.ids)) { const l = a.ids.filter(i => seat.battlefield.includes(i)); seat.battlefield = l.concat(seat.battlefield.filter(i => !l.includes(i))); } break; }
    // a look at the top of another player's library, once they've said yes
    case 'dig': { const f = s.seats[a.foe]; if (s.shared || !f || f.lost || f.kind !== 'deck' || !Number.isInteger(a.n) || a.n < 1) return state; const ids = f.library.slice(0, a.n); if (!ids.length) return state; log(s, p, 'Is looking at the top ' + (ids.length === 1 ? 'card' : ids.length + ' cards') + ' of ' + (a.foe === p ? 'their own' : f.name + '\u2019s') + ' library'); s.todo = { k: s.nextId++, p, seat: p, i: '', d: '', face: 0, spell: false, rest: [], what: 'dig', ids, foe: a.foe, back: 'top' }; break; }
    case 'level': { const c = cards[0], n = c && nextLevel(defs[c.d], c); if (!n || c.c !== p) return state; pay(s, a); c.counters.level = n.n; log(s, p, nm(c) + ' is now level ' + n.n); break; }
    case 'equip': { const c = cards[0], h = s.cards[a.to]; if (!c || !h || h.z !== 'battlefield' || c.z !== 'battlefield') return state; (s.turn.done = s.turn.done || []).push(a.key); pay(s, a); boost(s, c, h, a); log(s, p, 'Equipped ' + nm(h) + ' with ' + nm(c)); break; }
    case 'discard': if (cards.length) { log(s, p, 'Discarded ' + names(cards)); cards.forEach(c => put(s, c, 'graveyard', {})); break; } for (let k = 0; k < (a.n || 1) && seat.hand.length; k++) { const c = s.cards[seat.hand[Math.floor(rnd(s) * seat.hand.length)]]; log(s, p, 'Discarded ' + nm(c)); put(s, c, 'graveyard', {}); } break;
    case 'roll': log(s, p, a.sides === 2 ? 'Coin: ' + (rnd(s) < .5 ? 'heads' : 'tails') : 'd' + a.sides + ': ' + (1 + Math.floor(rnd(s) * a.sides))); break;
    default: return state;
  }
  return settle(s, defs);
}
/** Power and toughness as they stand, with counters and temporary changes, or null when the card has none. */
export function ptOf(c, def) {
  const f = c.down ? { p: '2', q: '2' } : c.size ? { p: String(c.size[0]), q: String(c.size[1]) } : face(def, c);
  const n = (c.counters['+1/+1'] || 0) - (c.counters['-1/-1'] || 0);
  if (f.p == null) return null; const [bp, bq] = (c.z === 'battlefield' && c.plus) || [0, 0]; // from other cards
  const add = (v, d) => (/^-?\d+$/.test(v) ? String(+v + d) : d ? v + (d > 0 ? '+' : '') + d : v);
  return { p: add(f.p, n + c.mod[0] + bp), q: add(f.q, n + c.mod[1] + bq), changed: !!(n || c.mod[0] || c.mod[1] || bp || bq || c.size) };
}
