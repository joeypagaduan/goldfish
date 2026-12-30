// What other players can see of you, and what you can see of them: usernames, photos, and the tables that are going on. Also keeps how your games with friends ended.
// Without the online side (offline), your name stays in this browser and there are no tables to see.
import { $, esc, toast, modal, closeModal, avatar } from './ui.js';
import { cloud, learned, me } from './account.js';
import { keyOf, tidy, tries, fromGoogle } from './names.js';
import { getKv, setKv } from './decks.js';
import { APP_VERSION, FIREBASE } from './config.js';

/* ---------- your name and photo ---------- */
export const myName = () => localStorage.getItem('gf_name') || '', myPhoto = () => localStorage.getItem('gf_photo') || '';
/** Whether others have a name for you yet: one you chose, or the one from your Google account. */
export const named = () => { const c = cloud(); return c && c.prof ? !!c.prof.name : !!myName(); };
export { keyOf, tidy };
const online = () => { const c = cloud(); if (!c || !c.prof) throw new Error('Couldn\u2019t connect. Check your connection and try again.'); return c; };
let heard = () => {};
/** f runs whenever you change your username. */
export const onName = f => { heard = f; };
/** first: only for someone who has no name at all, whatever another tab did in the meantime. */
async function claim(name, first) {
  const c = online(), { S, db, uid, prof } = c, key = keyOf(name), old = prof.name ? keyOf(prof.name) : ''; if (name === prof.name) return;
  const other = await S.runTransaction(db, async t => {
    if (first) { const u = await t.get(S.doc(db, 'users', uid)), n = u.exists() && u.data().name; if (n) return n; }
    const at = S.doc(db, 'names', key), x = await t.get(at); if (x.exists() && x.data().uid !== uid) throw new Error('Someone already has that name. Try another.');
    t.set(at, { uid: uid, name: name }); if (old && old !== key) t.delete(S.doc(db, 'names', old)); t.set(S.doc(db, 'users', uid), { name: name }, { merge: true });
  }); learned({ name: other || name }); heard();
}
let naming = null, asking = false;
/** Someone without a username goes by their Google name until they change it. Gives true once they have a name. */
export const nameMe = () => naming || (naming = (async () => {
  const c = cloud(); if (!c || !c.prof) return false; if (c.prof.name) return true;
  for (const n of tries(me.name)) {
    try { await claim(n, true); if (!asking) toast('Other players see you as ' + myName() + '.', 'Change it', () => editMe()); return true; } catch (e) { if (!/^Someone/.test(e.message)) return false; } // no connection: later
  } return false;
})().finally(() => { naming = null; }));
/** Is it still the name from Google? */
export const borrowed = () => { const n = myName(), g = me && fromGoogle(me.name); return !!n && !!g && (n === g || n.replace(/ \d+$/, '') === fromGoogle(me.name, 15)); };
/** Asks someone new for a username, once. Their Google name is filled in, and it's theirs already if they'd rather keep it. */
export async function greet() {
  if (localStorage.getItem('gf_named')) return; asking = true;
  try { if (!await Promise.race([nameMe(), new Promise(ok => setTimeout(ok, 6000))]) || !cloud()) return; if (borrowed() || /^Player \d{4}$/.test(myName())) await editMe('This is what other players see when you\u2019re online or at a table. You can change it any time.', true); localStorage.setItem('gf_named', '1'); } finally { asking = false; }
}
async function setPhoto(v) { const { S, db, uid } = online(); await S.setDoc(S.doc(db, 'users', uid), { photo: v }, { merge: true }); learned({ photo: v }); }
/** Any picture, cut to a small square. Drawing it again also leaves behind where and when it was taken. */
async function shrink(file) {
  const i = await createImageBitmap(file), n = Math.min(i.width, i.height), c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'); g.fillStyle = '#16191e'; g.fillRect(0, 0, 128, 128); g.drawImage(i, (i.width - n) / 2, (i.height - n) / 2, n, n, 0, 0, 128, 128);
  for (const q of [.85, .7, .5, .3]) { const u = c.toDataURL('image/jpeg', q); if (u.length <= 20000) return u; } throw new Error('big');
}
/** Your username and photo. Gives true once they're saved. fresh: someone new is being asked, and can keep what's filled in. */
export const editMe = (why, fresh) => new Promise(ok => {
  let pic = myPhoto(), saved = false; const c = cloud(), start = myName(), new_ = fresh || !named();
  const m = modal('<h2>' + (new_ ? 'Choose your username' : 'Your name and photo') + '</h2>' + (why ? '<p class="soft">' + esc(why) + '</p>' : '') + '<form class="meform"><div class="row pic"><span id="mp"></span><button type="button" data-do="pick">Choose a photo\u2026</button><button type="button" class="plain" data-do="none">Remove photo</button><input type="file" id="mf" accept="image/*" hidden></div><label>Username<input name="n" maxlength="20" autocomplete="off" spellcheck="false" required autofocus value="' + esc(start) + '"></label><p class="bad" role="alert"></p><p class="soft">' + (fresh ? 'A photo is optional.' : 'Anyone signed in can see both while you\u2019re online or at a table. A photo is optional.') + '</p><div class="row"><button class="go">Save</button><button type="button" data-do="close">' + (fresh ? 'Keep \u201c' + esc(start) + '\u201d' : 'Cancel') + '</button></div></form>', { pick: () => $('#mf', m).click(), none: () => { pic = ''; draw(); } }, { onclose: () => ok(saved), stay: !!fresh }); if (fresh) $('[name=n]', m).select();
  const say = t => { $('.bad', m).textContent = t; }, draw = () => { $('#mp', m).innerHTML = avatar($('[name=n]', m).value || '?', pic, 'xl'); $('[data-do=none]', m).hidden = !pic; }; draw(); $('[name=n]', m).oninput = () => { say(''); draw(); };
  $('#mf', m).onchange = async e => { const f = e.target.files[0]; e.target.value = ''; if (!f) return; try { pic = await shrink(f); say(''); draw(); } catch (x) { say('That picture couldn\u2019t be opened. Try a JPEG or PNG.'); } };
  $('form', m).onsubmit = async e => {
    e.preventDefault(); const n = tidy($('[name=n]', m).value), b = $('.go', m); if (!n) return say('Use 2 to 20 letters and numbers. Spaces, dots, dashes, underscores and apostrophes are fine too.'); b.disabled = true;
    try { if (c) { await claim(n); if (pic !== myPhoto()) await setPhoto(pic); } else { localStorage.setItem('gf_name', n); localStorage.setItem('gf_photo', pic); } saved = true; closeModal(); toast('Saved'); }
    catch (x) { b.disabled = false; say(/^(Someone|Couldn)/.test(x.message) ? x.message : 'Couldn\u2019t save that. Check your connection and try again.'); }
  };
});

