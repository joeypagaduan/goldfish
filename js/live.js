// Playing with friends: the Tables tab, the table's lobby, and keeping everyone connected. The host's browser runs the game (room.js).
import { $, esc, toast, modal, closeModal, avatar } from './ui.js';
import { newRoom, openRoom, MAX } from './room.js';
import { cloud } from './account.js';
import * as P from './people.js';
import { clean } from './stats.js';
import { chatNew, chatAt, chatOff, chatHeard, chatBox, chatDown, chatSeat } from './chat.js';
import { opt, optionChanged } from './settings.js';
import { listen, dial } from './net.js';
import { getKv, setKv } from './decks.js';
import { open } from './library.js';
import { FORMATS } from './engine.js';
import { temper, temperPick } from './icons.js';
import { openTable, receive, lookers, closeTable, putAway, listHeard, wanted, burnt } from './table.js';
import { startInvites, invite, invitesNow, lookToInvite } from './invites.js';
import { voiceAt, voiceOff, voiceBack, voiceHeard, voiceBox, micOf } from './voice.js';
import { setScene } from './music.js';
import { play as sound } from './sound.js';
import { APP_VERSION, APP_URL } from './config.js';
import { messageOk } from './guard.js';
import { touch, fingers } from './touch.js';

const app = $('#app'), SIGNS = 'abcdefghjkmnpqrstuvwxyz23456789';
const pick = n => { const top = 4294967296 - (4294967296 % n), a = new Uint32Array(1); do crypto.getRandomValues(a); while (a[0] >= top); return a[0] % n; }, word = n => Array.from({ length: n }, () => SIGNS[pick(SIGNS.length)]).join('');
/** This browser's seat at a table: { code, token, host }. It's what lets you come back. */
const mine = () => JSON.parse(localStorage.getItem('gf_live') || 'null'), keep = v => (v ? localStorage.setItem('gf_live', JSON.stringify(v)) : localStorage.removeItem('gf_live'));
const myName = P.myName, who = () => { const c = cloud(); return { photo: P.myPhoto(), uid: c ? c.uid : '' }; };
export const codeIn = t => { const m = String(t || '').trim().toLowerCase().match(/(?:room=)?([a-z0-9]{8})$/); return m ? m[1] : ''; };
/** The table an invite link points at. */
export const invited = () => (/room=/.test(location.hash) ? codeIn(location.hash) : '');
export const seated = () => mine();
const linkTo = code => (/^(localhost|127\.)/.test(location.hostname) ? location.origin + location.pathname : APP_URL) + '#room=' + code;

let L = null, home = null, library = null, show = null; // L: the table this browser is at
/** back(tab): fetches everything again and shows a tab. decks(): [{ name, decks }], everything there is to play. go(tab): shows a tab right away. */
export function setUp(back, decks, go) { home = back; library = decks; show = go; startInvites({ at: seatHere, leaving: leavingFor, join: accept }); }
/** Before the game starts, a table is one of the tabs, so you can do other things while you wait. Once it starts, it takes the whole screen. */
export const atTable = () => !!L, atGame = () => !!L && !!L.G;
const elsewhere = () => !!L && !L.G && !$('main.tab-tables') && !$('#coach'), toTable = () => { putAway(); show('tables'); };

