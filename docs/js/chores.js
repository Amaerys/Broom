// Home chores (room cleaning, laundry, …) planned around your shifts. Pure functions (no DOM).
// Brought over from Citrus Maxima (chores.js, 16/11/2026); your shifts now come from Mandarin through day.js.
import { keyOf, fromKey, addDays, startOfDay } from './util.js';
import { meState, shiftOn } from './day.js';
import { isKey as isArt } from './art.js';
import { keepExtra } from './extra-ui.js';

export const PRESETS = [
  { title: 'Room cleaning', icon: 'broom', every: 7, mins: 60 },
  { title: 'Laundry', icon: 'basket', every: 4, mins: 120 },
  { title: 'Change bed sheets', icon: 'bed', every: 14, mins: 20 },
  { title: 'Groceries', icon: 'cart', every: 7, mins: 60 },
  { title: 'Bathroom deep clean', icon: 'shower', every: 14, mins: 45 },
  { title: 'Clear out the fridge', icon: 'fridge', every: 7, mins: 15 },
  { title: 'Take the bins out', icon: 'bin', every: 3, mins: 10 },
  { title: 'Water the plants', icon: 'plant', every: 4, mins: 10 },
  { title: 'Iron scrubs / clothes', icon: 'shirt', every: 7, mins: 40 },
  { title: 'Clean the air fryer', icon: 'stove', every: 7, mins: 15 },
];
/** To begin with: little jobs that fit a day off or the half hour after a 12-hour shift (hands-on minutes; the machine does the rest). */
export const STARTERS = [
  { title: 'Laundry', icon: 'basket', every: 4, mins: 15, why: 'scrubs clean before the next stretch' },
  { title: 'Take the bins out', icon: 'bin', every: 3, mins: 5, why: 'on the way to the car' },
  { title: 'Change bed sheets', icon: 'bed', every: 14, mins: 10, why: 'every second week' },
  { title: 'Floor and desk', icon: 'broom', every: 7, mins: 25, why: 'one song list' },
  { title: 'Bathroom', icon: 'shower', every: 14, mins: 25, why: 'every second week' },
];
export const LIMITS = { every: [1, 365], mins: [5, 480], title: 50 };
const uid = () => 'c' + Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-4);
const isKey = (v) => /^\d{4}-\d\d-\d\d$/.test(v || '');
/** A saved icon: the key of a drawing (art.js), or the first user-perceived character of an older one (slice() would split joined emoji into broken halves). */
export function firstGrapheme(v, fallback = 'home') {
  const t = String(v || '').trim(); if (!t) return fallback; if (isArt(t)) return t;
  try { if (typeof Intl !== 'undefined' && Intl.Segmenter) { for (const g of new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(t)) return g.segment.slice(0, 16); } } catch {}
  return Array.from(t).slice(0, 2).join('');
}
/** Problems with what was typed in the edit sheet (empty → fine). Clamping silently (0 → 7) hid mistakes. */
export function validate(c, s = null, now = new Date()) {
  const out = {}, t = String(c.title || '').trim(), ev = Number(c.every), mn = Number(c.mins);
  if (!t) out.title = 'Give it a name';
  else if (s && choreList(s).some(x => x.id !== c.id && x.title.toLowerCase() === t.toLowerCase())) out.dup = `You already have “${t}”`;
  if (!c.once && (!Number.isFinite(ev) || ev < LIMITS.every[0] || ev > LIMITS.every[1] || ev !== Math.round(ev))) out.every = 'Every 1–365 days';
  if (!Number.isFinite(mn) || mn < LIMITS.mins[0] || mn > LIMITS.mins[1]) out.mins = '5–480 minutes';
  if (c.lastDone && isKey(c.lastDone) && c.lastDone > keyOf(now)) out.lastDone = 'Can’t be in the future';
  return out;
}
export function addChore(s, c, now = new Date()) {
  const title = String(c.title || '').trim().slice(0, LIMITS.title); if (!title) return s; const id = c.id || uid();
  const n = c.next, today = keyOf(now);
  const ch = { id, title, icon: firstGrapheme(c.icon), every: Math.max(1, Math.min(365, Math.round(+c.every) || 7)), mins: Math.max(5, Math.min(480, Math.round(+c.mins) || 60)),
    lastDone: isKey(c.lastDone) ? (c.lastDone > today ? today : c.lastDone) : '',   // a future "last done" would push the due date out of sight
    // next keeps what is needed to move or remove the calendar copy later: the Google event id, or the outbox key it was queued under
    hist: Array.isArray(c.hist) ? [...new Set(c.hist.filter(isKey))].sort().slice(-40) : [],   // the days it was done (newest 40), for "done this week"
    // flatmates (1.5): who takes turns ('me' = you, others are ids from settings.house.people) and who did each tick
    turns: Array.isArray(c.turns) ? [...new Set(c.turns.filter(x => typeof x === 'string' && x).map(x => x.slice(0, 20)))].slice(0, 8) : [],
    doneBy: Array.isArray(c.doneBy) ? c.doneBy.filter(x => Array.isArray(x) && isKey(x[0]) && typeof x[1] === 'string').map(x => [x[0], x[1].slice(0, 20)]).slice(-40) : [],
    next: n && isKey(n.date) ? { date: n.date, start: Math.max(0, Math.min(1439, +n.start || 0)), mins: +n.mins || 0, eventId: String(n.eventId || ''), calendarId: String(n.calendarId || ''), key: String(n.key || '') } : null,
    // 3.0: the room it is in, a day it waits for ("not before"), and one-off jobs (`every` is only a filler for them, so an older version still reads the record)
    ...(c.room ? { room: String(c.room).slice(0, 40) } : {}), ...(isKey(c.snooze) ? { snooze: c.snooze } : {}), ...(c.once ? { once: true, every: 365 } : {}), ...(c.note ? { note: String(c.note).slice(0, 400) } : {}), ...keepExtra(c), at: Date.now() };   // every edit is a new edit time, so a merge keeps it
  return { ...s, chores: { ...(s.chores || {}), [id]: ch } };
}
export const updateChore = (s, id, patch) => s.chores?.[id] ? addChore(s, { ...s.chores[id], ...patch, id }) : s;
export function deleteChore(s, id) { const chores = { ...(s.chores || {}) }; delete chores[id]; return { ...s, chores, deleted: { ...(s.deleted || {}), [`chore:${id}`]: Date.now() } }; }
/** Ticked off by `who` (default: whoever's turn it is). A shared chore remembers who did it, so the turn moves on. */
export const markDone = (s, id, date = keyOf(new Date()), who = null) => { const c = s.chores?.[id]; if (!c) return s; const by = who || whoseTurn(c); const hist = [...(c.hist || []), date];
  return updateChore(s, id, { lastDone: c.lastDone && c.lastDone > date ? c.lastDone : date, hist, doneBy: [...(c.doneBy || []), [date, by]], next: null, snooze: '' }); };
