import test from 'node:test';
import assert from 'node:assert/strict';
import { fromGoogle, tries, tidy } from '../js/names.js';
test('a Google name becomes a username', () => {
  assert.equal(fromGoogle('Sam Rivers'), 'Sam Rivers'); assert.equal(fromGoogle('  Zoë   O’Brien '), 'Zoë O\'Brien'); assert.equal(fromGoogle('Sam (Goblin King) \u{1F600}'), 'Sam Goblin King'); assert.equal(fromGoogle('Bartholomew Featherstonehaugh'), 'Bartholomew F'); assert.equal(fromGoogle('山田太郎'), '山田太郎');
  assert.equal(fromGoogle('Wolfeschlegelsteinhausen'), 'Wolfeschlegelsteinha'); for (const x of ['', null, '\u{1F600}', 'X', 'sam@example.com']) assert.equal(fromGoogle(x), '');
});
test('there is always something to try, and all of it is allowed', () => { for (const n of ['Sam Rivers', 'Bartholomew Featherstonehaugh', '', 'sam@example.com', 'Wolfeschlegelsteinhausen', '𝒜𝓁𝒾 𐐀𐐀𐐀𐐀𐐀𐐀𐐀𐐀𐐀𐐀']) for (const r of [0, .5, .9999]) { const l = tries(n, () => r); assert.ok(l.length >= 6); l.forEach(x => assert.equal(tidy(x), x, x)); assert.ok(l.every(x => !x.includes('@'))); } assert.deepEqual(tries('Sam Rivers').slice(0, 3), ['Sam Rivers', 'Sam Rivers 2', 'Sam Rivers 3']); });
