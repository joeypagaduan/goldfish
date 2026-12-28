import test from 'node:test';
import assert from 'node:assert/strict';
import { wanted, convert } from '../scripts/fetch-precons.mjs';
import { fromArchidekt } from '../js/decks.js';

test('Precon list: Commander decks only, newest first, no Collector\u2019s Editions', () => {
  const d = (name, releaseDate, type) => ({ name, releaseDate, type: type || 'Commander Deck', fileName: name.replace(/\W/g, '') });
  assert.deepEqual(wanted([d('Old', '2011-06-17'), d('New', '2026-11-13'), d("New Collector's Edition", '2026-11-13'), d("Blitz Collector's Edition (X)", '2025-06-13'), d('Theme', '2027-01-01', 'Theme Deck')]).map(x => x.name), ['New', 'Old']);
});
test('A precon reads like an Archidekt deck', () => {
  const c = (name, count, id) => ({ name, count, identifiers: { scryfallId: id } });
  const deck = convert({ name: 'Pod', commander: [c('Boss', 1, 'a')], mainBoard: [c('Island', 9, 'b'), c('Sol Ring', 1, 'c')] }, 'Pod_X'), l = fromArchidekt(deck);
  assert.equal(l.srcId, 'p-Pod_X'); assert.deepEqual(l.rows.map(r => [r.name, r.qty, r.commander, r.ident.id]), [['Boss', 1, true, 'a'], ['Island', 9, false, 'b'], ['Sol Ring', 1, false, 'c']]);
  assert.notEqual(convert({ name: 'Pod', commander: [], mainBoard: [c('Island', 8, 'b')] }, 'Pod_X').updatedAt, deck.updatedAt);
});
