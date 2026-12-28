import test from 'node:test';
import assert from 'node:assert/strict';
import { lookup } from '../js/cards.js';

test('cards: lookups are spaced out, and tried again when Scryfall is busy', async () => {
  const at = [], real = globalThis.fetch; let n = 0;
  globalThis.fetch = async (u, o) => { at.push(Date.now()); return n++ === 0 ? { ok: false, status: 429, headers: { get: () => '0.1' } } : { ok: true, status: 200, json: async () => ({ data: JSON.parse(o.body).identifiers.map(x => ({ id: x.id })) }) }; };
  try { const [a, b] = await Promise.all([lookup([{ id: '1' }]), lookup(Array.from({ length: 80 }, (x, k) => ({ id: 'c' + k })))]); assert.equal(a.found.length, 1); assert.equal(b.found.length, 80); assert.equal(at.length, 4); at.slice(1).forEach((t, k) => assert(t - at[k] > 450, 'too close: ' + (t - at[k]))); } finally { globalThis.fetch = real; }
});
