// The game itself, with no screen code: a plain state object, and reduce(state, action) which returns the next one.
// Everything (even shuffles) comes from the state, so the same actions always give the same game. That is what will let
// simulated opponents and live games send actions instead of touching the screen.
// Card details ("defs", from Scryfall) live outside the state; the state only holds their ids.

export const PHASES = [['untap', 'Untap'], ['upkeep', 'Upkeep'], ['draw', 'Draw'], ['main1', 'Main 1'], ['combat', 'Combat'], ['main2', 'Main 2'], ['end', 'End']];
export const PILES = ['library', 'hand', 'graveyard', 'exile', 'command'];
export const ZONE_NAMES = { library: 'library', hand: 'hand', battlefield: 'battlefield', graveyard: 'graveyard', exile: 'exile', command: 'command zone', stack: 'stack' };
export const FORMATS = { commander: { name: 'Commander', life: 40 }, sixty: { name: '60-card', life: 20 }, limited: { name: 'Limited', life: 20 } };

const face = (def, c) => (def && def.faces && def.faces[(c && c.face) || 0]) || def || {};
export const faceOf = face;
export const isHuman = x => !!x && x.kind === 'deck' && !x.bot;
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
function shuffle(s, a) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd(s) * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } }
function log(s, p, text) { s.log.push({ n: s.turn.n, p: p, text: text }); if (s.log.length > 400) s.log.shift(); }

