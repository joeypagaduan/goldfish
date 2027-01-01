// The table: draws the game and turns clicks, drags and keys into engine actions.
import { swelled } from './rules.js';
import { $, esc, toast, modal, modalOpen, modalStays, closeModal, menu, closeMenu, withPicture, avatar } from './ui.js';
import { touch, compact, onLayout, fingers, fillItem } from './touch.js';
import { nextSeen, newLines, deed } from './seats.js';
import { logAndChat, chatNow, chatDown } from './chat.js';
import { newGame, reduce, drawWaiting, combatResult, isHuman, isCreature, has, orders, forced, canAttack, nextLevel, offered, amount, PHASES, ZONE_NAMES, faceOf, rowOf, ptOf, isPermanent, tally, holds, common, freeHand, landHeld, stranded, rises, asksKind, kindsIn, seer, mayPlay, remains } from './engine.js';
import { matches } from './read.js';
import { think, counterFor, touches, concerns, describe } from './bot.js';
import { searchCards } from './cards.js';
import { setKv } from './decks.js';
import { micOf, voiceBox } from './voice.js';
import { opt, keepOpts, openSettings, optionChanged, mixer, speaker, mute } from './settings.js';
import { temper, driven, goaded } from './icons.js';
import { answer, noBlocks, mostX } from './answers.js';
import { barred, because, crowd as crowdOf, crowded, notes } from './evade.js';
import { ALONE, ways, xOf, parse, aimed, auraOf, startsWith, abilities, legal, kicked, asksType, withType } from './spells.js';
import { heaps } from './heap.js';
import { connect, chosen, pointer, aiming, source, endOf, pickTargets, choose, next as nextTarget, skipTargets, cancelAim, show as lightUp, askWay, askKick, askKind, askModes, askX, askShares } from './aim.js';
import { again as reuse } from './snack.js';
import { script, usesOf, usesFx, cycling, droppable, drawsNext, LANDS } from './pool.js';
import { own, triggers, outcome, abilityOf } from './triggers.js';
import { tokenOf } from './tokens.js';
import { showLists } from './decklists.js';
import { rowsOf } from './study.js';
import { counterDie, throwDie, throwFirst } from './dice.js';
import { cues, play as sound } from './sound.js';
import { setScene, duck } from './music.js';
import { tales } from './tale.js';
import { stageAt, stageOff, stageTales, stageDoing, stageMoved } from './stage.js';
import { shown as shownFor } from './lands.js';
import { payment, dues } from './tap.js';
import { upTo, levelOf, isClass } from './levels.js';
import { isRoom, openSides, doors, sideways, glow } from './rooms.js';
import { cord, burn, quench, breathe, paint } from './fuse.js';
import { STEPS, SACS, stepName, at, stopAt, turned, spend, waved, leaves, onward, wantsStep, allowed } from './steps.js';
import { mySleeve, paintSleeves, onSleeve } from './sleeves.js';
import { MARKS, RING, icon, markName, held as holding, giving, bearer } from './marks.js';
import { crumble } from './dust.js';
import { snapshot, glide, fly, deal, pop, riffle, bump, dragGhost, spotlight, showing } from './motion.js';

const app = $('#app');
const COLORS = [['W', '#f3ecd0'], ['U', '#7cc0ee'], ['B', '#b3a5b8'], ['R', '#f0826a'], ['G', '#79c795'], ['C', '#c9ced0']];
/** Table colors: the mat's light and dark, and a bright one for that player's name and highlights. */
const MATS = { Lagoon: ['#1d6166', '#0c2a2e', '#74ddd2'], Plum: ['#64305f', '#2a1329', '#eeaae6'], Indigo: ['#34478c', '#141c3f', '#a5b8ff'], Moss: ['#4c6329', '#1d2811', '#c3e27c'], Ember: ['#7c3a26', '#33160d', '#ffac8a'], Brass: ['#6e5922', '#2c230b', '#f2d272'], Slate: ['#4a535f', '#1b2027', '#c9d4e2'] };
const mat = p => MATS[(G.mats || [])[p]] || MATS[Object.keys(MATS)[p % 7]];
const tint = p => { const m = mat(p); return '--slv:var(--slv' + p + ');--m1:' + m[0] + ';--m2:' + m[1] + ';--ac:' + m[2]; };
const svg = d => '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="' + d + '"/></svg>';
const COUNTERS = ['+1/+1', '-1/-1', 'loyalty', 'charge', 'level', 'lore', 'time', 'shield', 'stun'];
// opponents that play themselves: the pause before their next move, whether they're held, and whether you're ending your turn
let botT = null, held = false, ending = false, skip = false, calm = 0, asked = '', coming = null, atk = null, pick = null;
let pumpT = 0, chain = 0, tried = new Set(), shownAt = 0; // your triggers: the next one, how many have gone off by themselves in a row, and those you've been asked to aim
let flash = null, marked = []; // an ability's arrows, for a moment, and targets you still have to deal with yourself
let star = null, why = ''; // the card just played, and what you could respond with
let shown = null, dropped = null; // what the last redraw showed, and where a dragged card was let go
let okT = 0, slowT = 0, myKey = '', since = { key: '', at: 0 }, sent = '', came = {}, gone = {}, redo_ = null; // live games: see planLive
let thrown = 0, rollT = 0, spaceAt = 0, actAt = 0; // the roll for who goes first, and when you last pressed Space or did something
let stacks = {}; // tokens that share a place on the board: the one you see, and all of them
let G = null, past = [], future = [], me = 0, sel = new Set(), hover = null, aim = null, els = {}, leave = null, saveT = null, viewer = null;
/** Looking on at someone else's game: me is then the side you're looking from. */
const watching = () => !!G && !!G.live && !!G.live.watch, you = p => p === me && !watching();
const NONE = { name: 'Unknown card', type: '', text: '' }; // a card we have no details for
const st = () => G.state, card = i => st().cards[i], def = c => G.defs[c.d] || NONE, f = c => faceOf(def(c), c), my = () => st().seats[me];
/** A face-down card you may not look at. */
const hid = c => !!c.down && (watching() || seer(c) !== me);
/** Whose card it is to act with: its controller on the battlefield, its owner anywhere else. */
const whose = c => (c.z === 'battlefield' || c.z === 'stack' ? c.c : common(st(), c.z) ? me : c.o);
/** One library and graveyard for everyone. With friends, nobody's browser knows what's in the library until its player looks. */
const shared = () => !!st().shared, blind = () => shared() && !!G.live;
/** Whether you draw for the turn yourself. With a shared deck you do, unless you turn that off: someone may want to change what's on top first. */
const byHand_ = () => (shared() ? !opt.sharedAuto : !!opt.manualDraw);

export function openTable(game, onLeave) {
  G = game; past = []; future = []; sel.clear(); els = {}; leave = onLeave; aim = null; hover = null; viewer = null; shown = null; seen = null; pinned = false; seenTurn = ''; did = null; held = ending = skip = false; atk = pick = coming = null; clearTimeout(botT);
  walk = null; walkAt = -1; reveal = null; known = new Set(Object.keys(G.defs)); myKey = sent = ''; sentSlv = null; dress(); came = {}; gone = {}; redo_ = null; clearTimeout(okT);
  me = G.live ? Math.max(0, G.live.me) : Math.max(0, st().seats.findIndex(s => s.kind === 'deck' && !s.kept)); if (st().started && !G.live) me = isHuman(st().seats[st().turn.seat]) ? st().turn.seat : st().seats.findIndex(isHuman);
  if (!G.toks) G.toks = []; flash = null; marked = []; tried.clear(); chain = 0; clearTimeout(pumpT);
  connect({ state: st, defs: () => G.defs, el: i => { const e = els[i]; const v = e && e.isConnected ? inView(e) : null; return v && v.offsetWidth ? v : null; }, fit: () => fit(), seek, own: i => { const e = els[i]; return e && e.isConnected ? e : null; }, color: p => mat(p)[2], name: w => (/^p\d/.test(w) ? st().seats[+w.slice(1)].name : f(card(w)).name), copy: i => { const e = cardEl(i, true); e.onmouseenter = () => preview(i); return e; } }, arrows);
  stageAt({ name: p => (st().seats[p] || {}).name || 'Someone', tint, face: p => dot(p).replace('<button', '<i').replace('</button', '</i') + face(p), home: placeOf, pile: p => { const e = shared() ? $('[data-pile="library"]') : p === me && !watching() ? $('[data-pile="library"]') : $('[data-opile="' + p + ' library"]'); return e && e.offsetWidth ? e : null; }, middle: () => $('#md').getBoundingClientRect(), card: frontOf, slim: () => modalOpen() || aiming() || !!drag || !!sel.size && !!viewer, ready: () => !showing() && !!$('#md'), shared, whose: p => (p === me && !watching() ? 'your' : (st().seats[p] || {}).name + '\u2019s') });
  app.onsubmit = null; app.onclick = click; app.onchange = e => { optionChanged(e.target); };
  app.innerHTML = '<div class="table' + (G.live ? ' live' : '') + (watching() ? ' watch' : '') + '"><div class="top" id="tp"></div><aside class="side"><button class="shutside" data-do="side">Close</button><div class="preview" id="pv"><p>' + (touch() ? 'Tap a card to see it here.' : 'Point at a card to see it here.') + (watching() ? '' : '<br><br>' + (touch() ? 'Press and hold it' : 'Right-click') + ' for everything you can do.') + '</p></div><div class="cardtext" id="pt"></div>' + (G.live ? logAndChat() + voiceBox() : '<div class="log" id="lg" aria-label="Game log"></div>') + '<details class="snd"' + (opt.mixer ? ' open' : '') + '><summary>Sound</summary>' + mixer(!!G.live) + '</details></aside><section class="mid" id="md"><div class="tabs" id="sb" role="group" aria-label="Opponents" hidden></div><div class="fallen" id="fl" aria-label="Eliminated players" hidden></div><div class="others" id="ot"></div><div id="ft" hidden></div><div class="mine" id="mn"></div><div class="hand" id="hd" data-drop="hand"></div></section><aside class="piles" id="pl"></aside><section id="ph" class="track" aria-label="The turn"></section></div>';
  $('.snd').ontoggle = e => { if (e.target.open !== opt.mixer) { opt.mixer = e.target.open; keepOpts(); } };
  save();
  tense = false; mood_music(); render(); if (st().end) gameOver(500); if (G.live) chatDown(); if (!st().started) { sound('shuffle'); rollFirst(watching() ? () => {} : opening); } else { plan(); pump(); choosing(); }
}
/** What's happening at the table, for the tutorial. Null when no table is open. */
export const peekTable = () => (G && $('.table') ? { state: st(), lesson: !!G.lesson, undone: future.length, aiming: aiming(), picked: atk ? atk.m.size + (sole_() == null ? 0 : atk.g.size) : 0 } : null);
/** Takes the table off the screen, when a live game ends or goes back to its lobby. */
/** Something else needs the screen: the practice game on it is saved, to resume later. */
export function putAway() { if (!$('.table')) return; if (G && !G.live) save(); closeModal(); closeTable(); }
export function closeTable() { stageOff(); cancelAim(); [botT, pumpT, okT, slowT, saveT, rollT].forEach(clearTimeout); quench(); ff = null; thrown = 0; coming = null; app.onclick = null; if ($('.table')) app.innerHTML = ''; ['#cbar', '#bigcard', '#aimbar', '#want', '#selbar'].forEach(q => { const x = $(q); if (x) x.remove(); }); }
/* ---------- live games: moves go to the host, and everyone's view comes back ---------- */
/** Shows you cards of the library, then goes on with then(). In a shared library they have to come from the host first. what: 'search', or a way to look at the top n. */
let reveal = null;
function lift(what, n, find, then) {
  looking(what, n, find); if (!blind()) return then(); if (reveal) clearTimeout(reveal.t);
  reveal = { ok: () => { const l = my().library; return l.slice(0, what === 'search' ? l.length : n).every(i => i && card(i)); }, then, t: setTimeout(() => { reveal = null; looking(''); toast('The host didn\u2019t answer. Try again.'); }, 6000) }; lifted();
}
function lifted() { if (!reveal || !reveal.ok()) return; const r = reveal; reveal = null; clearTimeout(r.t); r.then(); }
let known = new Set();
/** Sends a move, with any tokens the host hasn't heard of. */
/** Where a player is on screen: their side of the table, or null. */
let sentSlv = null;
/** What everyone's card backs look like. On your own, your sleeves are on every deck you play. */
function dress() { if (G) paintSleeves(st().seats.map((x, p) => { const y = G.live ? (G.sleeves || [])[p] : x.kind === 'deck' && !x.bot ? mySleeve() : null; return y && y.v ? y : { v: '', art: chief(p) }; })); }
/** The picture of a player's commander, which is on their card backs until they choose sleeves. */
function chief(p) { const l = G.chiefs = G.chiefs || []; if (!l[p]) { const c = Object.values(st().cards).find(q => q.cmd && q.o === p && !q.token && G.defs[q.d]), d = c && def(c); l[p] = d ? d.img || ((d.faces || [])[0] || {}).img || '' : ''; } return l[p]; }
onSleeve(() => { if (!G || !$('.table')) return; if (!G.live) return dress(); if (!watching()) planLive(); });
function placeOf(p) { const e = p === me ? $('#mn') : $('[data-opp="' + p + '"]'), r = e && e.getBoundingClientRect(); return r && r.width ? r : null; }
/** The front of a card, for showing it on its own. */
function frontOf(id) { const d = G && G.defs[id]; if (!d) return null; const x = faceOf(d, { face: 0 }), e = document.createElement('div'); e.innerHTML = x.img ? '<img src="' + esc(x.img) + '" alt="">' : '<div class="noimg"><b>' + esc(x.name) + '</b><br>' + esc(x.type) + '</div>'; return e.firstChild; }
/** Other players' news about hidden cards. What you did yourself, you already saw. */
const others_ = l => l.filter(x => st().seats[x.p] && (watching() || x.p !== me)), storied = l => { (l || []).forEach(x => { if (x.shuffled && x.p !== me && !shared()) riffle($('[data-opile="' + x.p + ' library"]')); }); stageTales(others_(l || [])); };
export function lookers(l) { if (G && $('.table')) stageDoing(others_(l)); }
/** Tells the table you're looking at hidden cards, or that you're done. Only that you are, never which. */
function looking(what, n, find, todo) { if (G && G.live && !watching()) G.link.send({ k: 'look', what: what, n: n, find: !!find, todo: !!todo }); }
function tell(a, auto) {
  if (watching()) return false;
  if (!auto) chain = 0; const acts = [].concat(a), text = JSON.stringify(acts), defs = {}; Object.keys(G.defs).forEach(i => { if (!known.has(i) && text.includes(JSON.stringify(i))) { defs[i] = G.defs[i]; known.add(i); } });
  return G.link.send({ k: 'act', acts: acts, defs: defs });
}
/** The host's news: the game as you may see it, and what just happened. Without v, only who's connected has changed. */
export function receive(v) {
  if (!G || !G.live || !$('.table')) return; if (!v) { render(); return plan(); } const before = st(), acts = v.acts || [], next = v.state;
  Object.keys(v.defs).forEach(i => known.add(i)); G.live = v.live; G.mats = v.mats; if (v.sleeves) { G.sleeves = v.sleeves; dress(); } came = v.from || {}; gone = v.gone || {};
  const hit = acts.find(x => (x.t === 'cast' && !x.down) || (x.t === 'move' && !x.down && (x.ids || []).length === 1 && next.cards[x.ids[0]] && next.cards[x.ids[0]].z === 'battlefield' && /^(hand|command)$/.test((came[x.ids[0]] || [(before.cards[x.ids[0]] || {}).z])[0])));
  aimedAt(before, acts); star = hit ? hit.id || hit.ids[0] : null; G.state = next; const mine = next.seats[me], old = before.seats[me]; if (next.started && !before.started) closeModal(); after(); star = null; came = {}; gone = {}; lifted();
  storied(v.tales); if (acts.length) { hear(before, next, acts); news(before, next); acts.forEach(x => { if (x.t === 'roll') { const l = next.log.slice().reverse().find(y => /^(Coin|d\d+): /.test(y.text)); if (l) rolled(x.sides, l.text, x.seat); } if (x.t === 'shuffle' && x.seat === me) riffle($('[data-pile="library"]')); if (x.t === 'undo' && x.seat !== me) toast(next.seats[x.seat].name + ' took back a move.'); }); }
  if (!watching() && !next.started && !mine.kept && Date.now() > thrown && (mine.mulls !== old.mulls || mine.spared !== old.spared || !modalOpen())) opening();
}
const say = m => !watching() && G.link.send(m), names_ = l => l.map(p => (you(p) ? 'you' : st().seats[p].name)).join(' and ');
const okay = auto => { myKey = ''; if (G.live.key && (G.live.need.includes(me) || G.live.later)) say(Object.assign({ k: 'ok', key: G.live.key }, auto === true ? { auto: true } : {})); };
const time = kind => allowed(kind, opt.reply);
/** Passing every step until your next turn: the turn it was started on. Spells, attacks and the steps you paused at still stop the game. */
let ff = null; const passing = () => !!ff && ff.G === G;
function fast() {
  if (watching() || !st().started || ended() || my().lost) return; ff = passing() ? null : { G, clock: st().clock, seat: me }; toast(ff ? 'Passing until your next turn. Spells and attacks still stop the game.' : 'You\u2019re asked at each step again.');
  if (ff && you(st().turn.seat) && !theirs()) nextTurn(); if (G.live) planLive(); else if (ff && coming && coming.pause && coming.may_) return allow(); else if (!G.live) plan(); render();
}
const landed = () => { if (ff && ff.G === G && st().turn.seat === ff.seat && st().clock !== ff.clock) ff = null; };
/** In the middle of something: the fuse waits. */
const busy_ = () => showing() || aiming() || !!drag || (modalOpen() && !$('.dlg.lists')) || !$('#menu').hidden;
/** Someone else's time to respond, so everyone sees the fuse. */
export function burnt(m) { if (!G || !G.live || !$('.table') || G.live.key !== m.key || asked_() || !st().seats[m.p]) return; if (m.ms) burn(m.key + '/' + m.p, m.ms, mat(m.p)[2], null, null); else quench(); }
/** On the panel of a spell or trigger you may answer. */
const HINT = '<p class="hint">Play a card, or pass</p>';
/** Is the table waiting for your answer? */
const asked_ = () => !!G.live && !watching() && !!G.live.key && G.live.need.includes(me);
/** After every change in a live game: say yes for you when there's nothing you could do, or make sure you see the question. */
function planLive() {
  const L = G.live, s = st(); coming = null; ending = false; clearTimeout(okT); clearTimeout(slowT); landed(); mood(); const p = JSON.stringify({ k: 'prefs', stopAtUpkeep: !!opt.stopAtUpkeep, manualDraw: byHand_(), peek: !!opt.peek, every: !!opt.every, pace: opt.pace, prio: opt.prio, ff: passing() }); if (p !== sent && say(JSON.parse(p))) sent = p; const w = mySleeve(); if (w.v !== sentSlv && say({ k: 'sleeve', v: w.v, by: w.by })) sentSlv = w.v;
  const q_ = L.key + '/' + L.need; if (since.key !== q_) { since = { key: q_, on: L.key, at: Date.now(), from: since.on === L.key ? since.from : Date.now() }; quench(); } why = ''; let auto = 0;
  if (!watching() && L.key && (asked_() || L.later)) {
    const top = s.stack.length ? card(s.stack[s.stack.length - 1]) : null; const step = L.what === 'step' || L.what === 'end', marked_ = (L.halted || []).includes(me); if (!step || (!marked_ && !passing() && wantsStep(opt.prio, s.turn.phase) && !s.shared)) why = answer(s, G.defs, me, L.what === 'stack' ? top : null, L.what === 'fight');
    if (why && opt.mine && s.seats[L.by].bot && (L.what === 'stack' ? !concerns(s, G.defs, top) : L.what === 'trig' ? !touches(s, G.defs, L.by, hungTop().fx) : L.what === 'fight' && !s.combat.atk.some(a => you(a.to)))) why = ''; // computer opponents busy with each other
    if (myKey !== L.key && !marked_) auto = step ? (why || told_ === L.key ? time('step') : 60) : L.what === 'fight' ? (opt.auto && !why && noBlocks(s, G.defs) ? time('idle') * 1.2 : 0) : why || !opt.auto ? time('able') : Math.max(100, time('idle') * (L.what === 'trig' ? .75 : 1) - (Date.now() - Math.max(since.from, actAt))); // playing something gives you that time again
    if (L.later) { if (auto && !why && L.hold == null) okT = setTimeout(() => { if ($('.table') && G && G.live && G.live.key === L.key && G.live.later) okay(true); }, auto); return liveNote(0); } // others go first. With nothing to say, you pass along the way
    if (auto && L.hold == null) { if (auto === 60) { quench(); okT = setTimeout(() => okay(true), 60); } else { auto = Math.round(auto); if (told_ !== L.key) { told_ = L.key; say({ k: 'burn', key: L.key, ms: auto }); } burn(L.key, auto, mat(L.by)[2], busy_, () => { if ($('.table') && asked_()) okay(!why); }); } } else quench();
    if ((!auto || why) && asked !== L.key) { calm = Date.now() + 450; sound('alert', 350); asked = L.key; }
  } else if (L.key && mayPush() && L.need.length) slowT = setTimeout(() => { if ($('.table') && !aiming()) { fight(); fit(); planLive(); } }, Math.max(400, SLOW() + 500 - (Date.now() - since.at)));
  liveNote(auto);
}
/** Whose place it is to stop waiting: the player it's about, or anyone who has answered a computer opponent. */
const mayPush = () => !watching() && G.live.by != null && (you(G.live.by) || (!!st().seats[G.live.by].bot && !G.live.need.includes(me) && !G.live.later && !st().seats[me].lost));
const hungTop = () => (st().hung || []).slice(-1)[0], slowly = () => mayPush() && G.live.need.concat(G.live.slow).length > 0 && Date.now() - since.at > SLOW(), SLOW = () => (G.live.need.length ? 35000 : 15000); // longer than the usual fuse
/** Who the table is waiting for, on the panel it's about. */
function liveNote(auto) {
  document.querySelectorAll('.note').forEach(x => x.remove()); const L = G.live, old = $('.stack.ask'); if (old) old.remove(); const me_ = asked_(); if (deciding() || !L.key) return;
  if (L.what === 'step' || (L.what === 'end' && me_ && (L.halted || []).includes(me))) { const d = document.createElement('div'); d.className = 'stack ask'; d.style.cssText = tint(L.by); d.innerHTML = paused(L.by, me_, L.what === 'end' && !(L.halted || []).includes(me), me_ && !(L.halted || []).includes(me)); $('#md').append(d); }
  else if (L.what === 'end' && (you(L.by) || watching() || (me_ && !auto))) { const d = document.createElement('div'); d.className = 'stack ask'; d.style.cssText = tint(L.by); d.innerHTML = !you(L.by) && !watching() ? paused(L.by, true, true, true) : '<b>' + (you(L.by) ? 'Ending your turn' : esc(st().seats[L.by].name) + ' is ending their turn') + '</b>' + (me_ ? '<div class="row"><button class="go" data-do="lok" title="Space">Go ahead</button></div>' : ''); $('#md').append(d); }
  if (L.what === 'trig' && hungTop()) {
    const x = hungTop(), t = abilityOf(x, G.defs), by = st().seats[x.seat], c = card(x.i), d = document.createElement('div'), text = (by.bot && describe(st(), G.defs, x.fx)) || (t ? cap(t.label.replace(/~/g, 'this')) : 'its trigger'), at = (x.aims || []).map(w => (w.p != null ? (you(w.p) ? 'you' : st().seats[w.p].name) : card(w.i) ? f(card(w.i)).name : '')).filter(Boolean).join(', ');
    d.className = 'stack ask'; d.style.cssText = tint(x.seat); d.innerHTML = '<b>' + (you(x.seat) ? 'Your trigger' : esc(by.name)) + '</b><p>' + esc(nameOf(x)) + ': ' + esc(text) + (at ? ' <em>On ' + esc(at) + '.</em>' : '') + '</p><div class="cards"></div>' + (me_ ? HINT + '<div class="row"><button class="go" data-do="lok" title="Space">Pass</button><button data-do="lstop">I counter it</button></div>' : '');
    if (c) $('.cards', d).append(cardEl(x.i, true)); $('#md').append(d); $('#md').classList.add('stacking'); fit();
  }
  const box = $('.stack.ask') || $('.stack') || $('#ft .bar'), wait = L.hold != null ? [L.hold] : L.need.length ? L.need.filter(p => !you(p)) : L.slow.filter(p => !you(p)); if (!box) return;
  const d = document.createElement('div'); d.className = 'note' + (auto && L.hold == null ? ' auto' : '');
  d.innerHTML = auto && L.hold == null ? '<span>' + (why ? 'You have ' + esc(why) : 'No responses') + '</span>' + (L.what === 'step' || L.what === 'end' ? '' : '<button data-do="lwait" title="Stop the fuse and take your time">Wait</button>') : L.later ? '<span>You can respond after others have</span><button data-do="lok" title="Space. Nobody sees it until they\u2019ve answered">Pass now</button>' : me_ && why ? '<span>You have ' + esc(why) + '</span>' : me_ ? '' : wait.length ? '<span>Waiting for ' + esc(names_(wait)) + '</span>' + (slowly() ? '<button data-do="lforce">Don\u2019t wait</button>' : '') : '';
  if (d.innerHTML && auto !== 60) box.append(d); paint();
}
/* ---------- going through the steps, and pausing at one ---------- */
/** On your own: how far your turn is moving along by itself ('next' is all the way), and the turn that was last looked at. With friends the host does this (room.js). */
let walk = null, walkAt = -1, told_ = ''; // told_: the question everyone knows you're thinking about
const beat = () => (st().seats.filter(x => x.kind === 'deck' && !x.lost).length > 1 ? 130 : 60), stops = () => (G.live ? G.live.stops : G.stops) || [], setStops = l => { if (G.live) { G.live.stops = l; say({ k: 'stops', list: l }); } else { G.stops = l; clearTimeout(saveT); saveT = setTimeout(save, 400); } };
/** The words on the panel while a turn waits at a step for someone. */
const paused = (p, mine, may, ask) => { const s = st(), n = you(p) ? 'Your' : esc(s.seats[p].name) + '\u2019s'; return '<b>' + n + ' ' + stepName[s.turn.phase] + '</b><p>' + (may && mine ? 'Their turn is about to end. You can still do something.' : ask ? 'You can do something before the turn moves on.' : mine ? 'You paused here. Cast something, or carry on.' : 'Paused for a player.') + '</p>' + (mine ? '<div class="row"><button class="go" data-do="' + (G.live ? 'lok' : 'allow') + '" title="Space">' + (ask ? 'Pass' : 'Carry on') + '</button></div>' : ''); };
/** Is your turn on its way past this step? Once it's where you wanted to be, it's yours again. */
const walking = () => { const w = G.live ? you(st().turn.seat) && G.live.walk : walk; return !!w && (w === 'next' || at(w) > Math.max(2, at(st().turn.phase))); };
/** Your turn stops at a step you marked on your own turn. */
function halt(s) { const T = s.turn; if (stopAt(stops(), T.seat, T.phase, s.clock)) { G.stops = spend(stops(), T.seat, T.phase, s.clock); return true; } return T.phase === 'upkeep' && !!opt.stopAtUpkeep; }
/** The next step of a person's turn that is moving along by itself, or null. */
function stride(s) {
  const T = s.turn; if (s.end || !s.started || !isHuman(s.seats[T.seat]) || s.seats[T.seat].lost || T.over) return null;
  if (s.clock !== walkAt) { walkAt = s.clock; walk = at(T.phase) < 2 && !halt(s) ? 'main1' : null; } if (!walk) return null;
  const goal = walk === 'next' ? 5 : at(walk); if (at(T.phase) >= goal) { if (walk === 'next') { walk = null; ending = true; } else walk = null; return null; }
  return s.stack.length || s.todo || s.combat || (s.hung || []).length || (s.trig || []).length || drawWaiting(s) ? null : { who: T.seat, act: onward(s, { manualDraw: byHand_() }), ms: beat(), walk: true };
}
/** Goes to a later step by way of the ones in between, or straight back to an earlier one. */
function goTo(to) {
  const s = st(), T = s.turn; if (at(to) <= at(T.phase)) { walk = null; return act({ t: 'phase', to: to, seat: T.seat, manualDraw: byHand_() }); }
  if (G.live) { atk = null; return act({ t: 'phase', to: to, seat: me }); } walk = to; walkAt = s.clock; stepOn();
}
/** Takes the first step of a walk at once, so a click is felt. */
function stepOn() { const m = stride(st()); if (!m) return plan(); atk = null; act(m.act); }
const halted_ = () => !!stopAt(stops(), st().turn.seat, st().turn.phase, st().clock);
/** Marks a step to pause at: once, then every turn, then not at all. */
function mark(p, ph, how) {
  const s = st(), now = turned(stops(), p, ph, s.clock, how), x = now.find(y => y.s === p && y.p === ph); setStops(now); if (!G.live) plan(); render(); const late = p === s.turn.seat && s.started && (at(ph) < at(s.turn.phase) || (ph === s.turn.phase && waved(s)));
  return !x ? 'No pause at ' + your(p) + ' ' + stepName[ph] + '.' : x.e ? 'The game pauses at ' + your(p) + ' ' + stepName[ph] + ' every turn.' : 'The game pauses at ' + your(p) + (late ? ' next ' : ' ') + stepName[ph] + (late ? ', since this one is over.' : ', once. Click again for every turn.');
}
/** Where players most often want to pause, for one click: the next opponent's upkeep and end step, and the last chance before your own turn. */
function likely() {
  const s = st(), n = s.seats.length, ok = p => s.seats[p].kind === 'deck' && !s.seats[p].lost && !you(p), after = k => { for (let j = 0; j < n; j++) { const p = (k + j) % n; if (ok(p)) return p; } return -1; }, T = s.turn.seat, soon = after(T + 1); let last = -1; for (let j = 1; j < n && last < 0; j++) if (ok((me - j + n) % n)) last = (me - j + n) % n; if (soon < 0) return [];
  const early = ok(T) && at(s.turn.phase) < 5 ? T : soon, l = [[soon, 'upkeep', 'Before they draw'], [early, 'end', early === T ? 'This turn' : 'Their next turn'], [last, 'end', 'Right before your turn']]; return l.filter((x, k) => l.findIndex(y => y[0] === x[0] && y[1] === x[1]) === k);
}
/** Every player's steps, to pick where to pause. It hangs under the bar with the steps. */
function stopsBox() {
  const m = modal('<header><h2>Pause the game</h2><button class="plain" data-do="close" aria-label="Close">' + svg('M6 6l12 12M18 6L6 18') + '</button></header><p class="soft">The turn waits there until you carry on, so you can cast something.</p><div class="quick_"></div><div class="stops_"></div><footer><span class="soft">Click a step once to pause one time, again for every turn.</span><button data-do="none">Clear all</button><button class="go" data-do="close">Done</button></footer>', { none: () => { setStops([]); plan(); render(); draw(); }, st: b => { mark(+b.dataset.p, b.dataset.v); draw(b); }, qk: b => { mark(+b.dataset.p, b.dataset.v, b.getAttribute('aria-pressed') === 'true' ? 'off' : 'once'); draw(b); } });
  const state = (p, x) => { const y = stopAt(stops(), p, x, st().clock); return !y || (y.u != null && !y.e) ? 'Off' : y.e ? 'Every turn' : 'Once'; };
  const draw = from => {
    const s = st(), l = s.seats.map((x, p) => p).filter(p => s.seats[p].kind === 'deck' && !s.seats[p].lost), order = l.filter(p => p !== me).concat(l.includes(me) ? me : []), again_ = from && '[data-do=' + from.dataset.do + '][data-p="' + from.dataset.p + '"][data-v=' + from.dataset.v + ']';
    $('.quick_', m).innerHTML = likely().map(([p, x, why]) => { const on = state(p, x) !== 'Off'; return '<button data-do="qk" data-p="' + p + '" data-v="' + x + '" style="' + tint(p) + '" aria-pressed="' + on + '"><i>' + svg(PIC[x]) + '</i><span><b>' + esc(s.seats[p].name) + '\u2019s ' + stepName[x] + '</b><small>' + why + '</small></span></button>'; }).join('');
    $('.stops_', m).innerHTML = '<span></span>' + STEPS.map(x => '<b>' + PHASES.find(y => y[0] === x)[1] + '</b>').join('') + order.map(p => '<em style="' + tint(p) + '">' + face(p) + '<span>' + (p === me ? 'Your turn' : esc(s.seats[p].name)) + '</span></em>' + STEPS.map(x => { const k = state(p, x); return '<button data-do="st" data-p="' + p + '" data-v="' + x + '" style="' + tint(p) + '" class="' + (k === 'Off' ? '' : k === 'Once' ? 'once' : 'every') + (s.started && p === s.turn.seat && x === s.turn.phase ? ' here' : '') + '" aria-label="' + esc(p === me ? 'Your turn' : s.seats[p].name) + ', ' + stepName[x] + ': ' + k + '"><i>' + svg(PIC[x]) + '</i>' + (k === 'Off' ? '' : k) + '</button>'; }).join('')).join('');
    if (again_) { const e = $(again_, m); if (e) e.focus(); }
  }; draw(); m.classList.add('pausing'); m.parentElement.classList.add('under');
}
/* ---------- being told to sacrifice something ---------- */
/** seat.owe: what a card made you sacrifice. You choose which. */
function payUp(p, q) {
  const l = offered(st(), p, q.what, G.defs).map(c => c.i), n = Math.min(q.n, l.length); if (!n) return act({ t: 'waive', seat: p, k: q.k }); focus(p); sound('alert'); let got = l.length === n ? l.slice() : [];
  const m = modal('<h2 data-owe="' + q.k + '">Sacrifice ' + esc(amount(n, q.what)) + '</h2><p class="soft">' + esc(!q.by ? 'You were asked to.' : 'Because of ' + q.by + '.') + ' Click to choose.</p><div class="grid" data-nomenu></div><div class="row"><button class="go" data-do="ok">Sacrifice</button><button class="plain" data-do="no">I don\u2019t have to</button></div>', { ok: () => { closeModal(); act({ t: 'sac', seat: p, ids: got, owe: q.k }); }, no: () => { closeModal(); act({ t: 'waive', seat: p, k: q.k }); } }, { stay: true });
  const draw = () => { $('.grid', m).replaceChildren(...l.map(i => { const k = got.indexOf(i); return pick_(i, k >= 0, () => { if (k >= 0) got.splice(k, 1); else { if (got.length >= n) got.shift(); got.push(i); } draw(); }, k < 0 ? '' : 'Sacrifice'); })); $('.go', m).disabled = got.length !== n; }; draw();
}
/** Makes other players sacrifice: who, how many, and what kind. */
function makeSac(only) {
  const s = st(), l = s.seats.map((x, p) => p).filter(p => s.seats[p].kind === 'deck' && !s.seats[p].lost), foes = l.filter(p => p !== me); if (!l.length) return; let n = 1;
  const m = modal('<h2>Make a player sacrifice</h2><div class="row"><label>Who<select id="sw">' + (foes.length > 1 ? '<option value="foes">Each opponent</option>' : '') + '<option value="all">Every player</option>' + foes.concat(l.includes(me) ? me : []).map(p => '<option value="' + p + '"' + (p === only || (only == null && foes.length === 1 && p === foes[0]) ? ' selected' : '') + '>' + (p === me ? 'You' : esc(s.seats[p].name)) + '</option>').join('') + '</select></label><div class="num many_"><button data-do="less" aria-label="Fewer">\u2212</button><b id="sn">1</b><button data-do="plus" aria-label="More">+</button></div></div><div class="sacs">' + SACS.map(w => '<button data-do="sk" data-v="' + w + '"></button>').join('') + '</div><p class="soft">They choose what to give up. The computer gives up what it needs least.</p><div class="row"><button data-do="close">Cancel</button></div>', {
    less: () => { n = Math.max(1, n - 1); draw(); }, plus: () => { n = Math.min(20, n + 1); draw(); },
    sk: b => { const w = $('#sw', m).value, to = w === 'foes' ? foes : w === 'all' ? l : [+w]; closeModal(); act(to.map(p => ({ t: 'edict', seat: p, n, what: b.dataset.v }))); } });
  const draw = () => { $('#sn', m).textContent = n; m.querySelectorAll('.sacs button').forEach(b => { const t = amount(n, b.dataset.v); b.textContent = t[0].toUpperCase() + t.slice(1); }); }; draw();
}
/* ---------- doing things ---------- */
/** auto: an opponent's move. Undo goes back to your own last decision, not through each of theirs. */
function act(a, auto) { actAt = Date.now(); if (!auto) breathe(4000); if (!auto) noteTaps([].concat(a));
  if (G.live) return tell(a, auto);
  // answering a trigger with a card of yours: the trigger waits, with its target chosen, until you're done
  if (!auto && coming && coming.ask && coming.act.t === 'fire' && /^(cast|use)$/.test([].concat(a)[0].t)) a = [Object.assign({}, coming.act, { t: 'hang', all: true })].concat(a);
  const told = [], before = st(), hit = [].concat(a).find(x => (x.t === 'cast' && !x.down) || (x.t === 'move' && x.to === 'battlefield' && !x.down && (x.ids || []).length === 1 && /^(hand|command)$/.test((before.cards[x.ids[0]] || {}).z))), next = (!!before.quiet === !opt.trig ? [] : [{ t: 'quiet', val: !opt.trig, seat: 0 }]).concat(a).reduce((x, y) => { const z = reduce(x, y, G.defs); told.push(...tales(x, z, y)); return z; }, before);
  if (next === before) return false;
  if (!auto) { chain = 0; const run = [].concat(a)[0].run, more = run != null && run === ran.on && past.length; ran.on = run == null ? null : run; if (!more) past.push(before); if (past.length > 150) past.shift(); future = []; }
  aimedAt(before, [].concat(a));
  if (!auto && walk && walk !== 'main1' && /^(cast|attack|endCombat)$/.test([].concat(a)[0].t)) walk = null; star = hit ? hit.id || hit.ids[0] : null; const T0 = before.turn; G.state = next; if (walk && isHuman(next.seats[next.turn.seat]) && next.clock === before.clock && next.turn.phase !== T0.phase && halt(next)) walk = null; after(); star = null; if (a.t === 'shuffle' && a.seat === me) riffle($('[data-pile="library"]')); hear(before, next, [].concat(a)); news(before, next); storied(told); return true;
}
/** Quick clicks on the same total belong together: one line in the log, and one step back. what: which total. */
const ran = { key: '', at: 0, id: '', on: null };
function runOf(what) { const now = Date.now(); if (ran.key !== what || ran.G !== G || now - ran.at > 1800) Object.assign(ran, { key: what, G, id: me + '-' + now.toString(36) }); ran.at = now; return ran.id; }
/** Targets you still have to deal with stay marked until your next spell. */
function aimedAt(before, acts) { const last = acts.slice(-1)[0]; if (!last) return; const rs = last.t === 'resolve' && before.cards[last.id || before.stack[before.stack.length - 1]]; if (/^(cast|nextTurn)$/.test(last.t)) marked = []; if (rs && rs.aims && isHuman(before.seats[rs.c]) && (rs.left || []).length) marked = rs.aims.filter(x => x.i).map(x => x.i); }
/** The sounds of a move. A card that takes the middle of the screen lands later, so its thump waits for that. */
function hear(a, b, acts) { const late = showing(); cues(a, b, acts, isHuman, c => rowOf(f(c)) === 2).forEach(([n, d, g]) => sound(late && /^(land|place)$/.test(n) ? 'slide' : n, d, g)); }
function after() {
  sel = new Set([...sel].filter(i => card(i))); if (hover && !card(hover)) hover = null;
  if (pick && !(card(pick) && card(pick).z === 'battlefield')) pick = null;
  if (aiming() && source() && !card(source())) cancelAim();
  render(); mood_music(); plan(); pump(); choosing(); if (redo_ && modalOpen()) redo_(); clearTimeout(saveT); saveT = setTimeout(save, 400);
}
/** Things worth saying out loud after a change: someone is out, or something is left for you. */
function news(a, b) {
  const in_ = s => s.seats.map((x, p) => p).filter(p => !s.seats[p].lost); if (G.live && b.started && watching() && in_(a).length > 1 && in_(b).length === 1) toast(b.seats[in_(b)[0]].name + ' wins on turn ' + b.turn.n + '.');
  const fallen = in_(a).filter(p => b.seats[p].lost && !you(p)); if (b.started && fallen.length && !b.end && in_(b).length > 1) toast(fallen.map(p => b.seats[p].name).join(' and ') + (fallen.length > 1 ? ' are' : ' is') + ' eliminated.'); if (watching()) return;
  b.log.filter(l => l.seq && !a.log.some(x => x.seq === l.seq) && isHuman(b.seats[l.p])).forEach(l => { const from = MAKES.test(l.text.toLowerCase()) && Object.values(b.cards).find(c => l.text.endsWith('(' + faceOf(G.defs[c.d], c).name + ')')); const dig = l.text.toLowerCase().replace(/\b(two|three|four|five|six|seven)\b/, w => ['two', 'three', 'four', 'five', 'six', 'seven'].indexOf(w) + 2).match(/^(?:you )?(scry|surveil|look at the top) (\d+)\b/), eye = dig && /^look/.test(dig[1]); toast('Left for you: ' + l.text.toLowerCase(), from ? 'Make tokens' : dig ? (eye ? 'Look' : cap(dig[1])) : 'OK', () => { if (from) makeFor(from.d); else if (dig && $('.table')) look(eye ? undefined : dig[1], +dig[2]); }); });
  if (b.shared) { /* Dandân's own trigger sees to it */ } else { const had = stranded(a, G.defs).map(x => x.c.i), lone = stranded(b, G.defs).filter(x => !had.includes(x.c.i) && (!G.live || x.c.c === me)); if (lone.length) toast((you(lone[0].c.c) ? 'You control' : b.seats[lone[0].c.c].name + ' controls') + ' no ' + (lone[0].land === 'Plains' ? 'Plains' : lone[0].land + 's') + ': sacrifice ' + [...new Set(lone.map(x => faceOf(G.defs[x.c.d], x.c).name))].join(' and '), 'Sacrifice', () => { const now = new Set(stranded(st(), G.defs).map(x => x.c.i)), l = lone.filter(x => now.has(x.c.i)); [...new Set(l.map(x => x.c.c))].forEach(p => act({ t: 'sac', ids: l.filter(x => x.c.c === p).map(x => x.c.i), seat: p })); }); }
  const S = b.seats[me];
  const last = s => s.end || (s.started && !s.on && s.seats.length > 1 && in_(s).length === 1); if (last(b) && !last(a)) { const e = ended(), won = e.w != null && you(e.w); held = false; duck(5000); sound(won ? 'win' : 'lose', 700); return gameOver(); } if (last(b)) return;
  if (G.live && b.seats[me].lost) return; const dead = x => x.life <= 0 || x.dry || (x.counters.Poison || 0) >= 10 || Object.values(x.cmd).some(v => v >= 21);
  if ((G.live || b.seats.some(x => x.bot)) && !S.lost && dead(S) && !dead(a.seats[me])) over('You\u2019re out on turn ' + b.turn.n, S.life <= 0 ? 'Your life reached ' + S.life + '.' : S.dry ? 'You had to draw from an empty library.' : 'Poison or commander damage got you.');
}
/** The game is decided: { w: who won, or null }. Otherwise null. */
const ended = () => { const s = st(); if (s.end) return s.end; const l = s.seats.map((x, p) => p).filter(p => !s.seats[p].lost); return s.started && !s.on && s.seats.length > 1 && l.length === 1 ? { w: l[0] } : null; };
/** Out, with their cards gone. Whoever falls last keeps theirs on the table. */
const away_ = x => x.lost && !x.fell;
let overT = 0;
/** You're out while others play on. */
function over(title, text) {
  held = !G.live; duck(5000); sound('lose', 700); clearTimeout(overT);
  overT = setTimeout(() => { if (!$('.table') || ended()) return; const done = f => () => { closeModal(); held = false; f(); }; modal('<h2>' + esc(title) + '</h2><p class="soft">' + esc(text) + '</p><div class="row">' + (G.live ? '<button class="go" data-do="out">I\u2019m out, but I\u2019ll stay</button>' : '<button class="go" data-do="again">New game</button>') + '<button data-do="on">Keep playing</button><button data-do="undo">Undo that</button>' + (G.live ? '' : '<button class="plain" data-do="quit">Back to decks</button>') + '</div>', { out: done(() => act({ t: 'out', seat: me })), again: done(again), on: done(plan), undo: done(undo), quit: done(() => quit('', true)) }, { stay: true }); }, 700);
}
/** The game is over: play again, or look at how it ended. The button at the bottom right brings this back. */
function gameOver(wait) {
  clearTimeout(overT); overT = setTimeout(() => {
    if (!$('.table') || !ended() || watching()) return;
    const draw = () => {
      const s = st(), w = ended().w, L = G.live, more = (L && L.more) || [], asked__ = more.includes(me), names = more.filter(p => !you(p)).map(p => s.seats[p].name), order = s.seats.map((x, p) => p).sort((x, y) => (y === w) - (x === w) || s.seats[y].life - s.seats[x].life);
      return '<div class="final" data-final><div class="cup" style="' + (w == null ? '' : tint(w)) + '">' + svg('M7 4h10v5a5 5 0 01-10 0zM7 6H3.500c0 3 1.500 5 4 5M17 6h3.500c0 3-1.500 5-4 5M12 14v4M8 21h8M9.500 18h5') + '</div><h2>' + (w == null ? 'Nobody is left standing' : you(w) ? (s.seats.filter((x, p) => you(p)).length > 1 || !s.seats.some((x, p) => !you(p)) ? esc(s.seats[w].name) + ' wins' : 'You win') : esc(s.seats[w].name) + ' wins') + '</h2><p class="soft">The game ended on turn ' + s.turn.n + '.</p><ul>' + order.map(p => '<li style="' + tint(p) + '"' + (p === w ? ' class="won"' : '') + '>' + (face(p) || '<span class="face">' + esc(s.seats[p].name[0] || '?') + '</span>') + '<b>' + esc(s.seats[p].name) + '</b><span>' + s.seats[p].life + ' life</span></li>').join('') + '</ul></div><div class="row main_">' +
        (L ? '<button class="go" data-do="view" autofocus>View the battlefield</button><button data-do="bye">Leave</button></div>' + (names.length ? '<p class="wants">' + esc(names.join(' and ')) + (names.length > 1 ? ' want' : ' wants') + ' to play again.</p>' : '') + (L.gone ? '' : '<div class="row less_"><button class="plain" data-do="again"' + (asked__ ? ' disabled' : '') + '>' + (asked__ ? 'Waiting for ' + esc(s.seats[0].name) + '\u2026' : 'New game') + '</button>' + (L.host ? '<button class="plain" data-do="lobby">Change decks</button>' : '') + (L.undo ? '<button class="plain" data-do="undo">Undo that</button>' : '') + '</div>')
          : '<button class="go" data-do="again">New game</button><button data-do="view" autofocus>View the battlefield</button></div><div class="row less_"><button class="plain" data-do="quit">Back to decks</button>' + (past.length ? '<button class="plain" data-do="undo">Undo that</button>' : '') + '<button class="plain" data-do="on">Keep playing</button></div>');
    };
    const done = f => () => { closeModal(); held = false; f(); }, m = modal(draw(), { again: () => { if (!G.live) return done(again)(); if (G.live.host) { closeModal(); return say({ k: 'again' }); } say({ k: 'again' }); }, view: done(() => { render(); plan(); }), bye: done(goodbye), lobby: done(() => G.link.leave('lobby')), quit: done(() => quit('', true)), undo: done(undo), on: done(() => act({ t: 'playon', seat: me })) }, { stay: true }); m.classList.add('over_');
    redo_ = () => { if (!m.isConnected) return; if (!ended()) return closeModal(); const h = draw(); if (m._was !== h) { m._was = h; m.innerHTML = h; } }; m._was = draw();
  }, wait == null ? 900 : wait);
}
/** Works out what the opponents do next, and does it after a short pause you can stop. */
function plan() {
  if (G.live) return planLive();
  clearTimeout(botT); landed(); const s = st(); if (isHuman(s.seats[s.turn.seat]) && !ending) skip = false;
  const go_ = stride(s); coming = go_ || think(s, G.defs, { ending: ending, all: !opt.mine && !skip }); if (coming && coming.next) coming = Object.assign({}, coming, { ms: beat() }); const T = s.turn;
  if (coming && !coming.next && !coming.walk && s.seats[T.seat].bot && !s.stack.length && !s.todo && !waved(s) && leaves(s, coming.act)) { // you asked to pause here
    const q = stopAt(stops(), T.seat, T.phase, s.clock), may = !q && !G.lesson && !s.shared && wantsStep(opt.prio, T.phase) && !skip && !passing() && s.seats.some((x, p) => isHuman(x) && !x.lost && (why = answer(s, G.defs, p, null, false))); if (q || may) coming = { who: T.seat, ask: 'pause', pause: true, may_: !q, act: { t: 'wave', seat: T.seat, key: 'p' + s.clock + T.phase }, ms: may ? time('step') : 0, auto: !!may && !!time('step') };
  }
  easy(s); mood(); asking(); note();
  const now = waiting(); if (now && now !== asked) { calm = Date.now() + 450; if (why || !(coming && coming.auto)) sound('alert', 350); } asked = now; // a new question: a key or click meant for the last one doesn't answer it
  if (!coming || held || (coming.ask && !coming.auto)) return quench();
  const go = () => {
    if (!$('.table') || !coming || held) return;
    if (pending().length || modalOpen() || aiming() || !$('#menu').hidden || drag || showing() || (coming.auto && document.activeElement && document.activeElement.matches('[data-dmg]'))) { botT = setTimeout(go, 300); return; } // you're in the middle of something
    const turn = st().turn.seat, mine = () => { const p = st().turn.seat; if (p !== turn && isHuman(st().seats[p])) focus(p); }; // you may be playing more than one deck
    if (coming.next) { ending = false; act({ t: 'nextTurn', stopAtUpkeep: true, manualDraw: byHand_() }, true); return mine(); }
    const o = { stopAtUpkeep: true, manualDraw: byHand_() }; act([].concat(coming.act).map(x => (x.t === 'nextTurn' ? Object.assign({}, x, o) : x.t === 'draw' ? Object.assign({}, x, { linger: true }) : x)), true); mine();
  };
  if (coming.auto) burn((now || coming.act.key || '') + '/' + coming.act.t, coming.ms, mat(coming.who)[2], busy_, go); else { quench(); botT = setTimeout(go, coming.ms * [2.6, 1.7, .6][opt.pace]); }
}
/** Nothing you could respond with? Then their spell, trigger or attack is only shown for a while. */
function easy(s) {
  if (coming && coming.pause) return; why = ''; if (s.todo) return; if (coming && coming.may) { why = coming.may; return; } const top = s.stack.length ? card(s.stack[s.stack.length - 1]) : null, asks = coming && coming.ask, spell = !coming && top && s.seats[top.c].bot, fight = !coming && !top && s.combat && s.combat.step === 'damage' && s.seats[s.combat.seat].bot;
  if (!asks && !spell && !fight) return;
  s.seats.forEach((x, p) => { if (!why && isHuman(x) && !x.lost) why = answer(s, G.defs, p, spell ? top : null, fight); });
  const long = why || !opt.auto ? time('able') : 0; if ((why || !opt.auto) && (fight || !long)) return; // attacks wait for you, and so does everything without a limit
  if (asks) Object.assign(coming, { auto: true, ms: long || time('idle') * .75 }); else if (spell) coming = { who: top.c, act: { t: 'resolve', id: top.i, seat: top.c }, ms: long || time('idle'), auto: true }; else if (noBlocks(s, G.defs)) coming = { who: s.combat.seat, act: { t: 'damage', seat: s.combat.seat }, ms: time('idle') * 1.2, auto: true };
}
/** Someone else is choosing something for a spell: says so on the stack. */
function deciding() { const t = st().todo; if (!t) return false; const box = $('.stack'), d = document.createElement('div'); if (box) { const row = $('.row', box); if (row) row.remove(); d.className = 'note'; d.innerHTML = '<span>' + (you(t.p) ? 'Waiting for your choice' : esc(st().seats[t.p].name) + ' is choosing') + '</span>'; box.append(d); } return true; }
/** Says on the question itself why the game stopped, or that it's about to carry on. */
function note() {
  document.querySelectorAll('.note').forEach(x => x.remove()); if (deciding()) return; if (!waiting()) return;
  const box = $('.stack.ask') || $('.stack') || $('#ft .bar'), auto = coming && coming.auto && !held; if (!box || (!auto && !why)) return;
  const d = document.createElement('div'); d.className = 'note' + (auto ? ' auto' : ''); d.innerHTML = auto ? '<span>' + (why ? 'You have ' + esc(why) : 'No responses') + '</span><button data-do="wait" title="Stop the fuse and take your time">Wait</button>' : '<span>You have ' + esc(why) + '</span>'; box.append(d);
}
/** What the game is waiting for you to answer, as a name for it, or '' when nothing is. */
function waiting() { const s = st(); if (s.todo) return ''; const top = s.stack[s.stack.length - 1]; return coming && coming.ask ? coming.act.key : top && s.seats[card(top).c].bot ? top : s.combat && s.combat.step === 'damage' && s.seats[s.combat.seat].bot ? 'fight' + s.clock : ''; }
/** An opponent's trigger that affects you, shown before it happens. */
function asking() {
  const s_ = st(), old = $('.stack.ask'); if (old) old.remove(); if (!coming || !coming.ask) return; if (coming.pause) { const e = document.createElement('div'); e.className = 'stack ask'; e.style.cssText = tint(coming.who); e.innerHTML = paused(coming.who, true, coming.may_ && s_.turn.phase === 'end', coming.may_); $('#md').append(e); return; } const c = card(coming.act.id) || { d: coming.act.d2, face: coming.act.face }, d = document.createElement('div');
  d.className = 'stack ask'; d.style.cssText = tint(coming.who); d.innerHTML = '<b>' + esc(st().seats[coming.who].name) + '</b><p>' + esc(f(c).name) + ': ' + esc(coming.ask) + '</p><div class="cards"></div>' + HINT + '<div class="row"><button class="go" data-do="allow" title="Space">Pass</button><button data-do="stop">I stop it</button></div>';
  if (coming.act.t === 'draw') d.innerHTML = '<b>' + esc(st().seats[coming.who].name) + '</b><p>Is about to draw for the turn. You can still change what’s on top.</p><div class="row"><button class="go" data-do="allow" title="Space">Let them draw</button></div>';
  if (c.i) $('.cards', d).append(cardEl(c.i, true)); $('#md').append(d); $('#md').classList.add('stacking'); fit();
}
const allow = no => { const a = coming && coming.ask && coming.act; if (a) { held = false; if (a.t === 'wave') G.stops = spend(stops(), a.seat, st().turn.phase, st().clock); else if (a.t === 'draw') a.linger = true; act(!no ? a : a.t === 'land' ? { t: 'stop', seat: me } : Object.assign({}, a, { fx: [] })); } };
const hold = v => { held = v; plan(); };
/** The battle theme starts when your life is a quarter of what it was, and stops once you're back above a third. */
let tense = false;
function mood_music() { const s = st(), S = s.seats[me], k = S.life / s.startLife; tense = s.started && !S.lost && S.life > 0 && k <= (tense ? .34 : .25); setScene(tense ? 'danger' : 'table'); }
const theirs = () => G.live ? st().turn.seat !== me || G.live.what === 'end' || G.live.what === 'step' : !isHuman(st().seats[st().turn.seat]) || ending;
const nextWords = () => drawWaiting(st()) ? ['drawnow', 'Draw', 'D'] : ['next', at(st().turn.phase) < 2 && st().started ? 'To main phase' : 'Next turn', 'Space'];
/** The big button: on to the next step of your turn, or your answer when the game waits for you. [what it does, its words, its title] */
function forward() {
  const s = st(), T = s.turn, L = G.live; if (!s.started || ended() || my().lost) return ['none', ended() ? 'Game over' : my().lost ? 'You\u2019re out' : 'Opening hands', ''];
  if (L ? asked_() && L.what !== 'fight' : waiting() && !/^fight/.test(waiting())) return [L ? 'lok' : coming && coming.ask ? 'allow' : 'resolve', 'Pass', 'Pass (Space)'];
  if (L && L.later) return ['lok', 'Pass', 'Pass ahead of time (Space)']; if (theirs() || !you(T.seat)) return ['none', L && you(T.seat) ? 'Waiting for others' : 'Not your turn', '']; if (L && L.key) return ['none', 'Waiting for others', '']; if (s.combat) return ['none', 'In combat', '']; if (s.stack.length) return L ? ['none', 'Waiting for others', ''] : ['resolve', 'Resolve', 'Space'];
  if (drawWaiting(s)) return ['drawnow', 'Draw', 'D']; const k = at(T.phase); return walking() || (coming && coming.walk) ? ['none', 'Moving on\u2026', ''] : ['nextphase', k >= 5 ? 'End turn' : 'Go to ' + { upkeep: 'upkeep', draw: 'draw', main1: 'main phase', combat: 'combat', main2: 'main phase 2', end: 'end step' }[STEPS[k + 1]], 'Next phase (Space or P)'];
}
let npWas = { t: '', at: 0 }; // when the big button last changed: a click meant for what it said before does nothing
function mood() { mood_(); const b = $('#np'), n = $('#nx'); if (n) { n.classList.remove('go'); n.classList.toggle('on_', n.dataset.do === 'lhold' && G.live.hold === me || (n.dataset.do === 'hold' && held)); if (n.dataset.do === 'drawnow') { n.dataset.do = 'next'; n.textContent = 'Next turn'; } } if (!b) return; [b.dataset.do, b.textContent, b.title] = forward(); if (npWas.t !== b.textContent) npWas = { t: b.textContent, at: Date.now() }; b.disabled = b.dataset.do === 'none'; b.className = b.disabled ? '' : 'go'; }
/** The button beside it: end your turn, or hold the opponents while they act. */
function mood_() {
  const b = $('#nx'); if (!b) return; if (watching()) { b.dataset.do = 'none'; b.textContent = 'Watching'; b.className = ''; b.title = ''; b.disabled = true; return; } if (G.live && ended()) { b.dataset.do = 'theend'; b.textContent = 'Game over\u2026'; b.className = 'go' + ((G.live.more || []).some(p => !you(p)) ? ' nudge' : ''); b.title = 'The game is over'; b.disabled = false; return; } if (G.live) {
    const L = G.live, T = st().turn.seat, gone_ = T !== me && !L.on[T], held_ = L.hold != null; b.disabled = held_ && L.hold !== me; b.className = !held_ && T === me && L.what !== 'end' ? 'go' : held_ && L.hold === me ? 'go' : '';
    [b.dataset.do, b.textContent, b.title] = !st().started || st().seats[me].lost ? ['none', st().seats[me].lost ? 'Watching' : 'Opening hands', ''] : held_ ? ['lhold', L.hold === me ? 'Carry on' : st().seats[L.hold].name + ' said hold on', ''] : gone_ ? ['lskip', 'Skip their turn', st().seats[T].name + ' is disconnected'] : T === me && L.what === 'step' ? ['none', 'Paused', ''] : T === me && L.what !== 'end' ? (walking() ? ['none', 'Next turn', ''] : nextWords()) : T === me ? ['none', 'Ending turn\u2026', ''] : ['lhold', 'Hold on', 'Ask everyone to wait while you think']; if (b.dataset.do === 'none') b.disabled = true; return;
  }
  b.disabled = false; if (ended()) { b.dataset.do = 'theend'; b.textContent = 'Play again\u2026'; b.className = 'go'; b.title = 'The game is over'; return; } if (coming && coming.walk) { b.dataset.do = 'none'; b.textContent = nextWords()[1]; b.className = 'go'; b.title = ''; b.disabled = true; return; }
  const t = theirs() || (coming && !coming.next);
  if (theirs() && !skip && !held && waiting() && !(coming && coming.pause)) { b.dataset.do = 'skip'; b.textContent = 'Skip ahead'; b.className = ''; b.title = 'Only stop for things that affect you'; return; }
  b.dataset.do = t ? 'hold' : nextWords()[0]; b.textContent = t ? (held ? 'Continue' : 'Hold on') : nextWords()[1]; b.className = t && !held ? '' : 'go'; b.title = t ? 'Pause the opponents so you can respond' : 'Space'; }
