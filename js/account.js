// Signing in with Google, and what follows you from computer to computer: decks, settings, and your Archidekt username (Firebase).
// Everything is also kept in this browser, so a game never waits for the network.
import * as W from './drawer.js';
import * as D from './decks.js';
import { reloadOpts } from './settings.js';
import { FIREBASE } from './config.js';

const SDK = 'https://www.gstatic.com/firebasejs/13.5.1/firebase-', KEYS = ['gf_opts', 'gf_hide', 'gf_off', 'gf_setup', 'gf_name', 'gf_named', 'gf_livedeck', 'gf_fav', 'gf_folders', 'gf_hands', 'gf_toured', 'gf_read', 'gf_sleeve', 'gf_sleeves'], PER_PERSON = KEYS.concat('gf_live', 'gf_photo', 'gf_livebot');
let app = null, A = null, S = null, auth = null, db = null, prof = null, kept = '', index = null; // prof: what's stored online about you; null until it has been read
/** Who's signed in: { uid, name, email }, or null. */
export let me = null;
/** The online side, for other files: the database, who you are, and what's stored about you. Null when there's no reaching it. */
export const cloud = () => (me && db && S ? { S: S, db: db, uid: me.uid, prof: prof, pass: () => auth.currentUser.getIdToken() } : null);
/** Your username or photo is known: from online, or because you just changed it. */
export function learned(x) { Object.assign(prof || {}, x); if (x.name) localStorage.setItem('gf_name', x.name); if (x.photo !== undefined) { if (x.photo) localStorage.setItem('gf_photo', x.photo); else localStorage.removeItem('gf_photo'); } }

/* ---------- signing in ---------- */
let loading = null;
/** Gets ready, and says who's signed in: they stay signed in until they sign out. Another tab signing out or in reloads this one. */
export const begin = () => loading || (loading = (async () => {
  let K; [K, A, S] = await Promise.all(['app', 'auth', 'firestore-lite'].map(x => import(SDK + x + '.js')));
  const a = app = K.initializeApp(FIREBASE); auth = A.getAuth(a); db = S.getFirestore(a);
  if (localStorage.getItem('gf_emulator')) { A.connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true }); S.connectFirestoreEmulator(db, '127.0.0.1', 8181); } // for tests
  await auth.authStateReady(); A.onAuthStateChanged(auth, u => { if (me && (!u || u.uid !== me.uid)) location.reload(); }); return !!auth.currentUser;
})().catch(e => { loading = null; throw e; }));
let full = null;
/** The bigger version of the database code, which hears about changes as they happen: { F, db }. Only friends and messages need it, so nothing waits for it. */
export const listener = () => full || (full = import(SDK + 'firestore.js').then(F => { const d = F.getFirestore(app); if (localStorage.getItem('gf_emulator')) F.connectFirestoreEmulator(d, '127.0.0.1', 8181); return { F: F, db: d }; }).catch(e => { full = null; throw e; }));
/** Opens Google's window. False when it was closed again. */
export async function signIn() {
  const g = new A.GoogleAuthProvider(); g.setCustomParameters({ prompt: 'select_account' });
  try { await A.signInWithPopup(auth, g); return true; } catch (e) { if (/popup-closed|cancelled-popup|user-cancelled/.test(e.code)) return false; throw new Error(/popup-blocked/.test(e.code) ? 'Your browser blocked Google\u2019s window. Allow pop-ups for this page and try again.' : /network/.test(e.code) ? 'Couldn\u2019t reach Google. Check your connection and try again.' : 'Google sign-in didn\u2019t work. Try again.'); }
}
export async function signOut() { await keepPrefs().catch(() => {}); await A.signOut(auth); }

