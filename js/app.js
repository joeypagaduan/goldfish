// The home screen and its tabs, and setting up a game.
import { $, esc, toast, modal, closeModal, menu, avatar } from './ui.js';
import * as D from './decks.js';
import * as A from './account.js';
import { FORMATS, newGame } from './engine.js';
import { botSeat } from './bot.js';
import { openTable } from './table.js';
import { settingsPage, titleOf, pageDo, optionChanged } from './settings.js';
import { hiding, keepHiding, artOf, shelves, shown, isShown, open, yours, favorites, heart, folders, keepFolder, dropFolder } from './library.js';
import { temperPick } from './icons.js';
import { setScene } from './music.js';
import { SCENE } from './art.js';
import { setUp, tablesTab, tablesDo, joinSubmit, tableClick, tableChange, tableDrawn, invited, seated, back, atTable, atGame, lookForTables } from './live.js';
import { editMe, greet, named, borrowed, myName, myPhoto, myGames, dropGame } from './people.js';
import { startPeople, lookForPeople, friendsTab, friendsDo, addPal, beHere, goAway, hush } from './friends.js';
import { statsPage } from './stats.js';
import { lookInside } from './deckview.js';
import { startLesson, offerLesson } from './lesson.js';
import { APP_VERSION, MAKER } from './config.js';
import { fingers, installCard } from './touch.js';

const app = $('#app');
let decks = [], index = { players: [] }, precons = [], busy = '', saved = null, find = '', tab = 'home', page = '', loaded = false, chip = '', games = null, picking = false, picked = new Set(), all = []; // all: every folder of decks, hidden ones too

/** For anyone who isn't signed in yet. */
function door(note) {
  setScene('home'); app.onsubmit = app.onchange = app.oninput = null; app.innerHTML = '<div class="splash"><div class="say"><h1>gold<i>fish</i></h1><p>' + (invited() ? 'A friend has invited you to their table. Sign in to join.' : 'Playtest your Magic decks against opponents that play back.') + '</p><div class="row"><button class="go" data-do="signin">Sign in with Google</button></div><p class="fine" role="status">' + esc(note || 'Your decks and settings are kept with your account, and other players can\u2019t see them. You choose the name they see.') + '</p><p class="fine"><a href="privacy.html">Privacy notice</a></p><p class="by">Created by <b>' + esc(MAKER) + '</b></p></div>' + SCENE + '</div>'; $('.go', app).focus({ focusVisible: false });
  app.onclick = async e => { const b = e.target.closest('[data-do=signin]'); if (!b) return; b.disabled = true; try { await A.begin(); if (await A.signIn()) { b.textContent = 'Getting your decks\u2026'; return await inside(); } b.disabled = false; } catch (x) { door(/^(Your browser|Couldn|Google)/.test(x.message) ? x.message : 'Couldn\u2019t reach the sign-in service. Check your connection and try again.'); } };
}
/** Signed in: open your own storage, then the opening screen or a friend's table. */
async function inside() { await A.enter(); startPeople(() => ($('.table') ? 'game' : atTable() ? 'table' : '')); const hello = greet().catch(() => {}); if (invited()) { await hello; await arrive(); } else { await opening(); await hello; redraw(); welcome().catch(() => {}); } }
/** Someone with no decks and no game yet is new: offer the tutorial, once. */
async function welcome() { if (localStorage.getItem('gf_toured')) return; await load(); if (decks.length || index.players.length || A.copying().name || saved) return; if (tab !== 'home' || !$('.home nav', app) || $('.dlg')) return; offerLesson(lesson, toured); }
const toured = () => localStorage.setItem('gf_toured', '1');
function lesson() { toured(); startLesson(async end => { document.title = 'Goldfish'; await load(); go(atTable() ? 'tables' : end && !every().length ? 'add' : 'play'); if (end) toast(every().length ? 'You\u2019re ready. Pick a deck to play.' : 'You\u2019re ready. Now add a deck.'); }); }
/** The home screen, right away. Decks load behind it. */
async function opening() { saved = (await D.getKv('game')) || null; go('home'); const was = loaded; await load(); if (!was || tab === 'home') redraw(); }
async function load() { [decks, saved, index, precons] = await Promise.all([D.allDecks(), D.getKv('game'), A.archidekt(), D.preconIndex()]); all = shelves(decks, index.players); loaded = true; }
/** Back from a game: to the decks, or to the home screen. */
async function home(to) {
  if (to === 'main') { document.title = 'Goldfish'; return opening().catch(broken); }
  document.title = 'Goldfish';
  await load(); go('play');
}
const TABS = [['home', 'Home'], ['play', 'Play'], ['tables', 'Tables'], ['friends', 'Friends'], ['stats', 'Stats'], ['add', 'Decks and Sleeves'], ['settings', 'Settings']];
/** The pages inside a tab. The first one is where the tab opens. */
const SUBS = { add: [['', ['Add Decks', 'Sleeves']]], settings: [['Settings', ['Account', 'Decks to show', 'Options', 'Sound']], ['Help', ['FAQ', 'Features']], ['Goldfish', ['Install', 'Share', 'About']]] };
const subs = (t, cls) => '<div class="' + cls + '" role="group" aria-label="' + TABS.find(x => x[0] === t)[1] + '">' + SUBS[t].map(([g, l]) => (g ? '<b>' + g + '</b>' : '') + l.map(n => '<button data-do="page" data-page="' + n + '" aria-pressed="' + (n === page) + '">' + titleOf(n) + '</button>').join('') + (g === 'Help' ? '<button data-do="lesson">Tutorial</button>' : '')).join('') + '</div>';
const FOOT = '<footer>Goldfish ' + APP_VERSION + ', created by ' + esc(MAKER) + '. Card data and images come from Scryfall, decks from Archidekt, precon decklists from MTGJSON. Unofficial Fan Content permitted under the Fan Content Policy. Not approved/endorsed by Wizards. Portions of the materials used are property of Wizards of the Coast. \u00a9Wizards of the Coast LLC.</footer>';
const every = () => all.flatMap(s => s.decks), cmdOf = d => d.cmd.map(n => n.split(' // ')[0]).join(' + '), count = (n, w) => n + ' ' + w + (n === 1 ? '' : 's');
const pic = (url, name) => (url ? '<img src="' + esc(url) + '" alt="" loading="lazy" decoding="async">' : '<i class="blank" aria-hidden="true">' + esc(name[0] || '?') + '</i>');
function go(t, sub) { if (atGame()) return; setScene('home'); tab = t; find = ''; picking = false; picked.clear(); page = SUBS[t] ? sub || SUBS[t][0][1][0] : ''; draw(); scrollTo(0, 0); watch(); if (t === 'stats') { games = null; draw(); myGames().then(l => { games = l; if (tab === 'stats' && $('.home nav', app)) draw(); }, () => { games = []; }); } }
const soon = f => () => (loaded ? f() : '<p class="soft">Loading your decks\u2026</p>');
const VIEWS = { home: homeTab, play: soon(playTab), tables: tablesTab, friends: friendsTab, stats: () => statsPage(games), add: soon(addTab), settings: soon(settingsTab) };
/** Draws the page again, unless someone is typing or playing. */
const redraw = () => { if ($('.home nav', app) && !(app.contains(document.activeElement) && document.activeElement.matches('input, textarea'))) draw(); };
/** The home screen: what you can do now, and who's around. */
function homeTab() {
  const at = atTable(), seat = !at && seated();
  return '<section class="splash in"><div class="say"><h2>' + (named() ? 'Ready to play, ' + esc(myName()) + '?' : 'Ready to play?') + '</h2><div class="row"><button class="go" data-do="' + (saved ? 'resume' : 'in') + '">' + (saved ? 'Resume game' : 'Play') + '</button>' + (saved ? '<button data-do="in">Your decks</button>' : '') + '<button data-do="' + (seat ? 'rejoin' : 'tables') + '">' + (at ? 'Go to your table' : seat ? 'Back to your table' : 'Play with friends') + '</button></div><p class="by">Created by <b>' + esc(MAKER) + '</b></p></div>' + SCENE + '</section>' + installCard() +
    '<div class="trio"><section class="box"><h2>Tables</h2>' + (at ? '<p class="soft">Your table is open while you look around. It\u2019s on the Tables tab.</p><button data-do="tables">Go to your table</button>' : '<div data-live="list"></div><button data-do="tables">See all tables</button>') + '</section><section class="box"><h2>Online now</h2><div data-people="few"></div></section><section class="box"><h2>Friends</h2><div data-people="pals"></div></section></div>';
}
function draw() {
  if (atGame()) return;
  app.onclick = click; app.onsubmit = submit; app.onchange = change; app.oninput = e => { if (e.target.id === 'dq') { find = e.target.value; sift(); } };
  app.innerHTML = '<div class="home"><header><h1>gold<i>fish</i></h1><nav aria-label="Main">' + TABS.map(([k, n]) => '<button data-do="tab" data-tab="' + k + '"' + (k === tab ? ' aria-current="page"' : '') + '>' + n + (k === 'tables' ? '<i data-live="count"></i>' : k === 'friends' ? '<i data-people="count"></i>' : '') + '</button>').join('') + '</nav></header><main class="tab-' + tab + '">' +
    VIEWS[tab]() + '</main><p class="soft say" role="status">' + esc(busy) + '</p>' + FOOT + '</div>';
  app.querySelectorAll('img').forEach(i => { i.onerror = () => { i.hidden = true; }; }); if ($('#hn')) parts(); if (tab === 'tables') tableDrawn(); const pc = $('.precons', app); if (pc) $('summary', pc).onclick = () => localStorage.setItem('gf_precons', pc.open ? 'shut' : 'open'); sift(); lookForTables(); lookForPeople(); fingers(app); const at = $('.home nav [aria-current]', app), nav = at && at.parentNode; if (nav && nav.scrollWidth > nav.clientWidth) nav.scrollLeft = at.offsetLeft - nav.offsetLeft - (nav.clientWidth - at.offsetWidth) / 2;
}

