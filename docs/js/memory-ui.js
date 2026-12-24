// The flat's memory on the screen: Home › Things, "Something's wrong", repairs and visits, people to call, and the card on Today.
// Emergencies come first and say what to do before anything is written down. Nothing is ever sent from here: a message opens for you to send.
import { h, toast, keyOf, fromKey, addDays, fmtDate, fmtMin, DAY_SHORT, telLink } from './util.js';
import { pic, iconPicker } from './art.js';
import { hint } from './hint.js';
import { onHold, onSwipe } from './hold.js';
import { menuSheet } from './menu.js';
import { about } from './feedback.js';
import { recall, keep } from './keep.js';
import * as M from './memory.js';
import * as T from './trouble.js';
import * as RM from './rooms.js';
import * as HO from './house.js';
import * as D from './day.js';
import * as CAL from './chores-cal.js';
import { addMonths } from './life.js';
import { extraFields } from './extra-ui.js';
import { dayWord } from './home-ui.js';

let ctx = null; const S = () => ctx.S(), plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`, dmy = (k) => k ? fmtDate(fromKey(k)) : '';
export function initMemory(c) { ctx = c; }
const field = (label, ...x) => h('div', { class: 'field' }, h('label', {}, label), ...x);
const undoable = (fn, words, after = null) => { const before = S(); ctx.update(fn); ctx.render(); toast(words, 'ok', { action: { label: 'Undo', run: () => { ctx.undoTo(before); after?.(); redraw?.(); } } }); };
/** Undo brought a visit back whose event is already gone: it goes into the calendar again. */
async function visitAgain(id) { const r = S().repairs?.[id]; if (!r?.when || r.when.date < keyOf(new Date())) return; const w = r.when, res = await CAL.placeVisit({ id, title: `${r.title}: technician` }, { key: w.date, start: w.start, end: w.start + w.mins }); keepVisit(id, w, res.next); }
/** The event is made after a wait: only if that visit is still the plan. Else the event goes again. */
function keepVisit(id, w, next) { const c = S().repairs?.[id]; if (c && c.status !== 'done' && c.when && c.when.date === w.date && c.when.start === w.start) { ctx.update(s => M.patch(s, 'repairs', id, { when: next })); ctx.render(); redraw?.(); return true; } CAL.remove(next); return false; }
function removeWith(coll, x, words) { const when = x.when, { gone } = M.removeAll(S(), coll, x.id); if (when) CAL.remove(when); undoable(s => M.removeAll(s, coll, x.id).s, words, when ? () => visitAgain(x.id) : null); for (const p of gone) ctx.binPhoto(p); }
let redraw = null;   // the sheet that is open draws itself again after a change
/** A sheet that draws itself again: body() → nodes. */
function live(cls, body) {
  const box = ctx.sheet([]); box.box.classList.add(...cls.split(' '));
  const draw = () => { if (!box.box.isConnected) return; const y = box.box.scrollTop, kids = body(box); if (!kids) return box.close(); box.box.querySelectorAll(':scope > :not(.handle):not(.sheet-x)').forEach(n => n.remove()); box.box.append(...kids.flat(Infinity).filter(Boolean)); box.box.scrollTop = y; };
  redraw = draw; draw(); return { ...box, draw };
}
const roomName = (id) => RM.roomOf(S(), id)?.name || '';
const roomSelect = (cur) => h('select', { 'aria-label': 'Room' }, h('option', { value: '', selected: !cur }, 'No room'), RM.rooms(S()).map(r => h('option', { value: r.id, selected: cur === r.id }, r.name)));
const foot = (...x) => h('div', { class: 'row wrap sh-foot' }, ...x);
/** "To check" on anything: what is uncertain, and one press when it is settled. */
export const checkChip = (coll, x) => x.check ? h('button', { class: 'chip mm-check', title: 'Press when you have checked it', onClick: (e) => { e.stopPropagation(); undoable(s => ({ ...s, [coll]: { ...s[coll], [x.id]: (() => { const { check, ...r } = s[coll][x.id]; void check; return { ...r, at: Date.now() }; })() } }), 'Checked'); redraw?.(); } }, pic('question', 18), `To check: ${x.check}`) : null;

// ───────────────────────── photos
function photoStrip(ref, kind = 'thing') {
  const list = M.photosOf(S(), ref);
  return h('div', { class: 'mm-photos no-swipe' }, list.map(p => { const img = h('img', { alt: p.note || 'Photo', loading: 'lazy' }); ctx.photoUrl(p).then(u => { if (u) img.src = u; else img.replaceWith(h('span', { class: 'tiny dim' }, 'on another device')); }).catch(() => {}); return h('button', { class: 'mm-ph', 'aria-label': `Photo of ${dmy(p.date)}`, onClick: () => photoSheet(p) }, img); }),
    h('button', { class: 'mm-ph add', onClick: async () => { const rec = await ctx.takePhoto(ref, kind); if (rec) redraw?.(); } }, pic('camera', 26), h('span', {}, 'Photo')));
}
function photoSheet(p) {
  const img = h('img', { class: 'mm-big', alt: p.note || 'Photo' }), back = redraw; ctx.photoUrl(p).then(u => { img.src = u; });
  const box = ctx.sheet([h('h2', {}, dmy(p.date)), img, foot(h('button', { class: 'btn danger', onClick: () => { box.close(); redraw = back; const now = S().photos?.[p.id] || p; undoable(s => M.remove(s, 'photos', p.id), 'Photo removed'); ctx.binPhoto(now); back?.(); } }, 'Remove it'))]); box.box.classList.add('mm-sheet');
}

// ───────────────────────── a thing
const soonest = (t, now) => t.care.map(c => ({ c, st: M.careState(c, now) })).filter(x => x.st.days != null).sort((a, b) => a.st.days - b.st.days)[0];
function subOf(t, now = new Date()) {
  if (t.stop) return { cls: 'late', text: `Out of use: ${t.stop.why}` }; const o = M.repairsOf(S(), t.id).find(r => r.status !== 'done'); if (o) return { cls: 'due', text: o.title };
  const n = soonest(t, now); if (n && n.st.days <= 7) return { cls: n.st.days <= 0 ? 'due' : 'ok', text: `${n.c.title}: ${n.st.text.toLowerCase()}` };
  return { cls: 'dim', text: [t.where, t.warranty && t.warranty >= keyOf(now) ? `warranty to ${dmy(t.warranty)}` : '', n ? `next: ${n.c.title.toLowerCase()}, ${n.st.text.toLowerCase()}` : '', [t.brand, t.model].filter(Boolean).join(' ')].filter(Boolean).slice(0, 2).join(' · ') || roomName(M.roomFor(S(), t)) };
}
export function thingRow(t) {
  const st = subOf(t), el = h('div', { class: `row mm-row${t.stop ? ' stop' : ''}`, 'data-thing': t.id }, h('button', { class: 'ch-open', onClick: () => thingSheet(t.id) }, pic(t.icon, 32), h('span', { class: 'grow ch-main' }, h('b', { class: 'name' }, t.name), h('span', { class: `ch-status ${st.cls}` }, st.text))));
  onHold(el, () => thingMenu(t)); return el;
}
function thingMenu(t) {
  menuSheet({ icon: t.icon, title: t.name, sub: subOf(t).text }, [{ icon: 'wrench', label: 'It’s broken', run: () => troubleSheet(t) }, { icon: 'camera', label: 'Photo', run: async () => { await ctx.takePhoto(`thing:${t.id}`, 'thing'); ctx.render(); } }, { icon: 'pen', label: 'Change it', run: () => thingEdit(t) }], [
    { icon: 'open', label: 'Open it', run: () => thingSheet(t.id) }, about({ kind: 'thing', id: t.id, title: t.name }, 'note'), { icon: 'bin', label: 'Remove it', run: () => removeWith('things', t, `${t.name} removed`) }]);
}
function careRow(t, c, now) {
  const st = M.careState(c, now), el = h('div', { class: 'mm-care' }, h('div', { class: 'row' }, h('div', { class: 'grow' }, h('b', {}, c.title), c.how ? hint(c.title, c.how) : null, h('div', { class: `ch-status ${st.cls === 'ask' ? 'dim' : st.cls}` }, st.cls === 'ask' ? 'No date yet' : st.text, h('span', { class: 'dim' }, ` · every ${every(c.every)}${c.who === 'pro' ? ' · a professional' : c.who === 'home' ? ' · the building' : ''}`))),
    h('button', { class: 'btn primary ch-tick', 'aria-label': `${c.title}: done today`, onClick: () => { undoable(s => M.careDone(s, t.id, c.id), `${c.title}: done`); redraw?.(); } }, '✓')),
    st.cls === 'ask' ? h('div', { class: 'ch-ask' }, h('span', { class: 'tiny dim' }, 'Last time?'), [[30, 'A month ago'], [182, 'Half a year ago'], [365, 'A year ago']].map(([d, l]) => h('button', { class: 'chip', onClick: () => { ctx.update(s => M.careDone(s, t.id, c.id, keyOf(addDays(now, -d)))); redraw?.(); ctx.render(); } }, l)), h('button', { class: 'chip', onClick: () => { ctx.update(s => M.careLater(s, t.id, c.id, keyOf(addDays(now, 7)))); redraw?.(); ctx.render(); } }, 'No idea')) : null);
  onSwipe(el, { right: () => { undoable(s => M.careDone(s, t.id, c.id), `${c.title}: done`); redraw?.(); }, left: () => careLater(t, c) }); return el;
}
const every = (d) => d % 365 === 0 ? (d === 365 ? 'year' : `${d / 365} years`) : d >= 60 ? `${Math.round(d / 30.4)} months` : d === 30 ? 'month' : d === 7 ? 'week' : d % 7 === 0 ? `${d / 7} weeks` : `${d} days`;
function careLater(t, c) { const now = new Date(), off = ctx.nextOff?.(now); menuSheet({ icon: t.icon, title: 'Not now', sub: c.title }, [], [[addDays(now, 1), 'Tomorrow'], ...(off ? [[off, `Your next day off, ${dayWord(off, now)}`]] : []), [addDays(now, 7), 'In a week'], [addDays(now, 30), 'In a month']].map(([d, l]) => ({ icon: 'calendar', label: l, run: () => undoable(s => M.careLater(s, t.id, c.id, keyOf(d)), `${c.title} waits`) }))); }
const fact = (k, v) => v ? [h('b', {}, k), h('span', {}, v)] : [];
export function thingSheet(id) {
  live('mm-sheet', () => {
    const s = S(), t = M.thing(s, id); if (!t) return null; const now = new Date(), reps = M.repairsOf(s, id), left = t.warranty ? Math.round((fromKey(t.warranty) - fromKey(keyOf(now))) / 864e5) : null;
    return [h('div', { class: 'row pc-h' }, pic(t.icon, 44), h('div', { class: 'grow' }, h('h2', {}, t.name), h('div', { class: 'small muted' }, [roomName(M.roomFor(s, t)), t.until ? `until ${dmy(t.until)}` : ''].filter(Boolean).join(' · ')))),
      t.stop ? h('div', { class: 'mm-stop' }, h('b', {}, 'Out of use'), h('div', {}, `${t.stop.why}, since ${dmy(t.stop.at)}. Nobody uses it until a professional has checked it.`), h('button', { class: 'btn', onClick: () => safeSheet(t) }, 'A professional checked it')) : null,
      checkChip('things', t), t.care.length ? h('div', { class: 'mm-cares' }, t.care.map(c => careRow(t, c, now))) : null,
      h('div', { class: 'kv mm-kv' }, ...fact('Where', t.where), ...fact('Make', [t.brand, t.model].filter(Boolean).join(' ')), ...fact('Serial', t.serial), ...fact('Bought', [dmy(t.bought), t.shop, t.price ? `${t.price} SAR` : ''].filter(Boolean).join(' · ')), ...fact('Warranty', t.warranty ? `${dmy(t.warranty)}${left < 0 ? ' (over)' : left < 60 ? ` (${plural(left, 'day')} left)` : ''}` : ''), ...fact('Note', t.note)),
      photoStrip(`thing:${id}`), reps.length ? h('div', { class: 'mm-hist' }, h('div', { class: 'title' }, 'What happened to it'), reps.map(r => repairRow(r, { bare: true }))) : null,
      foot(h('button', { class: 'btn primary grow', onClick: () => { closeTop(); troubleSheet(t); } }, 'Something’s wrong'), h('button', { class: 'btn', onClick: () => { closeTop(); thingEdit(t); } }, 'Change it'))];
  });
}
const closeTop = () => { [...document.querySelectorAll('.sheet-bg')].pop()?.remove(); redraw = null; };
/** Only this brings a dangerous thing back: who looked at it, and when. */
function safeSheet(t) {
  const by = h('input', { list: 'mmPros', maxlength: 60, placeholder: 'who' }), date = h('input', { type: 'date', value: keyOf(new Date()), max: keyOf(new Date()) }), back = redraw;
  const box = ctx.sheet([h('h2', {}, 'Is it safe again?'), h('p', { class: 'small' }, 'Only when a qualified person has found the cause, fixed it and said it can be used.'), h('datalist', { id: 'mmPros' }, M.pros(S()).map(p => h('option', { value: p.name }))), field('Who checked it', by), field('When', date),
    foot(h('button', { class: 'btn primary grow', onClick: () => { const who = by.value.trim(); if (!who) return by.focus(); box.close(); redraw = back; undoable(s => { let o = M.backInUse(s, t.id, date.value || keyOf(new Date())); for (const r of M.repairsOf(o, t.id)) if (r.danger && !r.by) o = M.patch(o, 'repairs', r.id, { by: who }); return o; }, `${t.name} is back in use`); back?.(); } }, 'Yes, it is checked'))]); box.box.classList.add('mm-sheet');
}
export function thingEdit(t = null, { kind = 'other', room = '' } = {}) {
  const isNew = !t?.id, k0 = t?.kind || kind, K = M.kindOf(k0), inp = (v, a = {}) => h('input', { value: v || '', maxlength: 60, ...a }), name = inp(t?.name || (isNew && k0 !== 'other' && k0 !== 'box' ? K.name : ''), { placeholder: k0 === 'box' ? 'e.g. Drill' : 'e.g. AC in my room', maxlength: 50 });
  const rm = roomSelect(t ? M.roomFor(S(), t) : room || M.roomFor(S(), { kind: k0 })), where = inp(t?.where, { placeholder: 'e.g. top of the wardrobe', maxlength: 120 }), brand = inp(t?.brand, { maxlength: 40 }), model = inp(t?.model), serial = inp(t?.serial), bought = inp(t?.bought, { type: 'date' }), warranty = inp(t?.warranty, { type: 'date' }), shop = inp(t?.shop), price = inp(t?.price || '', { type: 'number', min: 0, step: 'any', inputmode: 'decimal' }), note = h('textarea', { rows: 2, maxlength: 600, value: t?.note || '' }), ic = iconPicker('thing', t?.icon || K.icon), ex = extraFields(t);
  let care = (t ? t.care : M.carePlan(k0)).map(c => ({ ...c })); const careBox = h('div', { class: 'mm-cedit' });
  const drawCare = () => careBox.replaceChildren(...care.map((c, i) => h('div', { class: 'row' }, h('input', { class: 'inp grow', value: c.title, maxlength: 60, 'aria-label': 'What', onInput: (e) => { c.title = e.target.value; } }), h('input', { class: 'inp mm-days', type: 'number', min: 1, max: 7300, value: c.every, inputmode: 'numeric', 'aria-label': 'Every how many days', onInput: (e) => { c.every = e.target.value; } }), h('span', { class: 'tiny dim' }, 'days'), h('button', { class: 'btn sm ghost', type: 'button', 'aria-label': `Remove ${c.title}`, onClick: () => { care.splice(i, 1); drawCare(); } }, '✕'))), h('button', { class: 'btn sm', type: 'button', onClick: () => { care.push({ id: '', title: '', every: 90, last: '', how: '', who: '' }); drawCare(); careBox.querySelectorAll('.inp.grow')[care.length - 1]?.focus(); } }, 'Add a check')); drawCare();
  const w = h('div', { class: 'chips' }, [[12, '1 year'], [24, '2 years'], [36, '3 years']].map(([m, l]) => h('button', { type: 'button', class: 'chip', onClick: () => { const d = fromKey(bought.value || keyOf(new Date())); d.setMonth(d.getMonth() + m); warranty.value = keyOf(d); } }, l)));
  const save = () => { if (!name.value.trim()) return name.focus(); const id = t?.id || 't' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); ctx.update(s => M.editThing(s, id, { kind: k0, name: name.value, icon: ic.value(), room: rm.value, where: where.value, brand: brand.value, model: model.value, serial: serial.value, bought: bought.value, warranty: warranty.value, shop: shop.value, price: price.value, note: note.value, care, ...ex.value() })); box.close(); ctx.render(); toast(`${name.value.trim()} is in the flat’s memory`, 'ok'); if (isNew) thingSheet(id); };
  const box = ctx.sheet([h('h2', {}, isNew ? 'A new thing' : 'Change it'), field('Name', name), h('div', { class: 'grid2' }, field('Room', rm), field('Where it is', where)), h('details', { open: isNew ? null : '' }, h('summary', { class: 'small lf-more' }, 'Bought, warranty, model'), h('div', { class: 'grid2' }, field('Bought on', bought), field('Warranty ends', warranty)), w, h('div', { class: 'grid2' }, field('Make', brand), field('Model', model)), h('div', { class: 'grid3' }, field('Serial', serial), field('Shop', shop), field('Price (SAR)', price))),
    care.length || !isNew ? h('details', { open: isNew ? null : '' }, h('summary', { class: 'small lf-more' }, care.length ? `Checks: ${care.map(c => c.title.toLowerCase()).slice(0, 2).join(', ')}` : 'Checks'), careBox) : null, h('details', {}, h('summary', { class: 'small lf-more' }, 'Picture, note, temporary'), ic.el, field('Note', note), ex.el),
    foot(h('button', { class: 'btn primary grow', onClick: save }, 'Save'), isNew ? null : h('button', { class: 'btn danger', onClick: () => { box.close(); removeWith('things', t, `${t.name} removed`); } }, 'Remove'))]);
  box.box.classList.add('mm-sheet', 'ch-sheet'); if (isNew && !name.value) name.focus();
}
/** What kind of thing is it? */
export function pickKind({ room = '' } = {}) {
  const box = ctx.sheet([h('h2', {}, 'What is it?'), h('div', { class: 'mm-kinds' }, Object.entries(M.KINDS).map(([k, x]) => h('button', { class: 'mn-tile', onClick: () => { box.close(); thingEdit(null, { kind: k, room }); } }, pic(x.icon, 34), h('b', {}, x.name))))]); box.box.classList.add('mm-sheet');
}

// ───────────────────────── something's wrong
const callButton = (k) => { const c = T.CALL[k]; return h('a', { class: `btn mm-call${k === 'sos' ? ' sos' : ''}`, href: `tel:${c[0]}` }, pic('phone', 22), h('b', {}, c[0]), h('span', {}, c[1])); };
export function troubleSheet(thing = null) {
  const kind = thing?.kind, fit = (p) => kind && p.things.includes(kind), ems = [...T.EMERGENCIES].sort((a, b) => (fit(b) ? 1 : 0) - (fit(a) ? 1 : 0)), rest = [...T.PROBLEMS].sort((a, b) => (fit(b) ? 1 : 0) - (fit(a) ? 1 : 0)), shown = kind && rest.some(fit) ? rest.filter(p => fit(p) || p.id === 'other') : rest;
  const box = ctx.sheet([h('h2', {}, thing ? `${thing.name}: what’s wrong?` : 'What’s wrong?'), h('div', { class: 'mm-em' }, h('div', { class: 'mm-emh' }, 'Now, before anything else'), ems.map(p => h('button', { class: 'mm-emb', onClick: () => { box.close(); problemSheet(p.id, thing); } }, pic(p.icon, 28), h('span', { class: 'grow' }, h('b', {}, p.title), p.sub ? h('small', {}, p.sub) : null)))),
    h('div', { class: 'mn-rows' }, shown.map(p => h('button', { class: 'mn-row', onClick: () => { box.close(); problemSheet(p.id, thing); } }, pic(p.icon, 28), h('b', { class: 'grow' }, p.title))))]); box.box.classList.add('mm-sheet');
}
export function problemSheet(pid, thing = null) {
  const p = T.byId(pid), s = S(), danger = T.EMERGENCIES.some(x => x.id === pid), cands = thing ? [thing] : M.things(s).filter(t => p.things.includes(t.kind)); let pick = thing?.id || (cands.length === 1 ? cands[0].id : '');
  const own = h('input', { maxlength: 80, placeholder: 'e.g. The shelf came off the wall', 'aria-label': 'What is it' }), which = h('div', { class: 'chips' }), draw = () => which.replaceChildren(...cands.map(t => h('button', { type: 'button', class: `chip${pick === t.id ? ' sel' : ''}`, 'aria-pressed': String(pick === t.id), onClick: () => { pick = pick === t.id ? '' : t.id; draw(); } }, pic(t.icon, 20), t.name))); draw();
  const title = () => pid === 'other' ? own.value.trim() || 'Something is broken' : p.title;
  const log = () => { let id = 'r' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); const before = S(); ctx.update(x => M.report(x, { id, title: title(), type: pid, thing: pick, icon: p.icon, danger, room: pick ? '' : (RM.rooms(x).find(r => r.kind === p.room) || {}).id || '' })); box.close(); ctx.render(); toast(danger ? 'Noted. It is out of use until a professional has checked it' : 'It is in the flat’s memory', 'ok', { action: { label: 'Undo', run: () => { closeTop(); ctx.undoTo(before); } } }); repairSheet(id); };
  const box = ctx.sheet([h('div', { class: 'row pc-h' }, pic(p.icon, 40), h('h2', { class: 'grow' }, p.title)), danger ? h('div', { class: 'mm-calls' }, p.call.map(callButton)) : null, pid === 'other' ? field('What is it?', own) : null, p.now.length ? h('ol', { class: 'mm-steps' }, p.now.map(x => h('li', {}, x))) : null, !danger && p.call ? h('div', { class: 'mm-calls' }, p.call.map(callButton)) : null,
    cands.length && !thing ? h('div', {}, h('div', { class: 'small muted' }, 'Which one?'), which) : null,
    foot(pid === 'fire' || pid === 'fumes' ? null : h('button', { class: 'btn primary grow', onClick: log }, danger ? 'Mark it out of use' : 'Keep it on the list'), p.ar ? h('button', { class: 'btn', onClick: () => messageSheet({ p, thing: s.things?.[pick] || thing }) }, 'Write to a technician') : null)]);
  box.box.classList.add('mm-sheet', ...(danger ? ['mm-danger'] : []));
}
/** Times when you are home: free stretches between 9:00 and 21:00 around your shifts and calendar. */
export function homeTimes({ days = 10, count = 5, mins = 120, now = new Date() } = {}) {
  const out = []; for (let i = 0; i < days && out.length < count; i++) { const d = addDays(new Date(now.getFullYear(), now.getMonth(), now.getDate()), i); let w = D.meState(S(), d, ctx.busyOf?.(d) || []).windows.map(([a, b]) => [Math.max(a, 540, i ? 0 : Math.ceil((now.getHours() * 60 + now.getMinutes() + 60) / 30) * 30), Math.min(b, 1260)]).filter(([a, b]) => b - a >= mins); w = w.sort((a, b) => (b[1] - b[0]) - (a[1] - a[0])).slice(0, 1); for (const [a, b] of w) out.push({ date: d, key: keyOf(d), start: a, end: Math.min(b, a + 240) }); }
  return out;
}
export function messageSheet({ p = null, repair = null, thing = null }) {
  p ||= T.byId(repair?.type) || T.byId('other'); thing ||= S().things?.[repair?.thing] || null; let times = recall('mm.times', true); const slots = homeTimes({ count: 3 }), pros = M.pros(S()).filter(x => x.phone).sort((a, b) => (b.trade === p.trade ? 1 : 0) - (a.trade === p.trade ? 1 : 0));
  const area = h('textarea', { rows: 8, dir: 'rtl', lang: 'ar', class: 'mm-ar', 'aria-label': 'The message' }), fill = () => { area.value = T.message(p, { thing, slots: times ? slots : [] }); }; fill();
  const sw = h('button', { type: 'button', class: `chip${times ? ' sel' : ''}`, onClick: () => { times = keep('mm.times', !times); sw.classList.toggle('sel', times); fill(); } }, 'With my free times');
  const box = ctx.sheet([h('h2', { class: 'hinted' }, h('span', {}, 'For the technician'), hint('What it says', [p.en, times && slots.length ? 'Then your free times.' : ''].filter(Boolean))), h('div', { class: 'small muted' }, 'Change what you like. You send it yourself.'), area, h('div', { class: 'chips' }, slots.length ? sw : null, h('button', { type: 'button', class: 'chip', onClick: () => wordsSheet() }, 'Words')),
    pros.length ? h('div', { class: 'mn-rows' }, pros.slice(0, 4).map(x => h('a', { class: 'mn-row', target: '_blank', rel: 'noopener', href: '#', onClick: (e) => { e.currentTarget.href = `${telLink(x.phone).wa}?text=${encodeURIComponent(area.value)}`; } }, pic('chat', 26), h('span', { class: 'grow' }, h('b', {}, `WhatsApp to ${x.name}`), x.trade ? h('small', {}, x.trade) : null)))) : null,
    foot(h('button', { class: 'btn primary grow', onClick: async () => { try { await navigator.clipboard.writeText(area.value); toast('Copied', 'ok'); } catch { area.select(); toast('Hold the text and copy it'); } } }, 'Copy'), h('a', { class: 'btn', target: '_blank', rel: 'noopener', href: '#', onClick: (e) => { e.currentTarget.href = `https://wa.me/?text=${encodeURIComponent(area.value)}`; } }, 'WhatsApp'))]);
  box.box.classList.add('mm-sheet');
}
function wordsSheet() { const box = ctx.sheet([h('h2', {}, 'Words for the technician'), h('div', { class: 'mm-words' }, T.WORDS.map(([ar, en]) => h('div', {}, h('b', { dir: 'rtl', lang: 'ar' }, ar), h('span', {}, en))))]); box.box.classList.add('mm-sheet'); }