const save = () => G.live || G.lesson ? Promise.resolve() : setKv('game', { state: G.state, defs: G.defs, toks: G.toks, mats: G.mats, start: G.start, stops: G.stops }).catch(() => {});
function undo() { if (G.live) { cancelAim(); ran.key = ''; return say({ k: 'undo' }); } cancelAim(); marked = []; if (!past.length) return; ran.key = ''; ran.on = null; future.push(st()); ending = held = skip = false; atk = pick = walk = null; G.state = past.pop(); walkAt = st().clock; if (st().started && at(st().turn.phase) < 2 && !halted_()) walk = 'main1'; sound('undo'); after(); if (!st().started) opening(); }
function redo() { cancelAim(); if (!future.length) return; past.push(st()); walk = null; G.state = future.pop(); walkAt = -1; sound('undo'); after(); }
const showHand = () => say({ k: 'show', on: !G.live.open.includes(me) });
const targets = i => (sel.has(i) ? [...sel] : [i]);
function move(ids, to, extra) {
  const c = card(ids[0]); if (!c) return;
  // several cards going on top of a library: the first one picked ends up on top
  const list = to === 'library' && !(extra && extra.pos === 'bottom') ? ids.slice().reverse() : ids;
  act(Object.assign({ t: 'move', ids: list, to: to, seat: whose(c) }, extra)); sel.clear(); marks();
}
/** Playing a card: lands are put down; spells are cast, and permanents resolve right away unless you use the stack for everything. */
function play(i, face, hint) {
  const c = card(i), d = def(c), x = (d.faces || [])[face || 0] || d; if (aiming()) return; if (c.z === 'command' && c.o !== me) return toast(f(c).name + ' is ' + st().seats[c.o].name + '\u2019s commander.'); if (/^(exile|graveyard)$/.test(c.z)) closeModal(); // cast from the list of what's in there
  const s = st(), may = mayPlay(c, me) ? c.may : null, seat = may ? me : whose(c), way = shared() && c.z === 'graveyard' ? reuse(d) : null, land = () => act({ t: 'move', ids: [i], to: 'battlefield', face: face, seat: seat }), all = ways(d, face), l = c.adv ? all.slice(0, 1) : all.filter(w => !!w.copy === (c.z === 'battlefield')); // after its adventure, only the rest of the card is left
  if (may && !may.play && rowOf(x) === 2) return toast('You may cast that card, and lands aren\u2019t cast.'); if (rowOf(x) === 2 && l.length < 2) return land();
  askWay(x.name.split(' // ')[0], l, w => (rowOf(x) === 2 && !w.half ? land() : askKick(w.half == null ? x.name.split(' // ')[0] : faceOf(d, w).name, w.text, kick => {
    const y = w.half == null ? x : faceOf(d, w), name = y.name, dug = c.z === 'library', more = Object.assign(w.half == null ? {} : { half: w.half }, w.copy ? { copy: true } : {}, kick ? { kick } : {}), go = extra => { cast(i, y, Object.assign({ t: 'cast', id: i, face: face, seat: seat }, more, extra), { cost: w.cost, text: w.text }); if (dug && !modalOpen()) toast('That came from your library.', 'Shuffle', () => act({ t: 'shuffle', seat: seat })); }, tax = c.z === 'command' ? (s.seats[seat].tax[i] || 0) * 2 : 0; if (may && may.life && (def(c).cmc || 0) > 0) more.life = def(c).cmc;
    const X = text => { const q = xOf(w.cost, text); return then => askX(name, q, q && q.per ? mostX(s, G.defs, seat, w.cost, tax, q.per) : 0, v => then(v, q)); };
    if (isPermanent(y)) return X(w.text)(v => {
      const count = startsWith(w, v, y, { kick, count: q => tally(st(), seat, q, G.defs, null) }), au = auraOf(w), base = Object.assign(v != null ? { x: v } : {}, count ? { enter: { count: count } } : {}); if (!au) return go(base);
      pickTargets({ src: i, seat: seat, name: name, slots: [au.slot], hint: hint, done: p => { const h = p && p[0][0]; go(/^p\d/.test(h || '') ? Object.assign(base, { enter: Object.assign({ on: +h.slice(1) }, count ? { count: count } : {}), aims: aimList(p) }) : h && card(h) ? Object.assign(base, { enter: Object.assign({ host: h, p: au.p, q: au.q }, count ? { count: count } : {}), aims: aimList(p) }) : base); } });
    });
    const type = then => (asksType(w.text) ? askKind(name, kindsIn(st(), seat, G.defs), k => then(withType(w.text, k.toLowerCase()))) : then(w.text));
    type(said => askModes(name, kicked(said, kick), text => X(text)((v, q) => {
      const r = shared() ? script(d, parse(text, v, { token: tokenBy(d) }), { text, dug: !!way, token: tokenBy(d) }) : parse(text, v, { token: tokenBy(d) }), base = Object.assign({ fx: [], left: r.left }, v != null ? { x: v } : {}, q && q.life ? { life: v } : {}), way_ = way || {}, crew_ = creaturesOf(seat);
      if (way_.sac && !crew_.length) return toast(name + ': you need a creature to sacrifice.'); if (s.seats[seat].hand.filter(z => z !== i).length < (way_.toss || 0) + (r.more || 0)) return toast(name + ': you don\u2019t have enough cards to discard.');
      const paid = extra => askGive(name, 'Discard', s.seats[seat].hand.filter(z => z !== i), (way_.toss || 0) + (r.more || 0), toss => askGive(name, 'Sacrifice', crew_, way_.sac || 0, sac => go(toss.length || sac.length ? Object.assign({ costs: { toss, sac } }, extra) : extra)));
      settleTargets(i, seat, name, r, hint, (fx, aims) => paid(!fx || (!r.fx.length && !aims.length) ? (v != null ? { x: v } : {}) : Object.assign(base, { fx: fx, aims: aims })));
    })));
  })));
}
/** Cards given up to pay for a spell. Goes straight on when there's nothing to give, or nothing to choose between. */
function askGive(name, verb, l, n, then) {
  if (!n) return then([]); if (l.length === n) return then(l.slice()); const got = [], what_ = verb === 'Discard' ? (n === 1 ? 'a card' : n + ' cards') : n === 1 ? 'a creature' : n + ' creatures';
  const m = modal('<h2>' + esc(name) + ': ' + verb.toLowerCase() + ' ' + what_ + '</h2><p class="soft">This is part of what it costs.</p><div class="grid" data-nomenu></div><div class="row"><button class="go" data-do="ok">Cast it</button><button data-do="close">Cancel</button></div>', { ok: () => { closeModal(); then(got); } });
  const draw = () => { $('.grid', m).replaceChildren(...l.map(i => { const at = got.indexOf(i); return pick_(i, at >= 0, () => { if (at >= 0) got.splice(at, 1); else { if (got.length >= n) got.pop(); got.push(i); } draw(); }, at < 0 ? '' : verb); })); $('.go', m).disabled = got.length !== n; }; draw();
}
/** A card to click in a dialog, with a word under it. */
function pick_(i, on, click, mark) { const w = document.createElement('div'), e = cardEl(i, true); w.className = 'look'; delete e.dataset.i; e.title = f(card(i)).name; e.onmouseenter = () => preview(i); if (click) { e.tabIndex = 0; e.onclick = click; e.onkeydown = ev => { if (ev.key === 'Enter') click(); }; } e.classList.toggle('sel', !!on); w.append(e); w.insertAdjacentHTML('beforeend', '<span class="spot">' + esc(mark || '') + '</span>'); return w; }
/* ---------- choices a card asks for once something has happened ---------- */
let chT = 0; const later = new Set();
/** The next thing to choose: whether a commander goes back to the command zone, cards to find in your library, or the creature type of a card that just entered. */
const choice = () => { const s = st(), z = Object.values(s.cards).find(c => c.back && isHuman(s.seats[c.o]) && !s.seats[c.o].lost); if (z) return { p: z.o, z: z.i }; const w = Object.values(s.cards).find(c => c.door && c.z === 'battlefield' && isHuman(s.seats[c.c]) && !s.seats[c.c].lost); if (w) return { p: w.c, w: w.i }; const r = s.seats.findIndex((x, p) => x.bear && isHuman(x) && !x.lost && (!G.live || p === me) && x.battlefield.some(i => isCreature(card(i), def(card(i))))); if (r >= 0) return { p: r, r: true }; const ow = s.seats.findIndex((x, p) => (x.owe || []).length && isHuman(x) && !x.lost && (!G.live || p === me)); if (ow >= 0) return { p: ow, o: s.seats[ow].owe[0] }; if (s.todo) return isHuman(s.seats[s.todo.p]) && (!G.live || s.todo.p === me) ? { p: s.todo.p, t: s.todo } : null; for (let p = 0; p < s.seats.length; p++) if (isHuman(s.seats[p]) && !s.seats[p].lost) { const q = (s.seats[p].find || [])[0]; if (q) return { p, q }; const i = s.seats[p].battlefield.find(j => !card(j).kind && !later.has(j) && asksKind(def(card(j)), card(j))); if (i) return { p, i }; } return null; };
function choosing() {
  if (G.live) wants();
  clearTimeout(chT); const m = $('.dlg [data-find]'); if (m && !st().seats.some(x => (x.find || []).some(q => String(q.k) === m.dataset.find))) closeModal(); // taken back
  const o = $('.dlg [data-todo]'); if (o && !(st().todo && String(st().todo.k) === o.dataset.todo)) closeModal();
  const ow = $('.dlg [data-owe]'); if (ow && !st().seats.some(x => (x.owe || []).some(q => String(q.k) === ow.dataset.owe))) closeModal();
  const h = $('.dlg [data-home]'); if (h && !(card(h.dataset.home) || {}).back) closeModal();
  const br = $('.dlg [data-bear]'); if (br && !(st().seats[+br.dataset.bear] || {}).bear) closeModal();
  const dr = $('.dlg [data-door]'); if (dr && !(card(dr.dataset.door) || {}).door) closeModal();
  if (!$('.table') || watching() || reveal || !choice()) return; if (modalOpen() || aiming() || showing() || drag || !$('#menu').hidden) { chT = setTimeout(choosing, 300); return; }
  const c = choice(); if (c.t && c.t.what === 'dig') { focus(c.p); looking('look', c.t.ids.length, false, true); return digging(c.t); } if (c.z) goHome(c.p, c.z); else if (c.w) atDoor(c.p, c.w); else if (c.r) pickBearer(c.p); else if (c.o) payUp(c.p, c.o); else if (c.t) { focus(c.p); if (/^(order|tell|sift)$/.test(c.t.what)) { looking(c.t.what !== 'sift' ? 'look' : c.t.to === 'bottom' ? 'scry' : 'surveil', c.t.ids.length, false, true); decide(c.t); } else decide(c.t); } else if (c.q) lift('search', 0, true, () => search(c.p, c.q)); else typeOf_(c.i, () => later.add(c.i));
}
/** You're looking at the top of someone's library, and say where each card goes. With t.pick a card says how many to take, and where the rest goes. */
function digging(t) {
  if (!st().todo || st().todo.k !== t.k || modalOpen()) return; const who = t.foe === me ? 'your' : st().seats[t.foe].name + '\u2019s', src = t.d && G.defs[t.d] ? faceOf(G.defs[t.d], { face: t.face }).name : '', n = t.ids.length, p = t.pick, WHERE = [['top', 'Back on top'], ['bottom', 'Bottom (random)'], ['graveyard', 'Graveyard'], ['exile', 'Exile face up'], ['veil', 'Exile face down'], ['battlefield', 'My battlefield'], ['hand', 'Owner\u2019s hand']], name = z => (WHERE.find(x => x[0] === z) || ['', ''])[1];
  let own_ = !p, got = p && !p.may && p.n >= n ? t.ids.slice() : [], may = false; const ids = t.ids.slice(), to = {}; ids.forEach(i => { to[i] = p ? t.back : 'top'; });
  const send = () => { const a = { t: 'decide', k: t.k, seat: t.p }, put = (i, z) => (a[z] = a[z] || []).push(i); ids.forEach(i => put(i, own_ ? to[i] : got.includes(i) ? p.to : t.back)); if (own_) a.free = true; if (own_ && may && !t.may) a.may = true; closeModal(); act(a); };
  const m = modal('<h2 data-todo="' + t.k + '">' + esc((src ? src + ': top ' : 'Top ') + (n === 1 ? 'card' : n + ' cards') + ' of ' + who + ' library') + '</h2><p class="soft" id="dg_"></p><div class="grid" data-nomenu></div><div class="all_"></div><div class="row"><button class="go" data-do="ok">Done</button>' + (p ? '<button data-do="own">Place each card myself</button>' : '') + '</div>', {
    ok: send, own: () => { own_ = true; ids.forEach(i => { to[i] = got.includes(i) ? p.to : t.back; }); draw(); }, l: b => swap(b.dataset.i, -1), r: b => swap(b.dataset.i, 1), all: b => { ids.forEach(i => { to[i] = b.dataset.v; }); draw(); } }, { stay: true, onclose: () => looking('') }); sound('alert'); m.classList.add('digs');
  const swap = (i, d) => { const k = ids.indexOf(i); if (ids[k + d]) { [ids[k], ids[k + d]] = [ids[k + d], ids[k]]; draw(); } };
  const draw = () => {
    $('#dg_', m).textContent = own_ ? (t.say ? cap(t.say.replace(/~/g, src || 'it')) : 'Only you see these. Choose where each one goes; the first card is on top.') : (p.may ? 'Choose up to ' : 'Choose ') + p.n + (p.want ? ' ' + p.want : '') + (p.n === 1 ? ' card: ' : ' cards: ') + name(p.to).toLowerCase() + '. The rest: ' + name(t.back).toLowerCase() + '.'; const b = $('[data-do=own]', m); if (b) b.hidden = own_;
    $('.grid', m).replaceChildren(...ids.map((i, k) => {
      if (!own_) { const on = got.includes(i); return pick_(i, on, () => { if (on) got = got.filter(x => x !== i); else { if (got.length >= p.n) got.shift(); got.push(i); } draw(); }, name(on ? p.to : t.back)); }
      const w = pick_(i, false, null, ''); w.querySelector('.spot').remove(); w.insertAdjacentHTML('beforeend', '<select aria-label="Where ' + esc(f(card(i)).name) + ' goes">' + WHERE.map(o => '<option value="' + o[0] + '"' + (to[i] === o[0] ? ' selected' : '') + '>' + o[1] + '</option>').join('') + '</select>' + (n > 1 ? '<div class="row"><button data-do="l" data-i="' + i + '" aria-label="Move earlier"' + (k ? '' : ' disabled') + '>\u2190</button><button data-do="r" data-i="' + i + '" aria-label="Move later"' + (ids[k + 1] ? '' : ' disabled') + '>\u2192</button></div>' : '')); $('select', w).onchange = e => { to[i] = e.target.value; draw(); }; return w;
    }));
    const out = own_ && !t.may && ids.some(i => /^(exile|veil)$/.test(to[i])); $('.all_', m).innerHTML = own_ ? (n > 1 ? '<div class="row"><span class="soft">All of them:</span>' + WHERE.map(o => '<button class="plain" data-do="all" data-v="' + o[0] + '">' + o[1] + '</button>').join('') + '</div>' : '') + (out ? '<label class="tick"><input type="checkbox" id="dm_"' + (may ? ' checked' : '') + '> I may play the cards I exile, with any mana</label>' : '') : ''; if ($('#dm_', m)) $('#dm_', m).onchange = e => { may = e.target.checked; };
    $('.go', m).disabled = !own_ && !(p.may ? got.length <= p.n : got.length === Math.min(p.n, n));
  }; draw();
}
/** The choice in the middle of a spell or ability of a shared deck: s.todo. */
function decide(t) {
  if (!st().todo || st().todo.k !== t.k || modalOpen()) return; const from = t.i && card(t.i), name = from ? f(from).name : faceOf(G.defs[t.d] || NONE, { face: t.face }).name || 'A card', hand = my().hand.filter(i => card(i)), next = drawsNext(st()), who = next === me ? 'You draw' : st().seats[next].name + ' draws', cards_ = n => (n === 1 ? 'a card' : n + ' cards');
  const send = a => { closeModal(); act(Object.assign({ t: 'decide', k: t.k, seat: t.p }, a)); }, pic = pick_;
  const open = (title, text, body, does, close) => { const m = modal('<h2 data-todo="' + t.k + '">' + esc(name) + ': ' + title + '</h2><p class="soft">' + esc(text) + '</p>' + body, does, { stay: true, onclose: close }); sound('alert'); return m; }, grid = '<div class="grid" data-nomenu></div>', done = '<div class="row"><button class="go" data-do="ok">Done</button></div>';
  if (t.what === 'sift') { // scry or surveil: which cards leave, and the order of those that stay
    const low = t.to === 'bottom', n = t.ids.length, ids = t.ids.slice(), off = new Set(), spots = ['On top', '2nd from the top', '3rd from the top'], stay = () => ids.filter(i => !off.has(i)), swap = (i, d) => { const l = stay(), k = l.indexOf(i), j = l[k + d]; if (!j) return; const a = ids.indexOf(i), b = ids.indexOf(j); [ids[a], ids[b]] = [ids[b], ids[a]]; draw(); };
    const m = open((low ? 'scry ' : 'surveil ') + n, 'Click a card to ' + (low ? 'put it on the bottom' : 'put it into the graveyard') + '. ' + (n > 1 ? 'Use the arrows to order the rest. ' : '') + who + ' next.', grid + done, { l: b => swap(b.dataset.i, -1), r: b => swap(b.dataset.i, 1), ok: () => send({ ids: stay(), off: ids.filter(i => off.has(i)) }) }, () => looking(''));
    const draw = () => $('.grid', m).replaceChildren(...stay().concat(ids.filter(i => off.has(i))).map(i => { const k = stay().indexOf(i), gone = off.has(i), w = pic(i, gone, () => { if (gone) off.delete(i); else off.add(i); draw(); }, gone ? (low ? 'Bottom of the library' : 'Graveyard') : spots[k]); if (n > 1) w.insertAdjacentHTML('beforeend', '<div class="row"><button data-do="l" data-i="' + i + '" aria-label="Move left"' + (k > 0 ? '' : ' disabled') + '>←</button><button data-do="r" data-i="' + i + '" aria-label="Move right"' + (!gone && stay()[k + 1] ? '' : ' disabled') + '>→</button></div>'); return w; })); return draw();
  }
  if (t.what === 'wake') {
    const got = t.ids.slice().sort((a, b) => (/Add \{.\}\{/.test(def(card(b)).text) ? 1 : 0) - (/Add \{.\}\{/.test(def(card(a)).text) ? 1 : 0)).slice(0, t.n), m = open('untap up to ' + t.n + ' lands', 'Click a land to choose it or leave it.', grid + done, { ok: () => send({ ids: got }) });
    const draw = () => $('.grid', m).replaceChildren(...t.ids.map(i => { const at = got.indexOf(i); return pic(i, at >= 0, () => { if (at >= 0) got.splice(at, 1); else { if (got.length >= t.n) got.shift(); got.push(i); } draw(); }, at < 0 ? '' : 'Untap'); })); return draw();
  }
  if (t.what === 'trek') { const m = open('explored', (card(t.at) ? f(card(t.at)).name + ' found a nonland card. ' : '') + 'Leave it on top of your library, or put it into your graveyard.', grid + '<div class="row"><button class="go" data-do="top">Leave on top</button><button data-do="bin">Graveyard</button></div>', { top: () => send({ ids: t.ids.slice() }), bin: () => send({ ids: [] }) }); $('.grid', m).append(pic(t.ids[0], false, null, '')); return; }
  if (t.what === 'home') { const m = open('return a land to your hand', 'Click the land to take back.', grid, {}); $('.grid', m).append(...t.ids.map(i => pic(i, false, () => send({ ids: [i] }), card(i).tapped ? 'Tapped' : ''))); return; }
  if (t.what === 'pluck' || t.what === 'peek') { // their hand, with what may be taken from it
    const ok = t.ok || [], m = open((you(t.foe) ? 'your' : st().seats[t.foe].name + '’s') + ' hand', ok.length ? 'Choose an instant or sorcery for them to discard.' : t.what === 'pluck' ? 'There is no instant or sorcery to discard.' : 'This is what’s left of it.', grid + (ok.length ? '' : done), { ok: () => send({ ids: [] }) }); $('.grid', m).append(...t.ids.filter(i => card(i)).map(i => pic(i, false, ok.includes(i) ? () => send({ ids: [i] }) : null, ok.includes(i) ? 'Discard' : ''))); return;
  }
  if (t.ids) { // the top cards, to put in order
    const ids = t.ids.slice(), spots = t.what === 'tell' ? ['Your hand', 'Top of the library', 'Bottom of the library'] : ['On top', '2nd from the top', '3rd from the top'], swap = (k, d) => { if (ids[k + d]) { [ids[k], ids[k + d]] = [ids[k + d], ids[k]]; draw(); } };
    const m = open(t.what === 'tell' ? 'one to hand, one on top, one on the bottom' : 'put them back in any order', 'Use the arrows to swap cards. ' + who + ' next.', grid + done, { l: b => swap(+b.dataset.k, -1), r: b => swap(+b.dataset.k, 1), ok: () => send({ ids }) }, () => looking(''));
    const draw = () => $('.grid', m).replaceChildren(...ids.map((i, k) => { const w = pic(i, false, null, spots[k]); w.insertAdjacentHTML('beforeend', '<div class="row"><button data-do="l" data-k="' + k + '" aria-label="Move left"' + (k ? '' : ' disabled') + '>←</button><button data-do="r" data-k="' + k + '" aria-label="Move right"' + (ids[k + 1] ? '' : ' disabled') + '>→</button></div>'); return w; })); return draw();
  }
  if (t.what === 'back' || t.what === 'toss') {
    const got = [], back = t.what === 'back', m = open(back ? 'put ' + cards_(t.n) + ' on top' : 'discard ' + cards_(t.n), back ? 'Click them in order: the first one ends up on top. ' + who + ' next.' : name === 'Chart a Course' ? 'You didn’t attack this turn.' : t.at && card(t.at) ? f(card(t.at)).name + ' connives: each nonland card you discard puts a +1/+1 counter on it.' : t.n === 1 ? 'Click the card to discard.' : 'Click the cards to discard.', grid + done, { ok: () => send({ ids: got }) });
    const draw = () => { $('.grid', m).replaceChildren(...hand.map(i => { const at = got.indexOf(i); return pic(i, at >= 0, () => { if (at >= 0) got.splice(at, 1); else { if (got.length >= t.n) got.pop(); got.push(i); } draw(); }, at < 0 ? '' : back ? (at ? '2nd from the top' : 'On top') : 'Discard'); })); $('.go', m).disabled = got.length !== t.n; }; return draw();
  }
  if (t.what === 'name') {
    const n = new Map(); Object.values(st().cards).concat(Object.values(G.defs).map(d => ({ d: d.id }))).forEach(c => { const d = G.defs[c.d]; if (d && !/Token/.test(d.type) && !(t.foe != null && /\bLand\b/.test(d.type)) && !n.has(d.name)) n.set(d.name, d); }); const l = [...n.values()].sort((a, b) => a.name.localeCompare(b.name));
    open('name a ' + (t.foe != null ? 'nonland ' : '') + 'card', t.foe != null ? (you(t.foe) ? 'You show your hand and discard' : st().seats[t.foe].name + ' shows their hand and discards') + ' every card with that name.' : 'The top card is milled. If it has that name, you draw two cards, and otherwise one.', '<div class="named">' + l.map(d => '<button data-do="nm" data-def="' + esc(d.id) + '">' + esc(d.name) + '</button>').join('') + '</div>', { nm: b => send({ name: G.defs[b.dataset.def].name }) }); return;
  }
  if (t.what === 'drop') {
    const l = hand.filter(i => droppable(def(card(i)))), hosts = st().seats.flatMap(x => x.battlefield).filter(i => isCreature(card(i), def(card(i)))); let aura = null;
    const m = open('put a card onto the battlefield', 'You may put an artifact, creature, enchantment or land from your hand onto the battlefield.', grid + '<div class="row"><button data-do="no">Nothing</button></div>', { no: () => send({ ids: [] }) });
    const draw = () => $('.grid', m).replaceChildren(...(aura ? hosts.map(i => pic(i, false, () => send({ ids: [aura], host: i }), st().seats[card(i).c].name)) : l.filter(i => hosts.length || !/\bAura\b/.test(def(card(i)).type)).map(i => pic(i, false, () => { if (/\bAura\b/.test(def(card(i)).type)) { aura = i; $('.soft', m).textContent = 'Which creature does ' + def(card(i)).name + ' go on?'; return draw(); } send({ ids: [i] }); })))); return draw();
  }
  if (t.what === 'word') {
    let w = t.words[0]; const at = card(t.at); const m = open('change a land type', 'On ' + (at ? f(at).name : 'that card') + (t.eot ? ', until end of turn.' : ', for good.'), '<div class="named from"></div><p class="soft">becomes</p><div class="named to"></div>', { fr: b => { w = b.dataset.v; draw(); }, to: b => send({ w: [w, b.dataset.v] }) });
    const draw = () => { $('.from', m).innerHTML = t.words.map(x => '<button data-do="fr" data-v="' + x + '" aria-pressed="' + (x === w) + '">' + x + '</button>').join(''); $('.to', m).innerHTML = LANDS.filter(x => x !== w).map(x => '<button data-do="to" data-v="' + x + '">' + x + '</button>').join(''); }; draw();
  }
}
/** Uses an ability of a shared deck's land, or a Clue: the app does all of it except paying the mana. */
const useLand = i => { const c = card(i), u = usesOf(def(c)); act({ t: 'use', id: i, seat: c.c, fx: usesFx(u, c.c, st()), aims: [], left: [], tap: !!u.tap, sac: !!u.sac }); };
/** A commander went to the graveyard or exile: its owner says whether it goes to the command zone. The question waits for an answer. */
function goHome(p, i) {
  const c = card(i), name = f(c).name, tax = (st().seats[p].tax[i] || 0) * 2, where = c.z === 'exile' ? 'exile' : 'the graveyard', act_ = a => { closeModal(); if ((card(i) || {}).back) act(Object.assign({ ids: [i], seat: p }, a)); }; sound('alert');
  const m = modal('<h2 data-home="' + esc(i) + '">Put ' + esc(name) + ' in the command zone?</h2><div class="homing"><div class="pic_" data-nomenu></div><p class="soft">Your commander went to ' + where + '. From the command zone you can cast it again' + (tax ? ', for {' + tax + '} more' : '') + '.</p></div><div class="row"><button class="go" data-do="home" autofocus>Command zone</button><button data-do="stay">Leave it in ' + where + '</button></div>', { home: () => act_({ t: 'move', to: 'command' }), stay: () => act_({ t: 'stay' }) }, { stay: true });
  const e = cardEl(i, true); delete e.dataset.i; $('.pic_', m).append(e);
}
/** A land that enters untapped for some life, or for a card shown from your hand. */
function atDoor(p, i) {
  const c = card(i), w = c.door, name = f(c).name, id = w.show && shownFor(st(), c, w.show, G.defs), by = id ? f(card(id)).name : '', say = yes => { closeModal(); if ((card(i) || {}).door) act({ t: 'door', ids: [i], yes, seat: p }); }; sound('alert');
  const m = modal('<h2 data-door="' + esc(i) + '">' + esc(name) + (w.pay ? ': pay ' + w.pay + ' life?' : ': show a card?') + '</h2><div class="homing"><div class="pic_" data-nomenu></div><p class="soft">' + (w.pay ? 'Pay ' + w.pay + ' life and it enters untapped. You have ' + st().seats[p].life + ' life.' : 'Show ' + esc(by || 'the card') + ' from your hand and it enters untapped.') + '</p></div><div class="row"><button class="go" data-do="yes" autofocus>' + (w.pay ? 'Pay ' + w.pay + ' life' : 'Show it') + '</button><button data-do="no">Enter tapped</button></div>', { yes: () => say(true), no: () => say(false) }, { stay: true });
  const e = cardEl(i, true); delete e.dataset.i; e.classList.remove('tapped'); $('.pic_', m).append(e);
}
const typeOf_ = (i, no) => askKind(f(card(i)).name, kindsIn(st(), card(i).c, G.defs), k => act({ t: 'kind', ids: [i], kind: k, seat: card(i).c }), no);
/** Finding cards in your library: the ones that fit, or every card when the app can't tell. */
function search(p, q) {
  const lib = st().seats[p].library.filter(i => card(i)).sort((a, b) => String(def(card(a)).name).localeCompare(def(card(b)).name)), fit_ = q.want ? lib.filter(i => matches(q.want, def(card(i)))) : lib, got = []; let every = !q.want || !fit_.length;
  const where = { hand: 'into your hand', graveyard: 'into your graveyard', battlefield: 'onto the battlefield' + (q.tapped ? ' tapped' : ''), top: 'on top of your library', exile: 'into exile', split: 'the first one onto the battlefield' + (q.tapped ? ' tapped' : '') + ', the other into your hand' }[q.to];
  const m = modal('<h2 data-find="' + q.k + '">Search your library</h2><p class="soft">' + esc(q.by) + ': ' + esc(q.words) + ', ' + where + '.' + (q.want && !fit_.length ? ' Nothing in your library looks right.' : '') + '</p><input id="fq" placeholder="Filter by name, type or text" autocomplete="off" autofocus><div class="grid" data-nomenu></div><div class="row"><button class="go" data-do="ok"></button><button data-do="all">Show every card</button></div>', { ok: () => { closeModal(); act({ t: 'found', k: q.k, ids: got, seat: p }); }, all: () => { every = !every; draw(); } }, { stay: true, onclose: () => looking('') });
  m.style.width = '1000px'; const box = $('#fq', m), draw = () => {
    const w = box.value.toLowerCase(), l = (every ? lib : fit_).filter(i => { const d = def(card(i)); return !w || (d.name + ' ' + d.type + ' ' + d.text).toLowerCase().includes(w); });
    $('.grid', m).replaceChildren(...l.map(i => { const e = cardEl(i, true); delete e.dataset.i; e.classList.toggle('sel', got.includes(i)); e.title = def(card(i)).name; e.onclick = () => { const at = got.indexOf(i); if (at !== -1) got.splice(at, 1); else { if (got.length >= q.n) got.shift(); got.push(i); } draw(); }; return e; }));
    $('.go', m).textContent = got.length ? 'Take ' + (got.length === 1 ? 'it' : 'these ' + got.length) : 'Find nothing'; const b = $('[data-do=all]', m); b.textContent = every ? 'Only what fits' : 'Show every card'; b.hidden = !q.want || !fit_.length;
  }; box.oninput = draw; draw();
}
const aimList = picks => picks.flat().map(w => (/^p\d/.test(w) ? { p: +w.slice(1) } : Object.assign({ i: w, z: card(w).z }, card(w).nth != null ? { nth: card(w).nth } : {})));
/** Asks for targets and how damage is divided, then hands over the finished effects, or nothing if there are no targets. */
function settleTargets(i, seat, name, r, hint, done, free) {
  if (!r.slots.length) return done(aimed(st(), seat, r, []), []);
  pickTargets({ src: i, seat: seat, name: name, slots: r.slots, hint: hint, free: free, done: picks => {
    if (!picks) return done(null, []); const cut = r.fx.find(f => f.split != null), fin = sh => done(aimed(st(), seat, r, picks, sh), aimList(picks)); if (cut && picks[cut.at].length) askShares(name, cut.split, picks[cut.at], fin); else fin();
  } });
}
/** The token a card's words describe, for the card that makes it. One the app had to make up gets its picture from Scryfall when there is one. */
const drawn = new Set(), tokenBy = d => words => {
  const id = tokenOf(words, G.defs, (d && d.tokens || []).concat((G.toks[me] || []))), t = G.defs[id]; if (t && t.forged && !t.img && !drawn.has(id)) { drawn.add(id); const game = G; searchCards('!"' + t.name + '"' + (t.p != null ? ' pow=' + t.p + ' tou=' + t.q : ''), true).then(l => { const bare = x => x.type.replace(/\bToken /, ''), sort = x => [...(x.colors || '')].sort().join(''), fit = l.filter(x => x.name === t.name && bare(x) === bare(t)), c = fit.find(x => sort(x) === sort(t) && !!x.text === !!t.text) || fit.find(x => sort(x) === sort(t)); if (c && c.img && G === game) { t.img = c.img; if (!t.text) t.text = c.text; if (G.live && known.has(id)) say({ k: 'defs', defs: { [id]: t } }); Object.keys(els).forEach(i => { if (card(i) && card(i).d === id) delete els[i]; }); render(); save(); } }).catch(() => {}); } return id;
};
/* ---------- your triggers: s.trig is the list waiting for you ---------- */
const pending = () => (st().trig || []).filter(x => isHuman(st().seats[x.seat])), nameOf = x => faceOf(G.defs[x.d], { face: x.face }).name || 'A card', what = x => outcome(x, G.defs, tokenBy(G.defs[x.d]));
const anyTarget = (x, slot) => st().seats.some((q, p) => legal(st(), G.defs, x.seat, x.i, slot, 'p' + p) !== 'no' || q.battlefield.concat(q.graveyard).some(i => legal(st(), G.defs, x.seat, x.i, slot, i) !== 'no')) || st().stack.some(i => legal(st(), G.defs, x.seat, x.i, slot, i) !== 'no');
/** Does the simple triggers one after another, and opens the choice of target for those that must have one. */
function pump() {
  clearTimeout(pumpT); if (G.live && opt.trig === 0 && pending().length) return pass(pending().map(x => x.k)); if (!pending().length || opt.trig !== 2) return;
  pumpT = setTimeout(() => {
    if (!$('.table') || !pending().length) return; if (aiming() || modalOpen() || showing() || drag || !$('#menu').hidden) return pump();
    const l = pending().map(x => [x, what(x)]), easy_ = chain < 40 && l.find(([x, o]) => o && o.simple); if (easy_) { chain++; return fire(easy_[0], easy_[1].r.fx.length ? aimed(st(), easy_[0].seat, easy_[1].r, []) : [], [], easy_[1], true); }
    const must = l.find(([x, o]) => o && !o.t.may && !o.t.cost && !o.t.modes && o.r.slots.length && !tried.has(x.k)); if (must) { tried.add(must[0].k); doTrigger(must[0]); }
  }, 330);
}
function fire(x, fx, aims, o, auto) {
  flash = { src: x.i, aims: aims, seat: x.seat, until: Date.now() + 1900 }; const left = (o.t.cost ? [o.t.cost] : []).concat(o.r.left); if (left.length) marked = aims.filter(z => z.i).map(z => z.i);
  act({ t: 'fire', k: x.k, seat: x.seat, fx: fx, aims: aims, left: left, once: o.t.once }, auto); const e = els[x.i]; if (e && e.isConnected) { e.classList.remove('fired'); void e.offsetWidth; e.classList.add('fired'); setTimeout(() => e.classList.remove('fired'), 900); }
}
const pass = ks => act({ t: 'pass', ks: ks, seat: me });
/** You said yes to a trigger: choose its mode and targets, then it happens. */
function doTrigger(x) {
  if (!x || aiming()) return; const o = what(x); if (!o) return pass([x.k]); const name = nameOf(x);
  const go = q => {
    if (!q.r.slots.length) return q.r.fx.length ? fire(x, aimed(st(), x.seat, q.r, []), [], q) : pass([x.k]); // a reminder: you did it yourself
    if (q.r.slots.every(z => z.min) && !anyTarget(x, q.r.slots[0])) { pass([x.k]); return toast(name + ': there\u2019s nothing to target.'); }
    settleTargets(x.i, x.seat, name, q.r, null, (fx, aims) => (fx ? fire(x, fx, aims, q) : pass([x.k])), true);
  };
  if (o.t.modes) askModes(name, o.text, text => go(outcome(x, G.defs, tokenBy(G.defs[x.d]), text))); else go(o);
}
const MAKES = /\b(creates?|investigates?|incubates?|amass|populate)\b/;
/** The panel that lists what's waiting. The same trigger several times over is one line. */
function trigPanel() {
  const old = $('#trg'); if (old) old.remove(); else shownAt = Date.now(); const l = pending(); if (!l.length) return; const rows = new Map(); l.forEach(x => { const k = x.i + ':' + x.n + ':' + x.to + ':' + (x.by || ''); if (rows.has(k)) rows.get(k).n++; else rows.set(k, { x: x, n: 1 }); });
  if (opt.trig === 2 && l.every(x => { const o = what(x); return o && o.simple; }) && chain < 40) return; // these are about to happen by themselves
  const d = document.createElement('div'); d.id = 'trg'; d.style.cssText = tint(l[0].seat); d.innerHTML = '<div class="top_"><b>Triggers</b><button class="plain" data-do="trall">Skip all</button></div><div class="rows">' + [...rows.values()].map(({ x, n }) => { const o = what(x), y = faceOf(G.defs[x.d], { face: x.face }), just = !o || (!o.r.fx.length && !o.r.slots.length && !o.t.modes); return '<div class="one" data-def="' + esc(x.d) + '">' + (y.img ? '<img src="' + esc(y.img.replace('/normal/', '/art_crop/')) + '" alt="">' : '') + '<div><b>' + esc(nameOf(x)) + (n > 1 ? ' \u00d7' + n : '') + '</b><p>' + esc(cap((o ? o.t.label : '').replace(/~/g, 'this').replace(/\{[^}]+\}/g, z => (o.t.unless ? z.slice(1, -1) : z).toUpperCase()).replace(/^([ivx]+(?:, [ivx]+)*) \u2014/i, z => z.toUpperCase()))) + (x.by ? ' <em>Again, from ' + esc(x.by) + '.</em>' : '') + '</p><div class="row">' + (o && o.t.unless ? '<button class="go" data-do="trno" data-k="' + x.k + '">I ' + esc(o.t.unless.replace(/[{}]/g, '')) + '</button>' : '') + '<button class="' + (o && o.t.unless ? '' : 'go') + '" data-do="trgo" data-k="' + x.k + '">' + (o && o.t.unless ? 'Sacrifice it' : just ? 'Done' : o.t.cost ? 'I pay, do it' : o.r.slots.length ? 'Choose target' : 'Do it') + '</button>' + (just || o.t.unless ? '' : '<button data-do="trno" data-k="' + x.k + '">Skip</button>') + (o && (just || o.r.left.length) && MAKES.test(o.text) ? '<button data-do="trtok" data-k="' + x.k + '">Make tokens\u2026</button>' : '') + '</div></div></div>'; }).join('') + '</div>'; $('#md').append(d);
}
/** Sets off a trigger by hand, for a moment the game can't see. */
function byHand(i) {
  const c = card(i), l = own(def(c), c), go = t => act({ t: 'await', list: [{ i: i, d: c.d, face: c.face || 0, seat: c.c, n: t.n, kind: c.kind || undefined }], seat: c.c }); if (l.length === 1) return go(l[0]);
  modal('<h2>' + esc(f(c).name) + '</h2><div class="modes">' + l.map((t, k) => '<button data-do="t" data-k="' + k + '"><span>' + esc(cap(t.label.replace(/~/g, 'this'))) + '</span></button>').join('') + '</div><button class="plain" data-do="close">Cancel</button>', { t: b => { closeModal(); go(l[+b.dataset.k]); } });
}
/** The targeted abilities of a permanent, or a plain pointer when the app can't read any. */
function abilityMenu(i) {
  const c = card(i); if (!c || c.z !== 'battlefield' || aiming()) return; const w = ways(def(c), c.face), l = c.down ? [] : isRoom(def(c)) ? w.filter((x, k) => openSides(c) & (1 << k)).flatMap(x => abilities(x)) : abilities(Object.assign({}, w[0], { text: upTo(w[0].text, levelOf(c)) })); if (!l.length) return useAbility(i, null);
  modal('<h2>' + esc(f(c).name) + '</h2><div class="modes">' + l.map((a, k) => '<button data-do="ab" data-k="' + k + '"><span>' + esc(a.label.replace(/~/g, 'this')) + '</span></button>').join('') + '<button data-do="ab"><span>Just point at something</span></button></div><button class="plain" data-do="close">Cancel</button>', { ab: b => { closeModal(); useAbility(i, b.dataset.k == null ? null : l[+b.dataset.k]); } });
}
/** that: the player an ability means by "that player". Without one, you're asked. */
function useAbility(i, a, that) {
  const c = card(i); if (!c || c.z !== 'battlefield' || aiming()) return; const seat = c.c, name = f(c).name, cost = a && a.cost || '', x = a && /\{x\}|^.?x$/.test(cost) ? { per: (cost.match(/\{x\}/g) || []).length } : null;
  askX(name, x, x ? (x.per ? mostX(st(), G.defs, seat, cost, 0, x.per) : c.counters.loyalty || 0) : 0, v => {
    const r = a ? parse(that == null ? a.text.replace(/\battacks that player\b/, 'attacks target player') : a.text, v, { ability: true, token: tokenBy(def(c)), that: that, self: ALONE.test(a.text) ? i : undefined }) : { slots: [{ kinds: ['perm', 'player', 'spell'], on: { any: [], not: [], all: true }, label: 'anything', min: 1, max: 1 }], fx: [], left: [] };
    settleTargets(i, seat, name, r, null, (fx, aims) => { if (!fx) return; flash = { src: i, aims: aims, seat: seat, until: Date.now() + 1900 }; const left = r.left; if (left.length) marked = aims.filter(z => z.i).map(z => z.i); act({ t: 'use', id: i, seat: seat, fx: fx, aims: aims, left: left, x: v, d: a && a.d ? +a.d.replace(/x/, v) : 0, tap: /\{t\}/.test(cost), sac: /sacrifice ~/.test(cost) }); });
  });
}
/** Every arrow on the table: spells on the stack, a trigger waiting for your answer, and abilities just used. */
function arrows() {
  const s = st(), out = [], add = (from, seat, aims) => aims.forEach(w => { const to = endOf(w); if (from && to) out.push({ from: from, to: to, color: mat(seat)[2] }); }), bot = fx => (fx || []).flatMap(x => (x.tgt && x.k !== 'raise' ? [x.tgt] : x.to != null ? ['p' + x.to] : []));
  s.stack.forEach(i => { const c = card(i); if (s.todo && s.todo.i === i) return; add(els[i], c.c, aimsOf(c)); }); if (coming && coming.ask) add($('.stack.ask .card'), coming.who, bot(coming.act.fx)); if (G.live && G.live.what === 'trig' && hungTop()) { const x = hungTop(); add($('.stack.ask .card'), x.seat, (x.aims || []).length ? aimsOf(x) : bot(x.fx)); } if (flash && Date.now() < flash.until) add(els[flash.src], flash.seat, flash.aims.map(x => (x.p != null ? 'p' + x.p : x.i))); return out.concat(bolts());
}
const aimsOf = c => (c.aims ? c.aims.map(x => (x.p != null ? 'p' + x.p : x.i)) : (c.fx || []).flatMap(x => (x.tgt && x.k !== 'raise' ? [x.tgt] : x.to != null ? ['p' + x.to] : [])).concat(c.tgt || []).filter((x, k, l) => l.indexOf(x) === k));
/** Lands you've tapped yourself since your last spell: they pay for the next one first. */
let tapped_ = { n: 0, ids: new Set() };
const handy = () => { const k = st().clock; if (tapped_.n !== k || tapped_.G !== G) tapped_ = { n: k, G, ids: new Set() }; return tapped_.ids; };
const noteTaps = l => l.forEach(a => { if (a.t === 'use') return handy().clear(); if (a.t === 'tap') (a.ids || []).forEach(j => { const c = card(j); if (!c || c.c !== me) return; if (c.tapped) handy().delete(j); else handy().add(j); }); });
/** Why nothing was tapped for a spell. */
const shortOf = r => { const l = [...new Set(r.unsure || r.dry || [])], names = l.slice(0, 2).join(' and ') + (l.length > 2 ? ' and others' : ''); return r.unsure ? 'Goldfish can\u2019t tell what ' + names + (l.length > 1 ? ' make' : ' makes') + ' here, so tap lands for this one yourself.' : r.dry ? names + (l.length > 1 ? ' have' : ' has') + ' no color to make yet, so you\u2019re short on mana. Nothing was tapped.' : 'You don\u2019t seem to have the mana for this, so nothing was tapped.'; };
/** Taps lands for a spell, unless you'd rather do that yourself or it isn't clear what it costs. */
function payFor_(i, way, a, then) {
  const c = card(i); if (!opt.autotap || !c || G.lesson || !(/^(hand|command)$/.test(c.z) || mayPlay(c, me)) || a.copy) return then(a); const seat = a.seat, r = payment(st(), seat, i, way, a, G.defs, handy()); return paid(i, r, a, then, 'Cast');
}
/** Pays for the next level of a Class, and moves it up. */
function levelUp(i) {
  const c = card(i), n = nextLevel(def(c), c), a = { t: 'level', id: i, seat: c.c }; if (!n) return; if (!opt.autotap || G.lesson) return act(a); paid(i, dues(st(), c.c, i, n.cost, G.defs, handy()), a, act, 'Level');
}
/** Pays for the other door of a Room, and opens it. */
function unlock(i, k) {
  const c = card(i), a = { t: 'unlock', id: i, side: k, seat: c.c }; if (!opt.autotap || G.lesson) return act(a); paid(i, dues(st(), c.c, i, doors(def(c))[k].cost, G.defs, handy()), a, act, 'Unlock');
}
function paid(i, r, a, then, verb) {
  const c = card(i), seat = a.seat, go = b => { handy().clear(); then(b); };
  if (r.odd || r.short) { const some = handy().size || Object.keys(st().seats[seat].mana).length; if (!some) toast(r.odd ? 'This one\u2019s cost can change, so tap lands for it yourself.' : shortOf(r)); return go(a); }
  const b = Object.assign({}, a, r.tap.length ? { tap: r.tap } : {}, Object.keys(r.mana).length ? { mana: r.mana } : {}); if (!r.hurt) return go(b);
  const m = modal('<h2>Take ' + r.hurt + ' damage for mana?</h2><p class="soft">' + esc(f(c).name) + ' can only be paid for by using ' + esc(r.tap.concat([...handy()]).map(j => card(j)).filter(z => z && /damage to you/.test(f(z).text || '')).map(z => f(z).name).join(', ') || 'a land that hurts you') + ' for colored mana.</p><div class="row"><button class="go" data-do="ok" autofocus>Take ' + r.hurt + ' damage</button><button data-do="self">' + ({ Cast: 'Cast it', Level: 'Level it up', Unlock: 'Unlock it' }[verb]) + ', I\u2019ll tap myself</button><button class="plain" data-do="close">Not now</button></div>', { ok: () => { closeModal(); go(Object.assign(b, { hurt: r.hurt })); }, self: () => { closeModal(); go(a); } }); return m;
}
function cast(i, x, cast, way) { payFor_(i, way || { cost: x.cost, text: x.text }, cast, a => castNow(i, x, a)); }
function castNow(i, x, cast) {
  const c = card(i); if (!c) return;
  // a permanent goes straight onto the battlefield, unless an opponent has an answer to it
  const quick = !G.live && !opt.stackAll && !(shared() && st().seats.some((q, p) => p !== cast.seat && isHuman(q) && !q.lost)) && isPermanent(x) && !counterFor(reduce(st(), cast, G.defs), G.defs, i);
  act(quick ? [cast, { t: 'resolve', id: i, seat: cast.seat }] : cast);
}
const drawOne = () => { if (!st().started) return; if (shared() && drawWaiting(st()) && you(st().turn.seat) && (st().stack.length || (st().hung || []).length)) return toast('Resolve the stack first: it could change your draw.'); act({ t: 'draw', seat: me, linger: true, line: runOf('draw' + me) }); };
/** With a shared deck the draw is easy to forget, since nothing does it for you. */
const undrawn_ = () => { if (!drawWaiting(st()) || theirs()) return false; toast('You haven’t drawn for the turn yet.', 'Draw', drawOne); return true; };
const drawNow = () => { focus(st().turn.seat); drawOne(); };
function nextTurn() {
  if (ended()) return gameOver(0);
  if (aiming()) return; if (drawWaiting(st()) && !theirs()) return shared() ? undrawn_() : drawNow();
  if (!st().started || theirs()) return; if (pending().length) return toast('Deal with your triggers first, or skip them.'); if (remind(nextTurn)) return;
  if (st().combat || st().stack.length) return toast(st().combat ? 'Finish combat first.' : 'Resolve the stack first.');
  if (walking()) return; if (G.live) { atk = null; return act({ t: 'nextTurn', seat: me }); }
  if (at(st().turn.phase) < 5) { walk = at(st().turn.phase) < 2 ? 'main1' : 'next'; walkAt = st().clock; return stepOn(); }
  if (st().seats.some(x => x.bot && !x.lost)) { ending = true; atk = null; return plan(); } // they may respond at the end of your turn
  act({ t: 'nextTurn', stopAtUpkeep: true, manualDraw: byHand_() }); if (st().seats[st().turn.seat].kind === 'deck') focus(st().turn.seat);
}
/** Space with nothing left to answer: attack with the creatures you've picked, or go to the next step. Not right after a move or another Space, which was meant for something else. */
function passTurn(again_) { if (theirs() || again_ || (G.live && G.live.hold != null)) return; if (atk && atk.m.size + atk.g.size) { const b = $('[data-do=attack]'); if (b && !b.disabled) b.click(); return; } nextPhase(); }
function nextPhase() { if (ended()) return gameOver(0); if (aiming() || !st().started || theirs()) return; if (drawWaiting(st())) return shared() ? undrawn_() : drawNow(); if (pending().length) return toast('Deal with your triggers first, or skip them.'); if (st().combat || st().stack.length) return toast(st().combat ? 'Finish combat first.' : 'Resolve the stack first.'); if (atk && atk.m.size + atk.g.size) return toast('Click Attack first, or No attack.'); if (st().turn.phase === 'combat' && remind(nextPhase)) return; const k = PHASES.findIndex(x => x[0] === st().turn.phase); if (k === PHASES.length - 1) nextTurn(); else if (!walking()) goTo(PHASES[k + 1][0]); }
function focus(p) { if (me === p || !(watching() ? st().seats[p].kind === 'deck' : isHuman(st().seats[p]))) return; me = p; sel.clear(); render(); }

/* ---------- goad, and having to attack ---------- */
const called = p => (you(p) ? 'you' : st().seats[p].name), your = p => (you(p) ? 'your' : st().seats[p].name + '\u2019s');
/** Why a creature has to attack, and for how long, in a sentence. */
const reason = o => (o.goad ? 'Goaded by ' + called(o.by) + ': it attacks each combat if able, and someone other than ' + called(o.by) + ' if able.' : 'It has to attack' + (o.to == null ? '' : ' ' + called(o.to)) + ' each combat if able.') + ' ' + ({ turn: 'This turn only.', next: 'Until ' + your(o.by) + ' next turn.', end: 'Until the end of ' + your(o.by) + ' next turn.', stay: 'Until you remove it.', on: 'As long as ' + (o.src ? f(card(o.src)).name : 'it') + ' is attached.' })[o.until];
const cap = t => t[0].toUpperCase() + t.slice(1);
/** The badge on the card: who it's after, or that it's goaded. */
function pushed(l) { const t = l.find(o => !o.goad && o.to != null) || l.find(o => o.goad) || l[0]; return '<span class="push" title="' + esc(l.map(reason).join('\n')) + '" style="--t:' + mat(t.to != null ? t.to : t.by)[2] + '">' + (t.goad ? goaded : driven) + '<b>' + esc(t.goad ? 'Goaded' : t.to == null ? 'Must attack' : cap(called(t.to))) + '</b></span>'; }
/** Your creatures that have to attack and aren't about to: [name, who they may attack]. */
function owing() { if (!st().combat && (st().turn.fought || st().turn.seat !== me)) return []; return my().battlefield.map(card).filter(c => canAttack(st(), c, def(c))).map(c => [c, forced(st(), G.defs, c)]).filter(([c, l]) => l && !(atk && l.includes(atk.m.get(c.i)))); }
let warned = '';
/** Points out a creature that has to attack, once; asking again goes ahead. */
function remind(go) {
  const l = owing(), key = st().clock + '/' + l.map(([c]) => c.i); if (!l.length || warned === key) return false; const [c, to] = l[0], n = st().seats.filter((x, p) => p !== me && !x.lost).length;
  toast(f(c).name + (l.length > 1 ? ' and ' + (l.length - 1) + ' more have' : ' has') + ' to attack' + (l.length === 1 && to.length < n ? ' ' + to.map(called).join(' or ') : '') + ' if able.', 'Go on anyway', () => { warned = key; go(); }); return true;
}
const creaturesOf = p => st().seats[p].battlefield.filter(i => isCreature(card(i), def(card(i))));
const goad = ids => act({ t: 'must', goad: true, ids: ids, seat: me });
function mustAttack(ids) {
  const who = st().seats.map((x, p) => p).filter(p => !st().seats[p].lost && ids.some(i => card(i).c !== p));
  const m = modal('<h2>' + esc(ids.length > 1 ? ids.length + ' creatures' : f(card(ids[0])).name) + ' must attack</h2><p class="soft">Each combat, if able.</p><div class="modes">' + who.map(p => '<button data-do="to" data-p="' + p + '"><b>' + esc(cap(called(p))) + '</b></button>').join('') + '<button data-do="to"><b>Anyone</b></button></div><label>For how long<select id="mu"><option value="next">Until your next turn</option><option value="end">Until the end of your next turn</option><option value="turn">This turn</option><option value="stay">Until I remove it</option></select></label><button class="plain" data-do="close">Cancel</button>', { to: b => { const u = $('#mu', m).value; closeModal(); act({ t: 'must', ids: ids, to: b.dataset.p == null ? null : +b.dataset.p, until: u, seat: me }); } });
}

/* ---------- drawing ---------- */
/** One element per card, kept and updated, so pictures never flicker. */
function cardEl(i, fresh) {
  const c = card(i), x = f(c); let el = !fresh && els[i];
  if (!el) { el = document.createElement('div'); el.dataset.i = i; if (!fresh) els[i] = el; }
  const pt = c.z === 'battlefield' ? ptOf(c, def(c)) : null, dice = Object.entries(c.counters), was = el._dice || {}, tags = dice.map(([k, v]) => counterDie(k, v, !fresh && el._key && was[k] !== v)).join('') + (c.z === 'stack' && c.x != null ? counterDie('X', c.x).replace(/title="[^"]*"/, 'title="X is ' + c.x + '"') : '') + (c.dmg ? '<span class="hurt">' + c.dmg + ' damage</span>' : '') + (c.kind ? '<span class="kind">' + esc(cap(c.kind)) + '</span>' : '') + (c.z === 'battlefield' ? keysOn(c) : '') + (c.upon != null && st().seats[c.upon] ? '<span class="kind">On ' + esc(st().seats[c.upon].name) + '</span>' : '') + (c.hack && c.hack.length ? '<span class="kind">' + c.hack.map(h => h.w.join(' \u2192 ')).join(', ') + '</span>' : '') + (c.adv ? '<span class="kind">On an adventure</span>' : '') + (c.z === 'stack' && c.half != null ? '<span class="kind">' + esc(x.name) + '</span>' : '') + (c.z === 'stack' && c.kick ? '<span class="kind">' + (c.kick.n ? 'Kicked' + (c.kick.n > 1 ? ' \u00d7' + c.kick.n : '') : c.kick.squad ? 'Squad ' + c.kick.squad : 'Offspring') + '</span>' : '') + (c.frozen ? '<span class="stay">stays tapped</span>' : '') + (bearer(c) ? '<span class="bears" title="Ring-bearer">' + icon('ring') + 'Ring</span>' : '') + (c.z === 'exile' && c.down ? '<span class="kind">' + (hid(c) ? 'Face down' : 'Only you see it') + '</span>' : '') + (c.z === 'exile' && c.may ? '<span class="kind may_">' + esc((c.may.p === me && !watching() ? 'You' : (st().seats[c.may.p] || {}).name) + ' may ' + (c.may.play ? 'play' : 'cast') + ' it') + '</span>' : ''), wide = c.z === 'battlefield' && sideways(def(c), c), led_ = c.z === 'battlefield' ? orders(st(), G.defs, c) : [], push = led_.length ? pushed(led_) : '';
  const key = [JSON.stringify(c.hack || 0), c.d, x.img, c.face, c.down, dice.join(), c.z === 'stack' && c.x, c.kind, c.adv, c.half, c.z === 'stack' && !!c.kick, c.dmg, c.got, c.lent, !!c.hush, c.upon, c.frozen, bearer(c), pt && pt.p + '/' + pt.q, c.plus && c.plus.join('/'), hid(c), c.z === 'exile' && (c.down || (c.may && c.may.p)), c.z === 'battlefield' && c.open, c.z === 'phased', push].join('|');
  if (el._key !== key) {
    el._key = key; el._dice = Object.assign({}, c.counters);
    const show = !hid(c);
    el.innerHTML = (show ? (x.img ? '<img src="' + esc(x.img) + '" alt="' + esc(x.name) + '" draggable="false">' : '<div class="noimg"><b>' + esc(x.name) + '</b><br>' + esc(x.type) + '</div>') : '') + (tags || push ? '<div class="tags">' + tags + push + '</div>' : '') + (pt && (pt.changed || c.down) ? '<div class="pt' + (pt.changed ? ' changed' : '') + '"' + (c.plus ? ' title="' + esc(plusFrom(c)) + '"' : '') + '>' + esc(pt.p + '/' + pt.q) + '</div>' : '') + (c.z === 'phased' ? '<i class="veil"></i>' + (c.out && c.out.with ? '' : '<b class="away_">Phased out</b>') : '') + (wide && isRoom(def(c)) ? glow(openSides(c)) : '');
  } else if (!fresh) el.querySelectorAll('.tumbled').forEach(x => x.classList.remove('tumbled')); // a die only tumbles in the redraw that changed it
  const cb = st().combat, fights = !!cb && cb.atk.some(a => a.id === i || a.by.includes(i)), there = remains(c.z), turned = c.tapped && there && !fights;
  if (!fresh) { el._rot = (turned ? 90 : 0) + (wide ? 90 : 0); el.style.cssText = ''; if (atk && atk.m.has(i)) el.style.setProperty('--ac', mat(atk.m.get(i))[2]); }
  el.className = 'card' + (atk && atk.m.has(i) ? ' charge' : atk && atk.g.has(i) ? ' charge ready' : '') + (pick === i ? ' sel' : '') + (marked.includes(i) || st().stack.some(x => aimsOf(card(x)).includes(i)) ? ' target' : '') + (c.cmd && there ? ' chief' : '') + (c.z === 'phased' ? ' phased' : '') + (turned ? ' tapped' : '') + (wide ? ' wide' : '') + (c.down ? ' down peek' + (c.z === 'exile' && !hid(c) ? ' mine_' : '') : '') + (sel.has(i) ? ' sel' : '');
  return el;
}
function marks() { Object.entries(els).forEach(([i, el]) => el.classList.toggle('sel', sel.has(i))); selBar(); }
const num = (label, v, minus, plus) => '<span class="num" title="' + esc(label) + '"><button ' + minus + ' aria-label="' + esc(label) + ' down">\u2212</button><output>' + esc(v) + '</output><button ' + plus + ' aria-label="' + esc(label) + ' up">+</button></span>';
/** A card on the battlefield with whatever is attached to it. */
function slotOf(i) {
  const c = card(i), slot = document.createElement('div'); slot.className = 'slot';
  const att = Object.values(st().cards).filter(x => x.att === i && x.z === c.z); slot._att = att.length;
  att.forEach((x, k) => { const e = cardEl(x.i); const w = document.createElement('div'); w.className = 'att'; w._k = att.length - k; w.append(e); slot.append(w); });
  slot.append(cardEl(i)); slot._tapped = els[i]._rot === 90; return slot;
}
/** The tokens a card stands for: itself, and those stacked with it. */
const unit = i => stacks[i] || [i];
/** Things that set one token apart from others like it: who it's about to attack, being selected, or being aimed at. */
function apart(i) { if (pick === i || marked.includes(i) || st().stack.some(x => aimsOf(card(x)).includes(i))) return null; return (atk ? (atk.m.has(i) ? 'to' + atk.m.get(i) : atk.g.has(i) ? 'ready' : '') : '') + (sel.has(i) ? '*' : ''); }
/** A place on the board for one card, or for a stack of the same token with its number. */
function heapOf(l) {
  delete stacks[l[0]]; const s = slotOf(l[0]); if (l.length < 2) return s; stacks[l[0]] = l; s.classList.add('heap'); s.insertAdjacentHTML('afterbegin', '<i class="under_"></i><b class="times" title="' + l.length + ' of the same token">\u00d7' + l.length + '</b>'); return s;
}
const heaped = ids => (opt.heap ? heaps(st(), G.defs, ids, apart) : ids.map(i => [i]));
/** Is there anything to stack? */
const canHeap = () => st().seats.some(x => heaps(st(), G.defs, x.battlefield, i => { const c = card(i); return c.row == null ? '' : c.row; }).some(l => l.length > 1));

/* ---------- choosing attackers: atk.m is who attacks whom, atk.g the creatures you've tapped that aren't pointed at anyone yet ---------- */
const foes_ = () => st().seats.map((x, p) => p).filter(p => p !== me && !st().seats[p].lost), sole_ = () => { const l = foes_(); return l.length === 1 ? l[0] : null; };
const canCharge = i => { const c = card(i); return !!atk && !!c && c.z === 'battlefield' && c.c === me && !c.tapped && isCreature(c, def(c)); };
/** The player whose board is under the pointer. */
function foeAt(e) { const o = document.elementsFromPoint(e.clientX, e.clientY).map(x => x.closest('[data-opp]')).find(Boolean), p = o ? +o.dataset.opp : null; return p != null && foes_().includes(p) ? p : null; }
function over_(p) { document.querySelectorAll('.opp, .tab_').forEach(x => x.classList.toggle('struck', p != null && +x.dataset.opp === p)); if (atk) atk.over = p; }
/** Sends creatures at a player. Those already going somewhere else change their mind. */
function charge(ids, p) {
  toast('');
  const l = ids.filter(i => canCharge(i) && (!shared() || landHeld(st(), G.defs, card(i), p))), out = ids.find(i => canCharge(i) && !l.includes(i)), slow_ = l.map(card).find(sick);
  l.forEach(i => { atk.m.set(i, p); atk.g.delete(i); }); over_(null); if (out) toast(f(card(out)).name + ' can\u2019t attack ' + st().seats[p].name + ', who has none of the lands it needs.'); else if (slow_) toast(f(slow_).name + ' came in this turn, so it needs haste.'); render();
}
const sick = c => c.since === st().clock && !has(c, def(c), 'haste');
/** A tap on one of your creatures: ready to attack, or not after all. */
function ready(i) {
  toast(''); const l = unit(i); if (atk.m.has(i)) l.forEach(x => atk.m.delete(x)); else if (atk.g.has(i)) l.forEach(x => atk.g.delete(x)); else { l.forEach(x => atk.g.add(x)); atk.last = l.slice(); if (sick(card(i))) toast(f(card(i)).name + ' came in this turn, so it needs haste.'); } render();
}
/* ---------- an attack that goes to someone else after all ---------- */
const canTurn = i => { const cb = st().combat, a = cb && !cb.told && !watching() && !ended() && cb.atk.find(x => x.id === i); return !!a && others(i).length > 0; };
/** The players it could attack instead. */
const others = i => { const cb = st().combat, a = cb.atk.find(x => x.id === i); return st().seats.map((x, p) => p).filter(p => p !== cb.seat && p !== a.to && !st().seats[p].lost); };
const turnTo = (ids, p) => { ids = ids.filter(i => canTurn(i) && others(i).includes(p)); if (ids.length) act(ids.map(i => ({ t: 'redirect', ids: [i], to: p, seat: me }))); };
/** The player whose side the arrow is over: yours too, when someone else attacks. */
function sideAt(e) { const l = document.elementsFromPoint(e.clientX, e.clientY); if (!l.length || l[0].closest('.lane')) return null; const o = l.map(x => x.closest('[data-opp], #mn, #pl')).find(Boolean), p = o ? (o.dataset.opp != null ? +o.dataset.opp : me) : null; return p != null && drag.ids.some(i => canTurn(i) && others(i).includes(p)) ? p : null; }
function aimTurn(e) { const p = sideAt(e); if (p === drag.over) return; drag.over = p; document.querySelectorAll('.opp, .tab_').forEach(x => x.classList.toggle('struck', p != null && +x.dataset.opp === p)); $('#mn').classList.toggle('struck', p === me); }
/** Lightning from every attacker to its player, and from the ones you're still pointing to the pointer. */
function bolts() {
  const seen = i => els[i] && els[i].isConnected && els[i]; if (drag && drag.turn) return drag.ids.filter(seen).map(i => ({ from: els[i], to: drag.over != null ? endOf('p' + drag.over) : pointer(), color: mat(drag.over != null ? drag.over : me)[2], loose: drag.over == null }));
  if (!atk) return []; const pull = drag && drag.hit ? drag.ids : [...atk.g], to = atk.over != null ? endOf('p' + atk.over) : pointer(), out = [];
  atk.m.forEach((p, i) => { if (seen(i) && !pull.includes(i)) out.push({ from: els[i], to: endOf('p' + p), color: mat(p)[2] }); }); if (!modalOpen() && $('#menu').hidden) pull.forEach(i => { if (seen(i)) out.push({ from: els[i], to, color: mat(atk.over != null ? atk.over : me)[2], loose: atk.over == null }); }); return out;
}
/** The strip where combat happens: choosing attackers, then each attacker with its blockers. */
function fight() {
  const s = st(), T = s.turn, box = $('#ft'), cb = s.combat, foes = s.seats.map((x, p) => p).filter(p => p !== me && !s.seats[p].lost), nm = p => esc(you(p) ? 'you' : s.seats[p].name);
  const choosing = !cb && s.started && you(T.seat) && T.phase === 'combat' && !T.fought && !ending && !walking() && !(G.live && G.live.what === 'step') && foes.length;
  $('#md').classList.toggle('fight', !!cb); box.hidden = !cb && !choosing; box.innerHTML = '';
  if (!choosing) atk = null; if (!cb) pick = null;
  if (choosing) {
    if (!atk) atk = { m: new Map(), g: new Set(), last: [], over: null };
    [...atk.m].forEach(([i, p]) => { if (!canCharge(i) || !foes.includes(p)) atk.m.delete(i); }); [...atk.g].forEach(i => { if (!canCharge(i)) atk.g.delete(i); });
    const n_ = atk.g.size, some = atk.last.filter(i => atk.g.has(i)).length, go_ = atk.m.size + (foes.length === 1 ? n_ : 0);
    box.innerHTML = '<div class="bar"><span>' + (n_ ? n_ + ' ready: click ' + (foes.length === 1 ? 'their' : 'a player\u2019s') + ' board' : atk.m.size ? 'Add more, or attack' : 'Drag from a creature to a player. For several, tap them first') + '</span>' +
      (atk.last.length > 1 && some ? '<div class="some_" title="How many of these tokens"><button data-do="fewer" aria-label="One fewer"' + (some < 2 ? ' disabled' : '') + '>\u2212</button><b>' + some + ' of ' + atk.last.length + '</b><button data-do="extra" aria-label="One more"' + (some === atk.last.length ? ' disabled' : '') + '>+</button></div>' : '') +
      '<div class="to">' + foes.map(p => [p, [...atk.m.values()].filter(x => x === p).length]).filter(x => x[1]).map(([p, n]) => '<button data-do="recall" data-p="' + p + '" style="' + tint(p) + '" class="on" title="Take these back">' + esc(s.seats[p].name) + ' <b>' + n + '</b> \u00d7</button>').join('') + '</div><button class="plain" data-do="allin">Pick all</button><button class="plain" data-do="noattack">No attack</button><button class="go" data-do="attack"' + (go_ ? '' : ' disabled') + '>Attack' + (go_ ? ' with ' + go_ : '') + '</button></div>'; return;
  }
  if (!cb) return;
  const lanes = document.createElement('div'); lanes.className = 'lanes';
  const herd = new Map(cb.atk.map(a => [a.id, a])), lines_ = opt.heap ? heaps(s, G.defs, cb.atk.map(a => a.id), i => { const a = herd.get(i), n = apart(i); return a.by.length || n == null ? null : a.to + n; }) : cb.atk.map(a => [a.id]);
  lines_.forEach(ids_ => { const a = herd.get(ids_[0]), l = document.createElement('div'); l.className = 'lane'; l.dataset.drop = 'lane'; l.dataset.id = a.id; l.style.cssText = tint(a.to); l.append(heapOf(ids_)); const b = document.createElement('div'); b.className = 'by'; b.append(...a.by.map(slotOf)); l.append(b); const t = document.createElement('span'); t.textContent = '\u2192 ' + (a.to === me ? 'you' : s.seats[a.to].name); const ev = evading(a); if (ev.length && cb.atk.every(x => x.to === a.to)) t.hidden = true; l.append(t, ...ev); /* everyone attacks the same player: the line below says who */ if (pick && card(pick) && card(pick).c === a.to && barred(s, G.defs, card(pick), card(a.id))) l.classList.add('shut'); lanes.append(l); });
  const r = combatResult(s, G.defs), held_ = cb.step === 'declare', block = !held_ && cb.atk.some(a => isHuman(s.seats[a.to])), hits = [...new Set(cb.atk.map(a => a.to))];
  const bar = document.createElement('div'); bar.className = 'bar';
  if (G.live) {
    const L = G.live, mine = you(cb.seat), ask = asked_() && L.what === 'fight', hit = cb.atk.some(a => you(a.to)), ready = mine && L.what === 'fight' && !L.need.length && cb.told && !L.slow.length, can = ask && hit && !cb.told;
    bar.innerHTML = (held_ ? '<span>They\u2019re choosing blocks\u2026</span>' : '') + (mine ? '' : '<b class="alert" style="' + tint(cb.seat) + '">' + esc(s.seats[cb.seat].name) + ' attacks ' + hits.map(nm).join(' and ') + '</b>') + (can ? '<span>' + (pick ? 'Now click the attacker to block' : 'Click your creature, then the attacker it blocks') + '</span>' : '') +
      hits.map(p => (ready ? '<label class="dmg">Damage to ' + nm(p) + '<input type="number" min="0" data-dmg="' + p + '" data-was="' + (r.life[p] || 0) + '" value="' + (r.life[p] || 0) + '"></label>' : '<span class="dmg">Damage to ' + nm(p) + ': <b>' + (r.life[p] || 0) + '</b></span>')).join('') + (r.dies.length ? '<span class="dies">Dies: ' + r.dies.map(i => esc(f(card(i)).name)).join(', ') + '</span>' : '') +
      (mine ? '<button class="plain" data-do="nofight" title="For a fog, or if the attack is called off">Call it off</button>' + (ready ? '<button class="go" data-do="damage" title="Space">Deal damage</button>' : '') : ask ? '<button class="go" data-do="lok" title="Space">' + (!hit ? 'OK' : cb.atk.some(a => a.by.some(i => card(i).c === me)) ? 'Done blocking' : 'No blocks') + '</button>' : !cb.told ? '' : '<span>' + esc(s.seats[cb.seat].name) + ' deals the damage</span>'); box.append(lanes, bar); return;
  }
  bar.innerHTML = held_ ? '<span>' + (isHuman(s.seats[cb.seat]) ? 'They\u2019re choosing blocks\u2026' : esc(s.seats[cb.seat].name) + ' attacks ' + hits.map(nm).join(' and ')) + '</span>' :
    (s.seats[cb.seat].bot ? '<b class="alert" style="' + tint(cb.seat) + '">' + esc(s.seats[cb.seat].name) + ' attacks ' + hits.map(nm).join(' and ') + '</b>' : '') + '<span>' + (block ? (pick ? 'Now click the attacker to block' : cb.atk.some(a => a.by.some(i => card(i).c === me)) ? '' : 'Cast something, or click your creature and then the attacker it blocks') : s.seats[cb.seat].bot ? 'You can respond first' : 'Check the damage') + '</span>' + hits.map(p => '<label class="dmg">Damage to ' + nm(p) + '<input type="number" min="0" data-dmg="' + p + '" data-was="' + (r.life[p] || 0) + '" value="' + (r.life[p] || 0) + '"></label>').join('') + (r.dies.length ? '<span class="dies">Dies: ' + r.dies.map(i => esc(f(card(i)).name)).join(', ') + '</span>' : '') +
    '<button class="plain" data-do="nofight" title="For a fog, or if the attack is called off">No damage</button><button class="go" data-do="damage" title="Space">' + (block ? (cb.atk.some(a => a.by.length) ? 'Block and take it' : 'No blocks') : 'Deal damage') + '</button>';
  box.append(lanes, bar);
}
const strike = sure => { if (sure !== true && !G.live && st().combat && !st().combat.told && shorthanded(() => strike(true))) return; const o = {}; document.querySelectorAll('[data-dmg]').forEach(x => { if (x.value !== '' && x.value !== x.dataset.was) o[x.dataset.dmg] = Math.max(0, Math.floor(+x.value)); }); pick = null; held = false; if (G.live) { if (pending().length) return toast('Deal with your triggers first, or skip them.'); return act({ t: 'damage', seat: me, over: o }); } if (opt.trig && !st().combat.told && st().combat.atk.some(a => a.by.some(i => isHuman(st().seats[card(i).c])))) { act({ t: 'told', seat: me }); if (pending().length) return toast('Blocks are set. Deal the damage when your triggers are done.'); } if (pending().length) return toast('Deal with your triggers first, or skip them.'); act({ t: 'damage', seat: st().combat.seat, over: o }); };
/** Under an attacker: who can't block it, and what makes it so. */
function evading(x) {
  const c = card(x.id), l = notes(st(), G.defs, c, x.to), n = x.by.length, need = crowdOf(st(), G.defs, c, x.to).min, e = document.createElement('em'); if (!l.length && !(n && n < need)) return [];
  if (n && n < need) { e.className = 'short'; e.textContent = 'Needs ' + (need - n) + ' more to block'; } else e.textContent = l.map(o => o.t).join(', ');
  e.title = l.map(o => o.t + (o.by ? ' (' + o.by + ')' : '') + (o.maybe ? ' (Goldfish can\u2019t tell whether that\u2019s true)' : '')).join('. '); return [e];
}
/** Puts one of your creatures in front of an attacker. If it can't block that one, you're told why, and can still do it for a card Goldfish doesn't know about. */
function blockWith(i, on) {
  const b = card(i), a = card(on), x = a && b && st().combat && st().combat.atk.find(y => y.id === on); pick = null; if (!x) return render(); const go = () => { if (st().combat && card(i) && card(on)) act({ t: 'block', id: i, on: on, seat: b.c }); };
  const no = x.to === b.c && barred(st(), G.defs, b, a), full = !no && x.by.filter(k => k !== i).length >= crowdOf(st(), G.defs, a, x.to).max; if (!no && !full) return go();
  toast((no ? because(st(), G.defs, no) : f(a).name + ' can\u2019t be blocked by more than one creature') + '.', 'Block anyway', go); render();
}
/** Done answering, or done blocking. */
const agree = () => { if (!(G.live.what === 'fight' && st().combat && !st().combat.told && shorthanded(() => okay()))) okay(); };
/** Stops once when an attacker that takes several blockers has too few. */
function shorthanded(go) {
  const x = crowded(st(), G.defs).find(y => card(y.a.i) && st().combat.atk.some(z => z.id === y.a.i && isHuman(st().seats[z.to]))); if (!x) return false;
  toast(f(x.a).name + (x.n > x.max ? ' can\u2019t be blocked by more than one creature.' : ' can only be blocked by ' + x.min + ' or more creatures.'), 'Go on anyway', go); return true;
}
/** A player's hand as everyone else sees it: card backs, fanned out. */
function fanOf(p, n) {
  const d = document.createElement('div'), m = Math.min(n, 12), turn = m > 1 ? Math.min(9, 54 / (m - 1)) : 0; d.className = 'handfan'; d.dataset.fan = p; d.title = st().seats[p].name + ' has ' + n + (n === 1 ? ' card' : ' cards') + ' in hand'; d.style.setProperty('--n', Math.max(1, m - 1));
  for (let k = 0; k < m; k++) { const e = document.createElement('i'), o = k - (m - 1) / 2; e.className = 'back'; e.style.cssText = '--o:' + o + ';--r:' + -o * turn + 'deg;--y:' + -o * o * turn * .05 + 'px'; d.append(e); } if (n) d.insertAdjacentHTML('beforeend', '<b>' + n + '</b>'); return d;
}
/** Another player's library and graveyard, on their side of the table. */
function pilesOf(p) {
  const x = st().seats[p], d = document.createElement('div'), n = x.graveyard.length, i = x.graveyard[n - 1], name = esc(x.name); d.className = 'opiles';
  d.innerHTML = '<div class="opile" title="' + name + '\u2019s library' + (watching() ? '' : ': right-click to look at the top of it') + '"><div class="face_" data-opile="' + p + ' library">' + '<div class="back"></div>'.repeat(Math.min(3, Math.ceil(x.library.length / 25))) + '</div><b>' + x.library.length + '</b></div><div class="opile"><div class="face_" data-opile="' + p + ' graveyard"></div><button class="plain" data-do="zone" data-p="' + p + '" data-v="graveyard" aria-label="' + name + '\u2019s graveyard, ' + n + (n === 1 ? ' card' : ' cards') + '" title="Look through ' + name + '\u2019s graveyard">' + svg('M5 21V10a7 7 0 0114 0v11zM12 8v7M9.500 10.500h5') + n + '</button></div>' + (x.exile.length ? '<button class="plain exile_' + (!watching() && x.exile.some(i => mayPlay(card(i), me)) ? ' ready_' : '') + '" data-opile="' + p + ' exile" data-do="zone" data-p="' + p + '" data-v="exile" aria-label="' + name + '\u2019s exile, ' + x.exile.length + (x.exile.length === 1 ? ' card' : ' cards') + '" title="Look through ' + name + '\u2019s exiled cards' + (!watching() && x.exile.some(i => mayPlay(card(i), me)) ? ': you may cast something in here' : '') + '">' + svg('M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.500 2.500M15.500 15.500L18 18M18 6l-2.500 2.500M8.500 15.500L6 18') + x.exile.length + '</button>' : '');
  if (i) $('[data-opile$=graveyard]', d).append(cardEl(i)); return d;
}
/** The row a card starts in. Every land goes with the lands, even one that's also a creature. */
const homeRow = x => (/\bLand\b/.test(String(x.type || '').split(' // ')[0]) ? 2 : rowOf(x));
/** Your cards stay where you put them, or line up by themselves again. */
function arrange(free) {
  const at = {}, l = [];
  if (free) $('.mine .board').querySelectorAll('.brow').forEach(r => [...r.children].forEach(x => { const q = x.getBoundingClientRect(), b = r.getBoundingClientRect(), room = r.clientWidth - x.offsetWidth; at[x.lastChild.dataset.i] = room > 0 ? Math.max(0, Math.min(1, (q.left - b.left) / room)) : .5; }));
  else [0, 1, 2].forEach(k => l.push(...[...document.querySelectorAll('.mine .brow[data-row="' + k + '"] .slot')].sort((a, b) => a.offsetLeft - b.offsetLeft).map(x => x.lastChild.dataset.i)));
  act(Object.assign({ t: 'layout', seat: me, free }, free ? { at } : { ids: l })); toast(free ? 'Drag your cards left and right: they stay where you put them.' : 'Your cards line up by themselves again.');
}
/** Puts the cards of a row where their player left them, and new ones in the first gap near the middle. */
function strew(r, w) {
  const W = r.clientWidth, H = r.clientHeight, taken = [], l = [...r.children].map(x => ({ x, sw: place(x, w), at: (card(x.lastChild.dataset.i) || {}).at })), put = (o, left) => { taken.push([left, left + o.sw]); o.x.style.margin = '0'; o.x.style.left = left + 'px'; o.x.style.top = Math.max(0, (H - o.x.offsetHeight) / 2) + 'px'; };
  l.filter(o => o.at != null).forEach(o => put(o, o.at * Math.max(0, W - o.sw)));
  l.filter(o => o.at == null).forEach(o => { const mid = (W - o.sw) / 2, clash = a => taken.reduce((n, [q, z]) => n + Math.max(0, Math.min(z + 6, a + o.sw + 6) - Math.max(q, a)), 0); let best = Math.max(0, mid), low = clash(best); for (let d = 8; low > 0 && d <= mid + 8; d += 8) for (const a of [mid + d, mid - d]) { const q = Math.max(0, Math.min(W - o.sw, a)), n = clash(q); if (n < low) { low = n; best = q; } } put(o, best); });
}
function board(p) {
  const b = document.createElement('div'); b.className = 'board'; b.dataset.p = p;
  const order = p === me ? [0, 1, 2] : [2, 1, 0]; // across the table, lands are at the far side
  const rows = order.map(r => { const d = document.createElement('div'); d.className = 'brow'; d.dataset.drop = 'battlefield'; d.dataset.row = r; d.dataset.p = p; b.append(d); return d; });
  const into = new Map(), rowAt = c => (c.row != null ? c.row : c.down ? 0 : homeRow(f(c)));
  st().seats[p].battlefield.forEach(i => {
    const c = card(i); if (c.att) return;
    const cb = st().combat; if (cb && cb.atk.some(a => a.id === i || a.by.includes(i))) return; // it's in the fight
    const r = rowAt(c); if (!into.has(r)) into.set(r, []); into.get(r).push(i);
  }); (st().seats[p].phased || []).forEach(i => { const c = card(i); if (!c || c.att) return; const r = rowAt(c); if (!into.has(r)) into.set(r, []); into.get(r).push(i); }); // still shown, but as ghosts
  into.forEach((l, r) => heaped(l).forEach(x => rows[order.indexOf(r)].append(heapOf(x))));
  if (compact() || (touch() && !opt.wall)) { const two = document.createElement('div'), at = r => rows[order.indexOf(r)]; two.className = 'pair_'; b.classList.add('duo_'); two.append(at(2), at(1)); if (p === me) b.append(two); else b.prepend(two); } // on a phone, or a tablet, lands share a row with everything that isn't a creature
  return b;
}
function place(x, w) {
  const up = w * .15, sw = x._tapped ? w * 1.394 : w, main = x.lastChild; x.style.width = sw + 'px'; x.style.height = w * 1.394 + x._att * up + 'px';
  main.style.marginLeft = (sw - w) / 2 + 'px'; main.style.top = x._att * up + 'px';
  x.querySelectorAll('.att').forEach(a => { a.style.top = (x._att - a._k) * up + 'px'; a.style.left = (sw - w) / 2 + 'px'; }); return sw;
}
/** Cards of a row side by side, overlapping when it's full. */
function lineUp(r, w) {
  const s = [...r.children]; let total = 0; s.forEach(x => { total += place(x, w) + 8; });
  const over = s.length > 1 ? Math.min(0, (r.clientWidth - 6 - total) / (s.length - 1)) : 0; s.forEach((x, k) => { x.style.marginLeft = (k ? 4 + over : 4) + 'px'; });
}
/** A phone's board: creatures in one row and everything else in the other, or all in a single row when that makes the cards bigger. */
function fitTwo(b) {
  const pair = $('.pair_', b), crew = [...b.children].find(x => x !== pair), cs = getComputedStyle(b), W = b.clientWidth - 20, H = b.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom), slots = e => [...e.querySelectorAll('.slot')], broad = l => l.reduce((n, x) => n + (x._tapped ? 1.45 : 1.08), 0), A = slots(pair), C = slots(crew), up = Math.min(2, Math.max(0, ...A.concat(C).map(x => x._att)));
  const size = (h, n) => Math.min((h - 6) / (1.394 + up * .15), n ? W / (n * .8) : 999), a = broad(A), c = broad(C), part = !A.length === !C.length ? 1 : .3, one = size(H, a + c), two = size(H / (1 + part), Math.max(a, c)), flat = one >= two, w = Math.max(24, Math.min(150, flat ? one : two)); b.style.setProperty('--w', w + 'px'); b.classList.toggle('flat_', flat);
  const grow = (e, n) => { e.style.flex = n ? n.toFixed(2) + ' 1 0' : '0 0 ' + Math.min(44, W * .08) + 'px'; }; if (flat) { grow(pair, a); grow(crew, c); if (!a && !c) pair.style.flex = crew.style.flex = '1 1 0'; } else { pair.style.flex = (a || !c ? 1 : part) + ' 1 0'; crew.style.flex = (c || !a ? 1 : part) + ' 1 0'; }
  const side = [...pair.children], n = side.map(r => broad(slots(r))); side.forEach((r, k) => { if (n[0] + n[1]) grow(r, n[k]); else r.style.flex = '1 1 0'; });
  const loose = !!(st().seats[+b.dataset.p] || {}).free; b.classList.toggle('loose', loose); b.querySelectorAll('.brow').forEach(r => (loose ? strew(r, w) : lineUp(r, w)));
}
/** Sizes cards to the space there is, and overlaps them when a row is full. */
function fit() {
  const small = compact(), LANE = $('.table.seek') ? [small ? Math.max(40, innerHeight * .1) : 62, small ? 34 : 50] : small ? [Math.max(44, Math.min(88, innerHeight * .135)), Math.max(38, Math.min(70, innerHeight * .11))] : [88, 70]; document.querySelectorAll('.lane').forEach(l => { l.style.setProperty('--lw', LANE[0] + 'px'); l.style.setProperty('--bw', LANE[1] + 'px'); place(l.firstChild, LANE[0]); l.querySelectorAll('.by .slot').forEach(x => place(x, LANE[1])); });
  document.querySelectorAll('.board').forEach(b => {
    if (!b.clientHeight) return; if (b.classList.contains('duo_')) return fitTwo(b); const mid = b.children[1], slim = !!mid && !mid.querySelector('.slot'), rowH = b.clientHeight / (slim ? 2.4 : 3), carried = Math.min(2, Math.max(0, ...[...b.querySelectorAll('.slot')].map(x => x._att))), w = Math.max(26, Math.min(150, (rowH - 6) / (1.394 + carried * .15))); b.style.setProperty('--w', w + 'px'); if (mid) mid.style.flexGrow = slim ? .4 : 1; // an empty middle row leaves its room to the cards
    const loose = !!(st().seats[+b.dataset.p] || {}).free; b.classList.toggle('loose', loose); if (loose) return b.querySelectorAll('.brow').forEach(r => strew(r, w));
    b.querySelectorAll('.brow').forEach(r => lineUp(r, w));
  });
  // the hand: a shallow fan, overlapping when it's full
  const h = $('#hd'); if (!h) return; const hs = h.querySelectorAll('.card'), n = hs.length, ov = n > 1 ? Math.min(0, (h.clientWidth - (small ? 14 : 170) - n * (small ? hs[0].offsetWidth + 6 : 122)) / (n - 1)) : 0, turn = Math.min(2.2, 14 / n);
  hs.forEach((x, k) => { const o = k - (n - 1) / 2; x._rot = o * turn; x.style.marginLeft = (k ? 3 + ov : 3) + 'px'; x.style.setProperty('--r', o * turn + 'deg'); x.style.setProperty('--y', Math.min(34, o * o * turn * .9) + 'px'); });
}
/** Lights up the edge of the player whose turn it is. It races round when the turn starts, then glows; redraws pick it up where it was. */
let lit = { key: '', at: 0 };
function led() {
  const s = st(), key = s.turn.n + '/' + s.turn.seat; if (lit.key !== key || lit.G !== G) lit = { key: key, at: performance.now(), G: G };
  $('.table').style.setProperty('--led', Math.round(lit.at - performance.now()) + 'ms');
}
/** A commander's name on a small label: its first word, or everything before the comma after "The" or when another commander starts the same way. */
const short = c => { const s = def(c).name.split(' // ')[0], one = x => x.split(/[, ]/)[0], long = s.split(',')[0].replace(/^(The|A|An) /, ''); return long !== s.split(',')[0] || Object.values(st().cards).some(x => x.cmd && x.i !== c.i && def(x).name !== def(c).name && one(def(x).name) === one(s)) ? long : one(s); };
/** A Background can't attack, so it only gets a damage counter if it somehow did damage. */
const hits = (c, seat) => !/\bBackground\b/.test(def(c).type) || !!(seat && seat.cmd[c.i]);
const chip = (label, title, v, d) => '<span class="chip' + (v ? ' has' : '') + '"><span>' + esc(label) + '</span>' + num(title, v, d + ' data-v="-1"', d + ' data-v="1"') + '</span>';
const face = p => { const x = G.live && G.info && G.info.seats[p]; return x && x.photo ? avatar(x.name, x.photo) : ''; };
const EYE = svg('M2 12s3.500-6.500 10-6.500S22 12 22 12s-3.500 6.500-10 6.500S2 12 2 12zM12 9.200a2.800 2.800 0 100 5.600 2.800 2.800 0 000-5.600z'), NOEYE = svg('M4 4l16 16M9.500 5.800A10 10 0 0112 5.500c6.500 0 10 6.500 10 6.500a17 17 0 01-3 3.700M6 7.500A17 17 0 002 12s3.500 6.500 10 6.500a10 10 0 004-.8');
/** People watching: who they are, and whether they may. */
function crowd() {
  const I = G.info, w = watching(), draw = () => '<h2>Who\u2019s watching</h2>' + (G.info.fans.length ? '<ul class="fanlist">' + G.info.fans.map(x => '<li>' + avatar(x.name, x.photo) + '<span>' + esc(x.name) + '</span>' + (w ? '' : '<button class="plain" data-do="eject" data-n="' + esc(x.name) + '">Remove</button>') + '</li>').join('') + '</ul>' : '<p class="soft">Nobody right now.</p>') + (w ? '' : [['lw', !G.info.lock, 'Let people watch', 'Turning this off also removes anyone who\u2019s watching now.'], ['ls', G.info.list, 'Show this game to everyone signed in', 'Off, only people with the link or code can find it.'], ['lp', opt.peek, 'Let people watching see my hand', 'This one is only about your own hand.']].map(([k, on, n, y]) => '<label class="tick opt"><input type="checkbox" id="' + k + '"' + (on ? ' checked' : '') + '><span>' + n + '<small>' + y + '</small></span></label>').join('')) + '<div class="row"><button class="go" data-do="close">Done</button></div>';
  if (!I) return; const m = modal(draw(), { eject: b => { say({ k: 'eject', name: b.dataset.n }); } }); redo_ = () => { if (m.isConnected && $('.fanlist, #lw', m) && !m.contains(document.activeElement && document.activeElement.closest('input'))) m.innerHTML = draw(); };
  m.onchange = e => { const v = e.target.checked; if (e.target.id === 'lw') say({ k: 'door', lock: !v }); if (e.target.id === 'ls') say({ k: 'door', list: v }); if (e.target.id === 'lp') peek(v); };
}
function peek(v) { opt.peek = v; keepOpts(); render(); plan(); toast(v ? 'People watching can now see your hand.' : 'Your hand is hidden from people watching.'); }
/** Counters and titles a player carries, as icons beside their life: click one to add, and the minus takes one away. The usual ones wait there dimmed when there's room. */
const markBtn = (p, k) => { const n = holding(st(), p, k), M = MARKS[k] || {}, one = k === 'crown' || k === 'lead', who = 'data-do="mark" data-p="' + p + '" data-n="' + esc(k) + '"', whose_ = p === me ? '' : st().seats[p].name + ': ', tip = k === 'ring' && n ? 'The Ring, ' + n + ' of 4. ' + RING.slice(0, n).join(' ') : M.tip || (k === 'ring' ? 'The Ring tempts them. Click each time it does.'.replace('them', p === me ? 'you' : 'them') : markName(k)); return '<span class="mk' + (n ? ' has' : '') + '" style="--hu:' + (M.hue || '#d9dde3') + '"><button ' + who + ' data-v="' + (one && n ? -1 : 1) + '" title="' + esc(whose_ + tip) + '" aria-label="' + esc(whose_ + markName(k) + (one ? '' : ' ' + n + ', add one')) + '"' + (one ? ' aria-pressed="' + !!n + '"' : '') + '>' + (M.pic ? icon(k) : '<em>' + esc(k) + '</em>') + (n && !one ? '<b>' + n + '</b>' : '') + '</button>' + (n && !one ? '<button class="less" ' + who + ' data-v="-1" aria-label="' + esc(whose_ + markName(k) + ', take one away') + '">\u2212</button>' : '') + '</span>'; };
const edge = (p, plate) => '<div class="brim"><div class="brim_"><div class="kit">' + ['Poison', 'Energy', 'Experience'].map(k => markBtn(p, k)).join('') + '</div>' + plate + '<div class="kit r">' + ['Rad', 'ring', 'crown'].concat(st().lead === p ? 'lead' : [], Object.keys(st().seats[p].counters).filter(k => !MARKS[k])).map(k => markBtn(p, k)).join('') + (watching() ? '' : '<button class="mkadd" data-do="marks" data-p="' + p + '" title="Counters, the Ring, monarch and more" aria-label="Counters and titles for ' + esc(st().seats[p].name) + '">+</button>') + '</div></div></div>';
function marksMenu(p, x, y) {
  menu(x, y, Object.keys(MARKS).map(k => { const n = holding(st(), p, k), one = k === 'crown' || k === 'lead'; return [one ? (n ? 'Take away: ' : 'Make them ').replace('Make them', p === me ? 'Become' : 'Make them') + (k === 'crown' ? 'the monarch' : 'holder of the initiative') : k === 'ring' ? 'The Ring tempts ' + (p === me ? 'you' : 'them') + (n ? ' (' + n + ')' : '') : 'Add ' + markName(k).toLowerCase() + (n ? ' (' + n + ')' : ''), '', () => act(giving(k, p, one && n ? -1 : 1))]; }).concat([['Another counter\u2026', '', () => askText('Counter name', 'Ticket', n => act({ t: 'seatCounter', name: n, seat: p, d: 1 }))]], [['Give them a token\u2026'.replace('Give them', p === me ? 'Make' : 'Give them'), '', () => tokens(false, null, p)]]));
}
/** The Ring tempted you, and more than one creature could carry it. */
function pickBearer(p) {
  const l = st().seats[p].battlefield.filter(i => isCreature(card(i), def(card(i)))); sound('alert');
  const m = modal('<h2 data-bear="' + p + '">Choose your Ring-bearer</h2><p class="soft">' + esc(RING.slice(0, st().seats[p].ring).join(' ')) + '</p><div class="grid" data-nomenu></div>', {}, { stay: true });
  l.forEach(i => { const e = cardEl(i, true); delete e.dataset.i; e.classList.remove('tapped'); e.tabIndex = 0; e.setAttribute('role', 'button'); e.setAttribute('aria-label', f(card(i)).name); e.onclick = () => { closeModal(); act({ t: 'bearer', ids: [i], seat: p }); }; e.onkeydown = ev => { if (ev.key === 'Enter') e.onclick(); }; $('.grid', m).append(e); });
}
/** Your life, on the edge of your board nearest the middle of the table. */
const lifeOf_ = () => { const b = l => '<span class="steps">' + l.map(v => '<button data-do="life" title="Hold for 10 at a time" data-p="' + me + '" data-v="' + v + '">' + (v > 0 ? '+' : '\u2212') + Math.abs(v) + '</button>').join('') + '</span>'; const gone = my().lost; return '<div class="life" data-seat="' + me + '">' + (gone ? '' : b([-5, -1])) + '<output aria-label="Your life" data-life="' + me + '">' + my().life + '</output>' + (gone ? '' : b([1, 5])) + '</div>'; };
const dot = p => '<button class="dot" data-do="color" data-p="' + p + '" aria-label="Change ' + esc(st().seats[p].name) + '\u2019s table color" title="Change table color"></button>';
/** The steps of the turn as a track: what's done is lit, the step you're in glows, and pauses are marked. */
const PIC = { untap: 'M4 10a8.500 8.500 0 11-.4 5M4 4v6h6', upkeep: 'M7 3h10M7 21h10M8 3v4l4 5 4-5V3M8 21v-4l4-5 4 5v4', draw: 'M12.500 21H6a1.500 1.500 0 01-1.500-1.500v-15A1.500 1.500 0 016 3h9a1.500 1.500 0 011.500 1.500V11M18 14.500v7M14.500 18h7', main1: 'M12 8a4 4 0 100 8 4 4 0 000-8zM12 2.500v2M12 19.500v2M2.500 12h2M19.500 12h2M5.300 5.300l1.400 1.400M17.300 17.300l1.400 1.400M18.700 5.300l-1.400 1.400M6.700 17.300l-1.400 1.400', combat: 'M4 4l12 12M20 4L8 16M13 18l5-5M6 13l5 5M16 16l4 4M8 16l-4 4', main2: 'M2.500 18h19M6.500 18a5.500 5.500 0 0111 0M12 4v5M9.500 6.800L12 9.200l2.500-2.400M4 11l1.600 1.100M20 11l-1.600 1.100', end: 'M20 14.500A8.500 8.500 0 019.500 4 8.500 8.500 0 1020 14.500z' };
function phaseBar() {
  const s = st(), T = s.turn, now = PHASES.findIndex(x => x[0] === T.phase), set = stops().filter(q => q.e || q.u == null).length;
  return '<div class="phases" style="--at:' + Math.max(0, now) + '">' + PHASES.map((x, k) => {
    const q = !watching() && stopAt(stops(), T.seat, x[0], s.clock), on_ = q && (q.e || q.u == null);
    return '<button data-do="phase" data-v="' + x[0] + '" class="' + (x[0] === T.phase ? 'on' : k < now ? 'past' : '') + (on_ ? ' stop_' + (q.e ? ' every' : '') : '') + '"' + (x[0] === T.phase ? ' aria-current="step"' : '') + (you(T.seat) || x[0] === 'untap' ? '' : ' title="' + (on_ ? 'The game pauses here' + (q.e ? ' every turn' : '') + '. Click to change' : 'Click to pause here') + '"') + '><i>' + svg(PIC[x[0]]) + '</i>' + x[1] + '</button>';
  }).join('') + '</div>' + cord() + (watching() ? '' : '<button class="go" id="np" data-do="nextphase"></button>') + '<div class="acts">' + (watching() ? '' : '<button class="ff" data-do="ff" aria-pressed="' + passing() + '" title="' + (passing() ? 'You\u2019re passing every step until your next turn. Click to stop (Shift+Space)' : 'Fast-forward: pass every step until your next turn. Spells and attacks still stop the game (Shift+Space)') + '" aria-label="Fast-forward to my next turn">' + svg('M4 5l8 7-8 7zM12 5l8 7-8 7z') + '</button><button class="pausers' + (set ? ' has' : '') + '" data-do="stops" title="Choose steps to pause at, on anyone\u2019s turn" aria-label="Pause at a step' + (set ? ', ' + set + ' set' : '') + '"><i>' + svg('M9 5v14M15 5v14') + (set ? '<b>' + set + '</b>' : '') + '</i></button>') + '<button id="nx" data-do="next">Next turn</button></div>';
}
/** Whose turn it is, its steps, and how long you have to respond: at the bottom right. */
function tracker() {
  const s = st(), T = s.turn, x = PHASES.find(y => y[0] === T.phase), mine = you(T.seat);
  return '<div class="turn' + (mine ? ' mine_' : '') + '">' + (s.started && ended() ? '<span title="">Game over</span><b>Turn ' + esc(T.n) + '</b>' : s.started ? face(T.seat) + '<span title="' + esc(s.seats[T.seat].name) + '">' + (mine && (G.live || s.seats.filter(isHuman).length < 2) ? 'Your turn' : esc(s.seats[T.seat].name) + '</span><span class="s_">\u2019s turn') + '</span><b>Turn ' + esc(T.n) + '</b>' : '<b>Opening hands</b>') + '</div>' + (s.started && x && !ended() ? '<div class="now_">' + x[1] + '</div>' : '') + phaseBar();
}
function render() {
  if (hover && !(card(hover) && card(hover).z === 'battlefield')) { const o = $('#cbar'); if (o) o.remove(); const z = $('#bigcard'); if (z) z.remove(); }
  stacks = {}; dress(); const s = st(), T = s.turn, S = my(), decks = s.seats.filter(x => x.kind === 'deck').length, undrawn = drawWaiting(s);
  // the same player's table as last time: cards can travel from where they were
  const from = shown && shown.me === me && shown.G === G ? snapshot(els, i => (shown.s.cards[i] || {}).z) : null; if (from) from.forEach((v, i) => { const t = els[i] && aside(els[i]); if (t) { const r = t.getBoundingClientRect(); Object.assign(v, { x: r.left + r.width / 2, y: r.top + r.height / 2, w: 24, off: true }); } });
  if (from && dropped) dropped.ids.forEach(i => { const f = from.get(i); if (f) Object.assign(f, dropped.at); }); dropped = null;
  $('.table').style.cssText = tint(me); if (s.started) led();
  $('#tp').innerHTML = (G.live ? '' : '<button class="plain" data-do="home">' + svg('M15 5l-7 7 7 7') + 'Decks</button>') + '<i class="gap"></i>' +
    speaker('icon') + (G.live ? '<button class="plain crowd" data-do="crowd" title="Who\u2019s watching, and who may">' + EYE + (G.info && G.info.fans.length ? G.info.fans.length + ' watching' : '') + '</button>' : '') + (watching() ? '<button class="plain" data-do="leave">Leave</button>' : '<button class="plain" data-do="dice" title="Dice and coins (R rolls a d20)">Dice</button><button class="plain" data-do="tokens" title="W">Tokens</button><button class="plain" data-do="more">More</button><button class="plain" data-do="leave">Quit</button><button class="icon" data-do="redo"' + (future.length ? '' : ' disabled') + ' title="Redo (Ctrl+Y)" aria-label="Redo">' + svg('M15 14l5-5-5-5M20 9H10a6 6 0 000 12h3') + '</button><button class="undo" data-do="undo"' + ((G.live ? G.live.undo : past.length) ? '' : ' disabled') + ' title="Take back your last move (Ctrl+Z)">' + svg('M9 14L4 9l5-5M4 9h10a6 6 0 010 12h-3') + 'Undo</button>') + '<button class="tray" data-do="tray">Menu</button>'; $('#ph').innerHTML = tracker(); $('#ph').style.cssText = tint(T.seat); paint(); mood();
  const o = $('#ot'), others = s.seats.map((x, p) => p).filter(p => p !== me); if (T.seat !== me || T.phase !== 'combat') atk = null; o.className = 'others' + (others.some(p => s.seats[p].kind === 'deck') ? ' boards' : ''); o.hidden = !others.length;
  const myCmds = Object.values(s.cards).filter(c => c.cmd && c.o === me), alive = others.filter(p => !away_(s.seats[p])), dead = others.filter(p => away_(s.seats[p])), before = shown && shown.G === G && shown.me === me && s.seats.some((x, p) => !!away_(x) !== !!away_(shown.s.seats[p])) ? new Map([...o.querySelectorAll('.opp')].map(e => [e.dataset.opp, e.getBoundingClientRect().width])) : null;
  const solo = lone(others), fresh_ = shown && shown.G === G ? newLines(shown.s.log, s.log) : []; choose_(solo, alive, fresh_); $('.table').classList.toggle('solo', solo); if (!s.combat) $('.table').classList.remove('scout');
  const imOut = !!away_(S); $('.table').classList.toggle('imout', imOut); o.classList.toggle('alone', !alive.length); o.classList.toggle('four', alive.length > 3);
  o.replaceChildren(...alive.map(p => {
    const x = s.seats[p], d = document.createElement('div'); d.className = 'opp' + (x.kind === 'deck' ? ' full' : '') + (x.bot ? ' sim' : '') + (x.lost ? ' out' : '') + (T.seat === p && s.started ? ' now' : '') + (solo && p !== seen ? ' off_' : ''); d.style.cssText = tint(p); d.dataset.opp = p;
    const who = 'data-p="' + p + '"';
    d.innerHTML = '<div class="head">' + dot(p) + face(p) + '<b class="who" title="' + esc(x.name) + '">' + esc(x.name) + '</b>' + (G.live ? micOf(p) : '') + (x.bot ? temper(x.bot) : '') + (x.lost ? '<span class="tag_">Eliminated</span>' : s.end && s.end.w === p ? '<span class="tag_ won_">Winner</span>' : '') + '<i class="gap"></i>' +
      myCmds.filter(c => hits(c, x)).map(c => chip(short(c), 'Commander damage from ' + def(c).name, x.cmd[c.i] || 0, 'data-do="cdmg" ' + who + ' data-i="' + c.i + '"')).join('') +
      (x.kind === 'deck' ? (s.shared || !s.combat ? '' : '<button class="plain gy_" data-do="zone" ' + who + ' data-v="graveyard">Graveyard ' + x.graveyard.length + '</button><button class="plain gy_" data-do="zone" ' + who + ' data-v="exile">Exile ' + x.exile.length + '</button>') + (x.kind === 'deck' && !s.shared ? '<button class="plain" data-do="decks" ' + who + '>Deck list</button>' : '') + (x.bot ? '<button class="plain" data-do="foe" ' + who + '>Make them\u2026</button>' : G.live ? (G.live.on[p] ? '' : '<span class="off">Disconnected</span>') + (x.hand.some(i => i) ? '<button class="plain" data-do="zone" ' + who + ' data-v="hand">See hand</button>' : '') + (watching() ? '<button class="take" data-do="focus" ' + who + '>View this side</button>' : '') + (s.shared ? '<button class="plain" data-do="zone" ' + who + ' data-v="exile">Exile ' + x.exile.length + '</button>' : '') : '<button class="take" data-do="focus" ' + who + '>Play this side</button>') : '') + '</div>';
    if (x.kind === 'deck') {
      const w = document.createElement('div'), z = document.createElement('div'), cs = Object.values(s.cards).filter(c => c.cmd && c.o === p); w.className = 'field'; z.className = 'chiefs'; if (!s.shared) w.append(pilesOf(p)); w.append(board(p)); w.append(z);
      if (cs.length) { z.innerHTML = '<div class="row"></div><span>' + (x.command.length ? 'Commander' : cs.map(c => esc(short(c)) + (c.z === 'battlefield' ? ' is in play' : c.z === 'stack' ? ' is being cast' : ' is in the ' + c.z)).join(', ')) + cs.filter(c => x.tax[c.i]).map(c => '<br>' + (cs.length > 1 ? esc(short(c)) + ' tax ' : 'Tax ') + x.tax[c.i] * 2).join('') + '</span>'; $('.row', z).append(...x.command.map(i => cardEl(i))); } d.prepend(fanOf(p, x.hand.length)); d.append(w);
    }
    // their life, on the edge of their board nearest the middle of the table
    d.insertAdjacentHTML('beforeend', edge(p, '<div class="big" data-life="' + p + '">' + num('Life', x.life, 'data-do="life" ' + who + ' data-v="-1"', 'data-do="life" ' + who + ' data-v="1"') + '</div>')); return d;
  })); fallenBox(dead); tabs_(solo, alive, dead);
  const mn = $('#mn'); mn.className = 'mine' + (T.seat === me && s.started ? ' now' : ''); mn.replaceChildren(imOut ? outNote() : board(me)); if (!imOut) mn.insertAdjacentHTML('afterbegin', edge(me, lifeOf_()));
  const hd = $('#hd'); hd.innerHTML = '<span class="count"><b>' + S.hand.length + '</b> in hand</span>' + (watching() ? '' : '<button class="plain sort" data-do="sort">Sort hand</button><button class="plain snap_" data-do="arrange" aria-pressed="' + !!S.free + '" title="' + (S.free ? 'Your cards stay where you drag them. Click to line them up by themselves again.' : 'Your cards line up by themselves. Click to place them yourself, left and right.') + '">' + svg(S.free ? 'M12 3v18M3 12h18M12 3l-3 3M12 3l3 3M12 21l-3-3M12 21l3-3M3 12l3-3M3 12l3 3M21 12l-3-3M21 12l-3 3' : 'M4 5h4v14H4zM10 5h4v14h-4zM16 5h4v14h-4z') + (S.free ? 'Free' : 'Snap') + '</button>' + (G.live ? '<button class="plain peek' + (opt.peek ? ' on' : '') + '" data-do="peek" aria-pressed="' + !!opt.peek + '" title="' + (opt.peek ? 'People watching can see your hand. Click to hide it.' : 'People watching can\u2019t see your hand. Click to let them.') + '">' + (opt.peek ? EYE : NOEYE) + (opt.peek ? 'Watchers see it' : 'Hidden') + '</button>' : '')); if (opt.heap || canHeap()) hd.insertAdjacentHTML('beforeend', '<button class="plain heap_" data-do="heap" aria-pressed="' + !!opt.heap + '" title="' + (opt.heap ? 'Creature tokens that are the same share one place. Click to spread them out.' : 'Put creature tokens that are the same on one pile with a number, to save room. Only on your screen.') + '">' + svg('M8 8h12v12H8zM4 16V4h12') + (opt.heap ? 'Tokens stacked' : 'Stack tokens') + '</button>'); hd.append(...S.hand.map(i => (i ? cardEl(i) : Object.assign(document.createElement('div'), { className: 'card down' }))));
  fight();
  // your side: name, mana, command zone, piles
  const pl = $('#pl'), foes = Object.values(s.cards).filter(c => c.cmd && c.o !== me && hits(c, S)), anon = s.format === 'commander' ? s.seats.map((x, p) => [x, p]).filter(([x, p]) => p !== me && x.kind === 'life') : [];
  const mine = 'data-p="' + me + '"', foe = (id, n, full) => chip(n, 'Commander damage from ' + (full || n), S.cmd[id] || 0, 'data-do="cdmg" ' + mine + ' data-i="' + id + '"');
  const pile = z => '<div class="pile" data-drop="' + z + '" ' + mine + '><div class="face" data-pile="' + z + '" ' + (z === 'library' ? 'data-do="draw" title="Click to draw, right-click for more"' : '') + '>' + (z === 'library' ? '<div class="back"></div>'.repeat(Math.min(3, Math.ceil(S.library.length / 25))) : '') + '</div><button class="plain" data-do="zone" ' + mine + ' data-v="' + z + '" aria-label="' + (z === 'library' ? 'Search library' : 'View ' + z) + '"><b>' + S[z].length + '</b> ' + z[0].toUpperCase() + z.slice(1) + '</button></div>';
  pl.classList.toggle('many', foes.length + anon.length > 3); pl.innerHTML = '<div class="me_"><div class="whose">' + dot(me) + face(me) + '<span title="' + esc(S.name) + '">' + esc(S.name) + '</span>' + (G.live ? micOf(me) : '') + '</div>' + (imOut ? '<span class="tag_">Eliminated</span>' + lifeOf_() : '') + '</div>' +
    '<button class="plain lists-btn" data-do="decks" ' + mine + '>' + (s.shared ? 'Deck list' : 'Deck lists') + '</button><div class="mana" title="Click to add mana, right-click to spend it">' + COLORS.map(([c, h]) => '<button data-do="mana" data-v="' + c + '" class="' + (S.mana[c] ? 'has' : '') + '" style="background:' + h + '" aria-label="' + c + ' mana, ' + (S.mana[c] || 0) + '">' + (S.mana[c] || c) + '</button>').join('') + '</div>' +
    '<div class="pilegrid' + (undrawn && you(T.seat) ? ' draw' : '') + '"' + (s.shared ? ' style="--slv:var(--slv0)"' : '') + '>' + (s.shared ? '<span class="common">Shared by everyone</span>' : '') + ['library', 'graveyard', 'exile'].map(pile).join('') + '<div class="cz' + (S.command.length > 1 ? ' two' : '') + '"' + (s.shared && !S.command.length ? ' hidden' : '') + '><div class="cmds" data-drop="command" ' + mine + ' id="cz"></div>' + '<div class="small">' + (myCmds.some(c => S.tax[c.i]) ? '<b title="Commander tax: ' + myCmds.map(c => esc(short(c)) + ' ' + (S.tax[c.i] || 0) * 2).join(', ') + '">Tax: ' + myCmds.map(c => (S.tax[c.i] || 0) * 2).join(' / ') + '</b>' : 'Command') + '</div></div></div>' + (undrawn && you(T.seat) ? '<button class="go drawbtn" data-do="draw" title="D">Draw for the turn</button>' : '') +
    (foes.length || anon.length ? '<div class="chips"><div class="small">Commander damage' + (watching() ? '' : ' to you') + '</div>' + foes.map(c => foe(c.i, short(c), def(c).name)).join('') + anon.map(([x, p]) => foe('p' + p, x.name)).join('') + '<button class="shutdmg" data-do="dmg">Close</button></div>' : '');
  $('#cz').append(...S.command.map(i => cardEl(i)));
  ['graveyard', 'exile'].forEach(z => { const i = S[z][S[z].length - 1]; if (i) $('[data-pile="' + z + '"]').append(cardEl(i)); });
  // stack
  const old = $('.stack'); if (old) old.remove(); $('#md').classList.toggle('stacking', s.stack.length > 0);
  if (s.stack.length) {
    const d = document.createElement('div'); d.className = 'stack'; 
    const top = card(s.stack[s.stack.length - 1]), by = s.seats[top.c], t = aimsOf(top).map(w => (/^p\d/.test(w) ? (you(+w.slice(1)) ? 'you' : s.seats[+w.slice(1)].name) : card(w) ? f(card(w)).name : '')).filter(Boolean).join(', '), yours = isHuman(by);
    d.style.cssText = tint(top.c); d.innerHTML = '<b>' + (yours ? 'Stack: ' + s.stack.length : esc(by.name)) + '</b>' + (yours && !t && top.x == null ? '' : '<p>' + esc(f(top).name) + (top.x != null ? ', X = ' + top.x : '') + (t ? ' on ' + esc(t) : '') + '</p>') + '<div class="cards"></div>' + (s.todo ? '' : G.live ? (asked_() ? HINT + '<div class="row"><button class="go" data-do="lok" title="Space">Pass</button><button data-do="counterspell">I counter it</button></div>' : '') : (yours ? '' : HINT) + '<div class="row"><button class="go" data-do="resolve" title="Space">' + (yours ? 'Resolve' : 'Pass') + '</button><button data-do="counterspell">' + (yours ? 'Counter' : 'I counter it') + '</button></div>');
    $('.cards', d).append(...s.stack.map(i => cardEl(i))); $('#md').append(d);
  }
  const lg = $('#lg'); lg.innerHTML = s.log.slice(-150).map(l => '<p' + (/^Turn \d/.test(l.text) ? ' class="t"' : '') + ' style="--ac:' + mat(l.p)[2] + '">' + (decks > 1 && !/^Turn \d/.test(l.text) ? '<b>' + esc(s.seats[l.p].name.slice(0, 22).trim()) + '</b> ' : '') + esc(l.text) + (l.by != null && s.seats[l.by] ? ' <em>(by ' + esc(s.seats[l.by].name) + ')</em>' : '') + '</p>').join(''); lg.scrollTop = 1e6;
  $('.table').classList.toggle('aim', !!aim);
  Object.keys(els).forEach(i => { if (!s.cards[i]) { if (!from || !from.has(i)) delete els[i]; } });
  fit(); if (before && !solo) regrow(o, before); if (from) travel(from, shown.s); else if (shown && shown.G === G) $('#mn').animate([{ opacity: .35 }, { opacity: 1 }], { duration: 240 });
  shown = { me: me, s: s, G: G }; Object.keys(els).forEach(i => { if (!s.cards[i]) delete els[i]; });
  trigPanel(); if (viewer) viewer(); lightUp(); stageMoved(); paint(); selBar(); if (touch()) ['#ft', '.stack', '#trg', '.outnote'].forEach(q => fingers($(q)));
}
/** Players who are out keep a small place along the top, and everyone still in shares the rest evenly. */
const fellOn = p => { const l = st().log.filter(x => x.p === p && / is out of the game$/.test(x.text)).slice(-1)[0]; return l ? 'turn ' + l.n : ''; };
function fallenBox(l) {
  const d = $('#fl'); d.hidden = !l.length;
  d.innerHTML = l.map(p => { const x = st().seats[p]; return '<div class="gone" data-opp="' + p + '" style="' + tint(p) + '"><div class="head">' + face(p) + '<b class="who" title="' + esc(x.name) + '">' + esc(x.name) + '</b>' + (G.live ? micOf(p) : '') + '</div><span class="tag_">Eliminated</span><small>' + [fellOn(p), G.live && !G.live.on[p] ? 'disconnected' : ''].filter(Boolean).join(', ') + '</small>' + (x.kind === 'deck' ? '<button class="plain" data-do="decks" data-p="' + p + '">Deck list</button>' : '') + '</div>'; }).join('');
}
function outNote() { const d = document.createElement('div'), t = fellOn(me); d.className = 'outnote'; d.innerHTML = '<span class="tag_">Eliminated</span><p>' + (watching() ? esc(my().name) + ' is out' : 'You\u2019re out') + (t ? ' since ' + t : '') + '.' + (watching() ? ' Click \u201cView this side\u201d on another player to follow them.' : G.live ? ' You\u2019re still at the table, so you can watch, chat and talk.' : '') + '</p>'; return d; }
/** The boards slide to their new widths when someone falls, or comes back with an undo. */
function regrow(o, was) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return; const l = [...o.children], now = l.map(e => e.getBoundingClientRect().width), old = l.map(e => (e.dataset.opp ? was.get(e.dataset.opp) : 0) || 0); if (o.classList.contains('four')) return;
  l.forEach((e, k) => e.animate([{ flex: '0 0 ' + old[k] + 'px' }, { flex: '0 0 ' + now[k] + 'px' }], { duration: 520, easing: 'cubic-bezier(.2, .8, .2, 1)' }));
}

