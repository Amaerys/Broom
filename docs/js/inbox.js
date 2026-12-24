// Things Claude picked out for this app wait in one file in the "Claude inbox" folder on his Drive (tag `claude`). Today says so in one line:
// Add, See them, Not now. The file is only read, never changed. What was taken or put off is kept per file in settings['inbox:<file id>'], so it
// syncs: {no, got: {item id: 1}, back: {item id: 1}}. The same file in Sudachi, Broom, MyLibrary and Zest: change it in all or in none.
import { h, toast } from './util.js';

const isObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v), MAX = 1e6;
/** The file when it can be used here: an object with an id of its own, version 1, under 1 MB. Anything else is quietly left alone. */
export function accept(j) {
  if (!isObj(j) || typeof j.id !== 'string' || !/^[A-Za-z0-9-]{1,40}$/.test(j.id) || +(j.version ?? j.contract ?? j.v ?? 1) > 1) return null;
  try { return JSON.stringify(j).length <= MAX ? j : null; } catch { return null; }
}
/** Read it at a sync. Could not look (offline, an error): what was there stays. Gone from the folder: gone here. */
export async function read(G, root, name, old = null) { try { const r = await G.readOtherFile(root, 'claude', name); return r ? accept(r.data) : null; } catch { return old || null; } }
const key = (id) => `inbox:${id}`;
export const markOf = (s, id) => { const m = s.settings?.[key(id)]; return isObj(m) ? m : {}; };
export const setMark = (s, id, m) => ({ ...s, settings: { ...s.settings, [key(id)]: { ...markOf(s, id), ...m } } });
/** Is it news? fate: 'new' | 'here' | 'gone'. Taken once is never offered again, also when he removed it since; taken back with Undo is. */
export const isNew = (m, id, fate) => fate === 'new' ? !m.got?.[id] : fate === 'gone' ? !!m.back?.[id] : false;
const ones = (ids) => Object.fromEntries(ids.map(i => [i, 1])), without = (o, ids) => Object.fromEntries(Object.entries(o || {}).filter(([k]) => !ids.includes(k)));
const from = (t) => { const w = String(t || '').replace(/\s+/g, ' ').trim(); return /^from\s+\S/i.test(w) ? w.replace(/^from\s+/i, '').slice(0, 60) : 'Claude'; };

let ctx = null;
/** c: { S, update(fn), render(), file() → the cached file, look(file, state, mark) → { ready: [{id}], ask: [{id}], names, title } | null, put(state, ready, file) → state,
 *  see(file, look), undo(before, after) } */
export function initInbox(c) { ctx = c; }
export function now() { const f = accept(ctx?.file()); if (!f) return null; try { const m = markOf(ctx.S(), f.id), v = ctx.look(f, ctx.S(), m); return v ? { f, m, v, n: v.ready.length + v.ask.length } : null; } catch (e) { console.warn('inbox', e); return null; } }
/** Does it still have to be kept on this device? Only while something waits, or was put off. */
export const waits = () => { const x = now(); return !!x && x.n > 0; };
function take() {
  const x = now(); if (!x?.v.ready.length) return; const ids = x.v.ready.map(i => i.id), id = x.f.id, before = ctx.S();
  ctx.update(s => setMark(ctx.put(s, x.v.ready, x.f), id, { got: { ...x.m.got, ...ones(ids) }, back: without(x.m.back, ids) })); const after = ctx.S(); ctx.render();
  toast(`${ids.length} added. You can change or remove any of them.`, 'ok', { ms: 12000, action: { label: 'Undo', run: () => { ctx.undo(before, after); ctx.update(s => setMark(s, id, { got: without(markOf(s, id).got, ids), back: { ...markOf(s, id).back, ...ones(ids) } })); ctx.render(); } } });
}
const see = () => { const x = now(); if (x) ctx.see(x.f, x.v); };
const later = () => { const x = now(); if (!x) return; ctx.update(s => setMark(s, x.f.id, { no: true })); ctx.render(); toast('Kept under “Picks from Claude”, where you import files'); };
const tray = () => { const e = h('span', { class: 'inbox-ic', 'aria-hidden': 'true', style: { flex: 'none', width: '30px', height: '30px' } }); e.innerHTML = '<svg viewBox="0 0 32 32" width="30" height="30" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"><path d="M4 19 8 8h16l4 11v7H4z" fill="currentColor" fill-opacity=".14"/><path d="M4 19h7c0 3 2 5 5 5s5-2 5-5h7"/><path d="M16 4v10m-4-4 4 4 4-4"/></svg>'; return e; };
/** The line on Today, or null. */
export function inboxCard() {
  const x = now(); if (!x || !x.n || x.m.no) return null; const { v } = x, some = v.ready.length > 0;
  const title = some ? `${x.n} ${x.n === 1 ? 'thing' : 'things'} from ${from(v.title)}` : `${v.names} ${v.names === 1 ? 'name' : 'names'} to settle`, sub = some ? '' : `From ${from(v.title)}`;
  return h('section', { class: 'card inbox', 'aria-label': 'Picks from Claude' }, h('div', { class: 'row', style: { gap: '10px', alignItems: 'center' } }, tray(), h('div', { class: 'grow' }, h('b', { dir: 'auto' }, title), sub ? h('div', { class: 'small muted', dir: 'auto' }, sub) : null)),
    h('div', { class: 'row wrap', style: { marginTop: '10px' } }, some ? h('button', { class: 'btn primary', onClick: take }, 'Add') : null, h('button', { class: some ? 'btn' : 'btn primary', onClick: see }, 'See them'), h('button', { class: 'btn ghost', onClick: later }, 'Not now')));
}
/** The way back to it, beside the app's own import. */
export function inboxButton(cls = 'btn', then = null) { return accept(ctx?.file()) && now() ? h('button', { class: cls, onClick: () => { then?.(); see(); } }, 'Picks from Claude') : null; }