// ───────────────────────── repairs and visits
const visitText = (w, now = new Date()) => `${dayWord(fromKey(w.date), now)} ${fmtMin(w.start)}–${fmtMin(w.start + w.mins)}`;
const cap = (x) => x.charAt(0).toUpperCase() + x.slice(1);
function repairLine(r) { const now = new Date(); return r.status === 'done' ? { cls: 'dim', text: [dmy(r.fixedAt || r.date), r.by, r.cost ? `${r.cost} SAR` : ''].filter(Boolean).join(' · ') } : r.when && r.when.date >= keyOf(now) ? { cls: 'plan', text: `Visit ${visitText(r.when, now)}` } : r.danger && r.fixedAt ? { cls: 'due', text: 'Worked on, waits for a professional’s word' } : { cls: r.danger ? 'late' : 'due', text: r.status === 'unsure' ? 'Fixed? Not sure' : `Since ${dayWord(fromKey(r.date), now)}${r.when ? ', the visit day has passed' : ''}` }; }
export function repairRow(r, { bare = false } = {}) {
  const st = repairLine(r), el = h('div', { class: 'row mm-row', 'data-repair': r.id }, h('button', { class: 'ch-open', onClick: () => repairSheet(r.id) }, pic(r.icon, 30), h('span', { class: 'grow ch-main' }, h('b', { class: 'name' }, r.title, !bare && S().things?.[r.thing] ? h('span', { class: 'dim' }, ` · ${S().things[r.thing].name}`) : null), h('span', { class: `ch-status ${st.cls}` }, st.text))));
  onHold(el, () => repairSheet(r.id)); return el;
}
export function repairSheet(id) {
  live('mm-sheet', () => {
    const s = S(), r = s.repairs?.[id]; if (!r) return null; const st = repairLine(r), t = M.thing(s, r.thing), open = r.status !== 'done', p = T.byId(r.type), pro = M.pros(s).filter(x => x.phone && (!p?.trade || x.trade === p.trade || x.name === r.by));
    return [h('div', { class: 'row pc-h' }, pic(r.icon, 44), h('div', { class: 'grow' }, h('h2', {}, r.title), h('div', { class: `ch-status ${st.cls}` }, st.text))), checkChip('repairs', r),
      r.danger && open ? h('div', { class: 'mm-stop' }, h('b', {}, 'Out of use'), h('div', {}, 'Nobody uses it until a professional has checked it.'), p ? h('button', { class: 'btn', onClick: () => problemSheet(p.id, t) }, 'What to do now') : null) : null,
      h('div', { class: 'kv mm-kv' }, ...fact('Thing', t?.name), ...fact('Since', dmy(r.date)), ...fact('By', r.by), ...fact('Cost', r.cost ? `${r.cost} SAR${r.paidBy ? `, paid by ${HO.nameOf(s, r.paidBy) || r.paidBy}` : ''}` : ''), ...fact('Warranty', dmy(r.warranty)), ...fact('Note', r.note)), photoStrip(`repair:${id}`, 'repair'),
      open ? h('div', { class: 'mn-rows' }, h('button', { class: 'mn-row', onClick: () => visitSheet(r) }, pic('calendar', 26), h('span', { class: 'grow' }, h('b', {}, r.when ? 'Move the visit' : 'Find a time for the visit'), h('small', {}, r.when ? visitText(r.when) : 'when you are home, on your calendar'))), h('button', { class: 'mn-row', onClick: () => messageSheet({ repair: r }) }, pic('chat', 26), h('span', { class: 'grow' }, h('b', {}, 'Write to a technician'), h('small', {}, 'in Arabic, you send it'))), pro.map(x => h('a', { class: 'mn-row', href: telLink(x.phone).tel }, pic('phone', 26), h('span', { class: 'grow' }, h('b', {}, `Call ${x.name}`), h('small', {}, [x.trade, x.phone].filter(Boolean).join(' · ')))))) : null,
      foot(open ? h('button', { class: 'btn primary grow', onClick: () => fixedSheet(r) }, 'It’s fixed') : h('button', { class: 'btn', onClick: () => undoable(x => M.reopen(x, id), r.danger ? 'Open again, and out of use' : 'Open again') }, 'It broke again'), h('button', { class: 'btn', onClick: () => repairEdit(r) }, 'Change it'))];
  });
}
function visitSheet(r) {
  const back = redraw, now = new Date(), slots = homeTimes({ now }), d = h('input', { type: 'date', value: keyOf(now), min: keyOf(now) }), t = h('input', { type: 'time', value: '17:00' });
  const book = async (key, start, mins) => { box.close(); redraw = back; const cur = S().repairs[r.id], old = cur.when; ctx.update(s => M.patch(s, 'repairs', r.id, { status: 'booked', when: { date: key, start, mins } })); ctx.render(); back?.(); if (old) await CAL.remove(old); const res = await CAL.placeVisit({ id: r.id, title: `${r.title}: technician` }, { key, start, end: start + mins }); if (!keepVisit(r.id, { date: key, start }, res.next)) return; toast(`Visit ${visitText(res.next)}${res.how === 'cal' ? ', on your calendar' : res.how === 'queued' ? `, ${CAL.waitingWhy()}` : ''}`, 'ok'); };
  const box = ctx.sheet([h('h2', { class: 'hinted' }, h('span', {}, 'When are you home?'), hint('About these times', 'Around your shifts, your sleep after nights and your calendar, between 9 in the morning and 9 at night.')), slots.length ? h('div', { class: 'mn-rows' }, slots.map(x => h('button', { class: 'mn-row', onClick: () => book(x.key, x.start, x.end - x.start) }, pic('calendar', 26), h('b', { class: 'grow' }, `${cap(dayWord(x.date, now))} ${fmtMin(x.start)}–${fmtMin(x.end)}`)))) : h('div', { class: 'small muted' }, 'No free stretch of two hours in the next ten days. Pick a time yourself.'),
    h('details', { open: slots.length ? null : '' }, h('summary', { class: 'small lf-more' }, 'Another time'), h('div', { class: 'grid2' }, field('Day', d), field('From', t)), h('button', { class: 'btn primary', onClick: () => { if (!d.value || !t.value) return; const [a, b] = t.value.split(':').map(Number); book(d.value, a * 60 + b, 120); } }, 'Put it in')),
    r.when ? foot(h('button', { class: 'btn danger', onClick: async () => { box.close(); redraw = back; const old = r.when; ctx.update(s => M.patch(s, 'repairs', r.id, { status: 'open', when: null })); ctx.render(); back?.(); await CAL.remove(old); toast('The visit is off'); } }, 'Take the visit away')) : null]); box.box.classList.add('mm-sheet');
}
const payers = (cur) => h('select', { 'aria-label': 'Paid by' }, [['', 'Nobody yet'], ['me', 'You'], ...HO.people(S()).map(p => [p.id, p.name]), ['landlord', 'The landlord']].map(([v, l]) => h('option', { value: v, selected: (cur || '') === v }, l)), cur && !['', 'me', 'landlord'].includes(cur) && !HO.people(S()).some(p => p.id === cur) ? h('option', { value: cur, selected: true }, cur) : null);
function fixedSheet(r) {
  const back = redraw, today = keyOf(new Date()), date = h('input', { type: 'date', value: r.fixedAt || today, max: today }), by = h('input', { list: 'mmPros2', value: r.by || '', maxlength: 60, placeholder: 'name, or you' }), cost = h('input', { type: 'number', min: 0, step: 'any', inputmode: 'decimal', value: r.cost || '' }), paid = payers(r.paidBy || 'me'), note = h('input', { value: r.note || '', maxlength: 600, placeholder: 'what was changed' }); let months = r.warranty ? -1 : 0, safe = false;
  const ws = h('div', { class: 'chips' }), drawW = () => ws.replaceChildren(...[...(r.warranty ? [[-1, `To ${dmy(r.warranty)}`]] : []), [0, 'None'], [1, '1 month'], [3, '3 months'], [6, '6 months'], [12, '1 year']].map(([m, l]) => h('button', { type: 'button', class: `chip${months === m ? ' sel' : ''}`, onClick: () => { months = m; drawW(); } }, l))); drawW();
  const ok = h('button', { type: 'button', class: 'mm-safe', 'aria-pressed': 'false', onClick: () => { safe = !safe; ok.setAttribute('aria-pressed', String(safe)); ok.classList.toggle('on', safe); } }, h('i', { 'aria-hidden': 'true' }), 'A professional checked it and said it is safe');
  const save = () => { const p = T.byId(r.type), end = months > 0 ? addMonths(date.value || today, months) : months < 0 ? r.warranty : '', who = by.value.trim(); box.close(); redraw = back; const when = S().repairs?.[r.id]?.when; if (when) CAL.remove(when);
    undoable(s => { let o = M.fixed(s, r.id, { fixedAt: date.value || today, by: who, cost: cost.value, paidBy: cost.value ? paid.value : '', warranty: end, note: note.value, checked: safe }); if (who && !/^(me|you|i)$/i.test(who) && !M.pros(o).some(x => x.name.toLowerCase() === who.toLowerCase())) o = M.save(o, 'pros', { name: who, trade: p?.trade || '' }); return o; }, r.danger && !safe ? `${r.title}: noted, still out of use` : `${r.title}: fixed`, when ? () => visitAgain(r.id) : null); if (!r.danger || safe) ctx.cheer?.(); back?.(); };
  const box = ctx.sheet([h('h2', {}, 'It’s fixed'), r.danger ? h('div', {}, ok, h('div', { class: 'tiny dim' }, 'Without that it stays out of use.')) : null, h('datalist', { id: 'mmPros2' }, M.pros(S()).map(p => h('option', { value: p.name }))), h('div', { class: 'grid2' }, field('Who fixed it', by), field('When', date)), h('div', { class: 'grid2' }, field('Cost (SAR)', cost), field('Paid by', paid)), h('div', { class: 'field' }, h('label', {}, 'Warranty on the work'), ws), field('Note', note), foot(h('button', { class: 'btn primary grow', onClick: save }, 'Save'))]); box.box.classList.add('mm-sheet', 'ch-sheet');
}
export function repairEdit(r = null) {
  const back = redraw, title = h('input', { value: r?.title || '', maxlength: 80, placeholder: 'e.g. Bathroom door handle' }), th = h('select', { 'aria-label': 'Thing' }, h('option', { value: '' }, 'None of them'), M.things(S()).map(t => h('option', { value: t.id, selected: r?.thing === t.id }, t.name))), rm = roomSelect(r?.room), date = h('input', { type: 'date', value: r?.date || keyOf(new Date()) }), st = h('select', { 'aria-label': 'State' }, [['open', 'Not fixed'], ['booked', 'Visit planned'], ['unsure', 'Not sure'], ['done', 'Fixed']].map(([v, l]) => h('option', { value: v, selected: (r?.status || 'open') === v, disabled: r?.danger && v === 'done' && r.status !== 'done' ? '' : null }, l))), by = h('input', { value: r?.by || '', maxlength: 60 }), cost = h('input', { type: 'number', min: 0, step: 'any', value: r?.cost || '' }), paid = payers(r?.paidBy), fixedAt = h('input', { type: 'date', value: r?.fixedAt || '' }), note = h('textarea', { rows: 2, maxlength: 600, value: r?.note || '' }), ic = iconPicker('thing', r?.icon || 'wrench'), ex = extraFields(r);
  const box = ctx.sheet([h('h2', {}, r ? 'Change it' : 'Something broke'), field('What', title), h('div', { class: 'grid2' }, field('Thing', th), field('Room', rm)), h('div', { class: 'grid2' }, field('Since', date), field('State', st)), h('details', { open: r ? '' : null }, h('summary', { class: 'small lf-more' }, 'Who, cost, note'), h('div', { class: 'grid2' }, field('Fixed by', by), field('Fixed on', fixedAt)), h('div', { class: 'grid2' }, field('Cost (SAR)', cost), field('Paid by', paid)), ic.el, field('Note', note), ex.el),
    foot(h('button', { class: 'btn primary grow', onClick: () => { if (!title.value.trim()) return title.focus(); const id = r?.id || 'r' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), when = S().repairs?.[id]?.when; if (when && st.value === 'done') CAL.remove(when); ctx.update(s => M.editRepair(s, id, { title: title.value, thing: th.value, room: rm.value, date: date.value, status: st.value, by: by.value, cost: cost.value, paidBy: paid.value, fixedAt: fixedAt.value, note: note.value, icon: ic.value(), ...ex.value() })); box.close(); redraw = back; ctx.render(); back?.(); } }, 'Save'), r ? h('button', { class: 'btn danger', onClick: () => { box.close(); removeWith('repairs', S().repairs?.[r.id] || r, 'Removed'); redraw = back; back?.(); } }, 'Remove') : null)]); box.box.classList.add('mm-sheet', 'ch-sheet');
}

