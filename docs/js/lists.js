// Lists for the days that come back: going away, moving in, moving out, somebody new. Pure (no DOM). A ready-made one becomes yours with the first tick
// or change (record 'list-<id>'), so two devices tick the same list. "Start over" takes the ticks off, never the lines.
import { uid } from './util.js';

export const READY = [
  { id: 'away', title: 'Going away', icon: 'suitcase', items: ['Gas cylinder closed', 'Water heater switched off, dry hands', 'Iron and chargers unplugged', 'AC and lights off', 'Windows closed, for the dust', 'Fridge: eat it, freeze it or bin it', 'Bins out', 'Plants watered', 'Somebody in the flat knows', 'ID, wallet, charger, keys', 'Door locked'] },
  { id: 'movein', title: 'Moving in', icon: 'key', items: ['Photos of every room, before a box is opened', 'Photos of the electricity and water meters', 'Count the keys and cards', 'Find the main breaker and the main water valve', 'Press the smoke alarm’s test button', 'Ask when the water heater, the AC and the gas hose were last checked', 'Who to call: landlord, guard, plumber', 'Rent day and what it covers, in writing', 'Bills in the right name', 'Bed, light and a fan for the first night'] },
  { id: 'moveout', title: 'Moving out', icon: 'box', items: ['Give notice, in writing, by the contract’s day', 'Shared money even', 'Fix or name what broke', 'Empty and clean the fridge', 'Clean each room, then take photos', 'Photos of the meters', 'Bills ended or in another name', 'Keys and cards given back, with a message that says so', 'Deposit: when and how', 'New address for post and deliveries'] },
  { id: 'newmate', title: 'Somebody new in the flat', icon: 'wave', items: ['Keys and cards', 'The flat’s group', 'Where the main breaker and the water valve are', 'What to do when there is a smell of gas or a shock', 'Which shelf, which drawer', 'Turns for chores and supplies', 'How the costs are shared, from which day', 'Quiet hours, because of night shifts'] },
];
const txt = (v, n) => String(v ?? '').trim().slice(0, n);
const clean = (items) => (Array.isArray(items) ? items : []).map(i => typeof i === 'string' ? { t: i } : i).filter(i => i && txt(i.t, 120)).slice(0, 200).map(i => ({ id: txt(i.id, 24) || 'i' + uid(), t: txt(i.t, 120), on: !!i.on, ...(i.at ? { at: +i.at || 0 } : {}) }));
/** All lists: the ready-made ones as they are or as you changed them, then your own. Removed ones stay away. */
export function lists(s) {
  const mine = Object.fromEntries(Object.entries(s.lists || {}).map(([id, l]) => [id, { ...l, id }])), ready = READY.filter(r => mine[`list-${r.id}`] || !s.deleted?.[`list:list-${r.id}`]).map(r => mine[`list-${r.id}`] || { id: `list-${r.id}`, title: r.title, icon: r.icon, items: r.items.map((t, i) => ({ id: `${r.id}${i}`, t, on: false })), ready: true });
  return [...ready, ...Object.values(mine).filter(l => !READY.some(r => `list-${r.id}` === l.id)).sort((a, b) => a.title.localeCompare(b.title))];
}
export const listOf = (s, id) => lists(s).find(l => l.id === id) || null;
export function saveList(s, l) { const title = txt(l.title, 50); if (!title) return s; const id = txt(l.id, 40) || 'l' + uid(); return { ...s, lists: { ...(s.lists || {}), [id]: { id, title, icon: txt(l.icon, 16) || 'check', items: clean(l.items), at: Date.now() } } }; }
export const tick = (s, id, item) => { const l = listOf(s, id); return l ? saveList(s, { ...l, items: l.items.map(i => i.id === item ? { ...i, on: !i.on, at: Date.now() } : i) }) : s; };
export const startOver = (s, id) => { const l = listOf(s, id); return l ? saveList(s, { ...l, items: l.items.map(i => ({ ...i, on: false, at: Date.now() })) }) : s; };
export function removeList(s, id) { const m = { ...(s.lists || {}) }; delete m[id]; return { ...s, lists: m, deleted: { ...(s.deleted || {}), [`list:${id}`]: Date.now() } }; }
export const left = (l) => l.items.filter(i => !i.on).length;
export const started = (l) => l.items.some(i => i.on) && left(l) > 0;
