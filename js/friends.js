// The Friends tab: who's online, friend requests, and messages between friends. Only people with a username take part, and only friends can write to each other (firestore.rules).
// online/{uid} says you're here, written again every minute. friends/{two uids} is a pair, from the first request on, with their messages below it.
import { $, esc, toast, modal, closeModal, avatar } from './ui.js';
import { cloud, listener } from './account.js';
import { myName, myPhoto, named, nameMe, borrowed, editMe, onName, keyOf, tidy, clock } from './people.js';
import { play as sound } from './sound.js';

const BEAT = 60000, STALE = 200000, MOST = 50, LONG = 500;
let doing = () => '', online = null, pairs = new Map(), first = true, off = false, stop = null, talking = null; // online: null until it's known. talking: the conversation on screen
const c_ = () => { const c = cloud(); return c && c.prof && c.prof.name ? c : null; }, at = (c, ...p) => c.S.doc(c.db, ...p), idOf = (a, b) => (a < b ? [a, b] : [b, a]).join('_');
/** Pairs, seen from your side. */
const them = x => x.who.find(u => u !== x.me), here = u => (online || []).find(x => x.uid === u), nameOf = x => String((here(them(x)) || {}).name || x.names[them(x)] || '?'), list = f => [...pairs.values()].filter(f).sort((a, b) => !!here(them(b)) - !!here(them(a)) || nameOf(a).localeCompare(nameOf(b)));
const isPal = x => x.status === 'yes', asksMe = x => x.status === 'ask' && x.from !== x.me, asked = x => x.status !== 'yes' && x.from === x.me; // someone who said no is only shown as not having answered
const read = () => { try { return JSON.parse(localStorage.getItem('gf_read')) || {}; } catch (e) { return {}; } }, isNew = x => isPal(x) && x.said > (read()[x.id] || 0) && x.by !== x.me;
function seen(x) { const r = read(); if (!x || !(x.said > (r[x.id] || 0))) return; r[x.id] = x.said; Object.keys(r).forEach(k => { if (!pairs.has(k)) delete r[k]; }); localStorage.setItem('gf_read', JSON.stringify(r)); showPeople(); }

/* ---------- being here ---------- */
/** f(): 'game', 'table' or ''. */
export function startPeople(f) { doing = f; onName(() => { rename(); beHere(); showPeople(); }); setInterval(beHere, BEAT); document.addEventListener('visibilitychange', () => { if (!document.hidden) { beHere(); lookForPeople(); if (talking) seen(pairs.get(talking.id)); } }); beHere(); }
export async function beHere() {
  if (off) return; if (!named()) await nameMe(); const c = c_(); if (!c || off) return; listen(c); if (online === null) lookForPeople(true);
  try { await c.S.setDoc(at(c, 'online', c.uid), { name: c.prof.name, photo: myPhoto(), doing: doing(), at: c.S.serverTimestamp() }); } catch (e) { /* the next beat tries again */ }
}
/** Signing out: off the list at once. */
export async function goAway() { const c = c_(); hush(); if (c) await Promise.race([c.S.deleteDoc(at(c, 'online', c.uid)), new Promise(ok => setTimeout(ok, 2000))]).catch(() => {}); }
/** No more news and no more signs of life: you're leaving. */
export function hush() { off = true; if (stop) stop(); stop = null; }
/** Friendships are kept by account, so they outlast any username. This only brings your name up to date on your friends' lists. */
function rename() { const c = c_(); if (c) pairs.forEach(x => { if (x.names[c.uid] !== c.prof.name) c.S.updateDoc(at(c, 'friends', x.id), { ['names.' + c.uid]: c.prof.name }).catch(() => {}); }); }
let looked = 0, timer = 0;
/** Looks who's online: every half minute where it's shown, otherwise hardly ever. */
export function lookForPeople(now) {
  clearTimeout(timer); timer = setTimeout(() => lookForPeople(), 5000); showPeople(); const c = cloud(); if (off || document.hidden || !c || !document.querySelector('.home nav')) return; const shown = document.querySelector('[data-people=all], [data-people=few], [data-people=pals], [data-people=invite]');
  if (!now && Date.now() - looked < (!shown ? 300000 : online ? 30000 : 5000)) return; looked = Date.now();
  clock().then(d => c.S.getDocs(c.S.query(c.S.collection(c.db, 'online'), c.S.where('at', '>', c.S.Timestamp.fromMillis(Date.now() + d - STALE)), c.S.orderBy('at', 'desc'), c.S.limit(MOST)))).then(l => { online = l.docs.filter(d => d.id !== c.uid).map(d => ({ uid: d.id, name: String(d.data().name), photo: d.data().photo, doing: d.data().doing })).sort((a, b) => a.name.localeCompare(b.name)); showPeople(); }, () => {});
}

