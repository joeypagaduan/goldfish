// A live game as the host's browser runs it: who sits where, whose move is allowed, who still has to answer, and what each player may see.
// No screen or network code. Messages come in through handle(), and go out through send(token, message).
import { newGame, reduce } from './engine.js';

export const MAX = 4;
/** Stands in for a face-down card that isn't yours. */
export const DOWN = { id: '~down', name: 'Face-down card', type: 'Creature', text: '', cost: '', p: '2', q: '2', cmc: 0 };
const OWN = /^(draw|shuffle|mulligan|keep|arrange|mana|sortHand|handOrder|discard|fire|pass|await|out|cast|use|told)$/, TURN = /^(nextTurn|phase|attack|blocked|damage|endCombat)$/;
const ANY = /^(move|mill|tap|untapAll|must|freeze|life|cmdDamage|seatCounter|tax|counter|mod|clearMod|flip|down|attach|detach|control|token|copy|hurt|sac|roll|block)$/;
const clip = (v, n) => String(v == null ? '' : v).replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, n);
const num = v => v == null || (typeof v === 'number' && isFinite(v) && Math.abs(v) < 1e6);
/** Amounts have to be numbers: they're shown as they are, and added up. */
export function sane(x, deep) {
  if (Array.isArray(x)) return x.length < 500 && x.every(y => sane(y, true)); if (typeof x === 'string') return x.length < 4000; if (!x || typeof x !== 'object') return num(x) || typeof x === 'boolean';
  return Object.entries(x).every(([k, v]) => k !== '__proto__' && (/^(n|p|q|x|life|sides|seat|times)$/.test(k) || (k === 'd' && !deep) ? num(v) : sane(v, true)));
}
/** A deck as a player sends it, or null. */
export function deckOf(d) {
  const list = l => (Array.isArray(l) ? l.filter(i => typeof i === 'string' && d.cards[i]).slice(0, 300) : []); if (!d || typeof d.cards !== 'object' || !d.cards) return null;
  const x = { id: clip(d.id, 60), name: clip(d.name, 80) || 'A deck', commanders: list(d.commanders).slice(0, 4), main: list(d.main), tokens: list(d.tokens), cards: {} };
  x.commanders.concat(x.main, x.tokens).forEach(i => { if (d.cards[i] && typeof d.cards[i].name === 'string') x.cards[i] = d.cards[i]; }); return x.main.length > 6 ? x : null;
}
export const newRoom = (code, name) => ({ v: 1, code: code, game: 0, fmt: 'commander', life: 40, seats: [{ name: clip(name, 24) || 'Host', token: 'host', deck: null, prefs: {}, mat: null }], g: null, defs: {}, oks: [], key: '', hold: null, ending: false, open: [] });

