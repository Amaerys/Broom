// The flat's memory. Pure (no DOM): the devices and things (`things`), what broke and who fixed it (`repairs`), the people to call (`pros`),
// small notes (`notes`) and the records of photos (`photos`; the pictures themselves are in photos.js). Everything can be changed and removed.
// Two fields every item may carry: `until` (it is temporary and steps aside after that day) and `check` (what is still uncertain).
import { keyOf, fromKey, addDays, startOfDay, uid } from './util.js';
import { roomOf, rooms } from './rooms.js';

const txt = (v, n = 80) => String(v ?? '').trim().slice(0, n), isKey = (v) => /^\d{4}-\d\d-\d\d$/.test(v || ''), day = (v) => isKey(v) ? v : '';
const money = (v) => Number.isFinite(+v) && +v > 0 ? Math.round(Math.min(+v, 1e7) * 100) / 100 : 0;
const extra = (x) => ({ ...(isKey(x.until) ? { until: x.until } : {}), ...(txt(x.check, 160) ? { check: txt(x.check, 160) } : {}), ...(x.src ? { src: txt(x.src, 20) } : {}) });

// ───────────────────────── what a flat has, and what keeps it going
/** care: [title, every (days), how, who: '' you · 'pro' a professional · 'home' the landlord or the building]. Sources: safety notes in the repair guide. */
export const KINDS = {
  ac: { name: 'Air conditioner', icon: 'ac', room: 'bedroom', care: [['Rinse the filter', 14, 'Switch it off and cut its power first. Rinse the filter, let it dry in the shade, put it back dry. More often after dust.'], ['Service by a technician', 365, 'Best in spring, before the heat.', 'pro']] },
  heater: { name: 'Water heater', icon: 'heater', room: 'bathroom', safety: true, care: [['Check by a professional', 365, 'The safety valve, the thermostat, the element and the earthing. Set to about 60 °C, never 70 or more. Water supply off: heater off. Nothing inside a water heater is a job for you.', 'pro']] },
  washer: { name: 'Washing machine', icon: 'washer', room: 'laundry', care: [['Clean the small filter', 75, 'Switch it off and pull the plug first. Water runs out and may be hot: wait until it has cooled. A flat tray and a towel.'], ['New water hoses', 1825, 'Every five years, or at the first crack or bulge.', 'pro']] },
  fridge: { name: 'Fridge', icon: 'fridge', room: 'kitchen', care: [['Dust from the back', 180, 'Pull the plug first. Only what you can reach without tools.'], ['Wipe the door seals', 90, 'Warm water and a cloth. A clean seal closes.']] },
  stove: { name: 'Stove', icon: 'stove', room: 'kitchen', safety: true, care: [['Look at the gas hose', 90, 'Cracks, stiffness, or past the date printed on it: close the cylinder and don’t cook. A gas technician fits a new one. A smell of gas: that is an emergency. An electric stove: skip this.']] },
  gasbottle: { name: 'Gas cylinder', icon: 'gasbottle', room: 'kitchen', safety: true, care: [['New hose', 1095, 'At the date printed on it, or after three years, whichever comes first.', 'pro'], ['New regulator', 3650, 'Ten years from the date on it, at the latest.', 'pro']] },
  hood: { name: 'Kitchen hood', icon: 'hood', room: 'kitchen', care: [['Wash the metal filter', 30, 'Stove off and cold. Hot water and dish soap. A greasy filter can burn.']] },
  smoke: { name: 'Smoke alarm', icon: 'smoke', room: 'hall', safety: true, care: [['Press the test button', 30, 'It has to be loud. Silent: a new battery today. Still silent: a new alarm.'], ['New battery', 365, 'Unless it has a sealed one.'], ['Replace the alarm', 3650, 'Ten years from the date on its back.']] },
  extinguisher: { name: 'Fire extinguisher', icon: 'extinguisher', room: 'kitchen', safety: true, care: [['Needle in the green, pin in', 30, 'One look. Not in the green: have it serviced or replaced. No needle on it: a professional checks it.'], ['Service', 365, 'By a professional.', 'pro'], ['Replace it', 3650, 'After ten years, or earlier if its label says so.']] },
  panel: { name: 'Electrical panel', icon: 'panel', room: 'hall', safety: true, care: [['Press the T button', 90, 'Dry hands, shoes on, and only if the panel is dry, cool and has no smell. The breaker must switch off at once, then go back on. If it does not do both: an electrician at once. Computers off first. No T button: ask an electrician about one.']] },
  waterfilter: { name: 'Drinking water filter', icon: 'drop', room: 'kitchen', care: [['New cartridge', 180, 'Its own label knows better: change the days to match it.']] },
  shower: { name: 'Shower', icon: 'shower', room: 'bathroom', care: [['Descale the shower head', 90, 'Never bring descaler or vinegar together with bleach.']] },
  tank: { name: 'Water tank', icon: 'tank', room: 'balcony', care: [['Clean and disinfect', 182, 'The building’s job. Ask when it was last done, and never climb in.', 'home']] },
  tap: { name: 'Tap', icon: 'tap', room: 'bathroom', care: [] }, toilet: { name: 'Toilet', icon: 'toilet', room: 'bathroom', care: [] }, socket: { name: 'Socket or switch', icon: 'socket', room: 'living', care: [] },
  wifi: { name: 'Router', icon: 'wifi', room: 'living', care: [] }, tv: { name: 'TV', icon: 'tv', room: 'living', care: [] }, computer: { name: 'Computer', icon: 'computer', room: 'desk', care: [] }, furniture: { name: 'Furniture', icon: 'sofa', room: 'living', care: [] },
  door: { name: 'Door or lock', icon: 'door', room: 'hall', care: [] }, key: { name: 'Keys and cards', icon: 'key', room: 'hall', care: [] }, box: { name: 'Something kept somewhere', icon: 'box', room: '', care: [] }, other: { name: 'Something else', icon: 'home', room: '', care: [] },
};
export const kindOf = (k) => KINDS[k] || KINDS.other;
export const carePlan = (kind) => kindOf(kind).care.map(([title, every, how, who = ''], i) => ({ id: `${kind}${i}`, title, every, how, who, last: '' }));

