// The rooms of the flat. Pure (no DOM). They live in settings.house.rooms (synced as one setting); until you change them there are five usual ones.
// A chore belongs to the room you gave it, else to the one its name points to. How dusty a room looks comes from the chore that is most due there.
import * as C from './chores.js';

export const KINDS = [['bedroom', 'Bedroom', 'bed'], ['living', 'Living room', 'sofa'], ['kitchen', 'Kitchen', 'stove'], ['bathroom', 'Bathroom', 'shower'], ['hall', 'Entrance', 'door'], ['laundry', 'Laundry', 'washer'], ['desk', 'Study', 'desk'], ['balcony', 'Balcony', 'plant']];
export const kindOf = (k) => KINDS.find(x => x[0] === k) || KINDS[1];
export const LIMIT = 9;
const USUAL = ['bedroom', 'living', 'kitchen', 'bathroom', 'hall'].map(k => ({ id: k, kind: k, name: kindOf(k)[1] }));
const txt = (v, n) => String(v ?? '').trim().slice(0, n);
export function rooms(s) {
  const raw = s?.settings?.house?.rooms, seen = new Set();
  const list = Array.isArray(raw) ? raw.filter(r => r && typeof r.id === 'string' && r.id && !seen.has(r.id) && seen.add(r.id) && KINDS.some(k => k[0] === r.kind)).slice(0, LIMIT).map(r => ({ id: r.id, kind: r.kind, name: txt(r.name, 24) || kindOf(r.kind)[1] })) : [];
  return list.length ? list : USUAL;
}
export const roomOf = (s, id) => rooms(s).find(r => r.id === id) || null;
const set = (s, list) => ({ ...s, settings: { ...(s.settings || {}), house: { ...(s.settings?.house || {}), rooms: list } } });
export function addRoom(s, kind, name = '') {
  const list = rooms(s); if (list.length >= LIMIT || !KINDS.some(k => k[0] === kind)) return s;
  const same = list.filter(r => r.kind === kind).length, id = list.some(r => r.id === kind) ? `${kind}-${Date.now().toString(36)}` : kind;
  if (s.deleted?.[`room:${id}`]) { const deleted = { ...s.deleted }; delete deleted[`room:${id}`]; s = { ...s, deleted }; }
  return set(s, [...list, { id, kind, name: txt(name, 24) || (same ? `${kindOf(kind)[1]} ${same + 1}` : kindOf(kind)[1]) }]);
}
export const renameRoom = (s, id, name, kind = '') => txt(name, 24) ? set(s, rooms(s).map(r => r.id === id ? { ...r, name: txt(name, 24), ...(kind ? { kind } : {}) } : r)) : s;
/** The chores of a removed room keep their name and find a room again by it. The last room stays. */
export function removeRoom(s, id) { const list = rooms(s).filter(r => r.id !== id); return list.length ? { ...set(s, list), deleted: { ...(s.deleted || {}), [`room:${id}`]: Date.now() } } : s; }
export function moveRoom(s, id, dir) { const l = [...rooms(s)], i = l.findIndex(r => r.id === id), j = i + dir; if (i < 0 || j < 0 || j >= l.length) return s; [l[i], l[j]] = [l[j], l[i]]; return set(s, l); }

const POINTS = [
  ['bathroom', /bath|shower|toilet|\bwc\b|mirror|sink.*bath|towel/i], ['kitchen', /kitchen|fridge|freezer|dish|stove|oven|air ?fryer|cook|hob|microwave|\bbins?\b|rubbish|trash|grocer|gas\b/i],
  ['laundry', /laundry|washing|iron|dryer/i], ['balcony', /balcony|roof|plants?\b/i], ['desk', /desk|study|office/i], ['bedroom', /bed|sheet|scrub|wardrobe|\broom clean|my room|clothes/i], ['hall', /entrance|hall|door|shoe|stairs/i], ['living', /living|sofa|tv\b|majlis|floor|carpet|vacuum|dust|window|\bac\b|filter/i],
];
/** The room a name points to, among the rooms there are ('' when it points nowhere). Laundry without a laundry room is in the bathroom. */
export function guessRoom(s, title) {
  const list = rooms(s), t = String(title || ''), byName = list.find(r => r.name.length > 2 && t.toLowerCase().includes(r.name.toLowerCase())); if (byName) return byName.id;
  for (const [kind, re] of POINTS) if (re.test(t)) { const hit = list.find(r => r.kind === kind) || (kind === 'laundry' ? list.find(r => r.kind === 'bathroom') : kind === 'desk' ? list.find(r => r.kind === 'bedroom') : kind === 'balcony' ? list.find(r => r.kind === 'living') : null); if (hit) return hit.id; }
  return '';
}
export const roomIdOf = (s, c) => c.room && roomOf(s, c.room) ? c.room : guessRoom(s, c.title);
export const choresIn = (s, id, now = new Date()) => C.choreList(s, now).filter(c => roomIdOf(s, c) === id);
/** How a room looks: dust 0 (just cleaned) to 3 (left alone for two rounds), how many are due, or null dust when nothing is known about it. */
export function roomState(s, id, now = new Date()) {
  const list = choresIn(s, id, now), known = list.filter(c => c.lastDone && !c.once), w = known.length ? Math.max(...known.map(c => C.wear(c, now))) : null;
  return { chores: list, due: list.filter(c => C.isDue(c, now)).length, dust: w == null ? null : w < .5 ? 0 : w < 1 ? 1 : w < 2 ? 2 : 3 };
}
export const DUST_WORDS = ['just swept', 'fine', 'wants a sweep', 'dusty'];
