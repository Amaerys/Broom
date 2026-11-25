// Bills, renewals and subscriptions. Pure (no DOM). The car moved to Autolime (2.0, 25/11/2026), papers and licence included.
// Amounts are reminders for you, never payments: Calamansi does not pay anything. Dates are dd/mm/yyyy on screen.
import { keyOf, fromKey, addDays, startOfDay, uid } from './util.js';

const isKey = (v) => /^\d{4}-\d\d-\d\d$/.test(v || '');
const rec = (o) => Object.values(o || {});
const txt = (v, n = 80) => String(v ?? '').trim().slice(0, n);
const num = (v, lo, hi, d = 0) => { const n = +String(v ?? '').replace(/[٠-٩]/g, (c) => String(c.charCodeAt(0) - 0x660)).replace(',', '.'); return Number.isFinite(n) && String(v ?? '').trim() !== '' ? Math.max(lo, Math.min(hi, n)) : d; };
/** The same day `n` months later (31 Jan + 1 month = 28/29 Feb). */
export function addMonths(key, n) { const d = fromKey(key), day = d.getDate(), x = new Date(d.getFullYear(), d.getMonth() + n, 1); x.setDate(Math.min(day, new Date(x.getFullYear(), x.getMonth() + 1, 0).getDate())); return keyOf(x); }
export const daysUntil = (key, now = new Date()) => isKey(key) ? Math.round((fromKey(key) - startOfDay(now)) / 864e5) : null;

// ───────────────────────── bills, renewals, subscriptions
export const BILL_KINDS = [['bill', 'Bill'], ['renewal', 'Renewal'], ['subscription', 'Subscription']];
export const EVERY = [[1, 'Every month'], [2, 'Every 2 months'], [3, 'Every 3 months'], [6, 'Every 6 months'], [12, 'Every year'], [24, 'Every 2 years'], [0, 'Once']];
export const BILL_PRESETS = [
  { title: 'Rent', icon: '🏠', kind: 'bill', every: 1, remind: 5 },
  { title: 'Electricity', icon: '💡', kind: 'bill', every: 1, remind: 3 },
  { title: 'Water', icon: '🚰', kind: 'bill', every: 1, remind: 3 },
  { title: 'Internet', icon: '📶', kind: 'bill', every: 1, remind: 3 },
  { title: 'Mobile', icon: '📱', kind: 'bill', every: 1, remind: 3 },
  { title: 'Streaming', icon: '🎬', kind: 'subscription', every: 1, remind: 2 },
  { title: 'Gym membership', icon: '🏋️', kind: 'subscription', every: 12, remind: 14 },
];
export function saveBill(s, b, now = new Date()) {
  const title = txt(b.title, 50); if (!title) return s; const id = b.id || 'b' + uid();
  const every = Math.round(num(b.every, 0, 120, 1));
  const bill = { id, title, icon: txt(b.icon, 8) || '🧾', kind: BILL_KINDS.some(k => k[0] === b.kind) ? b.kind : 'bill', amount: Math.round(num(b.amount, 0, 1e7, 0) * 100) / 100, every,
    due: isKey(b.due) ? b.due : keyOf(now), remind: Math.round(num(b.remind, 0, 60, 3)), autopay: !!b.autopay, paid: (Array.isArray(b.paid) ? b.paid.filter(isKey) : []).slice(-24), note: txt(b.note, 200), ...(b.done ? { done: true } : {}), at: Date.now() };
  return { ...s, bills: { ...(s.bills || {}), [id]: bill } };
}
export const updateBill = (s, id, patch) => s.bills?.[id] ? saveBill(s, { ...s.bills[id], ...patch, id }) : s;
export function deleteBill(s, id) { const bills = { ...(s.bills || {}) }; delete bills[id]; return { ...s, bills, deleted: { ...(s.deleted || {}), [`bill:${id}`]: Date.now() } }; }
/** Paid (or renewed): it is logged, and a repeating one moves to its next due date; a one-off is finished. */
export function payBill(s, id, now = new Date()) {
  const b = s.bills?.[id]; if (!b) return s; const today = keyOf(now), paid = [...(b.paid || []), today];
  if (!b.every) return updateBill(s, id, { paid, done: true });
  return updateBill(s, id, { paid, due: addMonths(b.due, b.every) });   // this period is settled; the next one keeps its own date
}
export function billState(b, now = new Date()) {
  if (b.done) return { cls: 'ok', days: null, text: 'Done' };
  const d = daysUntil(b.due, now);
  if (d < 0) return { cls: 'late', days: d, text: `${-d} day${d === -1 ? '' : 's'} overdue` };
  if (d === 0) return { cls: 'due', days: 0, text: 'Due today' };
  if (d <= b.remind) return { cls: 'soon', days: d, text: `Due in ${d} day${d === 1 ? '' : 's'}` };
  return { cls: 'ok', days: d, text: `Due ${d} days from now` };
}
export const billList = (s) => rec(s.bills).sort((a, b) => (a.done - b.done) || a.due.localeCompare(b.due) || a.title.localeCompare(b.title));
/** Bills waiting on you: overdue, or inside their reminder window. */
export const billsDue = (s, now = new Date()) => billList(s).filter(b => !b.done && daysUntil(b.due, now) <= b.remind);
/** Roughly what the repeating bills cost per month. */
export const monthly = (s) => Math.round(billList(s).filter(b => !b.done && b.every && b.amount).reduce((t, b) => t + b.amount / b.every, 0));