/* ---------- reading cards ---------- */
/** Keywords printed on their own on a card ("Flying, vigilance"), and a few phrases that matter in combat. */
const KW = new Map();
export function has(c, def, word) {
  if (c.down) return false;
  const t = face(def, c).text || ''; let k = KW.get(t);
  if (!k) { k = new Set(); t.replace(/\([^)]*\)/g, '').split('\n').forEach(l => l.split(/[,;]/).forEach(x => k.add(x.trim().toLowerCase()))); if (/can(\u2019|')t be blocked\.?(\s|$)/i.test(t)) k.add('unblockable'); KW.set(t, k); }
  return k.has(word);
}
const lead = t => { const m = String(t).match(/[+-]?\d+/g); return m ? m.reduce((a, b) => a + +b, 0) : 0; };
export function stats(c, def) { const x = ptOf(c, def); return x ? { p: Math.max(0, lead(x.p)), q: lead(x.q) } : { p: 0, q: 0 }; }
export const isCreature = (c, def) => c.down || /Creature/.test(String(face(def, c).type || '').split(' // ')[0]);
export const isLand = (c, def) => !c.down && rowOf(face(def, c)) === 2;
export const canBlock = (b, bd, a, ad) => !b.tapped && !has(a, ad, 'unblockable') && (!has(a, ad, 'flying') || has(b, bd, 'flying') || has(b, bd, 'reach'));

/* ---------- combat ---------- */
/** What the combat on the table would do: damage to each seat, life gained, commander damage, and which creatures die. */
export function combatResult(s, defs) {
  const out = { life: {}, gain: {}, cmd: [], dies: [] }, cb = s.combat; if (!cb) return out;
  const D = c => defs[c.d] || {}, info = {};
  const get = i => info[i] || (info[i] = (c => Object.assign(stats(c, D(c)), { c: c, hurt: c.dmg || 0, dead: false, k: w => has(c, D(c), w) }))(s.cards[i]));
  const add = (o, k, n) => { if (n) o[k] = (o[k] || 0) + n; };
  const hit = (x, y, n) => { if (n <= 0) return; y.hurt += n; if (x.k('deathtouch')) y.doom = true; if (x.k('lifelink')) add(out.gain, x.c.c, n); };
  const turn1 = x => x.k('first strike') || x.k('double strike'), turn2 = x => !x.k('first strike') || x.k('double strike');
  [turn1, turn2].forEach(now => {
    const blows = [];
    cb.atk.forEach(a => {
      const x = get(a.id), bl = a.by.map(get); if (x.dead) return;
      const live = bl.filter(b => !b.dead);
      if (now(x)) {
        let left = x.p;
        live.forEach((b, k) => { const need = Math.max(0, x.k('deathtouch') ? 1 : b.q - b.hurt), n = k === live.length - 1 && !x.k('trample') ? left : Math.min(left, need); blows.push([x, b, n]); left -= n; });
        if (left > 0 && (!a.by.length || x.k('trample'))) { add(out.life, a.to, left); if (x.k('lifelink')) add(out.gain, x.c.c, left); if (x.c.cmd) out.cmd.push({ to: a.to, from: a.id, n: left }); }
      }
      live.forEach(b => { if (now(b)) blows.push([b, x, b.p]); });
    });
    blows.forEach(b => hit(...b));
    Object.values(info).forEach(x => { if (!x.dead && (x.hurt >= x.q || x.doom) && !(x.k('indestructible') && x.q > 0)) { x.dead = true; out.dies.push(x.c.i); } });
  });
  return out;
}

/**
 * seats: [{ name, kind: 'deck' | 'life', deck: { commanders: [defId], main: [defId] } }]. A 'life' seat has no cards: just totals to attack.
 * A seat with bot: { aggro, inter } is played by bot.js; its deck lists which cards are lands, for a fair opening hand.
 * opts: { format, life, seed, skipFirstDraw, first }
 */
export function newGame(seats, opts) {
  const s = { v: 1, rng: (opts.seed || 1) | 0, format: opts.format || 'commander', startLife: +opts.life || 40, skipFirstDraw: !!opts.skipFirstDraw,
    seats: [], cards: {}, stack: [], nextId: 1, log: [], turn: { n: 0, seat: 0, phase: 'main1', drew: false }, started: false };
  seats.forEach((x, p) => {
    const seat = { name: x.name, kind: x.kind, life: s.startLife, counters: {}, cmd: {}, tax: {}, mana: {}, mulls: 0, kept: x.kind !== 'deck' || !!x.bot, lost: false, battlefield: [] };
    if (x.bot) seat.bot = x.bot;
    PILES.forEach(z => { seat[z] = []; });
    s.seats.push(seat);
    if (x.kind !== 'deck') return;
    (x.deck.commanders || []).forEach(d => { const c = make(s, d, p, 'command'); c.cmd = true; seat.command.push(c.i); });
    x.deck.main.forEach(d => { seat.library.push(make(s, d, p, 'library').i); });
    shuffle(s, seat.library);
    take(s, p, 7);
    // an opponent takes its own mulligans: up to five tries for two to five lands
    for (let k = 0; x.bot && k < 5; k++) { const n = seat.hand.filter(i => x.deck.lands.includes(s.cards[i].d)).length; if (n >= 2 && n <= 5) break; seat.hand.splice(0).forEach(i => { s.cards[i].z = 'library'; seat.library.push(i); }); shuffle(s, seat.library); take(s, p, 7); }
  });
  s.turn.seat = opts.first != null && s.seats[opts.first].kind === 'deck' ? opts.first : Math.max(0, s.seats.findIndex(x => x.kind === 'deck'));
  return s;
}
function make(s, def, owner, z) {
  const c = { i: 'c' + s.nextId++, d: def, o: owner, c: owner, z: z, tapped: false, face: 0, down: false, counters: {}, mod: [0, 0], att: null, row: null, token: false, cmd: false };
  s.cards[c.i] = c; return c;
}
function take(s, p, n) {
  const seat = s.seats[p], got = seat.library.splice(0, n);
  got.forEach(i => { s.cards[i].z = 'hand'; seat.hand.push(i); });
  return got.length;
}
const listOf = (s, c) => (c.z === 'stack' ? s.stack : s.seats[c.z === 'battlefield' ? c.c : c.o][c.z]);
/** Takes a card off wherever it is, forgetting what only matters there (tapped, counters, attachments). */
function lift(s, c) {
  if (s.combat) { s.combat.atk = s.combat.atk.filter(x => x.id !== c.i); s.combat.atk.forEach(x => { x.by = x.by.filter(i => i !== c.i); }); }
  const l = listOf(s, c), at = l.indexOf(c.i);
  if (at !== -1) l.splice(at, 1);
  if (c.z === 'battlefield') Object.values(s.cards).forEach(x => { if (x.att === c.i) x.att = null; });
}
function clean(c) { Object.assign(c, { tapped: false, counters: {}, mod: [0, 0], att: null, row: null, down: false, face: 0, c: c.o, frozen: false, dmg: 0, tgt: null }); }
function put(s, c, to, a) {
  const from = c.z;
  lift(s, c);
  if (to !== 'battlefield' || from !== 'battlefield') {
    const keepFace = from === 'stack' && to === 'battlefield' ? c.face : 0, keepCtl = from === 'stack' && to === 'battlefield' ? c.c : c.o;
    clean(c); c.face = keepFace; c.c = keepCtl;
  }
  // tokens and copies stop existing anywhere but the battlefield (or the stack)
  if (c.token && to !== 'battlefield' && to !== 'stack') { delete s.cards[c.i]; return; }
  if (to === 'battlefield') {
    if (from !== 'battlefield') c.since = s.clock;
    if (a.seat != null) c.c = a.seat;
    if (a.face != null) c.face = a.face;
    if (a.tapped) c.tapped = true;
    if (a.down) c.down = true;
    if (a.row != null) c.row = a.row;
  }
  c.z = to;
  const l = listOf(s, c);
  if (to === 'library') { if (a.pos === 'bottom') l.push(c.i); else l.splice(Math.max(0, +a.pos || 0), 0, c.i); }
  else if (a.before && l.indexOf(a.before) !== -1) l.splice(l.indexOf(a.before), 0, c.i);
  else l.push(c.i);
}
function startTurn(s, a) {
  const seat = s.seats[s.turn.seat];
  s.seats.forEach(x => { x.mana = {}; });
  seat.battlefield.forEach(i => { if (!s.cards[i].frozen) s.cards[i].tapped = false; });
  Object.values(s.cards).forEach(c => { if (c.dmg) c.dmg = 0; });
  s.clock = (s.clock || 0) + 1; s.combat = null;
  Object.assign(s.turn, { drew: false, phase: 'upkeep', land: false, fought: false, acted: {} });
  log(s, s.turn.seat, 'Turn ' + s.turn.n + ': ' + seat.name);
  if (!a.stopAtUpkeep) { s.turn.phase = 'draw'; if (drawStep(s, a.manualDraw)) s.turn.phase = 'main1'; }
}
/** The turn's draw. On turn one (or always, with manual) it waits for the player to draw. Returns true once it's dealt with. */
function drawStep(s, manual) {
  if (s.turn.drew) return true;
  if (s.skipFirstDraw && s.turn.n === 1 && s.turn.seat === s.first) { s.turn.drew = true; log(s, s.turn.seat, 'No draw: going first'); return true; }
  if (manual || s.turn.n === 1) return false;
  s.turn.drew = true; drawCards(s, s.turn.seat, 1); return true;
}
/** True while the turn's draw is waiting for the player. */
export const drawWaiting = s => s.started && s.turn.phase === 'draw' && !s.turn.drew;
function drawCards(s, p, n) {
  const got = take(s, p, n);
  if (got) log(s, p, 'Drew ' + got + (got === 1 ? ' card' : ' cards'));
  if (got < n) log(s, p, 'Tried to draw from an empty library');
}
/** Destroyed, exiled or killed in combat. An opponent's commander goes back to its command zone. */
function perish(s, c, to) { put(s, c, c.cmd && s.seats[c.o].bot ? 'command' : to || 'graveyard', {}); }
const sturdy = (c, defs) => has(c, defs[c.d], 'indestructible');
function wound(s, c, n, defs, to) { c.dmg = (c.dmg || 0) + n; const q = stats(c, defs[c.d]).q; if (c.dmg >= q && !sturdy(c, defs)) { perish(s, c, to); return true; } return false; }
/** What an opponent's spell does. Only its own simple cards have an fx; players apply their cards themselves. */
function effect(s, c, fx, defs, nm) {
  const t = c.tgt && s.cards[c.tgt], gone = !t || (fx.k === 'counter' ? t.z !== 'stack' : t.z !== 'battlefield');
  const all = () => s.seats.flatMap(x => x.battlefield).map(i => s.cards[i]).filter(x => isCreature(x, defs[x.d]));
  if (fx.k === 'wipe') { const l = all().filter(x => (fx.n ? wound(s, x, fx.n, defs, fx.to) : !sturdy(x, defs) && (perish(s, x), true))); return log(s, c.c, nm(c) + ': ' + l.length + (l.length === 1 ? ' creature is' : ' creatures are') + ' gone'); }
  if (gone) return log(s, c.c, nm(c) + ' does nothing: its target is gone');
  const n = nm(t);
  if (fx.k === 'counter') { perish(s, t); return log(s, c.c, n + ' was countered'); }
  if (fx.k === 'bounce') { put(s, t, 'hand', {}); return log(s, c.c, n + ' went back to hand'); }
  if (fx.k === 'dmg') { const dead = wound(s, t, fx.n, defs); return log(s, c.c, nm(c) + ' dealt ' + fx.n + ' to ' + n + (dead ? ', which died' : '')); }
  if (fx.k === 'exile') { const o = s.seats[t.c], g = fx.gain ? stats(t, defs[t.d]).p : 0; perish(s, t, 'exile'); o.life += g; return log(s, c.c, n + ' was exiled' + (g ? ', and ' + o.name + ' gained ' + g : '')); }
  if (sturdy(t, defs)) return log(s, c.c, n + ' is indestructible');
  perish(s, t); log(s, c.c, n + ' was destroyed');
}
/** Tidying after every action: combat with nobody left in it, and opponents who have lost. */
function settle(s) {
  if (s.combat && !s.combat.atk.length) { s.combat = null; s.turn.phase = 'main2'; }
  s.seats.forEach((x, p) => {
    if (x.lost || isHuman(x) || !(x.life <= 0 || (x.counters.Poison || 0) >= 10 || Object.values(x.cmd).some(v => v >= 21))) return;
    x.lost = true; log(s, p, x.name + ' is out of the game');
    if (s.combat) { s.combat.atk = s.combat.atk.filter(a => a.to !== p); if (!s.combat.atk.length) { s.combat = null; s.turn.phase = 'main2'; } }
    Object.values(s.cards).forEach(c => { if (c.o === p) { lift(s, c); delete s.cards[c.i]; } else if (c.c === p && c.z === 'battlefield') { lift(s, c); c.c = c.o; s.seats[c.o].battlefield.push(c.i); } });
  });
  return s;
}
/** The next state. defs is only read, for names and card types. Unknown or impossible actions change nothing. */
export function reduce(state, a, defs) {
  const s = structuredClone(state);
  const p = a.seat != null ? a.seat : s.turn.seat, seat = s.seats[p];
  const cards = (a.ids || (a.id ? [a.id] : [])).map(i => s.cards[i]).filter(Boolean);
  const nm = c => (c.down ? 'a face-down card' : face(defs[c.d], c).name || 'a card');
  const names = l => (l.length > 3 ? l.length + ' cards' : l.map(nm).join(', '));
  if (!seat) return state;
  switch (a.t) {
    case 'draw': {
      const forTurn = drawWaiting(s) && p === s.turn.seat;
      drawCards(s, p, a.n || 1); if (forTurn) { s.turn.drew = true; s.turn.phase = 'main1'; } break;
    }
    case 'shuffle': shuffle(s, seat.library); log(s, p, 'Shuffled'); break;
    case 'mulligan':
      if (seat.kept) return state;
      seat.mulls++;
      seat.hand.splice(0).forEach(i => { s.cards[i].z = 'library'; seat.library.push(i); });
      shuffle(s, seat.library); take(s, p, 7); log(s, p, 'Mulligan ' + seat.mulls); break;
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
      const secret = hidden(from) && hidden(a.to), what = secret ? (cards.length === 1 ? 'a card' : cards.length + ' cards') : names(cards);
      cards.forEach(c => put(s, c, a.to, a)); if (a.land) s.turn.land = true;
      if (from !== a.to) log(s, p, what + ': ' + ZONE_NAMES[from] + ' to ' + (a.to === 'library' ? (a.pos === 'bottom' ? 'bottom' : a.pos ? 'position ' + (+a.pos + 1) : 'top') + ' of library' : ZONE_NAMES[a.to]));
      break;
    }
    // casting: tax is counted for a commander, and it waits on the stack until it's resolved
    case 'cast': {
      const c = cards[0]; if (!c || c.z === 'stack' || c.z === 'battlefield') return state;
      const fromCmd = c.z === 'command' && c.cmd, tax = (seat.tax[c.i] || 0) * 2, from = c.z;
      put(s, c, 'stack', a); c.c = p; c.face = a.face || 0; if (a.down) c.down = true;
      if (a.tgt) c.tgt = a.tgt;
      if (a.pay) seat.battlefield.map(i => s.cards[i]).filter(x => !x.tapped && isLand(x, defs[x.d])).slice(0, a.pay).forEach(x => { x.tapped = true; });
      if (p !== s.turn.seat) (s.turn.acted = s.turn.acted || {})[p] = (s.turn.acted[p] || 0) + 1;
      if (fromCmd) seat.tax[c.i] = (seat.tax[c.i] || 0) + 1;
      log(s, p, 'Cast ' + nm(c) + (c.tgt && s.cards[c.tgt] ? ' on ' + nm(s.cards[c.tgt]) : '') + (fromCmd && tax ? ' (tax ' + tax + ')' : '') + (from === 'hand' || from === 'command' ? '' : ' from ' + ZONE_NAMES[from])); break;
    }
    case 'resolve': {
      const c = cards[0] || s.cards[s.stack[s.stack.length - 1]]; if (!c || c.z !== 'stack') return state;
      const fx = (defs[c.d] || {}).fx;
      if (fx) { effect(s, c, fx, defs, nm); if (s.cards[c.i]) put(s, c, 'graveyard', {}); break; }
      const perm = c.down || isPermanent(face(defs[c.d], c)), n = nm(c), down = c.down;
      put(s, c, perm ? 'battlefield' : 'graveyard', { down: down }); log(s, c.c, n + ' resolved'); break;
    }
    case 'tap': {
      const l = cards.filter(c => c.z === 'battlefield'); if (!l.length) return state;
      const v = a.val != null ? a.val : !l.every(c => c.tapped); l.forEach(c => { c.tapped = v; });
      log(s, p, (v ? 'Tapped ' : 'Untapped ') + names(l)); break;
    }
    case 'untapAll': seat.battlefield.forEach(i => { s.cards[i].tapped = false; }); log(s, p, 'Untapped everything'); break;
    case 'freeze': cards.forEach(c => { c.frozen = !c.frozen; }); break;
    case 'order': { // drag within the battlefield: a new row or a new place in it
      const c = cards[0]; if (!c || c.z !== 'battlefield') return state;
      cards.forEach(x => { if (a.row != null) x.row = a.row; x.att = null; const l = listOf(s, x); l.splice(l.indexOf(x.i), 1); const at = a.before ? l.indexOf(a.before) : -1; if (at === -1) l.push(x.i); else l.splice(at, 0, x.i); });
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
      s.turn.phase = a.to; if (a.to === 'draw') drawStep(s, a.manualDraw); break;
    case 'nextTurn': {
      if (!s.started) return state;
      let n = s.turn.seat;
      for (let k = 0; k < s.seats.length; k++) { n = (n + 1) % s.seats.length; if (n === s.first) s.turn.n++; if (s.seats[n].kind === 'deck' && !s.seats[n].lost) break; }
      s.turn.seat = n; startTurn(s, a); break;
    }
    case 'life': seat.life += a.d; log(s, p, 'Life ' + (a.d > 0 ? '+' : '') + a.d + ' (' + seat.life + ')'); break;
    case 'cmdDamage': { // commander damage also costs that much life
      const v = Math.max(0, (seat.cmd[a.from] || 0) + a.d), d = v - (seat.cmd[a.from] || 0); if (!d) return state;
      seat.cmd[a.from] = v; seat.life -= d; log(s, p, 'Commander damage ' + v + ' from ' + (s.cards[a.from] ? nm(s.cards[a.from]) : 'a commander') + ' (life ' + seat.life + ')'); break;
    }
    case 'seatCounter': { const v = Math.max(0, (seat.counters[a.name] || 0) + a.d); if (v) seat.counters[a.name] = v; else delete seat.counters[a.name]; log(s, p, a.name + ': ' + v); break; }
    case 'tax': seat.tax[a.id] = Math.max(0, (seat.tax[a.id] || 0) + a.d); break;
    case 'mana': { const v = Math.max(0, (seat.mana[a.c] || 0) + a.d); if (v) seat.mana[a.c] = v; else delete seat.mana[a.c]; break; }
    case 'counter':
      if (!cards.length) return state;
      cards.forEach(c => { const v = Math.max(0, (c.counters[a.name] || 0) + a.d); if (v) c.counters[a.name] = v; else delete c.counters[a.name]; });
      log(s, p, (a.d > 0 ? '+' : '') + a.d + ' ' + a.name + ' on ' + names(cards)); break;
    case 'mod': cards.forEach(c => { c.mod = [c.mod[0] + (a.p || 0), c.mod[1] + (a.q || 0)]; }); break;
    case 'clearMod': cards.forEach(c => { c.mod = [0, 0]; }); break;
    case 'flip': cards.forEach(c => { const d = defs[c.d]; if (d && d.faces) { c.face = c.face ? 0 : 1; c.row = null; } }); log(s, p, 'Turned over ' + names(cards)); break;
    case 'down': cards.forEach(c => { c.down = !c.down; }); break;
    case 'attach': {
      const c = cards[0], h = s.cards[a.to]; if (!c || !h || c === h || h.z !== 'battlefield' || c.z !== 'battlefield') return state;
      const root = h.att || h.i; if (root === c.i) return state;
      c.att = root; Object.values(s.cards).forEach(x => { if (x.att === c.i) x.att = root; });
      log(s, p, 'Attached ' + nm(c) + ' to ' + nm(s.cards[root])); break;
    }
    case 'detach': cards.forEach(c => { c.att = null; }); break;
    case 'control': cards.forEach(c => { if (c.z !== 'battlefield' || c.c === a.to || !s.seats[a.to]) return; lift(s, c); c.c = a.to; c.since = s.clock; c.att = null; s.seats[a.to].battlefield.push(c.i); }); log(s, a.to, 'Took control of ' + names(cards)); break;
    case 'token': { const n = Math.min(100, Math.max(1, a.n || 1)); for (let k = 0; k < n; k++) { const c = make(s, a.def, p, 'battlefield'); c.token = true; c.since = s.clock; c.tapped = !!a.tapped; seat.battlefield.push(c.i); }
      log(s, p, 'Made ' + n + ' ' + ((defs[a.def] || {}).name || 'token')); break; }
    case 'copy': cards.forEach(o => { const z = o.z === 'stack' ? 'stack' : 'battlefield', c = make(s, o.d, p, z); c.token = true; c.since = s.clock; c.face = o.face; (z === 'stack' ? s.stack : seat.battlefield).push(c.i); }); log(s, p, 'Copied ' + names(cards)); break;
    case 'mill': { const l = seat.library.slice(0, a.n || 1).map(i => s.cards[i]); l.forEach(c => put(s, c, a.to || 'graveyard', {})); log(s, p, (a.to === 'exile' ? 'Exiled from the top: ' : 'Milled ') + names(l)); break; }
    // after looking at the top cards: where each one went. top is in the order they'll be drawn.
    case 'arrange': {
      const go = (ids, to, pos) => (ids || []).map(i => s.cards[i]).filter(c => c && c.o === p && c.z === 'library').forEach(c => put(s, c, to, { pos: pos }));
      go((a.top || []).slice().reverse(), 'library', 0); go(a.bottom, 'library', 'bottom');
      ['hand', 'graveyard', 'exile', 'battlefield'].forEach(z => go(a[z], z));
      log(s, p, 'Looked at the top ' + a.n + ': ' + ['top', 'bottom', 'hand', 'graveyard', 'exile', 'battlefield'].filter(z => (a[z] || []).length).map(z => a[z].length + ' ' + z).join(', ')); break;
    }
    /* combat: attackers are declared, then blockers, then damage happens all at once */
    case 'attack': {
      const l = (a.list || []).filter(x => s.cards[x.id] && s.cards[x.id].z === 'battlefield' && s.cards[x.id].c === p && s.seats[x.to] && x.to !== p); if (!l.length || s.combat) return state;
      s.turn.phase = 'combat'; s.turn.fought = true; s.combat = { seat: p, step: 'declare', atk: l.map(x => ({ id: x.id, to: x.to, by: [] })) };
      l.forEach(x => { const c = s.cards[x.id]; if (!has(c, defs[c.d], 'vigilance')) c.tapped = true; });
      [...new Set(l.map(x => x.to))].forEach(to => log(s, p, 'Attacked ' + s.seats[to].name + ' with ' + names(l.filter(x => x.to === to).map(x => s.cards[x.id])))); break;
    }
    case 'block': { // on: the attacker to block, or nothing to stop blocking
      const c = cards[0], cb = s.combat; if (!cb || !c || c.z !== 'battlefield' || c.c === cb.seat) return state;
      cb.atk.forEach(x => { x.by = x.by.filter(i => i !== c.i); }); const at = a.on && cb.atk.find(x => x.id === a.on); if (at && at.to === c.c) at.by.push(c.i); break;
    }
    case 'blocked': if (!s.combat) return state; s.combat.step = 'damage'; break;
    case 'damage': { // over: { seat: n } replaces the damage worked out for a seat
      if (!s.combat) return state;
      const r = combatResult(s, defs), by = s.combat.seat, life = Object.assign({}, r.life, a.over);
      Object.keys(life).forEach(k => { if (life[k]) { s.seats[k].life -= life[k]; log(s, +k, 'Took ' + life[k] + ' in combat (life ' + s.seats[k].life + ')'); } });
      Object.keys(r.gain).forEach(k => { s.seats[k].life += r.gain[k]; log(s, +k, 'Gained ' + r.gain[k]); });
      r.cmd.forEach(x => { const o = s.seats[x.to].cmd; o[x.from] = (o[x.from] || 0) + (a.over && a.over[x.to] != null ? Math.min(x.n, a.over[x.to]) : x.n); });
      const l = r.dies.map(i => s.cards[i]); if (l.length) log(s, by, 'Died in combat: ' + l.map(nm).join(', '));
      s.combat = null; l.forEach(c => perish(s, c)); s.turn.phase = 'main2'; break;
    }
    case 'endCombat': s.combat = null; s.turn.fought = true; s.turn.phase = 'main2'; break;
    case 'hurt': cards.filter(c => c.z === 'battlefield').forEach(c => { const n = nm(c); log(s, p, a.n + ' damage to ' + n + (wound(s, c, a.n, defs) ? ', which died' : '')); }); break;
    case 'discard': for (let k = 0; k < (a.n || 1) && seat.hand.length; k++) { const c = s.cards[seat.hand[Math.floor(rnd(s) * seat.hand.length)]]; log(s, p, 'Discarded ' + nm(c)); put(s, c, 'graveyard', {}); } break;
    case 'roll': log(s, p, a.sides === 2 ? 'Coin: ' + (rnd(s) < .5 ? 'heads' : 'tails') : 'd' + a.sides + ': ' + (1 + Math.floor(rnd(s) * a.sides))); break;
    default: return state;
  }
  return settle(s);
}
/** Power and toughness as they stand, with counters and temporary changes, or null when the card has none. */
export function ptOf(c, def) {
  const f = c.down ? { p: '2', q: '2' } : face(def, c);
  const n = (c.counters['+1/+1'] || 0) - (c.counters['-1/-1'] || 0);
  if (f.p == null) return null;
  const add = (v, d) => (/^-?\d+$/.test(v) ? String(+v + d) : d ? v + (d > 0 ? '+' : '') + d : v);
  return { p: add(f.p, n + c.mod[0]), q: add(f.q, n + c.mod[1]), changed: !!(n || c.mod[0] || c.mod[1]) };
}