/* ---------- deck lists: anyone in the game may look at anyone's ---------- */
const lists = new Map();
/** The host sends the lists of a live game when they're asked for. */
export function listHeard(m) { if (!G || !G.live || !Number.isInteger(m.seat) || !Array.isArray(m.rows)) return; const k = m.game + ':' + m.seat, x = lists.get(k); if (x && x.done) x.done({ name: String(m.name), rows: m.rows.slice(0, 400) }); }
function deckOf_(p) {
  if (!G.live) { const x = G.start && G.start.seats[p], own = Object.values(st().cards).filter(c => c.o === p && !c.token), d = x && x.deck || { commanders: own.filter(c => c.cmd).map(c => c.d), main: own.filter(c => !c.cmd).map(c => c.d) }; return Promise.resolve({ name: st().seats[p].name, rows: rowsOf({ commanders: d.commanders, main: d.main, cards: G.defs }) }); }
  const k = G.live.code + ':' + p, key = G.live.game + ':' + p, had = lists.get(key); if (had && had.data) return Promise.resolve(had.data);
  return new Promise((ok, no) => { const t = setTimeout(() => { lists.delete(key); no(new Error('slow ' + k)); }, 9000); lists.set(key, { done: d => { clearTimeout(t); lists.set(key, { data: d }); ok(d); } }); G.link.send({ k: 'list', seat: p }); });
}
const decklists = p => showLists(st().shared ? [{ p: me, name: 'The shared deck' }] :  st().seats.map((x, q) => ({ p: q, name: x.name, out: x.lost, deck: x.kind === 'deck' })).filter(x => x.deck), st().shared ? me : p, deckOf_);
const f_ = c => faceOf(def(c), c) || {};
/** The moment a card is played: it takes the middle of the screen, then goes where it belongs. */
function big(i, el, c, from) {
  const x = f_(c), yours = isHuman(st().seats[c.c]), land = rowOf(x) === 2, pips = [...new Set(String(x.cost || '').match(/[WUBRG]/g) || [])].map(z => COLORS.find(y => y[0] === z)[1]);
  spotlight(i, el, from, { ac: mat(c.c)[2], sparks: pips.length ? pips : [mat(c.c)[2]], chief: !!c.cmd, home: () => aside(el), who: yours && c.c === me ? '' : st().seats[c.c].name, verb: c.cmd ? 'Commander' : land ? 'Land' : String(x.type || '').split(/ \u2014 | \/\/ /)[0].replace(/^Legendary /, ''), hold: (land ? .55 : 1) * (yours ? 520 : [1500, 1000, 450][opt.pace]),
    down: () => sound(land ? 'land' : 'place', 0, yours ? 1 : .65), stay: () => !!(coming && !held && (!coming.ask) && coming.act && coming.act.t === 'resolve' && coming.act.id === i) });
}
/** Plays the change from the last redraw to this one. */
/** New cards slide into another player's fanned hand. */
function dealt_(p, n) { const l = [...document.querySelectorAll('[data-fan="' + p + '"] .back')], f = l.slice(-Math.min(n, 7)), a = $('[data-opile="' + p + ' library"]'), r = a && a.offsetWidth ? a.getBoundingClientRect() : null; f.forEach((e, k) => deal(e, k, r)); }
function travel(from, was) {
  const s = st(), size = { w: 60, rot: 0 };
  const spot = (z, p) => { if (common(s, z)) p = me; if (p !== me && offside(p)) { const r = tabOf(p).getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, w: 24, rot: 0 }; } const fan = p !== me && z === 'hand' && $('[data-fan="' + p + '"]'), e = p === me ? $('[data-pile="' + z + '"]') || $('#hd') : fan && fan.offsetWidth ? fan : ($('[data-opile="' + p + ' ' + z + '"]') || {}).offsetWidth ? $('[data-opile="' + p + ' ' + z + '"]') : $('[data-opp="' + p + '"] .head'); if (!e) return null; const r = e.getBoundingClientRect(); return Object.assign({ x: r.left + r.width / 2, y: r.top + r.height / 2 }, size, e.matches('.face, .face_') ? { w: e.offsetWidth } : {}); };
  let dealt = 0, made = 0, tapped = 0, left = 0; const ash = new Set(), hot = i => Array.isArray(s.turn.ash) && s.turn.ash.includes(i) && !(was.turn.ash || []).includes(i), before = i => was.cards[i] || (came[i] && { z: came[i][0], o: came[i][1], c: came[i][1] });
  // exiled cards fall apart where they were
  Object.values(s.cards).filter(c => c.z === 'exile' && before(c.i) && before(c.i).z !== 'exile').map(c => c.i).concat(Object.keys(was.cards).filter(i => !s.cards[i] && hot(i))).slice(0, 12).forEach((i, k) => {
    const c = s.cards[i], b = before(i), el = els[i] || (c && cardEl(i, true)), at_ = from.get(i) || spot(b.z, b.z === 'battlefield' ? b.c : b.o); if (!el || !at_) return; const ms = crumble(el, Object.assign({}, at_, { w: Math.max(74, at_.w) }), k * 60); if (!ms) return; ash.add(i); if (c && el.isConnected) el.animate([{ opacity: 0, filter: 'brightness(2.2)' }, { opacity: 0, filter: 'brightness(2.2)', offset: .6 }, { opacity: 1, filter: 'none' }], { duration: ms, easing: 'ease-out' });
  });
  // cards milled under the one on top of the graveyard
  s.seats.forEach((x, p) => x.graveyard.filter(i => !(els[i] && els[i].isConnected) && before(i) && before(i).z === 'library').slice(-7).forEach((i, k) => { const a = spot('library', p), z = spot('graveyard', p); if (a && z && s.cards[i]) fly(i, cardEl(i, true), a, z, { turn: true, delay: k * 80, slv: s.shared ? 0 : p }); }));
  Object.entries(els).forEach(([i, el]) => {
    const c = s.cards[i], b = was.cards[i] || (came[i] && { z: came[i][0], o: came[i][1], c: came[i][1] }), f = from.get(i); if (ash.has(i)) return;
    if (!c || !el.isConnected) {
      if (!f || (b && c && b.z === c.z) || left > 14) return; // covered in its pile, or nothing to see
      const to = gone[i] ? spot(...gone[i]) : c ? spot(c.z, whose(c)) : { x: f.x, y: f.y, w: f.w * .6, rot: 0 };
      if (to) fly(i, el, f, to, { vanish: true, delay: left++ * 20 }); return;
    }
    const tab = aside(el); if (f && f.off && f.z === c.z) return; if (tab && !(i === star && b && b.z !== c.z && opt.show > (rowOf(f_(c)) === 2 ? 1 : 0))) { if (f && f.z !== c.z && left++ < 14) fly(i, el, f, spot(c.z, whose(c)), { vanish: true }); return; }
    if (i === star && b && b.z !== c.z && opt.show > (rowOf(f_(c)) === 2 ? 1 : 0)) return big(i, el, c, f || spot(b.z, b.o));
    if (f) { if (f.z === c.z) glide(el, f, 280, el._rot !== f.rot && c.z === 'battlefield' ? Math.min(tapped++, 12) * 14 : 0); else fly(i, el, f); return; }
    if (!b) return pop(el, Math.min(made++, 14) * 35);
    if (b.z === c.z && b.c === c.c) return; // uncovered when the card above it left
    const o = spot(b.z, b.z === 'battlefield' ? b.c : b.o); if (o && dealt < 24) fly(i, el, o, null, { turn: b.z === 'library' && !c.down, delay: dealt++ * 70, slv: st().shared ? 0 : b.o });
  });
  s.seats.forEach((x, p) => { const d = x.life - was.seats[p].life; if (p !== me && x.hand.length > was.seats[p].hand.length) dealt_(p, x.hand.length - was.seats[p].hand.length); if (d) bump($(p === me ? '.life [data-life]' : '[data-life="' + p + '"] output'), d); });
}
function colors(p) {
  if (G.live && p !== me) return toast('Only ' + st().seats[p].name + ' can change that.');
  modal('<h2>' + esc(st().seats[p].name) + '\u2019s table color</h2><div class="swatches">' + Object.entries(MATS).map(([n, m]) => '<button data-do="set" data-n="' + n + '" class="' + (mat(p) === m ? 'on' : '') + '" style="background:radial-gradient(circle at 50% 30%,' + m[0] + ',' + m[1] + ')">' + n + '</button>').join('') + '</div><button data-do="close">Cancel</button>', { set: b => { G.mats = G.mats || []; G.mats[p] = b.dataset.n; closeModal(); if (G.live) say({ k: 'mat', n: b.dataset.n }); render(); save(); } });
}
addEventListener('resize', () => { if ($('.table')) fit(); });
onLayout(() => { if ($('.table') && G && !drag) { $('.table').classList.remove('sided', 'foe_', 'dmg_'); render(); } });
function preview(i, d) {
  const c = i && card(i), x = d || (c && f(c)); if (!x || (c && hid(c))) return;
  const p = $('#pv'); if (!p) return; p.classList.toggle('wide', !!x.img && sideways(c ? def(c) : x, c)); p.innerHTML = x.img ? '<img src="' + esc(x.img) + '" alt="' + esc(x.name) + '">' : '<p>' + esc(x.name) + '</p>'; $('#pt').textContent = (c && c.z === 'phased' ? 'Phased out ' + backWhen(c) + '. Until then it\u2019s treated as if it doesn\u2019t exist.\n\n' : '') + (c && c.z === 'battlefield' ? orders(st(), G.defs, c).map(o => reason(o) + '\n\n').join('') + (extra(c).length ? 'Gains ' + extra(c).join(', ') + '\n\n' : '') : '') + ((c && isRoom(def(c)) ? (c.z === 'battlefield' ? (openSides(c) ? 'Unlocked: ' + doors(def(c)).filter((q, k) => openSides(c) & (1 << k)).map(q => q.name).join(' and ') : 'Both doors are locked') + '\n\n' : '') + def(c).text : c && isClass(x.type) ? faceOf(def(c), Object.assign({}, c, { z: 'hand' })).text : x.text) || '');
}

