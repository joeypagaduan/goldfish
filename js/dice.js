// Dice and coins. Little dice that show counters on cards, and big ones that are thrown across the table.
import { esc } from './ui.js';

const KIND = { '+1/+1': '#4fc06a', '-1/-1': '#8d5bd1', loyalty: '#ffb347', charge: '#4aa8f0', level: '#f2d272', lore: '#d9b777', time: '#2fb9ad', shield: '#b9c4cf', stun: '#8fd6ff', defense: '#e56a54' };
export const kindColor = k => KIND[k] || 'hsl(' + [...k].reduce((n, c) => (n * 31 + c.charCodeAt(0)) % 360, 7) + ' 55% 62%)';
const AT = { 1: [[50, 50]], 2: [[28, 28], [72, 72]], 3: [[25, 25], [50, 50], [75, 75]], 4: [[28, 28], [72, 28], [28, 72], [72, 72]], 5: [[26, 26], [74, 26], [50, 50], [26, 74], [74, 74]], 6: [[28, 22], [72, 22], [28, 50], [72, 50], [28, 78], [72, 78]] };
const pips = n => '<svg viewBox="0 0 100 100" aria-hidden="true">' + (AT[n] || []).map(([x, y]) => '<circle cx="' + x + '" cy="' + y + '" r="10.500"/>').join('') + '</svg>';
/** A counter as a die: pips up to six, then a twenty-sided die with the number on it. */
export function counterDie(k, v, tumbled) {
  return '<span class="cdie' + (v > 6 || v < 1 ? ' many' : '') + (tumbled ? ' tumbled' : '') + '" data-k="' + esc(k) + '" style="--d:' + kindColor(k) + '" title="' + esc(v + ' ' + k + (v === 1 ? ' counter' : ' counters')) + '. Click to add one, right-click to remove one."><i>' + (v > 6 || v < 1 ? '<svg viewBox="0 0 100 100" aria-hidden="true"><path d="M50 2 93 26V74L50 98 7 74V26Z"/><path class="ln" d="M50 16 82 70H18ZM50 2V16M93 26 50 16 7 26M93 26 82 70 93 74M7 26 18 70 7 74M50 98 82 70M50 98 18 70"/></svg><b>' + v + '</b>' : pips(v)) + '</i><em>' + esc(k) + '</em></span>';
}

