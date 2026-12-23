// What the owner typed in Citrus's one box and sent to Broom (contract: outbox.json in Citrus's folder, contract 1). Pure (no DOM).
// Every item is taken once: its answer is kept in state.cx under 'cx-<item id>', so a second device, a second sync or the same item by link
// changes nothing. A name that fits exactly one thing is used; none or several: nothing is guessed, it waits in the card "From Citrus" on Today.
// `raw` (the owner's own words) is only shown, never read for meaning.
import { keyOf, addDays } from './util.js';
import { plain } from './art.js';
import * as C from './chores.js';
import * as L from './life.js';
import * as HO from './house.js';
import * as CO from './costs.js';

export const ACCEPTS = ['bill-paid', 'bill', 'chore-done', 'supply'];
const SITE = 'https://broom.citrusgrove.dev/';
const isObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v), isKey = (v) => /^\d{4}-\d\d-\d\d$/.test(v || ''), txt = (v, n) => typeof v === 'string' || typeof v === 'number' ? plain(String(v)).slice(0, n) : '';
/** Only the fields and types this version knows, with their lengths checked. null: not for Broom. */
export function clean(x) {
  if (!isObj(x) || x.to !== 'calamansi' || !ACCEPTS.includes(x.type) || !/^[\w-]{3,40}$/.test(x.id || '') || !isObj(x.data)) return null; const d = x.data, data = {};
  const name = txt(d.name || d.title, 50); if (!name) return null; data.name = name; const h = CO.hal(d.sar); if (h) data.sar = h / 100;
  if (x.type === 'bill') { data.due = isKey(d.due) ? d.due : ''; data.every = Number.isFinite(+d.every) ? Math.max(0, Math.min(120, Math.round(+d.every))) : 0; }
  if (x.type === 'supply') data.level = d.level === 'low' ? 'low' : 'out';
  return { id: x.id, type: x.type, date: isKey(x.date) ? x.date : keyOf(new Date()), raw: txt(x.raw, 160), data };
}
const norm = (n) => String(n || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f\u064b-\u0652]/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
/** Exactly this name, else the ones that say nearly the same: one word out of three is a guess, not a match. */
export function match(list, name) { const n = norm(name), nameOf = (x) => norm(x.title || x.name), same = list.filter(x => nameOf(x) === n); return same.length ? same : list.filter(x => { const m = nameOf(x); return n.length > 2 && m.length > 2 && ((` ${m} `.includes(` ${n} `) && n.split(' ').length * 2 >= m.split(' ').length) || (` ${n} `.includes(` ${m} `) && m.split(' ').length * 2 >= n.split(' ').length)); }); }
/** For choosing: what shares the start of a word comes first. */
const near = (list, name) => { const w = norm(name).split(' ').filter(x => x.length > 2).map(x => x.slice(0, 5)), pts = (x) => norm(x.title || x.name).split(' ').filter(m => w.some(q => m.startsWith(q))).length; return [...list].sort((a, b) => pts(b) - pts(a)); };
const poolOf = (s, t) => t === 'bill-paid' ? L.billList(s).filter(b => !b.done) : t === 'chore-done' ? C.choreList(s) : HO.supplyList(s);
const note = (s, it, r) => ({ ...s, cx: { ...(s.cx || {}), [`cx-${it.id}`]: { id: `cx-${it.id}`, ...r, at: Date.now() } } });
export const taken = (s, id) => !!s.cx?.[`cx-${id}`] || !!s.deleted?.[`cx:cx-${id}`];

