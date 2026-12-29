// Card sleeves: the picture on the back of a player's cards. Made from a card's art or a picture of their own, cropped to size and kept with their settings.
import { $, esc, toast, modal, closeModal } from './ui.js';
import { searchArt } from './cards.js';
import { MOST, sleeveOk, tidySleeve } from './backs.js';
const KEY = 'gf_sleeve', W = 244, H = 340;
export const COLORS = { Black: '#17181c', Slate: '#46505e', White: '#e9e7e1', Red: '#a62a2a', Orange: '#d96d1e', Gold: '#c99a2e', Green: '#2c7a47', Teal: '#1c7f86', Blue: '#2a5cad', Purple: '#6b3fa0', Pink: '#cf5f93' };
export function mySleeve() { try { return tidySleeve(JSON.parse(localStorage.getItem(KEY) || 'null')); } catch (e) { return tidySleeve(null); } }
let heard = () => {};
/** f runs whenever you change your sleeves. */
export const onSleeve = f => { heard = f; };
function keep(x) { try { if (x.v) localStorage.setItem(KEY, JSON.stringify(x)); else localStorage.removeItem(KEY); } catch (e) { toast('This browser has no room left to keep that.'); return; } heard(); }
const paintOf = v => (v[0] === '#' ? 'linear-gradient(135deg, #ffffff38, #fff0 42%, #00000040) ' + v : 'url("' + v + '") center / 100% 100%');
let painted = '';
/** Tells the page what each player's card backs look like: --slv0, --slv1 and so on. A player without sleeves has none. */
export function paintSleeves(list) {
  const t = ':root { ' + list.map((x, p) => { const y = tidySleeve(x); return y.v ? '--slv' + p + ': ' + paintOf(y.v) + ';' : ''; }).join(' ') + ' }'; if (t === painted) return; painted = t;
  let e = document.getElementById('slv'); if (!e) { e = document.createElement('style'); e.id = 'slv'; document.head.append(e); } e.textContent = t;
}

