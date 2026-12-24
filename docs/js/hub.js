// What Calamansi tells the other apps (pure, no DOM): status.json in its tagged folder (HUB.md contract v2) — home only since 2.0
// (food is Zest's, the car Vehicular's): the one-line summary, next, metrics, what is waiting on you, bills as dated tasks, deep links,
// and extra { chores, supplies, bills }. Never amounts of money beyond the bill line you typed, never notes, never flatmates' names.
import { keyOf, fromKey, addDays, startOfDay } from './util.js';
import * as C from './chores.js';
import * as L from './life.js';
import * as CZ from './custom.js';
import * as D from './day.js';
import * as R from './roster.js';
import * as HO from './house.js';
import * as M from './memory.js';
import * as OB from './onebox.js';

export const SITE_URL = 'https://broom.citrusgrove.dev/';
export const CONTRACT = 2;
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
const hm = (m) => `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
/** The Sunday that starts `now`'s week (the Saudi week), as a key. */
const weekStart = (now) => keyOf(addDays(startOfDay(now), -now.getDay()));

/** The chore line Citrus shows: "Laundry · 2 days overdue". */
function choreLine(c, now) {
  const late = C.daysLate(c, now), planned = c.next && c.next.date >= keyOf(now);
  return { title: c.title, icon: 'chore', late: c.lastDone && !C.stale(c, now) ? Math.max(0, late) : 0, status: C.stale(c, now) && !planned ? 'due now, not done for a long time' : planned ? `planned ${c.next.date === keyOf(now) ? 'today' : c.next.date} ${hm(c.next.start)}` : !c.lastDone ? 'due now' : late > 0 ? `${plural(late, 'day')} overdue` : late === 0 ? 'due today' : `due in ${plural(-late, 'day')}`, ...(planned ? { planned: { date: c.next.date, start: hm(c.next.start) } } : {}) };
}

/** The due dates Citrus puts on your phone's calendar: every bill and renewal up to 400 days ahead, the next three times for a
 *  repeating one, so it still rings if you never open Broom. Auto-pay bills are left out (they pay themselves). No amounts. */
export function buildDates(s, now = new Date()) {
  const t = keyOf(now), max = keyOf(addDays(now, 400)), out = [];
  for (const b of L.billList(s, now)) {
    if (b.done || (b.autopay && b.every && b.every < 6)) continue; let d = b.due, n = 0;
    while (d <= max && n < 3 && !(b.until && d > b.until)) { if (d >= t) { out.push({ id: `bill-${b.id}-${d}`.slice(0, 60), title: `${b.title}${b.kind === 'renewal' ? ': renew' : ' due'}`.slice(0, 60), date: d, kind: b.kind === 'renewal' ? 'renewal' : 'bill', lead: b.remind, url: `${SITE_URL}?do=bills` }); n++; } if (!b.every) break; d = L.addMonths(d, b.every, b.day); }
  }
  for (const x of M.things(s, now)) {   // checks with a date (monthly and longer ones only), and when a warranty ends
    for (const c of x.care || []) { if (x.stop || c.every < 60) continue; const st = M.careState(c, now); if (st.due && st.due >= t && st.due <= max) out.push({ id: `care-${x.id}-${c.id}-${st.due}`.slice(0, 60), title: `${c.title}: ${x.name}`.slice(0, 60), date: st.due, kind: 'care', lead: 1, url: `${SITE_URL}?do=open&id=thing-${encodeURIComponent(x.id)}` }); }
    if (x.warranty && x.warranty >= t && x.warranty <= max) out.push({ id: `warranty-${x.id}`.slice(0, 60), title: `${x.name}: warranty ends`.slice(0, 60), date: x.warranty, kind: 'warranty', lead: 30, url: `${SITE_URL}?do=open&id=thing-${encodeURIComponent(x.id)}` });
  }
  return out.sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id)).slice(0, 60);
}
/** status.json for Citrus (HUB.md v2). */
export function buildStatus(s, now = new Date()) {
  const c = CZ.custom(s); D.setTiming(c.day);
  const t = keyOf(now);
  const due = C.dueSoon(s, now), late = due.filter(x => x.c.lastDone && x.late > 0 && !C.stale(x.c, now)), dueToday = due.filter(x => x.late >= 0 || !x.c.lastDone);
  const bills = L.billsDue(s, now).filter(b => !(b.autopay && b.every && b.every < 6)), need = HO.neededByMe(s);
  const bits = [];
  if (dueToday.length) bits.push(`${plural(dueToday.length, 'chore')} due`);
  if (need.length) bits.push(`${plural(need.length, 'thing')} to buy for the flat`);
  const papers = bills.filter(b => b.kind === 'renewal').length; if (bills.length - papers) bits.push(`${plural(bills.length - papers, 'bill')} due`); if (papers) bits.push(`${plural(papers, 'renewal')} to start`);
  const flat = M.needs(s, now), stops = flat.filter(x => x.danger); if (stops.length) bits.unshift(stops[0].title); const care = flat.filter(x => x.kind === 'care').length; if (care) bits.push(`${plural(care, 'check')} for the flat`);
  if (!bits.length) bits.push(Object.keys(s.chores || {}).length || Object.keys(s.bills || {}).length ? 'home on track' : 'nothing set up yet');

  const pending = stops.slice(0, 2).map(x => x.title);
  for (const x of late.slice(0, 4)) pending.push(`${x.c.title}: ${plural(x.late, 'day')} overdue`);
  if (need.length) pending.push(`${plural(need.length, 'household item')} to buy: ${need.slice(0, 3).map(x => x.name.toLowerCase()).join(', ')}`);
  for (const b of bills.slice(0, 3)) pending.push(`${b.title}: ${L.billState(b, now).text.toLowerCase()}`);

  const inbox = [];
  for (const b of bills.slice(0, 8)) inbox.push({ id: `bill-${b.id}-${b.due}`.slice(0, 60), type: 'task', title: `${b.kind === 'renewal' ? 'Renew' : 'Pay'} ${b.title}${b.amount ? ` (${b.amount} SAR)` : ''}`, date: b.due < t ? t : b.due, minutes: 5, pri: b.due <= t ? 1 : 2, url: `${SITE_URL}?do=bills`, expires: keyOf(addDays(fromKey(b.due < t ? t : b.due), 7)) });

  const ws = weekStart(now);
  const metrics = [
    { key: 'chores-week', label: 'Chores done this week', value: C.doneSince(s, ws, { mineOnly: true }), unit: 'chores', date: t },
    { key: 'chores-overdue', label: 'Chores overdue', value: late.length, goal: 0, unit: 'chores', date: t },
    { key: 'supplies-low', label: 'Household items to buy', value: need.length, goal: 0, unit: 'items', date: t },
  ];
  if (bills.length) metrics.push({ key: 'bills-due', label: 'Bills due', value: bills.length, goal: 0, unit: 'bills', date: t });

  const nextChore = due[0]?.c || null;
  const next = nextChore ? { title: nextChore.title, icon: 'chore', minutes: nextChore.mins } : null;
  const base = SITE_URL;
  const actions = [
    { id: 'rescue', label: 'Ten-minute rescue', url: `${base}?do=rescue`, icon: 'chore', minutes: 10 },
    { id: 'chores', label: 'Chores', url: `${base}?do=chores`, icon: 'chore', minutes: 2 },
    { id: 'supplies', label: 'Household supplies', url: `${base}?do=supplies`, icon: 'supply', minutes: 1 },
    { id: 'wrong', label: 'Something’s wrong', url: `${base}?do=wrong`, icon: 'chore', minutes: 1 },
    { id: 'things', label: 'Things and repairs', url: `${base}?do=things`, icon: 'chore', minutes: 2 },
    { id: 'bills', label: 'Bills', url: `${base}?do=bills`, icon: 'bill', minutes: 2 },
  ];
  return {
    app: 'calamansi', title: 'Broom', icon: 'chore', color: '#e2714f', url: base, contract: CONTRACT,
    updatedAt: now.toISOString(),
    drive: { byTag: true },   // finds its folders by tag (claude/drive-layout.md): Citrus may move them into Citrus/…
    summary: bits.join(' · ').slice(0, 140),
    today: { date: t, done: !late.length && !due.some(x => x.late >= 0 && !(x.c.next && x.c.next.date > t)) },
    next, asks: [], metrics, pending: pending.slice(0, 10), inbox: inbox.slice(0, 25), dates: buildDates(s, now), actions,
    extra: {
      chores: due.slice(0, 6).map(x => choreLine(x.c, now)),
      // household supplies to buy (names only; never flatmates' names): Zest puts them on its shopping list
      supplies: { need: need.slice(0, 12).map(x => ({ name: x.name, level: x.level, since: x.lowAt || t })) },
      bills: bills.slice(0, 5).map(b => ({ title: b.title, due: b.due, ...(b.amount ? { amount: b.amount } : {}) })),
      repairs: M.openRepairs(s).slice(0, 5).map(r => ({ title: r.title, since: r.date, ...(r.when ? { visit: { date: r.when.date, start: hm(r.when.start) } } : {}) })),
      outbox: OB.report(s, now),   // always there, also when empty: Citrus only sends what `accepts` names
      opens: ['bill', 'chore', 'thing', 'repair', 'supply'],   // ?do=open&id=<kind>-<id>
      roster: R.has() ? R.updatedAt() : null,
    },
  };
}
