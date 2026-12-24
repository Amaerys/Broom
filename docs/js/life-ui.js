// Bills tab (view id 'life'): bills, renewals and subscriptions (paid ✓ moves a repeating one to its next date). The car is in Vehicular.
// Calamansi only reminds; nothing is paid from here.
import { h, toast, keyOf, fromKey, fmtDate } from './util.js';
import * as L from './life.js';
import { pic, iconPicker } from './art.js';
import { hint } from './hint.js';
import { onHold, onSwipe } from './hold.js';
import { menuSheet } from './menu.js';
import { about } from './feedback.js';
import { extraFields } from './extra-ui.js';
import { checkItem } from './memory-ui.js';
import * as MO from './money-ui.js';
import { people } from './house.js';
import { comingCard } from './lists-ui.js';

let ctx = null;
export function initLife(c) { ctx = c; }
const S = () => ctx.S();
const field = (label, ...inputs) => h('div', { class: 'field' }, label ? h('label', {}, label) : null, ...inputs);
const dmy = (k) => k ? fmtDate(fromKey(k)) : '—';
export function lifePart() {}
export function renderLife() {
  return [h('h1', {}, 'Bills'), ...billsView()];
}

// ───────────────────────── bills
function billsView() {
  const s = S(), now = new Date(), list = L.billList(s, now), m = L.monthly(s), have = new Set(list.map(b => b.title.toLowerCase()));
  const out = [];
  if (list.length) out.push(h('div', { class: 'card hero lf-hero' }, h('div', { class: 'row' }, h('div', { class: 'grow' }, h('div', { class: 'title' }, L.billsDue(s, now).length ? `${L.billsDue(s, now).length} waiting on you` : 'Nothing due right now', hint('About bills', ['Citrus puts every due date on your phone’s calendar. Broom never pays anything itself.', 'Swipe a bill right when it is paid. Hold it for everything else.'])), m ? h('div', { class: 'small muted' }, `about ${m} SAR a month`) : null), h('button', { class: 'btn primary', onClick: () => billSheet(null) }, '+ Add'))));
  out.push(comingCard());
  out.push(h('div', { class: 'lf-list' }, list.map(b => billRow(b, now))));
  const rest = L.BILL_PRESETS.filter(p => !have.has(p.title.toLowerCase()));
  const papers = L.PAPER_PRESETS.filter(p => !have.has(p.title.toLowerCase()));
  if (papers.length) out.push(h('div', { class: 'card', 'data-fold': 'bills.papers' }, h('div', { class: 'title' }, 'Your own papers', hint('About papers', 'The ones that stop work or a visa when they lapse. Type the end date once.')), h('div', { class: 'chips' }, papers.map(p => h('button', { class: 'chip', onClick: () => billSheet(p) }, pic(p.icon, 22), p.title)))));
  out.push(h('div', { class: 'card', 'data-fold': 'bills.add' }, h('div', { class: 'title' }, list.length ? 'Another bill' : 'Bills'), h('div', { class: 'chips' }, rest.map(p => h('button', { class: 'chip', onClick: () => billSheet(p) }, pic(p.icon, 22), p.title)), h('button', { class: 'chip', onClick: () => billSheet(null) }, '+ Your own'))));
  return out;
}
const asks = (b) => b.split?.length > 1 || b.varies;
function billRow(b, now) {
  const st = L.billState(b, now);
  const n = L.behind(b, now);
  const all = () => settle(b, true), pay = () => settle(b);
  const el = h('div', { class: `card lf-bill st-${st.cls}`, 'data-bill': b.id }, h('div', { class: 'row' }, h('span', { class: 'lf-ic' }, pic(b.icon, 28)), h('button', { class: 'grow ch-main lf-open', 'aria-label': `${b.title}: more`, onClick: () => billMenu(b) }, h('span', { class: 'name' }, b.title, b.autopay ? h('span', { class: 'chip tiny-chip' }, 'auto-pay') : null), h('span', { class: 'tiny dim' }, [b.amount ? `${b.amount} SAR` : '', L.EVERY.find(e => e[0] === b.every)?.[1] || `every ${b.every} months`, `due ${dmy(b.due)}`, b.until ? `until ${dmy(b.until)}` : '', b.split?.length > 1 ? `shared by ${b.split.length}` : '', b.check ? 'to check' : ''].filter(Boolean).join(' · '))),
    b.done ? h('span', { class: 'chip off' }, 'Done') : h('button', { class: `btn sm ${st.cls === 'ok' ? '' : 'primary'}`, onClick: pay }, b.kind === 'renewal' ? 'Renewed ✓' : 'Paid ✓')),
    b.done ? null : n >= 2 ? h('div', { class: 'row', style: { marginTop: '8px' } }, h('span', { class: 'ch-status due grow' }, `${n} not ticked since ${dmy(b.due)}`), asks(b) ? null : h('button', { class: 'btn sm', onClick: all }, 'All paid ✓')) : h('div', { class: `ch-status ${st.cls === 'soon' ? 'due' : st.cls}` }, st.text));
  onHold(el, () => billMenu(b)); if (!b.done) onSwipe(el, { right: n >= 2 ? all : pay, left: () => billMenu(b) }); return el;
}
/** Paid or renewed: moves it to its next date (all: every month that was not ticked). Undo on the toast. */
export function settle(b, all = false) {
  if (b.split?.length > 1 || b.varies) return MO.payAsk(b);   // one period at a time: each has its own amount
  const before = S(), now = new Date(); ctx.update(s => all ? L.catchUp(s, b.id, now) : L.payBill(s, b.id, now)); ctx.render(); if (!all) ctx.cheer?.(); const nb = S().bills[b.id];
  toast(all ? `${b.title}: paid up to today · next ${dmy(nb.due)}` : `${b.title} ${b.kind === 'renewal' ? 'renewed' : 'paid'}${nb.done ? '' : ` · next ${dmy(nb.due)}`}`, 'ok', { action: { label: 'Undo', run: () => ctx.undoTo(before) } });
}
/** A bill as one line (Today). */
export function billLine(b, st, pay) {
  const el = h('div', { class: 'row td-line', 'data-bill': b.id }, h('button', { class: 'ch-open', 'aria-label': `${b.title}: more`, onClick: () => billMenu(b) }, pic(b.icon, 28), h('span', { class: 'grow ch-main' }, h('b', { class: 'name' }, b.title), h('span', { class: `ch-status ${st.cls === 'soon' ? 'due' : st.cls}` }, [b.amount ? `${b.amount} SAR` : '', st.text].filter(Boolean).join(' · ')))),
    h('button', { class: 'btn sm primary ch-tick', 'aria-label': `${b.title}: ${b.kind === 'renewal' ? 'renewed' : 'paid'}`, onClick: pay }, '✓'));
  onHold(el, () => billMenu(b)); onSwipe(el, { right: pay, left: () => billMenu(b) }); return el;
}
export function billMenu(b) {
  const now = new Date(), st = L.billState(b, now), n = L.behind(b, now), ren = b.kind === 'renewal';
  menuSheet({ icon: b.icon, title: b.title, sub: [b.amount ? `${b.amount} SAR` : '', st.text].filter(Boolean).join(' · ') }, b.done ? [] : [{ icon: 'done', label: ren ? 'Renewed' : 'Paid', run: () => settle(b) }, n >= 2 && !asks(b) ? { icon: 'done', label: `All ${n} paid`, run: () => settle(b, true) } : null, { icon: 'pen', label: 'Change it', run: () => billSheet(b) }], [
    checkItem('bills', b), (b.amounts || []).length > 1 ? { icon: 'chart', label: 'What it was', meta: b.amounts.slice(-6).reverse().map(a => `${fmtDate(fromKey(a[0])).slice(3, 5)}/${a[0].slice(2, 4)}: ${a[1]}`).join(' · '), run: () => billSheet(b) } : null, b.done ? { icon: 'pen', label: 'Change it', run: () => billSheet(b) } : null, b.note ? { icon: 'note', label: 'Your note', meta: b.note, run: () => billSheet(b) } : null,
    about({ kind: 'bill', id: b.id, title: b.title }, 'note'), { icon: 'bin', label: 'Delete it', run: () => { const before = S(); ctx.update(s => L.deleteBill(s, b.id)); ctx.render(); toast(`${b.title} deleted`, '', { action: { label: 'Undo', run: () => ctx.undoTo(before) } }); } }]);
}
export function billSheet(b) {
  const isNew = !b?.id, now = new Date();
  const t = h('input', { value: b?.title || '', maxlength: 50, placeholder: 'e.g. Electricity' }), ic = iconPicker('bill', b?.icon || 'receipt');
  const kind = h('select', {}, L.BILL_KINDS.map(([id, l]) => h('option', { value: id, selected: (b?.kind || 'bill') === id }, l))), every = h('select', {}, L.EVERY.map(([v, l]) => h('option', { value: v, selected: (b?.every ?? 1) === v }, l)));
  if (b?.every && !L.EVERY.some(e => e[0] === b.every)) every.append(h('option', { value: b.every, selected: true }, `Every ${b.every} months`));
  const isPaper = b?.kind === 'renewal' && isNew;
  const amount = h('input', { type: 'number', min: 0, step: 'any', value: b?.amount || '', inputmode: 'decimal', placeholder: 'optional' }), due = h('input', { type: 'date', value: b?.due || (isPaper ? '' : keyOf(now)) }), remind = h('input', { type: 'number', min: 0, max: 365, value: b?.remind ?? 3, inputmode: 'numeric' });
  const share = people(S()).length ? MO.whoPicker(b?.split || [], { all: true }) : null, shareField = share ? field('Shared between (nobody picked: only yours)', share.el) : null;
  const varies = h('input', { type: 'checkbox', checked: !!b?.varies }), variesRow = h('label', { class: 'kt-flag' }, varies, ' The amount changes: ask me each time');
  const ex = extraFields(b), auto = h('input', { type: 'checkbox', checked: !!b?.autopay }), note = h('input', { value: b?.note || '', maxlength: 200, placeholder: 'account name, where to pay…' }), err = h('div', { class: 'ch-err', role: 'alert' });
  let box; const save = () => {
    if (!t.value.trim()) { err.textContent = 'Give it a name'; return; } if (!due.value) { err.textContent = isPaper ? 'When does it end?' : 'When is it due next?'; return; }
    ctx.update(s => L.saveBill(s, { ...(b || {}), ...(s.bills?.[b?.id] || {}), id: b?.id, title: t.value, icon: ic.value(), kind: kind.value, every: +every.value, amount: amount.value, due: due.value, remind: remind.value, autopay: auto.checked, note: note.value, varies: varies.checked, split: share && share.value().length > 1 ? share.value() : [], ...ex.value(), done: !!s.bills?.[b?.id]?.done && due.value === b.due })); box.close(); ctx.render(); toast(`${t.value.trim()} · ${dmy(due.value)}`, 'ok'); };
  // a ready-made one asks for one thing: the day (or the end date). The rest is filled in and folded away.
  if (isNew && b?.title) {
    const days = h('div', { class: 'chips lf-days' }), paint = () => days.replaceChildren(...[1, 5, 10, 15, 20, 25, 27, 28].map(n => h('button', { class: `chip${due.value === L.nextOn(n, now) ? ' sel' : ''}`, 'aria-pressed': String(due.value === L.nextOn(n, now)), onClick: () => { due.value = L.nextOn(n, now); paint(); } }, String(n)))); paint(); due.addEventListener('change', paint);
    box = ctx.sheet([h('div', { class: 'row pc-h' }, pic(b.icon, 34), h('h2', { class: 'grow' }, b.title)), isPaper ? null : field('Which day of the month?', days), field(isPaper ? 'It ends on' : 'or the exact date', due), field('Amount in SAR (optional)', amount),
      h('details', {}, h('summary', { class: 'small lf-more' }, isPaper ? `Reminder ${b.remind} days before · more` : 'More: repeats, reminder, auto-pay'), h('div', { class: 'grid2' }, field('Repeats', every), field('Remind (days before)', remind)), h('label', { class: 'kt-flag' }, auto, ' Paid automatically'), variesRow, shareField, field('Note', note), ex.el), err,
      h('div', { class: 'row wrap sh-foot' }, h('button', { class: 'btn primary grow', onClick: save }, 'Save'))]);
    box.box.classList.add('ch-sheet'); return;
  }
  box = ctx.sheet([h('h2', {}, isNew ? 'New bill or renewal' : b.title), field('Name', t), ic.el, h('div', { class: 'grid2' }, field('Kind', kind), field('Repeats', every)),
    h('div', { class: 'grid3' }, field('Amount (SAR)', amount), field('Next due', due), field('Remind (days before)', remind)), h('label', { class: 'kt-flag' }, auto, ' Paid automatically (remind me to check it went through)'), variesRow, shareField, field('Note', note), ex.el, err,
    !isNew && b.paid?.length ? h('div', { class: 'tiny dim' }, `Paid: ${b.paid.slice(-6).reverse().map(dmy).join(' · ')}`) : null,
    h('div', { class: 'row wrap sh-foot' }, h('button', { class: 'btn primary grow', onClick: save }, 'Save'),
      !isNew ? h('button', { class: 'btn danger', onClick: () => { const before = S(); ctx.update(s => L.deleteBill(s, b.id)); box.close(); ctx.render(); toast(`${b.title} deleted`, '', { action: { label: 'Undo', run: () => ctx.undoTo(before) } }); } }, 'Delete') : null)]);
  box.box.classList.add('ch-sheet');
}
