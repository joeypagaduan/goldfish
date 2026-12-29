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
/* ---------- pasted lists and files ---------- */
const HEADS = { commander: /^commanders?( zone)?$/, side: /^(sideboard|companion|side)$/, skip: /^(maybe ?board|considering|about|tokens?|token cards|wish ?list|acquire ?board)$/, main: /^(deck|main ?deck|main ?board|main|creatures?|lands?|basic lands?|nonbasic lands?|instants?|sorcer(y|ies)|instants? (and|&) sorcer(y|ies)|artifacts?|enchantments?|planeswalkers?|battles?|spells|other( spells)?|noncreature( spells)?)$/ };
/** Rows of a CSV file, with quotes. */
function csv(text) { const out = [[]]; let v = '', q = false; for (let k = 0; k < text.length; k++) { const c = text[k]; if (q) { if (c === '"' && text[k + 1] === '"') { v += '"'; k++; } else if (c === '"') q = false; else v += c; } else if (c === '"') q = true; else if (c === ',' || c === '\n') { out[out.length - 1].push(v.trim()); v = ''; if (c === '\n') out.push([]); } else if (c !== '\r') v += c; } out[out.length - 1].push(v.trim()); return out; }
const plain = x => x.replace(/&(amp|quot|apos|lt|gt|#39);/g, (m, k) => ({ amp: '&', quot: '"', apos: "'", lt: '<', gt: '>', '#39': "'" }[k]));
/** Lists from Moxfield, Archidekt, TappedOut, Deckstats, MTGGoldfish, ManaBox, Arena, plain "1 Sol Ring" lists, CSV files, Magic Online (.dek) and Cockatrice (.cod). */
export function fromText(text, name) {
  text = String(text).replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n'); const list = { source: 'text', srcId: '', name: name || '', updatedAt: '', rows: [], side: [] }, done = () => { list.name = list.name || 'Pasted deck'; return list; };
  const row = (qty, n, sec, ident) => { n = n.trim(); if (!n || sec === 'skip') return; const r = { qty: Math.max(1, Math.min(250, +qty || 1)), name: n, commander: sec === 'commander', ident: ident || { name: n.split(/\s*\/\/?\s*/)[0] } }; (sec === 'side' ? list.side : list.rows).push(r); return r; };
  if (/^\s*https?:\/\/\S+\s*$/.test(text)) throw new Error('That\u2019s a link. Open the deck there, choose Export, and paste the list of cards.');
  if (/^\s*<(\?xml|deck|cockatrice)/i.test(text)) { // Magic Online and Cockatrice files
    const at = (t, k) => plain((t.match(new RegExp('\\b' + k + '="([^"]*)"', 'i')) || [])[1] || ''); let zone = 'main'; if (!list.name) list.name = plain((text.match(/<deckname>([^<]*)</i) || [])[1] || '');
    for (const t of text.match(/<(zone|card|cards)\b[^>]*>/gi) || []) { if (/^<zone/i.test(t)) zone = at(t, 'name'); else if (/^<cards/i.test(t)) row(at(t, 'Quantity'), at(t, 'Name'), /true/i.test(at(t, 'Sideboard')) ? 'side' : 'main'); else row(at(t, 'number'), at(t, 'name'), /side/i.test(zone) ? 'side' : /token/i.test(zone) ? 'skip' : 'main'); } return done();
  }
  const top = text.trimStart().split('\n')[0]; if (/,/.test(top) && /(^|,)"?(card ?)?name"?(,|$)/i.test(top)) { // a spreadsheet with a heading row
    const [h, ...l] = csv(text.trim()), col = re => h.findIndex(x => re.test(x)), n = col(/^(card ?)?name$/i), q = col(/^(count|quantity|qty|amount)$/i), id = col(/scryfall ?id/i), c = col(/^(categor(y|ies)|board|section|zone|type)$/i);
    l.forEach(r => { if (!r[n]) return; const cat = String(r[c] || '').split(/[,;]/)[0].trim().toLowerCase(), sec = /^commander/.test(cat) ? 'commander' : /^side/.test(cat) ? 'side' : /^(maybe|token|consider)/.test(cat) ? 'skip' : 'main'; row(q < 0 ? 1 : r[q], r[n], sec, /^[0-9a-f-]{36}$/.test(r[id] || '') ? { id: r[id] } : null); }); return done();
  }
  let section = 'main', block = 0, fresh = true;
  text.split('\n').forEach(raw => {
    let l = raw.trim(); if (!l) { fresh = true; return; } const m0 = l.match(/^(?:\/\/\s*)?name[: ]\s*(.+)$/i); if (m0 && !/^\d/.test(l) && !list.rows.length) { if (!list.name) list.name = m0[1].trim(); return; }
    const head = l.replace(/^(\/\/|#+)\s*/, '').replace(/^\[(.*)\]$/, '$1').replace(/[:(\u2013-]\s*\d*\)?\s*$|\s*\(\d+\)\s*:?$/, '').replace(/:$/, '').trim().toLowerCase(), h = !/^\d/.test(l) && Object.keys(HEADS).find(k => HEADS[k].test(head)); if (h) { section = h; fresh = true; return; }
    if (/^\D.*\(\d{1,3}\)$/.test(l)) { section = 'main'; return; } // a heading someone made, with its count
    if (/^(\/\/|#)/.test(l)) { if (/^\/\/\s*\S/.test(l) && section !== 'side') section = 'main'; return; } if (section === 'skip') return; // any other heading, such as Ramp
    let sec = section; if (/^SB:\s*/i.test(l)) { sec = 'side'; l = l.replace(/^SB:\s*/i, ''); } if (/\*CMDR\*|#\s*!?commander\b/i.test(l)) sec = 'commander'; // TappedOut and Deckstats
    l = l.replace(/\s+#.*$/, '').replace(/\s*\^[^^]*\^/g, '').replace(/\s*\*[^*]{1,14}\*/g, '').replace(/\s*<[^>]*>/g, ''); const lead = l.match(/^(\d+\s*x?\s+)\[([A-Za-z0-9]{2,6})(?:#([^\]]+))?\]\s*(.+)$/); if (lead) l = lead[1] + lead[4] + (lead[3] ? ' (' + lead[2] + ') ' + lead[3] : '');
    const cats = (l.match(/\[([^\]]*)\]/) || [])[1] || ''; l = l.replace(/\s*\[[^\]]*\]/g, '').replace(/\s*\((F|foil|etched)\)\s*$/i, '').trim(); if (/\{noDeck\}/i.test(cats)) return;
    const first = cats.split(',')[0].replace(/\{.*?\}/g, '').trim(); if (first === 'Commander') sec = 'commander'; else if (first === 'Sideboard') sec = 'side'; else if (first === 'Maybeboard') return;
    const late = l.match(/^(\D.*?)\s+x\s?(\d+)$/i); if (late) l = late[2] + ' ' + late[1]; const m = l.match(/^(?:(\d+)\s*x?\s+)?(.+?)(?:\s+\(([A-Za-z0-9]{2,6})\)(?:\s+(\S+))?(?:\s+(?:F|E|foil))?)?$/); if (!m) return;
    if (fresh) { block++; fresh = false; } const r = row(m[1], m[2], sec, m[3] && m[4] ? { set: m[3].toLowerCase(), collector_number: m[4] } : null); if (r) r.block = block;
  });
  return done();
}
/** Whether a card can lead a Commander deck. */
export const canLead = c => (/Legendary/.test(c.type) && /Creature|Vehicle|Spacecraft/.test(c.type) && c.p != null) || /can be your commander/i.test(c.text || '');
/** Makes a card of the deck its commander. */
export function crown(d, id) { const k = d.main.indexOf(id), s = d.side.indexOf(id); if (k >= 0) d.main.splice(k, 1); else if (s >= 0) d.side.splice(s, 1); else return; d.commanders.push(id); }
/** A Commander-sized list without a commander: who it could be, and the likeliest. A card on its own at the top or bottom usually is. */
function whoLeads(deck, list, idOf) {
  const total = deck.main.length + deck.side.length; if (deck.commanders.length || total < 98 || total > 115) return; const all = list.rows.concat(list.side).filter(r => idOf(r) && canLead(deck.cards[idOf(r)])); if (!all.length) return;
  const size = {}; list.rows.concat(list.side).forEach(r => { size[r.block] = (size[r.block] || 0) + r.qty; }); const alone = all.filter(r => list.side.includes(r) ? list.side.length < 3 : r.block && size[r.block] < 3), firstRow = list.rows[0] && all.includes(list.rows[0]) ? list.rows[0] : null, best = alone[0] || firstRow;
  deck.maybe = [...new Set((best ? [best] : []).concat(all).map(idOf))]; if (best) deck.guess = idOf(best);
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
  if (list.source === 'text') whoLeads(deck, list, r => (hit(r) || by[front(r.name)] || {}).id);
  const toks = {}; Object.values(deck.cards).forEach(c => (c.tokens || []).forEach(t => { toks[t] = { id: t }; }));
  deck.tokens = [];
  if (Object.keys(toks).length) {
    try { const seen = {}; (await lookup(Object.values(toks))).found.forEach(c => { const d = trim(c), k = [d.name, d.type, d.p, d.q, d.text].join('|'); if (!seen[k]) { seen[k] = 1; deck.tokens.push(d.id); deck.cards[d.id] = d; } }); }
    catch (e) { /* the deck works without them; tokens can be searched for */ }
  }
  return deck;
}