// ───────────────────────── people to call, notes
export function proEdit(p = null) {
  const name = h('input', { value: p?.name || '', maxlength: 50, placeholder: 'e.g. Building guard' }), trade = h('input', { value: p?.trade || '', maxlength: 40, list: 'mmTrades', placeholder: 'e.g. Plumber' }), phone = h('input', { type: 'tel', value: p?.phone || '', maxlength: 24, inputmode: 'tel' }), note = h('input', { value: p?.note || '', maxlength: 300 }), ex = extraFields(p);
  const box = ctx.sheet([h('h2', {}, p ? 'Change it' : 'Somebody to call'), field('Name', name), h('datalist', { id: 'mmTrades' }, [...new Set(T.PROBLEMS.map(x => x.trade).filter(Boolean)), 'Landlord', 'Building guard'].map(x => h('option', { value: x }))), h('div', { class: 'grid2' }, field('What they do', trade), field('Phone', phone)), field('Note', note), p?.check || p?.until ? ex.el : null,
    foot(h('button', { class: 'btn primary grow', onClick: () => { if (!name.value.trim()) return name.focus(); ctx.update(s => M.save(s, 'pros', { ...(p || {}), ...(s.pros?.[p?.id] || {}), name: name.value, trade: trade.value, phone: phone.value, note: note.value, ...ex.value() })); box.close(); ctx.render(); } }, 'Save'), p ? h('button', { class: 'btn danger', onClick: () => { box.close(); undoable(s => M.remove(s, 'pros', p.id), `${p.name} removed`); } }, 'Remove') : null)]); box.box.classList.add('mm-sheet', 'ch-sheet');
}
const proRow = (p) => { const l = telLink(p.phone), el = h('div', { class: 'row mm-row' }, h('button', { class: 'ch-open', onClick: () => proEdit(p) }, pic('person', 30), h('span', { class: 'grow ch-main' }, h('b', { class: 'name' }, p.name), h('span', { class: 'ch-status dim' }, [p.trade, p.note].filter(Boolean).join(' · ')))), l ? h('a', { class: 'btn icon mm-tel', href: l.wa, target: '_blank', rel: 'noopener', 'aria-label': `WhatsApp ${p.name}` }, pic('chat', 24)) : null, l ? h('a', { class: 'btn icon mm-tel', href: l.tel, 'aria-label': `Call ${p.name}` }, pic('phone', 24)) : null); onHold(el, () => proEdit(p)); return el; };
export function noteEdit(n = null) {
  const title = h('input', { value: n?.title || '', maxlength: 60, placeholder: 'e.g. Which bin goes out when' }), text = h('textarea', { rows: 5, maxlength: 1200, value: n?.text || '' }), ex = extraFields(n);
  const box = ctx.sheet([h('h2', {}, n ? 'Change it' : 'A note about the flat'), field('Title', title), field('Note', text), n?.check || n?.until ? ex.el : h('details', {}, h('summary', { class: 'small lf-more' }, 'Temporary, to check'), ex.el), h('div', { class: 'tiny dim' }, 'No passwords or door codes here: they don’t belong in a shared file.'),
    foot(h('button', { class: 'btn primary grow', onClick: () => { if (!title.value.trim()) return title.focus(); ctx.update(s => M.save(s, 'notes', { ...(n || {}), ...(s.notes?.[n?.id] || {}), title: title.value, text: text.value, ...ex.value() })); box.close(); ctx.render(); } }, 'Save'), n ? h('button', { class: 'btn danger', onClick: () => { box.close(); undoable(s => M.remove(s, 'notes', n.id), 'Note removed'); } }, 'Remove') : null)]); box.box.classList.add('mm-sheet', 'ch-sheet');
}

