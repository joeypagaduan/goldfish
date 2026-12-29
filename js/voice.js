// Talking to each other at a live table. Each pair of players' browsers has its own audio connection; the table (room.js) only introduces them.
// The microphone is never on until you join, and it's let go when you leave.
import { esc, toast } from './ui.js';
import { audio } from './sound.js';
import { talk, withFriends } from './settings.js';
import { ice } from './net.js';

let link = null, on = false, joining = false, me = '', mic = null, muted = false, list = [], mics = [], conf = null, beat = 0; // list: who's in, as the host says: { p: seat, id, mute, name }
const peers = new Map(), ears = new Map(); // connections, and how loud everyone is, by voice id
const newId = () => Array.from(crypto.getRandomValues(new Uint8Array(12)), x => (x % 36).toString(36)).join('');
const other = p => (list.find(x => x.id === p.id) || {}).name || 'them';

/* ---------- joining and leaving ---------- */
/** A table to talk at. send(message) goes to the host, and says whether it could. */
export function voiceAt(send) { voiceOff(); link = send; withFriends(true); }
/** Leaving the table: hangs up and lets go of the microphone. */
export function voiceOff() { quit(); link = null; list = []; withFriends(false); }
/** The connection to the host is back, and it has forgotten us. */
export function voiceBack() { list = []; if (on) { drop(); me = newId(); say(); } draw(); }
const say = () => link && link(on ? { k: 'voice', on: true, id: me, mute: muted || !mic } : { k: 'voice', on: false });
const drop = () => [...peers.values()].forEach(hang);
function quit() { on = joining = false; clearInterval(beat); drop(); letGo(); ears.clear(); talk.on = false; }
function letGo() { if (mic) { mic.onended = null; mic.stop(); mic = null; } ears.delete('me'); }
async function enter() {
  if (on || joining || !link) return; const at = link; joining = true; draw();
  try { conf = await ice(); } catch (e) { if (link === at) { joining = false; draw(); toast('Couldn\u2019t start voice chat. Check your internet.'); } return; }
  muted = false; await openMic(() => link === at && joining); if (link !== at || !joining) return;
  joining = false; on = talk.on = true; me = newId(); beat = setInterval(listen, 120); say(); draw();
}
function leave() { quit(); say(); draw(); }
/** Asks for the microphone. Without one you can still listen. wanted(): whether you're still here once the browser has asked. */
async function openMic(wanted) {
  const id = localStorage.getItem('gf_mic'), how = { echoCancellation: true, noiseSuppression: true, autoGainControl: true }, ask = x => navigator.mediaDevices.getUserMedia({ audio: Object.assign({}, how, x) }); let s;
  try { if (!navigator.mediaDevices) throw new Error('none'); s = await ask(id ? { deviceId: { ideal: id } } : {}); }
  catch (e) { if (wanted()) toast(e.name === 'NotAllowedError' ? 'Your browser is blocking the microphone. You can listen. To talk, allow it for this page, then click Turn on mic.' : 'No microphone found. You can still listen.'); return false; }
  const t = s.getAudioTracks()[0]; if (!wanted()) { t.stop(); return false; }
  letGo(); mic = t; t.enabled = !muted; t.onended = () => { if (mic === t) unplugged(); }; hear('me', new MediaStream([t])); peers.forEach(p => { if (p.tx) p.tx.replaceTrack(t).catch(() => {}); }); await findMics(); return true;
}
async function unplugged() { letGo(); if (!await openMic(() => on)) peers.forEach(p => { if (p.tx) p.tx.replaceTrack(null).catch(() => {}); }); if (on) { say(); draw(); } }
async function findMics() { try { mics = (await navigator.mediaDevices.enumerateDevices()).filter(d => d.kind === 'audioinput' && d.deviceId && d.deviceId !== 'communications'); } catch (e) { mics = []; } }
async function toggle() { if (!on) return; if (!mic) { muted = false; if (!await openMic(() => on)) return; } else { muted = !muted; mic.enabled = !muted; } say(); draw(); }