/* ---------- play ---------- */
const ico = p => '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true">' + p + '</svg>', HEART = '<path d="M12 20.500S3.500 15.300 3.500 9.200A4.700 4.700 0 0 1 12 6.600a4.700 4.700 0 0 1 8.500 2.600C20.500 15.300 12 20.500 12 20.500Z"/>', CHART = '<path d="M5 20v-7M12 20V5M19 20v-11"/>', FOLDER = '<path d="M3.500 6.500h6l2 2.500h9v10h-17z"/>';
function playTab() {
  const h = hiding(), l = shown(all, h), n = l.reduce((k, s) => k + s.decks.length, 0), gone = every().length - n; const own = yours(l), fav = favorites(); l.unshift(...own); if (!l.some(s => s.key === chip)) chip = '';
  const tile = d => '<article data-deck-id="' + esc(d.id) + '" class="deck' + (d.n < 7 ? ' empty' : '') + (picked.has(d.id) ? ' picked' : '') + '" data-find="' + esc((d.name + ' ' + d.cmd.join(' ')).toLowerCase()) + '"><div class="art">' + pic(d.art, d.name) + '</div><div class="in"><b title="' + esc(d.name) + '">' + esc(d.name) + '</b><small>' + esc(cmdOf(d) || (d.n < 7 ? 'Nothing in it yet' : 'No commander')) + (d.n >= 7 && d.n < 86 && d.cmd.length ? ' \u00b7 ' + d.n + ' cards' : '') + '</small></div>' + (picking ? '<button class="over" data-do="pick" data-id="' + esc(d.id) + '" aria-pressed="' + picked.has(d.id) + '" aria-label="Select ' + esc(d.name) + '"></button><i class="tickmark" aria-hidden="true">' + ico('<path d="M5 12.500l4.500 4.500L19 7.500"/>') + '</i></article>' : '<button class="over" data-do="play" data-id="' + esc(d.id) + '" aria-label="Play ' + esc(d.name) + '"' + (d.n < 7 ? ' disabled' : '') + '><span>Play</span></button>' + '<div class="marks"><button data-do="heart" data-id="' + esc(d.id) + '" aria-pressed="' + fav.includes(d.id) + '" title="Favorite" aria-label="Favorite ' + esc(d.name) + '">' + ico(HEART) + '</button><button data-do="file" data-id="' + esc(d.id) + '" title="Put in a folder" aria-label="Put ' + esc(d.name) + ' in a folder">' + ico(FOLDER) + '</button>' + (d.n < 7 ? '' : '<button data-do="look" data-id="' + esc(d.id) + '" title="Overview and practice hands" aria-label="Look inside ' + esc(d.name) + '">' + ico(CHART) + '</button>') + '</div>' + (d.src ? '' : '<button class="rid" data-do="remove" data-id="' + esc(d.id) + '" aria-label="Remove ' + esc(d.name) + '" title="Remove">\u00d7</button>') + '</article>');
  return '<div data-live="line"></div>' + (saved ? '<div class="resume"><div><b>Game in progress</b><div class="soft">Turn ' + saved.state.turn.n + ' \u00b7 ' + esc(saved.state.seats.map(s => s.name).join(' vs. ')) + '</div></div><button class="go" data-do="resume">Resume</button></div>' : '') +
    (n ? '<div class="tools"><h2>' + (picking ? 'Select decks' : 'Pick your deck') + '</h2><button data-do="picking" aria-pressed="' + picking + '">' + (picking ? 'Stop selecting' : 'Select decks') + '</button><button data-do="newfolder">New folder</button><button data-do="sleeves">Sleeves</button><input id="dq" type="search" autocomplete="off" placeholder="Find a deck or commander" aria-label="Find a deck or commander" value="' + esc(find) + '"></div>' + (l.length > 1 ? '<div class="chipbar" role="group" aria-label="Folder">' + [['', 'All', n]].concat(l.map(s => [s.key, s.name + (s.who ? ' (' + s.who + ')' : ''), s.decks.length])).map(([k, t, c]) => '<button data-do="chip" data-k="' + esc(k) + '" aria-pressed="' + (k === chip) + '">' + esc(t) + ' <i>' + c + '</i></button>').join('') + '</div>' : '') +
      l.map(s => '<section class="shelf" data-key="' + esc(s.key) + '"><h3>' + esc(s.name) + (s.who ? ' <span class="soft">' + esc(s.who) + '</span>' : '') + (s.mine ? '<button class="plain" data-do="edit" data-k="' + esc(s.key) + '">Edit</button>' : '') + '</h3><div class="decks">' + (s.decks.map(tile).join('') || '<p class="soft">Nothing in here yet. Click Edit to choose decks.</p>') + '</div></section>').join('') + '<p class="soft none" hidden>No decks match that.</p>'
      : '<div class="box first"><h2>' + (gone ? 'Every deck is hidden' : 'No decks yet') + '</h2><p class="soft">' + (gone ? 'Choose which folders to show.' : A.copying().waiting ? 'Your Archidekt decks are on their way. It usually takes less than half an hour. You can play a precon meanwhile.' : 'Bring your decks from Archidekt, add a precon, or paste a decklist.') + '</p><button class="go" data-do="tab" data-tab="' + (gone ? 'settings" data-page="Decks to show' : 'add') + '">' + (gone ? 'Choose folders' : 'Add decks') + '</button>' + (gone ? '' : ' <button data-do="lesson">Try the tutorial</button>') + '</div>') +
    (n && gone ? '<p class="soft">' + count(gone, 'deck') + ' hidden. <button class="link" data-do="tab" data-tab="settings" data-page="Decks to show">Choose folders</button></p>' : '') + (picking && n ? '<div class="pickbar" role="group" aria-label="Selected decks"></div>' : '');
}
/** What can be done with the decks that are selected. */
function pickBar() {
  const b = $('.pickbar', app); if (!b) return; const n = picked.size, f = folders().find(x => x.id === chip), some = !!f && f.decks.some(i => picked.has(i)), l = inView(), whole = l.length > 0 && l.every(i => picked.has(i));
  b.innerHTML = '<b aria-live="polite">' + (n ? count(n, 'deck') + ' selected' : 'Click the decks you want') + '</b><button data-do="pickall"' + (l.length ? '' : ' disabled') + '>' + (whole ? 'Select none' : 'Select all ' + l.length + ' shown') + '</button>' + (f ? '<button data-do="unfile"' + (some ? '' : ' disabled') + '>Take out of ' + esc(f.name) + '</button>' : '') + '<button class="go" data-do="filemany"' + (n ? '' : ' disabled') + '>Put in a folder</button><button class="plain" data-do="picking">Cancel</button>';
}
/** The decks on screen, given the search and the chosen folder. */
const inView = () => [...new Set([...app.querySelectorAll('.shelf:not([hidden]) .deck:not([hidden])')].map(e => e.dataset.deckId))];
function pick(ids, on) { ids.forEach(i => { if (on) picked.add(i); else picked.delete(i); }); app.querySelectorAll('.deck').forEach(e => { const v = picked.has(e.dataset.deckId); e.classList.toggle('picked', v); const o = $('.over', e); if (o) o.setAttribute('aria-pressed', v); }); pickBar(); }
const donePicking = () => { picking = false; picked.clear(); draw(); };
/** Every selected deck goes into one folder: one you have, or a new one. */
function fileMany(b) {
  const ids = [...picked], r = b.getBoundingClientRect(), l = folders(), put = f => { const n = ids.filter(i => !f.decks.includes(i)).length; keepFolder(Object.assign({}, f, { decks: f.decks.concat(ids) })); donePicking(); toast(n ? count(n, 'deck') + ' put in ' + f.name : 'They were already in ' + f.name); };
  menu(r.left, r.top - 8 - Math.min(400, 40 * (l.length + 1)), l.map(f => [f.name, '', () => put(f)]).concat(l.length ? [null] : [], [['New folder\u2026', '', () => folderBox(null, ids)]]));
}
/** Shows only what matches the search and the chosen folder. */
function sift() {
  const q = find.toLowerCase().trim(); app.querySelectorAll('.found button').forEach(b => { b.hidden = !b.textContent.toLowerCase().includes(q); }); if (q) { const p = $('.precons', app); if (p) p.open = true; } if (tab !== 'play') return;
  let any = false; app.querySelectorAll('.shelf').forEach(s => { let some = false; s.querySelectorAll('.deck').forEach(d => { const ok = d.dataset.find.includes(q); d.hidden = !ok; if (ok) some = true; }); s.hidden = (!some && (q !== '' || s.querySelector('.deck'))) || (chip !== '' && s.dataset.key !== chip); if (!s.hidden) any = true; }); const no = $('.none', app); if (no) no.hidden = any; pickBar();
}

