// Home: room cleaning, laundry and other chores, planned around your shifts (from Mandarin). The Home tab and a card on Today.
// Brought over from Citrus (chores-ui.js, 16/11/2026).
import { h, toast, keyOf, fromKey, addDays, relDay, fmtMin, fmtDur, DAY_SHORT, DAY_NAMES } from './util.js';
import * as C from './chores.js';
import * as CAL from './chores-cal.js';
import * as HO from './house.js';
import * as OT from './others.js';
import * as D from './day.js';
import * as RM from './rooms.js';
import * as FU from './flat-ui.js';
import { pic, iconPicker } from './art.js';
import { hint } from './hint.js';
import { onHold, onSwipe } from './hold.js';
import { menuSheet } from './menu.js';
import { about } from './feedback.js';
import { recall, keep } from './keep.js';
import { extraFields } from './extra-ui.js';
import * as MU from './memory-ui.js';
import * as MM from './memory.js';
import * as MO from './money-ui.js';
import { listsCard, machineMenu, isWash } from './lists-ui.js';

let ctx = null, seg = '', swept = null;   // swept: the chore just ticked, so its card plays the sweep once
export function initHome(c) { ctx = c; seg = recall('home.seg', 'chores', v => SEGS.some(([id]) => id === v)); }
const SEGS = [['chores', 'Chores'], ['supplies', 'Supplies'], ['things', 'Things'], ['flat', 'The flat']];
/** Deep links: ?do=supplies, ?do=flat. */
export function homePart(p) { if (SEGS.some(([id]) => id === p)) seg = keep('home.seg', p); }
const S = () => ctx.S();
const field = (label, ...inputs) => h('div', { class: 'field' }, label ? h('label', {}, label) : null, ...inputs);
const asDate = (d) => typeof d === 'string' ? fromKey(d) : d;
/** "Fri · Today", "Sat · Tomorrow", "Sun 15/11" — relDay already carries the weekday beyond tomorrow. */
/** A day inside a sentence: today, tomorrow, Sunday, 04/01. */
export const dayWord = (d, now = new Date()) => { d = asDate(d); const r = relDay(d, now); return /^(Today|Tomorrow|Yesterday)$/.test(r) ? r.toLowerCase() : Math.abs(d - now) < 6.5 * 864e5 ? DAY_NAMES[d.getDay()] : r; };
export function dayLabel(d, now = new Date()) { d = asDate(d); const r = relDay(d, now); return /^(Today|Tomorrow|Yesterday)$/.test(r) ? `${DAY_SHORT[d.getDay()]} · ${r}` : r; }
const slotText = (x) => `${dayLabel(x.date)} ${fmtMin(x.start)}`;
/** A sheet you open to type in: the keyboard comes up with it, and its Enter saves. */
const typeIn = (inp, save) => { inp.setAttribute('enterkeyhint', 'done'); inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); save.click(); } }); if (!inp.value) inp.focus({ preventScroll: true }); };
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;

function status(c, now = new Date()) {
  const hit = C.clash(c, now); if (hit) return { cls: 'late', text: `${dayLabel(c.next.date, now)} ${fmtMin(c.next.start)} is now in a shift` };
  if (c.next && c.next.date >= keyOf(now)) return { cls: 'plan', text: `Planned ${slotText({ date: c.next.date, start: c.next.start })}` };
  const late = C.daysLate(c, now);
  if (C.stale(c, now)) return { cls: 'due', text: 'It has been a while' };
  if (C.over(c)) return { cls: 'ok', text: 'Done' };
  if (late < 0 && (c.snooze || c.once)) return { cls: 'ok', text: `Waits until ${dayWord(C.dueDate(c, now), now)}` };
  if (!c.lastDone) return { cls: 'due', text: c.once ? 'Once, when you can' : 'Due whenever you like' };
  return late > 0 ? { cls: 'late', text: `${plural(late, 'day')} overdue` } : late === 0 ? { cls: 'due', text: 'Due today' } : { cls: 'ok', text: `Due ${relDay(C.dueDate(c, now))}` };
}

/** A toast with buttons (Undo, "It was yesterday"): util's toast() is text-only. */
function actionToast(msg, actions, ms = 6000) {
  let host = document.getElementById('toasts'); if (!host) { host = h('div', { id: 'toasts' }); document.body.append(host); }
  let t = null; const close = () => { if (!t) return; t.classList.remove('show'); const x = t; t = null; setTimeout(() => x.remove(), 300); };
  t = h('div', { class: 'toast ch-toast', role: 'status' }, h('span', { class: 'grow' }, msg), ...actions.map(([label, fn]) => h('button', { class: 'btn sm ghost', onClick: () => { close(); fn(); } }, label)));
  host.append(t); setTimeout(() => t && t.classList.add('show'), 10); setTimeout(close, ms);
}

const sayRemoved = (r) => r === 'removed' ? 'Old time removed from your calendar' : r === 'unqueued' ? 'Old time dropped' :r === 'queued' ? 'Old time leaves your calendar when back online' : r === 'unknown' ? 'Remove the old time in Google Calendar yourself' : '';
/** Plan (or move) a chore: one calendar copy at a time, and one honest toast about where it went. */
async function schedule(c, slot) {
  const old = c.next, res = await CAL.place(c, slot);
  ctx.update(s => C.updateChore(s, c.id, { next: res.next }));
  const gone = old ? await CAL.remove(old) : '', when = slotText({ date: slot.key, start: slot.start });
  const where = res.how === 'cal' ? 'in your calendar' : res.how === 'queued' ? `saved; ${CAL.waitingWhy()}` : `saved here only (calendar said: ${res.error})`;
  toast(`${c.title} → ${when}: ${where}${gone ? `. ${sayRemoved(gone)}` : ''}`, res.how === 'local' || gone === 'unknown' ? 'err' : 'ok');
}

