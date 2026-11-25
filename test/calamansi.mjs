// Calamansi's logic without a browser: your day from Mandarin's shifts.json, chores around shifts and shared with flatmates,
// household supplies, bills, the hub file for Citrus, the links and cards for Zest and Autolime, the migration from Citrus and the
// merge of two devices. Made-up data only. Run: node test/calamansi.mjs
import * as R from '../docs/js/roster.js';
import * as D from '../docs/js/day.js';
import * as C from '../docs/js/chores.js';
import * as L from '../docs/js/life.js';
import * as HO from '../docs/js/house.js';
import * as HUB from '../docs/js/hub.js';
import * as MIG from '../docs/js/migrate.js';
import * as CZ from '../docs/js/custom.js';
import { mergeStates, sanitize } from '../docs/js/store.js';
import { checkBackup } from '../docs/js/backup-check.js';
import { checker } from './helpers-node.mjs';
import { shifts, state } from './fixture.mjs';

const { check, bad } = checker();
const NOW = new Date(2026, 10, 16, 9, 30);   // Mon 16/11/2026 09:30 (TZ=Asia/Riyadh)
const day = (n) => new Date(2026, 10, n), k = (n) => `2026-11-${String(n).padStart(2, '0')}`;
const S0 = sanitize(JSON.parse(JSON.stringify(state)));
const OWN = ['airfryer', 'oven', 'microwave'];

import * as OT from '../docs/js/others.js';
console.log('your day from Mandarin');
check(R.set(shifts, { keep: false }), 'shifts.json is accepted');
check(D.dayKind(day(16)).kind === 'day' && D.dayKind(day(16)).long, 'a D1 day is a long day shift');
check(D.dayKind(day(19)).kind === 'first-night' && D.dayKind(day(19)).stretch === 3, '19/11 is the first of three nights');
check(D.dayKind(day(20)).kind === 'night' && D.dayKind(day(20)).afterNight, '20/11 is a night after a night');
check(D.dayKind(day(22)).kind === 'postnight', '22/11 (off after the last night) is a day after a night');
check(D.dayKind(day(25)).kind === 'leave' && D.dayKind(new Date(2026, 11, 20)).kind === 'unknown', 'leave, and days past the roster are unknown');
const w19 = D.freeWindows(day(19)); check(w19.length === 1 && w19[0][0] >= 14 * 60 && w19[0][1] <= 20 * 60 - 90, `before a night only the afternoon is free (${w19.map(w => w.join('–'))})`);
const w22 = D.freeWindows(day(22)); check(w22[0][0] >= 16 * 60, 'after the last night you sleep ~8 h before anything');

console.log('chores');
const lau = S0.chores.c1;
const slots = C.suggestSlots(S0, lau, { now: NOW, count: 4 });
check(slots.length > 0 && slots.every(x => !(x.key === k(19) && x.start + 120 > 20 * 60 - 90)), 'a 2-hour chore is never put right before a night');
check(slots.every(x => !(x.after && x.start >= 20 * 60)), 'a 2-hour chore is not put after a 12-hour day');
let s = C.markDone(S0, 'c1', k(16));
check(s.chores.c1.lastDone === k(16) && s.chores.c1.hist.includes(k(16)) && s.chores.c1.next === null, 'done: last-done and history move on');
s = C.moveDone(s, 'c1', k(16), k(15)); check(s.chores.c1.lastDone === k(15) && !s.chores.c1.hist.includes(k(16)), '“It was yesterday” moves the tick');
check(C.doneSince(S0, k(15)) === 1 && C.doneSince(S0, k(1)) === 5, 'chores done since a date count every tick');
check(C.dueSoon(S0, NOW).some(x => x.c.id === 'c1' && x.late === 2), 'laundry is two days late');

console.log('bills');
check(L.addMonths('2026-01-31', 1) === '2026-02-28' && L.addMonths('2026-11-16', 12) === '2027-11-16', 'months add like a calendar');
check(L.billsDue(S0, NOW).map(b => b.id).join() === 'b2,b1', 'rent (overdue) and electricity (in 2 days) are due; the subscription is not yet');
const paid = L.payBill(S0, 'b2', NOW);
check(paid.bills.b2.due === '2026-12-14' && paid.bills.b2.paid.includes(k(16)), 'paying rent moves it to next month and logs it');
const once = L.payBill(L.saveBill(S0, { id: 'o', title: 'Visa fee', every: 0, due: k(20) }), 'o', NOW);
check(once.bills.o.done && !L.billsDue(once, NOW).some(b => b.id === 'o'), 'a one-off is finished once paid');
check(L.monthly(S0) === 2850, 'about 2850 SAR a month');