/* ---------- solid dice, turned and lit in 3D ---------- */
const add = (a, b) => a.map((x, k) => x + b[k]), sub = (a, b) => a.map((x, k) => x - b[k]), dot = (a, b) => a.reduce((n, x, k) => n + x * b[k], 0), cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], len = a => Math.hypot(...a), unit = a => a.map(x => x / len(a)), mean = l => l.reduce(add).map(x => x / l.length);
const PHI = 1.618034, SOLIDS = {
  6: [[-1, 1].flatMap(x => [-1, 1].flatMap(y => [-1, 1].map(z => [x, y, z]))), null],
  4: [[[1, 1, 1], [1, -1, -1], [-1, 1, -1], [-1, -1, 1]], 3], 8: [[[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]], 3],
  20: [[-1, 1].flatMap(a => [-PHI, PHI].flatMap(b => [[0, a, b], [a, b, 0], [b, 0, a]])), 3],
};
/** Faces as lists of corners. Triangles are any three corners all one edge apart; a cube's faces are its six sides. */
function facesOf(n) {
  const [raw] = SOLIDS[n], v = raw.map(unit);
  if (n === 6) return [[2, 1], [0, 1], [1, 1], [1, -1], [0, -1], [2, -1]].map(([ax, s]) => { const c = v.filter(p => Math.sign(p[ax]) === s), m = mean(c), N = unit(m), a = unit(sub(c[0], m)), b = cross(N, a); return c.sort((p, q) => Math.atan2(dot(sub(p, m), b), dot(sub(p, m), a)) - Math.atan2(dot(sub(q, m), b), dot(sub(q, m), a))); });
  const edge = Math.min(...v.slice(1).map(p => len(sub(p, v[0])))) + .01, out = [], near = (a, b) => len(sub(a, b)) < edge;
  v.forEach((a, i) => v.forEach((b, j) => v.forEach((c, k) => { if (i < j && j < k && near(a, b) && near(b, c) && near(a, c)) out.push([a, b, c]); }))); return out;
}
const spin = (v, x, y, z) => { let [a, b, c] = v, k = Math.cos(z), q = Math.sin(z); [a, b] = [a * k - b * q, a * q + b * k]; k = Math.cos(y); q = Math.sin(y); [a, c] = [a * k + c * q, c * k - a * q]; k = Math.cos(x); q = Math.sin(x); return [a, b * k - c * q, b * q + c * k]; };
const LIGHT = unit([-.45, -.65, .75]);
/** A longer name on two lines, split where they come out most even. */
const inTwo = t => { const w = t.split(' '); if (t.length < 10 || w.length < 2) return [t]; const ways = w.slice(1).map((x, k) => [w.slice(0, k + 1).join(' '), w.slice(k + 1).join(' ')]); return ways.sort((a, b) => Math.max(a[0].length, a[1].length) - Math.max(b[0].length, b[1].length))[0]; };
/** A die drawn on a canvas, which ends up with `result` facing the viewer. R: half its height in pixels. draw(k): k runs from 0, thrown, to 1, lying still. */
function solid(sides, result, R, color, names) { // names: [{ text, color }] for the faces, instead of numbers
  const shape = SOLIDS[sides] ? sides : 20, rest = [], faces = facesOf(shape); for (let k = 0; rest.length < faces.length; k++) { const n = k % sides + 1; if (n !== result || k >= sides) rest.push(n); }
  const axes = faces.map((p, k) => { const c = mean(p), N = unit(c), Y = unit(sub(c, p.length === 4 ? mean([p[0], p[1]]) : p[0])); return { p, c, X: cross(Y, N), Y, N, n: k ? rest[k - 1] : result }; }), F = Object.assign({}, axes[0]), home = v => [dot(v, F.X), dot(v, F.Y), dot(v, F.N)];
  axes.forEach(a => { a.p = a.p.map(home); ['c', 'X', 'Y', 'N'].forEach(k => { a[k] = home(a[k]); }); });
  const cv = document.createElement('canvas'), z = Math.min(2, devicePixelRatio || 1) * 1.35, half = R * 1.2, g = cv.getContext('2d'), rgbOf = c => c.match(/\w\w/g).map(h => parseInt(h, 16)), plain = rgbOf(color), tints = names && names.map(x => rgbOf(x.color)), way = [5 + Math.random() * 3, (Math.random() < .5 ? -1 : 1) * (11 + Math.random() * 3), 4];
  cv.width = cv.height = half * 2 * z; cv.style.cssText = 'width:' + half * 2 + 'px;height:' + half * 2 + 'px;margin:' + -half + 'px'; cv.className = 'die';
  const shade = (l, rgb = plain) => 'rgb(' + rgb.map(c => Math.round(l > .72 ? c + (255 - c) * (l - .72) * 1.5 : c * (.28 + l))).join() + ')';
  const draw = k => {
    const left = (1 - k) ** 2, turn = v => spin(v, way[0] * left + .2, way[1] * left - .24, way[2] * left); let front = null; g.setTransform(z, 0, 0, z, half * z, half * z); g.clearRect(-half, -half, half * 2, half * 2); g.lineJoin = 'round';
    axes.forEach(a => {
      const N = turn(a.N); if (!front || N[2] > front.z) front = { z: N[2], n: a.n }; if (N[2] <= .01) return; const pts = a.p.map(turn), c = turn(a.c), X = turn(a.X), Y = turn(a.Y), l = Math.max(0, dot(N, LIGHT));
      g.beginPath(); pts.forEach(q => g.lineTo(q[0] * R, q[1] * R)); g.closePath(); const tone = tints ? tints[a.n - 1] : plain; g.fillStyle = shade(l, tone); g.strokeStyle = shade(Math.min(1, l + .22), tone); g.lineWidth = R * .028; g.fill(); g.stroke();
      g.save(); g.transform(X[0], X[1], Y[0], Y[1], c[0] * R, c[1] * R); g.fillStyle = l > .3 ? '#0d1216' : '#0d1216cc';
      if (names) { const lines = inTwo(names[a.n - 1].text); g.font = '800 100px Figtree, sans-serif'; const size = Math.min(R * .32, R * .98 / Math.max(...lines.map(t => g.measureText(t).width)) * 100); g.font = '800 ' + size + 'px Figtree, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; lines.forEach((t, k) => g.fillText(t, 0, (k - (lines.length - 1) / 2) * size * 1.08)); }
      else if (sides === 6) (AT[a.n] || []).forEach(([x, y]) => { g.beginPath(); g.arc((x - 50) / 50 * R * .5, (y - 50) / 50 * R * .5, R * .1, 0, 7); g.fill(); });
      else { const size = R * (a.n > 99 ? .3 : shape === 20 ? .4 : .58); g.font = '900 ' + size + 'px Figtree, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(a.n, 0, size * .06); if (a.n === 6 || a.n === 9) g.fillRect(-size * .26, size * .46, size * .52, size * .08); }
      g.restore();
    }); cv.dataset.front = front.n;
  };
  draw(0); return { cv, draw };
}
const HEADS = '<path d="M20 50C28 24 72 20 84 48 74 78 32 80 20 50Z"/><circle class="hole" cx="66" cy="43" r="6"/><path class="cut" d="M73 58q-7 6-14 2M44 34q12 16 0 34"/>', TAILS = '<path d="M50 24C62 34 60 44 56 50 72 44 86 54 82 76 68 80 56 74 50 60 44 74 32 80 18 76 14 54 28 44 44 50 40 44 38 34 50 24Z"/><path class="cut" d="M66 60l8 8M34 60l-8 8"/>';
const coin = R => '<div class="solid coin">' + Array.from({ length: 9 }, (_, k) => '<div class="edge" style="width:' + R * 2 + 'px;height:' + R * 2 + 'px;margin:' + -R + 'px;transform:translateZ(' + (k - 4) * 1.4 + 'px)"></div>').join('') + [[HEADS, 'translateZ(6.200px)'], [TAILS, 'rotateX(180deg) translateZ(6.200px)']].map(([pic, t]) => '<div class="side2" style="width:' + R * 2 + 'px;height:' + R * 2 + 'px;margin:' + -R + 'px;transform:' + t + '"><svg viewBox="0 0 100 100">' + pic + '</svg></div>').join('') + '</div>';

let last = null;
/** One roll for who goes first: a die with everyone's name on it. players: [{ text, color }]; first: who it lands on. */
export function throwFirst(players, first, says, area) {
  const l = [...players.filter((x, k) => k !== first), players[first]], faces = [players[first], ...Array.from({ length: 5 }, (_, k) => l[k % l.length])];
  throwDie(6, 1, area, players[first].color, { faces: faces, says: says });
}
/** Throws a die or flips a coin over an area of the screen. result: the number rolled; for a coin (2 sides), 1 is heads. */
export function throwDie(sides, result, area, color, named) {
  if (last) last(); const host = document.getElementById('fly') || document.body.appendChild(Object.assign(document.createElement('div'), { id: 'fly' }));
  const flip = sides === 2, R = Math.max(46, Math.min(84, area.height * .24)) * (named ? 1.25 : 1), x = area.left + area.width / 2, y = area.top + area.height * .46, w = document.createElement('div'), ms = flip ? 1350 : 1300, best = sides >= 20 && result === sides, worst = sides >= 20 && result === 1;
  w.className = 'throw' + (best ? ' best' : worst ? ' worst' : ''); w.style.cssText = 'left:' + x + 'px;top:' + y + 'px;--dc:' + color + ';--r:' + R + 'px';
  w.innerHTML = '<div class="glowback"></div><div class="shade"></div><div class="path"><div class="turn">' + (flip ? coin(R) : '') + '</div></div><p role="status">' + (named ? esc(named.says) : flip ? (result === 1 ? 'Heads' : 'Tails') : best ? 'Natural ' + sides + '!' : worst ? 'Natural 1' : 'Rolled ' + result) + '<small>' + (named ? 'The roll for who goes first' : flip ? 'Coin flip' : 'd' + sides) + '</small></p>'; host.append(w);
  const q = s => w.querySelector(s), path = q('.path'), turn = q('.turn'), shade = q('.shade'), o = { duration: ms, fill: 'both' };
  if (flip) {
    path.animate([{ transform: 'translateY(' + R * 1.5 + 'px) scale(.8)', easing: 'cubic-bezier(.1,.7,.4,1)' }, { transform: 'translateY(' + -Math.min(R * 3, y - R) + 'px) scale(1.35)', offset: .45, easing: 'cubic-bezier(.6,0,.9,.4)' }, { transform: 'translateY(0) scale(1)', offset: .86 }, { transform: 'translateY(-10px) scale(1)', offset: .93 }, { transform: 'none' }], o);
    turn.animate([{ transform: 'rotateX(0deg) rotateY(0deg)' }, { transform: 'rotateX(' + (result === 1 ? 2160 : 2340) + 'deg) rotateY(0deg)', offset: .88 }, { transform: 'rotateX(' + (result === 1 ? 2160 : 2340) + 'deg) rotateY(0deg)' }], o);
  } else {
    const far = Math.min(area.width * .46, 620), side = Math.random() < .5 ? -1 : 1, at = (k, h, s, z) => ({ transform: 'translate(' + side * far * k + 'px,' + h + 'px) scale(' + s + ')', easing: z });
    path.animate([at(1, area.height * .3, .7, 'cubic-bezier(.2,.7,.5,1)'), Object.assign(at(.62, -R * 1.5, 1.15, 'cubic-bezier(.5,0,.8,.5)'), { offset: .22 }), Object.assign(at(.36, 0, 1, 'cubic-bezier(.2,.6,.5,1)'), { offset: .42 }), Object.assign(at(.19, -R * .8, 1.07, 'cubic-bezier(.5,0,.8,.5)'), { offset: .58 }), Object.assign(at(.08, 0, 1, 'cubic-bezier(.2,.6,.5,1)'), { offset: .73 }), Object.assign(at(.03, -R * .2, 1.02, 'ease-in'), { offset: .83 }), { transform: 'translate(0,0) scale(1)' }], o);
const die = solid(sides, result, R, color, named && named.faces), t0 = performance.now(); turn.append(die.cv); (function roll() { const k = Math.min(1, (performance.now() - t0) / (ms * .94)); die.draw(k); if (k < 1 && w.isConnected) requestAnimationFrame(roll); })();
    shade.animate([{ transform: 'translateX(' + side * far + 'px) scale(.6)', opacity: 0 }, { transform: 'translateX(' + side * far * .36 + 'px)', opacity: 1, offset: .42 }, { transform: 'none', opacity: 1 }], o);
  }
  const t1 = setTimeout(() => w.classList.add('landed'), ms * .86), t2 = setTimeout(() => { w.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 260, fill: 'both' }).onfinish = stop; }, ms + (best || worst ? 2100 : 1500));
  function stop() { clearTimeout(t1); clearTimeout(t2); w.remove(); if (last === stop) last = null; } last = stop;
}