/** Leaves the table. to: 'main' for the opening screen; otherwise your decks. ended: throw this game away instead of keeping it. */
function quit(to, ended) { if (G.live) return leaving(); cancelAim(); clearTimeout(saveT); clearTimeout(botT); coming = null; const go = leave; app.onclick = null; (ended && !G.lesson ? setKv('game', null) : save()).then(() => go(to), () => go(to)); }
/** The host stops a game that isn't decided. Players often give up out loud, so ask who won, for everyone's stats. */
function whoWon(how) {
  const s = st(), l = s.seats.map((x, p) => p).filter(p => !s.seats[p].lost); closeModal(); if (!s.started || G.live.over || l.length < 2) return G.link.leave(how);
  modal('<h2>Did someone win?</h2><p class="soft">The result goes into the stats of everyone who played.</p><div class="row">' + l.map(p => '<button data-do="won" data-p="' + p + '">' + esc(s.seats[p].name) + '</button>').join('') + '</div><div class="row"><button class="go" data-do="nobody">Nobody, don\u2019t save it</button><button class="plain" data-do="close">Keep playing</button></div>', { won: b => { closeModal(); G.link.leave(how, +b.dataset.p); }, nobody: () => { closeModal(); G.link.leave(how); } });
}
/** Leaving a game that's decided: the host closes the table, and anyone else gives up their seat. */
const goodbye = () => G.link.leave(G.live.host ? 'close' : 'out');
function leaving() {
  if (watching()) return G.link.leave('out'); if (G.live && ended()) return goodbye();
  if (G.live) { const host = G.live.host, out = st().seats[me].lost, go = how => () => { closeModal(); G.link.leave(how); }; return void modal('<h2>Leave the table?</h2><p class="soft">' + (host ? 'The game runs in your browser, so it stops for everyone while you\u2019re away. You can open it again later.' : 'Your seat is kept, so you can come back from the Tables tab.') + '</p><div class="row"><button class="go" data-do="pause">' + (host ? 'Pause it for later' : 'Leave for now') + '</button>' + (host ? '<button data-do="lobby">Choose decks again</button><button data-do="shut">End the game</button>' : '<button data-do="out">' + (out ? 'Leave for good' : 'Give up and leave') + '</button>') + (!out && st().started && st().seats.length > 1 ? '<button data-do="yield">Give up, but stay</button>' : '') + '<button class="plain" data-do="close">Keep playing</button></div>', { pause: go('pause'), out: go('out'), yield: () => { closeModal(); act({ t: 'out', seat: me }); }, lobby: () => whoWon('lobby'), shut: () => whoWon('close') }); }
  modal('<h2>Quit this game?</h2><p class="soft">Save it to pick up where you left off, or end it for good.</p><div class="row"><button class="go" data-do="save">Save and quit</button><button data-do="end">End this game</button><button class="plain" data-do="close">Keep playing</button></div>', { save: () => { closeModal(); quit('main'); }, end: () => { closeModal(); quit('main', true); } });
}
/** For your cards that make an opponent do something. */
function foeMenu(p, x, y) {
  menu(x, y, [['Discard a card', '', () => act({ t: 'discard', seat: p })], ['Discard several\u2026', '', () => ask('Discard how many?', 2, n => act({ t: 'discard', n: n, seat: p }))], ['Mill\u2026', '', () => ask('Mill how many?', 1, n => act({ t: 'mill', n: n, seat: p }))], ['Draw\u2026', '', () => ask('Draw how many?', 1, n => act({ t: 'draw', n: n, seat: p }))],
    st().seats[p].battlefield.length > 0 && ['Sacrifice\u2026', '', () => makeSac(p)], null, creaturesOf(p).length > 0 && ['Goad all their creatures', '', () => goad(creaturesOf(p))], !shared() && ['Look at the top of their library\u2026', '', () => peekAt(p)], ['View exile', '', () => view(p, 'exile')]]);
}

