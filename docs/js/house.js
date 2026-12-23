// The flat (1.5): who lives there with you, and the household supplies that run out (soap, bin bags, gas). Pure functions, no DOM.
// Flatmates live in settings.house.people (merged as one setting); you are always 'me'. Chore turns are on each chore (chores.js).
// Supplies are their own records (state.supplies). Since 2.0 the shopping list is Zest's: a supply marked low or out is published in
// status.json (extra.supplies.need) for Zest to put on its list, and what Zest reports bought (extra.shopping.bought) stocks it again.
// Calamansi never shares names or anything else about flatmates outside your own Drive.
import { keepExtra } from './extra-ui.js';
import { keyOf, fromKey, startOfDay } from './util.js';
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
/** Who lived here before: only their names, so that old sums still say whose they are. */
export const pastPeople = (s) => { const l = s?.settings?.house?.past; return Array.isArray(l) ? l.filter(p => p && typeof p.id === 'string' && typeof p.name === 'string') : []; };
export function addPerson(s, name, icon = '') {
  const n = txt(name, 24); if (!n) return s;
  const list = people(s); if (list.length >= LIMIT_PEOPLE || list.some(p => p.name.toLowerCase() === n.toLowerCase())) return s;
  const was = pastPeople(s).find(p => p.name.toLowerCase() === n.toLowerCase());   // back again: the same person, with the old sums
  return setPeople(s, [...list, { id: was?.id || 'p' + uid(), name: n, icon: txt(icon, 8) }]);
}
export const renamePerson = (s, id, name) => { const n = txt(name, 24); return n ? setPeople(s, people(s).map(p => p.id === id ? { ...p, name: n } : p)) : s; };
/** Someone moves out: off the list and out of every chore's turns (what they did stays in the history). */
export function removePerson(s, id) {
  const p = people(s).find(x => x.id === id); if (!p) return s; let out = C.dropPerson(setPeople(s, people(s).filter(x => x.id !== id)), id);
  out = { ...out, settings: { ...out.settings, house: { ...out.settings.house, past: [...pastPeople(s).filter(x => x.id !== id), { id, name: p.name }].slice(-20) } } };
  for (const x of Object.values(out.supplies || {})) if ((x.turns || []).includes(id)) out = updateSupply(out, x.id, { turns: x.turns.filter(t => t !== id) });
  for (const b of Object.values(out.bills || {})) if ((b.split || []).includes(id)) out = { ...out, bills: { ...out.bills, [b.id]: { ...b, split: b.split.filter(t => t !== id), payer: b.payer === id ? ME : b.payer, at: Date.now() } } };
  return out;
}
export function nameOf(s, id) { if (id === ME) return 'You'; return people(s).find(p => p.id === id)?.name || 'Someone'; }
/** "Your turn" / "Bo's turn". */
export const turnText = (s, c) => { const w = C.whoseTurn(c); return w === ME ? 'Your turn' : `${nameOf(s, w)}'s turn`; };

/** This week's flat chores as a message for the flat's WhatsApp group (no times, no notes). */
export function rotaText(s, now = new Date(), days = 7) {
  const end = keyOf(new Date(startOfDay(now).getTime() + days * 864e5));
  const rows = C.choreList(s, now).filter(c => C.shared(c)).map(c => ({ c, due: C.dueDate(c, now) })).filter(x => keyOf(x.due) <= end);
  if (!rows.length) return '';
  const day = (d) => { const late = Math.round((startOfDay(now) - d) / 864e5); return late > 0 ? 'overdue' : late === 0 ? 'today' : d.toLocaleDateString('en-GB', { weekday: 'short', day: '2-digit', month: '2-digit' }); };
  return ['Flat chores this week', ...rows.map(({ c, due }) => `• ${c.title}: ${C.myTurn(c) ? 'me' : nameOf(s, C.whoseTurn(c))} (${day(due)})`)].join('\n');
}

