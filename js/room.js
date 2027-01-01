// A live game as the host's browser runs it: who sits where, whose move is allowed, who still has to answer, and what each player may see.
// People watching (fans) get the same news with every hand hidden, unless its player shows it.
// No screen or network code. Messages come in through handle(), and go out through send(token, message).
// Computer opponents play from here too: bot.js decides, and pilot() does it after a pause.
import { tidySleeve } from './backs.js';
import { at, stopAt, spend, tidyStops, waved, leaves, onward, wantsStep } from './steps.js';
import { newGame, reduce, nextUp, drawWaiting, seer } from './engine.js';
import { answer as reply_ } from './answers.js';
import { choose } from './pool.js';
import { botSeat, think, touches } from './bot.js';
import { rowsOf } from './study.js';
import { tales } from './tale.js';
import { cardOk, gameOk, moveOk } from './guard.js';

const BEAT = 130; // the pause between steps that go by on their own
export const MAX = 5, FANS = 8; // players at a table, and people watching
/** Stands in for a face-down card that isn't yours. */
export const DOWN = { id: '~down', name: 'Face-down card', type: 'Creature', text: '', cost: '', p: '2', q: '2', cmc: 0 };
const OWN = /^(waive|draw|shuffle|mulligan|keep|arrange|mana|sortHand|handOrder|discard|fire|pass|await|out|cast|use|told|kind|found|rise|stay|decide|cycle|door|bearer|level|layout|order|unlock)$/, TURN = /^(nextTurn|phase|attack|blocked|damage|endCombat)$/;
const ANY = /^(move|mill|tap|untapAll|must|freeze|life|cmdDamage|seatCounter|title|tempt|tax|counter|mod|clearMod|flip|down|attach|detach|control|token|copy|hurt|sac|edict|roll|block|playon|redirect|phaseout)$/;
const clip = (v, n) => String(v == null ? '' : v).replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, n);
const num = v => v == null || (typeof v === 'number' && isFinite(v) && Math.abs(v) < 1e6);
/** Amounts have to be numbers: they're shown as they are, and added up. */
export function sane(x, deep) {
  if (Array.isArray(x)) return x.length < 500 && x.every(y => sane(y, true)); if (typeof x === 'string') return x.length < 4000; if (!x || typeof x !== 'object') return num(x) || typeof x === 'boolean';
  return Object.entries(x).every(([k, v]) => k !== '__proto__' && (/^(n|p|q|x|life|sides|seat|times)$/.test(k) || (k === 'd' && !deep) ? num(v) : sane(v, true)));
}
/** A deck as a player sends it, or null. */
export function deckOf(d) {
  const list = l => (Array.isArray(l) ? l.filter(i => typeof i === 'string' && i !== '__proto__' && Object.hasOwn(d.cards, i) && cardOk(d.cards[i])).slice(0, 300) : []); if (!d || typeof d.cards !== 'object' || !d.cards) return null;
  const x = { id: clip(d.id, 60), name: clip(d.name, 80) || 'A deck', commanders: list(d.commanders).slice(0, 4), main: list(d.main), tokens: list(d.tokens), cards: {} };
  x.commanders.concat(x.main, x.tokens).forEach(i => { x.cards[i] = d.cards[i]; }); return x.main.length > 6 ? x : null;
}
export const newRoom = (code, name) => ({ v: 1, code: code, game: 0, fmt: 'commander', life: 40, seats: [{ name: clip(name, 24) || 'Host', token: 'host', deck: null, prefs: {}, mat: null }], g: null, defs: {}, oks: [], key: '', hold: null, ending: false, open: [] });
/** max: seats. list: others can see this table. lock: nobody may watch. done: how the last game ended, for everyone's stats. ms: how long this game has been played. */
const MORE = () => ({ max: 4, list: true, lock: false, walk: null, gate: '', chat: [], said: 0, barred: [], done: null, ms: 0, at: 0 });
/** A small picture someone chose, or nothing. */
export const photoOf = v => (typeof v === 'string' && v.length <= 20000 && /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(v) ? v : '');

