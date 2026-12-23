// Facts about the flat that arrive as a file (Settings › Restore or import): { app: 'calamansi', kind: 'broom-add', contract: 1, title, things, repairs, pros,
// notes, bills, supplies, chores }. Pure (no DOM). Nothing goes in without your tick, a second import adds nothing twice, and what you changed or
// removed in Broom is never overwritten or brought back. Ids are kept, so both can be told. No link in a file is ever followed.
import { fromKey, fmtDate } from './util.js';
import * as M from './memory.js';
import * as L from './life.js';
import * as HO from './house.js';
import * as C from './chores.js';
import { plain } from './art.js';

const isObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v), dmy = (k) => /^\d{4}-\d\d-\d\d$/.test(k || '') ? fmtDate(fromKey(k)) : '';
const TOMB = { ...M.PREFIX, bills: 'bill', supplies: 'supply', chores: 'chore' };
const WORDS = { things: 'Thing', repairs: 'Repair', pros: 'To call', notes: 'Note', bills: 'Bill', supplies: 'Supply', chores: 'Chore' };
const PUT = { bills: (s, x) => L.saveBill(s, { ...x, due: x.due || L.nextOn(1) }), supplies: (s, x) => HO.addSupply(s, x), chores: (s, x) => C.addChore(s, x) };
const NAME = { things: 'name', pros: 'name', supplies: 'name' };   // the others have a title
const iconOf = (coll, x) => x.icon || { things: M.kindOf(x.kind).icon, repairs: 'wrench', pros: 'person', notes: 'note', bills: 'receipt', supplies: 'bottle', chores: 'broom' }[coll];
export const isAdd = (j) => isObj(j) && j.app === 'calamansi' && j.kind === 'broom-add';
/** What a file holds, and how it stands here: 'new', 'here' (already in Broom) or 'gone' (you removed it). */
export function readAdd(j, s) {
  if (!isAdd(j)) return { ok: false, error: 'This is not a file for Broom.' }; if (+j.contract > 1) return { ok: false, error: 'This file needs a newer Broom. Update first.' };
  const items = [];
  for (const coll of Object.keys(WORDS)) for (const raw of (Array.isArray(j[coll]) ? j[coll] : []).slice(0, 200)) {
    if (!isObj(raw)) continue; const name = plain(raw.name || raw.title || '').slice(0, 80), id = /^[\w-]{3,40}$/.test(raw.id || '') ? raw.id : ''; if (!name || !id) continue;
    const x = { ...raw, id, src: 'file' }; delete x.name; delete x.title; x[NAME[coll] || 'title'] = name; const bought = Array.isArray(x.bought) ? x.bought[x.bought.length - 1] : x.bought; delete x.danger; delete x.stop; delete x.when; delete x.next;
    if (coll === 'things' && !Array.isArray(x.care)) x.care = M.carePlan(x.kind);
    const sub = [WORDS[coll], x.amount ? `${x.amount} SAR` : '', dmy(x.due) ? `due ${dmy(x.due)}` : '', dmy(bought) ? `bought ${dmy(bought)}` : '', dmy(x.warranty) ? `warranty to ${dmy(x.warranty)}` : '', dmy(x.date) ? `since ${dmy(x.date)}` : '', dmy(x.until) ? `until ${dmy(x.until)}` : ''].filter(Boolean).join(' · ');
    items.push({ coll, x, name, sub, check: String(x.check || '').slice(0, 160), icon: iconOf(coll, x), at: s[coll]?.[id] ? 'here' : s.deleted?.[`${TOMB[coll]}:${id}`] ? 'gone' : 'new' });
  }
  return items.length ? { ok: true, title: plain(j.title || '').slice(0, 80) || 'Facts about the flat', items } : { ok: false, error: 'There is nothing in this file for Broom.' };
}
/** Put the picked ones in. One that was removed here comes back only when it is ticked again. */
export function applyAdd(s, items) {
  let o = s; for (const { coll, x } of items) { if (o[coll]?.[x.id]) continue; o = PUT[coll] ? PUT[coll](o, x) : M.save(o, coll, x); const t = `${TOMB[coll]}:${x.id}`; if (o[coll]?.[x.id] && o.deleted?.[t]) { const deleted = { ...o.deleted }; delete deleted[t]; o = { ...o, deleted }; } }
  return o;
}
