// Reads a card's text into things a simulated opponent can do with it. It knows common wordings, not all of Magic:
// whatever it doesn't recognize is left out, and spells it can't read at all stay in the opponent's hand.
const NUM = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, that: 1 };
const num = w => (w === 'x' ? 'x' : /^\d+$/.test(w) ? +w : NUM[w] || 0);
const N = '(a|an|one|two|three|four|five|six|seven|eight|nine|ten|x|\\d+)';
const TYPES = ['creature', 'artifact', 'enchantment', 'planeswalker', 'land', 'battle', 'instant', 'sorcery'], COLOR = { white: 'W', blue: 'U', black: 'B', red: 'R', green: 'G' };

/** A card's text for reading: lower case, without reminders, and with ~ for the card itself (Locke isn't in "blocked"). */
export const low = (text, name) => { let t = String(text || '').toLowerCase().replace(/\u2019/g, "'").replace(/\([^)]*\)/g, ''); const full = String(name || '').toLowerCase().split(' // ')[0]; const short = full.split(',')[0], w = short.split(' '); [full, short, w.length === 3 && !/^(the|of|a)$/.test(w[1]) ? w[0] + ' ' + w[2] : ''].forEach(n => { if (n.length > 3) t = t.replace(new RegExp('(?<!\\p{L})' + n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(?!\\p{L})', 'gu'), '~'); }); return t.replace(/\bthis (card|creature|artifact|enchantment|land|permanent|equipment|vehicle|token|spell|aura|saga|class|spacecraft|room|case|battle)\b/g, '~'); };
/** Keywords one card can give another. */
export const LENDS = /^(unblockable|flying|trample|deathtouch|lifelink|haste|vigilance|first strike|double strike|indestructible|hexproof|reach|menace|shroud|(?!.*\b(?:chosen|your choice)\b)(?:fear|intimidate|skulk|shadow|horsemanship|(?:(?:nonbasic|legendary|snow|artifact) )?[a-z]+walk|protection from .+|can't block.*|can block only .+|can't be blocked .+))$/;
/** "nonblack creature with power 4 or greater" as something to test cards against, or null when a word isn't understood. */
export function reading(phrase) {
  const on = { any: [], not: [] }; let t = ' ' + phrase.trim() + ' ';
  const eat = (re, fn) => { t = t.replace(re, (...m) => { fn(m); return ' '; }); };
  eat(/ (an opponent controls|your opponents control|you don.t control|that player controls|defending player controls) /g, () => { on.foe = true; });
  if (/ you control /.test(t)) { on.mine = true; t = t.replace(/ you control /g, ' '); }
  eat(/ that (?:aren't|isn't) of type ([a-z'-]+) /, m => { on.unkind = m[1]; }); eat(/ of type ([a-z'-]+) /, m => { on.kind = m[1]; });
  eat(/ with power or toughness (\d+) or less /, m => { on.small = +m[1]; }); eat(/ with (power|toughness|mana value) (\d+)(?: or (greater|less))? /, m => { on.stat = [m[1], +m[2], m[3] ? m[3] === 'greater' : null]; });
  eat(/ with flying /, () => { on.fly = true; }); eat(/ without flying /, () => { on.fly = false; });
  eat(/ non-?(\w+),? /g, m => { on.not.push(m[1]); }); eat(/ non-?(\w+),? /g, m => { on.not.push(m[1]); });
  eat(/ (attacking or blocking|attacking|blocking|tapped) /, m => { on.is = m[1]; });
  eat(/ (white|blue|black|red|green) /, m => { on.color = COLOR[m[1]]; });
  eat(/ (artifact|enchantment|land) (creatures?) /, m => { on.also = m[1]; on.any.push('creature'); }); // both at once
  t.split(/[ ,]+|\bor\b|\band\/or\b|\band\b/).filter(Boolean).forEach(w => { const s = w.replace(/s$/, ''); if (TYPES.includes(s)) on.any.push(s); else if (s === 'permanent' || s === 'spell') on.all = true; else if (/^(another|other|token)$/.test(s)) on[s === 'token' ? 'token' : 'other'] = true; else on.bad = true; });
  return on.bad || !(on.any.length || on.all) ? null : on;
}
/** Is it this creature type? every: it's all of them, like a changeling. */
export const ofKind = (x, kind) => !!x.every || x.type.toLowerCase().split(/[^a-z'-]+/).includes(kind);
/** Does a card match? x: { type, colors, cmc, p, q, fly, tapped, fighting, token } */
export function fits(on, x) {
  const ty = x.type.toLowerCase();
  if (on.any.length && !on.any.some(t => ty.includes(t))) return false;
  if (on.also && !ty.includes(on.also)) return false;
  if ((on.kind && !ofKind(x, on.kind)) || (on.unkind && ofKind(x, on.unkind))) return false;
  if (on.not.some(t => (COLOR[t] ? x.cost.includes(COLOR[t]) : t === 'token' ? x.token : ty.includes(t)))) return false;
  if (on.color && !x.cost.includes(on.color)) return false;
  if (on.small != null && x.p > on.small && x.q > on.small) return false;
  if (on.fly != null && on.fly !== x.fly) return false;
  if (on.token && !x.token) return false;
  if (on.is === 'tapped' ? !x.tapped : on.is && !x.fighting) return false;
  if (on.stat) { const v = on.stat[0] === 'power' ? x.p : on.stat[0] === 'toughness' ? x.q : x.cmc; if (on.stat[2] == null ? v !== on.stat[1] : on.stat[2] ? v < on.stat[1] : v > on.stat[1]) return false; }
  return true;
}

/** "up to 2 basic land cards with mana value 3 or less", after "search your library for", as something cards can be checked against, or null. */
export function sought(t) {
  const m = t.match(/^(?:(up to )?(an?|\d+) )?(.*?) ?cards?(?: named ([^.]+)| with (mana value|power|toughness) (\d+)( or less| or greater)?)?$/); if (!m) return null; const base = /^basic /.test(m[3]) ? ['basic'] : [];
  const any = m[3].split(/,? (?:and\/)?or |, /).filter(Boolean).map(w => [...new Set(base.concat(w.replace(/^an? /, '').split(' ').map(x => (/^(plains|cyclops|pegasus)$/.test(x) ? x : x.replace(/s$/, '')))))]); if (any.flat().some(w => /^(that|with|same|different|chosen|equal)$/.test(w))) return null;
  return { n: /^\d/.test(m[2] || '') ? +m[2] : 1, any, name: m[4] || '', stat: m[5] ? [m[5], +m[6], m[7] ? /greater/.test(m[7]) : null] : null };
}
/** Is this card what a search is for? */
export function matches(w, d) {
  return (d.faces || [d]).slice(0, 1).some(f => {
    const ty = String(f.type || '').toLowerCase().split(' // ')[0], words = ty.split(/[^a-z'-]+/), cost = String(f.cost || ''); if (w.name && String(d.name).toLowerCase() !== w.name) return false;
    if (w.stat) { const v = w.stat[0] === 'mana value' ? d.cmc || 0 : +f[w.stat[0] === 'power' ? 'p' : 'q']; if (Number.isNaN(v) || (w.stat[0] !== 'mana value' && f.p == null) || (w.stat[2] == null ? v !== w.stat[1] : w.stat[2] ? v < w.stat[1] : v > w.stat[1])) return false; }
    return !w.any.length || w.any.some(l => l.every(x => (COLOR[x] ? cost.includes(COLOR[x]) : x === 'permanent' ? !/instant|sorcery/.test(ty) : /^non-?/.test(x) && x !== 'non' ? !words.includes(x.replace(/^non-?/, '')) : words.includes(x) || (/^(creature|kindred)/.test(ty) && /changeling/i.test(f.text || '') && !/^(basic|land|artifact|enchantment|instant|sorcery|legendary|planeswalker|aura|equipment|vehicle|saga|room|spacecraft|battle|snow)$/.test(x)))));
  });
}

/** Memory Lapse and the like: a countered spell goes on top of the library. */
export const lapse = t => t.replace(/^(counter target [^.\n]*?spell)\. if that spell is countered this way, put it on top of its owner's library instead of into that player's graveyard/m, '$1 to the top');
/** One stretch of text ("destroy target creature. you gain 3 life.") as a list of effects. */
export function effects(text) {
  let m2; const out = [], add = (k, o) => { out.push(Object.assign({ k: k }, o)); return true; };
  lapse(text).split(/\.\s+|\.$|;\s|\n/).forEach(raw => {
    let t = raw.trim().replace(/^(then|you may|up to one|and) /, ''), m; if (!t || /\binstead\b|^if |^when you do|^for each|^activate|^spend/.test(t)) return;
    const on = p => { const o = reading(p); return o && !o.mine ? o : null; };
    if ((m = t.match(/^counter target (.*?)spell(?: with mana value (\d+) or (less|greater))?(?: unless.*)?$/)) || (m = t.match(/^counter target (.*?)spell to the top$/))) { const w = m[1].trim(); if (/^(|creature|noncreature|instant or sorcery|artifact or enchantment|artifact|enchantment|blue|red|instant|sorcery)$/.test(w)) add('counter', { only: w, top: / to the top$/.test(t), max: m[3] === 'less' ? +m[2] : null, min: m[3] === 'greater' ? +m[2] : null }); return; }
    // the whole board
    if ((m = t.match(/^(destroy|exile) (?:all|each) (?:other )?(.*)$/)) || (m = t.match(/^(return) (?:all|each) (?:other )?(.*?) to (?:their|its) owners?. hands?$/))) { const o = reading(m[2].replace(/^the /, '')); if (o && !o.mine && !(o.any.length === 1 && o.any[0] === 'land')) add('wipe', { by: { destroy: 'kill', exile: 'exile', return: 'bounce' }[m[1]], on: o }); return; }
    if ((m = t.match(new RegExp('deals? ' + N + ' damage to each (?:other )?(creature[^.]*?)(?: and each .*)?$')))) { const o = reading(m[2]); if (o && !o.mine) add('wipe', { by: 'dmg', n: num(m[1]), on: o }); return; }
    if ((m = t.match(/^(?:all |each )(?:other )?(creatures?[^.]*?) gets? -(\d+|x)\/-(\d+|x) until/))) { const o = reading(m[1]); if (o && !o.mine) add('wipe', { by: 'shrink', n: num(m[3]), on: o }); return; }
    // one target
    if ((m = t.match(/^(destroy|exile) (?:up to one |another )?target (.*?)(?:,? then .*| until .*| and .*)?$/))) { if (/card|spell|player|graveyard/.test(m[2])) return; const o = on(m[2]) || on(m[0].replace(/^\w+ (?:up to one |another )?target /, '')); if (o) add(m[1] === 'destroy' ? 'kill' : 'exile', { on: o }); return; }
    if ((m = t.match(/^return (?:up to one |another )?target (.*?) to its owner.s hand/))) { if (/card|spell/.test(m[1])) return; const o = on(m[1]); if (o) add('bounce', { on: o }); return; }
    if ((m = t.match(new RegExp('deals? ' + N + ' damage to (any target|(?:up to one |another )?target .*?)(?: and .*)?$')))) { if (m[2] === 'any target') return add('dmg', { n: num(m[1]), on: { any: ['creature'], not: [] }, face: true }); if (/target (player|opponent)/.test(m[2])) return add('drain', { n: num(m[1]), one: true, dmg: true }); const o = on(m[2].replace(/^.*?target /, '')); if (o) add('dmg', { n: num(m[1]), on: o }); return; }
    if ((m = t.match(/^(?:up to one )?target (creature[^.]*?) gets -(\d+|x)\/-(\d+|x) until/))) { const o = on(m[1]); if (o) add('shrink', { n: num(m[3]), on: o }); return; }
    if ((m = t.match(new RegExp('^(each (?:opponent|player|other player)|target (?:opponent|player)) sacrifices ' + N + ' ([a-z ,-]+?)(?: of their choice)?(?: with .*)?$')))) { const what = m[3].replace(/ they control$/, '').replace(/s$/, '').replace(/s or /, ' or '); if (reading(what)) add('edict', Object.assign({ n: num(m[2]) }, what === 'creature' ? {} : { what }, /^target/.test(m[1]) ? { one: true } : m[1] === 'each player' ? { all: true } : {})); return; }
    if ((m = t.match(new RegExp('^(each (?:opponent|other player)|target (?:opponent|player)) discards ' + N + ' cards?')))) return add('discard', { n: num(m[2]), one: /^target/.test(m[1]) });
    // the player's own things; one sentence can hold several
    if ((m = t.match(new RegExp('(?:each opponent loses|deals) ' + N + ' (?:life|damage to each opponent)')))) add('drain', { n: num(m[1]), dmg: /damage/.test(m[0]) });
    if (/^(?:.*(?:,|and|then) )?you become the monarch$/.test(t)) add('title', { what: 'crown' }); if (/^the ring tempts you$/.test(t)) add('tempt', {}); if ((m = t.match(/^each opponent gets (a|\w+) (poison|rad) counters?$/))) add('mark', { name: m[2] === 'rad' ? 'Rad' : 'Poison', n: num(m[1]) });
    if ((m = t.match(/gain life equal to the (damage dealt|life lost) this way/)) && out.length) add('gain', { n: 0, way: m[1] === 'life lost' ? 'lost' : 'dmg' });
    if ((m = t.match(new RegExp('(?:^|,? and |then |, )(?:you )?gain ' + N + ' life')))) add('gain', { n: num(m[1]) });
    if ((m = t.match(new RegExp('(?:^|and |then |, )you lose ' + N + ' life')))) add('gain', { n: m[1] === 'x' ? 'x' : -num(m[1]), minus: m[1] === 'x' });
    if ((m = t.match(new RegExp('(?:^|,? and |then |, )(?:you |target player |each player )?(?:may )?draws? ' + N + ' (?:additional )?cards?')))) add('draw', { n: num(m[1]) });
    if ((m = t.match(new RegExp('(?:^|,? and |then |, )(?:you )?creates? ' + N + ' (?:tapped and attacking |tapped )?(.*?) tokens?(?: |,|$)')))) { if (!/cop(y|ies)/.test(t)) add('token', { n: num(m[1]), what: m[2], tapped: / tapped /.test(m[0]) || /tapped and attacking/.test(t) }); }
    if ((m = t.match(/^search your library for (.*?)(?:,| and) .*?(?:onto the battlefield|into your hand)/))) {
      const land = /\bland|forest|plains|island|swamp|mountain/.test(m[1]), n = (m[1].match(new RegExp('up to ' + N)) || [])[1]; if (!land) { const ty = TYPES.filter(x => m[1].includes(x)); return add('tutor', { any: ty }); }
      if (/onto the battlefield/.test(t)) add('ramp', { n: /and the other into your hand|one onto the battlefield/.test(t) ? 1 : num(n || 'a'), tapped: /onto the battlefield tapped/.test(t), basic: /basic/.test(m[1]) }); if (/into your hand/.test(t)) add('ramp', { n: 1, hand: true, basic: /basic/.test(m[1]) }); return;
    }
    if (/^return (?:up to one )?target creature card from (?:your|a) graveyard to the battlefield/.test(t) || /^put target creature card from a graveyard onto the battlefield/.test(t)) return add('raise', {});
    if (/^return (?:up to one )?target (creature |permanent |instant or sorcery )?card from your graveyard to your hand/.test(t)) return add('raise', { hand: true });
    if ((m = t.match(new RegExp('^put ' + N + ' \\+1/\\+1 counters? on (~|it|each (?:other )?creature you control|(?:up to one )?(?:another )?target creature(?: you control)?)$')))) return add('grow', { n: num(m[1]), who: /^each/.test(m[2]) ? 'all' : /target/.test(m[2]) ? 'best' : 'self' });
    if ((m = t.match(/^creatures you control get \+(\d+)\/\+(\d+)(?: and gain ([a-z ]+))? until end of turn/))) return add('rally', { p: +m[1], q: +m[2] });
  });
  if ((m2 = text.match(new RegExp('(?:discard|then put) ' + N + ' cards?(?: from your hand)?')))) if (out.some(f => f.k === 'draw') && num(m2[1])) add('drop', { n: num(m2[1]) });
  return out.filter(f => f.n !== 0 && !(f.k === 'token' && !f.what));
}

const cache = new WeakMap();
/** Everything an opponent knows about a card: { front, cost, land, mana, tapped, spell, etb, on, pw, aura, equip, x }. */
export function read(def, back) {
  const kept = cache.get(def); if (kept && !back) return kept;
  const fr = def.faces ? def.faces[back ? 1 : 0] : def, type = String(fr.type || '').split(' // ')[0], full = String(fr.name || '').split(' // ')[0].toLowerCase(), short = full.split(',')[0];
  let text = String(fr.text || ''); if (!def.faces && / \/\/ /.test(def.name || '')) text = text.split('\n\n')[0].split('\n').slice(1).join('\n'); // adventures and split cards: the first half
  text = text.toLowerCase().replace(/\u2019/g, "'"); const mtext = text; text = text.replace(/\([^)]*\)/g, '');
  [full, short].forEach(n => { if (n.length > 3) text = text.split(n).join('~'); }); text = text.replace(/\bthis (creature|artifact|enchantment|land|permanent|equipment|vehicle|token|spell|aura|planeswalker|saga|class|spacecraft|room|case|battle)\b/g, '~');
  const lines = text.split('\n').map(x => x.trim().replace(/^[a-z' ]{3,30} \u2014 (?=when|at |target|destroy|draw|create)/, '')).filter(Boolean), r = { front: fr, type: type, land: /Land/.test(type), cost: String(fr.cost || '').split(' // ')[0], on: [] };
  r.cmc = def.faces && back ? 0 : def.cmc || 0; r.x = /\{X\}/.test(r.cost); r.creature = /Creature/.test(type); r.spellType = /Instant|Sorcery/.test(type);
  // mana
  const makes = mtext.split('\n').map(l => l.replace(/^\(|\)$/g, '').match(/^((?:\{[^}]*\},? ?)*\{t\}[^:]*): add (.*?)(?:\.|$)/)).filter(Boolean);
  const free = makes.filter(m => !/sacrifice/.test(m[1])); if (free.length) makes.splice(0, makes.length, ...free); // what it makes without giving itself up
  if (makes.length) {
    const set = new Set(); let n = 1, sac = true;
    makes.forEach(([, c, w]) => { const syms = w.match(/\{[wubrgc]\}/g) || [], pay = (c.match(/\{(\d|[wubrg])\}/g) || []).length; if (/any (one )?color|any type|any combination|commander/.test(w)) 'WUBRG'.split('').forEach(z => set.add(z)); syms.forEach(z => set.add(z[1].toUpperCase())); const k = / or |any/.test(w) ? (/^two/.test(w) ? 2 : 1) : /^x|for each|equal/.test(w) ? 1 : syms.length || 1; if (!pay) n = Math.max(n, k); if (!/sacrifice/.test(c)) sac = false; });
    r.mana = { n: n, colors: [...set].join('') || 'C', sac: sac };
  }
  const fetch = lines.map(l => l.match(/^\{t\}(?:, pay 1 life)?, sacrifice ~: (search your library for .*)/)).find(Boolean); if (fetch && r.land) { const e = effects(fetch[1]).find(x => x.k === 'ramp' && !x.hand); if (e) r.fetch = Object.assign({}, e, { pay: /pay 1 life/.test(fetch[0]) ? 1 : 0 }); }
  r.tapped = /~ enters (the battlefield )?tapped(\.|$)/m.test(text) && !/unless/.test(text) || /you may pay \d life\. if you don't, it enters (the battlefield )?tapped/.test(text);
  // spells
  if (r.spellType) {
    const modes = lines.filter(l => /^\u2022/.test(l)), rest = lines.filter(l => !/^\u2022/.test(l) && !/^(choose|flashback|cycling|kicker|overload|as an additional|buyback|escape|foretell|cleave|this spell costs|~ costs|~ can't)/.test(l) && !/^(when|whenever|at the)/.test(l)).join('\n');
    r.spell = (modes.length ? modes.map(l => effects(l.replace(/^\u2022\s*(?:[^\u2014]{2,40}\u2014 )?/, ''))) : [effects(rest)]).map(l => l.filter(f => f.n !== 'x' || r.x)).filter(l => l.some(f => f.k !== 'gain' && f.k !== 'drop')); r.sorcery = /Sorcery/.test(type);
    const extra = text.match(/as an additional cost to cast ~, (.*?)\.?$/m); if (extra && !/pay \d life|discard a card/.test(extra[1])) r.spell = [];
  }
  // triggers
  lines.forEach(l => {
    let m; const go = (w, t, o) => { if (/^(if|you may pay|unless)/.test(t) || /, if |you may pay/.test(l.slice(0, l.length - t.length) + t.slice(0, 40))) return; const e = effects(t).filter(f => f.n !== 'x'); if (e.length) r.on.push(Object.assign({ w: w, fx: e }, o)); };
    if ((m = l.match(/^when(?:ever)? ~ enters(?: the battlefield)?( or attacks| or dies)?, (.*)/))) { go('etb', m[2]); if (m[1] === ' or attacks') go('attack', m[2]); if (m[1] === ' or dies') go('die', m[2], { self: true }); }
    else if ((m = l.match(/^when(?:ever)? (~ or |)(?:(~)|(another|an?) (nontoken )?creature( you control| an opponent controls|)) dies, (.*)/))) go('die', m[6], { self: !!(m[1] || m[2]), other: !m[2], another: m[3] === 'another', nontoken: !!m[4], side: (m[5] || '').trim() });
    else if ((m = l.match(/^whenever ~ (attacks or )?blocks(?: a creature)?, (.*)/))) { go('block', m[2]); if (m[1]) go('attack', m[2]); }
    else if ((m = l.match(/^whenever ~ (?:and at least \w+ other creatures? )?attacks?, (.*)/))) go('attack', m[1]);
    else if ((m = l.match(/^at the beginning of (?:your|each) (upkeep|end step|draw step|first main phase|precombat main phase)(?: phase)?, (.*)/))) go(m[1] === 'end step' ? 'end' : 'upkeep', m[2]);
    else if ((m = l.match(/^at the beginning of combat on your turn, (.*)/))) go('combat', m[1]);
    else if ((m = l.match(/^whenever you cast (?:(?:another|an|a|one or more|your (?:first|second)) )?(.*?)\s?spells?(?: each turn)?, (.*)/))) go('cast', m[2], { what: m[1] });
    else if ((m = l.match(/^whenever (another |a |an |one or more )(?:other )?(nontoken )?([a-z ]+?)s? (?:you control )?enters?(?: the battlefield)?(?: under your control)?, (.*)/))) go('enter', m[4], { what: m[3], other: /another/.test(m[1]), nontoken: !!m[2] });
  });
  // planeswalkers, auras and equipment
  if (/Planeswalker/.test(type)) r.pw = lines.map(l => l.match(/^([+\u2212-]?\d+): (.*)/)).filter(Boolean).map(m => ({ d: +m[1].replace('\u2212', '-'), fx: effects(m[2]).filter(f => f.n !== 'x') }));
  const boost = text.match(/(?:enchanted|equipped) creature gets \+(\d+)\/\+(\d+)/), b = { p: boost ? +boost[1] : 0, q: boost ? +boost[2] : 0 };
  if (/Aura/.test(type) && /^enchant (creature|permanent)( you control)?$/m.test(text)) { if (/can't (attack|block)|gets -|loses all|doesn't untap|don't untap/.test(text)) { const s = text.match(/gets -(\d+)\/-(\d+)/); r.curse = s && +s[2] ? { n: +s[2] } : null; } else r.aura = b; }
  const eq = text.match(/^equip (\{[^\n(]*\})/m); if (/Equipment/.test(type) && eq) r.equip = Object.assign({ cost: eq[1].toUpperCase() }, b);
  const cn = text.match(new RegExp('^~ enters (?:the battlefield )?with ' + N + ' \\+1/\\+1 counters? on it', 'm')); if (cn) r.counters = num(cn[1]);
  if (!back) cache.set(def, r); return r;
}
/** Could an opponent do anything useful with this card? */
export const playable = def => { const r = read(def); return r.land || (r.cost || r.cmc ? (r.spellType ? r.spell.length > 0 : /Aura/.test(r.type) ? !!r.aura : true) : false); };