/* ---------- clicks ---------- */
function click(e) {
  if (watching() && !/^(zone|focus|leave|mute|crowd|decks|see|side|tray)$/.test((e.target.closest('[data-do]') || { dataset: {} }).dataset.do)) return;
  if (aiming() && $('.table')) { const t = e.target.closest('.tab_'); if (t && looksFirst(+t.dataset.opp)) return see(+t.dataset.opp); const o = e.target.closest('[data-opp] .head, [data-opp] .big, .life'); if (o) return choose('p' + (o.dataset.seat || o.closest('[data-opp]').dataset.opp)); if (e.target.closest('[data-do]') && !e.target.closest('[data-do=undo]')) return toast('Choose a target first, or press Cancel.'); }
  const b = e.target.closest('[data-do]'); if (!b || !$('.table')) return;
  const v = b.dataset.v, p = b.dataset.p != null ? +b.dataset.p : me;
  if (/^(resolve|allow|stop|damage|skip)$/.test(b.dataset.do) && Date.now() < calm) return; if (b.id === 'np' && Date.now() - npWas.at < 350) return;
  ({
    lok: () => { if (Date.now() >= calm) agree(); }, lstop: () => { if (Date.now() >= calm && G.live.what === 'trig') say({ k: 'stop', key: G.live.key }); }, lwait: () => { myKey = G.live.key; say({ k: 'burn', key: myKey, ms: 0 }); planLive(); }, lforce: () => say({ k: 'force', key: G.live.key }), lhold: () => say({ k: 'hold', on: G.live.hold == null }), lskip: () => say({ k: 'skip' }), crowd, decks: () => decklists(p), peek: () => peek(!opt.peek), none: () => {},
    see: () => see(p), side: () => $('.table').classList.toggle('sided'), dmg: () => $('.table').classList.toggle('dmg_'), tray: () => tray(), home: () => quit(), leave: leaving, hold: () => hold(!held), foe: () => { const r = b.getBoundingClientRect(); foeMenu(p, r.left, r.bottom + 4); },
    allow: () => allow(), stop: () => allow(true), skip: () => { skip = true; if (coming && coming.pause) return allow(); plan(); if (waiting()) toast('This one affects you: answer it first.'); },
    recall: () => { [...atk.m].forEach(([i, q]) => { if (q === p) atk.m.delete(i); }); render(); }, fewer: () => { atk.g.delete(atk.last.filter(i => atk.g.has(i)).pop()); render(); }, extra: () => { const i = atk.last.find(x => !atk.g.has(x) && !atk.m.has(x) && canCharge(x)); if (i) atk.g.add(i); render(); }, heap: () => { opt.heap = !opt.heap; keepOpts(); render(); }, noattack: function no() { if (atk) { atk.m.clear(); atk.g.clear(); } if (remind(no)) return render(); act({ t: 'endCombat', seat: me }); }, allin: () => { my().battlefield.forEach(i => { const c = card(i); if (isCreature(c, def(c)) && !c.tapped && !sick(c) && !atk.m.has(i)) atk.g.add(i); }); atk.last = []; render(); },
    attack: function go() {
      if (!atk) return; if (atk.g.size) { if (sole_() != null) charge([...atk.g], sole_()); else return toast(atk.g.size === 1 ? 'One creature isn\u2019t pointed at anyone yet. Click the board it attacks.' : atk.g.size + ' creatures aren\u2019t pointed at anyone yet. Click the board they attack.', 'Leave ' + (atk.g.size === 1 ? 'it' : 'them') + ' home', () => { if (!atk) return; atk.g.clear(); render(); go(); }); } if (!atk.m.size || remind(go)) return; toast(''); const l = [...atk.m].map(([id, to]) => ({ id, to })); atk = null; const a = { t: 'attack', seat: me, list: l }; act(!G.live && st().seats.some(x => x.bot && !x.lost) ? a : [a, { t: 'blocked', seat: me }]); }, damage: strike, nofight: () => act({ t: 'endCombat', seat: st().combat.seat }), undo, redo, dice: () => { const r = b.getBoundingClientRect(); diceMenu(r.left, r.bottom + 4); }, drawnow: drawNow, theend: () => gameOver(0), next: nextTurn, nextphase: nextPhase, tokens, more: () => { const r = b.getBoundingClientRect(); moreMenu(r.left, r.bottom + 4); },
    phase: () => { if (theirs() && !ending) { if (v === 'untap') return toast('Nobody can do anything in an untap step. Pause at upkeep instead.'); if (st().started) toast(mark(st().turn.seat, v)); return; } if (!st().started || st().combat || walking() || ending || undrawn_()) return; goTo(v); }, stops: stopsBox, color: () => colors(p), life: () => act({ t: 'life', seat: p, d: +v, run: runOf('life' + p) }), mark: () => { const m = giving(b.dataset.n, p, +v); act(m.t === 'seatCounter' ? Object.assign(m, { run: runOf('mark' + p + b.dataset.n) }) : m); }, marks: () => { const r = b.getBoundingClientRect(); marksMenu(p, r.left, r.bottom + 4); },
    cdmg: () => act({ t: 'cmdDamage', seat: p, from: b.dataset.i, d: +v, run: runOf('cmd' + p + b.dataset.i) }), mana: () => act({ t: 'mana', seat: me, c: v, d: 1, run: runOf('mana' + v) }), draw: drawOne, zone: () => view(p, v), focus: () => { focus(p); if (!st().started) opening(); }, sort: () => act({ t: 'sortHand', seat: me }), ff: fast, arrange: () => arrange(!my().free),
    trgo: () => doTrigger(pending().find(x => x.k === +b.dataset.k)), trno: () => pass([+b.dataset.k]), trtok: () => makeFor((pending().find(x => x.k === +b.dataset.k) || {}).d), trall: () => pass(pending().map(x => x.k)), mute, wait: () => hold(true), resolve: () => { held = false; act({ t: 'resolve', seat: me }); }, counterspell: () => { held = false; const i = st().stack[st().stack.length - 1]; move([i], 'graveyard'); }
  })[b.dataset.do]();
}
function clickCard(i, e) {
  const c = card(i); if (!c) return; if (c.z === 'phased') return toast(f(c).name + ' is phased out ' + backWhen(c) + '. Right-click it to bring it back sooner.'); if (watching()) { if (/^(graveyard|exile)$/.test(c.z) && !modalOpen()) view(c.o, c.z); return; } if (aiming()) return choose(unit(i).find(x => !chosen(x)) || i);
  if (aim) { const a = aim; aim = null; toast(''); if (c.z === 'battlefield') act({ t: 'attach', id: a, to: i, seat: whose(card(a)) }); render(); return; }
  const cb = st().combat;
  if (cb && cb.step === 'damage' && c.z === 'battlefield') {
    const lane = cb.atk.find(a => a.id === i), in_ = cb.atk.find(a => a.by.includes(i));
    if (in_ && isHuman(st().seats[c.c])) return act({ t: 'block', id: i, seat: c.c });
    if (lane && pick) return blockWith(pick, i);
    const facing = cb.atk.filter(a => a.to === c.c); if (!lane && isHuman(st().seats[c.c]) && facing.length && isCreature(c, def(c))) { if (facing.length === 1) return blockWith(i, facing[0].id); pick = pick === i ? null : i; return render(); }
  }
  if (atk && c.z === 'battlefield' && c.c === me && isCreature(c, def(c))) {
    if (c.tapped) return toast('That creature is tapped.');
    return ready(i);
  }
  if (e.shiftKey || e.ctrlKey || e.metaKey || (touch() && [...sel].some(q => card(q) && card(q).z === c.z))) { const on = sel.has(i); unit(i).forEach(x => (on ? sel.delete(x) : sel.add(x))); return marks(); }
  if (c.z === 'battlefield') { turn_(targets(i), whose(c)); }
  else if (c.z === 'hand' && st().started) play(i);
  else if (c.z === 'command') play(i);
  else if ((c.z === 'graveyard' || c.z === 'exile') && !modalOpen()) view(c.o, c.z);
}