/* ---------- tables that are going on ---------- */
const BEAT = 45000, STALE = 150000;
let about = null, beat = 0, soon = 0, last = '', pass = '', line = Promise.resolve(), skew = null, tables = [];
/** While you host: get() says what others may know about your table, or null to keep it to yourselves. Without get, the table is gone. */
export function announce(get) { about = get || null; clearInterval(beat); clearTimeout(soon); if (get) beat = setInterval(() => put(true), BEAT); return put(); }
export function changed() { clearTimeout(soon); soon = setTimeout(put, 900); }
const put = again => line = line.then(async () => {
  const c = cloud(), x = about && about(); if (!c || !c.prof) return; const text = x ? JSON.stringify(x) : ''; if (text === last && !(again === true && x)) return; const at = c.S.doc(c.db, 'tables', c.uid);
  if (x) { pass = await c.pass(); await c.S.setDoc(at, { code: x.code, host: c.prof.name, photo: myPhoto(), v: APP_VERSION, at: c.S.serverTimestamp(), json: text }); } else await c.S.deleteDoc(at); last = text;
}).catch(() => { last = '?'; if (!about) { clearTimeout(soon); soon = setTimeout(put, 5000); } }); // while it's open, the next beat tries again
/** Closing the page takes your table off the list right away. The page is going, so this can't wait for the database's own code. */
addEventListener('pagehide', () => {
  const c = cloud(); if (!c || !about || !last || !pass) return; last = '?';
  fetch((localStorage.getItem('gf_emulator') ? 'http://127.0.0.1:8181' : 'https://firestore.googleapis.com') + '/v1/projects/' + FIREBASE.projectId + '/databases/(default)/documents/tables/' + c.uid, { method: 'DELETE', headers: { Authorization: 'Bearer ' + pass }, keepalive: true }).catch(() => {});
});
addEventListener('pageshow', e => { if (e.persisted && about) put(true); });
/** Whether version a came before version b. */
export const older = (a, b) => { const n = v => String(v).split('.').map(Number), x = n(a), y = n(b); for (let k = 0; k < 3; k++) if ((x[k] || 0) !== (y[k] || 0)) return (x[k] || 0) < (y[k] || 0); return false; };
/** How far this computer's clock is off, so a table isn't taken for an old one. */
export async function clock() { if (skew != null) return skew; try { const r = await fetch(location.pathname, { method: 'HEAD', cache: 'no-store' }), d = Date.parse(r.headers.get('date')); skew = d ? d + 1000 * (+r.headers.get('age') || 0) - Date.now() : 0; } catch (e) { return 0; } return Math.abs(skew) < 20000 ? (skew = 0) : skew; }
/** Everyone else's tables, open ones first. One left open in an older version is out: nobody can sit down there. */
export async function findTables() {
  const c = cloud(); if (!c) return tables = []; const now = Date.now() + await clock(), l = await c.S.getDocs(c.S.query(c.S.collection(c.db, 'tables'), c.S.orderBy('at', 'desc'), c.S.limit(40)));
  tables = l.docs.filter(d => d.id !== c.uid).map(d => { const x = d.data(); try { return x.at && now - x.at.toMillis() < STALE ? Object.assign(JSON.parse(x.json), { code: String(x.code), host: String(x.host), photo: x.photo, v: x.v }) : null; } catch (e) { return null; } }).filter(x => x && !older(x.v, APP_VERSION) && Array.isArray(x.seats) && /^[a-z0-9]{8}$/.test(x.code));
  return tables = tables.filter(x => !x.going).concat(tables.filter(x => x.going));
}
export const seenTables = () => tables;