/** "It was yesterday": move today's tick to another day (the history follows). */
export const moveDone = (s, id, from, to) => { const c = s.chores?.[id]; if (!c) return s; const hist = [...(c.hist || []).filter(d => d !== from), to]; const last = hist.filter(isKey).sort().pop() || '';
  let moved = false; const doneBy = (c.doneBy || []).map(x => !moved && x[0] === from ? (moved = true, [to, x[1]]) : x);
  return updateChore(s, id, { lastDone: last, hist, doneBy }); };

// ───────────────────────── turns between flatmates (1.5)
/** Everyone taking turns on it, in order. Empty or just you = yours alone. */
export const turnsOf = (c) => (c.turns || []).length ? c.turns : ['me'];
export const shared = (c) => turnsOf(c).some(x => x !== 'me');
/** Whose turn is next: the one after whoever did it last (among those still in the rota); the first in the rota if nobody has yet. */
export function whoseTurn(c) {
  const t = turnsOf(c); if (t.length === 1) return t[0];
  const last = [...(c.doneBy || [])].reverse().find(x => t.includes(x[1]));
  return last ? t[(t.indexOf(last[1]) + 1) % t.length] : t[0];
}
export const myTurn = (c) => whoseTurn(c) === 'me';
/** Ticks per person since `since` (date key), for "who did what this month". */
export function tally(s, since) {
  const out = {}; for (const c of Object.values(s.chores || {})) for (const [d, p] of c.doneBy || []) if (d >= since) out[p] = (out[p] || 0) + 1;
  return out;
}
/** Take someone out of every rota (they moved out). */
export function dropPerson(s, pid) {
  let out = s; for (const c of Object.values(s.chores || {})) if ((c.turns || []).includes(pid)) out = updateChore(out, c.id, { turns: c.turns.filter(x => x !== pid) });
  return out;
}
/** Add a chore with its first time already found: your next days off, a different day from the other chores'. Saved here only (no calendar). */
export function addPlanned(s, c, { now = new Date(), busyOf = () => [] } = {}) {
  const id = c.id || uid(), s1 = addChore(s, { ...c, id }, now), on = (k) => Object.values(s.chores || {}).filter(x => x.id !== id && x.next?.date === k).length;
  const slots = suggestSlots(s1, s1.chores[id], { now, busyOf, count: 10 }), rank = (x) => (x.off ? 0 : 3) + on(x.key) * 2 + (x.key === keyOf(now) ? 1 : 0) + (x.unknown ? 4 : 0);
  const best = [...slots].sort((a, b) => rank(a) - rank(b) || a.date - b.date)[0];
  return best ? updateChore(s1, id, { next: { date: best.key, start: best.start, mins: c.mins } }) : s1;
}
/** Late by more than another whole round: nobody was counting (a month away), so no number of days and no red. */
export const stale = (c, now = new Date()) => !!c.lastDone && !c.once && !c.snooze && daysLate(c, now) > Math.max(7, c.every);
/** After a long gap: every stale chore of yours gets a new time on the days ahead instead of a pile today. */
export function freshStart(s, opts = {}) {
  const now = opts.now || new Date(); let out = s;
  for (const c of choreList(s, now)) if (stale(c, now) && !planned(c, now) && myTurn(c)) out = addPlanned(out, c, opts);
  return out;
}
/** How many chores were ticked off since `since` (a date key). */
/** mineOnly: your own ticks (who-did-it, plus older ticks from before 1.5 that have no name and so were yours). */
export const doneSince = (s, since, { mineOnly = false } = {}) => Object.values(s.chores || {}).reduce((n, c) => {
  const hist = (c.hist || []).filter(d => d >= since); if (!mineOnly) return n + hist.length;
  const by = (c.doneBy || []).filter(x => x[0] >= since), named = new Set(by.map(x => x[0]));
  return n + by.filter(x => x[1] === 'me').length + hist.filter(d => !named.has(d)).length; }, 0);
