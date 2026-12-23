// Bills tab (view id 'life'): bills, renewals and subscriptions (paid ✓ moves a repeating one to its next date). The car is in Vehicular.
// Calamansi only reminds; nothing is paid from here.
import { h, toast, keyOf, fromKey, fmtDate } from './util.js';
import * as L from './life.js';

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
  if (list.length) out.push(h('div', { class: 'card hero lf-hero' }, h('div', { class: 'row' }, h('div', { class: 'grow' }, h('div', { class: 'title' }, 'Bills and renewals'), h('div', { class: 'small' }, `${L.billsDue(s, now).length ? `${L.billsDue(s, now).length} waiting on you` : 'Nothing due right now'}${m ? ` · about ${m} SAR a month` : ''}`)), h('button', { class: 'btn primary', onClick: () => billSheet(null) }, '+ Add'))));
  out.push(h('div', { class: 'lf-list' }, list.map(b => billRow(b, now))));
  const rest = L.BILL_PRESETS.filter(p => !have.has(p.title.toLowerCase()));
  const papers = L.PAPER_PRESETS.filter(p => !have.has(p.title.toLowerCase()));
  if (papers.length) out.push(h('div', { class: 'card' }, h('div', { class: 'title' }, 'Your own papers'), h('div', { class: 'small muted', style: { margin: '2px 0 10px' } }, 'The ones that stop work or a visa when they lapse. Type the end date once.'), h('div', { class: 'chips' }, papers.map(p => h('button', { class: 'chip', onClick: () => billSheet(p) }, `${p.icon} ${p.title}`)))));
  out.push(h('div', { class: 'card' }, h('div', { class: 'title' }, list.length ? 'Another bill' : 'Bills'), h('div', { class: 'chips' }, rest.map(p => h('button', { class: 'chip', onClick: () => billSheet(p) }, `${p.icon} ${p.title}`)), h('button', { class: 'chip', onClick: () => billSheet(null) }, '+ Your own')),
    h('div', { class: 'tiny dim', style: { marginTop: '8px' } }, 'Citrus puts every due date on your phone’s calendar. Broom never pays anything itself.')));
  return out;
}
function billRow(b, now) {
  const st = L.billState(b, now);
  const n = L.behind(b, now);
  const all = () => { const before = S(); ctx.update(s => L.catchUp(s, b.id, now)); ctx.render(); toast(`${b.title}: paid up to today · next ${dmy(S().bills[b.id].due)}`, 'ok', { action: { label: 'Undo', run: () => ctx.undoTo(before) } }); };
  const pay = () => { const before = S(); ctx.update(s => L.payBill(s, b.id, now)); ctx.render(); ctx.cheer?.(); const nb = S().bills[b.id]; toast(`${b.title} ${b.kind === 'renewal' ? 'renewed' : 'paid'}${nb.done ? '' : ` · next ${dmy(nb.due)}`}`, 'ok', { action: { label: 'Undo', run: () => ctx.undoTo(before) } }); };
  return h('div', { class: `card lf-bill st-${st.cls}` }, h('div', { class: 'row' }, h('span', { class: 'lf-ic' }, b.icon), h('div', { class: 'grow ch-main', role: 'button', tabindex: '0', onClick: () => billSheet(b), onKeydown: (e) => { if (e.key === 'Enter') billSheet(b); } }, h('div', { class: 'name' }, b.title, b.autopay ? h('span', { class: 'chip tiny-chip' }, 'auto-pay') : null), h('div', { class: 'tiny dim' }, [b.amount ? `${b.amount} SAR` : '', L.EVERY.find(e => e[0] === b.every)?.[1] || `every ${b.every} months`, `due ${dmy(b.due)}`].filter(Boolean).join(' · '))),
    b.done ? h('span', { class: 'chip off' }, 'Done') : h('button', { class: `btn sm ${st.cls === 'ok' ? '' : 'primary'}`, onClick: pay }, b.kind === 'renewal' ? 'Renewed ✓' : 'Paid ✓')),
    b.done ? null : n >= 2 ? h('div', { class: 'row', style: { marginTop: '8px' } }, h('span', { class: 'ch-status due grow' }, `${n} not ticked since ${dmy(b.due)}`), h('button', { class: 'btn sm', onClick: all }, 'All paid ✓')) : h('div', { class: `ch-status ${st.cls === 'soon' ? 'due' : st.cls}` }, st.text));
}
export function billSheet(b) {
  const isNew = !b?.id, now = new Date();
  const t = h('input', { value: b?.title || '', maxlength: 50, placeholder: 'e.g. Electricity' }), ic = h('input', { value: b?.icon || '🧾', style: { width: '70px' }, 'aria-label': 'Icon' });
  const kind = h('select', {}, L.BILL_KINDS.map(([id, l]) => h('option', { value: id, selected: (b?.kind || 'bill') === id }, l))), every = h('select', {}, L.EVERY.map(([v, l]) => h('option', { value: v, selected: (b?.every ?? 1) === v }, l)));
  if (b?.every && !L.EVERY.some(e => e[0] === b.every)) every.append(h('option', { value: b.every, selected: true }, `Every ${b.every} months`));
  const isPaper = b?.kind === 'renewal' && isNew;
  const amount = h('input', { type: 'number', min: 0, step: 'any', value: b?.amount || '', inputmode: 'decimal', placeholder: 'optional' }), due = h('input', { type: 'date', value: b?.due || (isPaper ? '' : keyOf(now)) }), remind = h('input', { type: 'number', min: 0, max: 365, value: b?.remind ?? 3, inputmode: 'numeric' });
  const auto = h('input', { type: 'checkbox', checked: !!b?.autopay }), note = h('input', { value: b?.note || '', maxlength: 200, placeholder: 'account name, where to pay…' }), err = h('div', { class: 'ch-err', role: 'alert' });
  let box; const save = () => {
    if (!t.value.trim()) { err.textContent = 'Give it a name'; return; } if (!due.value) { err.textContent = isPaper ? 'When does it end?' : 'When is it due next?'; return; }
    ctx.update(s => L.saveBill(s, { ...(b || {}), id: b?.id, title: t.value, icon: ic.value, kind: kind.value, every: +every.value, amount: amount.value, due: due.value, remind: remind.value, autopay: auto.checked, note: note.value, done: b?.done && due.value === b.due })); box.close(); ctx.render(); toast(`${t.value.trim()} · ${dmy(due.value)}`, 'ok'); };
  // a ready-made one asks for one thing: the day (or the end date). The rest is filled in and folded away.
  if (isNew && b?.title) {
    const days = h('div', { class: 'chips lf-days' }), paint = () => days.replaceChildren(...[1, 5, 10, 15, 20, 25, 27, 28].map(n => h('button', { class: `chip${due.value === L.nextOn(n, now) ? ' sel' : ''}`, 'aria-pressed': String(due.value === L.nextOn(n, now)), onClick: () => { due.value = L.nextOn(n, now); paint(); } }, String(n)))); paint(); due.addEventListener('change', paint);
    box = ctx.sheet([h('h2', {}, `${b.icon} ${b.title}`), isPaper ? null : field('Which day of the month?', days), field(isPaper ? 'It ends on' : 'or the exact date', due), field('Amount in SAR (optional)', amount),
      h('details', {}, h('summary', { class: 'small lf-more' }, isPaper ? `Reminder ${b.remind} days before · more` : 'More: repeats, reminder, auto-pay'), h('div', { class: 'grid2' }, field('Repeats', every), field('Remind (days before)', remind)), h('label', { class: 'kt-flag' }, auto, ' Paid automatically'), field('Note', note)), err,
      h('div', { class: 'row wrap sh-foot' }, h('button', { class: 'btn primary grow', onClick: save }, 'Save'))]);
    box.box.classList.add('ch-sheet'); return;
  }
  box = ctx.sheet([h('h2', {}, isNew ? 'New bill or renewal' : b.title), h('div', { class: 'ch-name-row' }, field('Icon', ic), field('Name', t)), h('div', { class: 'grid2' }, field('Kind', kind), field('Repeats', every)),
    h('div', { class: 'grid3' }, field('Amount (SAR)', amount), field('Next due', due), field('Remind (days before)', remind)), h('label', { class: 'kt-flag' }, auto, ' Paid automatically (remind me to check it went through)'), field('Note', note), err,
    !isNew && b.paid?.length ? h('div', { class: 'tiny dim' }, `Paid: ${b.paid.slice(-6).reverse().map(dmy).join(' · ')}`) : null,
    h('div', { class: 'row wrap sh-foot' }, h('button', { class: 'btn primary grow', onClick: save }, 'Save'),
      !isNew ? h('button', { class: 'btn danger', onClick: () => { const before = S(); ctx.update(s => L.deleteBill(s, b.id)); box.close(); ctx.render(); toast(`${b.title} deleted`, '', { action: { label: 'Undo', run: () => ctx.undoTo(before) } }); } }, 'Delete') : null)]);
  box.box.classList.add('ch-sheet');
}