/** Done ✓ (Home and Today): a plan still ahead of now leaves the calendar; Undo and "It was yesterday" ride on the toast. */
async function done(c, who = null) {
  const prev = S().chores?.[c.id]; if (!prev) return;
  const now = new Date(), ahead = prev.next && fromKey(prev.next.date).getTime() + prev.next.start * 6e4 > +now;
  const today = keyOf(now), by = who || C.whoseTurn(prev);
  swept = { id: c.id, at: Date.now() };
  ctx.update(s => C.markDone(s, c.id, today, by)); ctx.render(); if (by === 'me') ctx.cheer?.(document.querySelector(`[data-chore="${c.id}"]`));
  const gone = ahead ? await CAL.remove(prev.next) : '';
  const after = C.shared(prev) ? ` · next: ${HO.nameOf(S(), C.whoseTurn(S().chores[c.id])).replace(/^You$/, 'you')}` : '';
  actionToast(`${c.title} ${c.once ? 'is off the list' : 'done'}${by !== 'me' ? ` by ${HO.nameOf(S(), by)}` : ''}${after}${gone ? ` · ${sayRemoved(gone).replace('Old time', 'plan')}` : ''}`, [
    ['Undo', () => { ctx.update(s => ctx.revert(s, 'chores', 'chore', c.id, gone ? { ...prev, next: null } : prev)); ctx.render(); }],
    ['It was yesterday', () => { ctx.update(s => C.moveDone(s, c.id, today, keyOf(addDays(now, -1)))); ctx.render(); }]]);
}

function slotMeta(c, x) {
  const due = !c.lastDone ? '' : x.late > 0 ? `${plural(x.late, 'day')} past due` : x.late === 0 ? 'on the due day' : `${plural(-x.late, 'day')} early`;
  const why = x.unknown ? 'rota unknown' : x.off ? 'day off' : x.after ? `after ${x.after}` : x.before ? `before ${x.before}` : '';
  const room = x.until >= 1440 ? 'free till midnight' : `free till ${fmtMin(x.until)}`;
  return [due, why, room].filter(Boolean).join(' · ');
}

function planSheet(c) {
  const now = new Date(), own = c.next;
  // the chore's own planned event must not block its own re-plan
  const busyOf = (d) => (ctx.busyOf ? ctx.busyOf(d) : []).filter(b => !(own && keyOf(d) === own.date && b[0] === own.start));
  const slots = C.suggestSlots(S(), c, { busyOf, count: 4, now }), box = ctx.sheet([]), gaps = C.rotaGaps(S(), { now });
  const gapMonths = [...new Set(gaps.map(d => d.toLocaleString('en', { month: 'long' })))];
  const pick = async (x) => { box.close(); await schedule(c, x); ctx.render(); };
  const d = h('input', { type: 'date', value: keyOf(now), min: keyOf(now) }), t = h('input', { type: 'time', value: '10:00' }), err = h('div', { class: 'ch-err', role: 'alert' });
  box.box.classList.add('ch-sheet');
  box.box.append(h('div', { class: 'row pc-h' }, pic(c.icon, 34), h('h2', { class: 'grow' }, c.title)),
    h('div', { class: 'small muted ch-intro' }, `${fmtDur(c.mins)} · best times around your shifts and calendar${own ? ` · now ${slotText({ date: own.date, start: own.start })}` : ''}.`),
    slots.length ? h('div', { class: 'list ch-slots' }, slots.map(x => h('button', { class: `item clickable${x.unknown ? ' unknown' : ''}`, onClick: () => pick(x) },
      h('div', { class: 'grow' }, h('div', { class: 'name' }, `${dayLabel(x.date, now)} · ${fmtMin(x.start)}–${fmtMin(x.end)}`), h('div', { class: 'meta' }, slotMeta(c, x))), h('span', { class: 'chip sel' }, own ? 'Move' : 'Plan'))))
      : h('div', { class: 'card empty' }, `No free ${fmtDur(c.mins)} stretch in the next 10 days around your shifts and calendar. Pick a time yourself below.`),
    gapMonths.length ? h('div', { class: 'tiny dim ch-gap' }, `No rota for ${gapMonths.join(' / ')} yet: those days are guessed as daytime. Opus shares your shifts once that month's rota is in.`) : null,
    h('details', { class: 'ch-own', open: slots.length ? null : '' }, h('summary', {}, 'Pick a time myself'),
      h('div', { class: 'grid2' }, field('Day', d), field('Start', t)), err,
      h('button', { class: 'btn primary', onClick: async () => {
        if (!d.value || !t.value) return; const [a, b] = t.value.split(':').map(Number), st = a * 60 + b;
        if (fromKey(d.value).getTime() + st * 6e4 < Date.now()) { err.textContent = 'That time has passed'; return; }
        await pick({ key: d.value, date: fromKey(d.value), start: st, end: Math.min(st + c.mins, 1439) }); } }, own ? 'Move it' : 'Plan it')));
}

