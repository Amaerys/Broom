// Faults a second reader found in 3.1 to 3.3 (fixed in 3.3.1): danger that looked safe, wrong sums, Undo and two devices, calendar leftovers.
// TZ=Asia/Riyadh JSDOM_DIR=/folder/with/jsdom node test/faults.mjs   (made-up people)
import { boot, $, $$, text, press, wait, byText, closeAll, ok, done } from './dom.mjs';
import * as SEED from './lab/seed.js';
const NOW = '2026-12-24T14:30:00+03:00', st = SEED.seed('busy', new Date(NOW)), visit = { date: '2026-12-27', start: 600, mins: 120, eventId: 'EV1', calendarId: 'primary', key: 'K1' };
const rep = { thing: '', room: '', icon: 'wrench', type: '', date: '2026-12-20', status: 'open', danger: false, when: null, fixedAt: '', by: '', cost: 0, paidBy: '', warranty: '', note: '', at: 5 };
st.things.h1 = { id: 'h1', name: 'Heater X', kind: 'heater', icon: 'heater', room: '', care: [], stop: null, at: 5 };
st.repairs.v1 = { ...rep, id: 'v1', title: 'Noise', status: 'booked', when: visit };
st.repairs.d1 = { ...rep, id: 'd1', title: 'Spark thing', danger: true, fixedAt: '2026-12-20', by: 'Ali', cost: 300, warranty: '2027-06-20' };
st.bills.b9 = { id: 'b9', title: 'Water shared', icon: 'tap', kind: 'bill', amount: 90, every: 1, due: '2026-11-10', day: 10, remind: 3, paid: [], split: ['me', 'p1', 'p2'], payer: 'me', at: 5 };
st.bills.b8 = { id: 'b8', title: 'Gym for now', icon: 'dumbbell', kind: 'bill', amount: 100, every: 1, due: '2026-12-28', day: 28, remind: 3, paid: [], until: '2026-12-20', at: 5 };
await boot({ time: NOW, store: { 'calamansi.state.v1': st, 'calamansi.shifts': SEED.shifts(new Date(NOW)) } });
const J = new URL('../docs/js/', import.meta.url).href;
const [ST, M, MU, LU, CO, OB, HUB, L, RM, HO, TK, U] = await Promise.all(['store', 'memory', 'memory-ui', 'life-ui', 'costs', 'onebox', 'hub', 'life', 'rooms', 'house', 'take', 'util'].map(x => import(`${J}${x}.js`)));
const S = () => ST.get(), top = () => $$('.sheet').pop(), save = (t = 'Save') => press(byText('.btn', t, top()), 250), now = new Date();
const empty = () => ST.sanitize({ chores: {}, settings: {}, deleted: {} });

// danger
const s = M.report(M.save(empty(), 'things', { id: 't', name: 'Heater', kind: 'heater' }), { id: 'r', title: 'A shock', thing: 't', danger: true }), f = M.fixed(s, 'r', { checked: true });
ok('a professional’s word brings it back', !M.thing(f, 't').stop && f.repairs.r.status === 'done');
let again = M.reopen(f, 'r');
ok('broke again: out of use again', !!M.thing(again, 't').stop && !again.repairs.r.checked);
ok('and "fixed" alone is not enough', !!M.thing(M.fixed(again, 'r', {}), 't').stop);
again = M.editRepair(f, 'r', { status: 'open' });
ok('the same through the edit sheet', !!M.thing(again, 't').stop && !again.repairs.r.checked);
const older = { ...s, things: { t: { ...s.things.t, stop: null } } };
ok('an older copy of the device does not make it safe', !!M.things(older, now)[0].stop && M.needs(older, now)[0].kind === 'stop');
ok('a temporary device past its day still shows its danger', M.needs(M.patch(s, 'things', 't', { until: '2026-01-01' }), now)[0]?.danger);
const o = M.report(s, { id: 'x', title: 'No hot water', thing: 't' });
ok('another repair does not clear it', !!M.thing(M.fixed(o, 'x', {}), 't').stop);
ok('nor does fixing it after the entry is gone', !!M.thing(M.fixed(M.removeAll(o, 'repairs', 'r').s, 'x', {}), 't').stop);
let loose = M.save(empty(), 'repairs', { id: 'q', title: 'Hot socket', danger: true });
for (const d of [1, 6]) {
  const n = M.needs(M.patch(loose, 'repairs', 'q', { status: 'booked', when: { date: U.keyOf(U.addDays(now, d)), start: 600, mins: 60 } }), now);
  ok(`a visit in ${d} days does not hide a danger`, n[0]?.danger && n[0].when);
}
loose = M.editRepair(M.save(loose, 'things', { id: 't', name: 'Socket' }), 'q', { thing: 't' });
ok('its device chosen later is stopped', !!M.thing(loose, 't').stop);

// sums
for (const [t, h] of [['1,250', 125000], ['1,250.50', 125050], ['11,5', 1150], ['11.5', 1150], ['1.250,50', 125050], ['١٬٢٥٠', 125000], ['', 0]]) ok(`"${t}"`, CO.hal(t) === h, CO.hal(t));
const bill = (x) => L.saveBill(empty(), { id: 'b', title: 'Mobile', amount: 100, every: 1, due: '2026-12-28', ...x });
ok('a bill split between others is not mine', L.monthly(bill({ split: ['p1', 'p2'] })) === 0 && L.monthly(bill({ split: ['me', 'p1'] })) === 50);
ok('no dates after the last day', HUB.buildDates(bill({ until: '2027-01-12' }), now).filter(d => d.kind === 'bill').length === 1);
const odd = OB.take(bill({}), { id: 'zz1', to: 'calamansi', type: 'bill-paid', date: '2026-12-24', data: { title: 'Mobile screen repair', sar: 450 }, raw: '' });
ok('a longer name is asked, not guessed', (odd?.s || bill({})).bills.b.due === '2026-12-28');

