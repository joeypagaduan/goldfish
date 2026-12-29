// Could a player respond right now? Reads their hand, board, graveyard and untapped mana. When it isn't sure it says yes:
// stopping once too often is better than taking a chance to respond away.
import { reworded, faceOf, isHuman, isCreature, has, canBlock, combatResult } from './engine.js';
import { read } from './read.js';
import { kindFits } from './bot.js';

const NONE = {}, ALL = 'WUBRGC';
const low = (text, name) => { let t = String(text || '').toLowerCase().replace(/\u2019/g, "'").replace(/\([^)]*\)/g, ''); const full = String(name || '').toLowerCase().split(' // ')[0]; [full, full.split(',')[0]].forEach(n => { if (n.length > 3) t = t.split(n).join('~'); }); return t.replace(/\bthis (card|creature|artifact|enchantment|land|permanent|equipment|vehicle|token|spell|aura|saga|class|spacecraft|room|case|battle)\b/g, '~'); };
/** The separate things a card can be cast as: its two sides, both halves of a split card, or a creature and its adventure. */
export function halves(d) {
  if (d.faces) return d.faces.map(x => ({ type: x.type, cost: x.cost, text: low(x.text, x.name) }));
  const types = String(d.type || '').split(' // '); if (types.length < 2 && !/ \/\/ /.test(d.name || '')) return [{ type: d.type || '', cost: d.cost || '', text: low(d.text, d.name) }];
  return String(d.text || '').split(/\n\n+/).map((t, k) => { const [head, ...rest] = t.split('\n'); return { type: types[k] || types[0], cost: (head.match(/\{.*\}/) || [''])[0], text: low(rest.join('\n'), head.replace(/\s*\{.*$/, '')) }; });
}

/* ---------- mana ---------- */
export function purse(s, defs, p) {
  const out = []; let loose = false;
  s.seats[p].battlefield.map(i => s.cards[i]).forEach(c => {
    if (c.down) return; const d = defs[c.d] || NONE, f = faceOf(d, c) || d, t = String(f.text || '').toLowerCase(), m = read(c.hack ? reworded(d, c) : d, c.face).mana, more = t.match(/sacrifice this land: add ((?:\{[wubrgc]\})+)/);
    if (/whenever [^.]*\btap(s|ped)? [^.]*for mana|ha(s|ve) "\{t\}: add|as though it were mana of any/.test(t)) loose = true;
    if (c.tapped || !(m || /\badds? /.test(t)) || (isCreature(c, d) && c.since === s.clock && !has(c, d, 'haste'))) return;
    const wild = !m || /for each|equal to|\bx mana|amount of|that much/.test(t); out.push({ i: c.i, n: wild ? 10 : Math.max(m.n, more ? more[1].length / 3 : 0), colors: wild ? ALL : m.colors });
  });
  Object.entries(s.seats[p].mana || {}).forEach(([k, n]) => { if (n > 0) out.push({ n: n, colors: k }); });
  s.seats[p].hand.forEach(i => { if (/exile ~ from your hand: add/.test(low((defs[s.cards[i].d] || NONE).text))) out.push({ i: i, n: 1, colors: ALL }); });
  if (loose) s.seats[p].battlefield.forEach(i => { if (!s.cards[i].tapped) out.push({ i: i, n: 3, colors: ALL }); });
  return out;
}
/** Can this mana pay for a cost like "{1}{U}{U}"? free: only the colored part counts. */
export function pays(purse, cost, extra, free) {
  let any = extra || 0; const pips = [];
  (String(cost).match(/\{[^}]+\}/g) || []).forEach(z => { const t = z.slice(1, -1).toUpperCase(); if (/^\d+$/.test(t)) any += +t; else if (/P$/.test(t) || /^[XYZ]$/.test(t)) return; else if (/^[WUBRGC](\/[WUBRGC])*$/.test(t)) pips.push(t); else if (!/^[TQE]$/.test(t)) any++; });
  if (free) any = 0;
  const units = purse.flatMap(x => Array(Math.min(12, x.n)).fill(x.colors)); if (units.length < any + pips.length) return false;
  const owner = Array(units.length).fill(-1); // matches each colored symbol to its own mana
  const fit = (k, seen) => units.some((u, j) => { if (seen.has(j) || ![...pips[k]].some(z => z !== '/' && u.includes(z))) return false; seen.add(j); if (owner[j] === -1 || fit(owner[j], seen)) { owner[j] = k; return true; } return false; });
  return pips.every((x, k) => fit(k, new Set()));
}

/** The most X can be with the mana in play. per: how many times X is in the cost. Lands that make a changing amount count as one. */
export function mostX(s, defs, p, cost, tax, per) {
  const own = purse(s, defs, p).filter(x => !x.i || s.cards[x.i].z === 'battlefield').filter((x, k, l) => !x.i || l.findIndex(y => y.i === x.i) === k).map(x => (x.n === 10 ? Object.assign({}, x, { n: 1 }) : x));
  let k = 0; while (k < 99 && pays(own, cost, (tax || 0) + (k + 1) * per)) k++; return k;
}

/* ---------- abilities ---------- */
/** Things that change nothing about what's happening: mana, looking for lands, drawing, gaining life, growing or waking up on its own. */
const IDLE = /^(add|scry|surveil|mill|draw|investigate|shuffle|you gain|gain \d|you draw|you lose|you mill|discard a|each player draws|search your library for [^.]*(land|forest|island|swamp|mountain|plains)|put (it|that card|them|one)|reveal|~ becomes a|until end of turn, ~ becomes|it's still|~ gets \+\d+\/\+0|untap ~|level \d|activate|this ability|spend this)/;
function usable(line, s, defs, p, c, money, zone, fight) {
  const parts = t => t.replace(/^[^:"{\u2014]{2,30} \u2014 /, '').match(/^([^:"\u2022]{1,160}): (.+)$/); let m = parts(line), quoted = null; // "creatures you control have "{T}: ..."" counts as an ability too
  if (!m && !/^when|^at the/.test(line) && (quoted = line.match(/(?:has|have|gains?) "([^"]*)"/))) m = parts(quoted[1]); if (!m) return false;
  const [, cost, does] = m; if (!/\{|sacrifice|discard|pay|tap|remove|exile|return|reveal|put|collect/.test(cost)) return false;
  const from = /discard ~|(exile|reveal) ~ from your hand|~ from your hand/.test(cost) ? 'hand' : /from your graveyard/.test(cost) && /~/.test(cost) ? 'graveyard' : 'battlefield'; if (from !== zone) return false;
  if (/only as a sorcery|any time you could cast a sorcery/.test(does) || (/only (once )?during your (turn|upkeep)/.test(does) && s.turn.seat !== p)) return false;
  if (!/sacrifice (?!~)/.test(cost) && !/target|each opponent|all /.test(does) && (/^add /.test(does) || does.split(/\.\s*|, then /).filter(Boolean).every(x => IDLE.test(x.trim()) && !(fight && /becomes a/.test(x))))) return false;
  const S = s.seats[p], d = defs[c.d] || NONE, own = S.battlefield.map(i => s.cards[i]);
  if (!quoted) {
    if (/\{t\}/.test(cost) && (c.tapped || (isCreature(c, d) && c.since === s.clock && !has(c, d, 'haste')))) return false;
    if (/\{q\}/.test(cost) && !c.tapped) return false;
    if (/remove [^,]*counters? from ~/.test(cost) && !Object.values(c.counters).some(v => v > 0)) return false;
  }
  // "tap ten untapped elves you control", "sacrifice three artifacts": are there that many?
  const many = cost.match(/(tap|sacrifice) (two|three|four|five|six|seven|eight|nine|ten) (?:other )?(?:untapped )?([a-z ]+?)(?: you control|,|$)/);
  if (many) {
    const need = ['two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'].indexOf(many[2]) + 2, words = many[3].replace(/ with .*/, '').split(' ').map(w => w.replace(/ves$/, 'f').replace(/s$/, '')).filter(w => !/^(token|permanent|nontoken|legendary|and|or|other|different)$/.test(w));
    if (own.filter(x => { const y = defs[x.d] || NONE, t = String(y.type || '').toLowerCase(); return !(many[1] === 'tap' && x.tapped) && (!words.length || words.some(w => t.includes(w)) || (/changeling/i.test(y.text || '') && isCreature(x, y))); }).length < need) return false;
  }
  if (/sacrifice (a|another) creature/.test(cost) && !own.some(x => (x !== c || !/another/.test(cost)) && isCreature(x, defs[x.d] || NONE))) return false;
  if (/sacrifice (a|another) artifact(?! or)/.test(cost) && !own.some(x => (x !== c || !/another/.test(cost)) && /Artifact/.test((defs[x.d] || NONE).type))) return false;
  if (/discard (a|two|your|x) /.test(cost) && !S.hand.length) return false;
  const life = cost.match(/pay (\d+) life/); if (life && S.life < +life[1]) return false;
  return pays(/\{t\}/.test(cost) && !quoted ? money.filter(x => x.i !== c.i) : money, cost, 0, /costs? [^.]*less to activate/.test(line));
}

/* ---------- spells ---------- */
/** A plain counterspell that can't be aimed at what's happening. top: the spell on the stack, or null for a trigger or an attack. */
function misses(d, h, top, defs) {
  if (/\u2022|or target|ability/.test(h.text) || !/^counter target [^.]*spell/m.test(h.text)) return false;
  if (!top) return true; const e = ((read(d).spell || [])[0] || []).find(x => x.k === 'counter'); if (!e || /^(blue|red)$/.test(e.only)) return false;
  const t = defs[top.d] || NONE, type = String((faceOf(t, top) || t).type || '').split(' // ')[0], v = t.cmc || 0; return !kindFits(e.only, type) || (e.max != null && v > e.max) || (e.min != null && v < e.min);
}
/** The name of something this player could respond with, or ''. top: the card on the stack they'd respond to, if any; fight: they're being attacked. */
export function answer(s, defs, p, top, fight) {
  const D = c => defs[c.d] || NONE, S = s.seats[p], own = S.battlefield.map(i => s.cards[i]).filter(c => !c.down), says = own.map(c => low((faceOf(D(c), c) || D(c)).text, D(c).name)), money = purse(s, defs, p);
  if (top && /(^|\n|, )split second/.test(low(D(top).text))) return '';
  const flashy = says.some(t => /as though (it|they) had flash|(spells?|cards?)[^.]* ha(s|ve) flash/.test(t)), cheap = says.some(t => /costs? [^.]*less to cast/.test(t)), free = says.some(t => /without paying (its|their) mana cost/.test(t)), elsewhere = says.some(t => /you may (cast|play) [^.]*(from|top of|exiled)/.test(t));
  const chief = own.some(c => c.cmd);
  const cast = (c, zone) => halves(D(c)).some((h, k) => {
    if (k && !D(c).faces && (c.adv || (/^[^/]*Creature/.test(D(c).type) && !/Adventure|Omen/.test(h.type)))) return false; // its adventure is over; the rest of it can still be cast
    if (/Land/.test(h.type) || !(/\bInstant\b/.test(h.type) || /^(?:[a-z ,]*, ?)?flash\b/m.test(h.text) || /cast ~[^.]* as though it had flash/.test(h.text) || flashy) || misses(D(c), h, top, defs)) return false;
    let cost = h.cost;
    if (zone === 'graveyard') { const again = h.text.match(/^(flashback|escape|harmonize|mayhem)\s*(?:\u2014\s*)?((?:\{[^}]+\})*)/m); if (again) { if (!again[2]) return true; cost = again[2]; } else if (!/^(jump-start|retrace)/m.test(h.text) && !/cast ~ from your graveyard/.test(h.text) && !elsewhere) return false; }
    if (zone === 'exile') { const told = h.text.match(/^foretell\s*((?:\{[^}]+\})+)/m); if (told) cost = told[1]; else if (!elsewhere && !c.adv) return false; }
    if (free || /rather than pay|^evoke\s*\u2014/m.test(h.text) || (/without paying (its|~'s) mana cost/.test(h.text) && (chief || !/if you control a commander/.test(h.text)))) return true;
    const other = h.text.match(/^(?:evoke|surge|spectacle|prowl|cleave|miracle|sneak|warp|dash|emerge)\s*((?:\{[^}]+\})+)/m); if (other && pays(money, other[1])) return true;
    return !!(cost || D(c).cmc === 0) && pays(money, cost, zone === 'command' ? (S.tax[c.i] || 0) * 2 : 0, cheap || /costs? [^.]*less|^(convoke|delve|improvise|affinity|emerge)|, (convoke|delve|improvise)/m.test(h.text));
  });
  const able = (c, zone) => low((faceOf(D(c), c) || D(c)).text, D(c).name).split('\n').some(l => usable(l.trim(), s, defs, p, c, money, zone, fight)), name = c => String(D(c).name || 'a card').split(' // ')[0];
  for (const z of ['hand', 'command', 'graveyard', 'exile']) for (const i of S[z]) { const c = s.cards[i]; if (cast(c, z) || ((z === 'hand' || z === 'graveyard') && able(c, z))) return name(c); }
  if (elsewhere && S.library[0] && cast(s.cards[S.library[0]], 'library')) return 'the top card of your library';
  const c = own.find(x => able(x, 'battlefield')); return c ? name(c) : '';
}
/** An attack nobody needs to decide anything about: no creature could block, and it isn't lethal. Answers are checked separately. */
export function noBlocks(s, defs) {
  const cb = s.combat, D = c => defs[c.d] || NONE, r = combatResult(s, defs); if (!cb) return false;
  return s.seats.every((x, p) => { if (!isHuman(x) || x.lost) return true; const at = cb.atk.filter(a => a.to === p).map(a => s.cards[a.id]); if (!at.length) return true;
    if ((r.life[p] || 0) >= x.life || r.cmd.some(h => h.to === p && (x.cmd[h.from] || 0) + h.n >= 21) || at.some(a => /infect|toxic|poison/i.test(D(a).text || ''))) return false;
    return !x.battlefield.map(i => s.cards[i]).some(b => isCreature(b, D(b)) && at.some(a => canBlock(b, D(b), a, D(a)))); });
}