/** Day the chore is due (never done → today). */
export const dueDate = (c, now = new Date()) => { const d = c.lastDone && !c.once ? addDays(fromKey(c.lastDone), c.every) : startOfDay(now), z = isKey(c.snooze) ? fromKey(c.snooze) : null; return z && (z > d || c.once) ? z : d; };
/** A one-off job that is done: out of every list, kept two months for the history. */
export const over = (c) => !!((c.once && c.lastDone) || (c.until && c.until < keyOf(new Date())));   // a one-time chore that is done, or a temporary one past its last day
/** It wants doing today (its day has come, no time later this week was given to it, and it is not over). */
export const isDue = (c, now = new Date()) => !over(c) && daysLate(c, now) >= 0 && !(c.next && c.next.date > keyOf(now));
/** "Not now": it waits until that day, and nothing about when it was last done changes. */
export const snooze = (s, id, date) => s.chores?.[id] ? updateChore(s, id, { snooze: date, next: null }) : s;
/** The time it was given is now inside a shift or a night's sleep (a swap, a new rota): → the shift, or null. */
export function clash(c, now = new Date()) {
  if (!c.next || c.next.date < keyOf(now)) return null; const d = fromKey(c.next.date), a = c.next.start, b = a + (c.next.mins || c.mins), sh = shiftOn(d), y = shiftOn(addDays(d, -1));
  if (sh.status === 'work' && a < sh.end && b > sh.start) return sh; return y.status === 'work' && y.end > 1440 && a < y.end - 1440 + 300 ? y : null;
}
/** How worn the chore is: 0 just done → 1 due (and more when late). Drawn as the bristle bar on its card. */
export const wear = (c, now = new Date()) => c.lastDone ? Math.max(0, (startOfDay(now) - fromKey(c.lastDone)) / 864e5 / Math.max(1, c.every)) : 1;
export const daysLate = (c, now = new Date()) => Math.round((startOfDay(now) - dueDate(c, now)) / 864e5);
const planned = (c, now) => !!(c.next && c.next.date >= keyOf(now));
/** Most urgent first: overdue (latest first), then planned (soonest first), then by due date — a title sort put bed sheets above overdue laundry. */
export const choreList = (s, now = new Date()) => Object.values(s.chores || {}).filter(c => !over(c)).map(c => ({ c, late: daysLate(c, now), p: planned(c, now) }))
  .sort((a, b) => ((b.late > 0) - (a.late > 0)) || (a.late > 0 && b.late > 0 ? b.late - a.late : 0) || (b.p - a.p) || (a.p && b.p ? (a.c.next.date + a.c.next.start / 1e4).localeCompare(b.c.next.date + b.c.next.start / 1e4) : 0) || (b.late - a.late) || a.c.title.localeCompare(b.c.title)).map(x => x.c);

