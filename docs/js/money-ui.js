// Shared money on the screen: Home › The flat. A cost in three presses, who gets how much back, one press when it is even, a message you send yourself.
import { h, toast, keyOf, fromKey, fmtDate, MONTHS } from './util.js';
import { pic, iconPicker } from './art.js';
import { hint } from './hint.js';
import { onHold } from './hold.js';
import { recall, keep } from './keep.js';
import { extraFields } from './extra-ui.js';
import * as CO from './costs.js';
import * as HO from './house.js';
import * as L from './life.js';
import * as HU from './home-ui.js';

let ctx = null; const S = () => ctx.S(), field = (l, ...x) => h('div', { class: 'field' }, h('label', {}, l), ...x);
export function initMoney(c) { ctx = c; }
const folk = (extra = []) => [{ id: 'me', name: 'You' }, ...HO.people(S()), ...extra.filter(id => !CO.here(S(), id)).map(id => ({ id, name: CO.name(S(), id) }))];
/** Chips to pick people. numbered: the order matters (turns). all: one press for everybody. → { el, value() } */
export function whoPicker(cur = [], { numbered = false, all = false, one = false, onChange = () => {} } = {}) {
  let ids = [...cur]; const el = h('div', { class: 'chips ho-turns' }), list = folk(cur);
  const set = (v) => { ids = v; draw(); onChange(ids); };
  const draw = () => el.replaceChildren(...list.map(p => { const on = ids.includes(p.id); return h('button', { type: 'button', class: `chip${on ? ' sel' : ''}`, 'aria-pressed': String(on), onClick: () => set(one ? [p.id] : on ? ids.filter(x => x !== p.id) : numbered ? [...ids, p.id] : list.map(x => x.id).filter(x => x === p.id || ids.includes(x))) }, numbered && on && ids.length > 1 ? `${ids.indexOf(p.id) + 1}. ${p.name}` : p.name); }), all && ids.length < list.length ? h('button', { type: 'button', class: 'chip', onClick: () => set(list.map(p => p.id)) }, 'Everybody') : ''); draw();
  return { el, value: () => ids, set };
}
const amountIn = (v) => h('input', { class: 'inp mo-amt', inputmode: 'decimal', value: v || '', maxlength: 12, placeholder: '0', 'aria-label': 'Amount in SAR' });

