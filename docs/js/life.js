// Bills, renewals and subscriptions. Pure (no DOM). The car moved to Autolime (2.0, 25/11/2026), papers and licence included.
// Amounts are reminders for you, never payments: Calamansi does not pay anything. Dates are dd/mm/yyyy on screen.
import { keyOf, fromKey, addDays, startOfDay, uid } from './util.js';
import { keepExtra } from './extra-ui.js';

const isKey = (v) => /^\d{4}-\d\d-\d\d$/.test(v || '');
const rec = (o) => Object.values(o || {});
const txt = (v, n = 80) => String(v ?? '').trim().slice(0, n);
const num = (v, lo, hi, d = 0) => { const n = +String(v ?? '').replace(/[٠-٩]/g, (c) => String(c.charCodeAt(0) - 0x660)).replace(',', '.'); return Number.isFinite(n) && String(v ?? '').trim() !== '' ? Math.max(lo, Math.min(hi, n)) : d; };
/** The same day `n` months later (31 Jan + 1 month = 28/29 Feb). `day`: the day of the month it really falls on, so 31 → 28 → 31. */
export function addMonths(key, n, day = 0) { const d = fromKey(key); day = day || d.getDate(); const x = new Date(d.getFullYear(), d.getMonth() + n, 1); x.setDate(Math.min(day, new Date(x.getFullYear(), x.getMonth() + 1, 0).getDate())); return keyOf(x); }
export const daysUntil = (key, now = new Date()) => isKey(key) ? Math.round((fromKey(key) - startOfDay(now)) / 864e5) : null;

// ───────────────────────── bills, renewals, subscriptions
export const BILL_KINDS = [['bill', 'Bill'], ['renewal', 'Renewal'], ['subscription', 'Subscription']];
export const EVERY = [[1, 'Every month'], [2, 'Every 2 months'], [3, 'Every 3 months'], [6, 'Every 6 months'], [12, 'Every year'], [24, 'Every 2 years'], [60, 'Every 5 years'], [0, 'Once']];
export const BILL_PRESETS = [
  { title: 'Rent', icon: 'home', kind: 'bill', every: 1, remind: 5 },
  { title: 'Electricity', icon: 'bulb', kind: 'bill', every: 1, remind: 3 },
  { title: 'Water', icon: 'tap', kind: 'bill', every: 1, remind: 3 },
  { title: 'Internet', icon: 'wifi', kind: 'bill', every: 1, remind: 3 },
  { title: 'Mobile', icon: 'mobile', kind: 'bill', every: 1, remind: 3 },
  { title: 'Streaming', icon: 'film', kind: 'subscription', every: 1, remind: 2 },
  { title: 'Gym membership', icon: 'dumbbell', kind: 'subscription', every: 12, remind: 14 },
];
/** Your own papers: nothing else in the family keeps these, and each one stops something when it lapses (work, travel, a visa).
 *  `remind` is how long the renewal really takes. */