/* ---------- holding a life button: ten at a time ---------- */
let press = null, pressed = 0;
document.addEventListener('pointerdown', e => {
  const b = e.button === 0 && $('.table') && e.target.closest('[data-do=life]'); if (!b || watching() || modalOpen()) return; const p = +b.dataset.p, d = Math.sign(+b.dataset.v) * 10; clearTimeout(press); pressed = 0;
  press = setTimeout(function go() { if (!$('.table') || modalOpen() || (st().seats[p] || {}).lost) return letGo_(); pressed = Date.now(); act({ t: 'life', seat: p, d, run: runOf('life' + p) }); press = setTimeout(go, 420); }, 480);
});
const letGo_ = () => { clearTimeout(press); press = null; if (pressed) pressed = Date.now(); };
['pointerup', 'pointercancel', 'blur'].forEach(k => addEventListener(k, letGo_));
document.addEventListener('click', e => { if (pressed && Date.now() - pressed < 350 && e.target.closest('[data-do=life]')) { e.stopPropagation(); e.preventDefault(); } pressed = 0; }, true); // letting go isn't one more click

/* ---------- dragging: cards between zones, or a box around cards to select them ---------- */
let drag = null;
document.addEventListener('pointerdown', e => {
  if (!$('.table') || e.button !== 0 || e.target.closest('button, input, select, #menu')) return;
  const el = e.target.closest('.card[data-i]');
  if (el) { drag = { i: el.dataset.i, x: e.clientX, y: e.clientY, el: el, still: !!el.closest('#modal') || (card(el.dataset.i) || {}).z === 'phased' }; if (e.pointerType === 'touch') preview(el.dataset.i); return; }
  if (e.target.closest('#modal')) return;
  if (e.target.closest('.mine, .opp .board')) { drag = { box: true, x: e.clientX, y: e.clientY }; }
});
document.addEventListener('pointermove', e => {
  if (atk && $('.table') && (atk.g.size || (drag && drag.hit))) { const p = foeAt(e); if (p !== atk.over) over_(p); }
  if (drag && drag.turn) return aimTurn(e); if (!drag || drag.hit) return;
  if (!drag.on) {
    if (drag.still || aiming() || watching() || Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < (e.pointerType === 'touch' ? 11 : 6)) return; drag.on = true;
    if (!drag.box && !aim && canCharge(drag.i)) { drag.hit = true; drag.ids = [...new Set([...atk.g, ...targets(drag.i).filter(canCharge), ...unit(drag.i)])]; return lightUp(); } // an arrow, not a move
    if (!drag.box && !aim && canTurn(drag.i)) { drag.turn = true; drag.ids = unit(drag.i).slice(); aimTurn(e); return lightUp(); }
    if (drag.box) { drag.m = document.createElement('div'); drag.m.className = 'marquee'; document.body.append(drag.m); }
    else { drag.ids = targets(drag.i); const g = drag.g = drag.el.cloneNode(true), r = drag.el; g.getAnimations().forEach(x => x.cancel()); g.className = 'card ghost'; g.style.cssText = '--w:' + r.offsetWidth + 'px'; g.removeAttribute('data-i'); document.body.append(g); drag.mv = dragGhost(g, drag.x, drag.y); drag.ids.forEach(i => els[i] && els[i].classList.add('away')); if (drag.ids.length > 1) g.insertAdjacentHTML('beforeend', '<div class="pt changed">' + drag.ids.length + '</div>'); }
  }
  if (drag.box) { const x = Math.min(e.clientX, drag.x), y = Math.min(e.clientY, drag.y); drag.m.style.cssText = 'left:' + x + 'px;top:' + y + 'px;width:' + Math.abs(e.clientX - drag.x) + 'px;height:' + Math.abs(e.clientY - drag.y) + 'px'; return; }
  drag.mv.to(e.clientX, e.clientY);
  unlit(); const z = dropAt(e); if (z) { z.classList.add('over'); const x = z.classList.contains('lane') && drag && card(drag.ids[0]); if (x && x.z === 'battlefield' && x.c !== st().combat.seat) z.classList.toggle('shut', !!barred(st(), G.defs, x, card(z.dataset.id))); }
});
const unlit = () => document.querySelectorAll('.over').forEach(x => x.classList.remove(...(pick ? ['over'] : ['over', 'shut'])));
const dropAt = e => { const t = document.elementFromPoint(e.clientX, e.clientY); if (!t) return null; const z = t.closest('[data-drop]'); if (!z && t.closest('.board')) { const far = r => Math.hypot(Math.max(r.left - e.clientX, 0, e.clientX - r.right), Math.max(r.top - e.clientY, 0, e.clientY - r.bottom)); return [...t.closest('.board').querySelectorAll('[data-drop]')].map(x => [x, far(x.getBoundingClientRect())]).sort((a, b) => a[1] - b[1]).map(x => x[0])[0] || null; } /* between the rows: the nearest one */ if (z || !t.closest('.stack')) return z;
  const u = document.elementsFromPoint(e.clientX, e.clientY).find(x => !x.closest('.stack')); return u && u.closest('[data-drop]'); }; // the board goes on under the panel of what's happening