/** Makes a folder, or changes one: its name and which decks are in it. */
function folderBox(f, first) {
  const l = shown(all, hiding()), on = new Set(f ? f.decks : first || []);
  const m = modal('<h2>' + (f ? 'Edit folder' : 'New folder') + '</h2><form class="fold"><label>Name<input name="name" maxlength="40" autocomplete="off" required autofocus value="' + esc(f ? f.name : '') + '"></label><label>Decks<input type="search" id="fq" autocomplete="off" placeholder="Find a deck or commander"></label><div class="list">' + l.map(s => '<div><b>' + esc(s.name) + '</b>' + s.decks.map(d => '<label class="tick" data-find="' + esc((d.name + ' ' + d.cmd.join(' ')).toLowerCase()) + '"><input type="checkbox" value="' + esc(d.id) + '"' + (on.has(d.id) ? ' checked' : '') + '><span>' + esc(d.name) + (d.cmd.length ? '<small>' + esc(cmdOf(d)) + '</small>' : '') + '</span></label>').join('') + '</div>').join('') + '</div><div class="row"><button class="go">' + (f ? 'Save' : 'Make folder') + '</button>' + (f ? '<button type="button" data-do="bin">Delete folder</button>' : '') + '<button type="button" class="plain" data-do="close">Cancel</button></div></form>', { bin: () => { dropFolder(f.id); closeModal(); draw(); toast('Folder deleted. The decks are still there.'); } });
  $('#fq', m).oninput = e => { const q = e.target.value.toLowerCase().trim(); m.querySelectorAll('.list label').forEach(x => { x.hidden = !x.dataset.find.includes(q); }); m.querySelectorAll('.list > div').forEach(x => { x.hidden = !x.querySelector('label:not([hidden])'); }); };
  $('form', m).onsubmit = e => { e.preventDefault(); const name = e.target.elements.name.value; if (!name.trim()) return; const seen = [...m.querySelectorAll('.list input')], gone = (f ? f.decks : []).filter(i => !seen.some(x => x.value === i)); const x = keepFolder({ id: f && f.id, name: name, decks: seen.filter(y => y.checked).map(y => y.value).concat(gone) }); closeModal(); if (!f) { chip = x.id; if (first) { picking = false; picked.clear(); } } draw(); }; // decks you can't see right now stay in it
}
function fileMenu(b, id) { const r = b.getBoundingClientRect(), l = folders(); menu(r.left, r.bottom + 6, l.map(f => [(f.decks.includes(id) ? '\u2713 ' : '') + f.name, '', () => { keepFolder(Object.assign({}, f, { decks: f.decks.includes(id) ? f.decks.filter(x => x !== id) : f.decks.concat(id) })); draw(); }]).concat(l.length ? [null] : [], [['New folder\u2026', '', () => folderBox(null, [id])]])); }