// ───────────────────────── Home › Things
export function thingsView() {
  const s = S(), now = new Date(), all = M.things(s, now), open = M.openRepairs(s), past = M.pastRepairs(s), pros = M.pros(s), notes = M.list(s, 'notes').filter(n => !M.ended(n, now)), old = ['things', 'notes', 'chores', 'supplies'].flatMap(coll => M.list(s, coll).map(x => coll === 'things' ? M.withStop(s, x) : x).filter(x => !x.stop && M.ended(x, now)).map(x => ({ coll, x }))), checks = M.toCheck(s), out = [];
  out.push(h('button', { class: 'btn mm-wrong', onClick: () => troubleSheet() }, pic('wrench', 28), 'Something’s wrong'));
  if (open.length) out.push(h('div', { class: 'card', 'data-fold': 'things.open', 'data-note': `${open.length} open` }, h('div', { class: 'title' }, 'Open'), open.map(r => repairRow(r))));
  if (checks.length) out.push(h('div', { class: 'card', 'data-fold': 'things.check', 'data-note': `${checks.length} to check` }, h('div', { class: 'title' }, 'To check', hint('About this list', 'These came in with something uncertain. Open one to put it right, or press the round button when it is right as it stands.')), checks.map(({ coll, x }) => h('div', { class: 'row mm-row' }, h('button', { class: 'ch-open', onClick: () => openItem(coll, x) }, pic(x.icon || (coll === 'pros' ? 'person' : 'note'), 28), h('span', { class: 'grow ch-main' }, h('b', { class: 'name' }, x.name || x.title), h('span', { class: 'ch-status due' }, x.check))), h('button', { class: 'btn primary ch-tick', 'aria-label': `${x.name || x.title}: checked`, onClick: () => undoable(st => ({ ...st, [coll]: { ...st[coll], [x.id]: { ...st[coll][x.id], check: '', at: Date.now() } } }), 'Checked') }, '✓')))));
  const roomsHere = RM.rooms(s).filter(r => all.some(t => M.roomFor(s, t) === r.id)), only = recall('things.room', '', v => roomsHere.some(r => r.id === v)), shown = only ? all.filter(t => M.roomFor(s, t) === only) : all;
  if (all.length) out.push(h('div', { class: 'card', 'data-fold': 'things.list', 'data-note': plural(all.length, 'thing') }, h('div', { class: 'row' }, h('div', { class: 'title grow' }, 'What the flat has', hint('About things', ['Each one remembers when it was bought, its warranty, its checks and everything that was fixed.', 'Hold one for a photo or when it breaks. Search finds what you put away, by name or by place.'])), h('button', { class: 'btn sm', onClick: () => pickKind({ room: only }) }, 'Add')), roomsHere.length > 1 && all.length > 5 ? h('div', { class: 'chips ch-rooms' }, [['', 'All'], ...roomsHere.map(r => [r.id, r.name])].map(([id, l]) => h('button', { class: `chip${only === id ? ' sel' : ''}`, onClick: () => { keep('things.room', id); ctx.render(); } }, l))) : null, shown.map(thingRow)));
  const have = new Set(all.map(t => t.kind)), start = ['ac', 'heater', 'washer', 'fridge', 'stove', 'gasbottle', 'smoke', 'extinguisher', 'panel', 'wifi', 'waterfilter', 'hood', 'box'].filter(k => !have.has(k) || k === 'box');
  out.push(h('div', { class: 'card', 'data-fold': 'things.add', 'data-shut': all.length > 6 ? '1' : '0' }, h('div', { class: 'title' }, all.length ? 'Add another' : 'What does the flat have?', hint('About adding', 'One press, then Save. Its checks come with it; dates and photos can wait.')), h('div', { class: 'chips' }, start.map(k => h('button', { class: 'chip', onClick: () => thingEdit(null, { kind: k }) }, pic(M.KINDS[k].icon, 22), M.KINDS[k].name)), h('button', { class: 'chip', onClick: () => pickKind() }, 'All kinds'))));
  out.push(h('div', { class: 'card', 'data-fold': 'things.pros', 'data-note': pros.length ? plural(pros.length, 'person').replace('persons', 'people') : '' }, h('div', { class: 'row' }, h('div', { class: 'title grow' }, 'Who to call'), h('button', { class: 'btn sm', onClick: () => proEdit(null) }, 'Add')), pros.length ? pros.map(proRow) : h('div', { class: 'small muted' }, 'The landlord, the guard, a plumber who came.')));
  out.push(h('div', { class: 'card', 'data-fold': 'things.notes', 'data-note': notes.length ? plural(notes.length, 'note') : '' }, h('div', { class: 'row' }, h('div', { class: 'title grow' }, 'Notes'), h('button', { class: 'btn sm', onClick: () => noteEdit(null) }, 'Add')), notes.map(n => h('button', { class: 'mm-note', onClick: () => noteEdit(n) }, h('b', {}, n.title), n.text ? h('span', {}, n.text) : null, n.until ? h('small', {}, `until ${dmy(n.until)}`) : null))));
  if (past.length) { const y = M.spent(s, keyOf(addDays(now, -365))); out.push(h('div', { class: 'card', 'data-fold': 'things.past', 'data-shut': '1', 'data-note': `${past.length}${y.sum ? `, ${y.sum} SAR in a year` : ''}` }, h('div', { class: 'title' }, 'Fixed before'), y.sum ? h('div', { class: 'small' }, `${y.sum} SAR in the last 12 months`) : null, past.slice(0, 30).map(r => repairRow(r)))); }
  if (old.length) out.push(h('div', { class: 'card', 'data-fold': 'things.old', 'data-shut': '1', 'data-note': String(old.length) }, h('div', { class: 'title' }, 'Over'), old.map(({ coll, x }) => h('button', { class: 'mm-note', onClick: () => coll === 'things' ? thingEdit(x) : coll === 'notes' ? noteEdit(x) : ctx.editOther(coll, x) }, h('b', {}, x.name || x.title), h('small', {}, `until ${dmy(x.until)}`)))));
  return out;
}
/** A menu row for something with a question on it (a bill, a chore). */
export const checkItem = (coll, x) => x.check ? { icon: 'question', label: 'It is right as it is', meta: `To check: ${x.check}`, run: () => undoable(s => ({ ...s, [coll]: { ...s[coll], [x.id]: { ...s[coll][x.id], check: '', at: Date.now() } } }), 'Checked') } : null;
/** Open anything by its collection (search, the check list). */
export function openItem(coll, x) { ({ things: () => thingSheet(x.id), repairs: () => repairSheet(x.id), pros: () => proEdit(x), notes: () => noteEdit(x) })[coll]?.() ?? ctx.openOther?.(coll, x); }

