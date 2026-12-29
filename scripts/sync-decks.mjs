// Copies people's public Archidekt decks into their own private storage (Firestore), for the app to read.
// Runs on GitHub every 15 minutes (.github/workflows/decks.yml): new requests right away, everyone else every six hours.
// Needs FIREBASE_KEY, a service account's key. GitHub's logs are public, so nothing here prints who or what: only how many.
import { createSign } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { fromArchidekt } from '../js/decks.js';

const API = 'https://archidekt.com/api/', wait = ms => new Promise(r => setTimeout(r, ms));
async function get(url) {
  for (let k = 0; ; k++) {
    const r = await fetch(url, { headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(20000) }).catch(e => ({ status: 0, why: e.message }));
    if (r.ok) return r.json();
    if (k === 2 || (r.status >= 400 && r.status < 500 && r.status !== 429)) throw new Error('answered ' + (r.status || r.why));
    await wait(5000 * (k + 1));
  }
}
/** Only what the app needs: which cards, how many, and their categories. */
export const slim = d => ({ id: d.id, name: d.name, updatedAt: d.updatedAt, categories: (d.categories || []).map(c => ({ name: c.name, includedInDeck: c.includedInDeck })),
  cards: (d.cards || []).filter(c => c.card && !c.deletedAt).map(c => ({ quantity: c.quantity, categories: c.categories, card: { uid: c.card.uid, oracleCard: { name: (c.card.oracleCard || {}).name } } })) });

/** For showing and picking decks without loading them: the commanders, the first one's picture (a Scryfall id), and the number of cards. */
export const outline = deck => { const l = fromArchidekt(deck).rows, c = l.filter(r => r.commander); return Object.assign({ cmd: c.map(r => r.name), n: l.reduce((n, r) => n + r.qty, 0) }, c.length ? { art: c[0].ident.id } : {}); };
/** The folders some decks are in: [{ id, name }]. A private folder's name isn't copied. get(id) asks Archidekt; before: what was known last time. */
export async function foldersOf(list, get, before) {
  const out = []; for (const id of [...new Set(list.map(d => d.folder).filter(Boolean))]) {
    const was = (before || []).find(f => f.id === id); try { const f = await get(id); out.push({ id: id, name: f.private ? 'Private folder' : f.name || 'Folder' }); } catch (e) { out.push(was || { id: id, name: 'Folder' }); }
  }
  return out.sort((a, b) => (b.name === 'Home') - (a.name === 'Home') || a.name.localeCompare(b.name));
}

/** Someone's public decks and their folders, or null when Archidekt doesn't know them. */
async function listOf(name, get) {
  const list = [];
  for (let page = 1; page <= 6; page++) {
    let r; try { r = await get(API + 'decks/v3/?pageSize=50&orderBy=-updatedAt&ownerUsername=' + encodeURIComponent(name) + '&page=' + page); } catch (e) { if (/answered 4(?!29)/.test(e.message)) break; throw e; }
    list.push(...r.results.filter(d => d.owner && d.owner.username.toLowerCase() === name.toLowerCase() && !d.private && !d.unlisted).map(d => ({ id: String(d.id), updatedAt: d.updatedAt, folder: d.parentFolderId ? String(d.parentFolderId) : '' })));
    if (!r.next) break;
  }
  return list;
}
const HOURS = 36e5;
/** Whose turn it is, longest waiting first. users: [{ uid, archidekt, asked, index }] */
export const due = (users, now) => users.filter(u => u.archidekt && (!u.index || u.index.name !== u.archidekt || (u.asked > u.index.fetchedAt && now - u.index.fetchedAt > HOURS / 12) || now - u.index.fetchedAt > (u.index.problem === 'busy' ? HOURS / 2 : HOURS * 6))).sort((a, b) => (a.asked || 0) - (b.asked || 0));
/** Brings one person's copy up to date. store: { putDeck(uid, id, json), dropDeck(uid, id), putIndex(uid, index) }; seen: decks already fetched in this run. */
export async function update(u, get, store, now, seen = new Map()) {
  const same = u.index && u.index.name === u.archidekt && u.index.json ? JSON.parse(u.index.json) : null, had = u.index && u.index.json ? JSON.parse(u.index.json).decks : [], known = Object.fromEntries(same ? same.decks.map(d => [d.id, d]) : []); let list, problem = '';
  try { list = await listOf(u.archidekt, get); } catch (e) { await store.putIndex(u.uid, { name: u.archidekt, fetchedAt: now, problem: 'busy', json: same ? u.index.json : '' }); return { decks: 0, busy: true, why: [e.message] }; }
  const folders = await foldersOf(list, id => get(API + 'decks/folders/' + id + '/'), same && same.folders), decks = [], again = [], why = new Set(); let fresh = 0;
  const one = async (d, last) => {
    let k = known[d.id]; if (!k || k.updatedAt !== d.updatedAt) {
      try { if (!seen.has(d.id)) seen.set(d.id, slim(await get(API + 'decks/' + d.id + '/'))); const x = seen.get(d.id), json = JSON.stringify(x); if (json.length > 900000) return; await store.putDeck(u.uid, d.id, json); fresh++; k = Object.assign({ id: d.id, name: x.name, updatedAt: d.updatedAt }, outline(x)); } catch (e) { if (!last) return again.push(d); why.add(e.message); problem = 'busy'; if (!k) return; } // an older copy is better than none
    }
    const { folder, ...rest } = k; decks.push(d.folder ? { ...rest, folder: d.folder } : rest);
  };
  for (const d of list) await one(d); for (const d of again) await one(d, true); // Archidekt sometimes misses one: by the end it usually answers
  await store.putIndex(u.uid, { name: u.archidekt, fetchedAt: now, problem: problem || (list.length ? '' : 'none'), json: JSON.stringify({ name: u.archidekt, folders, decks }) });
  const keep = new Set(decks.map(d => d.id)); for (const d of had) if (!keep.has(String(d.id))) await store.dropDeck(u.uid, d.id); return { decks: decks.length, fresh, busy: !!problem, why: [...why] };
}

