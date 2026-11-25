// The flat (1.5): who lives there with you, and the household supplies that run out (soap, bin bags, gas). Pure functions, no DOM.
// Flatmates live in settings.house.people (merged as one setting); you are always 'me'. Chore turns are on each chore (chores.js).
// Supplies are their own records (state.supplies): when one runs low it goes onto the shopping list as a Household item, and ticking
// that item off marks the supply bought again. Calamansi never shares names or anything else about flatmates outside your own Drive.
import { keyOf, fromKey, startOfDay } from './util.js';
import * as K from './kitchen.js';
import * as C from './chores.js';

const uid = () => Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-3);
const isKey = (v) => /^\d{4}-\d\d-\d\d$/.test(v || '');
const txt = (v, n) => String(v ?? '').trim().slice(0, n);

// ───────────────────────── flatmates
export const ME = 'me';
export const LIMIT_PEOPLE = 7;
export function people(s) {
  const raw = s?.settings?.house?.people;
  return Array.isArray(raw) ? raw.filter(p => p && typeof p.id === 'string' && p.id !== ME && typeof p.name === 'string' && p.name.trim()).slice(0, LIMIT_PEOPLE) : [];
}
const setPeople = (s, list) => ({ ...s, settings: { ...(s.settings || {}), house: { ...(s.settings?.house || {}), people: list } } });
export function addPerson(s, name, icon = '') {
  const n = txt(name, 24); if (!n) return s;
  const list = people(s); if (list.length >= LIMIT_PEOPLE || list.some(p => p.name.toLowerCase() === n.toLowerCase())) return s;
  return setPeople(s, [...list, { id: 'p' + uid(), name: n, icon: txt(icon, 8) }]);
}
export const renamePerson = (s, id, name) => { const n = txt(name, 24); return n ? setPeople(s, people(s).map(p => p.id === id ? { ...p, name: n } : p)) : s; };
/** Someone moves out: off the list and out of every chore's turns (what they did stays in the history). */
export const removePerson = (s, id) => C.dropPerson(setPeople(s, people(s).filter(p => p.id !== id)), id);
export function nameOf(s, id) { if (id === ME) return 'You'; return people(s).find(p => p.id === id)?.name || 'Someone'; }
/** "Your turn" / "Faisal's turn". */
export const turnText = (s, c) => { const w = C.whoseTurn(c); return w === ME ? 'Your turn' : `${nameOf(s, w)}'s turn`; };

/** This week's flat chores as a message for the flat's WhatsApp group (no times, no notes). */
export function rotaText(s, now = new Date(), days = 7) {
  const end = keyOf(new Date(startOfDay(now).getTime() + days * 864e5));
  const rows = C.choreList(s, now).filter(c => C.shared(c)).map(c => ({ c, due: C.dueDate(c, now) })).filter(x => keyOf(x.due) <= end);
  if (!rows.length) return '';
  const day = (d) => { const late = Math.round((startOfDay(now) - d) / 864e5); return late > 0 ? 'overdue' : late === 0 ? 'today' : d.toLocaleDateString('en-GB', { weekday: 'short', day: '2-digit', month: '2-digit' }); };
  return ['🏠 Flat chores this week', ...rows.map(({ c, due }) => `${c.icon} ${c.title} — ${C.myTurn(c) ? 'me' : nameOf(s, C.whoseTurn(c))} (${day(due)})`)].join('\n');
}

