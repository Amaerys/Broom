// The lists on the screen (Home › The flat), the line of days (Bills › Coming up) and the washing machine's clock.
import { h, toast, keyOf, fromKey, fmtMin, fmtTime } from './util.js';
import { pic, iconPicker } from './art.js';
import { hint } from './hint.js';
import { onHold } from './hold.js';
import { menuSheet } from './menu.js';
import { recall, keep } from './keep.js';
import * as LI from './lists.js';
import * as CM from './coming.js';
import * as C from './chores.js';
import * as CAL from './chores-cal.js';
import { dayWord } from './home-ui.js';
import { openItem } from './memory-ui.js';

let ctx = null; const S = () => ctx.S();
export function initLists(c) { ctx = c; }

// ───────────────────────── lists
export function listsCard() {
  const all = LI.lists(S());
  return h('div', { class: 'card', 'data-fold': 'flat.lists' }, h('div', { class: 'row' }, h('div', { class: 'title grow' }, 'Lists', hint('About lists', 'Tick as you go; it stays until you start over. Every line can be changed, and you can make your own.')), h('button', { class: 'btn sm', onClick: () => editList(null) }, 'Add')),
    all.map(l => { const n = LI.left(l), run = LI.started(l), el = h('button', { class: 'mn-row li-row', 'data-list': l.id, onClick: () => listSheet(l.id) }, pic(l.icon, 28), h('span', { class: 'grow' }, h('b', {}, l.title), run ? h('small', {}, `${n} left`) : l.items.length && !n ? h('small', {}, 'all done') : null)); onHold(el, () => editList(l)); return el; }));
}
/** A list that was begun and not finished shows on Today until it is. */
export function runningLists() {
  const run = LI.lists(S()).filter(LI.started); if (!run.length) return null;
  return h('div', { class: 'card', 'data-fold': 'today.lists', 'data-note': run.map(l => l.title).join(', ') }, h('div', { class: 'title' }, 'Begun'), run.map(l => h('button', { class: 'mn-row li-row', onClick: () => listSheet(l.id) }, pic(l.icon, 28), h('span', { class: 'grow' }, h('b', {}, l.title), h('small', {}, `${LI.left(l)} left`)))));
}
export function listSheet(id) {
  const box = ctx.sheet([]); box.box.classList.add('mm-sheet');
  const draw = () => {
    const l = LI.listOf(S(), id); if (!l) return box.close(); const n = LI.left(l), y = box.box.scrollTop; box.box.querySelectorAll(':scope > :not(.handle):not(.sheet-x)').forEach(x => x.remove());
    box.box.append(h('div', { class: 'row pc-h' }, pic(l.icon, 40), h('div', { class: 'grow' }, h('h2', {}, l.title), h('div', { class: 'small muted' }, n ? `${n} left` : 'All done'))),
      h('div', { class: 'tk-list' }, l.items.map(i => h('button', { class: `tk-row li-item${i.on ? ' on' : ''}`, 'aria-pressed': String(i.on), onClick: () => { ctx.update(s => LI.tick(s, id, i.id)); if (!LI.left(LI.listOf(S(), id))) ctx.cheer?.(); draw(); ctx.render(); } }, h('i', { class: 'tk-box', 'aria-hidden': 'true' }), h('span', { class: 'grow ch-main' }, h('b', {}, i.t))))),
      h('div', { class: 'row wrap sh-foot' }, l.items.some(i => i.on) ? h('button', { class: 'btn grow', onClick: () => { const before = S(); ctx.update(s => LI.startOver(s, id)); draw(); ctx.render(); toast('Ready for the next time', '', { action: { label: 'Undo', run: () => { ctx.undoTo(before); draw(); } } }); } }, 'Start over') : null, h('button', { class: 'btn', onClick: () => { box.close(); editList(l); } }, 'Change it'))); box.box.scrollTop = y; };
  draw();
}
export function editList(l = null) {
  const title = h('input', { value: l?.title || '', maxlength: 50, placeholder: 'e.g. Ramadan evenings' }), area = h('textarea', { rows: 12, maxlength: 20000, value: (l?.items || []).map(i => i.t).join('\n'), placeholder: 'One line for each' }), ic = iconPicker('thing', l?.icon || 'box');
  const box = ctx.sheet([h('h2', {}, l ? 'Change the list' : 'A new list'), h('div', { class: 'field' }, h('label', {}, 'Name'), title), h('div', { class: 'field' }, h('label', {}, 'One line for each'), area), h('details', {}, h('summary', { class: 'small lf-more' }, 'Picture'), ic.el), h('div', { class: 'row wrap sh-foot' }, h('button', { class: 'btn primary grow', onClick: () => { if (!title.value.trim()) return title.focus(); const old = new Map((l?.items || []).map(i => [i.t, i])), take = (t) => { const i = old.get(t); old.delete(t); return i || { t }; }; ctx.update(s => LI.saveList(s, { id: l?.id, title: title.value, icon: ic.value(), items: area.value.split('\n').map(t => t.trim()).filter(Boolean).map(take) })); box.close(); ctx.render(); } }, 'Save'),
    l ? h('button', { class: 'btn danger', onClick: () => { const before = S(); ctx.update(s => LI.removeList(s, l.id)); box.close(); ctx.render(); toast(`${l.title} removed`, '', { action: { label: 'Undo', run: () => ctx.undoTo(before) } }); } }, 'Remove') : null)]); box.box.classList.add('mm-sheet', 'ch-sheet');
}