/* ---------- arriving ---------- */
const at = (...p) => S.doc(db, 'users', me.uid, ...p), soon = (p, ms) => Promise.race([p, new Promise((ok, no) => setTimeout(() => no(new Error('slow')), ms))]);
/** Opens your own storage in this browser and brings it up to date. */
export async function enter() {
  const u = auth.currentUser, was = localStorage.getItem('gf_uid'); me = { uid: u.uid, name: u.displayName || '', email: u.email || '' };
  if (was && was !== u.uid) PER_PERSON.forEach(k => localStorage.removeItem(k)); D.useStore('goldfish-' + u.uid); W.forget();
  if (!localStorage.getItem('gf_moved')) { const x = await D.fromBefore().catch(() => null); if (x) await D.adopt(x); localStorage.setItem('gf_moved', '1'); } // whatever this browser had before there were accounts goes to the first one
  localStorage.setItem('gf_uid', u.uid); index = (await D.getKv('index')) || null; try { await soon(refresh(), 9000); } catch (e) { /* offline: this browser's copy will do */ }
  reloadOpts(); keepPrefs().catch(() => {}); W.catchUp();
}
/** Reads what's online, then swaps whatever is newer in either direction. */
async function refresh() {
  const x = await S.getDoc(at()), p = x.exists() ? x.data() : {}; prof = { archidekt: p.archidekt || '', asked: p.asked ? p.asked.toMillis() : 0, own: p.own || {}, name: p.name || '', photo: p.photo || '' };
  if (p.prefs && !kept) { try { Object.entries(JSON.parse(p.prefs)).forEach(([k, v]) => { if (KEYS.includes(k)) { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, v); } }); } catch (e) { /* not readable: this browser's settings stay */ } kept = prefs(); reloadOpts(); }
  learned({ name: prof.name, photo: prof.photo }); await swap();
}
const pack = l => JSON.stringify(Object.fromEntries(l.map(k => [k, localStorage.getItem(k)])));
/** The rules allow 100,000 characters. A sleeve that no longer fits stays in this browser, so everything else is still saved. */
const prefs = () => { const t = pack(KEYS); return t.length < 99000 ? t : pack(KEYS.filter(k => k !== 'gf_sleeve')); };
/** Settings are saved online a little after they change. */
async function keepPrefs() { if (!me || !prof) return; const now = prefs(); if (now === kept) return; await S.setDoc(at(), { prefs: now }, { merge: true }); kept = now; }
if (typeof document !== 'undefined') { setInterval(() => keepPrefs().catch(() => {}), 15000); document.addEventListener('visibilitychange', () => { if (document.hidden) keepPrefs().catch(() => {}); }); }

/* ---------- saved sleeves: one small document each, beside the decks ---------- */
Object.assign(W.online, {
  list: () => keepPrefs().catch(() => {}),
  put: (id, v) => S.setDoc(at('own', id), { savedAt: Date.now(), json: JSON.stringify({ sleeve: v }) }), drop: id => S.deleteDoc(at('own', id)),
  get: async id => { const x = await soon(S.getDoc(at('own', id)), 8000); return x.exists() ? JSON.parse(x.data().json).sleeve : null; },
});

/* ---------- decks you add yourself ---------- */
/** Sends waiting changes, then fetches decks added on another computer and drops those removed there. */
async function swap() {
  const todo = (await D.getKv('todo')) || {}, here = new Map((await D.allDecks()).map(d => [d.id, d]));
  for (const [id, what] of Object.entries(todo)) {
    const d = here.get(id);
    if (what === 'put' && d) { const json = JSON.stringify(d); if (json.length > 850000) continue; await S.setDoc(at('own', id), { savedAt: d.savedAt || 1, json: json }); await S.setDoc(at(), { own: { [id]: d.savedAt || 1 } }, { merge: true }); prof.own[id] = d.savedAt || 1; }
    else if (what === 'del') { await S.setDoc(at(), { own: { [id]: S.deleteField() } }, { merge: true }); await S.deleteDoc(at('own', id)); delete prof.own[id]; }
    const left = (await D.getKv('todo')) || {}; if (left[id] === what) { delete left[id]; await D.setKv('todo', left); }
  }
  const later = (await D.getKv('todo')) || {};
  await Promise.all(Object.entries(prof.own).map(async ([id, v]) => { const d = here.get(id); if (later[id] || (d && (d.savedAt || 1) === v)) return; const x = await S.getDoc(at('own', id)); if (x.exists()) await D.putDeck(JSON.parse(x.data().json)); }));
  for (const id of here.keys()) if (!(id in prof.own) && !later[id] && !(id in todo)) await D.dropDeck(id);
}
let line = Promise.resolve();
D.source.changed = () => { line = line.then(() => prof && swap()).catch(() => {}); }; // tried again next time you open Goldfish

