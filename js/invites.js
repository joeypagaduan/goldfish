// Invites to a table: whoever has a seat asks people who are online, and they join or decline from wherever they are in Goldfish.
// invites/{to}_{from} holds the last one from one person to another. status: ask, then yes or no from the one who's asked, or off when it no longer holds (firestore.rules).
import { $, esc, toast, avatar } from './ui.js';
import { cloud, listener } from './account.js';
import { myPhoto, clock } from './people.js';
import { others, views, showPeople, lookForPeople } from './friends.js';
import { FORMATS } from './engine.js';
import { play as sound } from './sound.js';

const LASTS = 10 * 60000, OLD = 60 * 60000; // how long an invite holds, and when it's thrown away
let hook = null, stop = null, starting = false, got = [], sent = new Map(), first = true, skew = 0, sure = '', later = new Set(); const ours = new Set(); // ours: sent by this page, so another tab doesn't call them off
const c_ = () => { const c = cloud(); return c && c.prof && c.prof.name ? c : null; }, fresh = x => Date.now() + skew - x.at < LASTS;
/** h.at(): { code, fmt, names, full } while you're at a table that hasn't started. h.leaving(code): what joining would make you leave, or ''. h.join(code). */
export function startInvites(h) { hook = h; views.invite = list; setInterval(tick, 15000); setTimeout(tick, 1500); }
function tick() { const c = c_(); if (!c) { if (stop) { stop(); stop = null; } got = []; sent = new Map(); } else listen(c); invitesNow(); cards(); }
async function listen(c) {
  if (stop || starting) return; starting = true;
  try {
    skew = await clock(); const { F, db } = await listener(), q = k => F.query(F.collection(db, 'invites'), F.where(k, '==', c.uid)), rows = s => s.docs.map(d => { const x = d.data({ serverTimestamps: 'estimate' }); return Object.assign({}, x, { id: d.id, at: x.at ? x.at.toMillis() : Date.now() + skew }); }), ends = []; first = true;
    const over = () => { ends.forEach(f => f()); stop = null; }; stop = over; // if it breaks off, the next tick starts it again
    ends.push(F.onSnapshot(q('to'), s => { const was = new Set(got.filter(x => x.status === 'ask').map(x => x.id + x.at)); got = rows(s); if (got.some(x => x.status === 'ask' && fresh(x) && !s.metadata.hasPendingWrites && !was.has(x.id + x.at))) sound('alert'); cards(); }, over));
    ends.push(F.onSnapshot(q('from'), s => { const was = sent; sent = new Map(rows(s).map(x => [x.to, x])); if (!first) sent.forEach((x, u) => { const y = was.get(u); if (y && y.status === 'ask' && y.code === x.code && /^(yes|no)$/.test(x.status) && ours.has(u)) { const p = others().find(z => z.uid === u), n = p ? p.name : 'Your guest'; sound('life', 0, .5); toast(x.status === 'yes' ? n + ' is joining your table' : n + ' declined your invite'); } }); first = false; sent.forEach(x => { if (Date.now() + skew - x.at > OLD) c.S.deleteDoc(c.S.doc(c.db, 'invites', x.id)).catch(() => {}); }); showPeople(); }, over));
  } catch (e) { /* the next tick tries again */ } finally { starting = false; }
}

