// Everything at home that has a date, in one line of days: bills and papers, checks, warranties, visits, planned chores, and what ends. Pure (no DOM).
import { keyOf, addDays } from './util.js';
import * as M from './memory.js';
import * as L from './life.js';
import * as C from './chores.js';

/** [{ date, start, icon, title, sub, coll, x }] from today for `days` days, the nearest first. */
export function coming(s, now = new Date(), days = 60) {
  const from = keyOf(now), to = keyOf(addDays(now, days)), out = [], put = (date, o) => { if (date >= from && date <= to) out.push({ date, start: null, ...o }); };
  for (const b of L.billList(s, now)) { if (b.done) continue; let d = b.due; for (let i = 0; i < 4 && d <= to && !(b.until && d > b.until); i++) { put(d, { icon: b.icon, title: b.title, sub: b.kind === 'renewal' ? 'ends' : b.amount && !b.varies ? `${b.amount} SAR` : 'due', coll: 'bills', x: b }); if (!b.every) break; d = L.addMonths(d, b.every, b.day); } }
  for (const t of M.things(s, now)) { if (!t.stop) for (const c of t.care) { const st = M.careState(c, now); if (st.due) put(st.due, { icon: t.icon, title: c.title, sub: t.name, coll: 'things', x: t }); } if (t.warranty) put(t.warranty, { icon: 'shield', title: `${t.name}: warranty ends`, sub: '', coll: 'things', x: t }); }
  for (const r of M.list(s, 'repairs')) { if (r.status !== 'done' && r.when) put(r.when.date, { start: r.when.start, icon: r.icon, title: r.title, sub: 'visit', coll: 'repairs', x: r }); if (r.status === 'done' && r.warranty) put(r.warranty, { icon: 'shield', title: `${r.title}: warranty ends`, sub: '', coll: 'repairs', x: r }); }
  for (const c of C.choreList(s, now)) if (c.next) put(c.next.date, { start: c.next.start, icon: c.icon, title: c.title, sub: 'planned', coll: 'chores', x: c });
  for (const [coll, list] of [['chores', C.choreList(s, now)], ['things', M.things(s, now)], ['bills', L.billList(s, now).filter(b => !b.done)], ['notes', M.list(s, 'notes')]]) for (const x of list) if (x.until) put(x.until, { icon: 'finish', title: `${x.title || x.name}: last day`, sub: 'temporary', coll, x });
  return out.sort((a, b) => a.date.localeCompare(b.date) || (a.start ?? 0) - (b.start ?? 0) || a.title.localeCompare(b.title));
}
