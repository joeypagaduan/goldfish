// What comes from another player's browser is only used when it has the right shape. A host runs the game for everyone, so guests check everything the host sends, and the host checks what a move left behind.
import { PLACES, WHATS } from './tale.js';
const PILES = ['library', 'hand', 'battlefield', 'graveyard', 'exile', 'command'], ZONES = PILES.concat('stack');
const obj = x => !!x && typeof x === 'object' && !Array.isArray(x), num = v => typeof v === 'number' && Number.isFinite(v), str = v => typeof v === 'string', list = (l, f, most) => Array.isArray(l) && l.length <= (most || 5000) && l.every(f), maybe = (v, f) => v == null || f(v), own = (o, f) => obj(o) && Object.keys(o).every(k => f(o[k], k));
const amounts = o => own(o, num), cardId = i => str(i) && /^[a-z]\d{1,9}$/.test(i);
/** A game in progress: totals are numbers, piles are lists of cards, and everyone and everything mentioned exists. */
export function gameOk(s) {
  if (!obj(s) || !Array.isArray(s.seats) || s.seats.length < 1 || s.seats.length > 8 || !obj(s.cards) || !obj(s.turn)) return false; const seat = p => Number.isInteger(p) && p >= 0 && p < s.seats.length;
  const words = l => maybe(l, x => list(x, str)), land = w => /^(Plains|Island|Swamp|Mountain|Forest)$/.test(w);
  return list(s.seats, x => obj(x) && str(x.name) && str(x.kind) && num(x.life) && maybe(x.mulls, num) && maybe(x.ring, num) && ['counters', 'cmd', 'tax', 'mana'].every(k => amounts(x[k])) && PILES.every(z => list(x[z], i => i === null || cardId(i))) && maybe(x.find, l => list(l, q => obj(q) && num(q.k) && num(q.n))) && maybe(x.bot, b => obj(b) && maybe(b.aggro, num) && maybe(b.inter, num)))
    && own(s.cards, (c, i) => obj(c) && c.i === i && cardId(i) && str(c.d) && seat(c.o) && seat(c.c) && ZONES.includes(c.z) && amounts(c.counters) && list(c.mod, num, 2) && c.mod.length === 2 && maybe(c.x, num) && maybe(c.face, num) && maybe(c.att, str) && maybe(c.kind, str) && maybe(c.bear, seat) && maybe(c.door, w => obj(w) && maybe(w.pay, num) && maybe(w.show, str)) && maybe(c.hack, l => list(l, h => obj(h) && list(h.w, land, 2) && h.w.length === 2, 40)))
    && maybe(s.todo, t => obj(t) && num(t.k) && seat(t.p) && seat(t.seat) && /^(order|tell|back|toss|name|drop|word|sift|wake|home|pluck|peek)$/.test(t.what) && str(t.d) && maybe(t.n, num) && maybe(t.at, cardId) && maybe(t.ids, l => list(l, cardId, 99)) && maybe(t.ok, l => list(l, cardId, 99)) && maybe(t.foe, seat) && maybe(t.to, z => /^(bottom|graveyard)$/.test(z)) && maybe(t.words, l => list(l, land, 5))) && maybe(s.extra, l => list(l, seat, 99))
    && maybe(s.crown, seat) && maybe(s.lead, seat) && num(s.turn.n) && seat(s.turn.seat) && str(s.turn.phase) && list(s.stack, i => cardId(i) && !!s.cards[i]) && list(s.log, l => obj(l) && str(l.text) && seat(l.p) && maybe(l.by, seat) && maybe(l.n, num), 1e5)
    && maybe(s.combat, b => obj(b) && seat(b.seat) && str(b.step) && list(b.atk, a => obj(a) && cardId(a.id) && seat(a.to) && list(a.by, cardId))) && [s.trig, s.hung].every(l => maybe(l, x => list(x, t => obj(t) && seat(t.seat) && maybe(t.k, num) && maybe(t.n, n => num(n) || (str(n) && /^[\w:.-]{0,24}$/.test(n))) && words(t.left))));
}
/** A card's details: words are words, and nothing is nested deeper than a list of words or its other faces. */
export const cardOk = (d, face) => obj(d) && str(d.name) && own(d, (v, k) => (k === 'faces' ? face !== true && maybe(v, l => list(l, f => cardOk(f, true), 6)) : k === 'cmc' ? maybe(v, num) : /^(name|type|text|cost|img)$/.test(k) ? maybe(v, str) : v == null || str(v) || num(v) || typeof v === 'boolean' || list(v, str, 400)));
const ints = l => maybe(l, x => list(x, Number.isInteger, 20));
const KINDS = {
  state: m => gameOk(m.state) && Number.isInteger(m.game) && own(m.defs, d => cardOk(d)) && maybe(m.mats, l => list(l, x => maybe(x, str), 8)) && list(m.acts, a => obj(a) && str(a.t)) && maybe(m.tales, l => list(l, t => obj(t) && Number.isInteger(t.p) && !!m.state.seats[t.p] && WHATS.includes(t.what) && num(t.n) && maybe(t.by, str) && list(t.parts, q => obj(q) && PLACES.includes(q.to) && Number.isInteger(q.n) && q.n > 0 && q.n <= 1000 && maybe(q.d, d => list(d, str, 9)), 8), 12)) && maybe(m.toks, l => list(l, str))
    && obj(m.live) && Number.isInteger(m.live.me) && m.live.me >= -1 && m.live.me < m.state.seats.length && maybe(m.live.by, Number.isInteger) && maybe(m.live.hold, Number.isInteger) && ['need', 'slow', 'open'].every(k => ints(m.live[k])) && list(m.live.on, x => typeof x === 'boolean', 8) && str(m.live.code),
  room: m => list(m.seats, x => obj(x) && str(x.name) && maybe(x.photo, str) && maybe(x.bot, b => obj(b)) && maybe(x.deck, d => obj(d) && str(d.name) && num(d.n) && list(d.cmd, str, 8) && maybe(d.img, str)), 8) && m.seats.length > 0 && Number.isInteger(m.me) && m.me >= -1 && m.me < m.seats.length && maybe(m.ask, p => Number.isInteger(p) && p >= 0 && p < m.seats.length) && num(m.max) && num(m.life) && list(m.fans, x => obj(x) && str(x.name), 100),
  chat: m => list(m.list, x => obj(x) && str(x.text) && maybe(x.who, str) && maybe(x.p, Number.isInteger), 200),
  doing: m => list(m.list, d => obj(d) && Number.isInteger(d.p) && d.p >= 0 && d.p < 8 && /^(search|look|scry|surveil)$/.test(d.what) && num(d.n) && maybe(d.by, str), 8),
  react: m => Number.isInteger(m.e) && Number.isInteger(m.p) && str(m.who),
  voice: m => list(m.list, x => obj(x) && str(x.id) && str(x.name) && Number.isInteger(x.p), 100),
  decklist: m => Number.isInteger(m.seat) && Number.isInteger(m.game) && str(m.name) && list(m.rows, r => obj(r) && str(r.name) && str(r.type) && num(r.n) && num(r.cmc), 500),
  no: m => str(m.text), bye: m => str(m.text), over: m => str(m.id), rtc: m => str(m.from) && obj(m.d),
};
/** Whether a message from the host is one we know, and makes sense. */
export const messageOk = m => { try { return obj(m) && Object.hasOwn(KINDS, m.k) && KINDS[m.k](m) === true; } catch (e) { return false; } };
/** Whether a move only names cards and players the way the app does. */
export const moveOk = (a, seats) => maybe(a.costs, c => obj(c) && maybe(c.toss, l => list(l, str, 99)) && maybe(c.sac, l => list(l, str, 99))) && maybe(a.off, l => list(l, str, 99)) && maybe(a.ids, l => list(l, str, 500)) && maybe(a.id, str) && maybe(a.seat, p => Number.isInteger(p) && p >= 0 && p < seats) && (a.t !== 'control' || (Number.isInteger(a.to) && a.to >= 0 && a.to < seats)) && (a.t !== 'move' || ZONES.includes(a.to)) && (a.t !== 'title' || /^(crown|lead)$/.test(a.what)) && (a.t !== 'tempt' || a.d === 1 || a.d === -1);