/* ---------- news about friends, as it happens ---------- */
let starting = false;
async function listen(c) {
  if (stop || starting || off) return; starting = true;
  try {
    const { F, db } = await listener(); if (off) return; first = true;
    stop = F.onSnapshot(F.query(F.collection(db, 'friends'), F.where('who', 'array-contains', c.uid)), s => { const was = pairs; pairs = new Map(s.docs.map(d => { const x = d.data({ serverTimestamps: 'estimate' }); return [d.id, Object.assign({}, x, { id: d.id, me: c.uid, said: x.said ? x.said.toMillis() : 0 })]; })); news(was, c); first = false; showPeople(); }, () => { stop = null; }); // the next beat starts it again
  } catch (e) { /* the next beat tries again */ } finally { starting = false; }
}
function news(was, c) {
  const open = talking && pairs.get(talking.id); if (talking && (!open || !isPal(open))) { closeModal(); toast('You\u2019re no longer friends.'); } else if (open && !document.hidden) seen(open);
  rename();
  if (first || document.querySelector('#coach')) return;
  pairs.forEach((x, id) => {
    const y = was.get(id), n = nameOf(x), u = them(x); if (y && isPal(x) && isPal(y) && y.names[u] !== x.names[u]) { const o = (online || []).find(z => z.uid === u); if (o) o.name = String(x.names[u]); toast(String(y.names[u]) + ' is now called ' + String(x.names[u])); } if (asksMe(x) && !(y && asksMe(y))) { sound('life', 0, .5); toast(n + ' sent you a friend request', 'Answer', () => answer(x)); }
    else if (isPal(x) && y && asked(y)) { sound('life', 0, .5); toast(n + ' is now your friend', 'Write', () => talkTo(id)); }
    else if (isNew(x) && (!y || x.said > y.said) && !(talking && talking.id === id)) { sound('life', 0, .5); toast('New message from ' + n, 'Read', () => talkTo(id)); }
  });
}
const tried = (p, bad) => p.catch(() => { toast(bad || 'That didn\u2019t work. Check your connection and try again.'); return false; });
const known = async () => named() || await nameMe() || await editMe('Other players need to know who they\u2019re talking to.');
/** Sends a request, or says yes when they've already sent you one. */
async function ask(uid, name) {
  if (!await known()) return false; const c = c_(); if (!c) { toast('Couldn\u2019t connect. Check your connection and try again.'); return false; } beHere(); const id = idOf(c.uid, uid), x = pairs.get(id);
  if (x && isPal(x)) { toast('You\u2019re already friends'); return true; } if (x && x.from === c.uid) { toast('You\u2019ve already asked ' + name); return true; } if (x) return reply(x, 'yes');
  try { const d = await c.S.getDoc(at(c, 'online', uid)); if (d.exists()) name = String(d.data().name); } catch (e) { /* the name we saw will do */ } // they may have changed it a moment ago
  return tried(c.S.setDoc(at(c, 'friends', id), { who: id.split('_'), from: c.uid, status: 'ask', names: { [c.uid]: c.prof.name, [uid]: name } }).then(() => { toast('Friend request sent to ' + name); return true; }));
}
const reply = (x, what) => { const c = c_(); return c ? tried(c.S.updateDoc(at(c, 'friends', x.id), { status: what }).then(() => { if (what === 'yes') toast('You and ' + nameOf(x) + ' are friends'); return true; })) : false; };
const answer = x => modal('<h2>' + esc(nameOf(x)) + ' wants to be your friend</h2><p class="soft">Friends can write to each other.</p><div class="row"><button class="go" data-do="yes">Accept</button><button data-do="no">Decline</button><button class="plain" data-do="close">Later</button></div>', { yes: () => { closeModal(); reply(x, 'yes'); }, no: () => { closeModal(); reply(x, 'no'); } });
/** Someone who may not be online, by username. Gives true once they've been asked. */
export async function addPal(text) {
  const n = tidy(text), c = cloud(); if (!n) { toast('That isn\u2019t a username.'); return false; } if (!c) { toast('Couldn\u2019t connect. Check your connection and try again.'); return false; }
  const d = await tried(c.S.getDoc(at(c, 'names', keyOf(n)))); if (!d) return false; if (!d.exists()) { toast('Nobody has that username.'); return false; } if (d.data().uid === c.uid) { toast('That\u2019s you.'); return false; } return ask(d.data().uid, d.data().name);
}
/** Undoes a friendship, or takes a request back. The messages go too. */
async function part(x) {
  const c = c_(); if (!c) return false; const l = c.S.collection(c.db, 'friends', x.id, 'messages');
  return tried((async () => { if (isPal(x)) for (;;) { const m = await c.S.getDocs(c.S.query(l, c.S.limit(60))); if (!m.docs.length) break; await Promise.all(m.docs.map(d => c.S.deleteDoc(d.ref))); } await c.S.deleteDoc(at(c, 'friends', x.id)); return true; })());
}