// ───────────────────────── everything with a date
export function comingCard() {
  const now = new Date(), list = CM.coming(S(), now, 60); if (!list.length) return null; const all = recall('coming.all', false), shown = all ? list.slice(0, 60) : list.slice(0, 5); let last = '';
  return h('div', { class: 'card', 'data-fold': 'bills.coming', 'data-note': `${list.length} in two months` }, h('div', { class: 'title' }, 'Coming up', hint('About this list', 'Everything at home with a date in the next two months: bills, checks, warranties, visits, planned chores, and what ends.')),
    shown.map(x => { const d = x.date === last ? '' : dayWord(fromKey(x.date), now); last = x.date; return h('button', { class: 'cm-row', onClick: () => openItem(x.coll, S()[x.coll]?.[x.x.id] || x.x) }, h('span', { class: 'cm-day' }, d ? d.charAt(0).toUpperCase() + d.slice(1) : ''), pic(x.icon, 26), h('span', { class: 'grow' }, h('b', {}, x.title), h('small', {}, [x.start != null ? fmtMin(x.start) : '', x.sub].filter(Boolean).join(' · ')))); }),
    list.length > 5 ? h('button', { class: 'btn sm ghost', onClick: () => { keep('coming.all', !all); ctx.render(); } }, all ? 'Fewer' : `All ${list.length}`) : null);
}

// ───────────────────────── the washing machine
const timer = (s = S()) => { const t = s.settings?.machine; return t && Number.isFinite(t.end) && Date.now() - t.end < 12 * 36e5 ? t : null; };
const setTimer = (s, t) => ({ ...s, settings: { ...(s.settings || {}), machine: t } });
export const isWash = (c) => /laundry|dryer|washing machine|wash (the |my )?(clothes|scrubs|sheets|towels)/i.test(c?.title || '');
/** How long does it run? At the end your phone's calendar rings (when you are signed in), and Today says so either way. */
export function machineMenu(chore = null) {
  chore ||= C.choreList(S()).find(isWash) || null;
  menuSheet({ icon: 'washer', title: 'The machine is running', sub: 'When does it finish?' }, [30, 45, 60, 90, 120, 150].map(m => ({ icon: 'clock', label: m < 60 ? `${m} min` : `${Math.floor(m / 60)} h${m % 60 ? ' 30' : ''}`, run: async () => {
    const end = new Date(Date.now() + m * 6e4), start = end.getHours() * 60 + end.getMinutes(), old = timer(); ctx.update(s => setTimer(s, { end: +end, chore: chore?.id || '', next: null })); ctx.render(); if (old?.next) await CAL.remove(old.next);
    const r = await CAL.placeTimer({ title: 'Take the laundry out' }, { key: keyOf(end), start, end: start + 10 }); if (timer()?.end !== +end) { CAL.remove(r.next); return; } ctx.update(s => setTimer(s, { ...timer(s), next: r.next })); ctx.render(); toast(r.how === 'cal' ? `Your phone’s calendar rings at ${fmtTime(end)}` : `Done at ${fmtTime(end)}. It rings only once you are signed in`, 'ok'); } })));
}
export function machineCard() {
  const t = timer(); if (!t) return null; const left = Math.round((t.end - Date.now()) / 6e4), c = S().chores?.[t.chore];
  const stop = (done) => { const before = S(); ctx.update(s => { const o = setTimer(s, null); return done && c ? C.markDone(o, c.id, keyOf(new Date()), C.shared(c) ? 'me' : null) : o; }); ctx.render(); if (left > 0 && t.next) CAL.remove(t.next); if (done && c?.next) CAL.remove(c.next); toast(done ? 'Laundry is out' : 'Clock stopped', done ? 'ok' : '', { action: { label: 'Undo', run: async () => { ctx.undoTo(before); if (done && c?.next) ctx.update(s => C.updateChore(s, c.id, { next: null })); ctx.render(); if (left > 0 && t.next && Date.now() < t.end) { const e = new Date(t.end), m = e.getHours() * 60 + e.getMinutes(), r = await CAL.placeTimer({ title: 'Take the laundry out' }, { key: keyOf(e), start: m, end: m + 10 }); if (timer()?.end === t.end) ctx.update(s => setTimer(s, { ...timer(s), next: r.next })); else CAL.remove(r.next); } } } }); if (done) ctx.cheer?.(); };
  return h('div', { class: `card ma-card${left <= 0 ? ' done' : ''}` }, h('div', { class: 'row' }, pic('washer', 40, { cls: left > 0 ? 'ma-turn' : '' }), h('div', { class: 'grow' }, h('b', {}, left > 0 ? `${left} min left` : 'The laundry is ready'), h('div', { class: 'small muted' }, left > 0 ? `Laundry, until ${fmtTime(new Date(t.end))}` : `since ${fmtTime(new Date(t.end))}`)), left > 0 ? h('button', { class: 'btn sm ghost', onClick: () => stop(false) }, 'Stop') : null, h('button', { class: 'btn primary ch-tick', 'aria-label': 'Taken out', onClick: () => stop(true) }, '✓')));
}