// ───────────────────────── supplies
export const LEVELS = [['ok', 'Got it'], ['low', 'Running low'], ['out', 'Out']];
export const PRESETS = [
  ['Dish soap', '🧴'], ['Laundry detergent', '🫧'], ['Bin bags', '🗑️'], ['Toilet paper', '🧻'], ['Tissues', '🤧'], ['Hand soap', '🧼'],
  ['Shampoo', '🧴'], ['Toothpaste', '🪥'], ['Drinking water', '💧'], ['Gas cylinder', '🔥'], ['Cleaning spray', '🧽'], ['Sponges', '🧽'],
  ['Kitchen roll', '🧻'], ['Air freshener', '🌸'], ['Batteries', '🔋'], ['Fabric softener', '🫧'],
];
export function cleanSupply(x) {
  return { id: x.id || 'h' + uid(), name: txt(x.name, 40), icon: txt(x.icon, 8) || '🧴', level: LEVELS.some(l => l[0] === x.level) ? x.level : 'ok',
    bought: Array.isArray(x.bought) ? [...new Set(x.bought.filter(isKey))].sort().slice(-12) : [], shared: !!x.shared, shop: typeof x.shop === 'string' ? x.shop : '', at: Date.now() };
}
export function addSupply(s, x) {
  const c = cleanSupply(x); if (!c.name) return s;
  if (!x.id && supplyList(s).some(y => y.name.toLowerCase() === c.name.toLowerCase())) return s;
  return { ...s, supplies: { ...(s.supplies || {}), [c.id]: c } };
}
export const updateSupply = (s, id, patch) => s.supplies?.[id] ? addSupply(s, { ...s.supplies[id], ...patch, id }) : s;
export function deleteSupply(s, id) { const supplies = { ...(s.supplies || {}) }; delete supplies[id]; return { ...s, supplies, deleted: { ...(s.deleted || {}), [`supply:${id}`]: Date.now() } }; }

/** Typical days between buys, once it has been bought at least 3 times (2 gaps). */
export function usualDays(x) {
  const b = (x.bought || []).map(fromKey); if (b.length < 3) return null;
  const gaps = b.slice(1).map((d, i) => Math.round((d - b[i]) / 864e5)).filter(g => g > 0).sort((a, c) => a - c);
  return gaps.length ? gaps[Math.floor(gaps.length / 2)] : null;
}
export const sinceBought = (x, now = new Date()) => x.bought?.length ? Math.round((startOfDay(now) - fromKey(x.bought[x.bought.length - 1])) / 864e5) : null;
/** Still marked "got it" but it has been about as long as it usually lasts. */
export function probablyLow(x, now = new Date()) { const u = usualDays(x), d = sinceBought(x, now); return x.level === 'ok' && u != null && d != null && d >= Math.round(u * 0.85); }
const RANK = { out: 0, low: 1, ok: 2 };
export const supplyList = (s, now = new Date()) => Object.values(s.supplies || {}).filter(x => x && typeof x.name === 'string')
  .sort((a, b) => RANK[a.level] - RANK[b.level] || (probablyLow(b, now) - probablyLow(a, now)) || a.name.localeCompare(b.name));
export const needed = (s) => supplyList(s).filter(x => x.level !== 'ok');

/** Set how much is left. Low or out puts it on the shopping list once (Household); back to "got it" takes it off again if not bought. */
export function setLevel(s, id, level, now = new Date()) {
  const x = s.supplies?.[id]; if (!x) return s;
  let out = updateSupply(s, id, { level });
  const onList = x.shop && out.shopping?.[x.shop] && !out.shopping[x.shop].done;
  if (level !== 'ok' && !onList) {
    const sid = 's' + uid();
    out = K.addShop(out, { id: sid, name: x.name, cat: 'home', from: 'supplies', supply: id }, now);
    out = updateSupply(out, id, { shop: sid });
  } else if (level === 'ok' && onList) { out = K.removeShop(out, x.shop); out = updateSupply(out, id, { shop: '' }); }
  return out;
}
/** Bought (from the supplies list, or by ticking it off on the shopping list). */
export function markBought(s, id, date = keyOf(new Date()), { dropRow = false } = {}) {
  const x = s.supplies?.[id]; if (!x) return s;
  let out = s;
  if (dropRow && x.shop && out.shopping?.[x.shop] && !out.shopping[x.shop].done) out = K.removeShop(out, x.shop);   // bought without the list: its row goes
  return updateSupply(out, id, { level: 'ok', bought: [...(x.bought || []), date], shop: '' });
}
/** Delete a supply, and its row on the shopping list if it is still open. */
export function removeSupply(s, id) {
  const x = s.supplies?.[id]; let out = s;
  if (x?.shop && out.shopping?.[x.shop] && !out.shopping[x.shop].done) out = K.removeShop(out, x.shop);
  return deleteSupply(out, id);
}
/** A shopping-list row was ticked: if it came from a supply, that supply is stocked again. */
export function shopTicked(s, shopId, now = new Date()) {
  const row = s.shopping?.[shopId]; if (!row || row.from !== 'supplies' || !row.supply) return s;
  return s.supplies?.[row.supply] ? markBought(s, row.supply, keyOf(now)) : s;
}
