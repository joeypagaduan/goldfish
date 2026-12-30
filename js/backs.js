// What a card sleeve may be when it's sent to other players.
export const MOST = 44000;
/** Only a small JPEG or a plain color is ever used, whoever it comes from. */
export const sleeveOk = v => typeof v === 'string' && (v === '' || /^#[0-9a-f]{6}$/.test(v) || (v.length <= MOST + 100 && /^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/.test(v)));
/** { v: the picture or color, '' for none, by: who made the art } */
export const tidySleeve = x => (x && sleeveOk(x.v) ? { v: x.v, by: typeof x.by === 'string' ? x.by.slice(0, 120) : '' } : { v: '', by: '' });
