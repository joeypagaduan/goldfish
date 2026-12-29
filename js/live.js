// Playing with friends: the Friends tab, the table's lobby, and keeping everyone connected. The host's browser runs the game (room.js).
import { $, esc, toast, modal, closeModal } from './ui.js';
import { newRoom, openRoom, MAX } from './room.js';
import { listen, dial } from './net.js';
import { getKv, setKv } from './decks.js';
import { open } from './library.js';
import { FORMATS } from './engine.js';
import { openTable, receive, closeTable } from './table.js';
import { voiceAt, voiceOff, voiceBack, voiceHeard, voiceBox, micOf } from './voice.js';
import { setScene } from './music.js';
import { play as sound } from './sound.js';
import { APP_VERSION, APP_URL } from './config.js';

const app = $('#app'), SIGNS = 'abcdefghjkmnpqrstuvwxyz23456789';
const pick = n => { const top = 4294967296 - (4294967296 % n), a = new Uint32Array(1); do crypto.getRandomValues(a); while (a[0] >= top); return a[0] % n; }, word = n => Array.from({ length: n }, () => SIGNS[pick(SIGNS.length)]).join('');
/** This browser's seat at a table: { code, token, host }. It's what lets you come back. */
const mine = () => JSON.parse(localStorage.getItem('gf_live') || 'null'), keep = v => (v ? localStorage.setItem('gf_live', JSON.stringify(v)) : localStorage.removeItem('gf_live'));
const myName = () => localStorage.getItem('gf_name') || '';
export const codeIn = t => { const m = String(t || '').trim().toLowerCase().match(/(?:room=)?([a-z0-9]{8})$/); return m ? m[1] : ''; };
/** The table an invite link points at. */
export const invited = () => (/room=/.test(location.hash) ? codeIn(location.hash) : '');
export const seated = () => mine();
const linkTo = code => (/^(localhost|127\.)/.test(location.hostname) ? location.origin + location.pathname : APP_URL) + '#room=' + code;

let L = null, home = null, library = null; // L: the table this browser is at
/** back(): shows the home screen. decks(): [{ name, decks }], everything there is to play. */
export function setUp(back, decks) { home = back; library = decks; }
/** Which tab was open doesn't matter: a table takes the whole screen. */
export const atTable = () => !!L;

/* ---------- the tab ---------- */
export function friendsTab() {
  const m = mine(), code = invited();
  return (m ? '<div class="resume"><div><b>' + (m.host ? 'Your table is still set up' : 'You have a seat at a table') + '</b><div class="soft">Code ' + esc(m.code) + '. Your cards are where you left them.</div></div><div class="row"><button class="go" data-do="rejoin">' + (m.host ? 'Open it again' : 'Go back') + '</button><button data-do="forget">' + (m.host ? 'Close it for good' : 'Give up my seat') + '</button></div></div>' : '') +
    '<div class="tools"><h2>Play with friends</h2></div><label class="myname">Your name<input id="fn" maxlength="24" autocomplete="nickname" value="' + esc(myName()) + '" placeholder="What friends call you"></label><div class="twin"><section class="box"><h2>Host a table</h2><p class="soft">Up to ' + MAX + ' players. You get a link to send. The game runs in your browser, so keep this tab open while you play.</p><button class="go" data-do="host">Host a table</button></section>' +
    '<section class="box"><h2>Join a table</h2><form data-f="join"><label>Link or code from the host<input id="fc" autocomplete="off" spellcheck="false" value="' + esc(code) + '"></label><button' + (code ? ' class="go"' : '') + '>Join</button></form></section></div><p class="soft finer">Everyone plays from their own computer, with their own hand hidden from the rest. You\u2019re connected directly to each other, so the people at your table could work out your internet address. Play with people you trust.</p>';
}
function named() { const n = $('#fn').value.trim(); if (!n) { $('#fn').focus(); toast('Type your name first.'); return ''; } localStorage.setItem('gf_name', n); return n; }
export const friendsDo = {
  host: () => { const n = named(); if (n) leaveFirst(() => host(newRoom(word(8), n))); }, rejoin: () => back(),
  forget: async () => { const m = mine(); modal('<h2>' + (m.host ? 'Close your table?' : 'Give up your seat?') + '</h2><p class="soft">' + (m.host ? 'The game ends for everyone.' : 'If the game has started, you can\u2019t come back to it.') + '</p><div class="row"><button class="go" data-do="yes">' + (m.host ? 'Close it' : 'Give it up') + '</button><button data-do="close">Cancel</button></div>', { yes: async () => { closeModal(); await forget(); home('friends'); } }); },
};
export function friendsSubmit() { const n = named(), c = codeIn($('#fc').value); if (!n) return; if (!c) { $('#fc').focus(); return toast('That isn\u2019t a table code. It\u2019s eight letters and numbers.'); } const m = mine(); if (m && m.code === c) return back(); leaveFirst(() => join(c, word(24))); }
/** Only one table at a time. */
function leaveFirst(go) { if (!mine()) return go(); modal('<h2>Leave your other table?</h2><p class="soft">You already have a seat at one, and you can only be at one at a time.</p><div class="row"><button class="go" data-do="yes">Leave it</button><button data-do="close">Cancel</button></div>', { yes: async () => { closeModal(); await forget(); go(); } }); }
async function forget() { const m = mine(); keep(null); if (m && m.host) await setKv('room', null).catch(() => {}); }
/** Back to the seat this browser has. */
export async function back() { const m = mine(); if (!m) return; if (!m.host) return join(m.code, m.token); const R = await getKv('room').catch(() => null); if (!R || R.code !== m.code) { keep(null); toast('That table is gone.'); return home('friends'); } host(R); }

