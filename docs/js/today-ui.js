// Today: your day at home in one screen — the shift (from Mandarin) and what it means at home, chores due, supplies to buy, bills,
// and a card each from Zest (food) and Autolime (the car), read from their status.json. Cards follow your order (Customise › Today).
import { h, toast, keyOf, fromKey, addDays, fmtDate, DAY_NAMES, MONTHS } from './util.js';
import * as HU from './home-ui.js';
import * as LU from './life-ui.js';
import * as C from './chores.js';
import * as HO from './house.js';
import * as OT from './others.js';
import * as L from './life.js';
import * as D from './day.js';
import * as CZ from './custom.js';
import { pic, plain } from './art.js';
import { hint } from './hint.js';
import { flatCard } from './flat-ui.js';
import { rescueCard } from './rescue-ui.js';
import * as MU from './memory-ui.js';
import * as MM from './memory.js';
import { oneboxCard } from './onebox-ui.js';
import { inboxCard } from './inbox.js';
import { machineCard, runningLists } from './lists-ui.js';

let ctx = null;
export function initToday(c) { ctx = c; }
const S = () => ctx.S();
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
const hm = (m) => `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;

/** The next day off the loaded rota knows about (from tomorrow), or null. The free day after your last night counts too. */
export function nextOff(now = new Date()) { for (let i = 1; i <= 14; i++) { const d = addDays(now, i), k = D.dayKind(d); if (k.kind === 'unknown') return null; if (k.kind === 'off' || k.kind === 'leave' || (k.kind === 'postnight' && k.shift.status !== 'work')) return d; } return null; }
const dayName = (d, now) => keyOf(d) === keyOf(addDays(now, 1)) ? 'tomorrow' : `${DAY_NAMES[d.getDay()]} ${fmtDate(d).slice(0, 5)}`;
/** One plain sentence about what today's shift means at home: it knows whether the shift is still ahead or behind you. */
export function dayTip(dk, now = new Date()) {
  const sh = dk.shift, mins = now.getHours() * 60 + now.getMinutes(), off = nextOff(now), wait = off ? `You are off ${dayName(off, now)}.` : '';
  switch (dk.kind) {
    case 'day': return mins >= sh.end ? `Shift done. Home can wait. ${wait}` : `At work until ${hm(sh.end)}. Nothing has to happen at home today. ${wait}`;
    case 'evening': return `Work from ${hm(sh.start)}: a small job before it, if any.`;
    case 'first-night': return mins >= sh.start ? 'On nights. Home can wait.' : `Night from ${hm(sh.start)}: rest this afternoon, no chores right before it.`;
    case 'night': return `Between nights, back on at ${hm(sh.start)}: sleep first. Home can wait.`;
    case 'postnight': return 'Last night is behind you. Sleep, then one small job at most.';
    case 'leave': return 'On leave: a good day for one of the bigger jobs.';
    case 'unknown': return ctx.hasShifts() ? 'Opus has no rota for this day yet, so Broom doesn’t guess if you are free.' : 'Your shifts show here once Opus has shared them.';
    default: return 'Day off. One job done early leaves the rest of the day to you.';
  }
}
const DAY_ART = { off: 'plant', day: 'sun', evening: 'sun', night: 'moon', 'first-night': 'moon', postnight: 'bed', leave: 'palm', unknown: 'calendar' };
/** The day in one line and one sentence: what the shift is, in words and hours, and what that means at home. */
function dayCard() {
  const now = new Date(), dk = D.dayKind(now), sh = dk.shift, blocks = ctx.planBlocks(keyOf(now)), at = now.getHours() * 60 + now.getMinutes(), on = sh.status === 'work' && at >= sh.start && at < sh.end;
  return h('div', { class: `card td-day k-${dk.kind}`, 'data-fold': 'today.day' }, h('div', { class: 'row' }, pic(DAY_ART[dk.kind] || 'calendar', 46, { cls: 'td-badge' }),
    h('div', { class: 'grow' }, h('div', { class: 'title td-kind' }, dk.kind === 'unknown' ? 'Rota not loaded' : D.KIND_LABEL[dk.kind], sh.status === 'work' ? h('span', { class: 'td-shift' }, `${hm(sh.start)}–${hm(sh.end)}`) : null, on ? h('span', { class: 'chip tiny-chip' }, 'now') : null), h('div', { class: 'small' }, dayTip(dk, now).trim()))),
    blocks.length ? h('div', { class: 'td-blocks' }, blocks.map(b => h('div', { class: 'small' }, h('b', {}, `${b.start}${b.end ? `–${b.end}` : ''}`), ` ${plain(String(b.title).replace(/^\W*(Broom|Calamansi):\s*/, ''))}`, h('span', { class: 'tiny dim' }, ' · planned in Citrus')))) : null);
}

// ───────────────────────── starting: a few small jobs, and the dates that matter, one tap each
const planText = (c, now) => c.next ? (c.next.date === keyOf(now) ? 'today' : dayName(fromKey(c.next.date), now)) : 'added';
/** Until two chores and one date are in, Today starts with them instead of an empty floor. */
let started = 0;   // stays up for this visit once touched, so it doesn't vanish under your thumb
function startCards() {
  const s = S(), now = new Date(), nc = Object.values(s.chores || {}), nb = Object.values(s.bills || {}); if (!started && (nc.length || nb.length || Object.keys(s.things || {}).length || Object.keys(s.repairs || {}).length)) return []; started = 1;
  const pick = (c) => { const have = nc.find(x => x.title.toLowerCase() === c.title.toLowerCase());
    return h('button', { class: `st-row${have ? ' on' : ''}`, 'aria-pressed': String(!!have), onClick: () => { const before = S(); ctx.update(st => have ? C.deleteChore(st, have.id) : C.addPlanned(st, c, { busyOf: ctx.busyOf })); ctx.render(); if (have) toast(`${c.title} taken off`, '', { action: { label: 'Undo', run: () => ctx.undoTo(before) } }); } },
      h('span', { class: 'st-ic' }, pic(c.icon, 30)), h('span', { class: 'grow' }, h('b', {}, c.title), h('span', { class: 'tiny dim' }, have ? `first time: ${planText(have, now)}` : `${c.mins} min · every ${c.every} days`)), h('span', { class: 'st-add', 'aria-hidden': 'true' }, have ? '✓' : '+')); };
  const date = (b) => { const have = nb.find(x => x.title.toLowerCase() === b.title.toLowerCase()); return h('button', { class: `chip${have ? ' sel' : ''}`, onClick: () => LU.billSheet(have || b) }, pic(b.icon, 22), `${b.title}${have ? ` · ${fmtDate(fromKey(have.due)).slice(0, 5)}` : ''}`); };
  return [h('div', { class: 'card st-card' }, h('div', { class: 'title' }, 'Small jobs, one tap each', hint('About these jobs', 'Broom finds a day off for each one, never right after a night. A second press takes it off again.')), h('div', { class: 'st-rows' }, C.STARTERS.map(pick)), nc.length ? h('button', { class: 'btn primary', style: { width: '100%', marginTop: '10px' }, onClick: () => { started = 0; ctx.render(); window.scrollTo(0, 0); } }, 'That’s enough') : null),
    h('div', { class: 'card' }, h('div', { class: 'title' }, 'Dates worth keeping', hint('About these dates', 'Type each one once. It rings on your phone’s calendar through Citrus.')), h('div', { class: 'chips' }, [...L.PAPER_PRESETS.slice(0, 3), ...L.BILL_PRESETS.slice(0, 4)].map(date))),
    ctx.signedIn() ? null : h('button', { class: 'btn ghost', style: { width: '100%' }, onClick: () => ctx.go('more') }, 'Used Broom before? Sign in and it all comes back')];
}
/** After a month away: no pile, one tap. */
function backCard() {
  const s = S(), now = new Date(), old = C.choreList(s, now).filter(c => C.stale(c, now) && C.myTurn(c) && !(c.next && c.next.date >= keyOf(now))); if (old.length < 2) return null;
  return h('div', { class: 'card st-card' }, h('div', { class: 'title' }, 'A fresh start?'), h('div', { class: 'small', style: { margin: '4px 0 12px' } }, `${old.length} chores have an old date. Spread them over your next days off?`),
    h('div', { class: 'row wrap' }, h('button', { class: 'btn primary grow', onClick: () => { const before = S(); ctx.update(st => C.freshStart(st, { busyOf: ctx.busyOf })); ctx.render(); toast('A fresh start: each on its own day', 'ok', { action: { label: 'Undo', run: () => ctx.undoTo(before) } }); } }, 'Spread them out'), h('button', { class: 'btn', onClick: () => ctx.go('home', 'chores') }, 'Show me')));
}
function suppliesCard() {
  const need = HO.neededByMe(S()), theirs = HO.needed(S()).length - need.length; if (!need.length) return null;
  return h('div', { class: 'card', 'data-fold': 'today.supplies', 'data-note': `${need.length} to buy` }, h('div', { class: 'row' }, h('div', { class: 'title grow' }, 'To buy for the flat', hint('About this list', 'Bought something? Press it and it is stocked again. The list is in Zest’s shopping list too.')), h('button', { class: 'btn sm ghost', onClick: () => ctx.go('home', 'supplies') }, need.length > 8 ? `All ${need.length}` : 'All')),
    h('div', { class: 'chips td-buy' }, need.slice(0, 8).map(x => h('button', { class: 'chip', 'aria-label': `${x.name}: bought`, onClick: () => HU.bought(x) }, pic(x.icon, 22), `${x.name}${x.level === 'out' ? ' (out)' : ''}`, h('span', { class: 'td-got', 'aria-hidden': 'true' }, '✓')))), theirs ? h('div', { class: 'tiny dim', style: { marginTop: '8px' } }, `${theirs} more ${theirs === 1 ? 'is' : 'are'} a flatmate’s turn`) : null);
}
function billsCard() {
  const s = S(), now = new Date(), bills = L.billsDue(s, now); if (!bills.length) return null;
  return h('div', { class: 'card', 'data-fold': 'today.bills', 'data-note': `${bills.length} waiting` }, h('div', { class: 'row' }, h('div', { class: 'title grow' }, 'Bills'), h('button', { class: 'btn sm ghost', onClick: () => ctx.go('life', 'bills') }, 'All')),
    bills.slice(0, 4).map(b => { const st = L.behind(b, now) >= 2 ? { cls: 'due', text: `${L.behind(b, now)} not ticked` } : L.billState(b, now); return LU.billLine(b, st,
      () => LU.settle(b, L.behind(b, now) >= 2)); }));
}
/** Food today, from Zest's status.json: what is planned, the shopping list, protein so far. Tap → Zest. */
function foodCard() {
  const z = ctx.other('zest');
  if (!z) return null;
  const lines = [], fresh = !z.day || z.day === keyOf(new Date());   // yesterday's meals and protein are not today's
  if (!fresh) lines.push('Open Zest for today’s meals'); else if (z.meals.length) lines.push(z.meals.map(m => `${m.done ? '✓ ' : ''}${plain(m.label)}: ${plain(m.title)}`).join(' · '));
  else if (z.summary) lines.push(plain(z.summary));
  if (z.shopping.open) lines.push(`Shopping list: ${z.shopping.items.length ? `${z.shopping.items.slice(0, 4).map(plain).join(', ')}${z.shopping.open > 4 ? ` and ${z.shopping.open - 4} more` : ''}` : z.shopping.open}`);
  if (z.fridge.length) lines.push(`Use soon: ${z.fridge.map(f => plain(f.name)).join(', ')}`);
  if (fresh && z.protein.goal) lines.push(`Protein ${z.protein.today} / ${z.protein.goal} g`);
  return h('a', { class: 'card td-app td-zest', href: OT.zestLink('today') }, h('div', { class: 'row' }, pic('plate', 34), h('div', { class: 'title grow' }, 'Food'), h('span', { class: 'tiny dim' }, 'Zest →')),
    lines.map(l => h('div', { class: 'small td-line' }, l)));
}
/** The car, from Autolime's status.json: the most urgent thing, the service day, the trip. Tap → Vehicular. */
function carCard() {
  const a = ctx.other('autolime');
  if (!a) return null;
  const now = new Date(), days = (k) => Math.round((fromKey(k) - new Date(now.getFullYear(), now.getMonth(), now.getDate())) / 864e5);
  const fresh = !a.day || a.day === keyOf(now), lines = fresh ? [plain(a.summary || a.next?.title) || 'All good'] : [];   // an old "service in 3 days" would argue with the date below
  if (a.plan && days(a.plan.date) >= 0) lines.push(`Service ${fmtDate(fromKey(a.plan.date))} (in ${plural(days(a.plan.date), 'day')})${a.plan.items ? ` · ${plural(a.plan.items, 'item')}` : ''}`);
  if (a.trip && days(a.trip.date) >= 0) lines.push(`${plain(a.trip.name) || 'Road trip'} from ${fmtDate(fromKey(a.trip.date))}`);
  if (!lines.length) lines.push('Open Vehicular for the latest');
  return h('a', { class: 'card td-app td-autolime', href: OT.autolimeLink('dash') }, h('div', { class: 'row' }, pic('car', 34), h('div', { class: 'title grow' }, plain(a.car.name)), h('span', { class: 'tiny dim' }, 'Vehicular →')),
    lines.map(l => h('div', { class: 'small td-line' }, l)));
}
function actionsCard() {
  return h('div', { class: 'card td-acts', 'data-fold': 'today.actions' }, h('div', { class: 'title' }, 'Quick'), h('div', { class: 'row wrap' },
    h('button', { class: 'btn', onClick: () => HU.editSheet(null) }, 'New chore'), h('button', { class: 'btn', onClick: () => ctx.go('home', 'supplies') }, 'Supplies'), h('button', { class: 'btn', onClick: () => ctx.go('life') }, 'Bills')));
}
/** The two apps food and the car moved to: a quiet line, not cards. */
const elsewhere = () => h('div', { class: 'td-else small muted' }, 'Food is in ', h('a', { href: OT.zestLink('today') }, 'Zest'), ', the car in ', h('a', { href: OT.autolimeLink('dash') }, 'Vehicular'), '.');
/** One column on a phone; from 900 px two that fill evenly, in your order, the picture of the flat first on the left. */
const WEIGHT = { 'today.flat': 9, 'today.chores': 6, 'today.rescue': 5, 'today.bills': 4, 'today.needs': 5 };
function arrange(cards) {
  if (cards.length < 2 || !matchMedia('(min-width: 970px), (min-width: 900px) and (min-height: 600px)').matches) return h('div', { class: 'td-cards' }, cards);
  const cols = [h('div', { class: 'td-col' }), h('div', { class: 'td-col' })], sum = [0, 0]; for (const c of cards) { const i = sum[0] <= sum[1] ? 0 : 1; cols[i].append(c); sum[i] += WEIGHT[c.dataset.fold || String(c.dataset.card || '').split('.').slice(0, 2).join('.')] || 3; }
  return h('div', { class: 'td-cards two' }, cols);
}
export function renderToday() {
  const now = new Date(), c = CZ.custom(S());
  const start = startCards(), fresh = start.length > 0, back = fresh ? null : backCard();
  const head = h('div', { class: 'td-head' }, h('h1', {}, `${DAY_NAMES[now.getDay()]} ${now.getDate()} ${MONTHS[now.getMonth()].slice(0, 3)}`));
  const make = { flat: fresh ? () => null : flatCard, rescue: rescueCard, day: dayCard, chores: back ? () => null : HU.todayCard, needs: MU.needsCard, supplies: suppliesCard, bills: billsCard, food: foodCard, car: carCard, actions: fresh ? () => null : actionsCard };
  const danger = MM.needs(S(), now).some(x => x.danger), order = c.today.sections.order.filter(id => !c.today.sections.hidden.includes(id) || (danger && id === 'needs')); if (danger) order.unshift(...order.splice(order.indexOf('needs'), 1));   // something dangerous stands on top, whatever your order
  const cards = order.map(id => { try { return make[id]?.(); } catch (e) { console.error(id, e); return h('div', { class: 'card warn tiny' }, `This card could not be shown (${String(e.message).slice(0, 60)})`); } }).filter(Boolean);
  const calm = !fresh && !back && !HU.todayCard() && !HO.neededByMe(S()).length && !L.billsDue(S(), now).length && !MM.needs(S(), now).length;
  const next = calm ? C.choreList(S(), now).filter(x => x.next && x.next.date >= keyOf(now))[0] : null;
  cards.splice(danger ? 1 : 0, 0, ...[machineCard(), oneboxCard(), runningLists()].filter(Boolean));
  return [head, inboxCard(), ...(fresh ? start : [back]), arrange(cards), calm ? HU.sweptFloor('All swept', next ? `Next: ${next.title}, ${dayName(fromKey(next.next.date), now)}.` : 'No chores due, nothing to buy, no bills waiting.') : null, elsewhere()];
}
