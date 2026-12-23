// What came from Citrus's one box and needs a word from the owner: a card on Today, and the sheet a link opens. The rules are in onebox.js.
import { h, toast } from './util.js';
import { pic } from './art.js';
import * as OB from './onebox.js';
import * as CAL from './chores-cal.js';

let ctx = null; const S = () => ctx.S();
export function initOnebox(c) { ctx = c; }
const ICON = { 'bill-paid': 'receipt', bill: 'receipt', 'chore-done': 'broom', supply: 'bottle' };
const run = (fn, close = () => {}) => { const before = S(), r = fn(S()); ctx.update(() => r.s || r); if (r.drop) CAL.remove(r.drop); close(); ctx.render(); toast(r.text || 'Left out', r.text ? 'ok' : '', { action: { label: 'Undo', run: () => ctx.undoTo(before) } }); };
const choices = (x, close) => h('div', { class: 'chips' }, x.choices.map(c => h('button', { class: 'chip', onClick: () => run(s => OB.answer(s, x, c), close) }, pic(c.icon, 20), c.title || c.name)), x.fresh ? h('button', { class: 'chip', onClick: () => run(s => OB.answer(s, x, null), close) }, `Add ${x.item.data.name}`) : null, h('button', { class: 'chip', onClick: () => run(s => OB.leave(s, x), close) }, 'Leave it out'));
/** Today: only when a name fitted nothing, or several. */
export function oneboxCard() {
  const list = OB.asking(S()); if (!list.length) return null;
  return h('div', { class: 'card', 'data-fold': 'today.onebox', 'data-note': `${list.length} to place` }, h('div', { class: 'title' }, 'From Citrus'), list.map(x => h('div', { class: 'ob-row' }, h('div', { class: 'row' }, pic(ICON[x.item.type], 28), h('span', { class: 'grow' }, h('b', {}, OB.says(x.item)), h('div', { class: 'tiny dim' }, `${x.why}. Which one?`))), choices(x))));
}
/** A link can come from anybody, so what it brings waits for a press. Only what Citrus's own file holds too goes in at once. */
export function linkSheet(raw, known) {
  const it = OB.clean(raw); if (!it) return toast('Broom can’t read that link', 'err'); if (OB.taken(S(), it.id)) return toast('That is already in Broom', 'ok');
  if (known) { const r = OB.take(S(), known), before = S(); ctx.update(() => r.s); if (r.drop) CAL.remove(r.drop); ctx.render(); if (r.text) toast(`From Citrus: ${r.text}`, 'ok', { action: { label: 'Undo', run: () => ctx.undoTo(before) } }); return; }
  const r = OB.take(S(), raw), x = r.asks ? OB.asking(r.s).find(a => a.item.id === it.id) : null; let box;
  box = ctx.sheet([h('h2', {}, 'From Citrus'), h('div', { class: 'row', style: { gap: '12px', margin: '12px 0' } }, pic(ICON[it.type], 36), h('b', { class: 'grow' }, OB.says(it))), it.raw ? h('div', { class: 'small muted' }, `You typed: ${it.raw}`) : null,
    x ? h('div', {}, h('div', { class: 'small muted', style: { margin: '10px 0' } }, `${x.why}. Which one?`), choices(x, () => box.close())) : h('div', { class: 'row wrap sh-foot' }, h('button', { class: 'btn primary grow', onClick: () => run(s => OB.take(s, raw), () => box.close()) }, 'Save'), h('button', { class: 'btn', onClick: () => box.close() }, 'Not now'))]);
  box.box.classList.add('mm-sheet');
}
