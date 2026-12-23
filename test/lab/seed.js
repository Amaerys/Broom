// A made-up flat for the lab and the jsdom walk, on the day it is opened. Never real names, numbers or addresses.
const key = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const add = (d, n) => { const x = new Date(d.getFullYear(), d.getMonth(), d.getDate()); x.setDate(x.getDate() + n); return x; };
/** Four days on, three off, with a stretch of two nights: day shifts 09–21, nights 21–09. Today is `now`. */
export function shifts(now) {
  const days = []; for (let i = -8; i <= 42; i++) { const d = add(now, i), p = ((i % 9) + 9) % 9, w = (t, a, b) => ({ date: key(d), kind: 'work', code: `${t}1`, type: t, site: 'Test Village', start: a, end: b });
    days.push(p <= 1 ? w('D', '09:00', '21:00') : p <= 3 ? { date: key(d), kind: 'off', code: '' } : p <= 5 ? w('N', '21:00', '09:00') : p <= 7 ? { date: key(d), kind: 'off', code: '' } : w('D', '09:00', '21:00')); }
  return { app: 'mandarin', contract: 2, updatedAt: now.toISOString(), me: { name: 'Dr Test', key: 'id:1' }, roster: { 'id:1': { name: 'Dr Test', unit: 'gp', days: {} } }, legend: {}, days };
}
export function seed(kind, now) {
  const at = +now - 3 * 864e5, k = (n) => key(add(now, n)), rec = (list) => Object.fromEntries(list.map(x => [x.id, { at, ...x }]));
  const base = { app: 'calamansi', version: 1, updatedAt: at, chores: {}, supplies: {}, bills: {}, recipes: {}, meals: {}, pantry: {}, shopping: {}, cars: {}, deleted: {}, stamps: {}, migrated: { from: 'skipped', at, counts: {} }, settings: {} };
  if (kind === 'empty') return base;
  return { ...base,
    settings: { house: { people: [{ id: 'p1', name: 'Bo' }, { id: 'p2', name: 'Cy' }] } },
    chores: rec([
      { id: 'c1', title: 'Laundry', icon: '🧺', every: 4, mins: 15, lastDone: k(-6), hist: [k(-10), k(-6)], next: null },
      { id: 'c2', title: 'Take the bins out', icon: '🗑️', every: 3, mins: 5, lastDone: k(-3), hist: [k(-3)], turns: ['me', 'p1', 'p2'], doneBy: [[k(-3), 'p2']], next: null },
      { id: 'c3', title: 'Bathroom deep clean', icon: '🚿', every: 14, mins: 45, lastDone: k(-12), hist: [k(-12)], next: { date: k(2), start: 660, mins: 45, eventId: '', calendarId: '', key: '' } },
      { id: 'c4', title: 'Clear out the fridge', icon: '🧊', every: 7, mins: 15, lastDone: k(-2), hist: [k(-2)], next: null },
      { id: 'c5', title: 'Change bed sheets', icon: '🛏️', every: 14, mins: 10, lastDone: k(-1), hist: [k(-1)], next: null },
      { id: 'c6', title: 'Room cleaning', icon: '🧹', every: 7, mins: 40, lastDone: k(-7), hist: [k(-7)], turns: ['p1', 'me'], doneBy: [[k(-7), 'me']], next: null }]),
    supplies: rec([{ id: 'h1', name: 'Dish soap', icon: '🧴', level: 'low', lowAt: k(-1), bought: [k(-30)], shared: true }, { id: 'h2', name: 'Toilet paper', icon: '🧻', level: 'ok', bought: [k(-44), k(-24), k(-4)], shared: true }, { id: 'h3', name: 'Gas cylinder', icon: '🔥', level: 'out', lowAt: k(0), bought: [k(-60)], shared: true }]),
    things: rec([
      { id: 't1', name: 'AC in my room', kind: 'ac', icon: 'ac', room: 'bedroom', where: '', brand: 'Testair', model: 'TA-18', serial: '', bought: k(-400), shop: '', price: 1450, warranty: k(20), note: '', care: [{ id: 'ac0', title: 'Rinse the filter', every: 14, last: k(-15), how: 'Switch it off first.', who: '' }, { id: 'ac1', title: 'Service by a technician', every: 365, last: k(-200), how: '', who: 'pro' }] },
      { id: 't2', name: 'Water heater', kind: 'heater', icon: 'heater', room: 'bathroom', where: '', brand: '', model: '', serial: '', bought: '', shop: '', price: 0, warranty: '', note: '', care: [{ id: 'heater0', title: 'Check by a professional', every: 365, last: '', how: '', who: 'pro' }] },
      { id: 't3', name: 'Drill', kind: 'box', icon: 'toolbox', room: 'hall', where: 'top shelf of the cupboard', brand: '', model: '', serial: '', bought: '', shop: '', price: 0, warranty: '', note: '', care: [], check: 'whose is it?' }]),
    repairs: rec([
      { id: 'r1', title: 'The tap drips', thing: '', room: 'kitchen', icon: 'tap', type: 'flood', date: k(-5), status: 'open', danger: false, fixedAt: '', by: '', cost: 0, paidBy: '', warranty: '', note: '' },
      { id: 'r2', title: 'New hose', thing: 't1', room: '', icon: 'wrench', type: '', date: k(-90), status: 'done', danger: false, fixedAt: k(-88), by: 'Test Plumber', cost: 150, paidBy: 'me', warranty: k(60), note: '' }]),
    costs: rec([
      { id: 'k1', title: 'Gas cylinder', icon: 'gasbottle', date: k(-4), amount: 60, paidBy: 'me', who: ['me', 'p1', 'p2'], exact: null, kind: 'cost', to: '', note: '' },
      { id: 'k2', title: 'Cleaning things', icon: 'sponge', date: k(-9), amount: 48.5, paidBy: 'p2', who: ['me', 'p1', 'p2'], exact: null, kind: 'cost', to: '', note: '' }]),
    pros: rec([{ id: 'o1', name: 'Test Plumber', trade: 'Plumber', phone: '0500000000', note: '' }]),
    notes: rec([{ id: 'n1', title: 'Bins', text: 'Green bag on Sunday, black bag every night.' }]),
    bills: rec([{ id: 'b1', title: 'Rent', icon: '🏠', kind: 'bill', amount: 3000, every: 1, due: k(3), day: add(now, 3).getDate(), remind: 5, autopay: false, paid: [k(-27)], note: '' }, { id: 'b2', title: 'Electricity', icon: '💡', kind: 'bill', amount: 240, every: 1, due: k(12), day: add(now, 12).getDate(), remind: 3, autopay: false, paid: [], note: '', split: ['me', 'p1', 'p2'], payer: 'me' }, { id: 'b3', title: 'Passport', icon: '🛂', kind: 'renewal', amount: 0, every: 60, due: k(200), day: add(now, 200).getDate(), remind: 240, autopay: false, paid: [], note: '' }]),
  };
}