export function editSheet(c, { room = '' } = {}) {
  const today = keyOf(new Date());
  const t = h('input', { value: c?.title || '', placeholder: 'e.g. Clean the windows', maxlength: C.LIMITS.title }), ic = iconPicker('chore', c?.icon || ''),
    ev = h('input', { type: 'number', min: 1, max: 365, value: c?.every || 7, inputmode: 'numeric' }), mn = h('input', { type: 'number', min: 5, max: 480, value: c?.mins || 15, inputmode: 'numeric' }), ld = h('input', { type: 'date', value: c?.lastDone || '', max: today });
  const err = h('div', { class: 'ch-err', role: 'alert' }); let dupOk = false;
  const folks = HO.people(S()); let turns = c?.turns?.length ? [...c.turns] : ['me'];
  const turnBox = h('div', { class: 'chips ho-turns' });
  const drawTurns = () => turnBox.replaceChildren(...[{ id: 'me', name: 'You' }, ...folks].map(p => { const on = turns.includes(p.id), n = turns.indexOf(p.id) + 1;
    return h('button', { class: `chip${on ? ' sel' : ''}`, 'aria-pressed': String(on), onClick: () => { turns = on ? turns.filter(x => x !== p.id) : [...turns, p.id]; if (!turns.length) turns = ['me']; drawTurns(); } }, on && turns.length > 1 ? `${n}. ${p.name}` : p.name); }));
  drawTurns();
  const turnField = folks.length ? field('Who takes turns (in this order)', turnBox) : h('div', { class: 'tiny dim ho-hint' }, 'Share it with flatmates: add them under Home › The flat.');
  // where it is (guessed from the name until you say), once or again and again, a day it waits for, a note
  let where = c?.room || room, once = !!c?.once; const s0 = S(), rm = h('select', { 'aria-label': 'Room', onChange: () => { where = rm.value; } }), rmDraw = () => { const g = RM.guessRoom(S(), t.value), gn = RM.roomOf(S(), g)?.name; rm.replaceChildren(h('option', { value: '', selected: !where }, gn ? `${gn} (from the name)` : 'No room'), ...RM.rooms(s0).map(r => h('option', { value: r.id, selected: where === r.id }, r.name))); }; rmDraw();
  const from = h('input', { type: 'date', value: c?.snooze || '', min: today, 'aria-label': 'Not before' }), note = h('textarea', { rows: 2, maxlength: 400, value: c?.note || '', placeholder: 'how, with what, where it is kept', 'aria-label': 'Note' });
  const ex = extraFields(c), evField = field('Repeat every (days)', ev), onceSeg = h('div', { class: 'seg' }), onceDraw = () => { onceSeg.replaceChildren(...[[false, 'Again and again'], [true, 'Just once']].map(([v, l]) => h('button', { type: 'button', class: once === v ? 'active' : '', 'aria-pressed': String(once === v), onClick: () => { once = v; onceDraw(); } }, l))); evField.hidden = once; }; onceDraw();
  const save = h('button', { class: 'btn primary grow', onClick: () => {
    const v = { id: c?.id, title: t.value, icon: ic.value(), room: where, once, snooze: from.value, note: note.value, every: once ? 365 : ev.value, mins: mn.value, lastDone: once ? '' : ld.value, turns: turns.length === 1 && turns[0] === 'me' ? [] : turns, ...ex.value() }, bad = C.validate(v, S());
    const hard = [bad.title, bad.every, bad.mins, bad.lastDone].filter(Boolean);
    if (hard.length) { err.textContent = hard.join(' · '); return; }
    if (bad.dup && !dupOk) { err.textContent = `${bad.dup}. Tap again to add it anyway.`; dupOk = true; save.textContent = 'Save anyway'; return; }
    ctx.update(s => c ? C.updateChore(s, c.id, v) : C.addChore(s, v)); box.close(); ctx.render(); } }, 'Save');
  t.addEventListener('input', () => { rmDraw(); dupOk = false; save.textContent = 'Save'; err.textContent = ''; });
  const box = ctx.sheet([h('h2', {}, c ? 'Edit chore' : 'New chore'), field('Name', t), onceSeg, h('div', { class: 'grid2 ch-two' }, evField, field('Takes (minutes)', mn)), turnField,
    h('details', { open: c ? '' : null }, h('summary', { class: 'small lf-more' }, 'More: room, picture, last done, note'), field('Room', rm), ic.el, h('div', { class: 'grid2' }, field('Last done', ld), field('Not before', from)), field('Note', note), ex.el), err,
    h('div', { class: 'row wrap sh-foot' }, save,
      c ? h('button', { class: 'btn danger', onClick: async () => { const prev = S().chores?.[c.id], n = prev?.next; ctx.update(s => C.deleteChore(s, c.id)); box.close(); ctx.render(); const r = n ? await CAL.remove(n) : '';
        toast(`${c.title} deleted${r ? ` · ${sayRemoved(r).replace('Old time', 'its plan')}` : ''}`, '', { action: { label: 'Undo', run: () => { ctx.update(s => ctx.revert(s, 'chores', 'chore', c.id, { ...prev, next: null })); ctx.render(); } } }); } }, 'Delete') : null)]);
  box.box.classList.add('ch-sheet'); typeIn(t, save);
}

/** A brand-new chore asks when it was last done, instead of starting everything "due now". */
const askLast = (c) => h('div', { class: 'ch-ask' }, h('span', { class: 'tiny dim' }, 'Last done?'),
  [['today', 'Today'], ['few', 'A few days ago'], ['week', 'A week+ ago']].map(([k, l]) => h('button', { class: 'chip', onClick: () => { ctx.update(s => C.updateChore(s, c.id, { lastDone: C.lastDoneFrom(k, c) })); ctx.render(); } }, l)));

