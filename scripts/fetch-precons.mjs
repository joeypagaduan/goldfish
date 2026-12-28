// Copies the official Commander precon decklists from MTGJSON (mtgjson.com, MIT License) into data/, in the same shape as Archidekt decks.
// Runs on GitHub (.github/workflows/publish.yml). Usage: node scripts/fetch-precons.mjs [output folder] [most to fetch]
// Lists already on the site (SITE_URL) are reused, and each is looked at again about once a month in case it was corrected.
import fs from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';

const API = 'https://mtgjson.com/api/v5/', MONTH = 30 * 864e5;
async function get(url) {
  for (let k = 0; ; k++) {
    const r = await fetch(url, { signal: AbortSignal.timeout(60000) }).catch(e => ({ status: 0, why: e.message }));
    if (r.ok) return r.json();
    if (k === 2 || (r.status >= 400 && r.status < 500 && r.status !== 429)) throw new Error('answered ' + (r.status || r.why));
    await new Promise(ok => setTimeout(ok, 4000 * (k + 1)));
  }
}
/** Commander precons, newest first. Collector's Editions are the same lists with fancier printings. */
export const wanted = list => list.filter(d => d.type === 'Commander Deck' && !/Collector.s Edition/i.test(d.name) && /^\w+$/.test(d.fileName)).sort((a, b) => b.releaseDate.localeCompare(a.releaseDate) || a.name.localeCompare(b.name));
/** One MTGJSON deck as the app reads it. */
export function convert(d, file) {
  const row = cat => c => ({ quantity: c.count, categories: [cat], card: { uid: c.identifiers.scryfallId, oracleCard: { name: c.name } } });
  const cards = (d.commander || []).map(row('Commander')).concat((d.mainBoard || []).map(row('Deck')));
  return { id: 'p-' + file, name: d.name, updatedAt: createHash('sha1').update(JSON.stringify(cards)).digest('hex').slice(0, 10), categories: [], cards };
}
const LICENSE = `The decklists here come from MTGJSON (https://mtgjson.com), under this license:

MIT License

Copyright (c) 2018 - Present, Zach Halpern

Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.
`;

async function main() {
  const [out = 'data', most = '1000'] = process.argv.slice(2), site = (process.env.SITE_URL || '').replace(/\/?$/, '/'), problems = [];
  const live = async p => { if (site === '/') return null; try { const r = await fetch(site + 'data/' + p, { cache: 'no-store', signal: AbortSignal.timeout(15000) }); return r.ok ? await r.json() : null; } catch (e) { return null; } };
  const old = ((await live('precons.json')) || { decks: [] }).decks, known = Object.fromEntries(old.map(d => [d.id, d]));
  await fs.mkdir(out + '/precons', { recursive: true });
  let list, names = {}, again = 0; old.forEach(d => { names[d.code] = d.set; });
  try { list = wanted((await get(API + 'DeckList.json')).data).slice(0, +most); } catch (e) { problems.push('Precons: MTGJSON ' + e.message); list = old.map(d => ({ fileName: d.id.slice(2), code: d.code, releaseDate: d.released })); }
  if (list.some(d => !names[d.code])) try { (await get(API + 'SetList.json')).data.forEach(s => { names[s.code] = s.name; }); } catch (e) { problems.push('Set names: MTGJSON ' + e.message); }
  const one = async d => {
    const id = 'p-' + d.fileName, was = known[id], due = !was || (Date.now() - was.at > MONTH && again++ < 20);
    let deck = was && !due ? await live('precons/' + id + '.json') : null, at = was ? was.at : 0;
    if (!deck) try { deck = convert((await get(API + 'decks/' + d.fileName + '.json')).data, d.fileName); at = Date.now(); } catch (e) { problems.push('Precon ' + d.fileName + ' ' + e.message); deck = was && await live('precons/' + id + '.json'); }
    if (!deck || !deck.cards.length) return null;
    await fs.writeFile(out + '/precons/' + id + '.json', JSON.stringify(deck));
    return { id, name: deck.name, updatedAt: deck.updatedAt, at, code: d.code, set: names[d.code] || d.code, released: d.releaseDate, cmd: deck.cards.filter(c => c.categories[0] === 'Commander').map(c => c.card.oracleCard.name), n: deck.cards.reduce((n, c) => n + c.quantity, 0), art: (deck.cards.find(c => c.categories[0] === 'Commander') || deck.cards[0]).card.uid };
  };
  const decks = []; for (let k = 0; k < list.length; k += 6) decks.push(...(await Promise.all(list.slice(k, k + 6).map(one))).filter(Boolean));
  await fs.writeFile(out + '/precons/LICENSE.txt', LICENSE); await fs.writeFile(out + '/precons.json', JSON.stringify({ decks }));
  console.log('Precons: ' + decks.length); problems.forEach(p => console.log('::warning::' + p));
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main();
