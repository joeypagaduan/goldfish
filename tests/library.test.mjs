import test from 'node:test';
import assert from 'node:assert/strict';
import { shelves, shown, artOf } from '../js/library.js';
import { foldersOf, outline } from '../scripts/sync-decks.mjs';

const id = 'ee64d0dd-e3d8-4abc-b9d6-b19c505fbfa1', own = (i, name) => ({ id: i, name, updatedAt: '1', commanders: ['c'], main: ['l', 'l'], cards: { c: { name: 'Boss', type: 'Creature', img: 'https://x/normal/c.jpg' }, l: { name: 'Island', type: 'Basic Land' } } });
const me = { name: 'me', folders: [{ id: '1', name: 'Home' }, { id: '2', name: 'Archived' }], decks: [{ id: 10, name: 'Zed', cmd: ['A // B'], n: 100, folder: '1', art: id, updatedAt: '2' }, { id: 11, name: 'Abe', cmd: [], n: 60, folder: '1' }, { id: 12, name: 'Old', cmd: ['X'], n: 100, folder: '2' }] };

test('library: decks are grouped by folder, with a browser copy joined to its Archidekt deck', () => {
  const all = shelves([own('a10', 'Zed'), own('t1', 'Pasted')], [me]); assert.deepEqual(all.map(s => [s.key, s.name, s.decks.map(d => d.name)]), [['f1', 'Home', ['Abe', 'Zed']], ['f2', 'Archived', ['Old']], ['own', 'Added by you', ['Pasted']]]);
  const z = all[0].decks[1]; assert.equal(z.src.id, 10); assert.equal(z.deck.id, 'a10'); assert.equal(z.art, artOf(id)); assert.match(z.art, /\/art_crop\/front\/e\/e\/ee64/); assert.equal(all[2].decks[0].n, 3); assert.equal(all[2].decks[0].art, 'https://x/art_crop/c.jpg');
  assert.deepEqual(shelves([], [{ name: 'pal', decks: me.decks }]).map(s => [s.key, s.name, s.decks.length]), [['wpal', 'pal', 3]]); assert.equal(artOf('nope'), '');
});
test('library: hidden folders and decks are left out', () => {
  const all = shelves([], [me]), names = h => shown(all, Object.assign({ folders: [], decks: [] }, h)).flatMap(s => s.decks.map(d => d.name)); assert.deepEqual(names({}), ['Abe', 'Zed', 'Old']); assert.deepEqual(names({ folders: ['f1'] }), ['Old']); assert.deepEqual(names({ decks: ['a12', 'a11'] }), ['Zed']); assert.equal(all[0].decks.length, 2);
});
test('fetch: folder names, private ones left unnamed, and last time\u2019s name when Archidekt fails', async () => {
  const got = await foldersOf([{ folder: '3' }, { folder: '1' }, { folder: '2' }, { folder: '1' }, { folder: '' }, { folder: '4' }], async i => { if (i === '3') throw new Error('down'); return { 1: { name: 'Zoo' }, 2: { name: 'Secret', private: true }, 4: { name: 'Home' } }[i]; }, [{ id: '3', name: 'Kept' }]);
  assert.deepEqual(got.map(f => f.name), ['Home', 'Kept', 'Private folder', 'Zoo']); assert.equal(outline({ id: 1, cards: [{ quantity: 1, categories: ['Commander'], card: { uid: id, oracleCard: { name: 'M' } } }] }).art, id);
});
test('library: favorites and your own folders come first, and skip decks that are gone', async () => {
  const { yours, heart, keepFolder, dropFolder, folders, favorites } = await import('../js/library.js'), box = {}; globalThis.localStorage = { getItem: k => (k in box ? box[k] : null), setItem: (k, v) => { box[k] = v; } };
  const all = shelves([], [me]); assert.deepEqual(yours(all), []); heart('a12'); heart('a10'); assert.equal(heart('a12'), false); const f = keepFolder({ name: ' Tournament ', decks: ['a11', 'a11', 'gone'] }); assert.equal(f.name, 'Tournament');
  assert.deepEqual(yours(all).map(s => [s.key, s.decks.map(d => d.name)]), [['fav', ['Zed']], [f.id, ['Abe']]]); keepFolder(Object.assign({}, f, { name: 'Cup' })); assert.deepEqual(folders().map(x => x.name), ['Cup']); dropFolder(f.id); assert.deepEqual(folders(), []); box.gf_fav = 'broken'; assert.deepEqual(favorites(), []); delete globalThis.localStorage;
});