/* ---------- connecting ---------- */
function host(R) {
  const wires = new Map(); let t = 0; keep({ code: R.code, host: true }); history.replaceState(null, '', location.pathname);
  const save = now => { clearTimeout(t); const go = () => setKv('room', R).catch(() => {}); if (now) return go(); t = setTimeout(go, 400); };
  const room = openRoom(R, (token, m) => { if (token === 'host') { const x = JSON.stringify(m); setTimeout(() => { if (L && L.room === room) heard(JSON.parse(x)); }); } else { const w = wires.get(token); if (w) w.send(m); } }, () => save(), pick);
  L = { code: R.code, host: true, room: room, defs: {}, state: 'opening', send: m => { room.handle('host', JSON.parse(JSON.stringify(m))); return true; } }; voiceAt(L.send);
  const net = listen(R.code, {
    up: () => status('up'), down: why => status(why),
    heard: (m, w) => {
      if (m.k !== 'hi') { if (w.token) room.handle(w.token, m); return; } if (w.token || typeof m.token !== 'string') return;
      if (m.token === 'host') return w.end(); if (m.v !== APP_VERSION) { w.send({ k: 'bye', text: 'You and the host have different versions of Goldfish. Both of you: refresh the page, then try again.', stay: true }); return; }
      const old = wires.get(m.token); w.token = m.token; wires.set(m.token, w); if (old) { old.token = ''; old.end(); } const p = room.join(m.token, m.name); if (typeof p === 'string') { wires.delete(m.token); w.token = ''; w.send({ k: 'bye', text: p }); } else if (!R.g) sound('place');
    },
    gone: w => { if (w.token && wires.get(w.token) === w) { wires.delete(w.token); room.left(w.token); } },
  });
  L.end = async close => { clearTimeout(t); if (close) { room.close('The host closed the table.'); await new Promise(ok => setTimeout(ok, 250)); } else await save(true); net.stop(); };
  waitScreen('Opening your table\u2026'); room.join('host', R.seats[0].name); lastDeck();
}
function join(code, token) {
  keep({ code: code, token: token }); history.replaceState(null, '', location.pathname);
  const net = dial(code, { up: w => { status('up'); w.send({ k: 'hi', token: token, name: myName(), v: APP_VERSION }); voiceBack(); }, down: why => status(why), heard: heard });
  const me = L = { code: code, defs: {}, state: 'opening', send: m => net.send(m) || (toast('Not connected right now. Trying again\u2026'), false), end: async () => { if (L === me) L = null; net.stop(); } }; voiceAt(m => net.send(m)); waitScreen('Looking for the table\u2026');
}
function heard(m) {
  if (!L) return; if (m.k === 'voice' || m.k === 'rtc') return voiceHeard(m);
  if (m.k === 'room') { const first = !L.info; L.info = m; L.me = m.me; if (!m.going) { if (L.G) { L.G = null; closeTable(); closeModal(); } lobby(); if (first && !L.host) lastDeck(); } else if (L.G) receive(null); return; }
  if (m.k === 'state') {
    Object.assign(L.defs, m.defs); if (m.toks) L.toks = m.toks;
    if (L.G && L.game === m.game && $('.table')) return receive(m); L.game = m.game; const toks = []; toks[m.live.me] = L.toks || []; closeModal();
    L.G = { state: m.state, defs: L.defs, toks: toks, mats: m.mats, live: m.live, link: { send: m2 => !!L && L.send(m2), leave: leave } }; document.title = 'Goldfish'; openTable(L.G, () => leave('pause')); return;
  }
  if (m.k === 'no') return toast(m.text); if (m.k === 'bye') { if (!m.stay) keep(null); stop().then(() => { home('friends'); modal('<h2>You left the table</h2><p>' + esc(m.text) + '</p><button class="go" data-do="close">OK</button>'); }); }
}
/** Away from the table. how: 'pause' to come back later, 'out' to give up, 'close' to end it for everyone, 'lobby' to choose decks again. */
async function leave(how) {
  if (!L) return home(); if (how === 'lobby') return L.send({ k: 'lobby' }); if (how === 'out') { L.send({ k: 'leave' }); keep(null); await new Promise(ok => setTimeout(ok, 250)); } if (how === 'close') { await stop(true); await forget(); } else await stop(); home('friends');
}
async function stop(close) { const x = L; if (!x) return; voiceOff(); closeTable(); const end = x.end(close); if (L === x) L = null; bar(); await end; }
addEventListener('beforeunload', e => { if (L && L.host && L.info && L.info.seats.filter(x => x.on).length > 1) { e.preventDefault(); e.returnValue = ''; } });