// ───────────────────────── a cost
/** x: one to change. preset: {title, icon, supply, buy: a supply that is stocked with it}. */
export function costSheet(x = null, preset = {}) {
  if (!x && !HO.people(S()).length) { const box = ctx.sheet([h('h2', {}, 'Who do you live with?'), h('p', { class: 'small' }, 'A first name for each, and costs can be shared. Only you see them.'), h('button', { class: 'btn primary', onClick: () => { box.close(); HU.personSheet(null); } }, 'Add a flatmate')]); return; }
  if (x?.kind === 'settle') return settleSheet(x);
  const p = { ...preset, ...(x || {}) }, amt = amountIn(x?.amount), title = h('input', { class: 'inp mo-title', value: p.title || '', maxlength: 60, placeholder: 'What was it?', 'aria-label': 'What was it' }); let icon = p.icon || 'coins';
  const ic = h('div'), drawIc = () => { const k = iconPicker('supply', icon); ic.replaceChildren(k.el); ic.value = k.value; }; drawIc();
  const paid = whoPicker([x?.paidBy || 'me'], { one: true }), out = h('div', { class: 'mo-each', 'aria-live': 'polite' }), exact = {}; let uneven = !!x?.exact;
  const who = whoPicker(x ? x.who : folk().map(q => q.id), { all: true, onChange: () => sum() }), parts = h('div', { class: 'mo-parts' });
  const sum = () => { const total = CO.hal(amt.value), ids = who.value(); if (!total || !ids.length) { out.textContent = ids.length ? '' : 'Pick at least one'; parts.replaceChildren(); return; }
    if (!uneven) { parts.replaceChildren(); const sh = Object.values(CO.shares({ id: x?.id || 'x', amount: total / 100, who: ids })); out.textContent = ids.length === 1 ? `All of it for ${ids[0] === 'me' ? 'you' : CO.name(S(), ids[0])}` : `${CO.sar(Math.max(...sh))} SAR each`; return; }
    if (parts.dataset.for !== ids.join() || !parts.children.length) { parts.dataset.for = ids.join(); parts.replaceChildren(...ids.map(id => { const i = h('input', { class: 'inp', inputmode: 'decimal', value: exact[id] ?? x?.exact?.[id] ?? '', 'aria-label': `${CO.name(S(), id)}, SAR`, onInput: () => { exact[id] = i.value; left(); } }); exact[id] ??= i.value; return h('label', { class: 'row' }, h('span', { class: 'grow' }, CO.name(S(), id)), i); })); } left(); };
  const left = () => { const l = CO.hal(amt.value) - who.value().reduce((a, id) => a + CO.hal(exact[id]), 0); out.textContent = l ? `${CO.sar(l)} SAR ${l > 0 ? 'left to share' : 'too much'}` : 'It adds up'; return !l; };
  amt.addEventListener('input', sum); const un = h('button', { type: 'button', class: `chip${uneven ? ' sel' : ''}`, onClick: () => { uneven = !uneven; un.classList.toggle('sel', uneven); sum(); } }, 'Not the same for everybody');
  const usual = x || preset.title ? [] : CO.usual(S()), low = x || preset.title ? [] : HO.supplyList(S()).filter(q => q.shared && !usual.some(u => u.title === q.name)).slice(0, 4), date = h('input', { type: 'date', value: x?.date || keyOf(new Date()) }), note = h('input', { value: x?.note || '', maxlength: 200 }), ex = extraFields(x);
  let buy = preset.buy || ''; const pick = (t, i, sup = '') => { title.value = t; icon = i; buy = sup; drawIc(); };
  const save = () => {
    if (!CO.hal(amt.value)) return amt.focus(); if (!who.value().length) return; if (uneven && !left()) return toast('The parts don’t add up yet'); const id = x?.id || 'k' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    ctx.update(s => { let o = CO.saveCost(s, { ...p, ...(s.costs?.[id] || {}), id, title: title.value, icon: ic.value(), amount: amt.value, paidBy: paid.value()[0], who: who.value(), exact: uneven ? Object.fromEntries(who.value().map(q => [q, exact[q]])) : null, date: date.value, note: note.value, ...ex.value() }); if (buy && !x && o.supplies?.[buy]) o = HO.markBought(o, buy, date.value || keyOf(new Date()), paid.value()[0]); return o; });
    box.close(); ctx.render(); const c = S().costs?.[id]; if (c) toast(`${c.title}: ${CO.sar(CO.hal(c.amount))} SAR`, 'ok', { action: { label: 'Tell the flat', run: () => groupSheet({ cost: c }) } }); };
  const box = ctx.sheet([h('h2', {}, x ? 'Change it' : 'A shared cost'), h('div', { class: 'row mo-top' }, amt, h('b', {}, 'SAR')), title, usual.length || low.length ? h('div', { class: 'chips mo-usual no-swipe' }, usual.map(u => h('button', { type: 'button', class: 'chip', onClick: () => { pick(u.title, u.icon); if (!amt.value) { amt.value = u.amount; sum(); } } }, pic(u.icon, 20), u.title)), low.map(q => h('button', { type: 'button', class: 'chip', onClick: () => pick(q.name, q.icon, q.id) }, pic(q.icon, 20), q.name))) : null,
    field('Who paid?', paid.el), field('Between', who.el), h('div', { class: 'row wrap mo-sum' }, out, un), parts, h('details', { open: x?.note || x?.check || x?.until ? '' : null }, h('summary', { class: 'small lf-more' }, 'Day, picture, note'), field('Day', date), ic, field('Note', note), ex.el),
    h('div', { class: 'row wrap sh-foot' }, h('button', { class: 'btn primary grow', onClick: save }, 'Save'), x ? h('button', { class: 'btn', onClick: () => { box.close(); groupSheet({ cost: x }); } }, 'Tell the flat') : null, x ? h('button', { class: 'btn danger', onClick: () => { box.close(); drop(x); } }, 'Remove') : null)]);
  box.box.classList.add('mm-sheet', 'ch-sheet'); sum(); amt.focus(); amt.addEventListener('keydown', (e) => { if (e.key === 'Enter') save(); });
}
const drop = (x) => { const before = S(); ctx.update(s => CO.removeCost(s, x.id)); ctx.render(); toast(`${x.title} removed`, '', { action: { label: 'Undo', run: () => ctx.undoTo(before) } }); };
function settleSheet(x) { const box = ctx.sheet([h('h2', {}, 'Paid back'), h('p', {}, `${CO.name(S(), x.paidBy)} to ${x.to === 'me' ? 'you' : CO.name(S(), x.to)}: ${CO.sar(CO.hal(x.amount))} SAR, ${fmtDate(fromKey(x.date))}`), h('div', { class: 'row wrap sh-foot' }, h('button', { class: 'btn danger', onClick: () => { box.close(); drop(x); } }, 'Remove it'))]); box.box.classList.add('mm-sheet'); }
/** A shared bill, or one that changes each time, is paid: how much it was this time and who paid, then it is a cost for the ones who share it. */
export function payAsk(b) {
  const shared = b.split?.length > 1, was = (b.amounts || []).slice(-3).map(a => CO.sar(CO.hal(a[1]))).reverse();
  const amt = amountIn(b.amount), paid = whoPicker([b.payer || 'me'], { one: true }), out = h('div', { class: 'mo-each' }), sum = () => { const t = CO.hal(amt.value); out.textContent = t && shared ? `${CO.sar(Math.ceil(t / b.split.length))} SAR each, for ${b.split.length}` : was.length ? `Before: ${was.join(', ')} SAR` : ''; }; amt.addEventListener('input', sum); sum();
  const go = () => { if (!CO.hal(amt.value)) return amt.focus(); const before = S(), who = paid.value()[0], now = new Date(), id = 'k' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), a = CO.hal(amt.value) / 100;
    ctx.update(s => { let o = L.payBill(L.updateBill(s, b.id, { amount: a, payer: who }), b.id, now); return !shared ? o : CO.saveCost(o, { id, title: b.title, icon: b.icon, amount: a, paidBy: who, who: b.split, bill: b.id }); }); box.close(); ctx.render(); ctx.cheer?.();
    toast(`${b.title}: ${CO.sar(CO.hal(a))} SAR paid${shared ? ' and shared' : ''}`, 'ok', { action: { label: 'Undo', run: () => ctx.undoTo(before) } }); };
  const box = ctx.sheet([h('div', { class: 'row pc-h' }, pic(b.icon, 40), h('h2', { class: 'grow' }, b.title)), h('div', { class: 'row mo-top' }, amt, h('b', {}, 'SAR')), shared ? field('Who paid?', paid.el) : null, L.behind(b) >= 2 ? h('div', { class: 'small muted' }, `For the one due ${fmtDate(fromKey(b.due))}. ${L.behind(b)} are waiting.`) : null, out, h('div', { class: 'row wrap sh-foot' }, h('button', { class: 'btn primary grow', onClick: go }, 'Paid ✓'))]); box.box.classList.add('mm-sheet', 'ch-sheet');
}