// ───────────────────────── supplies
export const LEVELS = [['ok', 'Got it'], ['low', 'Running low'], ['out', 'Out']];
export const PRESETS = [
  ['Dish soap', 'bottle'], ['Laundry detergent', 'bubbles'], ['Bin bags', 'bin'], ['Toilet paper', 'paper'], ['Tissues', 'tissue'], ['Hand soap', 'bottle'],
  ['Shampoo', 'shower'], ['Toothpaste', 'tooth'], ['Drinking water', 'drop'], ['Gas cylinder', 'gasbottle'], ['Cleaning spray', 'bottle'], ['Sponges', 'sponge'],
  ['Kitchen roll', 'paper'], ['Air freshener', 'flower'], ['Batteries', 'battery'], ['Fabric softener', 'bubbles'],
];
export function cleanSupply(x) {
  const level = LEVELS.some(l => l[0] === x.level) ? x.level : 'ok';
  return { id: x.id || 'h' + uid(), name: txt(x.name, 40), icon: txt(x.icon, 16) || 'bottle', level,
    bought: Array.isArray(x.bought) ? [...new Set(x.bought.filter(isKey))].sort().slice(-12) : [], shared: !!x.shared, ...(Array.isArray(x.turns) && x.turns.length ? { turns: [...new Set(x.turns.filter(t => typeof t === 'string' && t))].slice(0, 8) } : {}), ...(Array.isArray(x.doneBy) && x.doneBy.length ? { doneBy: x.doneBy.filter(d => Array.isArray(d) && isKey(d[0]) && typeof d[1] === 'string').slice(-24) } : {}),   // turns: who buys it, in this order; doneBy: who did
    lowAt: level !== 'ok' && isKey(x.lowAt) ? x.lowAt : '', ...keepExtra(x), at: Date.now() };   // lowAt: the day it was marked low/out (a buy on or after it stocks it)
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
export const supplyList = (s, now = new Date()) => Object.values(s.supplies || {}).filter(x => x && typeof x.name === 'string' && !(x.until && x.until < keyOf(now)))
  .sort((a, b) => RANK[a.level] - RANK[b.level] || (probablyLow(b, now) - probablyLow(a, now)) || a.name.localeCompare(b.name));
export const needed = (s) => supplyList(s).filter(x => x.level !== 'ok');
/** What is yours to buy: everything low, less what is another one's turn. */
export const neededByMe = (s) => needed(s).filter(x => C.myTurn(x));

/** Set how much is left. Low or out is remembered from that day; Citrus and Zest see it in status.json. */
export function setLevel(s, id, level, now = new Date()) {
  const x = s.supplies?.[id]; if (!x) return s;
  return updateSupply(s, id, { level, lowAt: level === 'ok' ? '' : x.level !== 'ok' && x.lowAt ? x.lowAt : keyOf(now) });
}
/** Bought: stocked again, and the day goes in its history (how long it lasts). */
export function markBought(s, id, date = keyOf(new Date()), who = ME) {
  const x = s.supplies?.[id]; if (!x) return s;
  return updateSupply(s, id, { level: 'ok', bought: [...(x.bought || []), date], lowAt: '', ...(C.shared(x) ? { doneBy: [...(x.doneBy || []), [date, who]] } : {}) });
}
export const removeSupply = (s, id) => deleteSupply(s, id);
const norm = (n) => String(n || '').toLowerCase().replace(/[^a-z0-9؀-ۿ]+/g, ' ').trim();
/** Zest reported what was bought ([{name, date}]): a supply waiting to be bought with the same name, bought on or after the day it
 *  was marked, is stocked again. Returns the state and the names it stocked. */
export function boughtFrom(s, bought) {
  let out = s; const done = [];
  for (const x of needed(s)) {
    const hit = (bought || []).filter(b => norm(b.name) === norm(x.name) && (!x.lowAt || b.date >= x.lowAt)).map(b => b.date).sort().pop();
    if (hit) { out = markBought(out, x.id, hit); done.push(x.name); }
  }
  return { state: out, stocked: done };
}