/** The card of a chore ticked in the last 2 s plays the sweep (once; the next render after that is plain). */
const justSwept = (c) => swept && swept.id === c.id && Date.now() - swept.at < 2000;
/** Someone else's turn: say whose, let them tick it ("Bo did it"), or you did it instead. */
function lastBy(c) { const l = (c.doneBy || []).slice(-1)[0]; return l ? ` · last by ${HO.nameOf(S(), l[1]).replace(/^You$/, 'you')}` : ''; }
const card = (c) => { const st = status(c), sh = C.shared(c), mine = C.myTurn(c), who = C.whoseTurn(c);
  const w = C.wear(c), late = st.cls === 'late';
  const el = h('div', { class: `card chore st-${st.cls}${sh ? ' ho-shared' : ''}${sh && !mine ? ' ho-theirs' : ''}${justSwept(c) ? ' just-swept' : ''}`, 'data-chore': c.id },
    justSwept(c) ? h('span', { class: 'bm-sweep', 'aria-hidden': 'true' }) : null,
    h('div', { class: 'row ch-top' }, h('button', { class: 'ch-open', 'aria-label': `More for ${c.title}`, onClick: () => choreMenu(c) }, pic(c.icon, 34), h('span', { class: 'grow ch-main' }, h('b', { class: 'name' }, c.title), h('span', { class: `ch-status ${st.cls}` }, st.text), h('span', { class: 'tiny dim' }, `${c.once ? 'once' : `every ${plural(c.every, 'day')}`} · ${fmtDur(c.mins)}${c.lastDone ? ` · last ${dayWord(fromKey(c.lastDone))}` : ''}${sh ? lastBy(c) : ''}`))),
      h('button', { class: 'btn sm ghost ch-plan', title: c.next ? 'Move it' : 'Find a time', 'aria-label': `${c.next ? 'Move' : 'Find a time for'} ${c.title}`, onClick: () => planSheet(c) }, pic('calendar', 24)),
      sh && !mine ? null : h('button', { class: 'btn primary ch-tick', 'aria-label': `${c.title} done`, onClick: () => done(c, 'me') }, '✓')),
    c.lastDone ? h('div', { class: `bm-due${late ? ' late' : w >= .8 ? ' soon' : ''}`, role: 'img', 'aria-label': `${Math.min(100, Math.round(w * 100))}% of the way to due` }, h('i', { style: { width: `${Math.min(100, Math.max(4, Math.round(w * 100)))}%` } })) : null,
    !c.lastDone && !c.next ? askLast(c) : null,
    sh ? h('div', { class: 'row wrap ho-strow' }, h('span', { class: `ho-turn${mine ? ' me' : ''}` }, HO.turnText(S(), c)), mine ? null : h('span', { class: 'grow' }), mine ? null : h('button', { class: 'btn sm', onClick: () => done(c, 'me') }, 'I did it'), mine ? null : h('button', { class: 'btn sm primary', onClick: () => done(c, who) }, `${HO.nameOf(S(), who)} did it ✓`)) : null);
  if (c.note) el.querySelector('.ch-main').append(h('span', { class: 'tiny ch-note' }, c.note)); hands(el, c); return el; };

// ───────────────────────── hold, swipe, "not now"
/** Hold a chore (or ⋯): everything about it. Swipe right: done. Swipe left: not now. */
function hands(el, c, after = null) { onHold(el, () => choreMenu(c, after)); onSwipe(el, { right: () => { done(c); after?.(); }, left: () => notNow(c, after) }); }
export function choreMenu(c, after = null) {
  const cur = S().chores?.[c.id]; if (!cur) return; c = cur; const st = status(c), sh = C.shared(c), who = C.whoseTurn(c), now = new Date(), yest = keyOf(addDays(now, -1)), run = (fn) => { fn(); ctx.render(); after?.(); };
  menuSheet({ icon: c.icon, title: c.title, sub: st.text }, [{ icon: 'done', label: 'Done', run: () => run(() => done(c, sh ? 'me' : null)) }, { icon: 'hourglass', label: 'Not now', run: () => notNow(c, after) }, { icon: 'calendar', label: c.next ? 'Move it' : 'Find a time', run: () => planSheet(c) }], [
    MU.checkItem('chores', c),
    isWash(c) ? { icon: 'washer', label: 'The machine is running', meta: 'tells you when it is ready', run: () => machineMenu(c) } : null,
    { icon: 'clock', label: 'It was yesterday', run: () => run(() => { const before = S(); ctx.update(s => C.markDone(s, c.id, yest, sh ? 'me' : null)); toast(`${c.title}: done yesterday`, 'ok', { action: { label: 'Undo', run: () => ctx.undoTo(before) } }); }) },
    ...HO.people(S()).filter(p => (c.turns || []).includes(p.id)).map(p => ({ icon: 'person', label: `${p.name} did it`, run: () => run(() => done(c, p.id)) })),
    c.next ? { icon: 'cross', label: 'Take the planned time away', run: async () => { const old = c.next; ctx.update(s => C.updateChore(s, c.id, { next: null })); ctx.render(); const g = await CAL.remove(old); toast(`No time planned${g ? ` · ${sayRemoved(g)}` : ''}`); after?.(); } } : null,
    { icon: 'pen', label: 'Change it', meta: c.once ? 'once' : `every ${plural(c.every, 'day')}, ${fmtDur(c.mins)}`, run: () => editSheet(c) }, about({ kind: 'chore', id: c.id, title: c.title }, 'note')]);
}
/** "Not now": tomorrow, your next day off, or in a week. When it was last done stays as it is. */
export function notNow(c, after = null) {
  const now = new Date(), off = ctx.nextOff?.(now), opts = [[addDays(now, 1), 'Tomorrow'], ...(off && keyOf(off) !== keyOf(addDays(now, 1)) ? [[off, `Your next day off, ${dayLabel(off, now)}`]] : []), [addDays(now, 7), 'In a week']];
  menuSheet({ icon: c.icon, title: 'Not now', sub: c.title }, [], opts.map(([d, l]) => ({ icon: l.startsWith('Your') ? 'home' : 'calendar', label: l, run: async () => { const before = S(), old = c.next; ctx.update(s => C.snooze(s, c.id, keyOf(d))); ctx.render(); after?.(); if (old) await CAL.remove(old); toast(`${c.title} waits until ${dayWord(d, now)}`, '', { action: { label: 'Undo', run: () => { ctx.undoTo(before); after?.(); } } }); } })));
}
/** One line for a chore: Today, a room, the calendar. */
export function choreRow(c, { after = null } = {}) {
  const st = status(c), sh = C.shared(c), who = C.whoseTurn(c), mine = who === 'me';
  const el = h('div', { class: `row ch-line st-${st.cls}${justSwept(c) ? ' just-swept' : ''}`, 'data-chore': c.id }, h('button', { class: 'ch-open', 'aria-label': `${c.title}: more`, onClick: () => choreMenu(c, after) }, pic(c.icon, 28), h('span', { class: 'grow ch-main' }, h('b', { class: 'name' }, c.title), h('span', { class: `ch-status ${st.cls}` }, sh && !mine ? `${HO.turnText(S(), c)} · ${st.text}` : st.text))),
    h('button', { class: 'btn sm primary ch-tick', 'aria-label': `${c.title} done${mine ? '' : ` by ${HO.nameOf(S(), who)}`}`, onClick: async () => { const p = done(c); after?.(); await p; } }, '✓'));
  hands(el, c, after); return el;
}

