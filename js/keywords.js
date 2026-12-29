// Keywords that are really triggered abilities, spelled out: "mobilize 2" is something that happens whenever the creature attacks.
const self = w => [{ w, self: true }], ALL = { any: [], not: [], all: true }, CREW = { any: ['creature'], not: [], mine: true }, s = n => (n === '1' ? '' : 's');
const KEY = {
  myriad: () => ({ ev: self('attack'), text: 'myriad' }),
  mobilize: n => ({ ev: self('attack'), text: n === 'x' ? 'create x tapped and attacking 1/1 red warrior creature tokens, where x is ~\'s power. sacrifice them at the beginning of the next end step.' : 'create ' + n + ' tapped and attacking 1/1 red warrior creature token' + s(n) + '. sacrifice them at the beginning of the next end step.' }),
  annihilator: n => ({ ev: self('attack'), text: 'that player sacrifices ' + n + ' permanents.' }),
  'battle cry': () => ({ ev: self('attack'), text: 'each other attacking creature gets +1/+0 until end of turn.' }),
  mentor: () => ({ ev: self('attack'), text: 'put a +1/+1 counter on target attacking creature with lesser power.' }),
  training: () => ({ ev: [{ w: 'attack', self: true, when: 'led' }], text: 'put a +1/+1 counter on ~.' }),
  dethrone: () => ({ ev: [{ w: 'attack', self: true, when: 'top' }], text: 'put a +1/+1 counter on ~.' }),
  melee: () => ({ ev: self('attack'), text: '~ gets +x/+x until end of turn, where x is the number of opponents you attacked.' }),
  exalted: () => ({ ev: [{ w: 'attack', on: CREW, sub: '', mine: true, alone: true }], text: 'that creature gets +1/+1 until end of turn.' }),
  afflict: n => ({ ev: self('blocked'), text: 'that player loses ' + n + ' life.' }),
  afterlife: n => ({ ev: self('die'), text: 'create ' + n + ' 1/1 white and black spirit creature token' + s(n) + ' with flying.' }),
  persist: () => ({ ev: [{ w: 'die', self: true, when: 'no -1/-1' }], text: 'return ~ to the battlefield with a -1/-1 counter on it.' }),
  undying: () => ({ ev: [{ w: 'die', self: true, when: 'no +1/+1' }], text: 'return ~ to the battlefield with a +1/+1 counter on it.' }),
  prowess: () => ({ ev: [{ w: 'cast', by: 'you', on: { any: [], not: ['creature'], all: true }, sub: '' }], text: '~ gets +1/+1 until end of turn.' }),
  extort: () => ({ ev: [{ w: 'cast', by: 'you', on: ALL, sub: '' }], text: 'each opponent loses 1 life and you gain 1 life.', may: true, cost: 'pay {w/b}' }),
  evolve: () => ({ ev: [{ w: 'enter', on: CREW, sub: '', mine: true, other: true, when: 'bigger' }], text: 'put a +1/+1 counter on ~.' }),
  fabricate: n => ({ ev: self('enter'), text: 'choose one \u2014\n\u2022 put ' + n + ' +1/+1 counters on ~.\n\u2022 create ' + n + ' 1/1 colorless servo artifact creature token' + s(n) + '.', modes: true }),
  'living weapon': () => ({ ev: self('enter'), text: 'create a 0/0 black phyrexian germ creature token, then attach ~ to it.' }),
  'job select': () => ({ ev: self('enter'), text: 'create a 1/1 colorless hero creature token, then attach ~ to it.' }),
  squad: () => ({ ev: [{ w: 'enter', self: true, when: 'squad' }], text: 'create x tokens that are copies of ~, where x is the number of times its squad cost was paid.' }),
  offspring: () => ({ ev: [{ w: 'enter', self: true, when: 'offspring' }], text: 'create a token that\'s a copy of ~, except it\'s 1/1.' }),
  echo: cost => ({ ev: [{ w: 'upkeep', whose: 'you', when: 'echo' }], text: 'sacrifice ~.', may: true, unless: 'pay ' + String(cost).toUpperCase() }),
  vanishing: n => (n ? [{ ev: self('enter'), text: 'put ' + n + ' time counters on ~.' }] : []).concat({ ev: [{ w: 'upkeep', whose: 'you', when: 'time' }], text: 'vanish' })
};
const RE = new RegExp('^(' + Object.keys(KEY).join('|') + ')(?: (\\d+|x|(?:\\{[^}]+\\})+))?$'), num = { mobilize: 1, annihilator: 1, afflict: 1, afterlife: 1, fabricate: 1, echo: 1, squad: 1, offspring: 1 };
/** The abilities behind one keyword such as "mobilize 2", or [] when it's not one of these. */
export function keyed(word) {
  const m = String(word).trim().match(RE); if (!m || (num[m[1]] && !m[2])) return []; return [].concat(KEY[m[1]](m[2])).map(a => Object.assign({ label: m[0].trim(), may: false, cost: '', once: false, modes: false }, a));
}
/** Every such keyword in a line of a card, one entry per time it's there. */
export const keysIn = line => (/["\u201c]/.test(line) ? [] : line.replace(/\.$/, '').split(/[,;] ?/).filter(w => RE.test(w.trim())).map(w => w.trim()));
