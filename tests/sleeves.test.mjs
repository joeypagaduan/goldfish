import test from 'node:test';
import assert from 'node:assert/strict';
import { sleeveOk, tidySleeve, MOST } from '../js/backs.js';

test('a sleeve is a small JPEG or a plain color, and nothing else', () => {
  assert.ok(sleeveOk('') && sleeveOk('#a62a2a') && sleeveOk('data:image/jpeg;base64,/9j/4AAQ=='));
  ['red', '#a62', 'https://example.com/a.jpg', 'data:image/svg+xml;base64,PHN2Zz4=', 'data:image/jpeg;base64,AA");}body{display:none', 'data:image/jpeg;base64,AA\n', '#a62a2a;}', 'data:image/jpeg;base64,' + 'A'.repeat(MOST + 200), null, 5, { v: '' }].forEach(v => assert.ok(!sleeveOk(v), String(v).slice(0, 60)));
  assert.deepEqual(tidySleeve({ v: 'javascript:1', by: 'x' }), { v: '', by: '' }); assert.deepEqual(tidySleeve(null), { v: '', by: '' }); assert.equal(tidySleeve({ v: '#000000', by: 'y'.repeat(500) }).by.length, 120); assert.equal(tidySleeve({ v: '#000000', by: {} }).by, '');
});