/* ---------- choosing ---------- */
const sample = v => '<div class="card back sleeve_"' + (v ? ' style="--slv:' + esc(paintOf(v)) + '"' : '') + '></div>';
export function sleevePage() {
  const x = mySleeve();
  return '<p class="soft">The back of your cards, for you and everyone you play with.</p><div class="sleeves"><div class="now_">' + sample(x.v) + '<p class="soft">' + (x.v ? (x.v[0] === '#' ? 'Plain sleeves' : x.by ? esc(x.by) : 'Your own picture') : 'No sleeves') + '</p></div><div><button class="go" data-do="slart">Use a card\u2019s art\u2026</button><button data-do="slup">Upload a picture\u2026</button>' + (x.v ? '<button class="plain" data-do="slno">Play without sleeves</button>' : '') + '<h3>Plain colors</h3><div class="dots_">' + Object.entries(COLORS).map(([n, c]) => '<button data-do="slcol" data-v="' + c + '" style="background:' + c + '" aria-label="' + n + '" title="' + n + '" aria-pressed="' + (x.v === c) + '"></button>').join('') + '</div><p class="soft">Everyone at your table sees your sleeves, so pick a picture you\u2019re happy to share.</p></div></div>';
}
/** What the buttons on that page do. again() shows the page afresh. */
export const sleeveDo = again => ({
  slno: () => { keep({ v: '' }); again(); }, slcol: b => { keep({ v: b.dataset.v, by: '' }); again(); }, slart: () => findArt(again),
  slup: () => { const i = document.createElement('input'); i.type = 'file'; i.accept = 'image/*'; i.onchange = async () => { const f = i.files[0]; if (!f) return; if (f.size > 30e6) return toast('That picture is too big. Try one under 30 MB.'); try { crop(await createImageBitmap(f), '', again); } catch (e) { toast('That file couldn\u2019t be read as a picture.'); } }; i.click(); },
});
function findArt(again) {
  let list = [], run = 0; const m = modal('<h2>Find a card\u2019s art</h2><form class="row"><input id="aq" placeholder="Card name, such as Island" autocomplete="off" autofocus style="flex:1;width:auto"><button>Search</button></form><div class="arts" data-nomenu></div><p class="soft" id="as">Every printing with different art is shown.</p><div class="row"><button data-do="close">Cancel</button></div>', {
    art: async b => { const a = list[+b.dataset.k], i = new Image(); i.crossOrigin = 'anonymous'; $('#as', m).textContent = 'Loading\u2026'; i.onload = () => crop(i, a.name + ', art by ' + a.artist + '. \u2122 & \u00a9 Wizards of the Coast', again); i.onerror = () => { $('#as', m).textContent = 'That picture didn\u2019t load. Try again.'; }; i.src = a.art; } });
  m.style.width = '900px';
  $('form', m).onsubmit = async e => { e.preventDefault(); const q = $('#aq', m).value.trim(), k = ++run; if (!q) return; $('#as', m).textContent = 'Searching\u2026'; try { const l = await searchArt(q); if (k !== run) return; list = l; $('.arts', m).innerHTML = l.map((a, n) => '<button data-do="art" data-k="' + n + '"><img src="' + esc(a.art) + '" alt="" loading="lazy"><b>' + esc(a.name) + '</b><small>' + esc(a.artist) + '</small></button>').join(''); $('#as', m).textContent = l.length ? 'Click one to use it.' : 'Nothing found.'; } catch (err) { if (k === run) $('#as', m).textContent = 'The search didn\u2019t work. ' + err.message; } };
}
/** Moving and zooming a picture behind a frame the shape of a card. */
function crop(pic, by, again) {
  const m = modal('<h2>Fit it to the sleeve</h2><div class="crop"><canvas width="' + W * 2 + '" height="' + H * 2 + '" tabindex="0" aria-label="Your sleeve. Drag to move the picture, or use the arrow keys."></canvas><div><p class="soft">Drag the picture to move it. Zoom with the slider or the mouse wheel.</p><label>Zoom<input type="range" id="cz_" min="0" max="100" value="0"></label><div class="row"><button data-do="fill">Fill the sleeve</button><button data-do="whole">Show it all</button><button data-do="turn">Turn</button></div><p class="soft">' + esc(by) + '</p></div></div><div class="row"><button class="go" data-do="ok">Use these sleeves</button><button data-do="close">Cancel</button></div>', {
    fill: () => { z = cover(); x = y = 0; draw(true); }, whole: () => { z = least(); x = y = 0; draw(true); }, turn: () => { r = (r + 1) % 4; z = Math.max(z, least()); x = y = 0; draw(true); },
    ok: () => { const v = shrink(c); if (!v) return toast('That picture couldn\u2019t be saved. Try another one.'); closeModal(); keep({ v, by }); toast('Your cards are sleeved.'); again(); },
  });
  const c = $('canvas', m), g = c.getContext('2d'), s = $('#cz_', m), w = pic.width, h = pic.height; let r = 0, x = 0, y = 0, drag = null;
  const wide = () => (r % 2 ? h : w), tall = () => (r % 2 ? w : h), cover = () => Math.max(c.width / wide(), c.height / tall()), least = () => Math.min(c.width / wide(), c.height / tall()), top = () => cover() * 4; let z = cover();
  const place = (k, dx, dy) => { g.save(); g.translate(c.width / 2 + dx, c.height / 2 + dy); g.rotate(r * Math.PI / 2); g.scale(k, k); g.drawImage(pic, -w / 2, -h / 2); g.restore(); };
  const draw = set => {
    const mx = Math.max(0, (wide() * z - c.width) / 2), my = Math.max(0, (tall() * z - c.height) / 2); x = Math.max(-mx, Math.min(mx, x)); y = Math.max(-my, Math.min(my, y)); if (set) s.value = Math.round(100 * Math.log(z / least()) / Math.log(top() / least()));
    g.fillStyle = '#14181a'; g.fillRect(0, 0, c.width, c.height); if (z < cover() - 1e-6) { g.filter = 'blur(26px) brightness(.7)'; place(cover() * 1.2, 0, 0); g.filter = 'none'; } place(z, x, y);
  };
  const zoom = k => { const n = Math.max(least(), Math.min(top(), k)); x *= n / z; y *= n / z; z = n; };
  s.oninput = () => { zoom(least() * Math.pow(top() / least(), s.value / 100)); draw(); }; c.onwheel = e => { e.preventDefault(); zoom(z * Math.exp(-e.deltaY / 500)); draw(true); };
  c.onpointerdown = e => { drag = [e.clientX, e.clientY]; c.setPointerCapture(e.pointerId); }; c.onpointermove = e => { if (!drag) return; const k = c.width / c.getBoundingClientRect().width; x += (e.clientX - drag[0]) * k; y += (e.clientY - drag[1]) * k; drag = [e.clientX, e.clientY]; draw(); }; c.onpointerup = c.onpointercancel = () => { drag = null; };
  c.onkeydown = e => { const d = { ArrowLeft: [-12, 0], ArrowRight: [12, 0], ArrowUp: [0, -12], ArrowDown: [0, 12] }[e.key]; if (!d) return; e.preventDefault(); e.stopPropagation(); x += d[0]; y += d[1]; draw(); };
  draw(true);
}
/** The picture as a small JPEG, made simpler until it's small enough to send around. Nothing from the original file but the pixels stays. */
function shrink(c) {
  const o = document.createElement('canvas'), g = o.getContext('2d');
  for (const k of [1, .82, .66]) { o.width = Math.round(W * k); o.height = Math.round(H * k); g.imageSmoothingQuality = 'high'; g.drawImage(c, 0, 0, o.width, o.height); for (const q of [.86, .76, .66, .55]) { const v = o.toDataURL('image/jpeg', q); if (v.length <= MOST && sleeveOk(v)) return v; } } return '';
}
