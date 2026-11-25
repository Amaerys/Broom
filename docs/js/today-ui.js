// Today: your day at home in one screen — the shift (from Mandarin) and what it means at home, chores due, supplies to buy, bills,
// and a card each from Zest (food) and Autolime (the car), read from their status.json. Cards follow your order (Customise › Today).
import { h, toast, keyOf, fromKey, addDays, fmtDate, DAY_NAMES, MONTHS } from './util.js';
import * as HU from './home-ui.js';
import * as HO from './house.js';
import * as OT from './others.js';
import * as L from './life.js';
import * as D from './day.js';
import * as CZ from './custom.js';

let ctx = null;
export function initToday(c) { ctx = c; }
const S = () => ctx.S();
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
const hm = (m) => `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;

/** One plain sentence about what today's shift means at home. */
export function dayTip(dk) {
  const sh = dk.shift;
  switch (dk.kind) {
    case 'day': return `12-hour day until ${hm(sh.end)}: a quick breakfast, lunch packed, and something fast when you get home.`;
    case 'evening': return `Shift from ${hm(sh.start)}: a proper meal before you go, dinner packed.`;
    case 'first-night': return `Night from ${hm(sh.start)}: rest this afternoon, eat around ${hm(sh.start - 150)} and pack the night meal. No chores right before it.`;
    case 'night': return `Coming off a night and back on at ${hm(sh.start)}: sleep first, something light now, a proper meal when you wake.`;
    case 'postnight': return 'After the night: something light, then sleep. Nothing heavy; chores can wait for the afternoon.';
    case 'leave': return 'On leave: a good day for the big chores and a proper cook.';
    case 'unknown': return 'Mandarin hasn’t shared today’s shift: planned like a day off.';
    default: return 'Day off: the best day for chores, the shop and a batch cook.';
  }
}
function dayCard() {
  const now = new Date(), dk = D.dayKind(now), sh = dk.shift, blocks = ctx.planBlocks(keyOf(now));
  const tomorrow = D.dayKind(addDays(now, 1));
  return h('div', { class: 'card hero td-day' },
    h('div', { class: 'row' }, h('div', { class: 'grow' }, h('div', { class: 'title' }, D.KIND_LABEL[dk.kind]), sh.status === 'work' ? h('div', { class: 'td-shift' }, D.shiftText(sh), sh.site ? h('span', { class: 'tiny dim' }, ` · ${sh.site}`) : null) : null), h('span', { class: `td-badge k-${dk.kind}` }, dk.kind === 'off' ? '🌿' : dk.kind === 'day' ? '☀️' : /night/.test(dk.kind) ? '🌙' : dk.kind === 'leave' ? '🏖️' : '❔')),
    h('div', { class: 'small', style: { marginTop: '6px' } }, dayTip(dk)),
    tomorrow.kind === 'first-night' && dk.kind !== 'first-night' && dk.kind !== 'night' ? h('div', { class: 'tiny dim', style: { marginTop: '6px' } }, `Tomorrow is a night (${D.shiftText(tomorrow.shift)}): cook today for the packed meals.`) : null,
    blocks.length ? h('div', { class: 'td-blocks' }, blocks.map(b => h('div', { class: 'tiny' }, `🍊 Citrus planned ${b.start}${b.end ? `–${b.end}` : ''}: ${String(b.title).replace(/^Calamansi:\s*/, '')}`))) : null);
}
function suppliesCard() {
  const need = HO.needed(S()); if (!need.length) return null;
  return h('div', { class: 'card' }, h('div', { class: 'row' }, h('div', { class: 'title grow' }, `To buy for the flat · ${need.length}`), h('button', { class: 'btn sm ghost', onClick: () => ctx.go('home', 'supplies') }, 'Supplies')),
    h('div', { class: 'small' }, need.slice(0, 8).map(x => `${x.icon} ${x.name}${x.level === 'out' ? ' (out)' : ''}`).join(' · ')));
}
function billsCard() {
  const s = S(), now = new Date(), bills = L.billsDue(s, now); if (!bills.length) return null;
  return h('div', { class: 'card' }, h('div', { class: 'row' }, h('div', { class: 'title grow' }, 'Bills'), h('button', { class: 'btn sm ghost', onClick: () => ctx.go('life', 'bills') }, 'Open')),
    bills.slice(0, 4).map(b => { const st = L.billState(b, now); return h('div', { class: 'row td-line' }, h('span', {}, b.icon), h('span', { class: 'grow small' }, b.title, b.amount ? h('span', { class: 'tiny dim' }, ` · ${b.amount} SAR`) : null), h('span', { class: `tiny ch-status ${st.cls === 'soon' ? 'due' : st.cls}` }, st.text),
      h('button', { class: 'btn sm', onClick: () => { const before = S(); ctx.update(st2 => L.payBill(st2, b.id, now)); ctx.render(); toast(`${b.title} paid`, 'ok', { action: { label: 'Undo', run: () => ctx.undoTo(before) } }); } }, '✓')); }));
}
/** Food today, from Zest's status.json: what is planned, the shopping list, protein so far. Tap → Zest. */
function foodCard() {
  const z = ctx.other('zest');
  if (!z) return h('a', { class: 'card td-app td-zest', href: OT.zestLink('today') }, h('span', { class: 'td-app-ic' }, '🍋'), h('span', { class: 'grow' }, h('b', {}, 'Food is in Zest now'), h('span', { class: 'tiny dim' }, ' · recipes, meal plan, fridge, shopping')), h('span', {}, '→'));
  const lines = [];
  if (z.meals.length) lines.push(z.meals.map(m => `${m.done ? '✓ ' : ''}${m.label}: ${m.title}`).join(' · '));
  else if (z.summary) lines.push(z.summary);
  if (z.shopping.open) lines.push(`🛒 ${z.shopping.open} on the list${z.shopping.items.length ? `: ${z.shopping.items.slice(0, 4).join(', ')}` : ''}`);
  if (z.fridge.length) lines.push(`🧊 use soon: ${z.fridge.map(f => f.name).join(', ')}`);
  if (z.protein.goal) lines.push(`💪 protein ${z.protein.today} / ${z.protein.goal} g`);
  return h('a', { class: 'card td-app td-zest', href: OT.zestLink('today') }, h('div', { class: 'row' }, h('span', { class: 'td-app-ic' }, '🍋'), h('div', { class: 'title grow' }, 'Food · Zest'), h('span', { class: 'tiny dim' }, 'Open →')),
    lines.map(l => h('div', { class: 'small td-line' }, l)));
}
/** The car, from Autolime's status.json: the most urgent thing, the service day, the trip. Tap → Autolime. */
function carCard() {
  const a = ctx.other('autolime');
  if (!a) return h('a', { class: 'card td-app td-autolime', href: OT.autolimeLink('dash') }, h('span', { class: 'td-app-ic' }, '🚗'), h('span', { class: 'grow' }, h('b', {}, 'The car is in Autolime now'), h('span', { class: 'tiny dim' }, ' · service, papers, fuel, the trip')), h('span', {}, '→'));
  const now = new Date(), days = (k) => Math.round((fromKey(k) - new Date(now.getFullYear(), now.getMonth(), now.getDate())) / 864e5);
  const lines = [a.summary || a.next?.title || 'All good'];
  if (a.plan && days(a.plan.date) >= 0) lines.push(`🔧 Service ${fmtDate(fromKey(a.plan.date))} (in ${plural(days(a.plan.date), 'day')})${a.plan.items ? ` · ${plural(a.plan.items, 'item')}` : ''}`);
  if (a.trip && days(a.trip.date) >= 0) lines.push(`🛣️ ${a.trip.name || 'Road trip'} from ${fmtDate(fromKey(a.trip.date))}`);
  return h('a', { class: 'card td-app td-autolime', href: OT.autolimeLink('dash') }, h('div', { class: 'row' }, h('span', { class: 'td-app-ic' }, '🚗'), h('div', { class: 'title grow' }, `${a.car.name} · Autolime`), h('span', { class: 'tiny dim' }, 'Open →')),
    lines.map(l => h('div', { class: 'small td-line' }, l)));
}
function actionsCard() {
  return h('div', { class: 'card td-acts' }, h('div', { class: 'title' }, 'Quick'), h('div', { class: 'row wrap' },
    h('button', { class: 'btn sm', onClick: () => HU.editSheet(null) }, '🧹 New chore'), h('button', { class: 'btn sm', onClick: () => ctx.go('home', 'supplies') }, '🧴 Supplies'),
    h('a', { class: 'btn sm', href: OT.zestLink('shop') }, '🛒 Shopping (Zest)'), h('a', { class: 'btn sm', href: OT.zestLink('plan') }, '🍱 Meals (Zest)'), h('a', { class: 'btn sm', href: OT.autolimeLink('dash') }, '🚗 Car (Autolime)')));
}
export function renderToday() {
  const now = new Date(), c = CZ.custom(S());
  const head = h('div', { class: 'td-head' }, h('h1', {}, `${DAY_NAMES[now.getDay()]} ${now.getDate()} ${MONTHS[now.getMonth()]}`), h('div', { class: 'small muted' }, `${fmtDate(now)} · ${ctx.summary()}`));
  const make = { day: dayCard, chores: HU.todayCard, supplies: suppliesCard, bills: billsCard, food: foodCard, car: carCard, actions: actionsCard };
  const cards = c.today.sections.order.filter(id => !c.today.sections.hidden.includes(id)).map(id => { try { return make[id]?.(); } catch (e) { console.error(id, e); return h('div', { class: 'card warn tiny' }, `This card could not be shown (${String(e.message).slice(0, 60)})`); } }).filter(Boolean);
  const calm = !HU.todayCard() && !HO.needed(S()).length && !L.billsDue(S(), now).length;
  return [head, ...cards, calm ? h('div', { class: 'tiny dim', style: { margin: '6px 2px 12px' } }, 'No chores due, nothing to buy, no bills waiting. 🍋') : null];
}
void fromKey; void plural;