/* ---------- add decks ---------- */
function addTab() {
  const bar = subs('add', 'chipbar'); if (page === 'Sleeves') return bar + '<section class="page"><h2>Sleeves</h2>' + settingsPage('Sleeves') + '</section>';
  const archi = '<section class="box">' + archidektBox() + '</section>', paste = '<section class="box"><h2>Paste a decklist</h2><form data-f="text"><label>Deck name<input name="name" autocomplete="off" placeholder="Optional"></label><label>Cards<textarea name="text" rows="9" required placeholder="Commander&#10;1 Krenko, Mob Boss&#10;&#10;Deck&#10;1 Sol Ring&#10;30 Mountain"></textarea></label><div class="row"><button class="go">Add deck</button><button type="button" data-do="pickfile">Open a file\u2026</button></div><input type="file" id="df" accept=".txt,.csv,.dek,.cod,.dec,.mwDeck,text/plain,text/csv" hidden></form><p class="soft">Works with exports from Moxfield, Archidekt, TappedOut, Deckstats, MTGGoldfish, ManaBox, EDHREC, Arena, Magic Online and Cockatrice.</p><details class="how"><summary>How do I copy my deck from Moxfield?</summary><p>Open your deck on Moxfield, choose <b>More</b>, then <b>Export</b>, and copy the text. Paste it here. Other sites have an Export or Download button too.</p></details></section>'; // whichever you use comes first
  return bar + '<div class="cols"><section><details class="precons"' + (localStorage.getItem('gf_precons') === 'shut' ? '' : ' open') + '><summary><h2>Commander precons <span class="soft">' + (precons.length || '') + '</span></h2></summary><div class="tools"><input id="dq" type="search" autocomplete="off" placeholder="Find a precon or commander" aria-label="Find a precon or commander" value="' + esc(find) + '"></div><div class="found">' + (precons.map(x => '<button data-do="add" data-id="' + esc(x.id) + '"><span class="thumb">' + pic(artOf(x.art), x.name) + '</span><span class="what"><b>' + esc(x.name) + '</b><small>' + esc(x.cmd.join(' + ')) + '</small><small>' + esc(x.set + ', ' + x.released.slice(0, 4)) + '</small></span><span class="soft">' + (decks.some(d => d.id === 'a' + x.id) ? 'Added' : 'Add') + '</span></button>').join('') || '<p class="soft">The precon list couldn\u2019t be loaded. Check your connection and reload the page.</p>') + '</div></details></section><aside>' + (A.copying().name ? [archi, paste] : [paste, archi]).join('') + '' +
    '</aside></div>';
}