/* ---------- saying how the connection is ---------- */
function status(s) { if (!L) return; L.state = s; if (s === 'up') L.met = true; bar(); const w = $('#wait'); if (w) w.textContent = says() || w.textContent; }
const says = () => ({ nohost: 'Waiting for the host. Their table isn\u2019t open right now, or your connection can\u2019t reach it. Still trying\u2026', offline: L.host ? 'Can\u2019t reach the service that lets friends find your table. Trying again\u2026' : 'Can\u2019t connect. Check your internet. Trying again\u2026', taken: 'Reopening your table. This can take a minute\u2026' }[L.state] || '');
function bar() { let b = $('#net'); const t = L && L.met && L.state !== 'up' ? says() : L && L.host && L.info && L.state !== 'up' ? says() : ''; if (!t) { if (b) b.remove(); return; } if (!b) { b = document.createElement('div'); b.id = 'net'; b.setAttribute('role', 'status'); document.body.append(b); } b.textContent = t; }

/* ---------- the lobby ---------- */
function waitScreen(t) { setScene('home'); frame('<section class="box first"><h2 id="wait">' + esc(t) + '</h2><p class="soft">Code ' + esc(L.code) + '</p><button data-do="pause">Cancel</button></section>'); }
function frame(body) { app.onsubmit = e => e.preventDefault(); app.oninput = null; app.onclick = click; app.onchange = change; app.innerHTML = '<div class="home lobby"><header><h1>gold<i>fish</i></h1><b>Your table</b></header><main>' + body + '</main></div>'; }
const label = x => x.name + (x.cmd.length ? ' (' + x.cmd.map(n => n.split(' // ')[0]).join(' + ') + ')' : ''), art = u => (/^https:\/\//.test(u || '') ? '<img src="' + esc(u.replace('/normal/', '/art_crop/')) + '" alt="">' : '');
function lobby() {
  const I = L.info, me = I.seats[I.me], host_ = I.me === 0, idle = I.seats.filter(x => !x.deck), alone = I.seats.length < 2, was = document.activeElement && document.activeElement.id;
  const seat = (x, p) => '<li class="seat' + (x.on ? '' : ' away') + '"><div class="art">' + (x.deck ? art(x.deck.img) : '') + '</div><div><b>' + esc(x.name) + (p === I.me ? ' <span class="soft">you</span>' : p ? '' : ' <span class="soft">host</span>') + micOf(p) + '</b><small>' + (!x.on ? 'Disconnected' : x.deck ? esc(x.deck.name) + (x.deck.cmd.length ? '<br>' + esc(x.deck.cmd.map(n => n.split(' // ')[0]).join(' + ')) : '') : p === I.me && L.busy ? 'Loading your deck\u2026' : 'Choosing a deck\u2026') + '</small></div>' + (host_ && p ? '<button class="plain" data-do="kick" data-p="' + p + '" aria-label="Remove ' + esc(x.name) + '">Remove</button>' : '') + '</li>';
  frame('<div class="cols"><section><div class="tools"><h2>At the table</h2></div><ul class="seats">' + I.seats.map(seat).join('') + (I.seats.length < MAX ? '<li class="seat open">' + (MAX - I.seats.length) + ' open ' + (MAX - I.seats.length === 1 ? 'seat' : 'seats') + '</li>' : '') + '</ul><section class="box chat"><h2>Voice chat</h2>' + voiceBox() + '<p class="soft">Talk while you play, with your microphone. Headphones stop echoes.</p></section></section><aside><section class="box"><h2>Invite friends</h2><div class="link"><input id="url" readonly aria-label="Link to this table" value="' + esc(linkTo(L.code)) + '"><button data-do="copy">Copy link</button></div><p class="soft">Or they can type the code <b class="code">' + esc(L.code) + '</b> on their Friends tab.</p></section>' +
    '<section class="box"><h2>Your deck</h2><select id="ld" aria-label="Your deck"' + (L.busy ? ' disabled' : '') + '><option value="">Choose a deck\u2026</option>' + library().map(s => '<optgroup label="' + esc(s.name) + '">' + s.decks.filter(d => d.n > 6).map(d => '<option value="' + esc(d.id) + '"' + (me.deck && me.deck.id === d.id ? ' selected' : '') + '>' + esc(label(d)) + '</option>').join('') + '</optgroup>').join('') + '</select></section>' +
    (host_ ? '<section class="box"><h2>Game</h2><div class="two"><label>Format<select id="lf">' + Object.entries(FORMATS).map(([k, f]) => '<option value="' + k + '"' + (k === I.fmt ? ' selected' : '') + '>' + f.name + '</option>').join('') + '</select></label><label>Starting life<input id="ll" type="number" min="1" value="' + (+I.life) + '"></label></div></section>' : '') +
    '<div class="row act_">' + (host_ ? '<button class="go" data-do="start"' + (alone || idle.length ? ' disabled' : '') + '>Start the game</button>' : '') + '<button data-do="away">' + (host_ ? 'Close the table' : 'Leave') + '</button></div><p class="soft">' + (alone ? 'You need at least one friend here to start.' : idle.length ? 'Waiting for ' + esc(idle.map(x => x.name).join(' and ')) + ' to choose a deck.' : host_ ? 'Everyone\u2019s ready.' : 'Waiting for ' + esc(I.seats[0].name) + ' to start.') + '</p></aside></div>');
  app.querySelectorAll('img').forEach(i => { i.onerror = () => i.remove(); }); if (was && $('#' + was)) $('#' + was).focus();
}
async function choose(id) {
  const d = library().flatMap(s => s.decks).find(x => x.id === id), at = L; if (!d) { L.send({ k: 'deck', deck: null }); return localStorage.removeItem('gf_livedeck'); }
  L.busy = true; if (L.info) lobby();
  try { const x = await open(d); if (L !== at) return; L.busy = false; L.send({ k: 'deck', deck: { id: d.id, name: x.name, commanders: x.commanders, main: x.main, tokens: x.tokens, cards: x.cards } }); localStorage.setItem('gf_livedeck', id); if (x.missing && x.missing.length) toast(x.missing.length + (x.missing.length === 1 ? ' card' : ' cards') + ' in ' + x.name + ' couldn\u2019t be found.'); }
  catch (e) { if (L === at) { L.busy = false; if (L.info && !L.info.going) lobby(); toast('Couldn\u2019t load that deck. Try again.'); } }
}
function lastDeck() { const id = localStorage.getItem('gf_livedeck'), x = L.info ? L.info.seats[L.info.me] : L.room.room.seats[0]; if (id && !x.deck && !(L.room && L.room.room.g) && library().some(s => s.decks.some(d => d.id === id))) choose(id); }
function change(e) { const t = e.target; if (t.id === 'ld') choose(t.value); if (t.id === 'lf') L.send({ k: 'setup', fmt: t.value, life: FORMATS[t.value].life }); if (t.id === 'll') L.send({ k: 'setup', life: +t.value || 40 }); }
function click(e) {
  const b = e.target.closest('[data-do]'); if (!b || !L) return;
  ({ copy: async () => { try { await navigator.clipboard.writeText($('#url').value); } catch (x) { $('#url').select(); if (!document.execCommand('copy')) return toast('Couldn\u2019t copy. Select the link and copy it.'); } toast('Link copied'); }, start: () => L.send({ k: 'start' }), kick: () => L.send({ k: 'kick', seat: +b.dataset.p }), away: () => leave(L.host ? 'close' : 'out'), pause: () => leave('pause') })[b.dataset.do]();
}