/* ---------- the tab ---------- */
export function tablesTab() {
  if (L) return tableView(); const m = mine(), code = invited();
  return (m ? '<div class="resume"><div><b>' + (m.host ? 'Your table is still set up' : 'You have a seat at a table') + '</b><div class="soft">Code ' + esc(m.code) + '. Your cards are where you left them.</div></div><div class="row"><button class="go" data-do="rejoin">' + (m.host ? 'Open it again' : 'Go back') + '</button><button data-do="forget">' + (m.host ? 'Close it for good' : 'Give up my seat') + '</button></div></div>' : '') +
    '<div class="cols"><section><div class="tools"><h2>Tables right now</h2></div><div data-live="list"></div></section><aside><section class="box"><h2>Open a table</h2><p class="soft">It starts with four seats for Commander, and you can change that at the table. While you wait for others you can use the rest of Goldfish, or you can play alone. No game starts until someone clicks Start game and you confirm it.</p><button class="go" data-do="host">Open a table</button></section>' +
    '<section class="box"><h2>Join with an invite</h2><form data-f="join"><label>Link or code from the host<input id="fc" autocomplete="off" spellcheck="false" value="' + esc(code) + '"></label><button' + (code ? ' class="go"' : '') + '>Join</button></form></section></aside></div><p class="soft finer">Everyone plays on their own screen, with their own hand hidden from the rest. The game runs in the host\u2019s browser, so the host keeps their tab open. Players and spectators connect directly to each other, so people at your table could work out your internet address.</p>';
}
/** The tables going on, wherever the page shows them: the list, a line about them, or how many there are. */
export function showTables() {
  const l = P.seenTables(), open_ = l.filter(x => !x.going), names = x => x.seats.slice(1).filter(y => !y.bot).map(y => String(y.name)).concat(((n) => (n ? [n === 1 ? 'a computer opponent' : n + ' computer opponents'] : []))(x.seats.filter(y => y.bot).length)), one = x => '<li>' + avatar(x.host, x.photo, 'lg') + '<div><b>' + esc(x.host) + '\u2019s table</b><span>' + esc((FORMATS[x.fmt] || { name: 'Game' }).name) + ' \u00b7 ' + (x.going ? (+x.turn ? 'turn ' + +x.turn : 'just started') + ' \u00b7 ' + x.seats.length + (x.seats.length === 1 ? ' player' : ' players') : x.seats.length + ' of ' + +x.max + ' seats taken') + (+x.fans ? ' \u00b7 ' + +x.fans + ' watching' : '') + '</span><small>' + (names(x).length ? 'With ' + esc(names(x).join(', ')) : x.going ? 'Playing alone' : 'Nobody else yet') + '</small></div>' +
    (x.v !== APP_VERSION ? '<span class="soft">This table has a newer version of Goldfish. Refresh the page to join.</span>' : (x.going || x.seats.length >= +x.max ? '' : '<button class="go" data-do="take" data-code="' + esc(x.code) + '">Join</button>') + (x.lock ? '<span class="soft">No spectators</span>' : '<button data-do="watch" data-code="' + esc(x.code) + '">Watch</button>')) + '</li>';
  document.querySelectorAll('[data-live]').forEach(e => {
    const k = e.dataset.live, t = k === 'count' ? (L && L.info ? L.info.seats.length + '/' + L.info.max + (chatNew() ? ' \u2022' : '') : !L && l.length ? String(l.length) : '') : k === 'line' && L ? '' : k === 'line' ? (l.length ? '<p class="nowon"><span>' + esc(open_.length ? open_[0].host + (open_.length > 1 ? ' and ' + (open_.length - 1) + ' more have' : ' has') + ' a table with room for you.' : l[0].host + (l.length > 1 ? ' and ' + (l.length - 1) + ' more are' : ' is') + ' playing right now.') + '</span><button data-do="tables">' + (open_.length ? 'See tables' : 'See games') + '</button></p>' : '') : l.length ? '<ul class="tables">' + l.map(one).join('') + '</ul>' : '<div class="box"><p class="soft">' + (cloud() ? 'Nobody has a table open. Open one, and others will see it here.' : 'Can\u2019t reach the list of tables right now. An invite link still works.') + '</p></div>';
    if (e._was !== t) { e._was = t; e.innerHTML = t; }
  });
}
let looked = 0, looking = 0;
/** Looks for tables: often while the list is on screen, now and then on the other pages, and never during a game. */
export function lookForTables(now) {
  clearTimeout(looking); looking = setTimeout(() => lookForTables(), 3000); const list = $('[data-live=list]'), any = $('[data-live]'); if (!any || document.hidden) return; showTables(); if (!now && Date.now() - looked < (list ? 9000 : 60000)) return;
  looked = Date.now(); P.findTables().then(showTables, () => {});
}
const known = async () => P.named() || await P.nameMe() || await P.editMe('Other players need to know who they\u2019re playing with.');
export const tablesDo = {
  host: async () => { if (await known()) leaveFirst(() => host(newRoom(word(8), myName()))); }, rejoin: () => back(), tables: () => show('tables'),
  take: async b => { const c = b.dataset.code; if (await known()) enter(c); }, watch: async b => { const c = b.dataset.code; if (await known()) watchAt(c); },
  forget: async () => { const m = mine(); modal('<h2>' + (m.host ? 'Close your table?' : 'Give up your seat?') + '</h2><p class="soft">' + (m.host ? 'The game ends for everyone.' : 'If the game has started, you can\u2019t come back to it.') + '</p><div class="row"><button class="go" data-do="yes">' + (m.host ? 'Close it' : 'Give it up') + '</button><button data-do="close">Cancel</button></div>', { yes: async () => { closeModal(); await forget(); home('tables'); } }); },
};
function enter(c) { const m = mine(); if (m && m.code === c) return back(); leaveFirst(() => join(c, word(24))); }
const watchAt = c => { const m = mine(); if (m && m.code === c) return back(); join(c, word(24), true); }; // a seat somewhere else is kept
export async function joinSubmit() { const c = codeIn($('#fc').value); if (!c) { $('#fc').focus(); return toast('That isn\u2019t a table code. It\u2019s eight letters and numbers.'); } if (await known()) enter(c); }
/** The table you have a seat at, until its game starts. */
const seatHere = () => { const I = L && L.info; return I && !I.going && I.me >= 0 ? { code: L.code, fmt: I.fmt, names: I.seats.map(x => x.name), full: I.seats.length >= I.max } : null; };
/** What joining another table means leaving, in words, or ''. */
const leavingFor = c => { const m = mine(); if ((L && L.code === c) || (!L && m && m.code === c)) return ''; const h = L ? L.host : m && m.host; return L && L.watch ? '' : L || m ? (h ? 'Joining closes your own table' + (L && !L.G ? '.' : ', and its game ends for everyone.') : L && L.G ? 'Joining means giving up the game you\u2019re in.' : 'Joining gives up your seat at another table.') : ''; };
/** Yes to an invite. */
async function accept(c) { if (L && L.code === c) return L.G ? null : toTable(); const m = mine(); if (!L && m && m.code === c) return back(); if (L) await leave(L.host ? 'close' : 'out', null, true); else if (m) await forget(); closeModal(); join(c, word(24)); }
/** Only one table at a time. */
function leaveFirst(go) { if (!mine()) return go(); modal('<h2>Leave your other table?</h2><p class="soft">You already have a seat at one, and you can only be at one at a time.</p><div class="row"><button class="go" data-do="yes">Leave it</button><button data-do="close">Cancel</button></div>', { yes: async () => { closeModal(); await forget(); go(); } }); }
async function forget() { const m = mine(); keep(null); if (m && m.host) await setKv('room', null).catch(() => {}); }
/** Back to the seat this browser has. */
export async function back() { const m = mine(); if (!m) return; if (!m.host) return join(m.code, m.token); const R = await getKv('room').catch(() => null); if (!R || R.code !== m.code) { keep(null); toast('That table is gone.'); return home('tables'); } host(R); }