/* ---------- connections ---------- */
/** News from the host: who's in, or something another player's browser needs to tell ours. */
export function voiceHeard(m) {
  if (m.k === 'voice') { list = m.list; if (on && list.some(x => x.id === me)) { list.forEach(x => { if (x.id !== me && !peers.has(x.id)) meet(x.id); }); [...peers.values()].forEach(p => { if (!list.some(x => x.id === p.id)) hang(p); }); } return draw(); }
  const p = peers.get(m.from); if (p && m.d) p.queue = p.queue.then(() => step(p, m.d)).catch(() => {}); // one at a time: a route can arrive while the offer is still being read
}
const tell = (p, d) => link && link({ k: 'rtc', to: p.id, d: d }), leads = p => me < p.id; // one side of each pair always makes the offer, so they never clash
function meet(id) { const p = { id: id, n: 0, tries: 0, queue: Promise.resolve() }; peers.set(id, p); if (leads(p)) offer(p); }
function hang(p) { peers.delete(p.id); ears.delete(p.id); clearTimeout(p.timer); if (p.pc) p.pc.close(); p.pc = null; if (p.el) { p.el.pause(); p.el.srcObject = null; } }
function build(p, n) {
  clearTimeout(p.timer); if (p.pc) p.pc.close(); const pc = p.pc = new RTCPeerConnection(conf), now = () => p.pc === pc; p.n = n; p.tx = null;
  let held = []; const route = d => now() && tell(p, d); // routes wait until the offer or answer they belong to has gone
  pc.described = type => { route({ n: n, sdp: { type: type, sdp: pc.localDescription.sdp } }); const l = held; held = null; l.forEach(route); }; pc.onicecandidate = e => { if (!e.candidate) return; const d = { n: n, ice: e.candidate.toJSON() }; if (held) held.push(d); else route(d); };
  pc.ontrack = e => { if (!now()) return; const s = new MediaStream([e.track]); p.el = p.el || new Audio(); p.el.srcObject = s; p.el.volume = talk.gain(); p.el.play().catch(() => {}); hear(p.id, s); };
  pc.onconnectionstatechange = () => { if (!now()) return; if (pc.connectionState === 'connected') { p.tries = 0; clearTimeout(p.timer); } if (pc.connectionState === 'failed') { p.tries++; if (leads(p)) offer(p); else tell(p, { n: n, again: true }); } draw(); };
  return pc;
}
async function offer(p) {
  const pc = build(p, p.n + 1); p.tx = pc.addTransceiver(mic || 'audio', { direction: 'sendrecv' }).sender;
  p.timer = setTimeout(() => { if (p.pc === pc && pc.connectionState !== 'connected') { p.tries++; offer(p); draw(); } }, 15000);
  try { await pc.setLocalDescription(await pc.createOffer()); pc.described('offer'); } catch (e) { /* the timer tries again */ }
}
async function step(p, d) {
  if (!peers.has(p.id)) return;
  if (d.sdp && d.sdp.type === 'offer') {
    if (leads(p)) return; const pc = build(p, d.n); await pc.setRemoteDescription(d.sdp); const t = pc.getTransceivers()[0]; t.direction = 'sendrecv'; p.tx = t.sender; await p.tx.replaceTrack(mic);
    await pc.setLocalDescription(await pc.createAnswer()); return pc.described('answer');
  }
  if (d.n !== p.n || !p.pc) return; if (d.again) { if (leads(p)) offer(p); } else if (d.sdp) { if (leads(p)) await p.pc.setRemoteDescription(d.sdp); } else if (d.ice) await p.pc.addIceCandidate(d.ice);
}

/* ---------- who's talking ---------- */
function hear(id, stream) { const c = audio(); if (!c) return; const a = c.createAnalyser(); a.fftSize = 512; const src = c.createMediaStreamSource(stream); src.connect(a); ears.set(id, { a: a, src: src, buf: new Float32Array(512), at: 0 }); }
function listen() {
  const t = Date.now(); ears.forEach(e => { e.a.getFloatTimeDomainData(e.buf); let n = 0; for (const v of e.buf) n += v * v; if (Math.sqrt(n / e.buf.length) > .012) e.at = t; });
  document.querySelectorAll('[data-mic]').forEach(b => { const x = list.find(y => y.p === +b.dataset.mic), e = x && ears.get(x.id === me ? 'me' : x.id); b.classList.toggle('talking', !!e && !x.mute && t - e.at < 400); });
}
talk.changed = () => peers.forEach(p => { if (p.el) p.el.volume = talk.gain(); });