/** Do it, on `target` when the owner picked one. → the state and one line for the toast. */
function put(s, it, target) {
  const d = it.data, id = `cx-${it.id}`, day = it.date;
  if (it.type === 'bill') { const out = L.saveBill(s, { id, title: d.name, amount: d.sar || 0, due: d.due || day, every: d.every, src: 'citrus' }); return { s: note(out, it, { s: 'done', url: `${SITE}?do=open&id=${id}` }), text: `${d.name}: a new bill` }; }
  if (it.type === 'bill-paid') { const b = target, sum = d.sar || b.amount; let out = L.payBill(d.sar ? L.updateBill(s, b.id, { amount: d.sar }) : s, b.id, new Date()); if (b.split?.length > 1 && sum) out = CO.saveCost(out, { id, title: b.title, icon: b.icon, amount: sum, paidBy: 'me', who: b.split, bill: b.id, date: day, src: 'citrus' }); return { s: note(out, it, { s: 'done', url: `${SITE}?do=open&id=${encodeURIComponent(b.id)}` }), text: `${b.title}: paid${d.sar ? `, ${CO.sar(CO.hal(d.sar))} SAR` : ''}` }; }
  if (it.type === 'chore-done') return { s: note(C.markDone(s, target.id, day, C.shared(target) ? 'me' : null), it, { s: 'done', url: `${SITE}?do=open&id=${encodeURIComponent(target.id)}` }), text: `${target.title}: done`, drop: target.next || null };
  const out = target ? HO.setLevel(s, target.id, d.level) : HO.setLevel(HO.addSupply(s, { id, name: d.name, src: 'citrus' }), id, d.level); return { s: note(out, it, { s: 'done', url: `${SITE}?do=open&id=${encodeURIComponent(target?.id || id)}` }), text: `${target?.name || d.name}: to buy` };
}
/** Take one item that Citrus's own file holds (he has said yes there). → { s, text } text '' when nothing happened. */
export function take(s, raw) {
  const it = clean(raw); if (!it || taken(s, it.id)) return { s, text: '' }; if (it.type === 'bill') return put(s, it);
  const hits = match(poolOf(s, it.type), it.data.name); if (hits.length === 1) return put(s, it, hits[0]);
  const what = it.type === 'bill-paid' ? 'bill' : it.type === 'chore-done' ? 'chore' : 'supply';
  return { s: note(s, it, { s: 'ask', why: hits.length ? `Several ${what === 'supply' ? 'supplies' : what + 's'} have that name` : `No ${what} has that name`, item: it }), text: '', asks: true };
}
/** Everything in the file. */
export function takeAll(s, file) { let o = s; const said = [], drops = []; if (isObj(file) && +file.contract === 1 && Array.isArray(file.items)) for (const x of file.items.slice(0, 200)) { const r = take(o, x); o = r.s; if (r.text) said.push(r.text); if (r.drop) drops.push(r.drop); } return { s: o, said, drops }; }
/** What waits for an answer, with what it could mean. */
export function asking(s) { return Object.values(s.cx || {}).filter(x => x.s === 'ask' && isObj(x.item) && clean({ ...x.item, to: 'calamansi' })).sort((a, b) => (a.at || 0) - (b.at || 0)).map(x => { const it = clean({ ...x.item, to: 'calamansi' }), pool = poolOf(s, it.type), hits = match(pool, it.data.name); return { ...x, item: it, choices: (hits.length ? hits : near(pool, it.data.name)).slice(0, 8), fresh: it.type === 'supply' }; }); }
export const answer = (s, x, target) => put(s, x.item, target);
export const leave = (s, x) => note(s, x.item, { s: 'no', why: 'Left out' });
/** For status.json: what this version takes, and what became of each item in the last 60 days. */
export function report(s, now = new Date()) { const from = +addDays(now, -60); return { contract: 1, accepts: ACCEPTS, taken: Object.fromEntries([...Object.entries(s.deleted || {}).filter(([k, v]) => k.startsWith('cx:cx-') && v > from).map(([k]) => [k.slice(6), { s: 'no', why: 'Taken back' }]), ...Object.values(s.cx || {}).filter(x => (x.at || 0) > from && /^cx-/.test(x.id || '')).slice(-300).map(x => [x.id.slice(3), { s: x.s, ...(x.url ? { url: x.url } : {}), ...(x.why ? { why: x.why } : {}) }])]) }; }
/** "#item=<base64url of the JSON of one item>" → the item, or null. */
export function fromLink(hash) { const m = /(?:^#|&)item=([\w-]{8,4000})/.exec(hash || ''); if (!m) return null; try { const bin = atob(m[1].replace(/-/g, '+').replace(/_/g, '/')); return JSON.parse(new TextDecoder().decode(Uint8Array.from(bin, c => c.charCodeAt(0)))); } catch { return null; } }
/** One plain sentence: what an item would do. */
export const says = (it) => ({ 'bill-paid': `${it.data.name} is paid${it.data.sar ? `, ${CO.sar(CO.hal(it.data.sar))} SAR` : ''}`, bill: `A new bill: ${it.data.name}${it.data.sar ? `, ${CO.sar(CO.hal(it.data.sar))} SAR` : ''}`, 'chore-done': `${it.data.name} is done`, supply: `${it.data.name} is ${it.data.level === 'low' ? 'running low' : 'out'}` })[it.type];
