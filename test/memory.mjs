// The flat's memory: danger stays out of use until a professional's word, checks, warranties, temporary items, two devices, backup, messages.
// TZ=Asia/Riyadh node test/memory.mjs
const mem = new Map(); globalThis.localStorage ||= { getItem: (k) => mem.has(k) ? mem.get(k) : null, setItem: (k, v) => mem.set(k, String(v)), removeItem: (k) => mem.delete(k), key: (i) => [...mem.keys()][i] ?? null, get length() { return mem.size; } };
const M = await import('../docs/js/memory.js'), T = await import('../docs/js/trouble.js'), ST = await import('../docs/js/store.js'), B = await import('../docs/js/backup-check.js'), C = await import('../docs/js/chores.js'), L = await import('../docs/js/life.js'), HO = await import('../docs/js/house.js'), HUB = await import('../docs/js/hub.js'), { keyOf, addDays } = await import('../docs/js/util.js');
let n = 0, bad = 0; const ok = (what, x, more = '') => { n++; if (!x) { bad++; console.log(`  ✗ ${what} ${more}`); } };
const now = new Date(), k = (d) => keyOf(addDays(now, d)), kinds = (s) => M.needs(s, now).map(x => x.kind);
let s = ST.sanitize({ chores: {}, settings: {}, deleted: {} });
s = M.save(s, 'things', { id: 't1', name: 'Heater', kind: 'heater', care: M.carePlan('heater') }); ok('a thing', s.things.t1.icon === 'heater' && s.things.t1.care.length > 0); ok('no name, no thing', M.save(s, 'things', { name: ' ' }) === s);
ok('an unknown date is never pushed', !kinds(s).length);
s = M.report(s, { id: 'r1', title: 'A shock', type: 'shock', thing: 't1', danger: true }); ok('danger stops the thing', !!s.things.t1.stop && kinds(s).includes('stop'));
let f = M.fixed(s, 'r1', { by: 'Bo', cost: 100 }); ok('fixed, not checked: still out of use', !!f.things.t1.stop && f.repairs.r1.status !== 'done' && kinds(f).length > 0);
let two = M.report(s, { id: 'r2', title: 'Burning smell', type: 'burning', thing: 't1', danger: true }); two = M.fixed(two, 'r1', { by: 'Bo', checked: true }); ok('two dangers: one word is not enough', !!two.things.t1.stop, JSON.stringify(two.things.t1.stop)); two = M.fixed(two, 'r2', { by: 'Bo', checked: true }); ok('both checked: back in use', !two.things.t1.stop);
let loose = M.report(s, { id: 'r3', title: 'Gas', type: 'gas', danger: true }); loose = M.fixed(loose, 'r3', { by: 'Bo' }); ok('a danger without a thing still shows', M.needs(loose, now).some(x => x.id === 'r3' && x.danger));
let edited = M.patch(f, 'things', 't1', { name: 'Big heater' }); ok('editing a thing keeps it out of use', !!edited.things.t1.stop); edited = M.save(f, 'things', { ...f.things.t1, note: 'x' }); ok('so does saving it', !!edited.things.t1.stop);
// care
let c = M.save(s, 'things', { id: 'a', name: 'AC', kind: 'ac', care: [{ id: 'x', title: 'Filter', every: 14, last: k(-20) }], warranty: k(10) }); ok('a late check shows', M.careDue(c, now).some(x => x.thing.id === 'a')); ok('the warranty shows', M.warranties(c, now).some(x => x.id === 'a'));
c = M.careLater(c, 'a', 'x', k(3)); ok('not now waits', !M.careDue(c, now).some(x => x.thing.id === 'a')); c = M.careDone(c, 'a', 'x'); ok('done moves on', c.things.a.care[0].last === k(0) && !c.things.a.care[0].snooze);
ok('Citrus gets the warranty date', HUB.buildDates(c, now).some(d => d.kind === 'warranty' && d.date === k(10)));
// temporary, to check
let t = M.save(c, 'things', { id: 'z', name: 'Lamp', until: k(-1), check: 'whose?' }); ok('a temporary thing steps aside', !M.things(t, now).some(x => x.id === 'z') && !!t.things.z); ok('to check is listed', M.toCheck(t).some(x => x.x.id === 'z'));
t = C.addChore(t, { id: 'c1', title: 'Feed the cat', every: 1, until: k(-1), src: 'wa' }); ok('a temporary chore ends', !C.choreList(t, now).length && t.chores.c1.src === 'wa'); t = C.updateChore(t, 'c1', { until: k(5) }); ok('a longer one is back', C.choreList(t, now).length === 1); t = C.markDone(t, 'c1'); ok('ticking keeps its last day', t.chores.c1.until === k(5));
t = L.saveBill(t, { id: 'b1', title: 'Deposit', every: 1, due: k(0), until: k(3), check: 'how much?' }); ok('a temporary bill is due', L.billsDue(t, now).length === 1); t = L.payBill(t, 'b1', now); ok('and ends once paid', L.billList(t, now)[0].done && !L.billsDue(t, now).length && t.bills.b1.check === 'how much?');
t = HO.addSupply(t, { id: 'h1', name: 'Fan', until: k(-2) }); ok('a temporary supply steps aside', !HO.supplyList(t, now).length);
// two devices
const a = M.save({ ...t, updatedAt: 1 }, 'notes', { id: 'n1', title: 'Bins' }), b = M.remove({ ...a, updatedAt: 2 }, 'notes', 'n1'); b.deleted['note:n1'] = Date.now() + 5; ok('a removed note stays removed after a merge', !ST.mergeStates(a, b).notes.n1); ok('and a new one arrives', !!ST.mergeStates(t, a).notes.n1);
// broken records
const junk = ST.sanitize({ things: { a: 'x', b: { name: 'B', stop: 'shock', care: [1, { title: 'T' }] }, c: { kind: 'ac' } }, repairs: { r: { title: 'R', when: 'soon' } }, photos: [] }); ok('broken things are repaired or dropped', !junk.things.a && !junk.things.c && junk.things.b.care.length === 1 && !!junk.things.b.stop?.why); ok('broken repairs too', junk.repairs.r.when === null); M.needs(junk, now); HUB.buildStatus({ ...ST.sanitize({}), ...junk }, now);
// backup
const back = B.checkBackup(JSON.parse(JSON.stringify({ ...a, app: 'calamansi' }))); ok('a backup holds it all', back.ok && ['things', 'repairs', 'notes'].every(x => Object.keys(back.state[x]).length === Object.keys(a[x]).length) && !back.dropped.length, back.dropped.join());
// nothing private leaves in status.json
const st = JSON.stringify(HUB.buildStatus(M.save(a, 'pros', { name: 'Zed Plumber', phone: '0511111111' }), now)); ok('no names or numbers of people in status.json', !/Zed|0511111111/.test(st));
// words
ok('every problem has steps', T.all.every(p => p.now.length && p.title && (p.id === 'other' || p.now.every(x => x.length < 330)))); ok('emergencies have a number', T.EMERGENCIES.every(p => p.call.includes('sos'))); ok('no message goes out for a fire', T.message(T.byId('fire')) === ''); ok('others have one', T.PROBLEMS.every(p => /السلام/.test(T.message(p))));
console.log(bad ? `✗ memory: ${bad} of ${n} failed` : `✓ memory: ${n} checks`); process.exit(bad ? 1 : 0);