/* ---------- a conversation ---------- */
const clockOf = t => { const d = new Date(t), today = new Date().toDateString() === d.toDateString(); return d.toLocaleString(undefined, today ? { timeStyle: 'short' } : { dateStyle: 'medium', timeStyle: 'short' }); };
export function talkTo(id) {
  const x = pairs.get(id); if (!x || !isPal(x)) return; const T = { id: id, end: null }, p = here(them(x));
  const m = modal('<h2>' + avatar(nameOf(x), p && p.photo) + ' ' + esc(nameOf(x)) + '</h2><div class="dm"><div class="lines" role="log" aria-label="Messages"><p class="soft">Loading\u2026</p></div><p class="bad" role="alert"></p><form><input id="dm" maxlength="' + LONG + '" autocomplete="off" placeholder="Write a message" aria-label="Message" autofocus><button class="go">Send</button></form></div><div class="row"><button data-do="close">Done</button></div>', {}, { onclose: () => { if (T.end) T.end(); T.end = null; if (talking === T) talking = null; } });
  m.classList.add('talkbox'); talking = T; seen(x); const box = $('.lines', m), bad = t => { $('.bad', m).textContent = t; };
  listener().then(({ F, db }) => {
    if (talking !== T) return; T.end = F.onSnapshot(F.query(F.collection(db, 'friends', id, 'messages'), F.orderBy('at', 'desc'), F.limit(60)), s => {
      const low = box.scrollHeight - box.scrollTop - box.clientHeight < 60 || !box.dataset.on; box.dataset.on = 1; let last = 0;
      box.innerHTML = s.docs.map(d => d.data({ serverTimestamps: 'estimate' })).reverse().map(y => { const t = y.at ? y.at.toMillis() : Date.now(), when = t - last > 1800000 ? '<p class="soft when">' + esc(clockOf(t)) + '</p>' : ''; last = t; return when + '<p class="' + (y.from === x.me ? 'mine_' : 'theirs') + '">' + esc(y.text) + '</p>'; }).join('') || '<p class="soft">Nothing yet. Say hello.</p>'; if (low) box.scrollTop = 1e6;
    }, () => { if (talking === T) bad('Couldn\u2019t load the messages. Close this and try again.'); });
  }, () => { if (talking === T) bad('Couldn\u2019t load the messages. Close this and try again.'); });
  $('form', m).onsubmit = async e => {
    e.preventDefault(); const i = $('#dm', m), text = i.value.trim(), c = c_(); if (!text) return; if (!c) return bad('Couldn\u2019t connect. Check your connection and try again.'); i.value = ''; bad('');
    const b = c.S.writeBatch(c.db), t = c.S.serverTimestamp(); b.set(c.S.doc(c.S.collection(c.db, 'friends', id, 'messages')), { from: c.uid, text: text, at: t }); b.update(at(c, 'friends', id), { said: t, by: c.uid });
    try { await b.commit(); } catch (z) { if (!i.value) i.value = text; bad('That wasn\u2019t sent. Check your connection and try again.'); }
  };
}