export const PAPER_PRESETS = [
  { title: 'Passport', icon: 'id', kind: 'renewal', every: 60, remind: 240 },
  { title: 'Iqama', icon: 'id', kind: 'renewal', every: 12, remind: 60 },
  { title: 'SCFHS registration', icon: 'stethoscope', kind: 'renewal', every: 24, remind: 90 },
  { title: 'ACLS', icon: 'heart', kind: 'renewal', every: 24, remind: 60 },
  { title: 'BLS', icon: 'heartorgan', kind: 'renewal', every: 24, remind: 60 },
];
export function saveBill(s, b, now = new Date()) {
  const title = txt(b.title, 50); if (!title) return s; const id = b.id || 'b' + uid();
  const every = Math.round(num(b.every, 0, 120, 1));
  const due = isKey(b.due) ? b.due : keyOf(now), dd = +due.slice(8), eom = new Date(+due.slice(0, 4), +due.slice(5, 7), 0).getDate(), day = +b.day > dd && dd === eom && +b.day <= 31 ? Math.round(+b.day) : dd;   // due on the 31st: February's 28 doesn't become its new day
  const bill = { id, title, icon: txt(b.icon, 16) || 'receipt', kind: BILL_KINDS.some(k => k[0] === b.kind) ? b.kind : 'bill', amount: Math.round(num(b.amount, 0, 1e7, 0) * 100) / 100, every,
    due, day, remind: Math.round(num(b.remind, 0, 365, 3)), autopay: !!b.autopay, paid: (Array.isArray(b.paid) ? b.paid.filter(isKey) : []).slice(-24), note: txt(b.note, 200), ...(b.done ? { done: true } : {}), ...(b.varies ? { varies: true } : {}), ...(Array.isArray(b.amounts) && b.amounts.length ? { amounts: b.amounts.filter(a => Array.isArray(a) && isKey(a[0]) && +a[1] > 0).map(a => [a[0], +a[1]]).slice(-24) } : {}),   // varies: asked each time; amounts: what it was, by day
    ...(Array.isArray(b.split) && b.split.length > 1 ? { split: [...new Set(b.split.filter(x => typeof x === 'string' && x))].slice(0, 9), payer: txt(b.payer, 20) || 'me' } : {}), ...keepExtra(b), at: Date.now() };
  return { ...s, bills: { ...(s.bills || {}), [id]: bill } };
}
export const updateBill = (s, id, patch) => s.bills?.[id] ? saveBill(s, { ...s.bills[id], ...patch, id }) : s;
export function deleteBill(s, id) { const bills = { ...(s.bills || {}) }; delete bills[id]; return { ...s, bills, deleted: { ...(s.deleted || {}), [`bill:${id}`]: Date.now() } }; }
/** Paid (or renewed): it is logged, and a repeating one moves to its next due date; a one-off is finished. */
export function payBill(s, id, now = new Date()) {
  const b = s.bills?.[id] && current(s.bills[id], now); if (!b) return s; const today = keyOf(now), paid = [...(b.paid || []), today], amounts = b.amount ? [...(b.amounts || []), [today, b.amount]] : b.amounts;
  if (!b.every) return updateBill(s, id, { paid, amounts, done: true });
  return updateBill(s, id, { paid, amounts, due: addMonths(b.due, b.every, b.day) });   // this period is settled; the next one keeps its own date
}
/** How many periods of a repeating bill have come due and not been ticked (after a month or two away). */
export function behind(b, now = new Date()) { const t = keyOf(now); let n = 0, d = b.due; if (!b.every || b.done) return d < t && !b.done ? 1 : 0; while (d < t && n < 60) { n++; d = addMonths(d, b.every, b.day); } return n; }
/** "All paid up to today": one tick for every period that passed while you were away. */
export function catchUp(s, id, now = new Date()) { const b = s.bills?.[id]; if (!b?.every) return payBill(s, id, now); let d = b.due; const t = keyOf(now); while (d <= t) d = addMonths(d, b.every, b.day); return updateBill(s, id, { due: d, paid: [...(b.paid || []), t] }); }
/** An auto-pay bill more than a week past went through by itself: show its next date instead of a red "overdue". */
export function current(b, now = new Date()) { if (b.until && b.due > b.until && !b.done) return { ...b, done: true };   // a temporary one: nothing is due after its last day
  if (!b.autopay || !b.every || b.done) return b; const cut = keyOf(addDays(now, -7)); let d = b.due; while (d < cut) d = addMonths(d, b.every, b.day); return d === b.due ? b : { ...b, due: d }; }
/** The 1st … 31st of the month → the next time that day comes round. */
export function nextOn(day, now = new Date()) { const t = keyOf(now), mk = (i) => { const x = new Date(now.getFullYear(), now.getMonth() + i, 1); x.setDate(Math.min(day, new Date(x.getFullYear(), x.getMonth() + 1, 0).getDate())); return keyOf(x); }; return mk(0) >= t ? mk(0) : mk(1); }
export function billState(b, now = new Date()) {
  if (b.done) return { cls: 'ok', days: null, text: 'Done' };
  const d = daysUntil(b.due, now);
  if (d < 0 && b.autopay) return { cls: 'due', days: d, text: 'Did it go through?' };
  if (d < 0) return { cls: 'late', days: d, text: `${-d} day${d === -1 ? '' : 's'} overdue` };
  if (d === 0) return { cls: 'due', days: 0, text: 'Due today' };
  if (b.kind === 'renewal' && d > 60) return { cls: d <= b.remind ? 'soon' : 'ok', days: d, text: `${d <= b.remind ? 'Start now, ' : ''}ends in ${Math.round(d / 30.4)} months` };
  if (d <= b.remind) return { cls: 'soon', days: d, text: `Due in ${d} day${d === 1 ? '' : 's'}` };
  return { cls: 'ok', days: d, text: `Due in ${d} days` };
}
export const billList = (s, now = new Date()) => rec(s.bills).map(b => current(b, now)).sort((a, b) => (a.done ? 1 : 0) - (b.done ? 1 : 0) || a.due.localeCompare(b.due) || a.title.localeCompare(b.title));
/** Bills waiting on you: overdue, or inside their reminder window. */
export const billsDue = (s, now = new Date()) => billList(s, now).filter(b => !b.done && daysUntil(b.due, now) <= b.remind);
/** Roughly what the repeating bills cost you per month: of a shared one only your part. */
export const monthly = (s) => Math.round(billList(s).filter(b => !b.done && b.every && b.amount).reduce((t, b) => t + b.amount / b.every * (b.split?.length > 1 ? (b.split.includes('me') ? 1 / b.split.length : 0) : 1), 0));