// ───────────────────────── saving: every function rebuilds the record from the fields it knows
const cleanCare = (list) => (Array.isArray(list) ? list : []).filter(c => c && txt(c.title)).slice(0, 12).map(c => ({ id: txt(c.id, 24) || 'c' + uid(), title: txt(c.title, 60), every: Math.max(1, Math.min(7300, Math.round(+c.every) || 90)), last: day(c.last), how: txt(c.how, 300), who: ['pro', 'home'].includes(c.who) ? c.who : '', ...(isKey(c.snooze) ? { snooze: c.snooze } : {}), ...(c.at ? { at: +c.at || 0 } : {}) }));   // at: each check has its own edit time, so two devices can tick two checks
const CLEAN = {
  things: (x) => ({ name: txt(x.name, 50), kind: KINDS[x.kind] ? x.kind : 'other', icon: txt(x.icon, 16) || kindOf(x.kind).icon, room: txt(x.room, 40), brand: txt(x.brand, 40), model: txt(x.model, 60), serial: txt(x.serial, 60), bought: day(x.bought), shop: txt(x.shop, 60), price: money(x.price), warranty: day(x.warranty), where: txt(x.where, 120), note: txt(x.note, 600), care: cleanCare(x.care), stop: x.stop && txt(x.stop.why || x.stop, 120) ? { why: txt(x.stop.why || x.stop, 120), at: day(x.stop.at) || keyOf(new Date()) } : null }),
  repairs: (x) => ({ title: txt(x.title, 80), thing: txt(x.thing, 40), room: txt(x.room, 40), icon: txt(x.icon, 16) || 'wrench', type: txt(x.type, 24), date: day(x.date) || keyOf(new Date()), status: ['open', 'booked', 'done', 'unsure'].includes(x.status) ? x.status : 'open', danger: !!x.danger, checked: day(x.checked), when: x.when && isKey(x.when.date) ? { date: x.when.date, start: Math.max(0, Math.min(1439, +x.when.start || 0)), mins: Math.max(15, Math.min(720, +x.when.mins || 120)), eventId: String(x.when.eventId || ''), calendarId: String(x.when.calendarId || ''), key: String(x.when.key || '') } : null, fixedAt: day(x.fixedAt), by: txt(x.by, 60), cost: money(x.cost), paidBy: txt(x.paidBy, 40), warranty: day(x.warranty), note: txt(x.note, 600) }),
  pros: (x) => ({ name: txt(x.name, 50), trade: txt(x.trade, 40), phone: txt(x.phone, 24).replace(/[^\d+*# -]/g, ''), note: txt(x.note, 300) }),
  notes: (x) => ({ title: txt(x.title, 60), text: txt(x.text, 1200) }),
  photos: (x) => ({ of: txt(x.of, 60), kind: ['thing', 'repair', 'receipt', 'note'].includes(x.kind) ? x.kind : 'thing', file: txt(x.file, 120), name: txt(x.name, 80), date: day(x.date) || keyOf(new Date()), note: txt(x.note, 140) }),
};
export const PREFIX = { things: 'thing', repairs: 'repair', pros: 'pro', notes: 'note', photos: 'photo' };
const NAME = { things: 'name', repairs: 'title', pros: 'name', notes: 'title' };
/** Add or change one. An item without a name is not saved. */
export function save(s, coll, x) { const r = CLEAN[coll](x); if (NAME[coll] && !r[NAME[coll]]) return s; const id = txt(x.id, 60) || PREFIX[coll][0] + uid(); return { ...s, [coll]: { ...(s[coll] || {}), [id]: { id, ...r, ...extra(x), at: Date.now() } } }; }
export const patch = (s, coll, id, p) => s[coll]?.[id] ? save(s, coll, { ...s[coll][id], ...p, id }) : s;
export function remove(s, coll, id) { const m = { ...(s[coll] || {}) }; delete m[id]; return { ...s, [coll]: m, deleted: { ...(s.deleted || {}), [`${PREFIX[coll]}:${id}`]: Date.now() } }; }
export const list = (s, coll) => Object.values(s[coll] || {});
/** Temporary and past its day. */
export const ended = (x, now = new Date()) => !!x.until && x.until < keyOf(now);

const byName = (a, b) => (a.name || a.title).localeCompare(b.name || b.title);
/** A device as it stands: out of use as long as a danger on it has no professional's word, whatever its own record says (another device, or a
 *  sheet that was open, may have written an older copy of it). */
export const withStop = (s, x) => { if (!x || x.stop) return x; const d = list(s, 'repairs').find(r => r.thing === x.id && r.danger && !r.checked); return d ? { ...x, stop: { why: d.title, at: d.date } } : x; };
export const thing = (s, id) => withStop(s, s.things?.[id]) || null;
export const things = (s, now = new Date()) => list(s, 'things').map(x => withStop(s, x)).filter(x => x.stop || !ended(x, now)).sort((a, b) => (b.stop ? 1 : 0) - (a.stop ? 1 : 0) || byName(a, b));
export const pros = (s) => list(s, 'pros').sort(byName);
export const openRepairs = (s) => list(s, 'repairs').filter(r => r.status !== 'done').sort((a, b) => (b.danger ? 1 : 0) - (a.danger ? 1 : 0) || a.date.localeCompare(b.date));
export const pastRepairs = (s) => list(s, 'repairs').filter(r => r.status === 'done').sort((a, b) => (b.fixedAt || b.date).localeCompare(a.fixedAt || a.date));
export const repairsOf = (s, id) => list(s, 'repairs').filter(r => r.thing === id).sort((a, b) => b.date.localeCompare(a.date));
export const photosOf = (s, ref) => list(s, 'photos').filter(p => p.of === ref).sort((a, b) => b.date.localeCompare(a.date) || b.at - a.at);
export const roomFor = (s, x) => (x.room && roomOf(s, x.room) ? x.room : (rooms(s).find(r => r.kind === (x.room || kindOf(x.kind).room)) || {}).id) || '';
export const repairRoom = (s, r) => r.room && roomOf(s, r.room) ? r.room : s.things?.[r.thing] ? roomFor(s, s.things[r.thing]) : '';
/** Out of use, or something dangerous is open there. */
export const brokenIn = (s, roomId) => [...things(s).filter(t => t.stop && roomFor(s, t) === roomId), ...openRepairs(s).filter(r => r.danger && !thing(s, r.thing)?.stop && repairRoom(s, r) === roomId).map(r => ({ id: r.id, name: r.title }))];

// ───────────────────────── care: when it is due. Nothing known about the last time: it is asked once on its own page, never pushed
const daysTo = (k, now) => Math.round((fromKey(k) - startOfDay(now)) / 864e5);
export function careState(c, now = new Date()) { if (!c.last && !c.snooze) return { days: null, due: '', cls: 'ask', text: 'When was it last done?' }; let d = c.last ? keyOf(addDays(fromKey(c.last), c.every)) : c.snooze; if (c.snooze && c.snooze > d) d = c.snooze; const n = daysTo(d, now); return { days: n, due: d, cls: n < 0 ? 'due' : n <= 3 ? 'soon' : 'ok', text: n < 0 ? 'Its day has come' : n === 0 ? 'Today' : n === 1 ? 'Tomorrow' : n < 60 ? `In ${n} days` : `In ${Math.round(n / 30.4)} months` }; }
export const careDue = (s, now = new Date(), within = 0) => things(s, now).filter(t => !t.stop).flatMap(t => t.care.map(c => ({ thing: t, care: c, ...careState(c, now) }))).filter(x => x.days != null && x.days <= within).sort((a, b) => a.days - b.days);
export const careUnknown = (s) => things(s).filter(t => kindOf(t.kind).safety && !t.stop).flatMap(t => t.care.filter(c => !c.last && !c.snooze && c.every <= 400).map(c => ({ thing: t, care: c })));
const mapCare = (s, id, cid, p) => { p = { ...p, at: Date.now() }; const t = s.things?.[id]; return t ? patch(s, 'things', id, { care: t.care.map(c => c.id === cid ? { ...c, ...p } : c) }) : s; };
export const careDone = (s, id, cid, date = keyOf(new Date())) => mapCare(s, id, cid, { last: date, snooze: '' });
export const careLater = (s, id, cid, date) => mapCare(s, id, cid, { snooze: date });
/** Warranties that end within `within` days (and are not over yet). */
export const warranties = (s, now = new Date(), within = 30) => [...things(s, now).map(t => ({ id: t.id, coll: 'things', name: t.name, icon: t.icon, date: t.warranty })), ...pastRepairs(s).map(r => ({ id: r.id, coll: 'repairs', name: r.title, icon: r.icon, date: r.warranty }))].filter(x => x.date && daysTo(x.date, now) >= 0 && daysTo(x.date, now) <= within).map(x => ({ ...x, days: daysTo(x.date, now) })).sort((a, b) => a.days - b.days);

// ───────────────────────── out of use, repairs
/** A dangerous fault puts its device out of use. Only "a professional checked it" brings it back. */
export const stopUse = (s, id, why, date = keyOf(new Date())) => patch(s, 'things', id, { stop: { why, at: date } });
export function report(s, r) { const id = r.id || 'r' + uid(); let out = save(s, 'repairs', { ...r, id }); if (r.danger && r.thing && out.things?.[r.thing]) out = stopUse(out, r.thing, r.title, r.date); return out; }
/** Fixed. A dangerous one stays open, and its device out of use, until `checked` says a professional looked at it: `fixedAt` then only says when it was worked on. */
export function fixed(s, id, p = {}) {
  const r = s.repairs?.[id]; if (!r) return s; const at = day(p.fixedAt) || keyOf(new Date()), ok = !r.danger || !!p.checked || !!r.checked, today = keyOf(new Date());
  let out = patch(s, 'repairs', id, { ...p, status: ok ? 'done' : 'open', fixedAt: at, checked: p.checked ? today : r.checked, when: null });
  if (ok && r.danger && r.thing && out.things?.[r.thing]?.stop && !unchecked(out, r.thing).length) out = patch(out, 'things', r.thing, { stop: null });
  return out;
}
/** It broke again. An old professional's word does not count for the new fault. */
export function reopen(s, id) { const r = s.repairs?.[id]; if (!r) return s; let out = patch(s, 'repairs', id, { status: 'open', fixedAt: '', checked: '' }); if (r.danger && out.things?.[r.thing]) out = stopUse(out, r.thing, r.title); return out; }
/** Everything the edit sheet changes, on the record as it is now. */
export function editRepair(s, id, p) {
  const r = s.repairs?.[id]; if (!r) return save(s, 'repairs', { ...p, id }); const again = r.status === 'done' && p.status !== 'done', done = p.status === 'done';
  let out = save(s, 'repairs', { ...r, ...p, id, ...(again ? { checked: '' } : {}), ...(done ? { when: null, fixedAt: p.fixedAt || r.fixedAt || keyOf(new Date()) } : {}), ...(p.status === 'booked' && !r.when ? { status: 'open' } : {}) });
  const n = out.repairs[id]; if (n?.danger && !n.checked && out.things?.[n.thing]) out = stopUse(out, n.thing, n.title, r.date); return out;
}
/** The edit sheet of a thing: its fields on the record as it is now; what was ticked or stopped meanwhile stays. */
export function editThing(s, id, p) { const t = s.things?.[id]; if (!t) return save(s, 'things', { ...p, id }); const was = new Map(t.care.map(c => [c.id, c])); return save(s, 'things', { ...t, ...p, id, stop: withStop(s, t).stop, care: p.care.map(c => { const o = was.get(c.id); return o ? { ...c, last: o.last, snooze: o.snooze, at: o.at } : c; }) }); }
/** With its photos. → the state; `gone` are the photo records, for the pictures themselves. */
export function removeAll(s, coll, id) { const gone = photosOf(s, `${PREFIX[coll]}:${id}`); let out = remove(s, coll, id); for (const p of gone) out = remove(out, 'photos', p.id); return { s: out, gone }; }
const unchecked = (s, thing) => repairsOf(s, thing).filter(x => x.danger && !x.checked);
export const backInUse = (s, id, date = keyOf(new Date())) => { let out = patch(s, 'things', id, { stop: null }); for (const r of repairsOf(out, id)) if (r.danger && !r.checked) out = patch(out, 'repairs', r.id, { checked: date, ...(r.fixedAt ? { status: 'done' } : {}) }); return out; };
export const spent = (s, from = '', to = '9999') => { const l = pastRepairs(s).filter(r => r.cost && (r.fixedAt || r.date) >= from && (r.fixedAt || r.date) <= to); return { n: l.length, sum: Math.round(l.reduce((a, r) => a + r.cost, 0) * 100) / 100 }; };
/** Everything uncertain, wherever it is: [{coll, x}] */
export const toCheck = (s) => ['things', 'repairs', 'pros', 'notes', 'bills', 'chores', 'supplies', 'costs'].flatMap(coll => list(s, coll).filter(x => x.check).map(x => ({ coll, x })));

/** What Today shows, most important first. */
export function needs(s, now = new Date()) {
  const t = keyOf(now), out = [];
  const stopped = new Set(); for (const x of things(s, now)) if (x.stop && stopped.add(x.id)) out.push({ kind: 'stop', id: x.id, icon: x.icon, title: `${x.name} is out of use`, sub: x.stop.why, danger: true });
  for (const r of openRepairs(s)) { const ahead = r.when && r.when.date >= t;
    if (r.danger && !stopped.has(r.thing)) out.push({ kind: 'repair', id: r.id, icon: r.icon, title: r.title, danger: true, days: -daysTo(r.date, now), when: ahead ? r.when : null, missed: !!r.when && !ahead, waits: !!r.fixedAt });   // a planned visit never hides a danger
    else if (ahead) { const n = daysTo(r.when.date, now); if (n <= 2) out.push({ kind: 'visit', id: r.id, icon: r.icon, title: r.title, when: r.when, days: n }); } else if (!stopped.has(r.thing)) out.push({ kind: 'repair', id: r.id, icon: r.icon, title: r.title, danger: false, days: -daysTo(r.date, now), missed: !!r.when }); }
  out.sort((a, b) => (b.danger ? 1 : 0) - (a.danger ? 1 : 0));
  for (const c of careDue(s, now)) out.push({ kind: 'care', id: c.thing.id, care: c.care, icon: c.thing.icon, title: c.care.title, sub: c.thing.name, days: c.days });
  for (const w of warranties(s, now)) out.push({ kind: 'warranty', id: w.id, coll: w.coll, icon: w.icon, title: `${w.name}: warranty ends`, date: w.date, days: w.days });
  return out;
}