/* ---------- how your games ended ---------- */
// kept: { id: { rec, sent } or { gone: true } }. Whatever couldn't be sent waits for the next time.
let kept = null, saving = Promise.resolve(); const inTurn = fn => saving = saving.then(fn, fn), all = async () => kept || (kept = (await getKv('games')) || {});
async function push() {
  const c = cloud(), l = await all(); if (!c) return;
  for (const [id, x] of Object.entries(l)) { const at = c.S.doc(c.db, 'users', c.uid, 'games', id); if (x.gone) { await c.S.deleteDoc(at); if (l[id] === x) delete l[id]; } else if (!x.sent) { await c.S.setDoc(at, { at: x.rec.at, json: JSON.stringify(x.rec) }); x.sent = true; } } await setKv('games', l);
}
/** Keeps a finished game. Gives false when it was already kept. */
export const saveGame = rec => inTurn(async () => { const l = await all(), was = l[rec.id]; if (was && was.rec && was.rec.winner === rec.winner) return false; l[rec.id] = { rec: rec, sent: false }; await setKv('games', l); push().catch(() => {}); return true; });
export const dropGame = id => inTurn(async () => { const l = await all(); l[id] = { gone: true }; await setKv('games', l); push().catch(() => {}); });
/** Every game you've finished with friends, latest first. */
export const myGames = () => inTurn(async () => {
  const l = await all(), c = cloud();
  if (c) try { await push(); const x = await Promise.race([c.S.getDocs(c.S.query(c.S.collection(c.db, 'users', c.uid, 'games'), c.S.orderBy('at', 'desc'), c.S.limit(500))), new Promise((ok, no) => setTimeout(() => no(new Error('slow')), 8000))]); Object.keys(l).forEach(i => { if (l[i].sent) delete l[i]; }); x.docs.forEach(d => { if (!l[d.id]) l[d.id] = { rec: JSON.parse(d.data().json), sent: true }; }); await setKv('games', l); } catch (e) { /* this browser's copy will do */ }
  return Object.values(l).filter(x => x.rec).map(x => x.rec).sort((a, b) => b.at - a.at);
});
