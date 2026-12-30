// The sleeves someone has saved. The list travels with their settings; each picture is kept on its own, in this browser and in their account.
import { getKv, setKv } from './decks.js';
import { sleeveOk } from './backs.js';
const KEY = 'gf_sleeves', ID = /^sleeve-[a-z0-9]{10}$/, clip = (v, n) => String(v == null ? '' : v).trim().slice(0, n);
export const ROOM = 60;
/** Where the pictures are kept online (account.js). Without it they stay in this browser. */
export const online = { put: null, get: null, drop: null, list: null };
const pics = new Map();
/** [{ id, name, by }], the newest first. */
export function saved() { try { const l = JSON.parse(localStorage.getItem(KEY) || '[]'); return (Array.isArray(l) ? l : []).filter(x => x && ID.test(x.id)).slice(0, ROOM).map(x => ({ id: x.id, name: clip(x.name, 40), by: clip(x.by, 120) })); } catch (e) { return []; } }
const write = l => { localStorage.setItem(KEY, JSON.stringify(l)); if (online.list) setTimeout(online.list, 50); };
const owe = async (id, what) => { const t = (await getKv('sleevetodo')) || {}; if (what) t[id] = what; else delete t[id]; await setKv('sleevetodo', t); };
/** Sends what couldn't be sent before. */
let line = Promise.resolve();
export const catchUp = () => (line = line.then(async () => { if (!online.put) return; for (const [id, what] of Object.entries((await getKv('sleevetodo')) || {})) { if (what === 'put') { const v = await getKv(id); if (v) await online.put(id, v); } else await online.drop(id); await owe(id, null); } }).catch(() => {}));
/** Saves a picture and returns its id, or '' when the collection is full. */
export async function save(v, name, by) {
  if (!sleeveOk(v) || v[0] !== 'd') return ''; const l = saved(); if (l.length >= ROOM) return '';
  const id = 'sleeve-' + Array.from(crypto.getRandomValues(new Uint8Array(10)), b => 'abcdefghijkmnpqrstuvwxyz23456789'[b % 32]).join(''); pics.set(id, v); await setKv(id, v); await owe(id, 'put'); write([{ id, name: clip(name, 40) || 'My sleeve', by: clip(by, 120) }].concat(saved())); catchUp(); return id;
}
export async function remove(id) { write(saved().filter(x => x.id !== id)); pics.delete(id); await setKv(id, null); await owe(id, 'del'); catchUp(); }
/** A saved picture, or '' when it can't be had right now. */
export async function picture(id) {
  if (!ID.test(id)) return ''; if (pics.has(id)) return pics.get(id); let v = await getKv(id).catch(() => null); if (!v && online.get) { v = await online.get(id).catch(() => null); if (v && sleeveOk(v)) setKv(id, v).catch(() => {}); } if (!v || !sleeveOk(v)) return ''; pics.set(id, v); return v;
}
/** Another person signed in on this computer. */
export const forget = () => pics.clear();
