import test from 'node:test'; import assert from 'node:assert/strict';
import { fromText, build, crown, canLead } from '../js/decks.js';
const show = t => { const l = fromText(t), f = r => (r.commander ? '*' : '') + r.qty + ' ' + r.name + (r.ident.set ? ' ' + r.ident.set + '/' + r.ident.collector_number : ''); return [l.rows.map(f), l.side.map(f)]; };
const SITES = {
  'Moxfield, with printings': ['1 Krenko, Mob Boss (DDN) 52 *F*\n1 Sol Ring (CMM) 396\n30 Mountain (PLST) MIR-343\n\nSIDEBOARD:\n1 Goblin Lackey (USG) 190', ['1 Krenko, Mob Boss ddn/52', '1 Sol Ring cmm/396', '30 Mountain plst/MIR-343'], ['1 Goblin Lackey usg/190']],
  'Moxfield and Arena, with headings': ['About\nName Goblins\n\nCommander\n1 Krenko, Mob Boss\n\nDeck\n1 Sol Ring\n\nSideboard\n1 Pyroblast', ['*1 Krenko, Mob Boss', '1 Sol Ring'], ['1 Pyroblast']],
  'TappedOut': ['1x Krenko, Mob Boss (DDN) *CMDR*\n1x Sol Ring *F* #ramp #fast\n\nSideboard:\n1x Pyroblast', ['*1 Krenko, Mob Boss', '1 Sol Ring'], ['1 Pyroblast']],
  'Deckstats': ['//NAME: Goblins\n//Commander\n1 [DDN#52] Krenko, Mob Boss # !Commander\n\n//Main\n//Ramp\n1 [CMM] Sol Ring\n\n//Maybeboard\n1 Shock', ['*1 Krenko, Mob Boss ddn/52', '1 Sol Ring'], []],
  'MTGGoldfish': ['1 Sol Ring <borderless> [CMM] (F)\n4 Fire // Ice [APC]', ['1 Sol Ring', '4 Fire // Ice'], []],
  'headings with counts': ['Creatures (2)\n2 Goblin Guide\n\nMy ramp (1)\n1 Sol Ring\nLands: 20\n20 Mountain\nTokens\n1 Goblin', ['2 Goblin Guide', '1 Sol Ring', '20 Mountain'], []],
  'Archidekt': ['1x Atraxa, Praetors\' Voice (cm2) 10 *F* [Commander{top}] ^Have,#37d67a^\n1x Shock (m21) 159 [Maybeboard{noDeck}]\n1x Sol Ring (cmr) 472 [Ramp]', ['*1 Atraxa, Praetors\' Voice cm2/10', '1 Sol Ring cmr/472'], []],
  'ManaBox': ['// COMMANDER\n1 Krenko, Mob Boss (DDN) 52\n\n// DECK\n1 Sol Ring (CMM) 396 F', ['*1 Krenko, Mob Boss ddn/52', '1 Sol Ring cmm/396'], []],
  'names only, and amounts at the end': ['Sol Ring\nMountain x30\nSB: 2 Pyroblast', ['1 Sol Ring', '30 Mountain'], ['2 Pyroblast']],
  'Windows line ends': ['Commander\r\n1 Krenko, Mob Boss\r\n\r\nDeck\r\n1 Sol Ring\r\n', ['*1 Krenko, Mob Boss', '1 Sol Ring'], []],
  'CSV': ['"Count","Name","Edition","Board"\n"1","Krenko, Mob Boss","ddn","commanders"\n"3","Say ""Hi""","x","mainboard"\n1,Shock,m21,maybeboard\n2,Pyroblast,ice,sideboard', ['*1 Krenko, Mob Boss', '3 Say "Hi"'], ['2 Pyroblast']],
  'Magic Online': ['<?xml version="1.0"?>\n<Deck><Cards CatID="1" Quantity="4" Sideboard="false" Name="Urza&apos;s Tower" Annotation="0" /><Cards CatID="2" Quantity="1" Sideboard="true" Name="Krenko, Mob Boss" /></Deck>', ['4 Urza\'s Tower'], ['1 Krenko, Mob Boss']],
  'Cockatrice': ['<cockatrice_deck version="1"><deckname>Gobs</deckname><zone name="main"><card number="30" name="Mountain"/></zone><zone name="side"><card number="1" price="0" name="Shock"/></zone></cockatrice_deck>', ['30 Mountain'], ['1 Shock']],
};
for (const [site, [text, rows, side]] of Object.entries(SITES)) test('import: ' + site, () => assert.deepEqual(show(text), [rows, side]));
test('import: names of decks, and links explained', () => { assert.equal(fromText(SITES.Cockatrice[0]).name, 'Gobs'); assert.equal(fromText(SITES.Deckstats[0]).name, 'Goblins'); assert.equal(fromText('1 Shock', 'Mine').name, 'Mine'); assert.equal(fromText('1 Shock').name, 'Pasted deck'); assert.throws(() => fromText('https://moxfield.com/decks/abc'), /choose Export/); });
test('import: a list that doesn\u2019t name its commander', async () => {
  const kind = { 'Krenko, Mob Boss': ['Legendary Creature \u2014 Goblin', '3'], 'Zada, Hedron Grinder': ['Legendary Creature \u2014 Goblin', '3'] }, old = globalThis.fetch;
  globalThis.fetch = async (u, o) => ({ ok: true, status: 200, headers: new Map(), json: async () => ({ data: JSON.parse(o.body).identifiers.map(i => ({ id: i.name, name: i.name, set: 'x', collector_number: '1', type_line: (kind[i.name] || ['Basic Land'])[0], power: (kind[i.name] || [])[1], toughness: '3' })), not_found: [] }) });
  try {
    const list = t => build(fromText(t)); let d = await list('1 Zada, Hedron Grinder\n98 Mountain\n\n1 Krenko, Mob Boss'); assert.equal(d.guess, 'Krenko, Mob Boss'); assert.equal(d.maybe.length, 2); crown(d, d.guess); assert.deepEqual([d.commanders, d.main.length], [['Krenko, Mob Boss'], 99]);
    d = await list('98 Mountain\n1 Zada, Hedron Grinder\n1 Krenko, Mob Boss'); assert.equal(d.guess, undefined); assert.equal(d.maybe.length, 2); d = await list('60 Mountain'); assert.equal(d.maybe, undefined); d = await list('Commander\n1 Krenko, Mob Boss\nDeck\n99 Mountain'); assert.equal(d.maybe, undefined);
    d = await list('99 Mountain\n\nSideboard\n1 Krenko, Mob Boss'); assert.equal(d.guess, 'Krenko, Mob Boss'); crown(d, d.guess); assert.deepEqual([d.side.length, d.commanders.length], [0, 1]);
  } finally { globalThis.fetch = old; } assert.ok(canLead({ type: 'Planeswalker', text: 'X can be your commander.' })); assert.ok(!canLead({ type: 'Creature', p: '1' }));
});