/* ---------- your account ---------- */
const when = t => new Date(t).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
/** Which Archidekt account your decks come from, and how that's going. */
function archidektBox() {
  const c = A.copying(), n = (index.players[0] || { decks: [] }).decks.length;
  return '<h2>Your Archidekt decks</h2><form data-f="archidekt"><label>Archidekt username<input name="who" autocomplete="off" spellcheck="false" value="' + esc(c.name) + '" placeholder="Your username, or a link to your page"></label><div class="row"><button class="' + (c.name ? '' : 'go') + '">' + (c.name ? 'Save' : 'Get my decks') + '</button>' + (c.name && !c.waiting ? '<button type="button" data-do="again">Check for changes now</button>' : '') + '</div></form><p class="soft">' +
    (!c.name ? 'Your public decks are copied to your account and kept up to date. Private and unlisted decks can\u2019t be copied, but you can paste them.' : c.waiting ? 'Your decks are on their way. It usually takes less than half an hour, and you can close this page meanwhile.' : c.problem === 'none' ? 'Archidekt has no public decks under that name. Check the spelling, and that your decks are public.' : (c.problem ? 'Archidekt couldn\u2019t be reached last time, so this may be out of date. ' : '') + count(n, 'deck') + ' copied. Last checked ' + esc(when(c.at)) + '. Changes show up within a few hours.') + '</p>';
}
function accountBox() { return '<div class="mecard">' + avatar(myName(), myPhoto(), 'xl') + '<div><b>' + esc(named() ? myName() : 'No username yet') + '</b><span class="soft">What other players see' + (borrowed() ? '. It\u2019s from your Google account' : '') + '</span></div><button data-do="me">' + (named() ? 'Edit' : 'Choose a username') + '</button></div><p>Signed in as <b>' + esc(A.me.email || A.me.name) + '</b><br><span class="soft">Other players can\u2019t see this.</span></p><div class="row"><button data-do="signout">Sign out</button><button data-do="mydata">Download my data</button><button class="plain" data-do="erase">Delete my account</button></div><p class="soft">Your account keeps your decks, settings, stats and Archidekt username. Other players can\u2019t see them, but whoever runs Goldfish could look them up. A game in progress stays in this browser. More in the <a href="privacy.html" target="_blank" rel="noopener">privacy notice</a>.</p>'; }
async function follow(v) { const n = v.trim() && A.userIn(v); if (v.trim() && !n) return toast('That doesn\u2019t look like an Archidekt username.'); try { await A.follow(n); await load(); draw(); toast(n ? 'Your decks are on their way' : 'Your Archidekt decks are no longer copied'); watch(); } catch (e) { toast('Couldn\u2019t save that. Check your connection and try again.'); } }
let eye = 0;
/** While decks are on their way, looks once a minute whether they've arrived. */
function watch() { clearTimeout(eye); if (!A.copying().waiting) return; eye = setTimeout(async () => { if (!$('.home nav', app)) return watch(); await load().catch(() => {}); if (!A.copying().waiting && $('.home nav', app)) { redraw(); toast(A.copying().problem ? 'No decks came from Archidekt. See Decks and Sleeves.' : 'Your Archidekt decks are here'); } watch(); }, 60000); }

/* ---------- settings: one page at a time, chosen on the left ---------- */
function settingsTab() {
  const body = { Account: accountBox, 'Decks to show': foldersBox }[page];
  return '<div class="sets">' + subs('settings', 'sidenav') + '<section class="page' + (page === 'Account' ? ' acct' : '') + '"><h2>' + titleOf(page) + '</h2>' + (body ? body() : settingsPage(page)) + '</section></div>';
}
function foldersBox() {
  const h = hiding(); return '<p class="soft">Untick a folder to hide its decks and commanders everywhere, from you and from opponents. New decks you put in a hidden folder stay hidden too.</p><div class="row"><button data-do="showall">Show all</button><button data-do="hideall">Hide all</button><span class="soft" id="hn"></span></div><div class="folders">' +
    all.map(s => '<details data-key="' + esc(s.key) + '"><summary><input type="checkbox" data-folder="' + esc(s.key) + '" aria-label="Show ' + esc(s.name) + '"' + (h.folders.includes(s.key) ? '' : ' checked') + '><span class="fan">' + s.decks.filter(d => d.art).slice(0, 3).map(d => pic(d.art, d.name)).join('') + '</span><span class="what"><b>' + esc(s.name) + '</b><small>' + (s.who ? esc(s.who) + ' \u00b7 ' : '') + '<span class="tally"></span></small></span></summary><div class="in">' + s.decks.map(d => '<label class="tick"><input type="checkbox" data-hide="' + esc(d.id) + '"' + (h.decks.includes(d.id) ? '' : ' checked') + '><span>' + esc(d.name) + (d.cmd.length ? '<small>' + esc(cmdOf(d)) + '</small>' : '') + '</span></label>').join('') + '</div></details>').join('') + '</div>';
}
/** Counts, half-ticked folders, and decks greyed out under a hidden folder. */
function parts() {
  const h = hiding(), n = every().filter(d => isShown(d, h)).length; $('#hn').textContent = n + ' of ' + count(every().length, 'deck') + ' shown';
  app.querySelectorAll('[data-key]').forEach(x => { const s = all.find(y => y.key === x.dataset.key), on = s.decks.filter(d => isShown(d, h)).length, box = $('[data-folder]', x), off = h.folders.includes(s.key); box.checked = !off && on > 0; box.indeterminate = !off && on > 0 && on < s.decks.length; $('.tally', x).textContent = off || !on ? 'Hidden, ' + count(s.decks.length, 'deck') : on < s.decks.length ? on + ' of ' + count(s.decks.length, 'deck') : count(on, 'deck'); x.classList.toggle('off', off || !on); x.querySelectorAll('[data-hide]').forEach(b => { b.checked = !off && !h.decks.includes(b.dataset.hide); }); });
}
function change(e) {
  if (tab === 'tables' && atTable()) return tableChange(e); const t = e.target; if (optionChanged(t)) return; if (t.id === 'df') { const x = t.files[0], f = t.form; if (x && x.size < 3e6) x.text().then(v => { f.elements.text.value = v; if (!f.elements.name.value) f.elements.name.value = x.name.replace(/\.\w+$/, ''); }); t.value = ''; return; } const h = hiding(), s = t.dataset.folder ? all.find(x => x.key === t.dataset.folder) : t.dataset.hide ? all.find(x => x.decks.some(d => d.id === t.dataset.hide)) : null; if (!s) return; const ids = s.decks.map(d => d.id), F = h.folders.filter(k => k !== s.key);
  if (t.dataset.folder) { h.folders = t.checked ? F : F.concat(s.key); h.decks = h.decks.filter(i => !ids.includes(i)); }
  else { if (h.folders.includes(s.key)) { h.folders = F; h.decks = h.decks.concat(ids); } h.decks = [...new Set(h.decks)].filter(i => i !== t.dataset.hide).concat(t.checked ? [] : t.dataset.hide); } // ticking one deck in a hidden folder shows just that one
  keepHiding(h); parts();
}