console.log('status.json for Citrus (home only since 2.0)')
const st = HUB.buildStatus(S0, NOW);
check(st.app === 'calamansi' && st.contract === 2 && st.url.startsWith('https://') && st.color && st.icon, 'contract v2 header');
check(/chores? due/.test(st.summary) && /to buy for the flat/.test(st.summary), `summary: "${st.summary}"`);
check(st.summary.length <= 140 && st.pending.length <= 10 && st.inbox.length <= 25 && st.metrics.length <= 12 && st.actions.length <= 6, 'within the caps');
check(st.inbox.some(i => i.id === `bill-b2-${k(14)}` && i.date === k(16) && i.type === 'task') && st.inbox.every(i => i.id.startsWith('bill-')), 'bills become dated tasks with stable ids; nothing about the car');
check(HUB.buildStatus(S0, NOW).inbox.map(i => i.id).join() === st.inbox.map(i => i.id).join(), 'the same day gives the same ids');
check(!st.asks.length && !st.extra.meals && !st.extra.shopping && !st.extra.car && st.extra.chores.length && st.extra.supplies.need[0].name === 'Dish soap' && st.extra.supplies.need[0].since === k(15), 'extra: chores, supplies, bills only — no meals, list or car (Zest and Autolime own them)');
check(!st.metrics.some(m => /meal|food|shopping/.test(m.key)) && st.metrics.find(m => m.key === 'chores-week').value === 1, 'metrics: home only');
const sj = JSON.stringify(st); check(!/Old test|Test Camry|1M8GDM9AXKP042788|Likes/.test(sj) && st.actions.every(a => a.url.startsWith(HUB.SITE_URL)), 'the old kitchen/car copy and notes never reach the hub; only its own links');

console.log('taking over from Citrus');
const citrus = { updatedAt: 1, rotas: { r: {} }, tasks: { t: { title: 'not home' } }, friends: { f: { name: 'x' } }, chores: { a: { title: 'Laundry', icon: '🧺', every: 4, mins: 120, lastDone: k(12), at: 5 }, b: { title: 'Ironing', every: 7, mins: 40, at: 5 }, bad: 'nope' }, deleted: { 'chore:z': Date.now() - 864e5, 'friend:f': Date.now() - 864e5 }, settings: { alarmPlan: 30 } };
const mig = MIG.applyMigration(sanitize({ app: 'calamansi', chores: {}, settings: {} }), citrus);
check(mig.changed && Object.keys(mig.state.chores).length === 2 && mig.state.chores.a.hist[0] === k(12), 'chores come over, with history from last-done');
check(!mig.state.tasks && !mig.state.friends && !mig.state.rotas && mig.state.deleted['chore:z'] && !mig.state.deleted['friend:f'], 'nothing else of Citrus comes, only chore tombstones');
check(mig.state.settings.alarmPlan === 30 && mig.state.migrated.counts.chores === 2, 'the alarm setting comes too; recorded');
const again = MIG.applyMigration(mig.state, citrus);
check(Object.keys(again.state.chores).length === 2, 'running it twice changes nothing');
const mine = C.updateChore(mig.state, 'a', { title: 'Laundry (mine)' });
check(MIG.applyMigration(mine, citrus).state.chores.a.title === 'Laundry (mine)', 'a newer local edit wins over Citrus');
check(MIG.looksLikeCitrus(citrus) && !MIG.looksLikeCitrus(state), 'a Citrus backup is told apart from Calamansi’s own');


console.log('storage and two devices');
const dirty = sanitize({ recipes: { a: { title: 'ok', ingredients: 'x', machines: 'no' }, b: 'junk', c: {} }, meals: { m: { date: 'nope' }, n: { date: k(16), slot: 'dinner' } }, chores: { c: { title: 'x', hist: 'no' } } });
check(dirty.recipes.a && Array.isArray(dirty.recipes.a.ingredients) && !Object.keys(dirty.recipes.a.machines).length && !dirty.recipes.b && !dirty.recipes.c, 'bad recipes are dropped or repaired');
check(!dirty.meals.m && dirty.meals.n && Array.isArray(dirty.chores.c.hist), 'a meal without a day is dropped');
const A = { ...S0, updatedAt: 10, recipes: { ...S0.recipes, rA: { id: 'rA', title: 'From phone', ingredients: [], steps: [], tags: [], at: 20 } } };
const B = { ...S0, updatedAt: 11, pantry: { ...S0.pantry }, deleted: { 'food:p1': Date.now() } }; delete B.pantry.p1;
const m = mergeStates(A, B);
check(m.recipes.rA && !m.pantry.p1 && m.chores.c1, 'a recipe added on one device and food used on the other both stay');
const C1 = { ...S0, updatedAt: 50, shopping: { ...S0.shopping, s1: { ...S0.shopping.s1, done: true, at: Date.parse('2026-11-16T07:00:00Z') } } };
check(mergeStates(S0, C1).shopping.s1.done, 'the newer tick wins');