/** R: the room, which can be saved and picked up later. changed() runs whenever it should be saved. roll(n): a random number below n. */
export function openRoom(R, send, changed, roll) {
  let past = []; const here = new Set(), voice = new Map(), told = new Map(); // who's connected, and which cards each has been given
  const seatOf = token => R.seats.findIndex(x => x.token === token), nameOf = p => R.seats[p].name, on = p => here.has(R.seats[p].token);
  const playing = () => (R.g ? R.g.seats.map((x, p) => p).filter(p => !R.g.seats[p].lost) : []), awake = () => playing().filter(on);
  const no = (p, text) => { if (text && R.seats[p]) send(R.seats[p].token, { k: 'no', text: text }); };

  /* ---------- waiting for each other ---------- */
  /** What the table is waiting on: a spell, blocks, or the end of a turn, and who gets a say. */
  function asks() {
    const g = R.g; if (!g || !g.started) return null; const but = q => awake().filter(p => p !== q);
    if (g.stack.length) { const i = g.stack[g.stack.length - 1]; return { what: 'stack', key: 's' + i + ':' + g.stack.length, by: g.cards[i].c, who: but(g.cards[i].c) }; }
    if (g.combat) return { what: 'fight', key: 'f' + g.clock + ':' + g.combat.seat, by: g.combat.seat, who: but(g.combat.seat) };
    return R.ending ? { what: 'end', key: 'e' + g.clock, by: g.turn.seat, who: but(g.turn.seat) } : null;
  }
  const slow = () => [...new Set((R.g.trig || []).map(x => x.seat))].filter(p => on(p)); // still dealing with their triggers
  function current() { const a = asks(), k = a ? a.key : ''; if (k !== R.key) { R.key = k; R.oks = []; } return a; }
  /** Carries on for as long as everyone has said yes. */
  function progress() {
    for (let k = 0; k < 60; k++) {
      const a = current(); if (!a || R.hold != null || slow().length || a.who.some(p => !R.oks.includes(p))) return;
      if (a.what === 'stack') { if (!apply([{ t: 'resolve', id: R.g.stack[R.g.stack.length - 1], seat: a.by }], a.by, true)) return; }
      else if (a.what === 'fight') { if (R.g.combat.told || !apply([{ t: 'told', seat: a.by }], a.by, true)) return; if (!slow().length) return; }
      else { R.ending = false; apply([turnTo()], a.by, true); return; }
    }
  }
  /** The next turn, the way its player likes it. */
  function turnTo() { const g = R.g; let n = g.turn.seat; for (let k = 0; k < g.seats.length; k++) { n = (n + 1) % g.seats.length; if (!g.seats[n].lost) break; } return Object.assign({ t: 'nextTurn' }, R.seats[n].prefs); }

  /* ---------- moves ---------- */
  /** Why a player can't do something, or null when they can. '' is a quiet no, for a move that came too late. */
  function check(a, p) {
    const g = R.g, seat = a.seat == null ? g.turn.seat : a.seat, cards = (a.ids || (a.id ? [a.id] : [])).map(i => g.cards[i]).filter(Boolean), T = g.turn.seat;
    if (!g.seats[seat] || !sane(a)) return 'That didn\u2019t work.'; if (g.seats[p].lost && a.t !== 'roll') return 'You\u2019re out of this game.'; if (!g.started && !/^(keep|mulligan|out|roll)$/.test(a.t)) return 'Everyone has to keep a hand first.';
    if (cards.some(c => (c.z === 'hand' || c.z === 'library') && c.o !== p)) return 'You can\u2019t do that with ' + nameOf(cards[0].o) + '\u2019s hidden cards.';
    if (OWN.test(a.t)) { if (seat !== p) return 'Only ' + nameOf(seat) + ' can do that.'; if (/^(fire|pass)$/.test(a.t)) { const l = (g.trig || []).filter(x => (a.t === 'fire' ? x.k === a.k : (a.ks || []).includes(x.k))); return l.length && l.every(x => x.seat === p) ? null : ''; } if (a.t === 'use' && cards.some(c => c.c !== p)) return 'You don\u2019t control that.'; return null; }
    if (TURN.test(a.t)) {
      if (p !== T) return 'It\u2019s ' + nameOf(T) + '\u2019s turn.'; if (R.hold != null && R.hold !== p) return nameOf(R.hold) + ' asked you to hold on.';
      if (a.t === 'nextTurn' || a.t === 'damage' || a.t === 'attack' || a.t === 'phase') { if (g.stack.length) return 'Something is still on the stack.'; const l = slow(); if (l.length) return l[0] === p ? 'Deal with your triggers first, or skip them.' : nameOf(l[0]) + ' is dealing with triggers.'; }
      if (/^(nextTurn|phase)$/.test(a.t) && g.combat) return 'Finish combat first.'; if (a.t === 'damage') { const w = asks(); if (!w || w.what !== 'fight') return ''; if (w.who.some(q => !R.oks.includes(q)) || !g.combat.told) return 'Wait for ' + w.who.filter(q => !R.oks.includes(q)).map(nameOf).join(' and ') + ' first.'; } return null;
    }
    if (a.t === 'block') return cards[0] && cards[0].c !== p ? 'You don\u2019t control that creature.' : g.combat && g.combat.told ? 'Blocks are already set.' : null;
    return ANY.test(a.t) ? null : 'That can\u2019t be done in a live game.';
  }
  /** Notes in the log who did something to another player's side. */
  function stamp(g, seat, p) { for (let j = g.log.length - 1; j >= 0 && !g.log[j].m; j--) { g.log[j].m = 1; if (g.log[j].p === seat && !g.log[j].seq) g.log[j].by = p; } }
  /** Does moves, remembers how to take them back, and shows everyone. sys: the table did it, because of player p. */
  function apply(acts, p, sys) {
    const was = R.g; let g = was;
    try { for (const a of acts) { const n = g; g = reduce(g, a, R.defs); if (g !== n) stamp(g, !sys && a.seat != null && a.seat !== p ? a.seat : null, p); } } catch (e) { console.error(e); return false; }
    if (g === was) return false; past.push({ g: was, p: p, sys: !!sys }); if (past.length > 80) past.shift(); R.g = g; current(); show(was, acts); return true;
  }
  function moves(p, m) {
    const acts = (Array.isArray(m.acts) ? m.acts : []).slice(0, 40).filter(a => a && typeof a === 'object' && typeof a.t === 'string'), T = R.g && R.g.turn.seat; if (!R.g || !acts.length) return;
    learn(m.defs); for (const a of acts) { const t = check(a, p); if (t != null) return no(p, t); }
    if (acts[0].t === 'nextTurn') { if (R.g.turn.phase !== 'end') apply([{ t: 'phase', to: 'end', seat: T }], p); R.ending = true; current(); show(); return progress(); }
    acts.forEach(a => { if (a.t === 'keep') Object.assign(a, { stopAtUpkeep: false, manualDraw: false }, R.seats[T].prefs); if (/^(phase)$/.test(a.t)) a.manualDraw = !!R.seats[T].prefs.manualDraw; if (a.t === 'block') R.oks = R.oks.filter(q => q !== p); });
    if (p === T && acts.some(a => /^(cast|phase|attack)$/.test(a.t))) R.ending = false; const gone = acts.some(a => a.t === 'out'); if (!apply(acts, p)) return;
    if (gone) { if (R.hold === p) R.hold = null; if (R.g.started && R.g.seats[R.g.turn.seat].lost && playing().length) { R.ending = false; apply([turnTo()], p, true); } else if (!R.g.started) begin(); }
    progress();
  }
  /** Someone left before keeping a hand: the game starts once everyone else has. */
  function begin() { const p = playing().find(q => !R.g.seats[q].kept); if (p == null && playing().length) { const q = playing()[0]; R.g = structuredClone(R.g); R.g.seats[q].kept = false; if (R.g.seats[R.g.turn.seat].lost) R.g.turn.seat = q; apply([Object.assign({ t: 'keep', seat: q, ids: [] }, R.seats[R.g.turn.seat].prefs)], q, true); } }
  /** Cards that came from somewhere other than the decks: tokens a player's app made up, or looked up. */
  function learn(defs) {
    Object.entries(defs || {}).slice(0, 80).forEach(([i, d]) => { if (i === '__proto__' || i === DOWN.id || !d || typeof d.name !== 'string' || (R.defs[i] && !/^forged:/.test(i))) return; const x = Object.assign({}, d, { id: i, name: clip(d.name, 120), type: clip(d.type, 120), text: String(d.text || '').slice(0, 2000) }); if (JSON.stringify(x).length < 8000 && JSON.stringify(x) !== JSON.stringify(R.defs[i])) { R.defs[i] = x; told.forEach(s => s.delete(i)); } });
  }
  function undo(p) {
    let k = past.length - 1; while (k >= 0 && past[k].sys) k--; if (k < 0) return no(p, 'There\u2019s nothing to take back.'); if (past[k].p !== p) return no(p, nameOf(past[k].p) + ' has done something since. Ask them to take theirs back first.');
    const was = R.g; R.g = structuredClone(past[k].g); past = past.slice(0, k); R.g.log.push({ n: R.g.turn.n, p: p, m: 1, text: 'Took back a move' }); R.oks = []; R.key = ''; R.ending = false; current(); show(was, [{ t: 'undo', seat: p }]);
  }

  /* ---------- what each player sees ---------- */
  const secret = (c, p) => (c.z === 'library' && c.o !== p) || (c.z === 'hand' && c.o !== p && !R.open.includes(c.o));
  /** The game as one player may see it: no one else's hand, no library but their own, and no luck to look ahead at. */
  function view(p) {
    const g = R.g, cards = {}; Object.values(g.cards).forEach(c => { if (secret(c, p)) return; cards[c.i] = c.down && c.o !== p ? Object.assign({}, c, { d: DOWN.id, face: 0 }) : c; });
    return Object.assign({}, g, { rng: 0, dead: [], cards: cards, seats: g.seats.map((x, k) => (k === p ? x : Object.assign({}, x, { friend: true, library: x.library.map(() => null), hand: R.open.includes(k) ? x.hand : x.hand.map(() => null) }))) });
  }
  /** Sends everyone their view. was, acts: what just happened, for the animations. */
  function show(was, acts) { if (R.g) R.seats.forEach((x, p) => { if (on(p)) state(p, was, acts); }); changed(); }
  function state(p, was, acts) {
    const x = R.seats[p], s = view(p), a = current(), fresh = !told.has(x.token); if (fresh) told.set(x.token, new Set()); const has = told.get(x.token), defs = {};
    const text = JSON.stringify(s), want = fresh && x.deck ? Object.keys(x.deck.cards).concat(DOWN.id) : []; (function walk(v) { if (typeof v === 'string') { if (!has.has(v) && R.defs[v]) want.push(v); } else if (v && typeof v === 'object') Object.values(v).forEach(walk); })({ c: s.cards, t: s.trig, s: s.seats });
    want.forEach(i => { has.add(i); defs[i] = i === DOWN.id ? DOWN : R.defs[i]; }); const from = {}, gone = {};
    // cards that come out of hiding, or go into it: where from, and where to
    if (was) { Object.values(R.g.cards).forEach(c => { const b = was.cards[c.i]; if (!b || b.z === c.z) return; if (secret(b, p) && !secret(c, p)) from[c.i] = [b.z, b.o]; if (!secret(b, p) && secret(c, p)) gone[c.i] = [c.z, c.o]; }); }
    const seen = (acts || []).map(y => { const o = {}; ['t', 'seat', 'id', 'ids', 'sides', 'd', 'down', 'val'].forEach(k => { if (y[k] != null && !(y.t === 'arrange' && k === 'ids')) o[k] = y[k]; }); if (/^(handOrder|sortHand|keep)$/.test(y.t)) { delete o.id; delete o.ids; } return o; });
    let top = past.length - 1; while (top >= 0 && past[top].sys) top--;
    send(x.token, Object.assign({ k: 'state', game: R.game, state: JSON.parse(text), defs: defs, mats: R.seats.map(y => y.mat), acts: seen, from: from, gone: gone,
      live: { me: p, host: p === 0, code: R.code, on: R.seats.map((y, k) => on(k)), what: a ? a.what : '', key: a ? a.key : '', by: a ? a.by : null, need: a ? a.who.filter(q => !R.oks.includes(q)) : [], slow: R.g.started ? slow() : [], hold: R.hold, open: R.open, undo: top >= 0 && past[top].p === p, alive: playing().length } }, fresh ? { toks: x.deck ? x.deck.tokens : [] } : {}));
  }
  function lobby() { const l = R.seats.map((x, p) => ({ name: x.name, on: on(p), deck: x.deck && { id: x.deck.id, name: x.deck.name, n: x.deck.main.length + x.deck.commanders.length, cmd: x.deck.commanders.map(i => x.deck.cards[i].name), img: ((x.deck.cards[x.deck.commanders[0]] || {}).img || '') } })); R.seats.forEach((x, p) => { if (on(p)) send(x.token, { k: 'room', code: R.code, me: p, fmt: R.fmt, life: R.life, seats: l, going: !!R.g }); }); changed(); }

  /* ---------- voice chat: who's in, and introducing their browsers to each other ---------- */
  const voices = () => ({ k: 'voice', list: [...voice].map(([t, v]) => ({ p: seatOf(t), id: v.id, mute: v.mute, name: nameOf(seatOf(t)) })) }), tellVoices = () => { const l = voices(); R.seats.forEach((x, p) => { if (on(p)) send(x.token, l); }); };
  function speak(token, m) {
    if (!m.on) { if (voice.delete(token)) tellVoices(); return; } if (typeof m.id !== 'string' || !/^[a-z0-9]{8,24}$/.test(m.id) || [...voice].some(([t, v]) => v.id === m.id && t !== token)) return;
    voice.set(token, { id: m.id, mute: !!m.mute }); tellVoices();
  }
  function introduce(token, m) { const a = voice.get(token), b = [...voice].find(x => x[1].id === m.to); if (a && b && b[0] !== token && m.d && typeof m.d === 'object' && JSON.stringify(m.d).length < 40000) send(b[0], { k: 'rtc', from: a.id, d: m.d }); }

  /* ---------- people ---------- */
  /** A player arrives, or comes back: the same token gets the same seat. Gives the seat, or why not. */
  function join(token, name) {
    if (typeof token !== 'string' || !token || token.length > 80) return 'That didn\u2019t work.'; let p = seatOf(token);
    if (p < 0) { if (R.g) return 'That game has already started. Ask the host to invite you to the next one.'; if (R.seats.length >= MAX) return 'That table is full.'; const n = clip(name, 24) || 'Player ' + (R.seats.length + 1); let u = n, k = 2; while (R.seats.some(x => x.name === u)) u = n + ' ' + k++; R.seats.push({ name: u, token: token, deck: null, prefs: {}, mat: null }); p = R.seats.length - 1; }
    here.add(token); told.delete(token); voice.delete(token); lobby(); tellVoices(); if (R.g) { show(); progress(); } return p;
  }
  function left(token) { if (!here.delete(token)) return; const p = seatOf(token); told.delete(token); if (p < 0) return; if (R.hold === p) R.hold = null; voice.delete(token); lobby(); tellVoices(); if (R.g) { show(); progress(); } }
  function drop(p) { const t = R.seats[p].token; R.seats.splice(p, 1); here.delete(t); told.delete(t); voice.delete(t); lobby(); tellVoices(); }
  function start(p) {
    if (p !== 0 || R.g) return; const l = R.seats; if (l.length < 2) return no(p, 'You need at least one friend at the table.'); const idle = l.find(x => !x.deck); if (idle) return no(p, idle.name + ' hasn\u2019t chosen a deck yet.');
    R.defs = {}; l.forEach(x => Object.assign(R.defs, x.deck.cards)); past = []; told.clear(); Object.assign(R, { game: R.game + 1, oks: [], key: '', hold: null, ending: false, open: [] });
    R.g = newGame(l.map(x => ({ name: x.name, kind: 'deck', deck: { commanders: x.deck.commanders, main: x.deck.main } })), { format: R.fmt, life: R.life, seed: roll(4294967295), first: roll(l.length), rolled: true, skipFirstDraw: l.length === 2 }); lobby(); show();
  }
  function handle(token, m) {
    const p = seatOf(token); if (p < 0 || !m || typeof m !== 'object') return; const x = R.seats[p];
    ({
      voice: () => speak(token, m), rtc: () => introduce(token, m),
      act: () => moves(p, m), undo: () => R.g && undo(p), defs: () => { if (R.g) { learn(m.defs); show(); } },
      ok: () => { const a = current(); if (!a || m.key !== a.key || !a.who.includes(p) || R.oks.includes(p)) return; R.oks.push(p); show(); progress(); },
      hold: () => { if (!R.g || (m.on ? R.hold != null : R.hold !== p) || R.g.seats[p].lost) return; R.hold = m.on ? p : null; show(); progress(); },
      // someone isn't answering: whoever is waiting for them carries on
      force: () => { const a = current(); if (!a || a.by !== p || m.key !== a.key) return; if (R.hold !== p) R.hold = null; R.oks = a.who.slice(); R.g = Object.assign({}, R.g, { trig: (R.g.trig || []).filter(t => t.seat === p) }); show(); progress(); },
      skip: () => { if (!R.g || !R.g.started || on(R.g.turn.seat) || R.g.seats[p].lost) return; const q = R.g.turn.seat; R.ending = false; for (let k = 0; R.g.stack.length && k < 40; k++) if (!apply([{ t: 'resolve', seat: q }], p, true)) break; if (R.g.combat) apply([{ t: 'endCombat', seat: q }], p, true); apply([turnTo()], p, true); progress(); },
      show: () => { if (!R.g) return; const was = R.open; R.open = R.open.filter(q => q !== p).concat(m.on ? p : []); if (was.length !== R.open.length) { R.g = structuredClone(R.g); R.g.log.push({ n: R.g.turn.n, p: p, m: 1, text: m.on ? 'Is showing their hand to everyone' : 'Hid their hand again' }); show(); } },
      prefs: () => { x.prefs = { stopAtUpkeep: !!m.stopAtUpkeep, manualDraw: !!m.manualDraw }; changed(); }, mat: () => { x.mat = clip(m.n, 20); if (R.g) show(); else lobby(); },
      deck: () => { if (R.g) return; const d = m.deck && deckOf(m.deck); if (m.deck && !d) return no(p, 'That deck is empty or couldn\u2019t be read.'); x.deck = d; lobby(); },
      setup: () => { if (p || R.g) return; if (/^(commander|sixty|limited)$/.test(m.fmt)) R.fmt = m.fmt; if (num(m.life) && m.life > 0) R.life = Math.floor(m.life); lobby(); },
      start: () => start(p), kick: () => { if (p || R.g || !(m.seat > 0) || !R.seats[m.seat]) return; send(R.seats[m.seat].token, { k: 'bye', text: 'The host removed you from the table.' }); drop(m.seat); },
      lobby: () => { if (p || !R.g) return; R.g = null; R.defs = {}; past = []; told.clear(); Object.assign(R, { oks: [], key: '', hold: null, ending: false, open: [] }); R.seats.filter((y, q) => q && !on(q)).forEach(y => R.seats.splice(R.seats.indexOf(y), 1)); lobby(); tellVoices(); },
      leave: () => { if (!p) return; if (R.g) { if (!R.g.seats[p].lost) moves(p, { acts: [{ t: 'out', seat: p }] }); left(token); } else drop(p); },
    }[m.k] || (() => {}))();
  }
  return { join, left, handle, room: R, close: text => R.seats.forEach((x, p) => { if (p && on(p)) send(x.token, { k: 'bye', text: text }); }) };
}