/* ---------- Firestore, over plain HTTP ---------- */
async function firestore(key) {
  const test = process.env.FIRESTORE_EMULATOR_HOST, base = (test ? 'http://' + test : 'https://firestore.googleapis.com') + '/v1/projects/' + key.project_id + '/databases/(default)/documents'; let token = 'owner';
  if (!test) {
    const b = o => Buffer.from(JSON.stringify(o)).toString('base64url'), t = Math.floor(Date.now() / 1000), head = b({ alg: 'RS256', typ: 'JWT' }) + '.' + b({ iss: key.client_email, scope: 'https://www.googleapis.com/auth/datastore', aud: 'https://oauth2.googleapis.com/token', iat: t, exp: t + 3600 });
    const r = await fetch('https://oauth2.googleapis.com/token', { method: 'POST', body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: head + '.' + createSign('RSA-SHA256').update(head).sign(key.private_key, 'base64url') }) }); if (!r.ok) throw new Error('Google didn\u2019t accept the key (' + r.status + ')'); token = (await r.json()).access_token;
  }
  const ask = async (path, o) => { const r = await fetch(base + path, Object.assign({ signal: AbortSignal.timeout(20000) }, o, { headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' } })); if (r.status === 404 && (!o || o.method === 'DELETE')) return null; if (!r.ok) throw new Error('Firestore answered ' + r.status); return r.json(); };
  const read = d => Object.fromEntries(Object.entries((d && d.fields) || {}).map(([k, v]) => [k, 'timestampValue' in v ? Date.parse(v.timestampValue) : 'integerValue' in v ? +v.integerValue : v.stringValue])), write = o => ({ method: 'PATCH', body: JSON.stringify({ fields: Object.fromEntries(Object.entries(o).map(([k, v]) => [k, typeof v === 'number' ? { integerValue: String(v) } : { stringValue: v }])) }) });
  const dir = uid => '/users/' + encodeURIComponent(uid);
  return {
    async users() { const out = []; let next = ''; do { const r = await ask('/users?pageSize=300&mask.fieldPaths=archidekt&mask.fieldPaths=asked' + (next && '&pageToken=' + encodeURIComponent(next))); for (const d of (r && r.documents) || []) { const uid = d.name.split('/').pop(), x = read(d); if (x.archidekt) { const i = await ask(dir(uid) + '/archidekt/index'); out.push({ uid, archidekt: x.archidekt, asked: x.asked || 0, index: i && read(i) }); } } next = (r && r.nextPageToken) || ''; } while (next); return out; },
    putDeck: (uid, id, json) => ask(dir(uid) + '/archidekt/' + id, write({ json })), dropDeck: (uid, id) => ask(dir(uid) + '/archidekt/' + id, { method: 'DELETE' }), putIndex: (uid, i) => ask(dir(uid) + '/archidekt/index', write(i)),
  };
}
async function main() {
  if (!process.env.FIREBASE_KEY) return console.log('::warning::FIREBASE_KEY isn\u2019t set yet, so no decks were copied. See README.md.');
  const t0 = Date.now(), store = await firestore(JSON.parse(process.env.FIREBASE_KEY)), l = due(await store.users(), t0), seen = new Map(), slowly = async url => { await wait(700); return get(url); }; let done = 0, busy = 0; const why = new Set();
  for (const u of l) { if (Date.now() - t0 > 12 * 60000) break; const r = await update(u, slowly, store, Date.now(), seen); done++; if (r.busy) busy++; (r.why || []).forEach(x => why.add(x)); }
  console.log('Due: ' + l.length + ', done: ' + done + (busy ? ', with trouble reaching Archidekt: ' + busy + ' (' + [...why].join(', ') + ')' : ''));
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main();