console.log('backups and settings');
check(checkBackup({ app: 'clementine', friends: {} }).ok === false, 'another app’s backup is refused');
const cb = checkBackup({ ...S0, friends: { x: {} }, recipes: { ...S0.recipes, bad: 7 } });
check(cb.ok && !cb.state.friends && !cb.state.recipes.bad && cb.dropped.length === 2, 'a backup is cleaned before it is restored');
const cz = CZ.custom({ settings: { custom: { kitchen: { machines: ['airfryer'] }, tabs: { hidden: ['today', 'life'], order: ['kitchen', 'life', 'home'] } } } });
check(!cz.kitchen && cz.tabs.hidden.join() === 'life' && cz.tabs.order.join() === 'life,home,today' && cz.today.sections.order.includes('food') && cz.today.sections.order.includes('car'), 'settings are cleaned: old kitchen settings and tabs drop out, Today always shown');

{
console.log('\nthe flat: turns and supplies (made-up flatmates)');
let fl = sanitize({ app: 'calamansi', chores: {}, shopping: {}, settings: {} });
fl = HO.addPerson(fl, 'Flatmate A'); fl = HO.addPerson(fl, 'Flatmate B'); fl = HO.addPerson(fl, 'flatmate a');
const [pa, pb] = HO.people(fl);
check(HO.people(fl).length === 2 && pa.name === 'Flatmate A', 'flatmates are added once (same name twice is ignored)');
fl = C.addChore(fl, { id: 'bins', title: 'Take the bins out', every: 3, mins: 10, lastDone: k(14), turns: ['me', pa.id, pb.id] }, NOW);
fl = C.addChore(fl, { id: 'mine', title: 'Iron scrubs', every: 7, mins: 40, lastDone: k(1) }, NOW);
check(C.shared(fl.chores.bins) && !C.shared(fl.chores.mine) && C.whoseTurn(fl.chores.mine) === 'me', 'a chore with flatmates is shared; one without is yours');
check(C.whoseTurn(fl.chores.bins) === 'me', 'nobody has done it yet → the first in the rota');
fl = C.markDone(fl, 'bins', k(15)); check(C.whoseTurn(fl.chores.bins) === pa.id && fl.chores.bins.doneBy.at(-1)[1] === 'me', 'you did it → Flatmate A is next');
fl = C.markDone(fl, 'bins', k(16), pa.id); check(C.whoseTurn(fl.chores.bins) === pb.id, 'A did it → B is next');
fl = C.markDone(fl, 'bins', k(16), 'me'); check(C.whoseTurn(fl.chores.bins) === pa.id, 'you covered for B → the turn goes on from you');
check(C.doneSince(fl, k(15)) === 2 && C.doneSince(fl, k(15), { mineOnly: true }) === 2 && C.doneSince(S0, k(1), { mineOnly: true }) === 5, 'Citrus counts only your own ticks');
check(C.tally(fl, k(1))[pa.id] === 1 && C.tally(fl, k(1)).me === 2, 'who did what');
const fm = C.moveDone(fl, 'bins', k(16), k(15)); check(fm.chores.bins.doneBy.filter(x => x[0] === k(15)).length === 2, '“It was yesterday” moves who-did-it too');
const notMine = C.addChore(fl, { ...fl.chores.bins, lastDone: k(10) }, NOW);
check(!C.dueSoon(notMine, NOW).some(x => x.c.id === 'bins') && C.dueSoon(notMine, NOW, 1, { all: true }).some(x => x.c.id === 'bins'), 'Today and Citrus skip a flatmate’s turn');
check(/Take the bins out — Flatmate A \(overdue\)/.test(HO.rotaText(notMine, NOW)), `the WhatsApp text: ${HO.rotaText(notMine, NOW).split('\n')[1]}`);
const gone = HO.removePerson(fl, pa.id); check(HO.people(gone).length === 1 && !gone.chores.bins.turns.includes(pa.id) && gone.chores.bins.doneBy.some(x => x[1] === pa.id), 'moving out: off the list and every rota, history kept');
const mf = mergeStates(sanitize(JSON.parse(JSON.stringify({ ...fl, updatedAt: 1 }))), sanitize(JSON.parse(JSON.stringify(fl))));
check(mf.chores.bins.turns.length === 3 && mf.chores.bins.doneBy.length === 3 && mf.settings.house.people.length === 2, 'turns, who-did-it and the flatmates survive a merge');

let hs = HO.addSupply(fl, { name: 'Bin bags', icon: '🗑️' }); const bid = Object.keys(hs.supplies)[0];
hs = HO.addSupply(hs, { name: 'bin bags' }); check(Object.keys(hs.supplies).length === 1, 'a supply is added once');
hs = HO.setLevel(hs, bid, 'low', NOW); check(hs.supplies[bid].lowAt === k(16) && HO.needed(hs).length === 1 && !Object.keys(hs.shopping || {}).length, 'running low: to buy from today, and nothing is written to a shopping list (Zest owns it)');
hs = HO.setLevel(hs, bid, 'out', day(17)); check(hs.supplies[bid].lowAt === k(16), 'out after low keeps the day it was first marked');
check(HO.setLevel(hs, bid, 'ok', NOW).supplies[bid].lowAt === '', 'back to “got it” clears it');
const zb = HO.boughtFrom(hs, [{ name: 'Bin Bags', date: k(15) }]); check(!zb.stocked.length, 'a buy from before it ran low does not count');
const zb2 = HO.boughtFrom(hs, [{ name: 'bin bags', date: k(18) }, { name: 'Milk', date: k(18) }]);
check(zb2.stocked.join() === 'Bin bags' && zb2.state.supplies[bid].level === 'ok' && zb2.state.supplies[bid].bought.at(-1) === k(18), 'bought in Zest after it ran low → stocked here, on that day');
check(HO.markBought(hs, bid, k(16)).supplies[bid].level === 'ok', 'bought from Supplies → stocked');
let us = HO.addSupply(sanitize({ supplies: {} }), { name: 'Dish soap', bought: [k(1), k(11), k(21)] }); const uid0 = Object.keys(us.supplies)[0];
check(HO.usualDays(us.supplies[uid0]) === 10 && HO.probablyLow(us.supplies[uid0], new Date(2026, 11, 1)) && !HO.probablyLow(us.supplies[uid0], day(22)), 'it learns how long it lasts and says when it is probably low');
const st5 = HUB.buildStatus(HO.setLevel(zb2.state, bid, 'out', NOW), NOW);
check(st5.extra.supplies.need[0]?.name === 'Bin bags' && st5.metrics.some(m => m.key === 'supplies-low') && !JSON.stringify(st5).includes('Flatmate'), 'Citrus sees supplies to buy, never flatmates’ names');
check(sanitize({ supplies: { a: { name: 'x', bought: 'no' }, b: 'junk', c: {} } }).supplies.a.bought.length === 0 && !sanitize({ supplies: { b: 'junk' } }).supplies.b, 'broken supplies are repaired or dropped');
}

