// What Calamansi tells the other apps (pure, no DOM): status.json in its tagged folder (HUB.md contract v2) — home only since 2.0
// (food is Zest's, the car Autolime's): the one-line summary, next, metrics, what is waiting on you, bills as dated tasks, deep links,
// and extra { chores, supplies, bills }. Never amounts of money beyond the bill line you typed, never notes, never flatmates' names.
import { keyOf, fromKey, addDays, startOfDay } from './util.js';
import * as C from './chores.js';
import * as L from './life.js';
import * as CZ from './custom.js';
import * as D from './day.js';
import * as R from './roster.js';
import * as HO from './house.js';

export const SITE_URL = 'https://calamansi-food.github.io/Calamansi/';
export const CONTRACT = 2;
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
const hm = (m) => `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
/** The Sunday that starts `now`'s week (the Saudi week), as a key. */
const weekStart = (now) => keyOf(addDays(startOfDay(now), -now.getDay()));

/** The chore line Citrus shows: "Laundry · 2 days overdue". */
function choreLine(c, now) {
  const late = C.daysLate(c, now), planned = c.next && c.next.date >= keyOf(now);
  return { title: c.title, icon: c.icon, late: c.lastDone ? Math.max(0, late) : 0, status: planned ? `planned ${c.next.date === keyOf(now) ? 'today' : c.next.date} ${hm(c.next.start)}` : !c.lastDone ? 'due now' : late > 0 ? `${plural(late, 'day')} overdue` : late === 0 ? 'due today' : `due in ${plural(-late, 'day')}`, ...(planned ? { planned: { date: c.next.date, start: hm(c.next.start) } } : {}) };
}

/** status.json for Citrus (HUB.md v2). */
export function buildStatus(s, now = new Date()) {
  const c = CZ.custom(s); D.setTiming(c.day);
  const t = keyOf(now);
  const due = C.dueSoon(s, now), late = due.filter(x => x.c.lastDone && x.late > 0), dueToday = due.filter(x => x.late >= 0 || !x.c.lastDone);
  const bills = L.billsDue(s, now), need = HO.needed(s);
  const bits = [];
  if (dueToday.length) bits.push(`${plural(dueToday.length, 'chore')} due`);
  if (need.length) bits.push(`${plural(need.length, 'thing')} to buy for the flat`);
  if (bills.length) bits.push(`${plural(bills.length, 'bill')} due`);
  if (!bits.length) bits.push('home on track');

  const pending = [];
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
  const next = nextChore ? { title: `${nextChore.icon} ${nextChore.title}`, minutes: nextChore.mins } : null;
  const base = SITE_URL;
  const actions = [
    { id: 'today', label: 'Today at home', url: `${base}#today`, icon: '🍋' },
    { id: 'chores', label: 'Chores', url: `${base}?do=chores`, icon: '🧹', minutes: 2 },
    { id: 'supplies', label: 'Household supplies', url: `${base}?do=supplies`, icon: '🧴', minutes: 1 },
    { id: 'flat', label: 'The flat', url: `${base}?do=flat`, icon: '🏠', minutes: 2 },
    { id: 'bills', label: 'Bills', url: `${base}?do=bills`, icon: '🧾', minutes: 2 },
  ];
  return {
    app: 'calamansi', title: 'Calamansi', icon: '🍋', color: '#9fd94a', url: base, contract: CONTRACT,
    updatedAt: now.toISOString(),
    drive: { byTag: true },   // finds its folders by tag (claude/drive-layout.md): Citrus may move them into Citrus/…
    summary: bits.join(' · ').slice(0, 140),
    today: { date: t, done: !late.length && !due.some(x => x.late >= 0) },
    next, asks: [], metrics, pending: pending.slice(0, 10), inbox: inbox.slice(0, 25), actions,
    extra: {
      chores: due.slice(0, 6).map(x => choreLine(x.c, now)),
      // household supplies to buy (names only; never flatmates' names): Zest puts them on its shopping list
      supplies: { need: need.slice(0, 12).map(x => ({ name: x.name, level: x.level, since: x.lowAt || t })) },
      bills: bills.slice(0, 5).map(b => ({ title: b.title, due: b.due, ...(b.amount ? { amount: b.amount } : {}) })),
      roster: R.has() ? R.updatedAt() : null,
    },
  };
}