// ───────────────────────── on Today, and in a room
export function needsCard() {
  const s = S(), now = new Date(), list = M.needs(s, now), k = D.dayKind(now).kind; if (!list.length) return null;
  const quiet = (k === 'day' || k === 'night') ? list.filter(x => x.kind !== 'care' && x.kind !== 'warranty') : list, rows = (quiet.length ? quiet : list).slice(0, 5), danger = list.filter(x => x.danger);
  const row = (x) => {
    const sub = x.kind === 'visit' ? cap(visitText(x.when, now)) : x.kind === 'repair' ? (x.when ? `Out of use. Visit ${visitText(x.when, now)}` : x.waits ? 'Worked on, waits for a professional’s word' : x.missed ? 'Did the visit happen?' : x.days > 0 ? `Open for ${plural(x.days, 'day')}` : 'New today') : x.kind === 'warranty' ? `${cap(dayWord(fromKey(x.date), now))}. Anything to report?` : x.sub, care = x.kind === 'care';
    const el = h('div', { class: 'row ch-line' }, h('button', { class: 'ch-open', onClick: () => x.kind === 'stop' || care || x.coll === 'things' ? thingSheet(x.id) : repairSheet(x.id) }, pic(x.icon, 28), h('span', { class: 'grow ch-main' }, h('b', { class: 'name' }, x.title), h('span', { class: `ch-status ${x.danger ? 'late' : x.kind === 'visit' ? 'plan' : 'due'}` }, sub))), care ? h('button', { class: 'btn sm primary ch-tick', 'aria-label': `${x.title} done`, onClick: () => undoable(st => M.careDone(st, x.id, x.care.id), `${x.title}: done`) }, '✓') : null);
    if (care) onSwipe(el, { right: () => undoable(st => M.careDone(st, x.id, x.care.id), `${x.title}: done`), left: () => careLater(S().things[x.id], x.care) }); return el; };
  const card = h('div', { class: `card mm-needs${danger.length ? ' danger' : ''}` }, h('div', { class: 'row' }, h('div', { class: 'title grow' }, 'The flat needs'), h('button', { class: 'btn sm ghost', onClick: () => ctx.go('home', 'things') }, list.length > rows.length ? `All ${list.length}` : 'All')), rows.map(row));
  return ctx.foldable(card, 'today.needs', 'The flat needs', { note: `${list.length} waiting`, must: danger.map(x => x.title) });
}
/** In a room's sheet: its things and what is open there. */
export function roomExtra(id) {
  const s = S(), th = M.things(s).filter(t => M.roomFor(s, t) === id), op = M.openRepairs(s).filter(r => M.repairRoom(s, r) === id && !s.things?.[r.thing]); if (!th.length && !op.length) return [h('button', { class: 'btn ghost mm-roomadd', onClick: () => { closeTop(); pickKind({ room: id }); } }, 'Add a thing here')];
  return [h('div', { class: 'mm-inroom' }, op.map(r => repairRow(r)), th.map(thingRow))];
}
export const broken = (id) => M.brokenIn(S(), id);