/* ---------- asking ---------- */
const stands = (x, T) => !!x && x.code === T.code && ((x.status === 'ask' && fresh(x)) || x.status === 'no');
function list() {
  const T = hook && hook.at(); if (!T) return ''; if (!cloud()) return '<p class="soft">Can\u2019t see who\u2019s online right now.</p>'; const all = others(true); if (all === null) return '<p class="soft">Looking for people\u2026</p>'; const l = all.filter(p => !T.names.includes(p.name)); if (!l.length) return '<p class="soft">' + (all.length ? 'Everyone who\u2019s online is already here.' : 'Nobody else is online right now. They show up here when they are.') + '</p>';
  return '<ul class="asks">' + l.map(p => { const x = sent.get(p.uid), on = stands(x, T); return '<li>' + avatar(p.name, p.photo) + '<div><b>' + esc(p.name) + '</b><small>' + (p.pal ? 'Friend, ' : '') + (p.doing === 'game' ? 'in a game' : p.doing === 'table' ? 'at a table' : 'online') + '</small></div>' + (on ? '<span class="soft">' + (x.status === 'no' ? 'Declined' : 'Invited') + '</span>' : T.full ? '<span class="soft">No free seat</span>' : '<button data-do="invite" data-u="' + esc(p.uid) + '" aria-label="Invite ' + esc(p.name) + '">Invite</button>') + '</li>'; }).join('') + '</ul>';
}
export async function invite(b) {
  const c = c_(), T = hook.at(), u = b.dataset.u, p = others().find(x => x.uid === u); if (!T || !p) return; if (!c) return toast('Couldn\u2019t connect. Check your connection and try again.'); b.disabled = true; const x = sent.get(u);
  if (x && Date.now() + skew - x.at < 30000) { b.disabled = false; return toast('You invited ' + p.name + ' a moment ago. Give it half a minute.'); }
  try { ours.add(u); await c.S.setDoc(c.S.doc(c.db, 'invites', u + '_' + c.uid), { to: u, from: c.uid, name: c.prof.name, photo: myPhoto(), code: T.code, fmt: T.fmt, status: 'ask', at: c.S.serverTimestamp() }); toast('Invited ' + p.name); } catch (e) { b.disabled = false; toast('The invite wasn\u2019t sent. Try again in a moment.'); }
}
const answer = (x, status) => { const c = c_(); return c ? c.S.updateDoc(c.S.doc(c.db, 'invites', x.id), { status: status }).catch(() => {}) : null; };
/** Your table started, filled up or closed: invites to it no longer hold. */
export function invitesNow() { if (!hook) return; const T = hook.at(); sent.forEach((x, u) => { if (ours.has(u) && x.status === 'ask' && !(T && T.code === x.code && !T.full)) { x.status = 'off'; answer(x, 'off'); } }); }

/* ---------- being asked ---------- */
/** A card for each invite, over whatever you're doing. Nothing underneath stops for it. */
function cards() {
  const old = $('#invited'), l = got.filter(x => x.status === 'ask' && fresh(x) && !later.has(x.id + x.at) && /^[a-z0-9]{8}$/.test(x.code)).sort((a, b) => b.at - a.at).slice(0, 3), key = JSON.stringify([l.map(x => x.id + x.at), sure]); if (old && old.dataset.key === key) return; const had = old && old.contains(document.activeElement); if (old) old.remove(); if (!l.length) { sure = ''; return; }
  const d = document.createElement('div'); d.id = 'invited'; d.dataset.key = key; d.setAttribute('role', 'region'); d.setAttribute('aria-label', 'Invites'); d.setAttribute('aria-live', 'polite');
  d.innerHTML = l.map(x => { const out = sure === x.id ? hook.leaving(x.code) : ''; return '<div>' + avatar(x.name, x.photo, 'lg') + '<p><b>' + esc(x.name) + '</b> ' + (out ? 'is waiting.' : 'invited you to their table.') + '<small>' + (out ? esc(out) : esc((FORMATS[x.fmt] || { name: 'Game' }).name)) + '</small></p><span class="row"><button class="go" data-a="yes" data-i="' + esc(x.id) + '">' + (out ? 'Leave and join' : 'Join') + '</button><button data-a="' + (out ? 'back' : 'no') + '" data-i="' + esc(x.id) + '">' + (out ? 'Go back' : 'Decline') + '</button></span></div>'; }).join('');
  d.onclick = e => {
    const b = e.target.closest('button'), x = b && got.find(y => y.id === b.dataset.i); if (!x) return; const a = b.dataset.a; if (a === 'back') { sure = ''; return cards(); } if (a === 'yes' && sure !== x.id && hook.leaving(x.code)) { sure = x.id; return cards(); }
    sure = ''; later.add(x.id + x.at); cards(); if (a === 'no') { answer(x, 'no'); return; } answer(x, 'yes'); hook.join(x.code);
  };
  document.body.append(d); if (had) $('button', d).focus();
}
export const lookToInvite = () => { showPeople(); lookForPeople(); };