// ───────────────────────── a message for the flat's group
export function groupSheet({ cost = null } = {}) {
  let lang = recall('money.lang', 'en', v => ['en', 'ar'].includes(v)), what = cost ? 'cost' : 'stand'; const area = h('textarea', { rows: 8, class: 'mm-ar', 'aria-label': 'The message' }), tabs = h('div', { class: 'chips' }), langs = h('div', { class: 'chips' });
  const kinds = [cost ? ['cost', cost.title] : null, ['stand', 'Where we stand'], ['month', 'This month'], HO.rotaText(S()) ? ['rota', 'Chores this week'] : null].filter(Boolean);
  const draw = () => { const ar = lang === 'ar' && what !== 'rota'; area.dir = ar ? 'rtl' : 'ltr'; area.lang = ar ? 'ar' : 'en'; area.value = what === 'cost' ? CO.costText(S(), cost, lang) : what === 'month' ? CO.listText(S(), CO.monthStart(), lang) : what === 'rota' ? HO.rotaText(S()) : CO.standText(S(), lang);
    tabs.replaceChildren(...kinds.map(([k, l]) => h('button', { type: 'button', class: `chip${what === k ? ' sel' : ''}`, onClick: () => { what = k; draw(); } }, l))); langs.replaceChildren(...[['en', 'English'], ['ar', 'العربية']].map(([k, l]) => h('button', { type: 'button', class: `chip${lang === k ? ' sel' : ''}`, onClick: () => { lang = keep('money.lang', k); draw(); } }, l))); }; draw();
  const box = ctx.sheet([h('h2', {}, 'For the flat’s group'), h('div', { class: 'small muted' }, 'Change what you like. You send it yourself.'), tabs, area, langs, h('div', { class: 'row wrap sh-foot' }, h('button', { class: 'btn primary grow', onClick: async () => { try { await navigator.clipboard.writeText(area.value); toast('Copied', 'ok'); } catch { area.select(); toast('Hold the text and copy it'); } } }, 'Copy'), h('a', { class: 'btn', target: '_blank', rel: 'noopener', href: '#', onClick: (e) => { e.currentTarget.href = `https://wa.me/?text=${encodeURIComponent(area.value)}`; } }, 'WhatsApp'))]);
  box.box.classList.add('mm-sheet');
}