/* ---------- connecting ---------- */
/** Hosting alone with nobody touching the page for a while: the list leaves your table out until you're back. */
let touched = 0, dozed = false; const NAP = 15 * 60000, dozing = () => dozed = !!L && !!L.room && L.room.alone() && Date.now() - touched > NAP;
['pointerdown', 'pointermove', 'keydown'].forEach(k => addEventListener(k, () => { touched = Date.now(); if (dozed) { dozed = false; P.changed(); } }, { passive: true }));
function host(R) {
  // news: the host's own updates, in order. Browsers don't always run timers in the order they were set
  const wires = new Map(), news = []; let t = 0; keep({ code: R.code, host: true }); history.replaceState(null, '', location.pathname);
  const save = now => { clearTimeout(t); const go = () => setKv('room', R).catch(() => {}); if (now) return go(); t = setTimeout(go, 400); };
  const room = openRoom(R, (token, m) => { if (token === 'host') { news.push(JSON.stringify(m)); setTimeout(() => { const x = news.shift(); if (L && L.room === room) heard(JSON.parse(x)); }); } else { const w = wires.get(token); if (w) w.send(m); } }, () => { save(); P.changed(); }, pick);
  L = { code: R.code, host: true, room: room, defs: {}, state: 'opening', send: m => { room.handle('host', JSON.parse(JSON.stringify(m))); return true; } }; voiceAt(L.send); chatAt(L.send);
  const net = listen(R.code, {
    up: () => status('up'), down: why => status(why),
    heard: (m, w) => {
      if (m.k !== 'hi') { if (w.token) room.handle(w.token, m); return; } if (w.token || typeof m.token !== 'string') return;
      if (m.token === 'host') return w.end(); if (m.v !== APP_VERSION) { w.send({ k: 'bye', text: 'You and the host have different versions of Goldfish. Both of you: refresh the page, then try again.', stay: true }); return; }
      const old = wires.get(m.token); w.token = m.token; wires.set(m.token, w); if (old) { old.token = ''; old.end(); } const p = m.watch ? room.watch(m.token, m.name, m) : room.join(m.token, m.name, m); if (typeof p === 'string') { wires.delete(m.token); w.token = ''; w.send({ k: 'bye', text: p, watch: !m.watch && !/removed/.test(p) && room.canWatch() }); } else if (!R.g) sound('place');
    },
    gone: w => { if (w.token && wires.get(w.token) === w) { wires.delete(w.token); room.left(w.token); } },
  });
  L.end = async close => { room.rest(); clearTimeout(t); P.announce(null); if (close) { room.close('The host closed the table.'); await new Promise(ok => setTimeout(ok, 250)); } else await save(true); net.stop(); };
  waitScreen('Opening your table\u2026'); room.join('host', R.seats[0].name, who()); touched = Date.now(); P.announce(() => (L && L.room === room && !dozing() ? room.about() : null)); lastDeck();
}
/** watch: to look on, without a seat. */
function join(code, token, watch) {
  if (!watch) keep({ code: code, token: token }); history.replaceState(null, '', location.pathname);
  const net = dial(code, { up: w => { status('up'); w.send(Object.assign({ k: 'hi', token: token, name: myName(), v: APP_VERSION, watch: !!me.watch }, who())); voiceBack(); }, down: why => status(why), heard: heard });
  const me = L = { code: code, token: token, watch: !!watch, defs: {}, state: 'opening', send: m => net.send(m) || (toast('Not connected right now. Trying again\u2026'), false), end: async () => { if (L === me) L = null; net.stop(); }, hush: () => { me.state = 'up'; me.send = () => false; net.stop(); } }; voiceAt(m => net.send(m)); chatAt(m => me.send(m)); waitScreen('Looking for the table\u2026');
}
/** Someone sat down or left while you were on another tab. */
function come(was, now) { const names = l => l.seats.filter(x => !x.bot).map(x => x.name), a = names(was), b = names(now), new_ = b.filter(x => !a.includes(x)), gone = a.filter(x => !b.includes(x)); if (new_.length) toast(new_.join(' and ') + ' joined your table', 'Go to table', toTable); else if (gone.length) toast(gone.join(' and ') + ' left your table', 'Go to table', toTable); }
let odd = 0;
function heard(m) {
  if (!L) return; if (!messageOk(m)) { if (Date.now() - odd > 60000) { odd = Date.now(); toast('The host sent something that doesn\u2019t make sense, so it was ignored.'); } return; } if (m.k === 'voice' || m.k === 'rtc') return voiceHeard(m);
  if (m.k === 'chat' || m.k === 'react') { chatHeard(m); if (elsewhere()) { const x = m.k === 'chat' && !m.all && m.list.filter(y => y.who).pop(); if (x && x.p !== L.me) toast(x.who + ': ' + x.text.slice(0, 80), 'Open', toTable); showTables(); } return; }
  if (m.k === 'doing') { if (L.G) lookers(m.list); return; }
  if (m.k === 'decklist') return listHeard(m); if (m.k === 'want') return wanted(m); if (m.k === 'burn') return burnt(m);
  if (m.k === 'over') { const rec = m.rec && clean(m.rec); if (m.rec && !rec) return; if (rec) P.saveGame(rec).then(x => { if (x) toast('Saved to your stats.'); }).catch(() => {}); else if (/^[\w-]{1,40}$/.test(m.id)) P.dropGame(m.id).catch(() => {}); return; }
  if (m.k === 'room') { let first = !L.info; if (L.info && !m.going && elsewhere()) come(L.info, m); if (L.watch && m.me >= 0) { L.watch = false; first = true; keep({ code: L.code, token: L.token }); } L.info = m; L.me = m.me; chatSeat(m.me); invitesNow(); if (L.G) L.G.info = m; if (!m.going) { if (L.G) { L.G = null; closeTable(); closeModal(); show('tables'); } else lobby(); askHost(); if (first && !L.host && !L.watch) lastDeck(); } else { askHost(); if (L.G) receive(null); } return; }
  if (m.k === 'state') {
    Object.assign(L.defs, m.defs); if (m.toks) L.toks = m.toks;
    if (L.G && L.game === m.game && $('.table')) return receive(m); L.game = m.game; const toks = []; if (m.live.me >= 0) toks[m.live.me] = L.toks || []; closeModal(); if ($('.table') && !L.G) { putAway(); if (!$('#coach')) toast('Your table is starting. Your practice game is saved.'); }
    L.G = { state: m.state, defs: L.defs, toks: toks, mats: m.mats, sleeves: m.sleeves || [], info: L.info, live: m.live, link: { send: m2 => !!L && L.send(m2), leave: leave } }; document.title = 'Goldfish'; openTable(L.G, () => leave('pause')); return;
  }
  if (m.k === 'no') return toast(m.text); if (m.k === 'bye' && decided()) return alone_(); if (m.k === 'bye') { const code = L.code, L_in = !!L.info; if (!m.stay && !L.watch) keep(null); stop().then(async () => { await home('tables'); modal('<h2>' + (m.over ? 'The game is over' : L_in ? 'You left the table' : 'Couldn\u2019t join') + '</h2><p>' + esc(m.text) + (m.watch ? ' You can watch it instead.' : '') + '</p><div class="row">' + (m.watch ? '<button class="go" data-do="see">Watch</button><button data-do="close">No thanks</button>' : '<button class="go" data-do="close">OK</button>') + '</div>', { see: () => { closeModal(); watchAt(code); } }); }); }
}
/** You played, and the game is decided: the table stays on your screen until you leave it. */
const decided = () => !!L && !!L.G && !L.watch && !L.host && !!(L.G.live.over || L.G.state.end);
/** The host has gone after the game ended. */
function alone_() { keep(null); const G = L.G; L.hush(); voiceOff(); G.live = Object.assign({}, G.live, { gone: true, more: [], undo: false }); receive(null); bar(); toast('The host closed the table. You can keep looking around.'); }
/** Away from the table. how: 'pause' to come back later, 'out' to give up, 'close' to end it for everyone, 'lobby' to choose decks again. won: who the host says has won. */
async function leave(how, won, on) {
  if (!L) return home(); if (won != null) { L.send({ k: 'won', seat: won }); await new Promise(ok => setTimeout(ok, 60)); } if (how === 'lobby') return L.send({ k: 'lobby' }); if (how === 'out') { L.send({ k: 'leave' }); if (!L.watch) keep(null); await new Promise(ok => setTimeout(ok, 250)); } if (how === 'close') { await stop(true); await forget(); } else await stop(); if (!on) home('tables');
}
async function stop(close) { const x = L; if (!x) return; asking = null; voiceOff(); chatOff(); closeTable(); const end = x.end(close); if (L === x) L = null; bar(); invitesNow(); await end; }
addEventListener('beforeunload', e => { if (L && L.host && L.info && L.info.seats.filter(x => x.on).length > 1) { e.preventDefault(); e.returnValue = ''; } });