if (bad()) { console.log(`${bad()} check(s) FAILED`); process.exit(1); }


console.log('\nZest and Autolime');
check(OT.movedTo('recipes') === `${OT.ZEST_URL}?from=calamansi&do=recipes` && OT.movedTo('add').endsWith('do=shop') && OT.movedTo('fridge').endsWith('do=fridge') && OT.movedTo('PLAN').endsWith('do=plan'), 'old kitchen links go on to Zest');
check(OT.movedTo('car') === `${OT.AUTOLIME_URL}?from=calamansi&do=dash` && OT.movedTo('insurance').endsWith('do=papers') && OT.movedTo('trip').endsWith('do=trip'), 'old car links go on to Autolime');
check(OT.movedTo('chores') === null && OT.movedTo('bills') === null && OT.movedTo('') === null, 'home links stay here');
const zs = OT.cleanStatus({ app: 'zest', summary: 'dinner: salmon', extra: { meals: { today: [{ label: 'Dinner', title: 'Salmon', icon: '🐟', done: false }, 'junk'] }, shopping: { open: '3', items: ['Milk', 5, 'Eggs'], bought: [{ name: 'Bin bags', date: k(18) }, { name: 'x', date: 'nope' }] }, nutrition: { today: { protein: 40.4, goal: { protein: 140 } } }, fridge: [{ name: 'Yogurt', days: 1 }] } }, 'zest');
check(zs.meals.length === 1 && zs.shopping.open === 3 && zs.shopping.items.join() === 'Milk,Eggs' && zs.shopping.bought.length === 1 && zs.protein.today === 40 && zs.protein.goal === 140 && zs.fridge[0].name === 'Yogurt', 'Zest’s status is read field by field');
check(OT.cleanStatus({ app: 'autolime' }, 'zest') === null && OT.cleanStatus('x', 'zest') === null && OT.cleanStatus(null, 'autolime') === null, 'another app’s file or junk is ignored');
const as = OT.cleanStatus({ app: 'autolime', summary: 'oil in 900 km', extra: { car: { name: 'Camry' }, plan: { date: '2026-12-05', items: ['a', 'b'] }, trip: { name: 'Loop', date: '2026-12-15' }, papers: [{ kind: 'fahas', days: 141 }, { kind: 'x' }] } }, 'autolime');
check(as.car.name === 'Camry' && as.plan.items === 2 && as.trip.name === 'Loop' && as.papers.length === 1, 'Autolime’s status is read field by field');

if (bad()) { console.log(`${bad()} check(s) FAILED`); process.exit(1); }