// ───────────────────────── Home › The flat
export function moneyCards() {
  const s = S(), now = new Date(), t = CO.transfers(s), list = CO.costList(s), m = CO.spentSince(s, CO.monthStart(now)), all = recall('money.all', false);
  const even = (x) => { const before = S(); ctx.update(st => CO.settle(st, x)); ctx.render(); if (!CO.transfers(S()).length) ctx.cheer?.(); toast(`${CO.transferText(before, x)}: done`, 'ok', { action: { label: 'Undo', run: () => ctx.undoTo(before) } }); };
  const out = [h('div', { class: 'card mo-card', 'data-fold': 'flat.money', 'data-note': t.length ? `${t.length} to even out` : list.length ? 'even' : '' }, h('div', { class: 'row' }, h('div', { class: 'title grow' }, 'Shared money', hint('About shared money', ['Put in what somebody paid and for whom. Broom keeps the sums and finds the fewest payments that make it even.', 'Nothing is sent and nobody is asked: “Tell the flat” gives you a message for your group.', 'A bill can be shared too: open it and pick between whom.']))),
    t.length ? t.map(x => h('div', { class: `row mo-line${x.from === 'me' || x.to === 'me' ? '' : ' far'}` }, pic(x.to === 'me' ? 'coins' : x.from === 'me' ? 'handshake' : 'people', 28), h('span', { class: 'grow' }, CO.transferText(s, x)), h('button', { class: 'btn sm primary ch-tick', 'aria-label': `${CO.transferText(s, x)}: done`, onClick: () => even(x) }, '✓'))) : h('div', { class: 'small muted' }, list.length ? 'Everybody is even.' : 'Who paid for the gas, the soap, the water? Put it in and Broom keeps the sums.'),
    m.n ? h('div', { class: 'small muted mo-month' }, `${MONTHS[now.getMonth()]}: ${CO.sar(m.all)} SAR together, ${CO.sar(m.mine)} of it yours`) : null,
    h('div', { class: 'row wrap', style: { marginTop: '10px' } }, h('button', { class: 'btn primary grow', onClick: () => costSheet(null) }, 'Add a cost'), list.length ? h('button', { class: 'btn', onClick: () => groupSheet() }, 'Tell the flat') : null))];
  if (list.length) out.push(h('div', { class: 'card', 'data-fold': 'flat.costs', 'data-note': `${list.length}` }, h('div', { class: 'title' }, 'What was paid'), (all ? list.slice(0, 200) : list.slice(0, 6)).map(costRow), list.length > 6 ? h('button', { class: 'btn sm ghost', onClick: () => { keep('money.all', !all); ctx.render(); } }, all ? 'Fewer' : `All ${list.length}`) : null));
  return out;
}
function costRow(x) {
  const s = S(), sett = x.kind === 'settle', n = x.who?.length || 0, all = n === folk().length, el = h('div', { class: 'row mm-row', 'data-cost': x.id }, h('button', { class: 'ch-open', onClick: () => costSheet(x) }, pic(x.icon, 28), h('span', { class: 'grow ch-main' }, h('b', { class: 'name' }, sett ? `${CO.name(s, x.paidBy)} to ${x.to === 'me' ? 'you' : CO.name(s, x.to)}` : x.title), h('span', { class: 'ch-status dim' }, [fmtDate(fromKey(x.date)).slice(0, 5), sett ? 'paid back' : `${CO.name(s, x.paidBy)} paid`, sett ? '' : all ? 'for everybody' : n === 1 ? `for ${x.who[0] === 'me' ? 'you' : CO.name(s, x.who[0])}` : `for ${n}`, x.check ? 'to check' : ''].filter(Boolean).join(' · ')))), h('b', { class: 'mo-num' }, CO.sar(CO.hal(x.amount))));
  onHold(el, () => costSheet(x)); return el;
}