/* ---------- on the page ---------- */
const does = p => (!p ? 'Offline' : p.doing === 'game' ? 'In a game' : p.doing === 'table' ? 'At a table' : 'Online'), dot = p => '<i class="dot' + (p ? ' on' : '') + '"></i>', b = (what, id, text, cls) => '<button data-do="' + what + '" data-u="' + esc(id) + '"' + (cls ? ' class="' + cls + '"' : '') + '>' + text + '</button>';
const li = (name, p, small, buttons) => '<li>' + avatar(name, p && p.photo, 'lg') + '<div><b>' + esc(name) + '</b><small>' + small + '</small></div>' + buttons + '</li>', ul = l => '<ul class="tables pals">' + l.join('') + '</ul>', soft = t => '<p class="soft">' + t + '</p>';
const write = x => b('palk', x.id, isNew(x) ? 'New message' : 'Message', isNew(x) ? 'go' : '');
function stranger(p) { const x = [...pairs.values()].find(y => them(y) === p.uid); return li(p.name, p, dot(p) + does(p), !x ? b('palask', p.uid, 'Add friend') : isPal(x) ? write(x) : asksMe(x) ? b('palyes', x.id, 'Accept request', 'go') : x.from === x.me ? '<span class="soft">Request sent</span>' : b('palask', p.uid, 'Add friend')); }
const VIEW = {
  me: () => avatar(myName(), myPhoto(), 'xl') + '<div><b>' + esc(named() ? myName() : 'You don\u2019t have a username yet') + '</b><span class="soft">' + (named() ? (borrowed() ? 'From your Google account. Change it any time.' : 'Everyone signed in can see that you\u2019re online') : 'Choose one so other players know who you are') + '</span></div><button data-do="editme">' + (named() ? 'Edit' : 'Choose a username') + '</button>',
  count: () => { const n = list(asksMe).length + list(isNew).length; return n ? String(n) : ''; },
  few: () => (online === null ? soft(cloud() ? 'Looking\u2026' : 'Can\u2019t connect right now.') : online.length ? ul(online.slice(0, 4).map(stranger)) + b('friends', '', online.length > 4 ? 'See all ' + online.length : 'See everyone') : soft('Nobody else is online right now.')),
  all: () => (online === null ? soft(cloud() ? 'Looking\u2026' : 'Can\u2019t connect right now.') : online.length ? ul(online.map(stranger)) : soft('Nobody else is online right now. When someone opens Goldfish, they show up here.')) + (named() ? '' : soft('Choose a username so others can see you here too.')),
  pals: () => { const l = list(isPal), q = list(asksMe).length; return (q ? soft(q === 1 ? '1 friend request is waiting.' : q + ' friend requests are waiting.') : '') + (l.length ? ul(l.sort((x, y) => isNew(y) - isNew(x)).slice(0, 4).map(x => li(nameOf(x), here(them(x)), dot(here(them(x))) + does(here(them(x))), write(x)))) : q ? '' : soft('Add people you play with, and write to each other.')) + b('friends', '', 'Open Friends'); },
  mine: () => { const q = list(asksMe), l = list(isPal), w = list(asked); return (q.length ? '<h3>Requests</h3>' + ul(q.map(x => li(nameOf(x), here(them(x)), 'Wants to be your friend', b('palyes', x.id, 'Accept', 'go') + b('palno', x.id, 'Decline')))) : '') + (q.length ? '<h3>Friends</h3>' : '') + (l.length ? ul(l.map(x => li(nameOf(x), here(them(x)), dot(here(them(x))) + does(here(them(x))), write(x) + b('palend', x.id, 'Remove', 'plain')))) : '<div class="box">' + soft('No friends here yet. Add someone who\u2019s online, or type their username.') + '</div>') + (w.length ? '<h3>Waiting for an answer</h3>' + ul(w.map(x => li(nameOf(x), here(them(x)), 'Request sent', x.status === 'ask' ? b('palback', x.id, 'Cancel', 'plain') : ''))) : ''); },
};
/** Lists of people that other files draw. */
export const views = VIEW;
/** Everyone else who's online, friends first. known: null while nobody has looked yet. */
export const others = known => (online === null ? (known ? null : []) : online.map(p => Object.assign({ pal: [...pairs.values()].some(x => isPal(x) && them(x) === p.uid) }, p)).sort((a, b) => b.pal - a.pal || a.name.localeCompare(b.name)));
/** Brings every list of people on the page up to date. */
export function showPeople() { document.querySelectorAll('[data-people]').forEach(e => { const t = VIEW[e.dataset.people](); if (e._was !== t) { const had = document.activeElement && e.contains(document.activeElement) && document.activeElement.dataset; e._was = t; e.innerHTML = t; if (had) { const n = [...e.querySelectorAll('button')].find(z => z.dataset.do === had.do && z.dataset.u === had.u); if (n) n.focus(); } } }); }
export function friendsTab() {
  return '<div class="mecard" data-people="me">' + VIEW.me() + '</div>' +
    '<div class="cols"><section><div class="tools"><h2>Your friends</h2></div><div data-people="mine"></div></section><aside><section class="box"><h2>Online now</h2><div data-people="all"></div></section><section class="box"><h2>Add a friend</h2><form data-f="pal"><label>Their username<input name="who" autocomplete="off" spellcheck="false" maxlength="20" required></label><button>Send request</button></form></section></aside></div><p class="soft finer">Only you and your friend can read your messages here, but whoever runs Goldfish could look them up.</p>';
}
const pal = b_ => pairs.get(b_.dataset.u);
export const friendsDo = {
  editme: async () => { if (await editMe()) { beHere(); const m = $('main.tab-friends'); if (m) { m.innerHTML = friendsTab(); showPeople(); } } }, palk: b_ => talkTo(b_.dataset.u), palask: b_ => { const p = here(b_.dataset.u); if (p) ask(p.uid, p.name); }, palyes: b_ => reply(pal(b_), 'yes'), palno: b_ => reply(pal(b_), 'no'), palback: b_ => part(pal(b_)),
  palend: b_ => { const x = pal(b_); modal('<h2>Remove ' + esc(nameOf(x)) + '?</h2><p class="soft">Your messages to each other are deleted for both of you.</p><div class="row"><button class="go" data-do="yes">Remove</button><button data-do="close">Cancel</button></div>', { yes: () => { closeModal(); part(x); } }); },
};
