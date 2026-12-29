import test from 'node:test'; import assert from 'node:assert/strict';
import { due, update } from '../scripts/sync-decks.mjs';
const H = 36e5, now = 100 * H, ix = (name, h, x) => Object.assign({ name, fetchedAt: now - h * H, problem: '', json: '' }, x);
test('sync: new requests first, everyone else every six hours', () => {
  const l = [{ uid: 'fresh', archidekt: 'a', asked: 1, index: ix('a', 2) }, { uid: 'old', archidekt: 'a', asked: 2, index: ix('a', 7) }, { uid: 'new', archidekt: 'a', asked: 5 }, { uid: 'renamed', archidekt: 'b', asked: 4, index: ix('a', 1) }, { uid: 'asked', archidekt: 'a', asked: now - H / 2, index: ix('a', 1) }, { uid: 'hammering', archidekt: 'a', asked: now, index: ix('a', .02) }, { uid: 'busy', archidekt: 'a', asked: 3, index: ix('a', 1, { problem: 'busy' }) }, { uid: 'none', archidekt: '', asked: 1 }];
  assert.deepEqual(due(l, now).map(u => u.uid), ['old', 'busy', 'renamed', 'new', 'asked']);
});
const deck = (id, name) => ({ id, name, updatedAt: 'x', categories: [], cards: [{ quantity: 1, categories: ['Commander'], card: { uid: 'u' + id, oracleCard: { name: 'Boss' } } }] });
function world(decks) { const asked = [], kept = {}; return { asked, kept, get: async url => { asked.push(url); if (/v3/.test(url)) { if (!decks) throw new Error('answered 503'); return { results: decks, next: null }; } if (/folders/.test(url)) return { name: 'Home' }; const id = +url.match(/decks\/(\d+)/)[1]; if (id === 9) throw new Error('answered 500'); return deck(id, 'Deck ' + id); }, store: { putDeck: async (u, i, j) => { kept[u + '/' + i] = j; }, dropDeck: async (u, i) => { delete kept[u + '/' + i]; }, putIndex: async (u, i) => { kept[u] = i; } } }; }
const item = (id, at, x) => Object.assign({ id, updatedAt: at, parentFolderId: 5, owner: { username: 'Me' } }, x);
test('sync: only public decks of that name, only what changed, and removed ones go', async () => {
  const w = world([item(1, 'a'), item(2, 'a'), item(3, 'a', { private: true }), item(4, 'a', { unlisted: true }), item(5, 'a', { owner: { username: 'Me2' } })]); await update({ uid: 'u', archidekt: 'me' }, w.get, w.store, now);
  assert.deepEqual(Object.keys(w.kept).sort(), ['u', 'u/1', 'u/2']); const i = JSON.parse(w.kept.u.json); assert.deepEqual(i.folders, [{ id: '5', name: 'Home' }]); assert.deepEqual(i.decks[0], { id: '1', name: 'Deck 1', updatedAt: 'a', cmd: ['Boss'], n: 1, art: 'u1', folder: '5' });
  const w2 = world([item(2, 'b'), item(9, 'a')]); Object.assign(w2.kept, w.kept); await update({ uid: 'u', archidekt: 'me', index: w.kept.u }, w2.get, w2.store, now + 1); assert.ok(!('u/1' in w2.kept)); assert.equal(w2.kept.u.problem, 'busy'); assert.deepEqual(JSON.parse(w2.kept.u.json).decks.map(d => d.id + d.updatedAt), ['2b']);
  const w3 = world([item(2, 'b')]); await update({ uid: 'u', archidekt: 'me', index: w2.kept.u }, w3.get, w3.store, now + 2); assert.ok(!w3.asked.some(x => /decks\/2\//.test(x)));
});
test('sync: Archidekt being down keeps the last copy, and a name without decks says so', async () => {
  const w = world(null), index = ix('me', 7, { json: '{"name":"me","folders":[],"decks":[{"id":"1"}]}' }); w.kept['u/1'] = 'x'; await update({ uid: 'u', archidekt: 'me', index }, w.get, w.store, now); assert.equal(w.kept.u.problem, 'busy'); assert.equal(w.kept.u.json, index.json); assert.ok(w.kept['u/1']);
  const e = world([]); await update({ uid: 'u', archidekt: 'nobody' }, e.get, e.store, now); assert.equal(e.kept.u.problem, 'none');
});
test('sync: a deck Archidekt misses once is asked for again', async () => {
  const w = world([item(1, 'a'), item(2, 'a')]); let n = 0; const get = async u => { if (/decks\/1\//.test(u) && !n++) throw new Error('answered 502'); return w.get(u); }; const r = await update({ uid: 'u', archidekt: 'me' }, get, w.store, now); assert.equal(w.kept.u.problem, ''); assert.equal(r.decks, 2);
});
