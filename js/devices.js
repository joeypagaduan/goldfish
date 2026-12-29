// Which microphone and speakers to use. Kept in this browser only, since another computer has other devices.
import { $, esc, toast, modal } from './ui.js';
import { audio, output } from './sound.js';

const read = k => localStorage.getItem(k) || '', keep = (k, v) => (v ? localStorage.setItem(k, v) : localStorage.removeItem(k));
export const micId = () => read('gf_mic'), outId = () => read('gf_out');
/** Whoever uses the devices is told when the choice changes (voice.js). */
export const picked = { mic: () => {}, out: () => {} };
const media = typeof navigator !== 'undefined' && navigator.mediaDevices, voices = typeof HTMLMediaElement !== 'undefined' && 'setSinkId' in HTMLMediaElement.prototype, game = typeof AudioContext !== 'undefined' && 'setSinkId' in AudioContext.prototype;
/** Two notes at a steady volume, whatever the sliders say. */
function chime() { const c = audio(); if (!c) return; [523.3, 784].forEach((f, k) => { const o = c.createOscillator(), g = c.createGain(), t = c.currentTime + .08 + k * .22; o.frequency.value = f; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.22, t + .02); g.gain.exponentialRampToValueAtTime(.001, t + .7); o.connect(g).connect(c.destination); o.start(t); o.stop(t + .75); }); }
let mics = [], outs = [], named = false, test = null;
/** Sends someone's voice to the chosen speakers, or to the usual ones when they're not there. */
export const route = el => { if (voices && el) el.setSinkId(outId()).catch(() => el.setSinkId('').catch(() => {})); };

async function find() {
  if (!media || !media.enumerateDevices) return; const l = await media.enumerateDevices().catch(() => []), of = k => l.filter(d => d.kind === k && d.deviceId && !/^(default|communications)$/.test(d.deviceId));
  mics = of('audioinput'); outs = of('audiooutput'); named = l.some(d => d.kind === 'audioinput' && d.label);
}
const list = (kind, label, all, now, off) => '<label>' + label + '<select data-dev="' + kind + '"' + (off ? ' disabled' : '') + '><option value="">Same as this computer</option>' + all.map((d, k) => '<option value="' + esc(d.deviceId) + '"' + (d.deviceId === now ? ' selected' : '') + '>' + esc(d.label || label + ' ' + (k + 1)) + '</option>').join('') + (now && !all.some(d => d.deviceId === now) && named ? '<option value="' + esc(now) + '" selected>Not plugged in right now</option>' : '') + '</select></label>';
function inside() {
  if (!media) return '<p class="soft">This browser can\u2019t choose audio devices.</p>';
  return '<div class="devrow">' + list('mic', 'Microphone', mics, micId()) + '<button type="button" data-devdo="mic">' + (test ? 'Stop' : 'Test') + '</button></div>' + (test ? '<div class="level"><i></i></div><p class="soft">' + (test.on ? 'Say something. The bar should move.' : 'Starting\u2026') + '</p>' : '') +
    '<div class="devrow">' + list('out', 'Speakers or headphones', outs, outId(), !voices && !game) + '<button type="button" data-devdo="out">Test</button></div>' + (!voices && !game ? '<p class="soft">This browser always plays through the device your computer is set to.</p>' : !game ? '<p class="soft">In this browser, the choice moves your friends\u2019 voices. Music and effects stay on the device your computer is set to.</p>' : '') +
    (named ? '' : '<p class="soft">Your browser hides the names of your devices until it may use the microphone.</p><div><button type="button" data-devdo="ask">Show my devices</button></div>');
}
/** The choices, for settings and for the voice chat dialog. */
export function deviceBox() { find().then(draw); return '<div class="devs">' + inside() + '</div>'; }
function draw() { document.querySelectorAll('.devs').forEach(x => { const f = x.contains(document.activeElement) && document.activeElement.dataset, q = f && (f.dev ? '[data-dev=' + f.dev + ']' : f.devdo ? '[data-devdo=' + f.devdo + ']' : ''); x.innerHTML = inside(); if (q && $(q, x)) $(q, x).focus({ preventScroll: true }); }); }
export function devicesDialog() { modal('<h2>Microphone and speakers</h2>' + deviceBox() + '<p class="soft">Kept on this computer only.</p><div class="row"><button class="go" data-do="close">Done</button></div>', {}, { onclose: quiet }).classList.add('devdlg'); }

const why = e => (e && e.name === 'NotAllowedError' ? 'Your browser is blocking the microphone. Allow it for this page, then try again.' : 'That microphone can\u2019t be used right now.');
const ask = () => media.getUserMedia({ audio: micId() ? { deviceId: { ideal: micId() } } : true });
/** The microphone test: how loud you are, for as long as it's on screen. */
async function tryMic() {
  if (test) return quiet(); const t = test = { on: false }; draw(); let s; try { s = await ask(); } catch (e) { if (test === t) { quiet(); toast(why(e)); } return; }
  if (test !== t) return s.getTracks().forEach(x => x.stop()); await find(); const c = audio(); if (!c || test !== t) { s.getTracks().forEach(x => x.stop()); if (test === t) quiet(); return; }
  const a = c.createAnalyser(), src = c.createMediaStreamSource(s), buf = new Float32Array(512); a.fftSize = 512; src.connect(a); t.on = true; t.end = () => { clearInterval(t.timer); src.disconnect(); s.getTracks().forEach(x => x.stop()); }; draw();
  t.timer = setInterval(() => { const l = document.querySelectorAll('.level i'); if (!l.length) return quiet(); a.getFloatTimeDomainData(buf); let n = 0; for (const v of buf) n += v * v; l.forEach(i => { i.style.width = Math.min(100, Math.sqrt(n / buf.length) * 420) + '%'; }); }, 60);
}
function quiet() { const t = test; test = null; if (t && t.end) t.end(); if (t) draw(); }

if (typeof document !== 'undefined') {
  output(outId());
  document.addEventListener('click', async e => { const b = e.target.closest('[data-devdo]'); if (!b) return; if (b.dataset.devdo === 'mic') tryMic(); if (b.dataset.devdo === 'out') chime(); if (b.dataset.devdo === 'ask') { try { (await media.getUserMedia({ audio: true })).getTracks().forEach(x => x.stop()); } catch (x) { return toast(why(x)); } await find(); draw(); } });
  document.addEventListener('change', async e => {
    const k = e.target.dataset && e.target.dataset.dev; if (!k) return; keep(k === 'mic' ? 'gf_mic' : 'gf_out', e.target.value); if (k === 'mic') { picked.mic(); if (test) { quiet(); tryMic(); } return; }
    if (!await output(outId()) && game) toast('Those speakers can\u2019t be used right now, so sound stays where it was.'); picked.out(); chime();
  });
  if (media && media.addEventListener) media.addEventListener('devicechange', async () => { await find(); output(outId()); picked.out(); draw(); }); // something was plugged in or pulled out
}