/* ---------- saying how the connection is ---------- */
function status(s) { if (!L) return; L.state = s; if (s === 'up') L.met = true; bar(); const w = $('#wait'); if (w) w.textContent = says() || w.textContent; }
const says = () => ({ nohost: 'Waiting for the host. Their table isn\u2019t open right now, or your connection can\u2019t reach it. Still trying\u2026', offline: L.host ? 'Can\u2019t reach the service that lets friends find your table. Trying again\u2026' : 'Can\u2019t connect. Check your internet. Trying again\u2026', taken: 'Reopening your table. This can take a minute\u2026' }[L.state] || '');
function bar() { let b = $('#net'); const t = decided() ? '' : L && L.met && L.state !== 'up' ? says() : L && L.host && L.info && L.state !== 'up' ? says() : ''; if (!t) { if (b) b.remove(); return; } if (!b) { b = document.createElement('div'); b.id = 'net'; b.setAttribute('role', 'status'); document.body.append(b); } b.textContent = t; }

/* ---------- the lobby ---------- */
function waitScreen(t) { setScene('home'); L.wait = t; putAway(); show('tables'); }
/** The Tables tab while you're at one. */
const tableView = () => '<div class="lobby">' + (L.info ? lobbyView() : '<section class="box first"><h2 id="wait">' + esc(says() || L.wait) + '</h2><p class="soft">Code ' + esc(L.code) + '</p><button data-do="pause">Cancel</button></section>') + '</div>';
/** Brings the lobby up to date, if that tab is open. What you were typing stays. */
function lobby() {
  showTables(); const m = $('main.tab-tables', app), was = document.activeElement && document.activeElement.id; if (!m || !L || L.G) return; m.innerHTML = tableView(); tableDrawn(); fingers(m);
  if (was && $('#' + was, m)) { const i = $('#' + was, m); i.focus(); if (was === 'ci') i.setSelectionRange(999, 999); }
}
export function tableDrawn() { if (!L) return; app.querySelectorAll('.lobby .art img').forEach(i => { i.onerror = () => i.remove(); }); chatDown(); showTables(); lookToInvite(); }
const label = x => x.name + (x.cmd.length ? ' (' + x.cmd.map(n => n.split(' // ')[0]).join(' + ') + ')' : ''), art = u => (/^https:\/\//.test(u || '') ? '<img src="' + esc(u.replace('/normal/', '/art_crop/')) + '" alt="">' : '');
const tickbox = (id, on, name, why) => '<label class="tick opt"><input type="checkbox" ' + id + (on ? ' checked' : '') + '><span>' + name + '<small>' + why + '</small></span></label>';
function lobbyView() {
  const I = L.info, me = I.seats[I.me], host_ = I.me === 0, one = I.fmt === 'shared', first = I.seats[0], idle = (one ? [first] : I.seats).filter(x => !x.deck), late = I.seats.filter((x, p) => x.busy && x.deck && p !== I.me && !(one && p)), alone = I.seats.length < 2, free = Math.max(0, I.max - I.seats.length);
  const seat = (x, p) => '<li class="seat' + (x.on ? '' : ' away') + '"><div class="art">' + ((one ? first : x).deck ? art((one ? first : x).deck.img) : '') + '</div><div><b>' + (x.bot ? temper(x.bot) : avatar(x.name, x.photo)) + esc(x.name) + (p === I.me ? ' <span class="soft">you</span>' : p ? '' : ' <span class="soft">host</span>') + micOf(p) + '</b><small>' + (!x.on ? 'Disconnected' : one && p ? (first.deck ? 'Shares ' + esc(first.deck.name) : 'Shares the host\u2019s deck') : x.deck ? esc(x.deck.name) + (x.deck.cmd.length ? '<br>' + esc(x.deck.cmd.map(n => n.split(' // ')[0]).join(' + ')) : '') : p === I.me && L.busy ? 'Loading your deck\u2026' : 'Choosing a deck\u2026') + (x.busy && x.deck && x.on && !(one && p) ? '<br><em>Changing decks\u2026</em>' : '') + '</small></div>' + (one && p ? (host_ && x.bot ? '<button data-do="rebot" data-p="' + p + '">Change play style</button>' : '') : p === I.me ? '<button data-do="swap"' + (L.busy ? ' disabled' : '') + '>' + (L.busy ? 'Loading\u2026' : x.deck ? 'Change deck' : 'Choose a deck') + '</button>' : host_ && x.bot ? '<button data-do="rebot" data-p="' + p + '"' + (L.botting ? ' disabled' : '') + '>Change deck</button>' : '') + (host_ && p ? '<button class="plain" data-do="kick" data-p="' + p + '" aria-label="Remove ' + esc(x.name) + '">Remove</button>' : '') + '</li>';
  return (host_ && touch() ? '<p class="hosting_">The game runs on this device, because it\u2019s your table. Keep Goldfish open and on screen: if you switch to another app, the game waits for everyone until you\u2019re back. Your screen stays on by itself where your browser allows it.</p>' : '') + '<div class="cols"><section><div class="tools"><h2>' + (host_ ? 'Your table' : esc(I.seats[0].name) + '\u2019s table') + '</h2>' + (host_ ? '<fieldset class="np"><legend>Seats</legend><div>' + Array.from({ length: MAX - 1 }, (x, k) => k + 2).map(k => '<label><input type="radio" name="lm" value="' + k + '"' + (k === I.max ? ' checked' : '') + (k < I.seats.length ? ' disabled' : '') + '><span>' + k + '</span></label>').join('') + '</div></fieldset>' : '') + '</div><ul class="seats">' + I.seats.map(seat).join('') + (free ? '<li class="seat open"><span>' + free + ' open ' + (free === 1 ? 'seat' : 'seats') + (I.list ? '. Anyone signed in can join.' : '. Only people you invite can join.') + '</span>' + (me ? '' : '<button class="go" data-do="sit">Take a seat</button>') + (host_ ? '<button data-do="addbot"' + (L.botting ? ' disabled' : '') + '>' + (L.botting ? 'Loading a deck\u2026' : 'Add a computer opponent') + '</button>' : '') + '</li>' : '') + '</ul>' +
    (I.fans.length ? '<section class="box fans"><h2>Watching</h2><ul>' + I.fans.map(x => '<li>' + avatar(x.name, x.photo) + '<span>' + esc(x.name) + '</span>' + (me ? '<button class="plain" data-do="eject" data-n="' + esc(x.name) + '">Remove</button>' : '') + '</li>').join('') + '</ul></section>' : '') +
    '<section class="box chat"><h2>Chat</h2>' + chatBox() + voiceBox() + '<p class="soft">Headphones stop echoes in voice chat.</p></section></section><aside><section class="box"><h2>Invite players</h2>' + (me && free ? '<div data-people="invite"></div>' : '') + '<p class="soft">' + (me && free ? 'Or send' : 'Send') + ' this link to anyone:</p><div class="link"><input id="url" readonly aria-label="Link to this table" value="' + esc(linkTo(L.code)) + '"><button data-do="copy">Copy link</button></div><p class="soft">Or they can type the code <b class="code">' + esc(L.code) + '</b> on their Tables tab.</p></section>' +
    (one ? '<section class="box"><h2>One deck for everyone</h2><p class="soft">Everyone draws from the host\u2019s deck and shares one library and one graveyard, as in Dand\u00e2n. A card belongs to whoever plays it.' + (host_ ? ' Choose the deck below.' : ' Your own deck stays out of this one.') + '</p></section>' : '') + (me && !(one && !host_) ? '<section class="box"><h2>' + (one ? 'The shared deck' : 'Your deck') + '</h2><select id="ld" aria-label="Your deck"' + (L.busy ? ' disabled' : '') + '><option value="">Choose a deck\u2026</option>' + library().map(s => '<optgroup label="' + esc(s.name) + '">' + s.decks.filter(d => d.n > 6).map(d => '<option value="' + esc(d.id) + '"' + (me.deck && me.deck.id === d.id ? ' selected' : '') + '>' + esc(label(d)) + '</option>').join('') + '</optgroup>').join('') + '</select><p class="soft">You can change it until the game starts. During the game, everyone at the table can look at each other\u2019s deck lists.</p></section>' : '') +
    (host_ ? '<section class="box"><h2>Game</h2><div class="two"><label>Format<select id="lf">' + Object.entries(FORMATS).map(([k, f]) => '<option value="' + k + '"' + (k === I.fmt ? ' selected' : '') + '>' + f.name + '</option>').join('') + '</select></label><label>Starting life<input id="ll" type="number" min="1" value="' + (+I.life) + '"></label></div></section>' : '') +
    (me ? '<section class="box"><h2>Who can see this table</h2>' + tickbox('id="ls"', I.list, 'Show it to everyone signed in', 'Off, only people with the link or code can find it.') + tickbox('id="lw"', !I.lock, 'Let people watch', 'They can see the table, chat and talk.') + tickbox('data-opt="peek"', opt.peek, 'Let people watching see my hand', 'Off, your hand is hidden from them. You can change it during the game.') + '</section>' : '') +
    '<div class="row act_">' + (me ? '<button class="go" data-do="start"' + (idle.length || I.ask != null ? ' disabled' : '') + '>Start game</button>' : '') + '<button data-do="away">' + (host_ ? 'Close the table' : 'Leave') + '</button></div><p class="soft">' + (I.ask != null ? (I.ask === I.me ? 'You' : esc(I.seats[I.ask].name)) + ' clicked Start game. Waiting for ' + (host_ ? 'you' : esc(I.seats[0].name)) + ' to confirm.' : alone && host_ ? (me.deck ? 'You can start on your own, wait for others to join, or add a computer opponent.' : (one ? 'Choose the deck to share.' : 'Choose a deck.') + ' Then you can start on your own, wait for others, or add a computer opponent.') : idle.length ? 'Waiting for ' + esc(idle.map(x => x.name).join(' and ')) + (one ? ' to choose the deck to share.' : ' to choose a deck.') : late.length ? esc(late.map(x => x.name).join(' and ')) + (late.length > 1 ? ' are' : ' is') + ' changing decks.' + ' Starting now uses the deck you see.' : 'Everyone\u2019s ready.' + (free ? ' You don\u2019t have to fill every seat.' : '') + (host_ || !me ? '' : ' When you click Start game, ' + esc(I.seats[0].name) + ' is asked to confirm.')) + '</p></aside></div>';
}
/** Someone clicked Start game: the host is asked before anything starts. The question goes away if whoever asked leaves. */
let asking = null;
function askHost() {
  const I = L && L.info, want = !!I && L.host && !I.going && I.ask != null; if (!want) { if (asking) { const m = asking; asking = null; if (m.isConnected) closeModal(); } return; }
  const n = I.seats.length, late = I.fmt === 'shared' ? [] : I.seats.filter((x, p) => p && x.busy && x.deck), out = I.seats.filter(x => !x.on), names = l => esc(l.map(x => x.name).join(' and ')), html = '<h2' + (I.ask ? ' tabindex="-1" autofocus' : '') + '>' + (I.ask ? esc(I.seats[I.ask].name) + ' wants to start the game' : 'Start the game?') + '</h2><p>' + (n === 1 ? 'You\u2019re the only one at the table, so you\u2019ll play alone.' : esc(I.seats.map((x, p) => (p ? x.name : 'You')).join(', ').replace(/, (?=[^,]*$)/, ' and ')) + ' will play.') + ' Nobody can take a seat once it starts.</p>' +
    (late.length ? '<p>' + names(late) + (late.length > 1 ? ' are' : ' is') + ' still changing decks. Starting now uses the deck you see.</p>' : '') + (out.length ? '<p>' + names(out) + (out.length > 1 ? ' are' : ' is') + ' disconnected.</p>' : '') + '<div class="row"><button class="go" data-do="yes">Start game</button><button data-do="close">Not yet</button></div>';
  if (asking && asking.isConnected && asking._was === html) return; const again = asking && asking.isConnected; asking = null; if (!again && I.ask) sound('place');
  const say = yes => { asking = null; if (L) L.send({ k: 'begin', yes: yes }); }; const m = modal(html, { yes: () => { say(true); closeModal(); } }, { onclose: () => { if (asking === m) say(false); } }); m._was = html; asking = m;
}
async function choose(id) {
  const d = library().flatMap(s => s.decks).find(x => x.id === id), at = L; if (!d) { L.send({ k: 'deck', deck: null }); return localStorage.removeItem('gf_livedeck'); }
  L.busy = true; L.send({ k: 'busy', on: true }); if (L.info) lobby();
  try { const x = await open(d); if (L !== at) return; L.busy = false; if (L.info && L.info.going) return; L.send({ k: 'deck', deck: { id: d.id, name: x.name, commanders: x.commanders, main: x.main, tokens: x.tokens, cards: x.cards } }); localStorage.setItem('gf_livedeck', id); if (x.missing && x.missing.length) toast(x.missing.length + (x.missing.length === 1 ? ' card' : ' cards') + ' in ' + x.name + ' couldn\u2019t be found.'); }
  catch (e) { if (L === at) { L.busy = false; L.send({ k: 'busy', on: false }); if (L.info && !L.info.going) lobby(); toast('Couldn\u2019t load that deck. Try again.'); } }
}
/** Your decks with their pictures, to choose one or change your mind. */
function deckPicker() {
  const at = L, now = (L.info.seats[L.info.me] || {}).deck, l = library().map(s => ({ name: s.name, decks: s.decks.filter(d => d.n > 6) })).filter(s => s.decks.length); let took = false; if (!l.length) return toast('You have no decks yet. Add one on the Decks and Sleeves tab.');
  at.send({ k: 'busy', on: true });
  const m = modal('<div class="tools"><h2>' + (now ? 'Change your deck' : 'Choose your deck') + '</h2><input id="pq" type="search" autocomplete="off" autofocus placeholder="Find a deck or commander" aria-label="Find a deck or commander"></div><div class="picks">' + l.map(s => '<section><h3>' + esc(s.name) + '</h3><div class="found">' + s.decks.map(d => '<button data-do="take" data-id="' + esc(d.id) + '" data-find="' + esc((d.name + ' ' + d.cmd.join(' ')).toLowerCase()) + '"' + (now && now.id === d.id ? ' aria-current="true"' : '') + '><span class="thumb">' + (d.art ? '<img src="' + esc(d.art) + '" alt="" loading="lazy">' : '') + '</span><span class="what"><b>' + esc(d.name) + '</b><small>' + esc(d.cmd.map(n => n.split(' // ')[0]).join(' + ') || d.n + ' cards') + '</small></span>' + (now && now.id === d.id ? '<span class="soft">Yours now</span>' : '') + '</button>').join('') + '</div></section>').join('') + '<p class="soft none" hidden>No decks match that.</p></div><div class="row"><button data-do="close">Cancel</button></div>', { take: b => { took = true; const id = b.dataset.id; closeModal(); if (L !== at) return; if (now && now.id === id) at.send({ k: 'busy', on: false }); else choose(id); } }, { onclose: () => { if (!took && L === at) at.send({ k: 'busy', on: false }); } });
  m.classList.add('picker'); m.querySelectorAll('img').forEach(i => { i.onerror = () => i.remove(); }); $('#pq', m).oninput = e => { const q = e.target.value.toLowerCase().trim(); let any = false; m.querySelectorAll('.picks section').forEach(s => { let some = false; s.querySelectorAll('[data-find]').forEach(b => { b.hidden = !b.dataset.find.includes(q); some = some || !b.hidden; }); s.hidden = !some; any = any || some; }); $('.none', m).hidden = any; };
}
/** The decks a computer opponent could play in this format, by folder. */
const forBots = () => { const cmd = L.info.fmt === 'commander', got = new Set(); return library().map(s => ({ name: s.name, decks: s.decks.filter(d => !got.has(d.id) && got.add(d.id) && (cmd ? d.cmd.length && d.n > 6 : d.n > 6)) })).filter(s => s.decks.length); };
/** Puts a computer opponent in a free seat, playing a deck from the host's library. seat: one that's already sitting, to give it another. */
function addBot(seat) {
  const one = L.info.fmt === 'shared', sits = seat == null ? null : L.info.seats[seat]; if (seat != null && !(sits && sits.bot)) return;
  const last = sits ? { deck: (sits.deck || {}).id, aggro: sits.bot.aggro, inter: sits.bot.inter } : Object.assign({ deck: 'any', aggro: 1, inter: 1 }, JSON.parse(localStorage.getItem('gf_livebot') || '{}')), lists = forBots(), all = lists.flatMap(s => s.decks), off = new Set(JSON.parse(localStorage.getItem('gf_off') || '[]')), pre = all.filter(d => d.src && d.src.set), own = all.filter(d => !pre.includes(d) && !off.has(d.id) && d.n > (L.info.fmt === 'commander' ? 85 : 39)); if (!all.length && !one) return toast('There\u2019s no deck for it to play yet. Add one on the Add decks tab.');
  const m = modal('<h2>' + (sits ? 'Change ' + esc(sits.name) + '\u2019s ' + (one ? 'play style' : 'deck') : 'Add a computer opponent') + '</h2><div class="opprow sim one"><label' + (one ? ' hidden' : '') + '>Deck<select id="bd">' + (own.length ? '<option value="any">Random deck of yours</option>' : '') + (pre.length ? '<option value="pre">Random precon</option>' : '') + lists.map(s => '<optgroup label="' + esc(s.name) + '">' + s.decks.map(d => '<option value="' + esc(d.id) + '">' + esc(label(d)) + '</option>').join('') + '</optgroup>').join('') + '</select></label>' + temperPick('bs', last.aggro) + '<label>Interaction<select id="bi">' + ['None', 'Some', 'Lots'].map((n, k) => '<option value="' + k + '"' + (k === last.inter ? ' selected' : '') + '>' + n + '</option>').join('') + '</select></label></div><p class="soft">Everyone at the table plays against it. Your browser makes its moves.</p><div class="row"><button class="go" data-do="yes">' + (sits ? 'Save' : 'Add it') + '</button><button data-do="close">Cancel</button></div>', { yes: async () => {
    const at = L, v = $('#bd', m).value, aggro = +$('input[name=bs]:checked', m).value, inter = +$('#bi', m).value; if (one) { closeModal(); return void at.send({ k: 'bot', ...(sits ? { seat } : {}), aggro, inter }); } const sat = new Set(v === (sits && sits.deck && sits.deck.id) ? [] : at.info.seats.map(x => x.deck && x.deck.id)); let pool = v === 'any' ? own : v === 'pre' ? pre : all.filter(d => d.id === v); pool = pool.filter(d => !sat.has(d.id)).length ? pool.filter(d => !sat.has(d.id)) : pool; if (!pool.length) return;
    if (!sits) localStorage.setItem('gf_livebot', JSON.stringify({ deck: v, aggro, inter })); closeModal(); const d = pool[pick(pool.length)]; at.botting = true; lobby();
    try { const x = await open(d); at.botting = false; if (L !== at) return; at.send({ k: 'bot', ...(sits ? { seat } : {}), aggro, inter, deck: { id: d.id, name: x.name, commanders: x.commanders, main: x.main, tokens: x.tokens, cards: x.cards } }); } catch (e) { at.botting = false; if (L === at) toast('Couldn\u2019t load that deck. Try again.'); } if (L === at && !at.info.going) lobby();
  } }); $('#bd', m).value = last.deck; if ($('#bd', m).selectedIndex < 0) $('#bd', m).selectedIndex = 0;
}
function lastDeck() { if (L.watch) return; const id = localStorage.getItem('gf_livedeck'), x = L.info ? L.info.seats[L.info.me] : L.room.room.seats[0]; if (id && !x.deck && !(L.room && L.room.room.g) && library().some(s => s.decks.some(d => d.id === id))) choose(id); }
export function tableChange(e) { const t = e.target; if (optionChanged(t)) return; if (t.id === 'ls') L.send({ k: 'door', list: t.checked }); if (t.id === 'lw') L.send({ k: 'door', lock: !t.checked }); if (t.name === 'lm') L.send({ k: 'setup', max: +t.value }); if (t.id === 'ld') choose(t.value); if (t.id === 'lf') L.send({ k: 'setup', fmt: t.value, life: FORMATS[t.value].life, ...(t.value === 'shared' ? { max: 2 } : {}) }); if (t.id === 'll') L.send({ k: 'setup', life: +t.value || 40 }); }
/** False when the button isn't one of the lobby's. */
export function tableClick(b) {
  if (!L) return false; const f = ({ copy: async () => { try { await navigator.clipboard.writeText($('#url').value); } catch (x) { $('#url').select(); if (!document.execCommand('copy')) return toast('Couldn\u2019t copy. Select the link and copy it.'); } toast('Link copied'); }, start: () => L.send({ k: 'start' }), addbot: () => addBot(), rebot: () => addBot(+b.dataset.p), swap: deckPicker, kick: () => L.send({ k: 'kick', seat: +b.dataset.p }), eject: () => L.send({ k: 'eject', name: b.dataset.n }), invite: () => invite(b), sit: () => leaveFirst(() => L && L.send({ k: 'sit' })), away: () => leave(L.host ? 'close' : 'out'), pause: () => leave('pause') })[b.dataset.do]; if (f) f(); return !!f;
}