export function renderHome() {
  const sup = HO.needed(S()).length, bad = MM.openRepairs(S()).length;
  const head = [h('h1', {}, 'Home'), h('div', { class: 'seg ho-seg', role: 'tablist' }, SEGS.map(([id, l]) => h('button', { class: seg === id ? 'active' : '', role: 'tab', 'aria-selected': String(seg === id), onClick: () => { seg = keep('home.seg', id); ctx.render(); window.scrollTo(0, 0); } }, l, (id === 'supplies' && sup) || (id === 'things' && bad) ? h('span', { class: 'ho-count' }, String(id === 'things' ? bad : sup)) : null)))];
  return [...head, ...(seg === 'supplies' ? suppliesView() : seg === 'things' ? MU.thingsView() : seg === 'flat' ? flatView() : choresView())];
}
function choresView() {
  const now = new Date(), list = C.choreList(S(), now), have = new Set(list.map(c => c.title.toLowerCase()));
  const late = list.filter(c => c.lastDone && C.daysLate(c, now) > 0 && !C.stale(c, now)).length, plan = list.filter(c => c.next && c.next.date >= keyOf(now)).length;
  const dueNow = list.filter(c => !(c.next && c.next.date >= keyOf(now)) && (!c.lastDone || C.daysLate(c, now) === 0)).length;
  const long = list.filter(c => C.stale(c, now) && !(c.next && c.next.date >= keyOf(now))).length;   // late by more than a whole round: no number of days, but never "all on track"
  const sum = list.length ? [late ? `${late} overdue` : '', dueNow ? `${dueNow} due today` : '', plan ? `${plan} planned` : '', long ? `${long} not done for a long time` : ''].filter(Boolean).join(' · ') || 'all on track' : '';
  const out = [h('div', { class: 'small ch-lead' }, h('b', { class: 'ch-sum' }, sum || 'Nothing here yet'), hint('About chores', ['Chores are fitted around your shifts: days off first, short ones after work, never right before a night.', 'Swipe a chore right when it is done, left for “not now”. Hold it, or press ⋯, for everything else.']))];
  // one room at a time, if you like: the filter stays as you left it
  const roomsHere = RM.rooms(S()).filter(r => list.some(c => RM.roomIdOf(S(), c) === r.id)), only = recall('home.room', '', v => roomsHere.some(r => r.id === v)), shown = only ? list.filter(c => RM.roomIdOf(S(), c) === only) : list;
  if (roomsHere.length > 1) out.push(h('div', { class: 'chips ch-rooms' }, [['', 'All'], ...roomsHere.map(r => [r.id, r.name])].map(([id, l]) => h('button', { class: `chip${only === id ? ' sel' : ''}`, 'aria-pressed': String(only === id), onClick: () => { keep('home.room', id); ctx.render(); } }, l))));
  const mine = shown.filter(c => C.myTurn(c)), theirs = shown.filter(c => !C.myTurn(c));
  if (!list.length) out.push(sweptFloor('Nothing to sweep yet', 'Pick a few chores below and Broom fits them around your shifts.'));
  out.push(h('div', { class: 'ch-grid' }, ...mine.map(card)));
  if (theirs.length) out.push(h('div', { class: 'ho-sub' }, 'Flatmates’ turns'), h('div', { class: 'ch-grid' }, ...theirs.map(card)));
  const rest = C.PRESETS.filter(p => !have.has(p.title.toLowerCase()));
  out.push(h('div', { class: 'card', 'data-fold': 'home.addchore' }, h('div', { class: 'title' }, list.length ? 'Add another' : 'Start with'), h('div', { class: 'chips' }, rest.map(p => h('button', { class: 'chip', onClick: () => { ctx.update(s => C.addPlanned(s, p, { busyOf: ctx.busyOf })); ctx.render(); } }, pic(p.icon, 22), p.title)), h('button', { class: 'chip', onClick: () => editSheet(null) }, '+ Your own'))));
  return out;
}