function endDrag() { unlit(); document.querySelectorAll('.away').forEach(x => x.classList.remove('away')); if (drag && drag.g) { const w = drag.g.offsetWidth; dropped = { ids: drag.ids, at: Object.assign(drag.mv.stop(), { w: w * 1.06 }) }; drag.g.remove(); } if (drag && drag.m) drag.m.remove(); drag = null; }
document.addEventListener('pointerup', e => {
  // the creatures you tapped, and now the board they go to
  if (atk && atk.g.size && e.button === 0 && $('.table') && !(drag && drag.on) && !modalOpen() && !aiming() && !aim && $('#menu').hidden && !e.target.closest('button, input, #menu')) { const p = foeAt(e); if (p != null) { drag = null; return charge([...atk.g], p); } }
  drop(e); settle();
});
function drop(e) {
  const d = drag; if (!d) return;
  if (d.turn) { // to another player, or to a pile
    const p = sideAt(e), z = dropAt(e), to = z && z.dataset.drop; endDrag(); $('#mn').classList.remove('struck'); document.querySelectorAll('.struck').forEach(x => x.classList.remove('struck')); if (/^(hand|library|graveyard|exile|command)$/.test(to || '')) return move(d.ids.filter(i => card(i)), to); return p != null ? turnTo(d.ids, p) : render();
  }
  if (d.hit) { const p = foeAt(e); endDrag(); if (!atk) return; if (p != null) return charge(d.ids, p); over_(null); return render(); }
  if (!d.on) { drag = null; if (d.box) { if (aim) { aim = null; render(); } sel.clear(); marks(); if (atk && atk.g.size) { atk.g.clear(); render(); } } else { const k = e.target.closest && e.target.closest('.cdie'); if (k && card(d.i) && card(d.i).z === 'battlefield' && !aim) count(targets(d.i), k.dataset.k, 1); else clickCard(d.i, e); } return; }
  // a spell dropped right on what it targets
  if (!d.box && d.ids.length === 1 && st().started) {
    const c = card(d.i), u = document.elementFromPoint(e.clientX, e.clientY), x = c && f(c), k = u && u.closest('.card[data-i]'), h = u && u.closest('[data-opp] .head, [data-opp] .big, .life'), hit = k ? k.dataset.i : h ? 'p' + (h.dataset.seat || h.closest('[data-opp]').dataset.opp) : null;
    if (c && /^(hand|command)$/.test(c.z) && rowOf(x) !== 2 && hit && (h || /^(battlefield|stack)$/.test((card(hit) || {}).z)) && (!isPermanent(x) || auraOf(ways(def(c), 0)[0]))) { endDrag(); return play(d.i, 0, hit); }
  }
  if (d.box) {
    const r = d.m.getBoundingClientRect(); if (!e.shiftKey) sel.clear();
    document.querySelectorAll('.board .card').forEach(x => { const q = x.getBoundingClientRect(); if (q.left < r.right && q.right > r.left && q.top < r.bottom && q.bottom > r.top) unit(x.dataset.i).forEach(i => { if (canCharge(i)) { atk.m.delete(i); atk.g.add(i); } else if (!atk) sel.add(i); }); });
    endDrag(); if (atk) return render(); return marks();
  }
  // or on the stack itself, to answer what's there
  if (d.ids.length === 1 && st().started && document.elementsFromPoint(e.clientX, e.clientY).some(x => x.closest('.stack'))) { const c = card(d.i); if (c && /^(hand|command)$/.test(c.z) && c.o === me && rowOf(f(c)) !== 2) { endDrag(); return play(d.i); } }
  const z = dropAt(e); const ids = d.ids.filter(i => card(i)); endDrag(); if (!z || !ids.length) return;
  const to = z.dataset.drop, c = card(ids[0]);
  if (to === 'lane') { if (c.z === 'battlefield' && isHuman(st().seats[c.c]) && c.c !== st().combat.seat) blockWith(ids[0], z.dataset.id); return; }
  // the card just right of where it was let go
  const after = [...z.querySelectorAll('.card')].filter(x => !ids.includes(x.dataset.i) && !card(x.dataset.i).att).find(x => { const r = x.getBoundingClientRect(); return e.clientX < r.left + r.width / 2; }), before = after && after.dataset.i;
  if (to === 'battlefield') {
    const p = +z.dataset.p, row = +z.dataset.row;
    if (c.z === 'battlefield') { if (c.c !== p) return act({ t: 'control', ids: ids, to: p }); const all = [...new Set(ids.flatMap(unit))]; if (st().seats[p].free) { const at = spotsFor(z, ids, e.clientX); ids.forEach(i => unit(i).forEach(x => { if (at[x] == null) at[x] = at[i]; })); return act({ t: 'order', ids: all, row: row, at, seat: p }); } return act({ t: 'order', ids: all, row: row, before: before, seat: p }); }
    if (c.z === 'hand' && !st().started) return;
    const x = f(c), natural = homeRow(x);
    if (!isPermanent(x)) return /^(hand|command)$/.test(c.z) || ids.length === 1 ? play(ids[0]) : undefined;
    if (c.z === 'command' || (c.z === 'hand' && natural !== 2 && p === whose(c))) { if (ids.length === 1) return play(ids[0]); }
    return act(Object.assign({ t: 'move', ids: ids, to: to, seat: p, row: row === natural || (c.z === 'hand' && compact()) ? null : row }, st().seats[p].free && ids.length === 1 ? { at: spotsFor(z, ids, e.clientX)[ids[0]] } : { before: before }));
  }
  if (to === 'hand' && c.z === 'hand') return act({ t: 'handOrder', id: ids[0], before: before, seat: me });
  if (c.z === 'command' && c.o !== me) return toast(f(c).name + ' is ' + st().seats[c.o].name + '\u2019s commander.');
  if (to !== c.z) { if (to === 'command' && !ids.every(i => card(i).cmd)) return toast('Only commanders go there by dragging. Right-click for more.'); move(ids, to); }
}
/** How far along a row the cards that were dropped there go. They keep their distance from each other. */
function spotsFor(row, ids, x) {
  const b = row.getBoundingClientRect(), left = i => { const e = els[i] && els[i].isConnected && els[i].closest('.slot'); return e && !e.closest('.lane') ? e.getBoundingClientRect().left : null; }, size = i => { const e = els[i] && els[i].isConnected && els[i].closest('.slot'); return e ? e.offsetWidth : parseFloat(getComputedStyle(row).getPropertyValue('--w')) || 80; }, a = left(ids[0]), out = {};
  ids.forEach((i, k) => { const w = size(i), room = b.width - w, here = x - b.left - size(ids[0]) / 2, l = left(i), off = a != null && l != null ? l - a : k * 24; out[i] = room > 0 ? Math.max(0, Math.min(1, (here + off) / room)) : .5; }); return out;
}
document.addEventListener('pointercancel', () => { endDrag(); settle(); });
/** A dragged card that didn't go anywhere glides back. */
function settle() { const d = dropped; dropped = null; if (d) d.ids.forEach(i => { if (els[i] && els[i].isConnected) glide(els[i], d.at, 320); }); }
document.addEventListener('pointerover', e => {
  if (!G || !$('.table') || (drag && drag.on) || e.pointerType === 'touch') return;
  if (e.target.closest && e.target.closest('#cbar')) return; // still on that card
  const el = e.target.closest && e.target.closest('.card[data-i]'); hover = el && card(el.dataset.i) ? el.dataset.i : null; if (hover) preview(hover);
  bar(); zoom();
  const t = e.target.closest && e.target.closest('[data-def]'); if (t && G.defs[t.dataset.def]) preview(null, G.defs[t.dataset.def]);
});

/* ---------- menus ---------- */
document.addEventListener('contextmenu', e => {
  if (!$('.table') || e.target.closest('input, textarea')) return;
  e.preventDefault(); if (finger) return; if (drag) { endDrag(); settle(); } if (watching()) return; second(e.target, e.clientX, e.clientY);
});
/** Everything you can do with what was right-clicked, or pressed and held. */
function second(target, x, y) {
  const el = target.closest('.card[data-i]'), m = target.closest('[data-do="mana"]');
  if (m) return act({ t: 'mana', seat: me, c: m.dataset.v, d: -1, run: runOf('mana' + m.dataset.v) });
  const k = target.closest('.cdie'); if (k && el && card(el.dataset.i) && card(el.dataset.i).z === 'battlefield') return count(targets(el.dataset.i), k.dataset.k, -1);
  if (target.closest('.dlg [data-nomenu]')) return;
  if (el && card(el.dataset.i)) return cardMenu(el.dataset.i, x, y);
  if (target.closest('[data-pile="library"]')) return libraryMenu(x, y);
  const ol = target.closest('.opile'), lib = ol && $('[data-opile$=" library"]', ol); if (lib && !modalOpen() && !aiming() && st().started) return theirLibrary(parseInt(lib.dataset.opile, 10), x, y);
  if (!modalOpen()) { if (finger && compact()) tray(); else moreMenu(x, y); }
}

/* ---------- fingers: press and hold is the right-click of a phone ---------- */
let finger = false, longT = 0, longAt = 0, longFrom = null; // finger: the last thing that touched the screen was one
document.addEventListener('pointerdown', e => {
  finger = e.pointerType === 'touch'; clearTimeout(longT); longAt = 0; if (!finger || !e.isPrimary || !G || !$('.table')) return; const t = e.target, tab = t.closest('.tab_');
  if (t.closest('input, select, textarea, #menu, #aimbar, #selbar') || (t.closest('button') && !tab && !t.closest('[data-do=mana], .cdie'))) return; longFrom = { x: e.clientX, y: e.clientY };
  longT = setTimeout(() => {
    if (!$('.table') || (drag && drag.on)) return; longAt = Infinity; drag = null; if (navigator.vibrate) navigator.vibrate(12);
    if (tab) { const p = +tab.dataset.opp; if (away_(st().seats[p])) return; if (seen !== p) see(p); if (!aiming()) { $('.table').classList.add('foe_'); fit(); } return; }
    const el = t.closest('.card'), i = el && el.dataset.i, c = i && card(i), img = el && $('img', el); if (t.closest('.cdie') && !watching() && !modalOpen()) return second(t, e.clientX, e.clientY);
    if (el && (c ? !hid(c) : img)) return withPicture(c ? closeUp(i) : '<img src="' + esc(img.src) + '" alt="' + esc(img.alt) + '">', () => { if (!watching() && c) second(t, e.clientX, e.clientY); });
    if (!watching()) second(t, e.clientX, e.clientY);
  }, 430);
}, true);
document.addEventListener('pointermove', e => { if (longT && longFrom && Math.hypot(e.clientX - longFrom.x, e.clientY - longFrom.y) > 10) clearTimeout(longT); }, true);
['pointerup', 'pointercancel'].forEach(k => document.addEventListener(k, () => { clearTimeout(longT); if (longAt === Infinity) longAt = Date.now(); }, true));
document.addEventListener('click', e => { if (longAt && Date.now() - longAt < 350) { e.preventDefault(); e.stopPropagation(); } longAt = 0; }, true); // letting go isn't a tap as well
/** A card large, with what there is to know about it right now. */
function closeUp(i) { preview(i); const x = f(card(i)), said = $('#pt').textContent; return x.img ? '<img' + (sideways(def(card(i)), card(i)) ? ' class="wide"' : '') + ' src="' + esc(x.img) + '" alt="' + esc(x.name) + '">' + (said && said !== x.text ? '<p>' + esc(said.replace(x.text || '\u0000', '').trim()) + '</p>' : '') : '<div class="words_"><b>' + esc(x.name) + '</b><br>' + esc(x.type) + '<p>' + esc(said) + '</p></div>'; }
/** With a finger there's no Shift key: once something is selected, taps select more, and this bar says what to do with them. */
function selBar() {
  const old = $('#selbar'), l = [...sel].filter(i => card(i)); if (!touch() || !l.length || watching() || !$('.table')) { if (old) old.remove(); return; }
  const b = old || document.createElement('div'), bf = card(l[0]).z === 'battlefield'; b.id = 'selbar'; b.innerHTML = '<b>' + l.length + ' selected</b>' + (bf ? '<button class="go" data-s="tap">Tap or untap</button>' : '') + '<button data-s="more">More\u2026</button><button class="plain" data-s="none">Done</button>';
  b.onclick = e => { const x = e.target.closest('[data-s]'); if (!x) return; if (x.dataset.s === 'tap') turn_(l, whose(card(l[0]))); else if (x.dataset.s === 'more') return cardMenu(l[0], innerWidth / 2, 60); sel.clear(); marks(); }; if (!old) document.body.append(b);
}

/* ---------- one opponent's board at a time ---------- */
let seen = null, pinned = false, seenTurn = '', did = null, didT = 0; // pinned: you chose this board yourself, so it stays until the next turn
const lone = l => touch() && l.length > 0 && (compact() || (l.length > 1 && !opt.wall)), tabOf = p => $('.tab_[data-opp="' + p + '"] .head'), offside = p => !!$('.opp.off_[data-opp="' + p + '"]') && !!tabOf(p);
/** The name to point at instead of a card whose board isn't showing, or null when it can be seen. */
const aside = e => { const o = e && e.closest('.opp.off_'); return o ? tabOf(+o.dataset.opp) : null; }, inView = e => aside(e) || e;
function choose_(solo, alive, lines) {
  const s = st(), T = s.turn, key = T.n + '/' + T.seat, newTurn = key !== seenTurn, top = s.stack.length ? card(s.stack[s.stack.length - 1]) : null, d = deed(lines, me); if (newTurn) { pinned = false; seenTurn = key; }
  if (d && solo) { did = Object.assign(d, { until: Date.now() + 4200 }); clearTimeout(didT); didT = setTimeout(() => { did = null; const e = $('.did_'); if (e) e.remove(); document.querySelectorAll('.tab_.lately_').forEach(x => x.classList.remove('lately_')); }, 4200); }
  const was = seen, actor = star && card(star) ? card(star).c : top && top.c !== me ? top.c : d && d.p === T.seat ? d.p : null; seen = nextSeen({ seen, alive, turn: T.seat, newTurn, actor, pinned, follow: opt.follow !== false, busy: aiming() || !!drag || modalOpen() || !!atk });
  if (was !== seen || newTurn || actor != null || s.combat) $('.table').classList.remove('foe_');
}
function tabs_(solo, alive, dead) {
  const box = $('#sb'), s = st(); box.hidden = !solo; if (!solo) { box.innerHTML = ''; return; } const open = did && Date.now() < did.until;
  box.innerHTML = alive.concat(dead).map(p => { const x = s.seats[p], out = dead.includes(p), gone_ = G.live && !x.bot && !G.live.on[p]; return '<div class="tab_' + (p === seen ? ' on' : '') + (s.turn.seat === p && s.started ? ' now' : '') + (out ? ' out' : '') + (open && did.p === p ? ' lately_' : '') + '" data-opp="' + p + '" style="' + tint(p) + '"><button class="head" data-do="see" data-p="' + p + '" aria-pressed="' + (p === seen) + '" aria-label="' + esc(x.name + (out ? ', eliminated' : ', ' + x.life + ' life' + (x.kind === 'deck' ? ', ' + x.hand.length + ' in hand' : ''))) + '">' + (face(p) || '<i class="dot"></i>') + '<b class="who">' + esc(x.name) + '</b>' + (out ? '<small>out</small>' : '<span class="big" data-life="' + p + '"><output>' + esc(x.life) + '</output></span>' + (x.kind === 'deck' ? '<span class="held_"><i></i>' + x.hand.length + '</span>' : '') + (gone_ ? '<small>offline</small>' : '')) + '</button>' + (G.live ? micOf(p) : '') + '</div>'; }).join('');
  const old = $('.did_'); if (old) old.remove(); if (!open) return; const t = $('.tab_[data-opp="' + did.p + '"]', box); if (!t) return;
  const e = document.createElement('button'); e.className = 'did_'; e.dataset.do = 'see'; e.dataset.p = did.p; e.style.cssText = tint(did.p); e.innerHTML = '<b>' + esc(s.seats[did.p].name) + '</b> ' + did.text.map(x => '<span>' + esc(x) + '</span>').join(''); $('#md').append(e);
  e.style.left = Math.max(4, Math.min($('#md').clientWidth - e.offsetWidth - 4, t.offsetLeft)) + 'px'; e.style.top = t.offsetTop + t.offsetHeight + 3 + 'px'; if (shown && did.shown) e.style.animation = 'none'; did.shown = true;
}
/** While choosing a target, a tap on a name shows that board first when there's something to choose on it. */
const looksFirst = p => p !== seen && (!!$('.opp[data-opp="' + p + '"] .card.legal') || !$('.tab_[data-opp="' + p + '"] .legal'));
/** A fight hides or squeezes the other boards. While there's something to choose on one of them, they come back, and what has nothing to choose makes room. */
function seek() {
  const t = $('.table'); if (!t) return; const on = aiming() && !!$('#md.fight'), at = on ? [...document.querySelectorAll('.opp .board .card.legal, .opp .field .card.legal')].map(e => +e.closest('.opp').dataset.opp) : [], was = t.className;
  t.classList.toggle('seek', at.length > 0); t.classList.toggle('far', at.length > 0 && !$('.mine .legal')); t.classList.toggle('both', at.length > 0 && !!$('.lanes .card.legal')); if (t.className === was) return;
  if (at.length && $('.opp.off_') && !at.includes(seen)) { seen = at[0]; pinned = true; return render(); } fit();
}
/** Shows a player's board. Tapping the one that's showing opens what else you can do with that player. */
function see(p) {
  const t = $('.table'); if (away_(st().seats[p])) return st().seats[p].kind === 'deck' ? decklists(p) : undefined; if (atk && atk.g.size && foes_().includes(p)) return charge([...atk.g], p);
  if (compact() && st().combat && !t.classList.contains('seek')) { if (seen === p && t.classList.contains('scout')) return t.classList.remove('scout'); t.classList.add('scout'); if (seen === p) return fit(); }
  else if (seen === p) return (t.classList.toggle('foe_'), fit()); seen = p; pinned = true; t.classList.remove('foe_'); render(); const b = $('.opp[data-opp="' + p + '"]'); if (b) b.animate([{ opacity: .3 }, { opacity: 1 }], { duration: 180 });
}
/** What the buttons around the table do on a bigger screen. */
function tray() {
  const side = ['Game log' + (G.live ? ', chat and voice' : '') + ', sound', '', () => { $('.table').classList.add('sided'); $('#lg').scrollTop = 1e6; chatDown(); }], dmg = compact() && !!$('.piles .chips') && ['Commander damage' + (watching() ? '' : ' to you'), '', () => $('.table').classList.add('dmg_')], full = fillItem(); if (watching()) return menu(innerWidth, 44, [side, dmg, [opt.hush ? 'Turn sound on' : 'Mute all sound', '', mute], G.live && ['Who\u2019s watching\u2026', '', crowd], full, null, ['Leave', '', leaving]]);
  menu(innerWidth, 44, [side, dmg, future.length > 0 && ['Redo', '', redo], null, ['Untap everything', '', () => act({ t: 'untapAll', seat: me })], ['Library: search, scry, mill\u2026', '', () => setTimeout(() => libraryMenu(innerWidth, 44))], ['Make tokens\u2026', '', () => tokens()], ['Dice and coins\u2026', '', () => setTimeout(() => diceMenu(innerWidth, 44))], ['My counters and titles\u2026', '', () => setTimeout(() => marksMenu(me, innerWidth, 44))], null, ['Sort my hand', '', () => act({ t: 'sortHand', seat: me })], [(my().free ? '\u2713 ' : '') + 'Place my cards freely', '', () => arrange(!my().free)], (opt.heap || canHeap()) && [(opt.heap ? '\u2713 ' : '') + 'Stack tokens that are the same', '', () => { opt.heap = !opt.heap; keepOpts(); render(); }], ['Deck lists\u2026', '', () => decklists(me)], ['My table color\u2026', '', () => colors(me)], null, [opt.hush ? 'Turn sound on' : 'Mute all sound', '', mute], full, ['Settings\u2026', '', () => openSettings(() => { render(); plan(); })], ['Everything else\u2026', '', () => setTimeout(() => moreMenu(innerWidth, 44))], null, ['Quit\u2026', '', leaving]]);
}

/** Another player's library. A friend has to say yes before you see any of it. */
function theirLibrary(p, x, y) {
  const s = st().seats[p], friend = G.live && !s.bot; if (s.lost) return;
  menu(x, y, [[friend ? 'Ask to look at the top\u2026' : 'Look at the top\u2026', '', () => peekAt(p)], null, ['Exile from the top\u2026', '', () => ask('Exile how many?', 1, n => act({ t: 'mill', n: n, to: 'exile', seat: p }))], ['Mill\u2026', '', () => ask('Mill how many?', 1, n => act({ t: 'mill', n: n, seat: p }))]]);
}
function peekAt(p) {
  const s = st().seats[p], friend = G.live && !s.bot; if (!s.library.length) return toast(s.name + '\u2019s library is empty.');
  ask((friend ? 'Ask ' + s.name + ' to see' : 'Look at') + ' how many cards?', 3, n => { if (!G.live) return act({ t: 'dig', seat: me, foe: p, n: Math.min(n, 99) }); say({ k: 'delve', seat: p, n: Math.min(n, 99) }); if (friend) toast('Waiting for ' + s.name + ' to say yes.'); });
}
/** Other players who asked to see the top of your library: { p, n }, until you answer. */
export function wanted(m) {
  if (!G || !G.live || !$('.table') || watching() || !st().seats[m.p]) return; G.wants = (G.wants || []).filter(w => w.p !== m.p).concat({ p: m.p, n: m.n }); sound('alert'); wants();
}
function wants() {
  const old = $('#want'), l = (G.live && G.wants || []).filter(w => st().seats[w.p] && !st().seats[w.p].lost), key = JSON.stringify(l); if (old && old.dataset.key === key && !st().end) return; if (old) old.remove(); if (!l.length || st().end) return; const d = document.createElement('div'); d.id = 'want'; d.dataset.key = key; d.setAttribute('role', 'alertdialog'); d.setAttribute('aria-label', 'Someone asks to see your library');
  d.innerHTML = l.map(w => '<div style="' + tint(w.p) + '"><i class="back"></i><p><b>' + esc(st().seats[w.p].name) + '</b> asks to look at the top ' + (w.n === 1 ? 'card' : w.n + ' cards') + ' of your library.<small>They then choose where those cards go.</small></p><button class="go" data-w="' + w.p + '" data-y="1">Let them</button><button data-w="' + w.p + '">No</button></div>').join('');
  d.onclick = e => { const b = e.target.closest('button'); if (!b) return; G.wants = G.wants.filter(w => w.p !== +b.dataset.w); say({ k: 'grant', p: +b.dataset.w, yes: !!b.dataset.y }); wants(); }; document.body.append(d);
}
function cardMenu(i, x, y) {
  const c = card(i), ids = targets(i), s = whose(c), bf = c.z === 'battlefield', d = def(c), n = ids.length > 1 ? ' (' + ids.length + ')' : '';
  const to = (z, label, key, extra) => (c.z !== z || extra ? [label + n, key, () => move(ids, z, extra)] : false);
  if (!st().started || aiming()) return; if (c.z === 'phased') return menu(x, y, [['Phase in' + n, '', () => fade_(ids, true)]]); if (hid(c) && c.z === 'exile') return menu(x, y, [to('graveyard', 'To graveyard', 'G'), to('hand', 'To its owner\u2019s hand', 'H'), to('library', 'Bottom of library', 'K', { pos: 'bottom' }), to('battlefield', 'Onto the battlefield, face down', '', { down: true })]); const cr = ids.filter(q => card(q).z === 'battlefield' && isCreature(card(q), def(card(q))));
  menu(x, y, [
    finger && /^(battlefield|hand)$/.test(c.z) && !sel.has(i) && ['Select, then tap others', '', () => { unit(i).forEach(q => sel.add(q)); marks(); }],
    bf && unit(i).length > 1 && !unit(i).every(q => sel.has(q)) && ['Select all ' + unit(i).length, '', () => { sel.clear(); unit(i).forEach(q => sel.add(q)); marks(); }],
    bf && isHuman(st().seats[c.c]) && [/: [^\n"]*(\b(connives|explores)\b|[Dd]raws? [^.\n]*cards?, then discards? )/.test(f(c).text || '') ? 'Abilities and targets\u2026' : 'Target\u2026', 'Q', () => abilityMenu(i)],
    shared() && bf && !c.down && !(c.tapped && usesOf(d) && usesOf(d).tap) && isHuman(st().seats[c.c]) && usesOf(d) && [cap([usesOf(d).cost.replace(/[{}]/g, ''), usesOf(d).sac ? 'sacrifice' : 'tap'].filter(Boolean).join(', ')) + ': ' + usesOf(d).says, '', () => useLand(i)],
    shared() && c.z === 'hand' && cycling(d) && ['Cycle (' + cycling(d).replace(/[{}]/g, '') + ')', '', () => act({ t: 'cycle', id: i, seat: c.o })],
    ...(bf && canTurn(i) ? others(i).map(p => ['Attack ' + (p === me ? 'you' : st().seats[p].name) + ' instead', '', () => turnTo(unit(i), p)]) : []),
    bf && ['Sacrifice', '', () => act({ t: 'sac', ids: ids, seat: c.c })],
    bf && isHuman(st().seats[c.c]) && !c.down && own(d, c).length > 0 && ['Trigger' + (own(d, c).length > 1 ? '\u2026' : ''), '', () => byHand(i)],
    bf && isHuman(st().seats[c.c]) && st().turn.seat === c.c && nextLevel(d, c) && ['Level up to ' + nextLevel(d, c).n + ' (' + nextLevel(d, c).cost.replace(/[{}]/g, '') + ')', '', () => levelUp(i)],
    ...(bf && !c.down && isRoom(d) ? doors(d).flatMap((q, k) => (openSides(c) & (1 << k) ? [['Lock ' + q.name, '', () => act({ t: 'unlock', hand: true, id: i, side: k, seat: c.c })]] : [isHuman(st().seats[c.c]) && ['Unlock ' + q.name + ' (' + q.cost.replace(/[{}]/g, '') + ')', '', () => unlock(i, k)], ['Unlock ' + q.name + ' without paying', '', () => act({ t: 'unlock', hand: true, id: i, side: k, seat: c.c })]])) : []),
    bf && [c.tapped ? 'Untap' + n : 'Tap' + n, 'T', () => turn_(ids, s, !c.tapped)],
    !bf && c.z !== 'stack' && (c.z !== 'exile' || c.o === me || mayPlay(c, me)) && [rowOf(f(c)) === 2 ? 'Play' : shared() && c.z === 'graveyard' && reuse(d) ? reuse(d).how + ' (' + [reuse(d).cost.replace(/[{}]/g, ''), reuse(d).toss && 'discard a card', reuse(d).sac && 'sacrifice a creature'].filter(Boolean).join(', ') + ')' : 'Cast', '', () => play(i)],
    !bf && c.z !== 'stack' && d.faces && ['Play ' + d.faces[1].name, '', () => play(i, 1)],
    !bf && c.z !== 'stack' && isPermanent(f(c)) && ['Put onto the battlefield' + n, 'B', () => move(ids, 'battlefield')],
    !bf && c.z !== 'stack' && ['Put onto the battlefield tapped' + n, '', () => move(ids, 'battlefield', { tapped: true })],
    !bf && c.z !== 'stack' && ['Play face down', 'V', () => move(ids, 'battlefield', { down: true })],
    c.z === 'graveyard' && holds(st(), c, me) && rises(d) && [cap(rises(d).how) + ' (' + rises(d).cost.replace(/[{}]/g, '') + ')', '', () => { closeModal(); act({ t: 'rise', ids: [i], seat: whose(c) }); }],
    bf && c.c === me && !c.down && ways(d).filter(w => w.copy).map(w => ['Cast a copy of ' + w.label.slice(5), '', () => play(i)])[0],
    bf && isHuman(st().seats[c.c]) && asksKind(d, c) && ['Creature type\u2026', '', () => typeOf_(i)],
    c.z === 'stack' && !G.live && ['Resolve', 'Space', () => act({ t: 'resolve', id: i, seat: s })],
    null,
    bf && ['Add a ' + mainKind(c) + ' counter' + n, '+', () => count(ids, mainKind(c), 1)], bf && ['Remove a ' + mainKind(c) + ' counter' + n, '\u2212', () => count(ids, mainKind(c), -1)], bf && ['Counters\u2026', 'O', () => counters(ids)], bf && ['Change power/toughness\u2026', '', () => modPt(ids)], bf && isCreature(c, d) && ['Deal damage to it\u2026', '', () => ask('How much damage?', 3, v => act({ t: 'hurt', ids: ids, n: v, seat: me }))],
    bf && cr.length > 0 && null, bf && cr.length > 0 && ['Goad' + (cr.length > 1 ? ' (' + cr.length + ')' : ''), 'J', () => goad(cr)], bf && cr.length > 0 && ['Must attack\u2026', '', () => mustAttack(cr)], cr.some(q => card(q).must) && ['No longer has to attack', '', () => act({ t: 'must', off: true, ids: cr, seat: me })],
    null,
    bf && (c.att ? ['Detach', 'A', () => act({ t: 'detach', ids: ids, seat: s })] : ['Attach to\u2026', 'A', () => startAim(i)]), d.faces && bf && ['Turn over' + n, 'F', () => act({ t: 'flip', ids: ids, seat: s })], bf && [(c.down ? 'Turn face up' : 'Turn face down') + n, 'V', () => act({ t: 'down', ids: ids, seat: s })],
    (bf || c.z === 'stack') && ['Copy' + n, 'X', () => act({ t: 'copy', ids: ids, seat: s })], bf && [c.frozen ? 'Untaps normally' : 'Doesn\u2019t untap' + n, '', () => act({ t: 'freeze', ids: ids, seat: s })], bf && ['Phase out' + n, '', () => fade_(ids)],
    bf && st().seats.filter(q => q.kind === 'deck' && !q.lost).length > 1 && ['Give control\u2026', '', () => give(ids)],
    null,
    to('hand', 'To hand', 'H'), to('graveyard', bf ? 'To graveyard' : c.z === 'hand' ? 'Discard' : 'To graveyard', 'G'), to('exile', 'Exile', 'E'), c.z !== 'exile' && ['Exile face down' + n, '', () => move(ids, 'exile', { down: true, by: me })], c.z === 'exile' && ['Turn ' + (c.down ? 'face up' : 'face down'), '', () => act({ t: 'down', ids: ids, seat: s, by: me })], to('library', 'Top of library', 'L', { pos: 0 }), to('library', 'Bottom of library', 'K', { pos: 'bottom' }), ['Into library, from the top\u2026', '', () => ask('How many cards from the top?', 2, v => move(ids, 'library', { pos: Math.max(0, v - 1) }))],
    (c.cmd || d.type && /Legendary/.test(d.type)) && to('command', 'To command zone', 'C'),
    c.cmd && null, c.cmd && ['Commander tax +2', '', () => act({ t: 'tax', id: i, d: 1, seat: c.o, run: runOf('tax' + i) })], c.cmd && ['Commander tax \u22122', '', () => act({ t: 'tax', id: i, d: -1, seat: c.o, run: runOf('tax' + i) })]
  ].filter(q => q !== false && q !== undefined && q !== ''));
}
const count = (ids, name, d) => act({ t: 'counter', ids: ids, name: name, d: d, seat: whose(card(ids[0])), run: runOf('counter' + name + ids) });
/** Tapping things one after another is one line in the log. Undo still goes back one at a time. */
const turn_ = (ids, p, val) => act(Object.assign({ t: 'tap', ids, seat: p, line: runOf('tap' + p) }, val == null ? {} : { val }));
/** Phases cards out, or back in. */
const fade_ = (ids, back) => { ids = ids.filter(i => card(i) && card(i).z === (back ? 'phased' : 'battlefield')); if (ids.length) act(Object.assign({ t: 'phaseout', ids, seat: whose(card(ids[0])) }, back ? { in: true } : {})); sel.clear(); marks(); };
/** When a card that's phased out returns. */
const backWhen = c => { const h = c.out && st().cards[c.out.with ? (st().cards[c.out.with] || {}).out && st().cards[c.out.with].out.hold : c.out.hold]; return h ? 'until ' + f(h).name + ' leaves' : 'until ' + (c.c === me ? 'your' : st().seats[c.c].name + '\u2019s') + ' next turn'; };
function startAim(i) { closeMenu(); aim = i; render(); toast('Click the card to attach it to. Esc to stop.'); }
function give(ids) { const c = card(ids[0]); const m = modal('<h2>Give control to</h2><div class="row">' + st().seats.map((q, p) => (q.kind === 'deck' && !q.lost && p !== c.c ? '<button data-do="to" data-p="' + p + '">' + esc(q.name) + '</button>' : '')).join('') + '</div>', { to: b => { closeModal(); act({ t: 'control', ids: ids, to: +b.dataset.p }); } }); return m; }
function libraryMenu(x, y) {
  menu(x, y, [['Draw', 'D', () => act({ t: 'draw', seat: me })], ['Draw several\u2026', '', () => ask('Draw how many?', 7, n => act({ t: 'draw', n: n, seat: me }))], null, ['Look at the top\u2026', 'Y', () => look()], ['Scry\u2026', '', () => look('scry')], ['Surveil\u2026', '', () => look('surveil')], ['Search', '/', () => view(me, 'library')], ['Shuffle', 'S', () => act({ t: 'shuffle', seat: me })], null,
    ['Mill\u2026', 'M', mill], ['Exile from the top\u2026', '', () => ask('Exile how many?', 1, n => act({ t: 'mill', n: n, to: 'exile', seat: me }))], ['Exile face down from the top\u2026', '', () => ask('Exile how many?', 1, n => act({ t: 'mill', n: n, to: 'exile', down: true, by: me, seat: me }))], ['Put the top card onto the battlefield', '', () => { if (blind()) return act({ t: 'mill', n: 1, to: 'battlefield', seat: me }); const i = my().library[0]; if (i) act({ t: 'move', ids: [i], to: 'battlefield', seat: me }); }]]);
}
const mill = () => ask('Mill how many?', 1, n => act({ t: 'mill', n: n, seat: me }));
function moreMenu(x, y) {
  const flip = k => () => { opt[k] = !opt[k]; keepOpts(); if (k === 'auto') { plan(); return toast(opt.auto ? 'The game carries on when you can\u2019t respond.' : 'You get the longer time even when you can\u2019t respond.'); } if (k === 'ends') { plan(); return toast(opt.ends ? 'You\u2019re asked before a turn ends when you could still do something.' : 'Turns end without asking you.'); } if (k === 'mine') { plan(); return toast(opt.mine ? 'Opponents only stop for things that affect you.' : 'Opponents stop for you on every spell and attack.'); } toast(k === 'stackAll' ? (opt[k] ? 'Every spell now waits on the stack.' : 'Permanents now resolve right away.') : k === 'manualDraw' ? (opt[k] ? 'Every turn now waits for you to draw.' : 'After turn one, cards are drawn for you.') : opt[k] ? 'Turns now stop at upkeep.' : 'Turns no longer stop at upkeep.'); };
  menu(x, y, [['Untap everything', 'U', () => act({ t: 'untapAll', seat: me })], [(my().free ? '\u2713 ' : '') + 'Place my cards freely', '', () => arrange(!my().free)], ['Make tokens\u2026', 'W', tokens], ['Find any card\u2026', '', () => tokens(true)], ['Make a player sacrifice\u2026', '', () => makeSac()], my().battlefield.length > 0 && ['Phase out everything I control', '', () => fade_(my().battlefield.slice())], (my().phased || []).length > 0 && ['Phase everything back in', '', () => fade_(my().phased.slice(), true)], ['Pause at a step\u2026', '', stopsBox], ['Deck lists\u2026', '', () => decklists(me)], st().seats.some((q, p) => p !== me && creaturesOf(p).length) && ['Goad all opponents\u2019 creatures', '', () => goad(st().seats.flatMap((q, p) => (p === me ? [] : creaturesOf(p))))], ['Add a counter to yourself\u2026', '', () => askText('Counter name', 'Energy', n => act({ t: 'seatCounter', name: n, d: 1, seat: me }))], null,
    ['Roll a d20', 'R', () => roll(20)], ['Roll a d6', '', () => roll(6)], ['Roll another die\u2026', '', () => ask('How many sides?', 12, roll)], ['Flip a coin', '', () => roll(2)], null,
    [(opt.stackAll ? '\u2713 ' : '') + 'Use the stack for every spell', '', flip('stackAll')], [(opt.stopAtUpkeep ? '\u2713 ' : '') + 'Stop at my upkeep each turn', '', flip('stopAtUpkeep')], shared() ? [(opt.sharedAuto ? '' : '\u2713 ') + 'Draw by hand every turn', '', () => { opt.sharedAuto = !opt.sharedAuto; keepOpts(); plan(); toast(opt.sharedAuto ? 'With a shared deck, cards are now drawn for you after turn one.' : 'Every turn now waits for you to draw.'); }] : [(opt.manualDraw ? '\u2713 ' : '') + 'Draw by hand every turn', '', flip('manualDraw')], ...(G.live ? [[(opt.auto ? '\u2713 ' : '') + 'Skip when I can\u2019t respond', '', flip('auto')], [(opt.ends ? '\u2713 ' : '') + 'Ask me before each turn ends', '', flip('ends')], null, [G.live.open.includes(me) ? 'Hide my hand again' : 'Show everyone my hand', '', showHand], [(opt.peek ? '\u2713 ' : '') + 'Let people watching see my hand', '', () => peek(!opt.peek)], ['Who\u2019s watching\u2026', '', crowd]] : []), ...(st().seats.some(x => x.bot) ? [[(opt.mine ? '\u2713 ' : '') + 'Only stop me for things that affect me', '', flip('mine')], [(opt.auto ? '\u2713 ' : '') + 'Skip when I can\u2019t respond', '', flip('auto')], ...['slow', 'normal', 'fast'].map((n, k) => [(opt.pace === k ? '\u2713 ' : '') + 'Opponents play at ' + n + ' speed', '', () => { opt.pace = k; keepOpts(); plan(); }])] : []), null, ['Settings\u2026', '', () => openSettings(() => { render(); plan(); })], !G.live && ['Restart this game\u2026', '', restart], ['Quit\u2026', '', leaving], ['Keyboard shortcuts', '?', help]]);
}
function roll(n) {
  if (n < 2) return; act({ t: 'roll', sides: n, seat: me }); if (!G.live) rolled(n, st().log[st().log.length - 1].text, me);
}
function rolled(n, said, p) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) { sound('count'); return toast(said); }
  const v = +said.split(': ')[1]; sound(n === 2 ? 'coin' : 'dice'); if (n >= 20 && (v === n || v === 1)) sound(v === 1 ? 'worst' : 'best', 1250);
  throwDie(n, n === 2 ? (/heads/.test(said) ? 1 : 2) : +said.split(': ')[1], $('#mn').getBoundingClientRect(), mat(p)[2]);
}
function diceMenu(x, y) { menu(x, y, [['Roll a d20', 'R', () => roll(20)], ['Roll a d6', '', () => roll(6)], ['Roll a d4', '', () => roll(4)], ['Roll a d8', '', () => roll(8)], ['Roll another die\u2026', '', () => ask('How many sides?', 12, roll)], null, ['Flip a coin', '', () => roll(2)]]); }