/* ---------- on screen ---------- */
const pic = off => '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3a3 3 0 00-3 3v5a3 3 0 006 0V6a3 3 0 00-3-3zM5.500 11a6.500 6.500 0 0013 0M12 17.500V21' + (off ? 'M3.500 3.500l17 17' : '') + '"/></svg>';
/** A microphone by the name of whoever is in voice chat. It lights up as they talk. */
export function micOf(p) { const x = list.find(y => y.p === p), t = x && (x.mute ? 'In voice chat, muted' : 'In voice chat'); return '<i class="micat' + (x && x.mute ? ' mute' : '') + '" data-mic="' + p + '"' + (x ? ' role="img" title="' + t + '" aria-label="' + t + '">' + pic(x.mute) : ' hidden>') + '</i>'; }
const and = l => (l.length < 2 ? l.join('') : l.slice(0, -1).join(', ') + ' and ' + l[l.length - 1]);
function inside() {
  const names = list.filter(x => x.id !== me).map(x => x.name), late = [...peers.values()].filter(p => !p.pc || p.pc.connectionState !== 'connected'), stuck = late.filter(p => p.tries > 1);
  if (!on) return '<button data-talk="in"' + (joining ? ' disabled' : '') + '>' + pic() + (joining ? 'Joining\u2026' : 'Join voice chat') + '</button>' + (names.length ? '<p>' + esc(and(names)) + (names.length > 1 ? ' are' : ' is') + ' in voice chat.</p>' : '');
  const now = localStorage.getItem('gf_mic') || (mic && mic.getSettings().deviceId);
  return '<div class="row"><button data-talk="mute" class="' + (mic && !muted ? 'go' : 'hushed') + '" title="I">' + pic(!mic || muted) + (!mic ? 'Turn on mic' : muted ? 'Unmute' : 'Mute') + '</button><button data-talk="out">Leave voice</button></div>' +
    '<p>' + (stuck.length ? 'Can\u2019t connect your voices to ' + esc(and(stuck.map(other))) + '. Still trying\u2026' : late.length ? 'Connecting to ' + esc(and(late.map(other))) + '\u2026' : names.length ? 'Talking with ' + esc(and(names)) + '.' : 'Nobody else has joined yet.') + '</p>' +
    (mics.filter(d => d.deviceId !== 'default').length > 1 ? '<select data-talk="mic" aria-label="Microphone">' + mics.map((d, k) => '<option value="' + esc(d.deviceId) + '"' + (d.deviceId === now ? ' selected' : '') + '>' + esc(d.label || 'Microphone ' + (k + 1)) + '</option>').join('') + '</select>' : '');
}
/** The voice chat controls, for the lobby and beside the game. */
export const voiceBox = () => '<div class="talk">' + inside() + '</div>';
function draw() { document.querySelectorAll('.talk').forEach(x => { x.innerHTML = inside(); }); document.querySelectorAll('[data-mic]').forEach(x => { x.outerHTML = micOf(+x.dataset.mic); }); }
document.addEventListener('click', e => { const b = e.target.closest('button[data-talk]'); if (!b) return; b.blur(); ({ in: enter, out: leave, mute: toggle })[b.dataset.talk](); }); // blur, so Space stays the game's
document.addEventListener('change', async e => { if (!e.target.matches('select[data-talk]')) return; localStorage.setItem('gf_mic', e.target.value); e.target.blur(); await openMic(() => on); if (on) { say(); draw(); } });
document.addEventListener('keydown', e => { if (on && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey && e.key.toLowerCase() === 'i' && !e.target.matches('input, textarea, select')) toggle(); });
if (navigator.mediaDevices && navigator.mediaDevices.addEventListener) navigator.mediaDevices.addEventListener('devicechange', async () => { if (on) { await findMics(); draw(); } });