/** Today: only what is due soon, with one tap to a time. */
/** The swept floor: Broom's empty state (a makansa leaning on a clean floor, the dust swept into a little pile, sparkles). */
export function sweptFloor(title, sub) {
  const svg = `<svg viewBox="0 0 240 90" aria-hidden="true" class="bm-floor-art"><path class="fl" d="M8 78 H232"/><path class="sw" d="M30 74 Q90 62 150 74"/><g class="pile"><circle cx="176" cy="74" r="3"/><circle cx="183" cy="75" r="2.2"/><circle cx="170" cy="76" r="1.8"/><circle cx="189" cy="76.5" r="1.4"/></g><g transform="translate(120 44) rotate(-22) scale(.62)"><path class="fan" d="M-8 -3 L8 -3 Q21 16 30 40 L26 47 L21 41 L16 49 L11 42 L5 50 L0 43 L-5 50 L-11 42 L-16 49 L-21 41 L-26 47 L-30 40 Q-21 16 -8 -3 Z"/><path class="strand" d="M-5 -1 Q-12 20 -22 45 M-2 -1 Q-5 22 -8 47 M2 -1 Q5 22 8 47 M5 -1 Q12 20 22 45"/><path class="stem" d="M-6 -36 L6 -36 L7 -3 L-7 -3 Z"/><rect class="band" x="-9" y="-30" width="18" height="6" rx="2.5"/><rect class="band" x="-9" y="-19" width="18" height="6" rx="2.5"/><rect class="band" x="-9.5" y="-9" width="19" height="6" rx="2.5"/><path class="tuft" d="M-6 -36 Q-9 -45 -4 -49 Q-1 -43 0 -39 Q1 -44 5 -49 Q9 -44 6 -36 Z"/></g><path class="spark" d="M200 22 l3 -8 l3 8 l8 3 l-8 3 l-3 8 l-3 -8 l-8 -3 Z"/><path class="spark sm" d="M216 44 l1.8 -4.6 l1.8 4.6 l4.6 1.8 l-4.6 1.8 l-1.8 4.6 l-1.8 -4.6 l-4.6 -1.8 Z"/></svg>`;
  const art = h('div', { class: 'bm-floor-wrap' }); art.innerHTML = svg;
  return h('div', { class: 'card bm-floor' }, art, h('div', { class: 'bm-floor-t' }, title), sub ? h('div', { class: 'small muted' }, sub) : null);
}
export function todayCard() {
  const due = C.dueSoon(S()); if (!due.length) return null; const now = new Date(), k = D.dayKind(now), mins = now.getHours() * 60 + now.getMinutes(), hard = (k.kind === 'day' && k.long && mins < k.shift.end) || k.kind === 'night' || (k.kind === 'first-night' && mins >= k.shift.start);
  const late = due.filter(x => x.c.lastDone && x.late > 0 && !C.stale(x.c)).length, off = ctx.nextOff?.(now), hits = due.filter(x => C.clash(x.c, now));
  const card = h('div', { class: `card chores-today${late ? ' has-late' : ''}` }, h('div', { class: 'row' }, h('div', { class: 'title grow' }, 'Chores', hint('About these rows', ['Swipe right: done. Swipe left: not now. Hold, or press the name, for everything else.'])), h('button', { class: 'btn sm ghost', onClick: () => ctx.go('home', 'chores') }, due.length > 4 ? `All ${due.length}` : 'All')), due.slice(0, 4).map(({ c }) => choreRow(c)));
  // on a hard day the list folds itself; what you do with it is remembered for that day
  return ctx.foldable(card, hard ? `today.chores.${keyOf(now)}` : 'today.chores', 'Chores', { shut: hard, note: hard ? `${due.length} can wait${off ? ` until ${dayWord(off, now)}` : ''}` : `${due.length} waiting`, must: hits.slice(0, 1).map(x => `${x.c.title} was planned inside a shift. Open to move it.`) });
}
/** Open the planner for a chore (deep links, search). */
export const planFor = (id) => { const c = S().chores?.[id]; if (c) planSheet(c); };

