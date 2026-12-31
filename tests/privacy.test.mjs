// The privacy notice has to stay true, so these fail when the app and the notice drift apart.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = f => readFileSync(new URL('../' + f, import.meta.url), 'utf8'), notice = read('privacy.html');

test('the notice is published, and linked before sign-in, by the account and in About', () => {
  assert.match(read('.github/workflows/publish.yml'), /cp -r [^&]*\bprivacy\.html\b/); const app = read('js/app.js'); assert.equal(app.split('href="privacy.html"').length - 1, 2); assert.match(read('js/settings.js'), /href="privacy\.html"/);
});
test('the notice runs no code and loads nothing from elsewhere', () => {
  assert.doesNotMatch(notice, /<script|<iframe|<img|style="/); assert.match(notice, /default-src 'none'/); [...notice.matchAll(/<link[^>]+href="([^"]+)"/g)].forEach(m => assert.doesNotMatch(m[1], /^(https?:)?\/\//));
});
test('every service the app may contact is in the notice', () => {
  const known = { 'www.gstatic.com': 'Google', 'apis.google.com': 'Google', '*.googleapis.com': 'Google', 'goldfish-b49fc.firebaseapp.com': 'Firebase', 'cards.scryfall.io': 'Scryfall', 'api.scryfall.com': 'Scryfall', '0.peerjs.com': 'PeerJS' };
  const hosts = new Set([...read('index.html').match(/Content-Security-Policy" content="([^"]+)"/)[1].matchAll(/(?:https|wss):\/\/([^/\s;]+)/g)].map(m => m[1])); hosts.forEach(h => { assert.ok(known[h], h + ' is new: add it to privacy.html, then here'); assert.ok(notice.includes(known[h]), known[h]); });
});
test('everything stored online is in the download and is deleted with the account', () => {
  const kinds = new Set([...read('firestore.rules').matchAll(/match \/([a-z]+)\/\{/g)].map(m => m[1]).filter(k => k !== 'databases')), js = read('js/account.js'), part = (a, b) => js.slice(js.indexOf(a), js.indexOf(b, js.indexOf(a))), copy = part('export async function everything', '\n}'), gone = part('export async function erase', '\n}');
  assert.deepEqual([...kinds].sort(), ['archidekt', 'friends', 'games', 'invites', 'messages', 'names', 'online', 'own', 'tables', 'users'], 'a new place to store things: cover it in privacy.html, everything() and erase()');
  kinds.forEach(k => { if (k !== 'names') assert.ok(copy.includes("'" + k + "'"), 'download: ' + k); if (k !== 'users') assert.ok(gone.includes("'" + k + "'"), 'delete: ' + k); }); // names/ only says who has the username, which is in the account
});
