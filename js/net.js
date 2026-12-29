// Connections for live games. Players' browsers talk to each other directly (WebRTC, through PeerJS); PeerJS's free public service only introduces them.
// Nothing here knows about the game: it carries messages, and keeps trying when a connection drops.
const ID = 'goldfish-table-', BEAT = 5000;
let lib = null;
const load = () => lib || (lib = new Promise((ok, no) => { const s = document.createElement('script'); s.src = new URL('./vendor/peerjs.min.js', import.meta.url).href; s.onload = () => ok(window.Peer); s.onerror = () => { lib = null; s.remove(); no(new Error('offline')); }; document.head.append(s); }));
/** gf_broker in localStorage points at another PeerJS server, for tests or for running your own. */
const options = () => Object.assign({ debug: 0 }, JSON.parse(localStorage.getItem('gf_broker') || '{}'));

/** How two browsers find a route to each other. Voice chat uses the same as the game. */
export const ice = async () => { await load(); return options().config || window.peerjs.util.defaultConfig; };

/** One connection: messages both ways, and gone() once when it ends or goes quiet. */
function wire(c, heard, gone) {
  let quiet = 0, over = false; const end = () => { if (over) return; over = true; clearInterval(t); try { c.close(); } catch (e) { /* already closed */ } gone(w); };
  // missed beats are counted, not timed, so a browser that slows down a hidden tab doesn't cut anyone off
  const t = setInterval(() => { if (++quiet > 4) return end(); w.send({ k: 'ping' }); }, BEAT), w = { send: m => { if (!over && c.open) c.send(JSON.stringify(m)); }, end: end };
  c.on('data', d => { quiet = 0; if (over || typeof d !== 'string' || d.length > 4e6) return; let m; try { m = JSON.parse(d); } catch (e) { return; } if (!m || typeof m !== 'object' || m.k === 'pong') return; if (m.k === 'ping') return w.send({ k: 'pong' }); heard(m, w); });
  c.on('close', end); c.on('error', end); c.on('iceStateChanged', s => { if (s === 'failed' || s === 'closed') end(); }); return w;
}

/** The host: waits for players at a code. on: { up(), down(why), heard(message, wire), gone(wire) } */
export function listen(code, on) {
  let peer = null, t = 0, stop = false; const later = ms => { clearTimeout(t); if (!stop) t = setTimeout(go, ms); };
  async function go() {
    if (stop) return; if (peer && !peer.destroyed && peer.disconnected && peer.id) { try { peer.reconnect(); } catch (e) { /* tries again below */ } return later(6000); } if (peer && !peer.destroyed) return;
    let P; try { P = await load(); } catch (e) { on.down('offline'); return later(5000); } if (stop) return; const p = peer = new P(ID + code, options());
    p.on('open', () => { clearTimeout(t); on.up(); }); p.on('connection', c => wire(c, on.heard, on.gone)); p.on('disconnected', () => { if (stop) return; on.down('offline'); later(2500); });
    p.on('error', e => { if (e.type === 'peer-unavailable' || e.type === 'webrtc') return; on.down(e.type === 'unavailable-id' ? 'taken' : 'offline'); if (e.type === 'unavailable-id') { p.destroy(); later(4000); } else later(4000); });
  }
  go(); return { stop: () => { stop = true; clearTimeout(t); if (peer) peer.destroy(); } };
}
/** A guest: connects to a code, and again whenever the connection drops. on: { up(wire), down(why), heard(message) }. why: 'nohost' or 'offline' */
export function dial(code, on) {
  let peer = null, w = null, t = 0, dog = 0, stop = false, n = 0; const later = why => { if (stop) return; clearTimeout(dog); clearTimeout(t); on.down(why); t = setTimeout(go, Math.min(6000, 1500 + 1000 * n++)); };
  async function go() {
    if (stop) return; const old = w; w = null; if (old) old.end(); if (peer) peer.destroy(); let P; try { P = await load(); } catch (e) { return later('offline'); } if (stop) return; const p = peer = new P(options()), mine = () => p === peer && !stop;
    clearTimeout(dog); dog = setTimeout(() => { if (mine()) later('nohost'); }, 20000);
    p.on('open', () => { if (!mine() || w) return; const c = p.connect(ID + code, { reliable: true }), x = w = wire(c, m => { if (w === x) on.heard(m); }, () => { if (w === x) { w = null; later('nohost'); } }); c.on('open', () => { if (w !== x) return; clearTimeout(dog); n = 0; x.up = true; on.up(x); }); });
    p.on('error', e => { if (mine() && !(w && w.up)) { const x = w; w = null; if (x) x.end(); later(e.type === 'peer-unavailable' ? 'nohost' : 'offline'); } });
  }
  go(); return { send: m => !!(w && w.up && (w.send(m), true)), stop: () => { stop = true; clearTimeout(t); clearTimeout(dog); const x = w; w = null; if (x) x.end(); if (peer) peer.destroy(); } };
}
