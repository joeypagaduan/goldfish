// Decks: loading from Archidekt or from pasted text, and keeping them in this browser.
import { lookup, trim } from './cards.js';

/* ---------- storage (IndexedDB: a hundred decks is more than localStorage holds) ---------- */
let dbp, name = 'goldfish';
/** Everyone who signs in on this computer has a store of their own. */
export function useStore(n) { name = n; dbp = null; }
export async function eraseStore() { (await db()).close(); dbp = null; await Promise.all([name, 'goldfish'].map(n => new Promise(ok => { const r = indexedDB.deleteDatabase(n); r.onsuccess = r.onerror = r.onblocked = ok; }))); }
function db() {
  return dbp || (dbp = new Promise((ok, no) => {
    const r = indexedDB.open(name, 1);
    r.onupgradeneeded = () => { r.result.createObjectStore('decks', { keyPath: 'id' }); r.result.createObjectStore('kv'); };
    r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error);
  }));
}
async function tx(store, mode, fn) {
  const d = await db();
  return new Promise((ok, no) => { const t = d.transaction(store, mode), q = fn(t.objectStore(store)); t.oncomplete = () => ok(q && q.result); t.onerror = t.onabort = () => no(t.error); });
}
export const allDecks = async () => (await tx('decks', 'readonly', s => s.getAll())).sort((a, b) => a.name.localeCompare(b.name));
export const putDeck = d => tx('decks', 'readwrite', s => s.put(d)), dropDeck = id => tx('decks', 'readwrite', s => s.delete(id));
export const getKv = k => tx('kv', 'readonly', s => s.get(k));
export const setKv = (k, v) => tx('kv', 'readwrite', s => (v == null ? s.delete(k) : s.put(v, k)));
/** Filled in by account.js. deck(id): one of your Archidekt decks. changed(): decks you added or removed are waiting to be saved online. */
export const source = { deck: null, changed: () => {} };
const waiting = async (id, what) => { await setKv('todo', Object.assign((await getKv('todo')) || {}, { [id]: what })); source.changed(); };
/** Adding and removing your own decks, here and online. */
export const saveDeck = async d => { await putDeck(d); await waiting(d.id, 'put'); }, deleteDeck = async id => { await dropDeck(id); await waiting(id, 'del'); };
/** What this browser had before there were accounts. Copies of Archidekt decks are left out: they come from Archidekt. */
export async function fromBefore() {
  const now = name; try { useStore('goldfish'); const x = { decks: (await allDecks()).filter(d => !/^a\d+$/.test(d.id)), game: await getKv('game'), room: await getKv('room') }; (await db()).close(); return x; } finally { useStore(now); }
}
export async function adopt(x) { for (const d of x.decks) await saveDeck(d); if (x.game) await setKv('game', x.game); if (x.room) await setKv('room', x.room); }

/* ---------- Archidekt ---------- */
const data = async p => { const r = await fetch('data/' + p, { cache: 'no-cache' }); if (!r.ok) throw new Error('Couldn\u2019t load that deck. Try again in a minute.'); return r.json(); };
/** Official Commander precons, newest first: [{ id, name, set, released, cmd, n, updatedAt }] (scripts/fetch-precons.mjs) */
export const preconIndex = () => data('precons.json').then(d => d.decks, () => []);
export async function loadArchidekt(id, onProgress) { return build(fromArchidekt(await (/^p-/.test(id) ? data('precons/' + id + '.json') : source.deck(id))), onProgress); }