/** A list that doesn't say who its commander is: ask. */
const pickChief = d => new Promise(ok => {
  const m = modal('<h2>Who\u2019s the commander?</h2><p class="soft">This list doesn\u2019t say. Choose one, or two if they\u2019re partners.</p><div class="list chief">' + d.maybe.map((i, k) => '<label class="tick"><input type="checkbox" value="' + esc(i) + '"' + (i === d.guess ? ' checked' : '') + '><span>' + esc(d.cards[i].name) + '</span></label>').join('') + '</div><div class="row"><button class="go" data-do="ok">Use this</button><button data-do="none">It has no commander</button></div>', { ok: () => { m.querySelectorAll('input:checked').forEach(x => D.crown(d, x.value)); closeModal(); }, none: () => closeModal() }, { stay: true, onclose: ok }); }).then(() => { delete d.maybe; delete d.guess; });

/** Shows progress without redrawing, so nothing being typed is lost. */
function say(t) { busy = t; const el = $('[role=status]', app); if (el) el.textContent = t; }
async function adding(fn) {
  if (busy) return;
  say('Loading\u2026');
  try {
    const d = await fn((a, b) => say('Loading cards: ' + a + ' of ' + b)); if (d.maybe) await pickChief(d); await D.saveDeck(d); busy = ''; find = ''; chip = ''; await home();
    if (d.missing.length) modal('<h2>Some cards weren\u2019t found</h2><p>' + d.missing.map(esc).join('<br>') + '</p><p class="soft">The rest of ' + esc(d.name) + ' was added.</p><div class="row"><button class="go" data-do="close">OK</button></div>'); else toast(d.name + ' is ready');
  } catch (e) { say(''); toast(e.message === 'Failed to fetch' ? 'Couldn\u2019t connect. Check your connection and try again.' : e.message); }
}
function submit(e) {
  e.preventDefault(); const f = e.target, v = Object.fromEntries(new FormData(f));
  if (f.dataset.f === 'join') return joinSubmit(); if (f.dataset.f === 'pal') return addPal(v.who).then(ok => { if (ok) f.reset(); }); if (f.dataset.f === 'archidekt') return follow(v.who); if (f.dataset.f === 'text') return adding(p => D.build(D.fromText(v.text, v.name.trim()), p));
}
function click(e) {
  const b = e.target.closest('[data-do]'); if (!b || (tab === 'tables' && tableClick(b))) return;
  const id = b.dataset.id, d = every().find(x => x.id === id), hide = v => { keepHiding({ folders: v ? all.map(s => s.key) : [], decks: [] }); parts(); };
  (Object.assign(pageDo(app), tablesDo, friendsDo, {
    tab: () => go(b.dataset.tab, b.dataset.page), in: () => go('play'), friends: () => go('friends'), sleeves: () => go('add', 'Sleeves'), page: () => { page = b.dataset.page; draw(); scrollTo(0, 0); const x = $('[data-page="' + page + '"]', app); if (x) x.focus({ focusVisible: false }); }, chip: () => { chip = b.dataset.k; app.querySelectorAll('[data-do=chip]').forEach(x => x.setAttribute('aria-pressed', x === b)); sift(); }, showall: () => hide(false), hideall: () => hide(true),
    me: async () => { if (await editMe()) { draw(); beHere(); } }, ungame: async () => { games = games.filter(g => g.id !== id); draw(); await dropGame(id); toast('Removed from your stats'); },
    heart: () => { heart(id); draw(); }, look: () => lookInside(d, 'deck', () => setup(d)), lesson: lesson, file: () => fileMenu(b, id), newfolder: () => folderBox(null, picking && picked.size ? [...picked] : null), picking: () => { picking = !picking; picked.clear(); draw(); }, pick: () => pick([id], !picked.has(id)), pickall: () => { const l = inView(); pick(l, !l.every(i => picked.has(i))); }, filemany: () => fileMany(b), unfile: () => { const f = folders().find(x => x.id === chip), n = f.decks.filter(i => picked.has(i)).length; keepFolder(Object.assign({}, f, { decks: f.decks.filter(i => !picked.has(i)) })); donePicking(); toast(count(n, 'deck') + ' taken out of ' + f.name); }, edit: () => folderBox(folders().find(f => f.id === b.dataset.k)), pickfile: () => $('#df').click(),
    again: () => follow(A.copying().name), signout: () => goAway().then(() => A.signOut()).catch(() => toast('Couldn\u2019t sign out. Try again.')),
    mydata: async b => { b.disabled = true; try { const u = URL.createObjectURL(new Blob([JSON.stringify(await A.everything(), null, 2)], { type: 'application/json' })), a = document.createElement('a'); a.href = u; a.download = 'goldfish-my-data.json'; a.click(); setTimeout(() => URL.revokeObjectURL(u), 60000); toast('Your data is in your downloads'); } catch (e) { toast('Couldn\u2019t get all of your data. Check your connection and try again.'); } b.disabled = false; },
    erase: () => modal('<h2>Delete your account?</h2><p class="soft">This deletes your username, photo, decks, stats, settings and saved game from Goldfish. Your decks on Archidekt aren\u2019t touched. It can\u2019t be undone.</p><div class="row"><button class="go" data-do="yes">Delete it</button><button data-do="close">Cancel</button></div>', { yes: async () => { closeModal(); hush(); try { await A.erase(); } catch (e) { toast('Couldn\u2019t delete everything. Check your connection and try again.'); } } }),
    resume: () => openTable(saved, home), play: () => setup(d), add: () => adding(p => D.loadArchidekt(id, p)),
    remove: () => modal('<h2>Remove ' + esc(d.name) + '?</h2><p class="soft">It\u2019s removed from your Goldfish account.</p><div class="row"><button class="go" data-do="yes">Remove</button><button data-do="close">Cancel</button></div>', { yes: async () => { closeModal(); await D.deleteDeck(id); home(); } }),
  })[b.dataset.do] || (() => {}))(b);
}
/** Setting up a game. d: the deck you're playing, from the library. */
function setup(d) {
  const cmd = d.cmd.length > 0, kept = JSON.parse(localStorage.getItem('gf_setup') || 'null'), last = kept && kept.v >= 2 ? kept : { os: ['bot:any', 'bot:any', 'bot:any'], ag: [1, 1, 1], it: [1, 1, 1], first: 'any' };
  const pre = precons.map(x => ({ id: 'a' + x.id, name: x.name, cmd: x.cmd, n: x.n, src: x })), sets = [...new Set(precons.map(x => x.set))];
  const lib = shown(all, hiding()), pool = lib.flatMap(s => s.decks), off = new Set(JSON.parse(localStorage.getItem('gf_off') || '[]')), nameOf = s => s.name + (s.who ? ' (' + s.who + ')' : '');
  const usable = fmt => pool.filter(x => !off.has(x.id) && (fmt !== 'commander' ? x.n > 39 : x.cmd.length && x.n > 85));
  const line = x => esc(x.name) + (x.cmd.length ? ' (' + esc(x.cmd.map(n => n.split(' // ')[0]).join(' + ')) + ')' : '') + (x.n < 86 ? ', ' + x.n + ' cards' : '');
  const opts = fmt => fmt === 'shared' ? '<option value="bot:same">Played by the computer</option><option value="both">You play both sides</option><option value="life">Life total only</option>' : '<option value="life">Life total only</option><optgroup label="Played by the computer"><option value="bot:any">Random deck</option>' + (pre.length ? '<option value="bot:pre">Random precon</option><option value="bot:pick">Choose a precon\u2026</option>' : '') + pool.filter(x => !off.has(x.id) && x.n > 6 && (fmt !== 'commander' || x.cmd.length)).map(x => '<option value="bot:' + esc(x.id) + '">' + line(x) + '</option>').join('') + '</optgroup><optgroup label="You play both sides">' + pool.filter(x => x.n > 6).map(x => '<option value="' + esc(x.id) + '">' + esc(x.name) + '</option>').join('') + '</optgroup>';
  const pick = (cls, label, names, v) => '<label>' + label + '<select class="' + cls + '">' + names.map((n, k) => '<option value="' + k + '"' + (k === +v ? ' selected' : '') + '>' + n + '</option>').join('') + '</select></label>';
  const m = modal('<div class="hero">' + pic(d.art, d.name) + '<div><h2>' + esc(d.name) + '</h2><p>' + esc(cmdOf(d)) + '</p></div></div><div class="body"><fieldset class="np"><legend>Players</legend><div>' + [1, 2, 3, 4, 5].map(k => '<label><input type="radio" name="np" value="' + k + '"><span>' + (k === 1 ? 'Just me' : k) + '</span></label>').join('') + '</div></fieldset><div class="setup"><label>Format<select id="fmt">' + Object.entries(FORMATS).map(([k, f]) => '<option value="' + k + '"' + (k === (/dand[a\u00e2]n|forgetful fish/i.test(d.name) ? 'shared' : cmd ? 'commander' : d.n < 55 ? 'limited' : 'sixty') ? ' selected' : '') + '>' + f.name + '</option>').join('') + '</select></label><label>Starting life<input id="life" type="number" min="1" value="20"></label><label>Who goes first<select id="first"><option value="any">Random</option><option value="me">You</option><option value="them">An opponent</option></select></label></div><p class="soft" id="sn">Everyone draws from this one deck, and shares its library and graveyard. A card belongs to whoever plays it. Dand\u00e2n is played this way.</p><div class="oppset">' +
    [0, 1, 2, 3].map(n => '<div class="opprow"><label>Opponent ' + (n + 1) + '<select class="os"></select></label>' + temperPick('ag' + n, last.ag[n] == null ? 1 : last.ag[n]) + pick('it', 'Interaction', ['None', 'Some', 'Lots'], last.it[n] == null ? 1 : last.it[n]) + '<label class="pre">Precon<select class="pc">' + sets.map(t => '<optgroup label="' + esc(t) + '">' + pre.filter(x => x.src.set === t).map(x => '<option value="' + esc(x.id) + '"' + ((last.pc || [])[n] === x.id ? ' selected' : '') + '>' + line(x) + '</option>').join('') + '</optgroup>').join('') + '</select></label>' + '</div>').join('') + '</div>' +
    '<details class="pool"><summary>Decks opponents can use <span class="soft" id="pn"></span></summary><div class="row"><button class="plain" data-do="allon">Allow all</button><button class="plain" data-do="alloff">Allow none</button></div><div class="list">' + lib.map(g => '<b>' + esc(nameOf(g)) + '</b>' + g.decks.map(x => '<label><input type="checkbox" data-deck="' + esc(x.id) + '"' + (off.has(x.id) ? '' : ' checked') + '><span>' + line(x) + '</span></label>').join('')).join('') + '</div></details></div>' +
    (saved ? '<p class="soft">This replaces your game in progress.</p>' : '') + '<p class="bad" id="sx" role="alert"></p><div class="row"><button class="go" data-do="ok">Shuffle up</button><button data-do="look">Look inside the deck</button><button data-do="close">Cancel</button></div>', { look: () => { closeModal(); lookInside(d, 'deck', () => setup(d)); }, allon: () => tick(true), alloff: () => tick(false), ok: async b => {
    if (b.disabled) return; const fail = t => { $('#sx', m).textContent = t; b.disabled = false; b.textContent = 'Shuffle up'; }; b.disabled = true; $('#sx', m).textContent = ''; b.textContent = 'Shuffling\u2026';
    const every_ = [...m.querySelectorAll('.opprow')].map(r => ({ v: $('.os', r).value, pc: $('.pc', r).value, ag: +$('.ag input:checked', r).value, it: +$('.it', r).value })), rows = every_.slice(0, seatsWanted() - 1), fmt = $('#fmt', m).value, life = +$('#life', m).value || 20, first = $('#first', m).value, one = fmt === 'shared'; if (one && d.n < 7 * seatsWanted() + 1) return fail('That deck is too small to share between ' + seatsWanted() + ' players.');
    localStorage.setItem('gf_setup', JSON.stringify({ v: 3, os: one ? last.os : every_.map(r => r.v), ag: every_.map(r => r.ag), it: every_.map(r => r.it), pc: every_.map(r => r.pc), first, np: Object.assign({}, last.np, { [fmt]: seatsWanted() }) }));
    rows.forEach(r => { if (r.v === 'bot:pick') r.v = 'bot:' + r.pc; });
    const seats = [], defs = {}, toks = [], load = e => open(e, (a, z) => { b.textContent = 'Loading ' + e.name.slice(0, 24) + ': ' + a + ' of ' + z; }), roll = n => crypto.getRandomValues(new Uint32Array(1))[0] % n;
    const used = new Set(rows.map(r => r.v.slice(4)).concat(d.id)); let n = 0;
    let gone = [];
    try {
      const own = await load(d); gone = own.missing || []; Object.assign(defs, own.cards); seats.push({ name: one ? myName() || 'Player 1' : own.name, kind: 'deck', deck: { commanders: own.commanders, main: own.main } }); toks.push(own.tokens);
      for (const r of rows) {
        n++; if (one && r.v !== 'life') { const deck = { commanders: own.commanders, main: own.main }, k = seats.filter(y => y.bot).length; seats.push(r.v === 'both' ? { name: 'Player ' + (n + 1), kind: 'deck', deck } : Object.assign(botSeat(own, r.ag, r.it, false), { name: 'Computer' + (k ? ' ' + (k + 1) : '') })); toks.push(own.tokens); continue; }
        const e2 = r.v.startsWith('bot:') || r.v === 'life' ? null : pool.find(y => y.id === r.v), x = e2 && await load(e2);
        if (r.v.startsWith('bot:')) {
          let id = r.v.slice(4); if (id === 'any' || id === 'pre') { const can = id === 'pre' ? pre : usable(fmt); let left = can.filter(y => !used.has(y.id)); if (!left.length) left = can; if (!left.length) return fail('Opponents have no deck to use. Allow at least one full deck' + (fmt === 'commander' ? ' with a commander' : '') + ' below.'); id = left[roll(left.length)].id; used.add(id); }
          const e = pool.concat(pre).find(y => y.id === id), deck = await load(e);
          const seat = botSeat(deck, r.ag, r.it, fmt === 'commander'), twins = seats.filter(y => y.name.startsWith(seat.name)).length; if (twins) seat.name += ' ' + (twins + 1); Object.assign(defs, deck.cards); seats.push(seat); toks.push(deck.tokens);
        } else if (x) { Object.assign(defs, x.cards); seats.push({ name: x.name, kind: 'deck', deck: { commanders: x.commanders, main: x.main } }); toks.push(x.tokens); } else { seats.push({ name: 'Opponent ' + n, kind: 'life' }); toks.push([]); }
      }
    } catch (e) { return fail(e.message === 'Failed to fetch' ? 'Couldn\u2019t load a deck. Check your connection and try again.' : e.message); }
    const able = seats.map((x, k) => k).filter(k => seats[k].kind === 'deck'), others = able.filter(k => k), goes = first === 'me' || !others.length ? 0 : first === 'them' ? others[roll(others.length)] : able[roll(able.length)];
    // in a duel, whoever goes first skips their first draw
    const o = { format: fmt, life: life, first: goes, rolled: first === 'any' && able.length > 1, skipFirstDraw: seats.length === 2 && (goes !== 0 || others.length > 0 || first === 'me') };
    if (!m.isConnected && !$('.dlg')) return; closeModal(); openTable({ state: newGame(seats, Object.assign({ seed: roll(4294967295) }, o)), defs, toks, start: { seats, opts: o } }, home); if (gone.length) toast(count(gone.length, 'card') + ' in ' + d.name + ' couldn\u2019t be found, so ' + (gone.length === 1 ? 'it isn\u2019t' : 'they aren\u2019t') + ' in the deck.', 'OK', () => {});
  } });
  $('#first', m).value = last.first;
  const boxes = () => [...m.querySelectorAll('[data-deck]')], show = () => m.querySelectorAll('.opprow').forEach(r => { const v = $('.os', r).value; r.classList.toggle('sim', v.startsWith('bot:')); r.classList.toggle('picking', v === 'bot:pick'); });
  // redraws the lists of decks, keeping what was picked when it's still allowed
  const lists = want => { const fmt = $('#fmt', m).value; m.querySelectorAll('.os').forEach((x, k) => { const v = want ? want[k] || 'bot:any' : x.value; x.innerHTML = opts(fmt); x.value = v; if (x.selectedIndex < 0) x.selectedIndex = Math.max(0, [...x.options].findIndex(o => o.value === 'bot:any')); }); $('#pn', m).textContent = pool.filter(x => !off.has(x.id)).length + ' of ' + pool.length; show(); };
  const keepOff = () => { boxes().forEach(x => { if (x.checked) off.delete(x.dataset.deck); else off.add(x.dataset.deck); }); localStorage.setItem('gf_off', JSON.stringify([...off])); $('#sx', m).textContent = ''; lists(); };
  function tick(v) { boxes().forEach(x => { x.checked = v; }); keepOff(); }
  $('.pool', m).onchange = keepOff;
  // Commander is a four-player pod, everything else a duel, until you choose otherwise
  function seatsWanted() { return +$('.np input:checked', m).value; }
  const table = () => { const k = seatsWanted(); m.querySelectorAll('.opprow').forEach((r, n) => { r.hidden = n >= k - 1; }); $('.pool', m).hidden = k < 2 || $('#fmt', m).value === 'shared'; $('#sn', m).hidden = $('#fmt', m).value !== 'shared'; $('#first', m).parentElement.hidden = k < 2; };
  const fill = () => { const fmt = $('#fmt', m).value; $('.np input[value="' + ((last.np || {})[fmt] || (fmt === 'commander' ? 4 : 2)) + '"]', m).checked = true; lists(last.os.map(v => v || 'bot:any')); table(); }; $('.np', m).onchange = table;
  fill(); $('#life', m).value = FORMATS[$('#fmt', m).value].life; $('#fmt', m).onchange = e => { $('#life', m).value = FORMATS[e.target.value].life; fill(); }; m.querySelectorAll('.os').forEach(x => { x.onchange = show; });
}
const broken = e => { app.innerHTML = '<div class="home"><h1>Goldfish can\u2019t open its storage</h1><p class="soft">' + esc(e.message || e) + '. Private browsing windows can block it.</p></div>'; };
setUp(async to => { document.title = 'Goldfish'; await load(); go(to || 'play'); }, () => { const l = shown(all, hiding()); return yours(l).filter(s => s.decks.length).concat(l, { name: 'Commander precons', decks: precons.map(x => ({ id: 'a' + x.id, name: x.name, cmd: x.cmd, n: x.n, src: x })) }); }, go);
// an invite link goes straight to the table's code
const arrive = () => load().then(() => { if (!atTable()) go('tables'); }).catch(broken); addEventListener('hashchange', () => { if (A.me && invited() && !atTable() && !$('.table')) arrive(); });
A.begin().then(yes => (yes ? inside().catch(broken) : door()), () => door('Couldn\u2019t reach the sign-in service. Check your connection and try again.'));