/* ---------- dialogs ---------- */
function ask(q, v, fn) { const m = modal('<h2>' + esc(q) + '</h2><form><input type="number" min="1" max="999" value="' + v + '" autofocus></form><div class="row"><button class="go" data-do="ok">OK</button><button data-do="close">Cancel</button></div>', { ok }); const inp = $('input', m); inp.select(); function ok() { const n = Math.floor(+inp.value); closeModal(); if (n > 0) fn(n); } $('form', m).onsubmit = e => { e.preventDefault(); ok(); }; }
function askText(q, v, fn) { const m = modal('<h2>' + esc(q) + '</h2><form><input value="' + esc(v) + '" maxlength="24" autofocus></form><div class="row"><button class="go" data-do="ok">OK</button><button data-do="close">Cancel</button></div>', { ok }); const inp = $('input', m); inp.select(); function ok() { const n = inp.value.trim(); closeModal(); if (n) fn(n); } $('form', m).onsubmit = e => { e.preventDefault(); ok(); }; }
/** The counter a card most likely wants. */
/** Which cards make this one bigger or smaller: "Rancor +2/+0, Glorious Anthem +1/+1". */
const plusFrom = c => swelled(st(), G.defs, c).map(x => x.name + ' ' + [x.p, x.q].map(v => (v < 0 ? '\u2212' : '+') + Math.abs(v)).join('/')).join(', ');
/** The keywords a card has from other cards, and as a tag on it. */
const extra = c => { const d = def(c); return [...new Set((c.got || []).concat(c.lent || []))].filter(w => c.down || c.hush || !has(Object.assign({}, c, { got: null, lent: null, counters: {} }), d, w)).map(w => (w === 'unblockable' ? 'can\u2019t be blocked' : w)); };
const keysOn = c => { const l = extra(c); return l.slice(0, l.length > 3 ? 2 : 3).concat(l.length > 3 ? (l.length - 2) + ' more' : []).map(w => '<span class="kind got" title="' + esc('Gains ' + l.join(', ')) + '">' + esc(cap(w)) + '</span>').join('') + (c.hush ? '<span class="kind">No abilities</span>' : ''); };
const mainKind = c => { const t = String(f(c).type || ''), own = Object.keys(c.counters); return c.down || (/Creature/.test(t) && !/Planeswalker/.test(t)) ? '+1/+1' : /Planeswalker/.test(t) ? 'loyalty' : /Saga/.test(t) ? 'lore' : /\bClass\b/.test(t) ? 'level' : /Battle/.test(t) ? 'defense' : own[0] || 'charge'; };
let barT = 0;
/** Plus and minus buttons on the card you're pointing at. */
function bar() {
  clearTimeout(barT); const old = $('#cbar'), i = hover, el = i && els[i]; if (old && old.dataset.i === i && el && el.isConnected && !drag) return;
  if (old) old.remove(); if (!i || drag || aim || aiming() || modalOpen() || !$('#menu').hidden || !el || !el.isConnected || !card(i) || card(i).z !== 'battlefield') return;
  barT = setTimeout(() => {
    if (hover !== i || drag || aiming() || modalOpen() || !$('#menu').hidden || !card(i) || !el.isConnected || $('#cbar')) return; const r = el.getBoundingClientRect(), b = document.createElement('div'), k = mainKind(card(i)), bt = (v, t, s) => '<button data-v="' + v + '" title="' + esc(t) + '" aria-label="' + esc(t) + '">' + s + '</button>';
    b.id = 'cbar'; b.dataset.i = i; b.innerHTML = bt(-1, 'Remove a ' + k + ' counter', '\u2212') + bt(0, 'Every kind of counter (O)', esc(k)) + bt(1, 'Add a ' + k + ' counter', '+'); document.body.append(b);
    b.style.left = Math.max(4, Math.min(innerWidth - b.offsetWidth - 4, r.left + r.width / 2 - b.offsetWidth / 2)) + 'px'; b.style.top = Math.max(4, r.top - b.offsetHeight + 9) + 'px';
    b.onclick = e => { const v = e.target.closest('button'); if (!v || !card(i)) return; if (+v.dataset.v) return count(targets(i), k, +v.dataset.v); b.remove(); counters(targets(i)); };
    b.onpointerleave = e => { const to = e.relatedTarget && e.relatedTarget.closest && e.relatedTarget.closest('.card[data-i]'); if (!to || to.dataset.i !== i) b.remove(); };
  }, 180);
}
let zoomT = 0, zKey = false;
/** The card under the pointer, large, beside where it is. */
function zoom() {
  clearTimeout(zoomT); const old = $('#bigcard'), i = hover, c = i && card(i), el = document.querySelector('#modal .card[data-i="' + i + '"]') || els[i], on = c && el && el.isConnected && !hid(c) && !(drag && drag.on) && $('#menu').hidden && (zKey || opt.zoom === 2), x = c && f(c);
  if (!on || !x.img) { if (old) old.remove(); return; } if (old && old.dataset.i === i) return; if (old) old.remove();
  zoomT = setTimeout(() => {
    if (hover !== i || !el.isConnected) return; const r = el.getBoundingClientRect(), H = Math.min(innerHeight * .82, 936), W = H / 1.394, z = document.createElement('img'), right = r.left + r.width / 2 < innerWidth / 2;
    z.id = 'bigcard'; z.alt = ''; z.dataset.i = i; z.src = x.img; if (H * devicePixelRatio > 720) { const l = new Image(); l.onload = () => { z.src = l.src; }; l.src = x.img.replace('/normal/', '/large/'); }
    if (sideways(def(c), c)) { const w2 = Math.min(H, innerWidth * .5), h2 = w2 / 1.394, vx = Math.max(8, Math.min(innerWidth - w2 - 8, right ? r.right + 14 : r.left - w2 - 14)), vy = Math.max(8, Math.min(innerHeight - h2 - 8, r.top + r.height / 2 - h2 / 2)); z.className = 'wide'; z.style.cssText = 'height:' + w2 + 'px;width:' + h2 + 'px;left:' + (vx + (w2 - h2) / 2) + 'px;top:' + (vy - (w2 - h2) / 2) + 'px'; return document.body.append(z); }
    z.style.cssText = 'height:' + H + 'px;width:' + W + 'px;top:' + Math.max(8, Math.min(innerHeight - H - 8, r.top + r.height / 2 - H / 2)) + 'px;left:' + Math.max(8, Math.min(innerWidth - W - 8, right ? Math.max(r.right, r.left + r.width / 2 + 75) + 14 : Math.min(r.left, r.left + r.width / 2 - 75) - W - 14)) + 'px'; document.body.append(z);
  }, zKey ? 0 : 280);
}
document.addEventListener('keyup', e => { if (e.key.toLowerCase() === 'z' && zKey) { zKey = false; zoom(); } });
addEventListener('blur', () => { zKey = false; const z = $('#bigcard'); if (z) z.remove(); });
document.addEventListener('pointerleave', () => { hover = null; if ($('.table')) { bar(); zoom(); } });
function counters(ids) {
  const draw = () => { const have = card(ids[0]) ? card(ids[0]).counters : {}; return [...new Set(Object.keys(have).concat(mainKind(card(ids[0])), COUNTERS))].map(n => '<div class="kind' + (have[n] ? ' has' : '') + '">' + counterDie(n, have[n] || 0) + num(n, have[n] || 0, 'data-do="c" data-n="' + esc(n) + '" data-v="-1"', 'data-do="c" data-n="' + esc(n) + '" data-v="1"') + '</div>').join(''); };
  redo_ = () => { const l = $('#cl'); if (l && card(ids[0])) l.innerHTML = draw(); };
  const m = modal('<h2>Counters</h2><div id="cl" class="kinds">' + draw() + '</div><div class="row"><input id="cn" placeholder="Another kind" maxlength="24" style="flex:1;width:auto"><button data-do="new">Add</button></div><button class="go" data-do="close">Done</button>', { c: b => { count(ids, b.dataset.n, +b.dataset.v); $('#cl', m).innerHTML = draw(); const again = [...m.querySelectorAll('[data-n]')].find(x => x.dataset.n === b.dataset.n && x.dataset.v === b.dataset.v); if (again) again.focus(); }, new: () => { const n = $('#cn', m).value.trim(); if (n) { count(ids, n, 1); $('#cl', m).innerHTML = draw(); $('#cn', m).value = ''; } } });
}
function modPt(ids) { const s = whose(card(ids[0])); const m = modal('<h2>Change power/toughness</h2><p class="soft">For effects like \u201cgets +3/+3\u201d. Remove it when it wears off. Bonuses from cards on the battlefield are added on their own.</p><div class="row"><label style="flex:1">Power<input id="mp" type="number" value="1" autofocus></label><label style="flex:1">Toughness<input id="mq" type="number" value="1"></label></div><div class="row"><button class="go" data-do="ok">Apply</button><button data-do="clr">Remove changes</button><button data-do="close">Cancel</button></div>', { ok: () => { const a = +$('#mp', m).value || 0, b = +$('#mq', m).value || 0; closeModal(); act({ t: 'mod', ids: ids, p: a, q: b, seat: s }); }, clr: () => { closeModal(); act({ t: 'clearMod', ids: ids, seat: s }); } }); }
/** Every card in a zone, live: it follows moves made from here. The library is listed by name, so its order stays unknown. */
function view(p, z) {
  if (z !== 'library') return showZone(p, z); if (watching()) return toast('Only players can search a library.'); lift('search', 0, false, () => showZone(p, z));
}
function showZone(p, z) {
  const lib = z === 'library';
  const m = modal('<h2></h2><input id="vq" placeholder="Filter by name, type or text" autofocus autocomplete="off"><div class="grid"></div>' + (watching() ? '' : '<p class="soft">Right-click a card, or point at it and press a key: <kbd>H</kbd> hand, <kbd>B</kbd> battlefield, <kbd>G</kbd> graveyard, <kbd>E</kbd> exile.</p>') + '<div class="row">' + (lib ? '<button class="go" data-do="shuf">Shuffle and close</button>' : '') + '<button data-do="close">Close</button></div>', { shuf: () => { closeModal(); act({ t: 'shuffle', seat: p }); } }, { onclose: () => { viewer = null; if (lib) looking(''); } });
  m.style.width = '1000px'; if (!common(st(), z)) $('.grid', m).style.cssText = tint(p); const q = $('#vq', m);
  viewer = () => {
    const w = q.value.toLowerCase(); let l = st().seats[p][z].filter(i => card(i)); $('h2', m).textContent = (common(st(), z) ? 'Shared ' : st().seats[p].name + '\u2019s ') + ZONE_NAMES[z] + ' (' + l.length + ')';
    if (lib) l.sort((a, b) => String(def(card(a)).name).localeCompare(def(card(b)).name)); else l.reverse();
    if (w) l = l.filter(i => { if (hid(card(i))) return false; const d = def(card(i)); return (d.name + ' ' + d.type + ' ' + d.text).toLowerCase().includes(w); });
    $('.grid', m).replaceChildren(...l.map(i => cardEl(i, true)));
  };
  q.oninput = viewer; viewer();
}
/** as: 'scry' or 'surveil', or nothing for any other look at the top cards. n: how many, when that's known. */
function look(as, n) {
  const kinds = { scry: [['top', 'Keep on top'], ['bottom', 'Bottom']], surveil: [['top', 'Keep on top'], ['graveyard', 'Graveyard']] }[as] || [['top', 'Keep on top'], ['bottom', 'Bottom'], ['hand', 'Hand'], ['graveyard', 'Graveyard'], ['exile', 'Exile'], ['battlefield', 'Battlefield']], rest = as === 'surveil' ? 'graveyard' : 'bottom', go = f => (n ? f(n) : ask(as ? cap(as) + ' how many?' : 'Look at how many cards?', 1, f));
  go(want => {
    const n = Math.min(want, my().library.length); if (!n) return toast(shared() ? 'The library is empty.' : 'Your library is empty.'); lift(as || 'look', n, false, () => { const ids = my().library.slice(0, n), to = {}; ids.forEach(i => { to[i] = 'top'; });
    const m = modal('<h2>' + (as ? cap(as) + ' ' + ids.length : shared() ? 'Top of the library' : 'Top of your library') + '</h2><p class="soft">The first card is on top. Use the arrows to change the order.</p><div class="grid" data-nomenu></div><div class="row"><button class="go" data-do="ok">Done</button><button data-do="bot">' + (as === 'surveil' ? 'Rest into the graveyard' : 'Rest on the bottom') + '</button></div>', {
      l: b => swap(+b.dataset.k, -1), r: b => swap(+b.dataset.k, 1), bot: () => { ids.forEach(i => { if (to[i] === 'top') to[i] = rest; }); draw(); },
      ok: () => { const a = Object.assign({ t: 'arrange', n: ids.length, seat: me }, as ? { as: as } : {}); ids.forEach(i => { (a[to[i]] = a[to[i]] || []).push(i); }); closeModal(); act(a); }
    }, { stay: true, onclose: () => looking('') });
    const swap = (k, d) => { if (ids[k + d]) { [ids[k], ids[k + d]] = [ids[k + d], ids[k]]; draw(); } };
    const draw = () => { $('.grid', m).replaceChildren(...ids.map((i, k) => { const w = document.createElement('div'); w.className = 'look'; w.append(cardEl(i, true)); w.insertAdjacentHTML('beforeend', '<select aria-label="Where it goes">' + kinds.map(o => '<option value="' + o[0] + '"' + (to[i] === o[0] ? ' selected' : '') + '>' + o[1] + '</option>').join('') + '</select><div class="row"><button data-do="l" data-k="' + k + '" aria-label="Move earlier">\u2190</button><button data-do="r" data-k="' + k + '" aria-label="Move later">\u2192</button></div>'); $('select', w).onchange = e => { to[i] = e.target.value; }; return w; })); };
    draw(); });
  });
}
/** Opens the token maker on the tokens one card makes. */
const makeFor = d => tokens(false, (G.defs[d] || {}).tokens);
function tokens(any, only, to) {
  any = any === true; to = to == null ? me : to; const everyone = st().seats.map((x, p) => p).filter(p => st().seats[p].kind === 'deck' && !st().seats[p].lost), own = ((only || []).filter(i => G.defs[i]).length ? only : G.toks[me] || []).map(i => G.defs[i]).filter(Boolean); let list = own;
  const m = modal('<h2>' + (any ? 'Find any card' : 'Make tokens') + '</h2><form class="row"><input id="tq" placeholder="' + (any ? 'Search all of Magic' : 'Search every token, such as soldier or treasure') + '" autofocus autocomplete="off" style="flex:1;width:auto"><button>Search</button><label class="row" style="width:130px;flex-wrap:nowrap">How many<input id="tn" type="number" min="1" max="100" value="1" style="margin:0"></label></form>' + (everyone.length > 1 ? '<label class="row tfor">Who gets it<select id="tw">' + everyone.map(p => '<option value="' + p + '"' + (p === to ? ' selected' : '') + '>' + esc(p === me ? 'You' : st().seats[p].name) + '</option>').join('') + '<option value="all">Every player</option><option value="foes">Each of your opponents</option></select></label>' : '') + (any ? '' : '<div class="row marks_">' + Object.keys(MARKS).map(k => '<button data-do="mark_" data-n="' + k + '" style="--hu:' + MARKS[k].hue + '">' + icon(k) + esc(k === 'ring' ? 'The Ring tempts' : markName(k)) + '</button>').join('') + '</div>') + '<div class="grid" data-nomenu></div><p class="soft" id="ts"></p><div class="row"><label class="tick"><input type="checkbox" id="tt"> Tapped</label><button data-do="close">Close</button></div>', {
    mark_: b => { const k = b.dataset.n, l = /^(crown|lead)$/.test(k) ? gets().slice(0, 1) : gets(), n = /^(crown|lead|ring)$/.test(k) ? 1 : many(); closeModal(); act(l.map(p => giving(k, p, n))); },
    mk: b => { const d = list[+b.dataset.k], n = many(), tapped = $('#tt', m).checked, l = gets(); G.defs[d.id] = d; act(l.map(p => ({ t: 'token', def: d.id, n, tapped, seat: p }))); closeModal(); } });
  const many = () => Math.max(1, Math.floor(+$('#tn', m).value) || 1), gets = () => { const v = $('#tw', m) ? $('#tw', m).value : String(me); return v === 'all' ? everyone : v === 'foes' ? everyone.filter(p => p !== me) : [+v]; };
  m.style.width = '900px';
  const draw = t => { $('.grid', m).innerHTML = list.map((d, k) => '<button class="card" style="padding:0;border:0" data-do="mk" data-k="' + k + '" data-def="' + esc(d.id) + '" aria-label="' + esc(d.name) + '">' + (d.img ? '<img src="' + esc(d.img) + '" alt="' + esc(d.name) + '">' : esc(d.name)) + '</button>').join(''); $('#ts', m).textContent = t; };
  draw(any ? '' : own.length ? 'Tokens your deck makes. Click one to make it.' : 'No known tokens for this deck. Search for one.');
  $('form', m).onsubmit = async e => { e.preventDefault(); const q = $('#tq', m).value.trim(); if (!q) { list = any ? [] : own; return draw(''); } $('#ts', m).textContent = 'Searching\u2026'; try { list = await searchCards(q, !any); draw(list.length ? 'Click one to make it.' : 'Nothing found.'); } catch (err) { $('#ts', m).textContent = 'The search didn\u2019t work. ' + err.message; } };
}
/** One roll decides who goes first, seen by everyone at the table, before the opening hands. */
function rollFirst(then) {
  const s = st(), l = s.seats.map((x, p) => p).filter(p => s.seats[p].kind === 'deck'); clearTimeout(rollT); if (!s.rolled || l.length < 2 || s.seats.some(x => x.mulls || x.spared || (x.kept && x.kind === 'deck' && !x.bot))) return then(); // already under way
  const game = G, wait = 3200, first = s.turn.seat; thrown = Date.now() + wait; throwFirst(l.map(p => ({ text: s.seats[p].name.length > 26 ? s.seats[p].name.slice(0, 25) + '\u2026' : s.seats[p].name, color: mat(p)[2] })), l.indexOf(first), G.live && first === me ? 'You go first' : s.seats[first].name + ' goes first', $('#md').getBoundingClientRect()); sound('dice', 60); sound('turn', 1250);
  rollT = setTimeout(() => { if (G === game && $('.table') && !st().started) then(); }, wait);
}
/** Opening hands: keep, or mulligan and put cards back (London mulligan; the first one is free in Commander with more than two players or on your own). */
function opening() {
  if (G.live && st().seats[me].kept) return; const p = G.live ? me : st().seats.findIndex((s, k) => s.kind === 'deck' && !s.kept); if (p < 0) return; focus(p);
  const S = my(), free = st().format === 'commander' && st().seats.length !== 2 ? 1 : 0, owe = Math.min(7, Math.max(0, S.mulls - free)), back = new Set();
  const m = modal('<h2>' + (!G.lesson && st().seats.filter(x => x.kind === 'deck').length > 1 ? esc(S.name) + ': o' : 'O') + 'pening hand</h2><p class="soft">' + (freeHand(st(), p, G.defs) ? 'With fewer than two lands or two spells, a mulligan is free. Everyone sees how many lands you had. ' : '') + (owe ? 'If you keep, click ' + owe + (owe === 1 ? ' card' : ' cards') + ' to put on the bottom first.' : S.mulls || S.spared ? 'That mulligan was free, so you keep all seven.' : G.lesson ? 'These are the seven cards you start with.' : 'Keep these seven, or shuffle them back for a new hand.') + (st().seats.filter(x => x.kind === 'deck').length > 1 ? ' ' + ((G.live || G.lesson) && st().turn.seat === me ? 'You go' : esc(st().seats[st().turn.seat].name) + ' goes') + ' first.' : '') + '</p><div class="grid hands"></div><div class="row"><button class="go" data-do="keep">Keep</button>' + (G.lesson ? '' : '<button data-do="mull">Mulligan</button>') + '<button class="plain" data-do="out">' + (G.live ? 'Leave' : 'Back to decks') + '</button></div>', {
    keep: () => { closeModal(); act({ t: 'keep', seat: p, ids: [...back], stopAtUpkeep: true, manualDraw: byHand_() }); if (G.live) return; if (st().started) focus(st().turn.seat); else opening(); plan(); }, mull: () => { closeModal(); act({ t: 'mulligan', seat: p }); if (!G.live) opening(); }, out: () => { if (G.live) return leaving(); closeModal(); leave(); }
  }, { stay: true });
  const go = $('[data-do=keep]', m), upd = () => { go.disabled = back.size !== owe; }; upd();
  S.hand.forEach(i => { const e = cardEl(i, true); delete e.dataset.i; e.tabIndex = 0; e.onmouseenter = () => preview(i); e.onclick = () => { if (!owe) return; if (back.has(i)) back.delete(i); else if (back.size < owe) back.add(i); e.classList.toggle('sel', back.has(i)); upd(); }; e.onkeydown = ev => { if (ev.key === 'Enter') e.onclick(); }; $('.grid', m).append(e); });
}
function restart() {
  modal('<h2>Restart this game?</h2><p class="soft">Every deck is shuffled again and you get new opening hands.</p><div class="row"><button class="go" data-do="ok">Restart</button><button data-do="close">Cancel</button></div>', { ok: () => { closeModal(); again(); } });
}
function again() {
  const s = st(), able = s.seats.map((x, p) => p).filter(p => s.seats[p].kind === 'deck'), first = Object.values(s.cards).filter(c => !c.token), seed = crypto.getRandomValues(new Int32Array(1))[0];
  const start = G.start || { seats: s.seats.map((x, p) => ({ name: x.name, kind: x.kind, deck: { commanders: first.filter(c => c.o === p && c.cmd).map(c => c.d), main: first.filter(c => (s.shared || c.o === p) && !c.cmd).map(c => c.d) } })), opts: { format: s.format, life: s.startLife, skipFirstDraw: s.skipFirstDraw } };
  openTable({ state: newGame(start.seats, Object.assign({}, start.opts, start.opts.rolled ? { first: able[crypto.getRandomValues(new Uint32Array(1))[0] % able.length] } : {}, { seed: seed })), defs: G.defs, toks: G.toks, mats: G.mats, start: G.start, lesson: G.lesson }, leave);
}
function help() {
  const k = [['D', 'Draw'], ['Space', 'Pass, resolve, confirm combat, or go to the next phase'], ['N', 'Next turn'], ['P', 'Next phase'], ['Shift+Space', 'Fast-forward: pass until your next turn'], ['U', 'Untap everything'], ['S', 'Shuffle'], ['Y', 'Look at the top cards'], ['/', 'Search your library'], ['M', 'Mill'], ['W', 'Make tokens'], ['R', 'Roll a d20'], ...(G.live ? [['I', 'Mute or unmute your mic'], ['Enter', 'Chat']] : []), ['Ctrl Z', 'Undo'], ['Ctrl Y', 'Redo'], ['Esc', 'Clear selection'],
    ['T', 'Tap or untap'], ['H', 'To hand'], ['B', 'To battlefield'], ['G', 'To graveyard'], ['E', 'Exile'], ['L', 'Top of library'], ['K', 'Bottom of library'], ['C', 'To command zone'], ['+ \u2212', 'Counters (loyalty on planeswalkers)'], ['O', 'Every kind of counter'], ['Z', 'Hold to enlarge a card'], ['A', 'Attach or detach'], ['F', 'Turn over'], ['V', 'Face down'], ['X', 'Copy'], ['Q', 'Use an ability on a target'], ['J', 'Goad']];
  modal('<h2>Keyboard shortcuts</h2><p class="soft">From T on, they act on the card you\u2019re pointing at, or on all selected cards. Drag a box, or Shift-click, to select.</p><div class="keys">' + k.map(x => '<div><span>' + esc(x[1]) + '</span><kbd>' + esc(x[0]) + '</kbd></div>').join('') + '</div><button class="go" data-do="close">Close</button>');
}

/* ---------- keys ---------- */
document.addEventListener('keydown', e => {
  if (!$('.table')) { if (e.key === 'Escape' && modalOpen() && !modalStays()) closeModal(); return; }
  if (aiming() && $('#menu').hidden) { if (e.key === 'Escape') { e.preventDefault(); return skipTargets(); } if (e.key === 'Enter' && !e.target.matches('button')) { const b = $('#modal .go') || $('#aimbar [data-aim=next]'); if (b && !b.disabled) b.click(); return; } if (!/^z$/i.test(e.key) || e.ctrlKey || e.metaKey) { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') cancelAim(); return; } }
  if (e.key === 'Escape') { closeMenu(); if (modalOpen()) { if (!modalStays()) closeModal(); return; } aim = null; pick = null; sel.clear(); if (atk && atk.g.size) { atk.g.clear(); toast(''); } return render(); }
  // while a dialog is open only the card keys work, and only when you aren't typing
  if (e.target.matches('textarea, select') || (e.target.matches('input') && !(viewer && hover && e.target.value === '' && /^[hbge]$/i.test(e.key)))) return;
  const key = e.key.toLowerCase();
  if (e.ctrlKey || e.metaKey) { if (modalOpen()) return; if (key === 'z') { e.preventDefault(); if (e.shiftKey) redo(); else undo(); } if (key === 'y') { e.preventDefault(); redo(); } return; }
  if (key === 'z' && !e.altKey && opt.zoom) { if (!zKey) { zKey = true; zoom(); } return; }
  if (G.live && key === 'enter' && !modalOpen() && !e.target.matches('button')) { e.preventDefault(); return chatNow(); } if (watching()) return;
  if (e.altKey || !st().started) return;
  const c = hover && card(hover), ids = c ? targets(hover) : [...sel], on = ids.length && card(ids[0]), s = on && whose(on), bf = on && on.z === 'battlefield';
  const cardKeys = on && { h: () => move(ids, 'hand'), g: () => move(ids, 'graveyard'), e: () => move(ids, 'exile'), b: () => on.z !== 'battlefield' && move(ids, 'battlefield'), l: () => move(ids, 'library', { pos: 0 }), k: () => move(ids, 'library', { pos: 'bottom' }), c: () => move(ids, 'command'),
    t: () => bf && turn_(ids, s), '+': () => bf && count(ids, mainKind(on), 1), '=': () => bf && count(ids, mainKind(on), 1), '-': () => bf && count(ids, mainKind(on), -1), o: () => bf && counters(ids), a: () => bf && (on.att ? act({ t: 'detach', ids: ids, seat: s }) : startAim(ids[0])),
    f: () => bf && act({ t: 'flip', ids: ids, seat: s }), v: () => (bf ? act({ t: 'down', ids: ids, seat: s }) : move(ids, 'battlefield', { down: true })), x: () => (bf || on.z === 'stack') && act({ t: 'copy', ids: ids, seat: s }), j: () => { const l = ids.filter(q => card(q).z === 'battlefield' && isCreature(card(q), def(card(q)))); if (l.length) goad(l); }, q: () => bf && isHuman(st().seats[on.c]) && abilityMenu(ids[0]) };
  if (cardKeys && cardKeys[key] && (!modalOpen() || (viewer && /^[hbgelk]$/.test(key)))) { e.preventDefault(); return cardKeys[key](); }
  if (modalOpen()) return;
  const keys = { d: drawOne, n: nextTurn, p: nextPhase, u: () => act({ t: 'untapAll', seat: me }), s: () => act({ t: 'shuffle', seat: me }), y: () => look(), '/': () => view(me, 'library'), m: mill, w: () => tokens(), r: () => roll(20), '?': help, ' ': () => { if (e.repeat || Date.now() < calm) return; if (e.shiftKey) return fast(); held = false; const again_ = Date.now() - Math.max(spaceAt, actAt) < 700; spaceAt = Date.now(); if (pending().length) { if ($('#trg') && Date.now() - shownAt > 700) doTrigger(pending()[0]); } // not the Space meant for the spell before it
    else if (G.live) { if (asked_() || (G.live.later && !again_)) agree(); else if (st().combat && $('[data-do=damage]')) strike(); else if (!st().combat && !st().stack.length) passTurn(again_); } else if (coming && coming.ask) allow(); else if (st().stack.length) act({ t: 'resolve', seat: me }); else if (st().combat) { if (st().combat.step === 'damage') strike(); } else passTurn(again_); } };
  if (keys[key] && !(key === ' ' && e.target.matches('button'))) { e.preventDefault(); keys[key](); }
});
