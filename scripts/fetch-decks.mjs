// Copies the public Archidekt decks listed in archidekt.json into data/, for the app to read.
// Runs on GitHub (.github/workflows/publish.yml). Usage: node scripts/fetch-decks.mjs [config] [output folder]
// Decks that haven't changed come from the copy already on the site (SITE_URL), so Archidekt is only asked for what's new.
import fs from 'node:fs/promises';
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

async function main() {
  const [cfgFile = 'archidekt.json', out = 'data'] = process.argv.slice(2), site = (process.env.SITE_URL || '').replace(/\/?$/, '/');
  const cfg = JSON.parse(await fs.readFile(cfgFile, 'utf8')), problems = [];
  const live = async p => { if (site === '/') return null; try { const r = await fetch(site + 'data/' + p, { cache: 'no-store', signal: AbortSignal.timeout(15000) }); return r.ok ? await r.json() : null; } catch (e) { return null; } };
  const old = (await live('index.json')) || { players: [] }, index = { fetchedAt: new Date().toISOString(), players: [] };
  await fs.mkdir(out + '/decks', { recursive: true });
  const known = {}; old.players.forEach(p => p.decks.forEach(d => { known[d.id] = d; }));
  const keep = async (d, fresh) => { // writes one deck; false when it can't be had at all
    const same = known[d.id] && known[d.id].updatedAt === d.updatedAt && await live('decks/' + d.id + '.json');
    let deck = same || fresh;
    if (!deck) try { await wait(700); deck = slim(await get(API + 'decks/' + d.id + '/')); } catch (e) { problems.push('Deck ' + d.id + ' ' + e.message); deck = await live('decks/' + d.id + '.json'); }
    if (!deck) return null;
    await fs.writeFile(out + '/decks/' + d.id + '.json', JSON.stringify(deck)); return Object.assign({ id: String(d.id), name: deck.name, updatedAt: deck.updatedAt }, outline(deck));
  };
  for (const name of cfg.players || []) {
    let list = [];
    try {
      for (let page = 1; page <= 20; page++) {
        const r = await get(API + 'decks/v3/?pageSize=50&orderBy=-updatedAt&ownerUsername=' + encodeURIComponent(name) + '&page=' + page);
        list.push(...r.results.filter(d => d.owner && d.owner.username.toLowerCase() === name.toLowerCase() && !d.private && !d.unlisted).map(d => ({ id: d.id, updatedAt: d.updatedAt, folder: d.parentFolderId ? String(d.parentFolderId) : '' })));
        if (!r.next) break; await wait(700);
      }
    } catch (e) { problems.push(name + '\u2019s decks: Archidekt ' + e.message); const o = old.players.find(p => p.name === name); list = o ? o.decks : []; }
    const folders = await foldersOf(list, async id => { await wait(400); return get(API + 'decks/folders/' + id + '/'); }, (old.players.find(p => p.name === name) || {}).folders);
    const decks = []; for (const d of list) { const k = await keep(d); if (k) decks.push(d.folder ? Object.assign(k, { folder: d.folder }) : k); }
    index.players.push({ name, folders, decks });
  }
  const extra = [];
  for (const link of cfg.decks || []) {
    const id = (String(link).match(/decks\/(\d+)/) || String(link).match(/^(\d+)$/) || [])[1]; if (!id) { problems.push('Not a deck link: ' + link); continue; }
    let d = null; try { await wait(700); d = slim(await get(API + 'decks/' + id + '/')); } catch (e) { problems.push('Deck ' + id + ' ' + e.message); }
    const k = await keep(d || { id, updatedAt: known[id] && known[id].updatedAt }, d); if (k) extra.push(k);
  }
  if (extra.length) index.players.push({ name: 'Other decks', decks: extra });
  if (!index.players.length) await get(API + 'decks/v3/?pageSize=1').then(() => console.log('Nobody is listed in archidekt.json yet. Archidekt can be reached.'), e => problems.push('Archidekt ' + e.message));
  await fs.writeFile(out + '/index.json', JSON.stringify(index));
  index.players.forEach(p => console.log(p.name + ': ' + p.decks.length + ' decks'));
  problems.forEach(p => console.log('::warning::' + p)); // shown on the run's page; the site is still published
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main();