// ───────────────────────── Supplies (1.5)
export function supplySheet(x) {
  const n = h('input', { value: x?.name || '', placeholder: 'e.g. Dish soap', maxlength: 40 }), ic = iconPicker('supply', x?.icon || 'bottle');
  const turns = HO.people(S()).length ? MO.whoPicker(x?.turns || [], { numbered: true }) : null, ex = extraFields(x), shared = h('input', { type: 'checkbox', checked: x ? !!x.shared : HO.people(S()).length > 0 });
  const box = ctx.sheet([h('h2', {}, x ? 'Edit supply' : 'New supply'), field('Name', n), ic.el,
    h('label', { class: 'row ho-check' }, shared, h('span', {}, 'Shared with the flat')), turns ? field('Who takes turns buying it (in this order)', turns.el) : null, h('details', { open: x?.until || x?.check ? '' : null }, h('summary', { class: 'small lf-more' }, 'Temporary, to check'), ex.el),
    h('div', { class: 'row wrap' }, h('button', { class: 'btn primary grow', onClick: () => {
      if (!n.value.trim()) { n.focus(); return; }
      ctx.update(s => x ? HO.updateSupply(s, x.id, { name: n.value, icon: ic.value(), shared: shared.checked, turns: turns && turns.value().length > 1 ? turns.value() : [], ...ex.value() }) : HO.addSupply(s, { name: n.value, icon: ic.value(), shared: shared.checked, turns: turns && turns.value().length > 1 ? turns.value() : [], ...ex.value() })); box.close(); ctx.render(); } }, 'Save'),
      x ? h('button', { class: 'btn danger', onClick: () => { const before = S(); ctx.update(s => HO.removeSupply(s, x.id)); box.close(); ctx.render(); toast(`${x.name} deleted`, '', { action: { label: 'Undo', run: () => ctx.undoTo(before) } }); } }, 'Delete') : null)]);
  box.box.classList.add('ch-sheet'); typeIn(n, box.box.querySelector('.btn.primary'));
}
function supplyRow(x, now) {
  const since = HO.sinceBought(x, now), usual = HO.usualDays(x), hint = HO.probablyLow(x, now);
  const meta = [since != null ? `bought ${since === 0 ? 'today' : relDay(addDays(now, -since))}` : 'not bought yet', usual ? `lasts about ${plural(usual, 'day')}` : '', C.shared(x) ? HO.turnText(S(), x).toLowerCase().replace(/^(.*)'s turn$/, (m) => HO.turnText(S(), x)) : x.shared ? 'shared' : '', x.level !== 'ok' ? 'to buy' : ''].filter(Boolean).join(' · ');
  const set = (lv) => { const before = S(); ctx.update(s => HO.setLevel(s, x.id, lv, now)); ctx.render(); if (lv !== 'ok') toast(`${x.name}: to buy (Citrus and Zest see it)`, '', { action: { label: 'Undo', run: () => ctx.undoTo(before) } }); };
  const el = h('div', { class: `ho-sup lv-${x.level}${hint ? ' hint' : ''}` },
    h('button', { class: 'ho-sic', 'aria-label': `${x.name}: more`, onClick: () => supplyMenu(x) }, pic(x.icon, 28)),
    h('div', { class: 'grow ho-smain' }, h('div', { class: 'name' }, x.name), h('div', { class: 'tiny dim' }, hint ? `Probably running low — ${meta}` : meta)),
    h('div', { class: 'ho-lv', role: 'group', 'aria-label': `${x.name}: how much is left` }, HO.LEVELS.map(([lv, l]) => { const b = h('button', { class: `${x.level === lv ? 'on' : ''} lv-${lv}`, 'aria-pressed': String(x.level === lv), 'aria-label': l, title: l, onClick: () => lv === 'ok' && x.level !== 'ok' ? bought(x) : set(lv) }); b.innerHTML = HEAD[lv]; return b; }))); onHold(el, () => supplyMenu(x)); return el;
}
/** The level buttons are broom heads wearing down: full bristles (got it), worn to half (running low), a bare stick (out). */
const STICK = '<path d="M12 2 V11" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/><rect x="8.6" y="9.4" width="6.8" height="2.6" rx="1.2" fill="currentColor"/>';
const HEAD = {
  ok: `<svg viewBox="0 0 24 24" aria-hidden="true">${STICK}<path d="M9 12 L15 12 L19 22 L5 22 Z" fill="currentColor"/><path d="M10 13 L8 21 M12 13 V21.5 M14 13 L16 21" stroke="var(--card)" stroke-width=".8" opacity=".6"/></svg>`,
  low: `<svg viewBox="0 0 24 24" aria-hidden="true">${STICK}<path d="M9 12 L15 12 L16.6 17 L7.4 17 Z" fill="currentColor"/><path d="M10 13 L9 16.5 M12 13 V16.8 M14 13 L15 16.5" stroke="var(--card)" stroke-width=".8" opacity=".6"/></svg>`,
  out: `<svg viewBox="0 0 24 24" aria-hidden="true">${STICK}<path d="M10 13.5 L9 15 M12 13.5 V15.4 M14 13.5 L15 15" stroke="currentColor" stroke-width="1.2" stroke-linecap="round"/></svg>`,
};
/** Hold or press a supply: who bought it, share what it cost, change it. */
export function supplyMenu(x) {
  const folks = HO.people(S()), low = x.level !== 'ok';
  menuSheet({ icon: x.icon, title: x.name, sub: [HO.LEVELS.find(l => l[0] === x.level)[1], C.shared(x) ? HO.turnText(S(), x) : ''].filter(Boolean).join(' · ') }, [{ icon: 'done', label: 'I bought it', run: () => bought(x) }, folks.length ? { icon: 'coins', label: 'Bought, share it', run: () => MO.costSheet(null, { title: x.name, icon: x.icon, supply: x.id, buy: x.id }) } : null, low ? null : { icon: 'cart', label: 'To buy', run: () => { ctx.update(s => HO.setLevel(s, x.id, 'out')); ctx.render(); } }, { icon: 'pen', label: 'Change it', run: () => supplySheet(x) }],
    [...folks.filter(p => !C.shared(x) || x.turns.includes(p.id)).map(p => ({ icon: 'person', label: `${p.name} bought it`, run: () => bought(x, p.id) })), about({ kind: 'supply', id: x.id, title: x.name }, 'note')]);
}
export function bought(x, who = 'me') { const before = S(); ctx.update(s => HO.markBought(s, x.id, keyOf(new Date()), who)); ctx.render();
  const nx = S().supplies[x.id]; toast(`${x.name} stocked${C.shared(nx) ? `. Next: ${HO.turnText(S(), nx).toLowerCase().startsWith('your') ? 'your turn' : HO.turnText(S(), nx)}` : ''}`, '', { action: { label: 'Undo', run: () => ctx.undoTo(before) } }); }
function suppliesView() {
  const now = new Date(), list = HO.supplyList(S(), now), need = list.filter(x => x.level !== 'ok'), have = new Set(list.map(x => x.name.toLowerCase()));
  const out = [h('div', { class: 'small ch-lead' }, h('b', { class: 'ch-sum' }, need.length ? `${need.length} to buy` : list.length ? 'All stocked' : 'Nothing here yet'), hint('About supplies', ['The worn broom: running low. The bare stick: out. The full broom: bought.', 'What is low or out goes on the shopping list in Zest, and what you tick there is stocked here.']))];
  if (list.length) out.push(h('div', { class: 'card ho-supcard' }, list.map(x => supplyRow(x, now)),
    need.length ? h('div', { class: 'row', style: { marginTop: '8px' } }, h('a', { class: 'btn sm grow', href: OT.zestLink('shop') }, 'Shopping list in Zest')) : null));
  const rest = HO.PRESETS.filter(([n]) => !have.has(n.toLowerCase()));
  out.push(h('div', { class: 'card', 'data-fold': 'home.addsupply' }, h('div', { class: 'title' }, list.length ? 'Add another' : 'Start with what you keep at home'),
    h('div', { class: 'chips' }, rest.map(([n, ic]) => h('button', { class: 'chip', onClick: () => { ctx.update(s => HO.addSupply(s, { name: n, icon: ic, shared: HO.people(s).length > 0 })); ctx.render(); } }, pic(ic, 22), n)), h('button', { class: 'chip', onClick: () => supplySheet(null) }, '+ Your own'))));
  return out;
}

// ───────────────────────── The flat (1.5)
const initials = (n) => { const w = n.trim().split(/\s+/); return (w.length > 1 ? w[0][0] + w[1][0] : Array.from(w[0]).slice(0, 2).join('')).toUpperCase(); };
export function personSheet(p) {
  const n = h('input', { value: p?.name || '', placeholder: 'First name or nickname', maxlength: 24 });
  const err = h('div', { class: 'ch-err', role: 'alert' });
  const box = ctx.sheet([h('h2', {}, p ? 'Edit flatmate' : 'Add a flatmate'), field('Name', n), err,
    h('div', { class: 'tiny dim' }, 'Only a name, kept in your own Drive. Nothing is sent to them.'),
    h('div', { class: 'row wrap' }, h('button', { class: 'btn primary grow', onClick: () => {
      const v = n.value.trim(); if (!v) { n.focus(); return; }
      if (HO.people(S()).some(x => x.id !== p?.id && x.name.toLowerCase() === v.toLowerCase())) { err.textContent = `${v} is already here`; return; }
      if (!p && HO.people(S()).length >= HO.LIMIT_PEOPLE) { err.textContent = `Up to ${HO.LIMIT_PEOPLE} flatmates`; return; }
      ctx.update(s => p ? HO.renamePerson(s, p.id, v) : HO.addPerson(s, v)); box.close(); ctx.render(); } }, 'Save'),
      p ? h('button', { class: 'btn danger', onClick: () => { const before = S(); ctx.update(s => HO.removePerson(s, p.id)); box.close(); ctx.render(); toast(`${p.name} moved out (taken off every rota)`, '', { action: { label: 'Undo', run: () => ctx.undoTo(before) } }); } }, 'Moved out') : null)]);
  box.box.classList.add('ch-sheet'); typeIn(n, box.box.querySelector('.btn.primary'));
}
async function shareRota() {
  const text = HO.rotaText(S()); if (!text) { toast('No shared chores due this week'); return; }
  try { if (navigator.share) { await navigator.share({ text }); return; } } catch (e) { if (e?.name === 'AbortError') return; }
  try { await navigator.clipboard.writeText(text); toast('Copied: paste it in the flat’s WhatsApp group', 'ok'); } catch { toast('Could not copy', 'err'); }
}
function flatView() {
  const s = S(), now = new Date(), folks = HO.people(s), sharedChores = C.choreList(s, now).filter(c => C.shared(c));
  const since = keyOf(addDays(now, -30)), t = C.tally(s, since), everyone = [{ id: 'me', name: 'You' }, ...folks], top = Math.max(1, ...everyone.map(p => t[p.id] || 0));
  const out = [];
  if (folks.length || Object.keys(s.costs || {}).length) out.push(...MO.moneyCards());
  out.push(listsCard()); out.push(FU.roomsCard()); out.push(h('div', { class: 'card', 'data-fold': 'flat.people' }, h('div', { class: 'row' }, h('div', { class: 'title grow' }, 'Flatmates', hint('About flatmates', ['Only a name each, kept in your own Drive. Nothing is sent to them.', 'Shared chores take turns; Today and Citrus only show you your own.'])), h('button', { class: 'btn sm', onClick: () => personSheet(null) }, '+ Add')),
    h('div', { class: 'ho-people' }, h('div', { class: 'ho-person me' }, h('span', { class: 'ho-av' }, 'You'), h('span', { class: 'tiny dim' }, 'you')),
      ...folks.map(p => h('button', { class: 'ho-person', onClick: () => personSheet(p) }, h('span', { class: 'ho-av' }, initials(p.name)), h('span', { class: 'tiny' }, p.name)))),
    !folks.length ? h('div', { class: 'tiny dim', style: { marginTop: '8px' } }, 'Add the people you live with, then share chores, supplies and costs with them.') : null));
  if (folks.length) {
    out.push(h('div', { class: 'card', 'data-fold': 'flat.tally' }, h('div', { class: 'title' }, 'Last 30 days'), h('div', { class: 'ho-tally' }, everyone.map(p => { const n = t[p.id] || 0;
      return h('div', { class: 'ho-trow' }, h('span', { class: 'ho-tname' }, p.name), h('span', { class: 'ho-bar' }, h('i', { style: { width: `${Math.round(n / top * 100)}%` } })), h('b', {}, String(n))); })),
      h('div', { class: 'tiny dim', style: { marginTop: '6px' } }, 'Chores ticked off per person on shared rotas.')));
    out.push(h('div', { class: 'card', 'data-fold': 'flat.chores' }, h('div', { class: 'row' }, h('div', { class: 'title grow' }, 'Shared chores'), sharedChores.length ? h('button', { class: 'btn sm', onClick: shareRota }, 'Send this week') : null),
      sharedChores.length ? sharedChores.map(c => h('div', { class: 'row ch-line' }, pic(c.icon, 26), h('div', { class: 'grow ch-main' }, h('div', { class: 'name' }, c.title), h('div', { class: 'tiny dim' }, C.turnsOf(c).map(id => HO.nameOf(s, id)).join(' → '))), h('span', { class: `ho-turn${C.myTurn(c) ? ' me' : ''}` }, HO.turnText(s, c))))
        : h('div', { class: 'tiny dim' }, 'None yet. Open a chore (⋯) and pick who takes turns.')));
  }
  return out;
}