/** R: the room, which can be saved and picked up later. changed() runs whenever it should be saved. roll(n): a random number below n. */
/** later(f, ms): runs f after a pause, and gives a way to call it off. */
const soon = (f, ms) => { const t = setTimeout(f, ms); return () => clearTimeout(t); };
export function openRoom(R, send, changed, roll, later = soon) {
  Object.entries(MORE()).forEach(([k, v]) => { if (R[k] === undefined) R[k] = v; }); // tables saved by an older version
  R.ask = null; let past = []; const here = new Set(), voice = new Map(), told = new Map(), fans = new Map(), busy = new Map(); // who's connected, which cards each has been given, who's watching, and how fast each is writing
  const seatOf = token => R.seats.findIndex(x => x.token === token), nameOf = p => R.seats[p].name, on = p => here.has(R.seats[p].token), sim = p => !!R.seats[p] && !!R.seats[p].bot, near = p => sim(p) || on(p);
  const playing = () => (R.g ? R.g.seats.map((x, p) => p).filter(p => !R.g.seats[p].lost) : []), awake = () => playing().filter(on);
  const everyone = m => { R.seats.forEach((x, p) => { if (on(p)) send(x.token, m); }); fans.forEach((f, t) => send(t, m)); }, called = token => (seatOf(token) < 0 ? fans.get(token) : R.seats[seatOf(token)]).name;
  const no = (p, text) => { if (text && R.seats[p]) send(R.seats[p].token, { k: 'no', text: text }); };

  /** With a shared deck, everyone plays the host's. */
  const one = () => R.fmt === 'shared', deckAt = x => (one() ? R.seats[0].deck : x.deck);
  /** The shared library is hidden from everyone. What a player may see of it, while they look or search: a set of cards, or true for all of it. seen_: what they saw last, which they may still move. */
  const glance = new Map(), seen_ = new Map(), glimpsed = (m, p, i) => { const t = p < 0 ? null : R.seats[p].token, x = m.get(t); return x === true || (!!x && x.has(i)); };

  /* ---------- waiting for each other ---------- */
  /** Who asked for a pause at this step of someone else's turn and hasn't let it go on. R.gate: the step that's being held open for them. */
  const here_ = () => R.g.clock + R.g.turn.phase, pausers = () => (waved(R.g) ? [] : awake().filter(q => q !== R.g.turn.seat && stopAt(R.seats[q].stops, R.g.turn.seat, R.g.turn.phase, R.g.clock)));
  /** Players who could do something before this step ends, and want to be asked. x.prio: 0 for every step, 1 for combat and the end step. x.ff: they're passing until their next turn. */
  let able = { g: null }; const could = q => { if (able.g !== R.g) able = { g: R.g, m: new Map() }; if (!able.m.has(q)) able.m.set(q, !!reply_(R.g, R.defs, q, null, false)); return able.m.get(q); };
  let kept = { k: '', l: [] }; // who was asked about this step. Tapping their lands for something doesn't take them off again
  const unkeep = p => { kept.l = kept.l.filter(q => q !== p); };
  const waiters = () => (waved(R.g) ? [] : awake().filter(q => q !== R.g.turn.seat && ((!R.seats[q].ff && kept.k === R.key && kept.k === 'p' + here_() && kept.l.includes(q)) || stopAt(R.seats[q].stops, R.g.turn.seat, R.g.turn.phase, R.g.clock) || (!R.g.shared && !R.seats[q].ff && wantsStep(R.seats[q].prio, R.g.turn.phase) && could(q)))));
  /** What the table is waiting on: a spell, blocks, or the end of a turn, and who gets a say. */
  function asks() {
    const g = R.g; if (!g || !g.started || g.todo || g.end) return null; const but = q => awake().filter(p => p !== q);
    const h = (g.hung || []).slice(-1)[0]; if (h && g.stack.length <= h.sl) return { what: 'trig', key: 't' + h.k, by: h.seat, who: but(h.seat).filter(p => h.all || R.seats[p].every) };
    if (g.stack.length) { const i = g.stack[g.stack.length - 1]; return { what: 'stack', key: 's' + i + ':' + g.stack.length, by: g.cards[i].c, who: but(g.cards[i].c) }; }
    if (g.combat && g.combat.step === 'declare' && botsIn()) return null; // they're choosing blocks
    if (g.combat) return { what: 'fight', key: 'f' + g.clock + ':' + g.combat.seat + (g.combat.turns ? ':' + g.combat.turns : ''), by: g.combat.seat, who: but(g.combat.seat) };
    if (R.gate && R.gate === here_()) { const w = waiters(); if (w.length) return { what: 'step', key: 'p' + R.gate, by: g.turn.seat, who: w }; }
    return R.ending ? { what: 'end', key: 'e' + g.clock, by: g.turn.seat, who: but(g.turn.seat) } : null;
  }
  /** Players answer one after the other, in turn order from whoever it's about. Blocks are everyone's at once. */
  const inTurn = a => { const n = R.g.seats.length; return a.who.slice().sort((x, y) => (x - a.by + n) % n - (y - a.by + n) % n); }, open_ = a => a.who.filter(q => !R.oks.includes(q)), up = a => (a.what === 'fight' ? open_(a) : inTurn(a).filter(q => !R.oks.includes(q)).slice(0, 1));
  /** Still to come: they don't hear who has passed, or who is thinking. */
  const later_ = (a, p) => !!a && a.who.includes(p) && !R.oks.includes(p) && !up(a).includes(p);
  const byHand = new Set(); // who passed on this themselves
  const slow = () => [...new Set((R.g.trig || []).map(x => x.seat).concat(R.g.todo ? R.g.todo.p : [], R.g.seats.map((x, p) => p).filter(p => (R.g.seats[p].owe || []).length && !R.g.seats[p].lost)))].filter(on), botsIn = () => playing().some(sim); // still dealing with their triggers
  const owes = p => (R.g.trig || []).some(x => x.seat === p && !(R.g.stack.length > x.sl)), busyNow = () => slow().concat(playing().filter(p => sim(p) && owes(p)));
  function current() { const a = asks(), k = a ? a.key : ''; if (k !== R.key) { R.key = k; R.oks = []; byHand.clear(); kept = { k, l: a && a.what === 'step' ? a.who : [] }; } return a; }
  /** Carries on for as long as everyone has said yes. */
  function progress() {
    for (let k = 0; k < 60; k++) {
      if (R.g && R.g.started && R.g.turn.over && !R.g.todo && playing().length > 1) { R.ending = false; if (!apply([turnTo()], R.g.turn.seat, true)) return; continue; } // a spell ended the turn
      const a = current(); if (!a || R.hold != null || slow().length || a.who.some(p => !R.oks.includes(p))) return;
      if (a.what === 'trig') { if (!apply([{ t: 'land', seat: a.by }], a.by, true)) return; continue; }
      if (a.what === 'step') { a.who.forEach(used); R.gate = ''; if (!apply([{ t: 'wave', seat: a.by }], a.by, true)) return; continue; }
      if (botMove()) return pilot();
      if (a.what === 'stack') { if (!apply([{ t: 'resolve', id: R.g.stack[R.g.stack.length - 1], seat: a.by }], a.by, true)) return; }
      else if (a.what === 'fight') { if (R.g.combat.told || !apply([{ t: 'told', seat: a.by }], a.by, true)) return; if (!slow().length) return; }
      else { R.ending = false; pausers().forEach(used); apply([turnTo()], a.by, true); return; }
    }
  }
  const used = q => { R.seats[q].stops = spend(R.seats[q].stops, R.g.turn.seat, R.g.turn.phase, R.g.clock); };
  /* ---------- going through the steps ---------- */
  /** The next step for a person whose turn moves along by itself. R.walk: how far it goes, or 'next' to end the turn. { gate }: someone wants a pause first; { end }: it's time to end the turn. */
  function stride() {
    const g = R.g; if (shut || !g || !g.started || g.end || g.turn.over || R.hold != null || R.ending || g.todo || g.stack.length || (g.hung || []).length || g.combat || sim(g.turn.seat) || busyNow().length || asks()) return null;
    const k = at(g.turn.phase), goal = R.walk === 'next' ? 5 : R.walk ? at(R.walk) : k; if ((k < goal || (g.turn.phase === 'combat' && !g.turn.fought)) && waiters().length) return { gate: true };
    if (k >= goal) { if (R.walk === 'next') return { end: true }; R.walk = null; return null; } return drawWaiting(g) ? null : onward(g, R.seats[g.turn.seat].prefs);
  }
  /** Takes that step. by: the player who asked for it just now, so taking back a move comes back to before it. */
  function step(m, by) {
    if (m.gate) { R.gate = here_(); current(); show(); return progress(); } if (m.end) { R.ending = true; R.walk = null; current(); show(); return progress(); } apply([m], R.g.turn.seat, !by); progress();
  }
  let gait = false;
  function stroll() { if (gait) return; const m = stride(); if (!m) return; if (m.gate || m.end) return step(m); gait = true; later(() => { gait = false; const x = stride(); if (x) step(x); }, BEAT * [2.6, 1.7, .6][R.seats[R.g.turn.seat].pace == null ? 1 : R.seats[R.g.turn.seat].pace]); }
  /** Someone's turn stops at a step they marked on their own turn. */
  function halt() { const T = R.g.turn.seat, x = R.seats[T], ph = R.g.turn.phase; if (stopAt(x.stops, T, ph, R.g.clock)) { x.stops = spend(x.stops, T, ph, R.g.clock); return true; } return ph === 'upkeep' && !!x.prefs.stopAtUpkeep; }
  /* ---------- computer opponents ---------- */
  let due = null, lag = 0, stuck = null, shut = false; // the move that's coming, since when a player has been busy with triggers, and a state nobody's move changed
  /** What a computer opponent does next, or null while it's waiting for someone. */
  function botMove() {
    const g = R.g; if (shut || !g || !g.started || R.hold != null || g === stuck || !(botsIn() || sim(g.turn.seat)) || playing().length < 2) return null; if (slow().length && Date.now() - lag < 30000) return null;
    const a = asks(); if (a && (a.what === 'trig' || a.what === 'step')) return null; const T = g.turn.seat, m = think(g, R.defs, { ending: R.ending && !sim(T) }), t = m && !m.next ? [].concat(m.act)[0].t : '';
    if (t && !/^(resolve|damage)$/.test(t) && !(t === 'nextTurn' && R.ending)) return m;
    const c = g.combat; return c && c.step === 'damage' && c.told && sim(c.seat) && !a.who.some(p => !R.oks.includes(p)) && (!g.stack.length) ? { who: c.seat, act: { t: 'damage', seat: c.seat }, ms: 700 } : null;
  }
  /** Lines up the next move. It's worked out again when the time comes, since things may have changed. */
  function pilot() {
    if (due || shut) return; const m = botMove(); if (!m) { if (R.g && R.g.started && botsIn() && slow().length) due = later(() => { due = null; pilot(); }, 5000); return; }
    due = later(() => {
      due = null; const x = botMove(); if (!x) return pilot(); let l = [].concat(x.act); if (sim(R.g.turn.seat) && l[0].t !== 'nextTurn' && !R.g.stack.length && leaves(R.g, l) && waiters().length) { R.gate = here_(); current(); show(); return progress(); } if (l[0].t === 'draw') l[0] = Object.assign({}, l[0], { linger: true }); if (l[0].t === 'nextTurn') { R.ending = true; current(); show(); return progress(); }
      if (l[0].t === 'fire' && (x.ask || playing().some(p => on(p) && R.seats[p].every))) l = [Object.assign({}, l[0], { t: 'hang', all: !!x.ask })];
      if (!apply(l, x.who, true)) { stuck = R.g; if (sim(R.g.turn.seat) && !R.ending) { R.ending = true; current(); show(); } } progress(); pilot();
    }, m.ms * [2.6, 1.7, .6][R.seats[0].pace == null ? 1 : R.seats[0].pace]);
  }
  /** Whether a player's trigger does something to anyone else, so they get to respond. */
  function reaches(p, a) {
    const g = R.g, other = i => g.cards[i] && g.cards[i].c !== p; if ((a.aims || []).some(x => (x.p != null ? x.p !== p : other(x.i)))) return true;
    return (a.fx || []).some(f => (f.tgt ? other(f.tgt) : f.k === 'drain' ? f.to !== p && !(f.n < 3) : /^(edict|discard|mill|wipe|goad|must)$/.test(f.k) && f.to !== p)) || /\b(opponents?|players?|each|all|target)\b/i.test((a.left || []).join(' '));
  }
  /** The next turn, the way its player likes it. */
  function turnTo() { return Object.assign({ t: 'nextTurn' }, R.seats[nextUp(R.g)].prefs, { stopAtUpkeep: true }); }
  /** A player who left in the middle of a choice: after a while it's made for them. */
  const unstick = () => later(() => { const t = R.g && R.g.todo; if (!t || near(t.p)) return; apply([choose(R.g, R.defs)], t.p, true); progress(); }, 20000);

  /* ---------- moves ---------- */
  /** Why a player can't do something, or null when they can. '' is a quiet no, for a move that came too late. */
  function check(a, p) {
    if (!moveOk(a, R.g.seats.length)) return 'That didn\u2019t work.'; const g = R.g, seat = a.seat == null ? g.turn.seat : a.seat, cards = (a.ids || (a.id ? [a.id] : [])).map(i => g.cards[i]).filter(Boolean), T = g.turn.seat;
    if (!g.seats[seat] || !sane(a)) return 'That didn\u2019t work.'; if (a.t === 'playon') return ''; if (g.end && a.t !== 'roll') return 'The game is over.'; if (g.seats[p].lost && a.t !== 'roll') return 'You\u2019re out of this game.'; if (!g.started && !/^(keep|mulligan|out|roll)$/.test(a.t)) return 'Everyone has to keep a hand first.';
    if (a.t === 'decide') return g.todo && g.todo.p === p && g.todo.k === a.k ? null : ''; if (g.todo && !/^(out|life|roll|sortHand|handOrder|counter|seatCounter|tap|mana|door|title|tempt|bearer|layout|order)$/.test(a.t)) return g.todo.p === p ? 'Finish your choice first.' : nameOf(g.todo.p) + ' is choosing something.';
    if (cards.some(c => (c.z === 'hand' && c.o !== p) || (c.z === 'library' && (g.shared ? !glimpsed(seen_, p, c.i) : c.o !== p)))) return g.shared && cards.some(c => c.z === 'library') ? 'Look at those cards first.' : 'You can\u2019t do that with ' + nameOf(cards[0].o) + '\u2019s hidden cards.';
    if (a.t === 'mill' && a.down && seat !== p) return 'Ask to look at the top of ' + nameOf(seat) + '\u2019s library first.'; // face down, only you would know them
    if ([].concat(a.fx || []).some(f => f && (f.k === 'dredge' || f.k === 'until' || (f.k === 'ask' && f.what === 'dig')))) { const x = a.t === 'fire' ? (g.trig || []).find(y => y.k === a.k) : cards[0], d = x && R.defs[x.d]; if (!d || !/\blibrary\b/i.test([d.text, ...(d.faces || []).map(y => y.text)].join(' '))) return 'That didn\u2019t work.'; }
    if (OWN.test(a.t) || (a.t === 'sac' && a.owe != null)) { if (sim(seat) && /^(draw|discard)$/.test(a.t)) return null; if (seat !== p) return 'Only ' + nameOf(seat) + ' can do that.'; if (/^(fire|pass)$/.test(a.t)) { const l = (g.trig || []).filter(x => (a.t === 'fire' ? x.k === a.k : (a.ks || []).includes(x.k))); return l.length && l.every(x => x.seat === p) ? null : ''; } if (/^(use|order)$/.test(a.t) && cards.some(c => c.c !== p)) return 'You don\u2019t control that.'; return null; }
    if (TURN.test(a.t)) {
      if (R.gate && R.gate === here_() && p === T && !g.stack.length && waiters().length) return pausers().length ? pausers().map(nameOf).join(' and ') + ' paused the game here.' : waiters().map(nameOf).join(' and ') + ' can still respond.';
      if (p !== T) return 'It\u2019s ' + nameOf(T) + '\u2019s turn.'; if (R.hold != null && R.hold !== p) return nameOf(R.hold) + ' asked you to hold on.';
      if (a.t === 'nextTurn' || a.t === 'damage' || a.t === 'attack' || a.t === 'phase') { if (g.stack.length) return 'Something is still on the stack.'; if ((g.hung || []).length) return 'A trigger is still waiting for an answer.'; const l = busyNow(); if (l.length) return l[0] === p ? 'Deal with your triggers first, or skip them.' : nameOf(l[0]) + ' is dealing with triggers.'; }
      if (/^(nextTurn|phase)$/.test(a.t) && g.combat) return 'Finish combat first.'; if (a.t === 'damage') { const w = asks(); if (!w || w.what !== 'fight') return ''; if (w.who.some(q => !R.oks.includes(q)) || !g.combat.told) return 'Wait for ' + w.who.filter(q => !R.oks.includes(q)).map(nameOf).join(' and ') + ' first.'; } return null;
    }
    if (a.t === 'block') return cards[0] && cards[0].c !== p ? 'You don\u2019t control that creature.' : g.combat && g.combat.told ? 'Blocks are already set.' : null;
    if (a.t === 'redirect' && g.combat && g.combat.told) return 'Blocks are already set.';
    return ANY.test(a.t) ? null : 'That can\u2019t be done in a live game.';
  }
  /** Notes in the log who did something to another player's side. */
  function stamp(g, seat, p) { for (let j = g.log.length - 1; j >= 0 && !g.log[j].m; j--) { g.log[j].m = 1; if (g.log[j].p === seat && !g.log[j].seq) g.log[j].by = p; } }
  /** Does moves, remembers how to take them back, and shows everyone. sys: the table did it, because of player p. */
  function apply(acts, p, sys) {
    const was = R.g, told_ = []; let g = was;
    try { for (const a of acts) { const n = g; g = reduce(g, a, R.defs); if (g !== n) told_.push(...tales(n, g, a)); if (g !== n) stamp(g, !sys && a.seat != null && a.seat !== p ? a.seat : null, p); } } catch (e) { console.error(e); return false; }
    if (g === was || !gameOk(g)) return false; const t = Date.now(); R.ms += Math.max(0, Math.min(t - R.at, 600000)); R.at = t; const run = acts.length === 1 && acts[0].run != null ? acts[0].run : null, l_ = past[past.length - 1]; const top_ = past.findLast(x => !x.sys), tidy = !sys && acts.every(a => /^(order|layout)$/.test(a.t)) && top_ && top_.p !== p; // moving your cards around leaves someone else's Undo alone
    if (!tidy && !(run != null && !sys && l_ && l_.p === p && l_.run === run)) past.push({ g: was, p: p, sys: !!sys, run }); if (past.length > 80) past.shift(); R.g = g; if (g.started && (g.clock !== was.clock || !was.started)) { R.gate = ''; R.ending = false; R.walk = sim(g.turn.seat) || halt() ? null : 'main1'; } else if (g.turn.phase !== was.turn.phase && R.walk && halt()) R.walk = null; current(); show(was, acts, told_.slice(0, 12)); return true;
  }
  function moves(p, m) {
    const acts = (Array.isArray(m.acts) ? m.acts : []).slice(0, 40).filter(a => a && typeof a === 'object' && typeof a.t === 'string'), T = R.g && R.g.turn.seat; if (!R.g || !acts.length) return;
    const now = current(); if (now && now.what !== 'fight' && now.who.includes(p) && !up(now).includes(p) && acts.some(a => /^(cast|use)$/.test(a.t)) && (later_(now, p) || byHand.has(p))) return no(p, later_(now, p) ? 'Another player gets to respond first. You\u2019re asked when it\u2019s your turn.' : 'You passed. You can respond to what happens next.');
    learn(m.defs); for (const a of acts) { const t = check(a, p); if (t != null) return no(p, t); }
    // every turn goes through all of its steps, one after the other: a jump ahead becomes a walk
    const a0 = acts[0], k0 = at(R.g.turn.phase); if (a0.t === 'nextTurn' || (a0.t === 'phase' && at(a0.to) > k0)) { R.walk = a0.t === 'phase' ? a0.to : k0 < 2 ? 'main1' : 'next'; if (R.ending) return; const m = stride(); return m ? step(m, true) : drawWaiting(R.g) ? no(p, 'Draw for the turn first.') : undefined; }
    if (a0.t === 'phase') R.walk = null; if (p === T && acts.some(a => /^(cast|attack)$/.test(a.t)) && at(R.walk) !== 2) R.walk = null;
    acts.forEach(a => { if (a.down) a.by = p; if (a.t === 'keep') Object.assign(a, { manualDraw: false }, R.seats[T].prefs, { stopAtUpkeep: true }); if (a.t === 'draw') a.linger = true; if (/^(phase)$/.test(a.t)) a.manualDraw = !!R.seats[T].prefs.manualDraw; if (a.t === 'block') R.oks = R.oks.filter(q => q !== p); if (a.t === 'fire') { a.all = reaches(p, a); if (playing().some(q => q !== p && on(q) && (a.all || R.seats[q].every))) a.t = 'hang'; } });
    const l0 = acts.find(a => a.t === 'attack'); if (l0 && (l0.list || []).some(x => x && sim(x.to))) for (let k = acts.length - 1; k >= 0; k--) if (acts[k].t === 'blocked') acts.splice(k, 1); // computer opponents choose their blocks first
    if (p === T && acts.some(a => /^(cast|phase|attack)$/.test(a.t))) R.ending = false; const gone = acts.some(a => a.t === 'out'); if (!apply(acts, p)) return; if (!glance.has(R.seats[p].token)) seen_.delete(R.seats[p].token);
    if (gone) { if (R.hold === p) R.hold = null; if (R.g.started && !R.g.end && R.g.seats[R.g.turn.seat].lost && playing().length) { R.ending = false; apply([turnTo()], p, true); } else if (!R.g.started) begin(); }
    progress();
  }
  /** Someone left before keeping a hand: the game starts once everyone else has. */
  function begin() { const p = playing().find(q => !R.g.seats[q].kept); if (p == null && playing().length) { const q = playing()[0]; R.g = structuredClone(R.g); R.g.seats[q].kept = false; if (R.g.seats[R.g.turn.seat].lost) R.g.turn.seat = q; apply([Object.assign({ t: 'keep', seat: q, ids: [] }, R.seats[R.g.turn.seat].prefs, { stopAtUpkeep: true })], q, true); } }
  /** Cards that came from somewhere other than the decks: tokens a player's app made up, or looked up. */
  function learn(defs) {
    Object.entries(defs || {}).slice(0, 80).forEach(([i, d]) => { if (i === '__proto__' || i === DOWN.id || !cardOk(d) || (R.defs[i] && !/^forged:/.test(i))) return; const x = Object.assign({}, d, { id: i, name: clip(d.name, 120), type: clip(d.type, 120), text: String(d.text || '').slice(0, 2000) }); if (JSON.stringify(x).length < 8000 && JSON.stringify(x) !== JSON.stringify(R.defs[i])) { R.defs[i] = x; told.forEach(s => s.delete(i)); } });
  }
  function undo(p) {
    let k = past.length - 1; while (k >= 0 && past[k].sys) k--; if (k < 0) return no(p, 'There\u2019s nothing to take back.'); if (past[k].p !== p) return no(p, nameOf(past[k].p) + ' has done something since. Ask them to take theirs back first.');
    const was = R.g; R.g = structuredClone(past[k].g); past = past.slice(0, k); R.g.log.push({ n: R.g.turn.n, p: p, m: 1, text: 'Took back a move' }); R.oks = []; R.key = ''; R.ending = false; R.gate = ''; R.walk = R.g.started && at(R.g.turn.phase) < 2 && !sim(R.g.turn.seat) ? 'main1' : null; current(); show(was, [{ t: 'undo', seat: p }]);
  }

  /* ---------- what each player sees ---------- */
  /** p is -1 for people watching: they see a hand only when its player shows it to everyone, or lets watchers see it. */
  const shown_ = (p, i) => glimpsed(glance, p, i) || (p >= 0 && !!R.g.todo && R.g.todo.p === p && (R.g.todo.ids || []).includes(i)), asked_ = (p, i) => p >= 0 && !!R.g.todo && R.g.todo.p === p && (R.g.todo.ids || []).includes(i); // the cards a spell is showing them
  const sees = (p, q) => p === q || R.open.includes(q) || (p < 0 && !!R.seats[q].peek), secret = (c, p) => (c.z === 'library' && (R.g.shared ? !shown_(p, c.i) : c.o !== p && !asked_(p, c.i))) || (c.z === 'hand' && !sees(p, c.o) && !asked_(p, c.i));
  /** The game as one player may see it: no one else's hand, no library but their own, and no luck to look ahead at. */
  function view(p) {
    const g = R.g, cards = {}; Object.values(g.cards).forEach(c => { if (secret(c, p)) return; cards[c.i] = c.down && (p < 0 || seer(c) !== p) ? Object.assign({}, c, { d: DOWN.id, face: 0, half: null, kind: null }) : c; });
    return Object.assign({}, g, { hung: (g.hung || []).map(h => Object.assign({}, h, { fx: h.fx.map(f => { const x = Object.assign({}, f); delete x.ids; return x; }) })), rng: 0, dead: [], deeds: [], bare: undefined, todo: g.todo && g.todo.p !== p ? Object.assign({}, g.todo, { ids: undefined, ok: undefined, say: undefined }) : g.todo, cards: cards, seats: g.seats.map((x, k) => (k === p && !g.shared ? x : Object.assign({}, x, k === p ? {} : { friend: true }, { knows: undefined, library: x.library.map(i => ((g.shared ? shown_(p, i) : asked_(p, i)) ? i : null)), hand: sees(p, k) ? x.hand : x.hand.map(i => (asked_(p, i) ? i : null)) }))) });
  }
  /** Sends everyone their view. was, acts: what just happened, for the animations. */
  function show(was, acts, tale) { if (R.g) { settle(); R.seats.forEach((x, p) => { if (on(p)) state(p, was, acts, null, tale); }); fans.forEach((f, t) => state(-1, was, acts, t, tale)); shutOut(); } changed(); lag = R.g && R.g.started && slow().length ? lag || Date.now() : 0; pilot(); if (R.g) stroll(); }
  let dressed = 1; // goes up when someone changes their sleeves, so everyone is told once
  function state(p, was, acts, token, tale) {
    const x = p < 0 ? { token: token } : R.seats[p], s = view(p), a = current(), fresh = !told.has(x.token), deck_ = p < 0 ? null : deckAt(x); if (fresh) told.set(x.token, new Set()); const has = told.get(x.token), defs = {};
    const text = JSON.stringify(s), want = fresh && deck_ ? Object.keys(deck_.cards).concat(DOWN.id) : []; (function walk(v) { if (typeof v === 'string') { if (!has.has(v) && R.defs[v]) want.push(v); } else if (v && typeof v === 'object') Object.values(v).forEach(walk); })({ c: s.cards, t: s.trig, h: s.hung, s: s.seats, x: (tale || []).map(y => y.parts.map(q => q.d)) });
    want.forEach(i => { has.add(i); defs[i] = i === DOWN.id ? DOWN : R.defs[i]; }); const from = {}, gone = {};
    // cards that come out of hiding, or go into it: where from, and where to
    if (was) { Object.values(R.g.cards).forEach(c => { const b = was.cards[c.i]; if (!b || b.z === c.z) return; if (secret(b, p) && !secret(c, p)) from[c.i] = [b.z, b.o]; if (!secret(b, p) && secret(c, p)) gone[c.i] = [c.z, c.o]; }); }
    const seen = (acts || []).map(y => { const o = {}; ['t', 'seat', 'id', 'ids', 'sides', 'd', 'down', 'val'].forEach(k => { if (y[k] != null && !(y.t === 'arrange' && k === 'ids')) o[k] = y[k]; }); if (/^(handOrder|sortHand|keep)$/.test(y.t)) { delete o.id; delete o.ids; } if (Array.isArray(o.ids)) o.ids = o.ids.filter(i => s.cards[i]); if (o.id && !s.cards[o.id] && !(was && was.cards[o.id] && !secret(was.cards[o.id], p))) delete o.id; return o; });
    let top = past.length - 1; while (top >= 0 && past[top].sys) top--;
    send(x.token, Object.assign({ k: 'state', game: R.game, state: JSON.parse(text), defs: defs, mats: R.seats.map(y => y.mat), acts: seen, tales: tale || [], from: from, gone: gone,
      live: { walk: R.walk, stops: p < 0 ? [] : x.stops || [], halted: a && /^(end|step)$/.test(a.what) ? pausers() : [], me: p, game: R.game, watch: p < 0, host: p === 0, code: R.code, on: R.seats.map((y, k) => near(k)), what: a ? a.what : '', key: a ? a.key : '', by: a ? a.by : null, need: a && !later_(a, p) ? up(a) : [], later: later_(a, p), slow: R.g.started ? busyNow() : [], hold: R.hold, open: R.open, over: !!R.done, undo: p >= 0 && top >= 0 && past[top].p === p, alive: playing().length, more: R.more || [] } }, fresh ? { toks: deck_ ? deck_.tokens : [] } : {}, dressed === has.slv ? {} : { sleeves: R.seats.map(y => tidySleeve(y.sleeve)) })); has.slv = dressed;
  }
  function lobby() { const w = [...fans.values()].map(f => ({ name: f.name, photo: f.photo })), l = R.seats.map((x, p) => ({ name: x.name, photo: x.photo || '', on: near(p), busy: !!x.busy && near(p), bot: x.bot || null, deck: x.deck && { id: x.deck.id, name: x.deck.name, n: x.deck.main.length + x.deck.commanders.length, cmd: x.deck.commanders.map(i => x.deck.cards[i].name), img: ((x.deck.cards[x.deck.commanders[0]] || {}).img || '') } })); const tell = (t, p) => send(t, { k: 'room', ask: R.ask ? seatOf(R.ask) : null, code: R.code, me: p, fmt: R.fmt, life: R.life, max: R.max, list: R.list, lock: R.lock, fans: w, seats: l, going: !!R.g }); R.seats.forEach((x, p) => { if (on(p)) tell(x.token, p); }); fans.forEach((f, t) => tell(t, -1)); changed(); }

  /* ---------- voice chat: who's in, and introducing their browsers to each other ---------- */
  const voices = () => ({ k: 'voice', list: [...voice].map(([t, v]) => ({ p: seatOf(t), id: v.id, mute: v.mute, name: called(t) })) }), tellVoices = () => everyone(voices());
  function speak(token, m) {
    if (!m.on) { if (voice.delete(token)) tellVoices(); return; } if (typeof m.id !== 'string' || !/^[a-z0-9]{8,24}$/.test(m.id) || [...voice].some(([t, v]) => v.id === m.id && t !== token)) return;
    voice.set(token, { id: m.id, mute: !!m.mute }); tellVoices();
  }
  function introduce(token, m) { const a = voice.get(token), b = [...voice].find(x => x[1].id === m.to); if (a && b && b[0] !== token && m.d && typeof m.d === 'object' && JSON.stringify(m.d).length < 40000) send(b[0], { k: 'rtc', from: a.id, d: m.d }); }

  /* ---------- chat: words, reactions, and notes about who comes and goes ---------- */
  /** Eight messages in six seconds is as fast as anyone gets. */
  const calmly = token => { const t = Date.now(), l = (busy.get(token) || []).filter(x => t - x < 6000); if (l.length >= 8) return false; busy.set(token, l.concat(t)); return true; };
  function line(x) { const l = Object.assign({ n: ++R.said }, x); R.chat = R.chat.concat(l).slice(-100); everyone({ k: 'chat', list: [l] }); changed(); }
  const note = text => line({ p: -1, who: '', text: text });
  function chat(token, m) { const text = clip(m.text, 300); if (text && calmly(token)) line({ p: seatOf(token), who: called(token), text: text }); }
  function react(token, m) { if (Number.isInteger(m.e) && m.e >= 0 && m.e < 12 && calmly(token)) everyone({ k: 'react', p: seatOf(token), who: called(token), e: m.e }); }

  /* ---------- who is looking at hidden cards right now: everyone hears that it's happening, and never which cards ---------- */
  const eyes = new Map(), tellEyes = () => everyone({ k: 'doing', list: [...eyes].map(([t, d]) => Object.assign({ p: seatOf(t) }, d)).filter(d => d.p >= 0) }), noEyes = t => { if (t == null) { glance.clear(); seen_.clear(); } else if (glance.delete(t) && R.g && here.has(t) && seatOf(t) >= 0) state(seatOf(t)); if (t == null ? eyes.size : eyes.has(t)) { if (t == null) eyes.clear(); else eyes.delete(t); tellEyes(); } };
  function peeks(p, m) {
    const t = R.seats[p].token; if (!m.what) return noEyes(t); if (m.todo && !(R.g && R.g.todo && R.g.todo.p === p)) return; if (!R.g || R.g.seats[p].lost || !/^(search|look|scry|surveil)$/.test(m.what) || !calmly('eyes ' + t)) return;
    const f = (R.g.seats[p].find || [])[0], n = Number.isInteger(m.n) ? Math.max(1, Math.min(m.n, R.g.seats[p].library.length)) : 1; eyes.set(t, Object.assign({ what: m.what, n: m.what === 'search' ? 0 : n }, m.what === 'search' && m.find && f ? { by: String(f.by) } : {}, m.todo && R.g.todo.foe != null && R.g.todo.what === 'dig' ? { of: R.g.todo.foe, n: R.g.todo.ids.length } : {})); tellEyes();
    if (R.g.shared && !m.todo) { const l = m.what === 'search' ? true : new Set(R.g.seats[p].library.slice(0, n)); glance.set(t, l); seen_.set(t, l); state(p); }
  }

  /* ---------- asking to look at the top of someone's library ---------- */
  const wants = new Map(); // who asked: { to, n }
  function delve(p, m) {
    const g = R.g, q = m.seat; if (!g || !g.started || g.shared || g.end || !Number.isInteger(q) || q === p || !g.seats[q] || g.seats[q].kind !== 'deck' || !Number.isInteger(m.n) || m.n < 1 || m.n > 99) return; if (g.seats[p].lost || g.seats[q].lost) return no(p, 'That player is out of the game.'); if (g.todo) return no(p, 'Someone is choosing something. Try again in a moment.');
    if (!g.seats[q].library.length) return no(p, nameOf(q) + '\u2019s library is empty.'); if (sim(q)) return reveal(p, q, m.n); if (!on(q)) return no(p, nameOf(q) + ' isn\u2019t connected, so they can\u2019t say yes.'); if (!calmly('want ' + R.seats[p].token)) return; wants.set(p, { to: q, n: m.n }); send(R.seats[q].token, { k: 'want', p, n: m.n });
  }
  function reveal(p, q, n) { if (R.g.todo) return no(p, 'Someone is choosing something. Try again in a moment.'); if (apply([{ t: 'dig', seat: p, foe: q, n }], p, true)) progress(); }
  /** The owner of the library answers. */
  function grant(q, m) { const w = wants.get(m.p); if (!w || w.to !== q) return; wants.delete(m.p); if (!R.g || !R.g.started || R.g.end || R.g.seats[m.p].lost || R.g.seats[q].lost) return; if (m.yes === true) reveal(m.p, q, w.n); else no(m.p, nameOf(q) + ' said no.'); }

  /** Anyone in the game, or watching it, may look at any player's deck list. */
  function list(token, m) { const x = R.seats[m.seat]; if (R.g && x && deckAt(x)) send(token, { k: 'decklist', game: R.game, seat: m.seat, name: deckAt(x).name, rows: rowsOf(deckAt(x)) }); }

  /* ---------- how a game ended ---------- */
  /** One player left: they've won. Taking that back takes the result back too. */
  function settle() {
    const l = playing(); if (!R.g.started) return; if (!R.done && l.length === 1 && R.seats.length > 1) return finish(l[0]);
    if (R.done && !R.done.said && l.length > 1) { const d = R.done; R.done = null; d.tokens.forEach(t => { if (here.has(t)) send(t, { k: 'over', id: d.rec.id, rec: null }); }); }
  }
  /** Tells everyone who played, so each can keep it in their own stats. said: the host says who won, and players may still be in. */
  function finish(winner, said) {
    const g = R.g; R.done = { said: !!said, tokens: R.seats.map(x => x.token), rec: { id: R.code + '-' + R.game, at: Date.now(), mins: Math.round(R.ms / 60000), turns: g.turn.n, fmt: R.fmt, winner: winner, players: R.seats.map((x, p) => ({ name: x.name, deck: deckAt(x).name, cmd: one() ? [] : x.deck.commanders.map(i => x.deck.cards[i].name), life: g.seats[p].life })) } };
    if (R.seats.filter((x, p) => !sim(p)).length < 2) R.done.tokens = []; // only the computer to play against: that isn't kept
    R.done.tokens.forEach(t => { if (here.has(t)) ended(t); }); changed();
  }
  /** The game is decided. Until the next one, nobody new comes in and the table isn't listed. */
  const over = () => !!(R.g && (R.g.end || R.done));
  /** Whoever was watching has seen it end. */
  function shutOut() { if (!over() || !fans.size) return; const w = R.g.end ? R.g.end.w : R.done.rec.winner; [...fans.keys()].forEach(t => unwatch(t, (w == null ? 'Nobody won.' : nameOf(w) + ' won on turn ' + R.g.turn.n + '.') + ' The table is closed to spectators now.', true)); }
  function ended(token) { const p = R.done ? R.done.tokens.indexOf(token) : -1; if (p >= 0) send(token, { k: 'over', id: R.done.rec.id, rec: Object.assign({ me: p }, R.done.rec) }); }

  /* ---------- people ---------- */
  const taken = n => R.seats.some(x => x.name === n) || [...fans.values()].some(x => x.name === n), called_ = (name, other) => { const n = clip(name, 24) || other; let u = n, k = 2; while (taken(u)) u = n + ' ' + k++; return u; };
  const bars = (token, o) => R.barred.includes(token) || (!!o.uid && R.barred.includes(o.uid)), bar = x => { R.barred = R.barred.concat([x.token, x.uid].filter(Boolean)).slice(-60); };
  const seat = (token, name, o) => R.seats.push({ name: name, token: token, uid: clip(o.uid, 40), photo: photoOf(o.photo), deck: null, prefs: {}, mat: null });
  const okToken = token => typeof token === 'string' && token && token.length <= 80 && token !== '__proto__' && !/^bot:/.test(token);
  /** A player arrives, or comes back: the same token gets the same seat. Gives the seat, or why not. o: { photo, uid } */
  function join(token, name, o = {}) {
    if (!okToken(token)) return 'That didn\u2019t work.'; let p = seatOf(token);
    if (p < 0) { if (bars(token, o)) return 'The host removed you from this table.'; if (R.g) return 'That game has already started.'; if (R.seats.length >= R.max) return 'That table is full.'; seat(token, called_(name, 'Player ' + (R.seats.length + 1)), o); p = R.seats.length - 1; } else if (o.photo !== undefined) R.seats[p].photo = photoOf(o.photo);
    here.add(token); R.seats[p].busy = false; told.delete(token); voice.delete(token); lobby(); tellVoices(); send(token, { k: 'chat', all: true, list: R.chat }); if (R.done) ended(token); if (R.g) { show(); progress(); tellEyes(); } wants.forEach((w, q) => { if (w.to === p) send(token, { k: 'want', p: q, n: w.n }); }); return p;
  }
  /** Whether anyone may come and watch. */
  const canWatch = () => !R.lock && !over() && fans.size < FANS;
  /** Someone comes to watch. Gives -1, or why not. */
  function watch(token, name, o = {}) {
    if (!okToken(token) || seatOf(token) >= 0) return 'That didn\u2019t work.'; if (bars(token, o)) return 'You were removed from this table.'; if (over()) return 'That game is over.'; if (R.lock) return 'This table is closed to spectators.'; if (!fans.has(token) && fans.size >= FANS) return 'Too many people are watching already.';
    fans.delete(token); const f = { name: called_(name, 'Someone'), photo: photoOf(o.photo), uid: clip(o.uid, 40), token: token }; fans.set(token, f); told.delete(token); voice.delete(token); lobby(); tellVoices(); send(token, { k: 'chat', all: true, list: R.chat }); note(f.name + ' is watching'); if (R.g) { state(-1, null, null, token); tellEyes(); } return -1;
  }
  function unwatch(token, text, end) { const f = fans.get(token); if (!f) return; if (text) send(token, Object.assign({ k: 'bye', text: text }, end ? { over: true } : {})); fans.delete(token); told.delete(token); voice.delete(token); busy.delete(token); lobby(); tellVoices(); if (!end) note(f.name + ' stopped watching'); }
  function left(token) { if (fans.has(token)) return unwatch(token); if (!here.delete(token)) return; const p = seatOf(token); told.delete(token); busy.delete(token); busy.delete('eyes ' + token); noEyes(token); if (p < 0) return; wants.delete(p); if (R.hold === p) R.hold = null; voice.delete(token); if (R.ask === token) R.ask = null; lobby(); tellVoices(); if (R.g) { if (R.g.todo && R.g.todo.p === p) unstick(); show(); progress(); } }
  function drop(p) { const t = R.seats[p].token; if (R.ask === t) R.ask = null; R.seats.splice(p, 1); here.delete(t); told.delete(t); voice.delete(t); lobby(); tellVoices(); }
  /** Whether everyone has a deck. If not, p hears who it's waiting for. */
  function ready(p) { const idle = R.seats.find(x => !deckAt(x)); if (idle) no(p, one() ? nameOf(0) + ' hasn\u2019t chosen the deck everyone shares yet.' : (idle === R.seats[p] ? 'You haven\u2019t' : idle.name + ' hasn\u2019t') + ' chosen a deck yet.'); return !idle; }
  /** Anyone with a seat can click Start game. Nothing starts until the host, who opened the table, says yes to it. */
  function wish(p) { if (R.g || R.ask || !ready(p)) return; R.ask = R.seats[p].token; lobby(); }
  /** The host's answer. */
  function answer(p, yes) {
    if (p !== 0 || R.g || !R.ask) return; const q = seatOf(R.ask); if (yes && ready(p)) return start(); R.ask = null; if (q > 0) no(q, yes ? 'The game couldn\u2019t start yet. Someone needs to choose a deck.' : nameOf(0) + ' isn\u2019t ready to start yet.'); lobby();
  }
  /** In no particular order, so a card's number says nothing about which card it is. */
  const mixed = l => { const a = l.slice(); for (let i = a.length - 1; i > 0; i--) { const j = roll(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  function start() {
    const l = R.seats, decks = l.map(deckAt); R.ask = null; noEyes(); wants.clear(); if (due) due(); due = null; stuck = null; lag = 0; l.forEach(x => { x.busy = false; });
    R.defs = {}; decks.forEach(d => Object.assign(R.defs, d.cards)); past = []; told.clear(); l.forEach(x => { x.stops = []; }); Object.assign(R, { game: R.game + 1, walk: null, gate: '', oks: [], key: '', hold: null, ending: false, open: [], more: [], done: null, ms: 0, at: Date.now() });
    R.g = newGame(l.map((x, k) => (x.bot ? Object.assign(botSeat(Object.assign({}, decks[k], { main: mixed(decks[k].main) }), x.bot.aggro, x.bot.inter, R.fmt === 'commander'), { name: x.name }) : { name: x.name, kind: 'deck', deck: { commanders: decks[k].commanders, main: mixed(decks[k].main) } })), { format: R.fmt, life: R.life, seed: roll(4294967295), first: roll(l.length), rolled: true, skipFirstDraw: l.length === 2 }); lobby(); show();
  }
  function handle(token, m) {
    const p = seatOf(token); if (!m || typeof m !== 'object' || sim(p)) return;
    if (p < 0) { const f = fans.get(token); if (f) ({ voice: () => speak(token, m), rtc: () => introduce(token, m), chat: () => chat(token, m), react: () => react(token, m), list: () => list(token, m), leave: () => unwatch(token), sit: () => { if (R.g || R.seats.length >= R.max) return send(token, { k: 'no', text: 'There isn\u2019t a free seat.' }); fans.delete(token); seat(token, f.name, f); here.add(token); lobby(); tellVoices(); note(f.name + ' took a seat'); } }[m.k] || (() => {}))(); return; } // people watching can talk, and nothing else
    const x = R.seats[p], does = {
      voice: () => speak(token, m), rtc: () => introduce(token, m), chat: () => chat(token, m), react: () => react(token, m), list: () => list(token, m),
      // any player can hide the table, close it to spectators, or remove one
      door: () => { const a = R.list, b = R.lock; if (typeof m.list === 'boolean') R.list = m.list; if (typeof m.lock === 'boolean') R.lock = m.lock; if (R.lock && !b) [...fans.keys()].forEach(t => unwatch(t, 'The players closed this table to spectators.')); if (R.list !== a) note(x.name + (R.list ? ' put the table back on the list' : ' hid the table')); if (R.lock !== b) note(x.name + (R.lock ? ' closed the table to spectators' : ' opened the table to spectators')); if (R.list !== a || R.lock !== b) lobby(); },
      eject: () => { const f = [...fans.values()].find(y => y.name === m.name); if (f) { bar(f); unwatch(f.token, 'You were removed from this table.'); } },
      won: () => { if (p || !R.g || !R.g.started || R.done || !R.g.seats[m.seat]) return; finish(m.seat, true); },
      act: () => moves(p, m), burn: () => { const a = asks(); if (a && a.key === m.key && up(a).includes(p) && Number.isInteger(m.ms) && m.ms >= 0 && m.ms <= 60000 && calmly('burn ' + x.token)) { R.seats.forEach((y, q) => { if (q !== p && on(q) && !later_(a, q)) send(y.token, { k: 'burn', p, key: m.key, ms: m.ms }); }); fans.forEach((f, t) => send(t, { k: 'burn', p, key: m.key, ms: m.ms })); } }, delve: () => delve(p, m), grant: () => grant(p, m), look: () => peeks(p, m), undo: () => R.g && undo(p), defs: () => { if (R.g) { learn(m.defs); show(); } },
      ok: () => { const a = current(); if (!a || m.key !== a.key || !a.who.includes(p) || R.oks.includes(p)) return; R.oks.push(p); if (!m.auto) byHand.add(p); show(); progress(); },
      // a trigger someone has an answer to
      stop: () => { const a = current(); if (!a || a.what !== 'trig' || m.key !== a.key || !up(a).includes(p)) return; if (apply([{ t: 'stop', seat: p }], p)) progress(); },
      hold: () => { if (!R.g || (m.on ? R.hold != null : R.hold !== p) || R.g.seats[p].lost) return; R.hold = m.on ? p : null; show(); progress(); },
      // someone isn't answering: whoever is waiting for them carries on
      force: () => { const a = current(); if (!a || (a.by !== p && !(sim(a.by) && (!a.who.includes(p) || R.oks.includes(p)))) || m.key !== a.key) return; if (R.hold !== p) R.hold = null; R.oks = R.oks.concat(up(a)); R.g = Object.assign({}, R.g, { trig: (R.g.trig || []).filter(t => t.seat === p || sim(t.seat)) }); show(); progress(); },
      skip: () => { if (!R.g || !R.g.started || near(R.g.turn.seat) || R.g.seats[p].lost) return; const q = R.g.turn.seat; R.ending = false; for (let k = 0; R.g.stack.length && k < 40; k++) if (!apply([{ t: 'resolve', seat: q }], p, true)) break; if (R.g.combat) apply([{ t: 'endCombat', seat: q }], p, true); apply([turnTo()], p, true); progress(); },
      show: () => { if (!R.g) return; const was = R.open; R.open = R.open.filter(q => q !== p).concat(m.on ? p : []); if (was.length !== R.open.length) { R.g = structuredClone(R.g); R.g.log.push({ n: R.g.turn.n, p: p, m: 1, text: m.on ? 'Is showing their hand to everyone' : 'Hid their hand again' }); show(); } },
      prefs: () => { const was = !!x.peek; x.prefs = { stopAtUpkeep: !!m.stopAtUpkeep, manualDraw: !!m.manualDraw }; x.peek = !!m.peek; x.every = !!m.every; if ([0, 1, 2].includes(m.pace)) x.pace = m.pace; const held = x.prio + '' + x.ff; x.prio = [0, 1].includes(m.prio) ? m.prio : 2; x.ff = !!m.ff; if (held !== x.prio + '' + x.ff) unkeep(p); if (R.g && R.gate && held !== x.prio + '' + x.ff) { if (!waiters().length) R.gate = ''; show(); progress(); return; } if (R.g && x.peek !== was) show(); else changed(); }, stops: () => { if (!R.g) return; unkeep(p); x.stops = tidyStops(m.list, R.g.seats.length); if (R.gate && !waiters().length) R.gate = ''; show(); progress(); }, sleeve: () => { const y = tidySleeve(m); if (JSON.stringify(y) === JSON.stringify(tidySleeve(x.sleeve))) return; x.sleeve = y; dressed++; if (R.g) show(); else changed(); }, mat: () => { x.mat = clip(m.n, 20); if (R.g) show(); else lobby(); },
      // choosing another deck, so the host knows to wait
      busy: () => { if (R.g || !!x.busy === !!m.on) return; x.busy = !!m.on; lobby(); },
      deck: () => { if (R.g) return no(p, 'The game has started, so decks can\u2019t change until the next one.'); const d = m.deck && deckOf(m.deck); if (m.deck && !d) return no(p, 'That deck is empty or couldn\u2019t be read.'); x.deck = d; x.busy = false; lobby(); },
      bot: () => {
        if (p || R.g) return; const old = m.seat == null ? null : sim(m.seat) && R.seats[m.seat]; if (old === false || old === undefined) return; if (!old && R.seats.length >= R.max) return no(p, 'There isn\u2019t a free seat.'); const d = m.deck ? deckOf(m.deck) : one() && old ? old.deck : null, n = v => ([0, 1, 2].includes(v) ? v : 1); if (!d && !(one() && !m.deck)) return no(p, 'That deck is empty or couldn\u2019t be read.');
        if (old) { Object.assign(old, { bot: { aggro: n(m.aggro), inter: n(m.inter) }, deck: d }); return lobby(); }
        let k = 1; while (R.seats.some(x => x.token === 'bot:' + k)) k++; seat('bot:' + k, called_('Computer', 'Computer'), {}); Object.assign(R.seats[R.seats.length - 1], { bot: { aggro: n(m.aggro), inter: n(m.inter) }, deck: d }); lobby();
      },
      setup: () => { if (p || R.g) return; if (/^(commander|sixty|limited|shared)$/.test(m.fmt)) R.fmt = m.fmt; if (num(m.life) && m.life > 0) R.life = Math.floor(m.life); if (Number.isInteger(m.max) && m.max >= 2 && m.max <= MAX) R.max = Math.max(m.max, R.seats.length); lobby(); },
      start: () => wish(p), begin: () => answer(p, m.yes === true), kick: () => { if (p || R.g || !(m.seat > 0) || !R.seats[m.seat]) return; send(R.seats[m.seat].token, { k: 'bye', text: 'The host removed you from the table.' }); if (!sim(m.seat)) bar(R.seats[m.seat]); drop(m.seat); },
      // the same decks once more: the host's word starts it, and anyone else can ask
      again: () => { if (!R.g || !(R.g.end || R.done)) return; if (p) { if ((R.more || []).includes(p)) return; R.more = (R.more || []).concat(p); return show(); } does.lobby(true); if (ready(0)) start(); else { lobby(); tellVoices(); } }, lobby: quiet => { if (p || !R.g) return; noEyes(); R.g = null; R.defs = {}; past = []; told.clear(); Object.assign(R, { oks: [], key: '', hold: null, ending: false, open: [] }); if (due) due(); due = null; R.seats.filter((y, q) => q && !near(q)).forEach(y => R.seats.splice(R.seats.indexOf(y), 1)); if (quiet === true) return; lobby(); tellVoices(); },
      leave: () => { if (!p) return; if (R.g) { if (!R.g.seats[p].lost && !over()) moves(p, { acts: [{ t: 'out', seat: p }] }); left(token); } else drop(p); },
    }; if (Object.hasOwn(does, m.k)) does[m.k]();
  }
  /** What people who aren't at the table may know about it, or null while it's hidden. */
  const about = () => (R.list && !over() ? { code: R.code, going: !!R.g, turn: R.g && R.g.started ? R.g.turn.n : 0, fmt: R.fmt, max: R.max, lock: R.lock, fans: fans.size, seats: R.seats.map(x => ({ name: x.name, bot: !!x.bot, cmd: one() ? '' : x.deck ? x.deck.commanders.map(i => clip(x.deck.cards[i].name, 60)).join(' + ') : '' })) } : null);
  return { join, watch, canWatch, about, alone: () => here.size < 2 && !fans.size, left, handle, room: R, rest: () => { shut = true; if (due) due(); due = null; }, close: text => { R.seats.forEach((x, p) => { if (p && on(p)) send(x.token, { k: 'bye', text: text }); }); fans.forEach((f, t) => send(t, { k: 'bye', text: text })); } };
}