/** "When did you last do it?" answers for a new chore → a lastDone key (or '' = still unknown). */
export const lastDoneFrom = (answer, c, now = new Date()) => answer === 'today' ? keyOf(now) : answer === 'few' ? keyOf(addDays(now, -Math.min(3, Math.max(1, Math.floor(c.every / 2))))) : answer === 'week' ? keyOf(addDays(now, -Math.max(7, c.every))) : '';

const LONG_SHIFT = 600;   // after 10h+ on shift, only short chores are worth suggesting that evening
const minus = (wins, busy) => { for (const [bs, be] of busy) wins = wins.flatMap(([a, b]) => be <= a || bs >= b ? [[a, b]] : [[a, Math.min(b, bs)], [Math.max(a, be), b]]).filter(w => w[1] - w[0] >= 30); return wins; };
/** Your rota code that day ("D1"), for "after D1" hints. */
const codeOn = (s, date) => { try { return shiftOn(date).code || ''; } catch { return ''; } };

/**
 * Best days and times to do it, from the due date outwards. Every candidate must contain a free window of the chore's length;
 * days after a night shift only offer the afternoon; staying close to the due day matters most, then having a roomy window.
 * Days with no rota (next month not loaded yet) still get a daytime slot, flagged `unknown`, instead of silently vanishing.
 * busyOf(date) → [[startMin,endMin]] calendar events to avoid.
 */
export function suggestSlots(s, c, { now = new Date(), busyOf = () => [], count = 3, horizon = 10 } = {}) {
  const today = startOfDay(now), due = dueDate(c, now), first = new Date(Math.max(today, addDays(due, -2))), out = [];
  const nowMin = now.getHours() * 60 + now.getMinutes();
  for (let i = 0; i < horizon; i++) {
    const date = addDays(first, i), isToday = +date === +today, busy = busyOf(date);
    const st = meState(s, date, busy), unknown = st.status === 'unknown';
    const wins = unknown ? minus([[9 * 60, 21 * 60]], busy) : st.windows, shiftLen = st.status === 'work' ? st.end - st.start : 0;
    for (const w of wins) {
      let a = Math.max(w[0], 9 * 60); if (isToday) a = Math.max(a, Math.ceil((nowMin + 30) / 15) * 15); const room = w[1] - a;
      if (room < c.mins + 15) continue;
      const afterShift = st.status === 'work' && a >= st.end, beforeShift = st.status === 'work' && a + c.mins <= st.start;
      if (afterShift && shiftLen >= LONG_SHIFT && c.mins > 30) continue;   // a 2h chore at 20:45 after a 12h day is poor advice
      const late = Math.round((date - due) / 864e5);
      const score = -Math.abs(late < 0 ? late * 0.7 : late * 1.4) + Math.min(room - c.mins, 240) / 120 + (a >= 9 * 60 && a <= 12 * 60 ? 0.6 : 0) + (date.getDay() === 5 ? -0.3 : 0)
        + (afterShift ? -0.8 - Math.max(0, shiftLen - 480) / 240 : 0) + (unknown ? -0.8 : 0);
      const code = st.status === 'work' ? codeOn(s, date) || st.type : '';
      out.push({ date, key: keyOf(date), start: a, end: a + c.mins, room, until: w[1], late, score, unknown, off: st.status === 'off' || st.status === 'leave', after: afterShift ? code : '', before: beforeShift ? code : '' });
      break;   // one slot per day: the first window that fits
    }
  }
  return out.sort((x, y) => y.score - x.score).slice(0, count).sort((x, y) => x.date - y.date || x.start - y.start);
}
/** Days in the next `days` that have no rota for you (for an honest "load December" hint). */
export function rotaGaps(s, { now = new Date(), days = 10 } = {}) {
  const out = []; for (let i = 0; i < days; i++) { const d = addDays(startOfDay(now), i); if (meState(s, d).status === 'unknown') out.push(d); } return out;
}
/** What is due soon or overdue, for the Today card and Citrus: only your turns (a flatmate's turn is theirs to see). A chore added in the last day with no "last done" yet waits on Home instead of flooding Today. */
export function dueSoon(s, now = new Date(), within = 1, { all = false } = {}) {
  return choreList(s, now).filter(c => (all || myTurn(c)) && (c.lastDone || c.next || c.once || c.snooze || +now - (c.at || 0) > 864e5)).map(c => ({ c, late: daysLate(c, now) }))
    .filter(x => !(x.c.next && x.c.next.date > keyOf(addDays(now, 1)) && (!x.c.lastDone || stale(x.c, now))))   // given a time later this week: it can wait
    .filter(x => x.late >= (x.c.snooze ? 0 : -within) || (x.c.next && x.c.next.date === keyOf(now))).sort((a, b) => b.late - a.late);
}