/** A deck an opponent uses without it being added to this browser's decks. Kept, so the next game starts quickly. */
export async function borrow(d, onProgress) {
  const k = 'deck:' + d.id, kept = await getKv(k).catch(() => null); if (kept && kept.updatedAt === d.updatedAt) return kept;
  const deck = await loadArchidekt(d.id, onProgress); deck.updatedAt = d.updatedAt; setKv(k, deck).catch(() => {}); return deck;
}
/** An Archidekt deck as a plain list. A card counts under its first category; categories can be left out of the deck. */
export function fromArchidekt(d) {
  const out = {}; (d.categories || []).forEach(c => { if (c.includedInDeck === false) out[c.name] = true; });
  const list = { source: 'archidekt', srcId: String(d.id), name: d.name, updatedAt: d.updatedAt || '', rows: [], side: [] };
  (d.cards || []).forEach(x => {
    if (x.deletedAt || !x.card || !x.quantity) return;
    const cat = (x.categories || [])[0] || '', row = { qty: x.quantity, ident: { id: x.card.uid }, name: (x.card.oracleCard || {}).name || '', commander: cat === 'Commander' };
    if (cat === 'Sideboard') list.side.push(row); else if (!out[cat] && cat !== 'Maybeboard') list.rows.push(row);
  });
  return list;
}
/** Pasted text: Archidekt, Moxfield, Arena and plain "1 Sol Ring" lists. */
export function fromText(text, name) {
  const list = { source: 'text', srcId: '', name: name || 'Pasted deck', updatedAt: '', rows: [], side: [] };
  let section = 'main', blankAfterCards = false;
  String(text).split(/\r?\n/).forEach(raw => {
    let l = raw.trim();
    if (!l) { blankAfterCards = list.rows.length > 0; return; }
    const head = l.replace(/^\/\/\s*|[:(].*$/g, '').trim().toLowerCase();
    if (/^(commanders?|deck|main ?deck|mainboard|sideboard|maybeboard|considering|companion|about|tokens)$/.test(head)) { section = /^comm/.test(head) ? 'commander' : /^(side|companion)/.test(head) ? 'side' : /^(maybe|cons|about|tokens)/.test(head) ? 'skip' : 'main'; return; }
    if (/^(\/\/|#|name )/i.test(l) || section === 'skip') return;
    let sec = section;
    if (/^SB:\s*/i.test(l)) { sec = 'side'; l = l.replace(/^SB:\s*/i, ''); }
    const cats = (l.match(/\[([^\]]*)\]/) || [])[1] || '';
    l = l.replace(/\s*\[[^\]]*\]/g, '').replace(/\s*\^[^^]*\^/g, '').replace(/\s*\*[A-Z]+\*/gi, '').trim();
    const m = l.match(/^(?:(\d+)\s*x?\s+)?(.+?)(?:\s+\(([A-Za-z0-9]{2,6})\)(?:\s+(\S+))?)?$/); if (!m) return;
    if (/\{noDeck\}/i.test(cats)) return;
    const first = cats.split(',')[0].replace(/\{.*?\}/g, '').trim();
    if (first === 'Commander') sec = 'commander'; else if (first === 'Sideboard') sec = 'side'; else if (first === 'Maybeboard') return;
    const row = { qty: Math.min(250, +(m[1] || 1)), name: m[2], commander: sec === 'commander', ident: m[3] && m[4] ? { set: m[3].toLowerCase(), collector_number: m[4] } : { name: m[2].split(/\s*\/\/?\s*/)[0] } };
    (sec === 'side' ? list.side : list.rows).push(row);
  });
  return list;
}
const front = n => String(n || '').toLowerCase().split(/\s*\/\/?\s*/)[0];
const keyOf = i => i.id || (i.set ? i.set + '|' + i.collector_number : front(i.name));
/** Fills a list in with card details and the tokens its cards make. */
export async function build(list, onProgress) {
  const rows = list.rows.concat(list.side);
  if (!rows.length) throw new Error('No cards found in that list.');
  const by = {}, add = cs => cs.forEach(c => { const d = trim(c); [c.id, c.set + '|' + c.collector_number, front(c.name)].forEach(k => { if (!by[k]) by[k] = d; }); });
  const uniq = {}; rows.forEach(r => { uniq[keyOf(r.ident)] = r.ident; });
  add((await lookup(Object.values(uniq), onProgress)).found);
  // an odd or mistyped printing, or a card Scryfall has since replaced: the name decides
  const hit = r => { const d = by[keyOf(r.ident)]; return d && (r.ident.id || !r.name || front(d.name) === front(r.name)) ? d : null; };
  const again = {}; rows.forEach(r => { if (!hit(r) && r.name && !by[front(r.name)]) again[front(r.name)] = { name: front(r.name) }; });
  if (Object.keys(again).length) add((await lookup(Object.values(again))).found);
  const deck = { id: list.source === 'archidekt' ? 'a' + list.srcId : 't' + Date.now().toString(36), source: list.source, srcId: list.srcId, name: list.name, updatedAt: list.updatedAt, savedAt: Date.now(), commanders: [], main: [], side: [], cards: {}, missing: [] };
  const fill = (rs, side) => rs.forEach(r => {
    const d = hit(r) || by[front(r.name)];
    if (!d) return deck.missing.push(r.name || 'Unknown card');
    deck.cards[d.id] = d;
    for (let k = 0; k < r.qty; k++) (r.commander ? deck.commanders : side ? deck.side : deck.main).push(d.id);
  });
  fill(list.rows, false); fill(list.side, true);
  const toks = {}; Object.values(deck.cards).forEach(c => (c.tokens || []).forEach(t => { toks[t] = { id: t }; }));
  deck.tokens = [];
  if (Object.keys(toks).length) {
    try { const seen = {}; (await lookup(Object.values(toks))).found.forEach(c => { const d = trim(c), k = [d.name, d.type, d.p, d.q, d.text].join('|'); if (!seen[k]) { seen[k] = 1; deck.tokens.push(d.id); deck.cards[d.id] = d; } }); }
    catch (e) { /* the deck works without them; tokens can be searched for */ }
  }
  return deck;
}