/* ---------- your Archidekt decks: GitHub copies them here (scripts/sync-decks.mjs) ---------- */
D.source.deck = async id => { const x = await S.getDoc(at('archidekt', String(id))); if (!x.exists()) throw new Error('Couldn\u2019t load that deck. Try again in a minute.'); return JSON.parse(x.data().json); };
/** { players: [{ name, folders, decks }] }, like the table of contents of your Archidekt account. */
export async function archidekt() {
  try { if (!prof) await soon(refresh(), 6000); const x = await soon(S.getDoc(at('archidekt', 'index')), 6000); index = x.exists() ? x.data() : null; await D.setKv('index', index); } catch (e) { /* the last one we saw */ }
  const p = index && index.json && (!prof || same(index.name, prof.archidekt)) ? JSON.parse(index.json) : null; return { players: p && p.decks.length ? [p] : [] };
}
const same = (a, b) => String(a || '').toLowerCase() === String(b || '').toLowerCase();
/** How the copying is going: { name, waiting, at, problem }. */
export const copying = () => { const n = prof ? prof.archidekt : (index && index.name) || '', i = index && same(index.name, n) ? index : null; return { name: n, online: !!prof, waiting: !!n && !!prof && (!i || prof.asked > i.fetchedAt), at: i ? i.fetchedAt : 0, problem: (i && i.problem) || '' }; };
/** A username, from what someone types or a link to their page. */
export const userIn = t => { const s = String(t || '').trim(), m = s.match(/archidekt\.com\/(?:u|user)\/([^/?#]+)/i), n = m ? decodeURIComponent(m[1]) : s; return /^[\w .\-]{2,40}$/.test(n) ? n : ''; };
/** Sets the Archidekt account to copy, or asks for a fresh copy. An empty name stops it. */
export async function follow(name) {
  if (!prof) await soon(refresh(), 6000); await S.setDoc(at(), { archidekt: name, asked: S.serverTimestamp() }, { merge: true }); prof.archidekt = name; prof.asked = (await S.getDoc(at())).data().asked.toMillis();
  if (!name) { const l = await S.getDocs(S.collection(db, 'users', me.uid, 'archidekt')); await Promise.all(l.docs.map(d => S.deleteDoc(d.ref))); }
}
/** Times as text, all the way down, so a copy can be read without this app. */
const readable = v => (v && typeof v.toDate === 'function' ? v.toDate().toISOString() : Array.isArray(v) ? v.map(readable) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, k === 'json' && typeof x === 'string' ? JSON.parse(x) : readable(x)])) : v);
/** A copy of everything kept about you, online and the game in progress in this browser. */
export async function everything() {
  const uid = me.uid, rows = async q => (await S.getDocs(q)).docs.map(d => Object.assign({ id: d.id }, readable(d.data()))), one = async (...p) => { const x = await S.getDoc(S.doc(db, ...p)); return x.exists() ? readable(x.data()) : null; }, mine = k => rows(S.collection(db, 'users', uid, k)), where = (c, k, op) => rows(S.query(S.collection(db, c), S.where(k, op, uid)));
  const [account, archidekt, games, table, online, sent, got, friends, own, game] = await Promise.all([one('users', uid), mine('archidekt'), mine('games'), one('tables', uid), one('online', uid), where('invites', 'from', '=='), where('invites', 'to', '=='), where('friends', 'who', 'array-contains'), Promise.all(Object.keys((prof || {}).own || {}).map(async id => Object.assign({ id: id }, await one('users', uid, 'own', id)))), D.getKv('game')]);
  for (const p of friends) if (p.status === 'yes') { p.messages = []; for (let last = null; ;) { const c = S.collection(db, 'friends', p.id, 'messages'), l = (await S.getDocs(last ? S.query(c, S.orderBy('at'), S.startAfter(last), S.limit(100)) : S.query(c, S.orderBy('at'), S.limit(100)))).docs; p.messages.push(...l.map(d => readable(d.data()))); if (l.length < 100) break; last = l[l.length - 1]; } }
  if (account && typeof account.prefs === 'string') try { account.prefs = JSON.parse(account.prefs); } catch (e) { /* as it is */ }
  return { made: new Date().toISOString(), signIn: { id: uid, name: me.name, email: me.email, photo: auth.currentUser.photoURL, since: auth.currentUser.metadata.creationTime, last: auth.currentUser.metadata.lastSignInTime }, account, decks: own, archidekt, games, table, online, invites: { sent, received: got }, friends, gameInProgress: game || null };
}
/** Deletes everything stored online and in this browser, and the sign-in itself. */
export async function erase() {
  const uid = me.uid, [l, games] = await Promise.all(['archidekt', 'games'].map(x => S.getDocs(S.collection(db, 'users', uid, x)))), own = Object.keys((prof || {}).own || {}).concat(W.saved().map(x => x.id)), name = (prof || {}).name; prof = null; // nothing is saved from here on
  const pals = (await S.getDocs(S.query(S.collection(db, 'friends'), S.where('who', 'array-contains', uid)))).docs; for (const p of pals) if (p.data().status === 'yes') for (;;) { const m = await S.getDocs(S.query(S.collection(db, 'friends', p.id, 'messages'), S.limit(60))); if (!m.docs.length) break; await Promise.all(m.docs.map(d => S.deleteDoc(d.ref))); }
  const asks = (await Promise.all(['to', 'from'].map(k => S.getDocs(S.query(S.collection(db, 'invites'), S.where(k, '==', uid)))))).flatMap(x => x.docs);
  const b = S.writeBatch(db); b.set(at(), {}); if (name) b.delete(S.doc(db, 'names', name.toLowerCase().replace(/[ ._'\-]/g, ''))); await b.commit(); await Promise.all(l.docs.concat(games.docs, pals).map(d => S.deleteDoc(d.ref)).concat(S.deleteDoc(S.doc(db, 'tables', uid)), S.deleteDoc(S.doc(db, 'online', uid)), asks.map(d => S.deleteDoc(d.ref)), own.map(id => S.deleteDoc(at('own', id))))); await S.deleteDoc(at());
  PER_PERSON.concat('gf_uid').forEach(k => localStorage.removeItem(k)); await D.eraseStore(); try { await A.deleteUser(auth.currentUser); } catch (e) { await A.signOut(auth); }
}