// two devices
const base = { ...HO.addPerson(empty(), 'Bo'), updatedAt: 1 };
const A = { ...HO.addPerson(base, 'Cy'), updatedAt: 2, stamps: { 'settings:house': 2 } }, B = { ...RM.addRoom(base, 'desk', 'Attic'), updatedAt: 3, stamps: { 'settings:house': 3 } };
for (const m of [ST.mergeStates(A, B), ST.mergeStates(B, A)]) ok('a flatmate here, a room there: both stay', HO.people(m).some(p => p.name === 'Cy') && RM.rooms(m).some(r => r.name === 'Attic'), HO.people(m).map(p => p.name).join());
const moved = { ...HO.removePerson(A, HO.people(A).find(p => p.name === 'Bo').id), updatedAt: 9, stamps: { 'settings:house': 9 } };
ok('who moved out stays out', !HO.people(ST.mergeStates(moved, B)).some(p => p.name === 'Bo'));
const room = RM.rooms(B).find(r => r.name === 'Attic').id, less = { ...RM.removeRoom(B, room), updatedAt: 9, stamps: { 'settings:house': 9 } };
ok('a removed room stays removed', !RM.rooms(ST.mergeStates(less, B)).some(r => r.id === room) && !RM.rooms(ST.mergeStates(B, less)).some(r => r.id === room));
const two = M.save(empty(), 'things', { id: 't', name: 'AC', care: [{ id: 'a', title: 'A', every: 30 }, { id: 'b', title: 'B', every: 30 }] });
const c1 = { ...M.careDone(two, 't', 'a', '2026-12-20'), updatedAt: 2 }; await wait(5);
const c2 = { ...M.careDone(two, 't', 'b', '2026-12-21'), updatedAt: 3 }, cm = ST.mergeStates(c1, c2).things.t.care;
ok('two checks on two devices', cm[0].last === '2026-12-20' && cm[1].last === '2026-12-21', JSON.stringify(cm));

// Undo leaves in what a sync brought
const before = S();
ST.update(x => CO.saveCost(x, { id: 'mine', title: 'Mine', amount: 10, paidBy: 'me', who: ['me', 'p1'] }));
ST.replaceState(CO.saveCost(S(), { id: 'other', title: 'Theirs', amount: 20, paidBy: 'p1', who: ['me', 'p1'] }));
const back = ST.rebase(before);
ok('Undo keeps what a sync brought', !!back.costs.other && !back.costs.mine);
ST.replaceState(back, { bump: true, exact: S() });
ok('and does not mark it as removed', !!S().costs.other && !S().deleted['cost:other'] && !!S().deleted['cost:mine']);

// a file with facts
const r = TK.readAdd({ app: 'calamansi', kind: 'broom-add', contract: 1, title: 'T', supplies: [{ id: 'ex-soap', name: 'Soap', bought: ['2026-12-01'] }], things: [{ id: 'ex-drill', title: 'Drill' }], repairs: [{ id: 'ex-door', name: 'Door' }] }, empty()), g = r.ok ? TK.applyAdd(empty(), r.items) : {};
ok('the app’s own shapes are read', !!g.supplies?.['ex-soap'] && !!g.things?.['ex-drill'] && !!g.repairs?.['ex-door']);

// on the screen
MU.thingEdit(S().things.h1); await wait();
ST.replaceState(M.report(S(), { id: 'rx', title: 'A shock', thing: 'h1', danger: true })); await save();
ok('an open sheet does not put it back in use', !!S().things.h1.stop); await closeAll();
MU.repairSheet('d1'); await wait(); await press(byText('.btn', 'It’s fixed', top())); await press($('.mm-safe', top())); await save();
ok('the word later keeps the warranty and the day', S().repairs.d1.warranty === '2027-06-20' && S().repairs.d1.fixedAt === '2026-12-20' && S().repairs.d1.status === 'done', JSON.stringify(S().repairs.d1)); await closeAll();
MU.repairSheet('v1'); await wait(); await press(byText('.btn', 'It’s fixed', top())); await save();
ok('fixed: the visit is over', !S().repairs.v1.when);
await press(byText('.t-btn', 'Undo'), 250);
ok('Undo plans the visit again', S().repairs.v1.when?.date === '2026-12-27' && S().repairs.v1.when.eventId !== 'EV1', JSON.stringify(S().repairs.v1.when)); await closeAll();
LU.billSheet(L.billList(S()).find(x => x.id === 'b8')); await wait();
$('input', $$('.field', top()).find(x => /Only until/.test(text(x)))).value = '2027-06-30'; await save();
ok('a finished temporary bill can go on', !L.billList(S()).find(x => x.id === 'b8').done); await closeAll();
await press($('nav.tabs button[data-view=today]')); await press($('.td-line[data-bill=b9] .ch-tick'), 250);
ok('a shared bill two months behind asks for each month', S().bills.b9.due === '2026-11-10' && !!top()); await closeAll();
done('faults');
