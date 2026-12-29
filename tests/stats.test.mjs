import test from 'node:test'; import assert from 'node:assert/strict';
globalThis.document = { addEventListener() {} }; const { tally, statsPage, clean } = await import('../js/stats.js');
const p = (name, deck, ...cmd) => ({ name, deck, cmd, life: 40 }), me = p('Me', 'Gobs', 'Krenko, Mob Boss'), alt = p('Me', 'Elves', 'Ezuri // x'), bo = p('Bo', '<b>', 'Atraxa'), cy = p('Cy', 'C', 'Tymna', 'Thrasios');
const G = [{ id: 'a', at: 3, me: 0, winner: 0, mins: 90, turns: 9, players: [me, bo] }, { id: 'b', at: 2, me: 1, winner: 0, mins: 30, turns: 5, players: [bo, me, cy] }, { id: 'c', at: 1, me: 0, winner: 2, mins: 60, turns: 10, players: [alt, bo, cy] }];
test('stats: wins by deck, length, and who beats you', () => {
  const t = tally(G); assert.deepEqual([t.n, t.won, t.mins, t.turns], [3, 1, 60, 8]); assert.deepEqual(t.decks.map(d => [d.name, d.n, d.won, d.mins]), [['Gobs', 2, 1, 120], ['Elves', 1, 0, 60]]);
  assert.deepEqual(t.foes.map(f => [f.name, f.won, f.n]), [['Tymna + Thrasios', 1, 2], ['Atraxa', 1, 3]]); assert.deepEqual(t.rivals.map(f => [f.name, f.won, f.n]), [['Cy', 1, 2], ['Bo', 1, 3]]);
  const h = statsPage(G); assert.ok(h.includes('1 h 30 min') && h.includes('33%') && !h.includes('<b>,') && h.includes('Ezuri</small>')); assert.match(statsPage([]), /No finished games/); assert.match(statsPage(null), /Loading/);
});
test('stats: a result from a tampered host can\u2019t put anything on the page', () => {
  const ok = { ...G[0], fmt: 'commander', id: 'abcdefgh-1', at: Date.now() }; assert.deepEqual(clean(ok), ok); for (const bad of [null, {}, { ...ok, id: '../x' }, { ...ok, winner: 7 }, { ...ok, me: '0' }, { ...ok, players: [me] }]) assert.equal(clean(bad), null);
  const x = clean({ ...ok, turns: '<img src=x>', mins: '<b>', more: 1, players: [{ name: '<i>x', deck: 5, cmd: 'no' }, null] }); assert.deepEqual([x.turns, x.mins, x.more, x.players[0].deck, x.players[1].name], [0, 0, undefined, '5', '']); assert.ok(!/<img|<i>/.test(statsPage([x])));
});
