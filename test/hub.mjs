// Calamansi against an in-memory Google (Drive + Calendar + sign-in): the first sign-in offers to bring the chores over from
// Citrus's state.json (with Undo), shifts come from Mandarin's shifts.json and blocks from Citrus's plan.json, Zest's and
// Autolime's status.json feed the Today cards (and what Zest bought stocks your supplies), status.json is written to Calamansi's
// folder only, a planned chore lands in the calendar (and leaves it when done early), and two devices converge. Made-up data only.
import { chromium, serve, sleep, checker } from './helpers.mjs';
import { createFakeGoogle } from './fake-google.mjs';
import { shifts } from './fixture.mjs';

const { server, url } = await serve(), browser = await chromium.launch(), { check, bad } = checker();
const at = Date.parse('2026-11-10T10:00:00Z');
const citrusState = { updatedAt: at, me: { id: '1', name: 'Dr Test Me' }, rotas: { r: { id: 'r', people: [], legend: {} } }, tasks: { t: { id: 't', title: 'not home' } }, friends: { f1: { id: 'f1', name: 'Ann Able', at } },
  chores: { c1: { id: 'c1', title: 'Laundry', icon: '🧺', every: 4, mins: 120, lastDone: '2026-11-10', at }, c2: { id: 'c2', title: 'Room cleaning', icon: '🧹', every: 7, mins: 60, lastDone: '2026-11-12', at } },
  settings: { alarmPlan: 10 } };
const plan = { app: 'citrus', updatedAt: '2026-11-16T05:00:00Z', days: { '2026-11-16': { blocks: [{ app: 'calamansi', title: 'Calamansi: groceries', start: '21:00', end: '21:45', status: 'accepted' }, { app: 'yuzu', title: 'Yuzu: reviews', start: '22:00', end: '22:30' }] } } };

const g = createFakeGoogle();
g.put('state.json', g.path(['My Apps', 'hub', 'citrus']), citrusState);
g.put('plan.json', g.path(['My Apps', 'hub', 'citrus']), plan);
g.put('shifts.json', g.path(['My Apps', 'hub', 'mandarin']), shifts);
const zestStatus = { app: 'zest', contract: 2, summary: 'dinner: test salmon', extra: { meals: { today: [{ slot: 'dinner', label: 'Dinner', title: 'Test salmon', icon: '🐟', done: false }] }, shopping: { open: 2, items: ['Milk', 'Eggs'], bought: [] }, nutrition: { today: { protein: 35, goal: { protein: 140 } } } } };
const autoStatus = { app: 'autolime', contract: 2, summary: 'tyre rotation in 17 d', extra: { car: { name: 'Test Camry' }, plan: { date: '2026-12-05', items: ['Oil', 'Brakes'] }, trip: { name: 'Test loop', date: '2026-12-15' }, papers: [] } };
g.put('status.json', g.path(['My Apps', 'hub', 'zest']), zestStatus);
g.put('status.json', g.path(['My Apps', 'hub', 'autolime']), autoStatus);

async function device(label, { width = 390 } = {}) {
  const ctx = await browser.newContext({ viewport: { width, height: 844 }, isMobile: width < 700, hasTouch: width < 700, serviceWorkers: 'block', timezoneId: 'Asia/Riyadh' });
  await g.attach(ctx);
  const p = await ctx.newPage(); p.errors = [];
  p.on('pageerror', e => p.errors.push(e.message));
  await p.route(/fonts\.(googleapis|gstatic)\.com/, r => r.fulfill({ status: 200, body: '' }));
  await p.clock.install({ time: new Date('2026-11-16T09:30:00+03:00') });
  await p.addInitScript(() => { if (!localStorage.getItem('calamansi.google')) localStorage.setItem('calamansi.google', JSON.stringify({ access_token: 'tok', exp: Date.now() + 3600e3, email: 'tester@example.com' })); });
  await p.goto(url); await p.waitForSelector('#view-today.active'); p.label = label;
  return { ctx, p };
}
const state = (p) => p.evaluate(() => JSON.parse(localStorage.getItem('calamansi.state.v1') || 'null'));
const until = async (p, fn, ms = 8000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await p.evaluate(fn).catch(() => false)) return true; await sleep(150); } return false; };
const sync = async (p) => { await until(p, () => !window.__calamansi.rt.syncing); await p.evaluate(() => window.__calamansi.refreshAll(true)); await until(p, () => !window.__calamansi.rt.syncing); await sleep(300); };

console.log('first sign-in on the phone');
const A = await device('phone');
check(await until(A.p, () => !!document.querySelector('.sheet h2')?.textContent.includes('Bring your chores over')), 'offers to bring the chores over from Citrus');
check(/2 chores/.test(await A.p.locator('.sheet').innerText()), 'says what it found');
await A.p.click('.sheet button:has-text("Bring them over")'); await sleep(700);
let s = await state(A.p);
check(s.chores.c1 && s.chores.c2 && s.chores.c1.lastDone === '2026-11-10', 'the chores came over with their last-done dates');
check(!s.tasks && !s.rotas && !s.friends && !s.me, 'nothing else of Citrus did');
check(s.migrated?.from === 'citrus' && await A.p.locator('.toast button:has-text("Undo")').count() === 1, 'migration recorded, Undo offered');
check(await until(A.p, () => window.__calamansi.R.has()), 'the shifts were read from Mandarin');
await A.p.click('nav.tabs button[data-view=today]'); await sleep(300);
const today = await A.p.locator('#view-today').innerText();
check(/D1 08:00–20:00/.test(today) && /At work until 20:00|Shift done/.test(today), 'Today shows the shift and what it means');
check(/Citrus planned 21:00–21:45: groceries/.test(today) && !/Yuzu/.test(today), 'Citrus’s block for Calamansi shows (not other apps’)');

console.log('food and the car come from Zest and Autolime');
await A.p.click('nav.tabs button[data-view=today]'); await sleep(300);
const td = await A.p.locator('#view-today').innerText();
check(/Food · Zest/i.test(td) && /Dinner: Test salmon/.test(td) && /2 on the list/.test(td) && /protein 35 \/ 140 g/.test(td), 'Today shows Zest’s meals, list and protein');
check(/Test Camry · Vehicular/i.test(td) && /Service 05\/12\/2026/.test(td) && /Test loop/.test(td), 'Today shows Autolime’s car, service day and trip');
check(await A.p.locator('nav.tabs button[data-view=kitchen], nav.tabs button[data-view=car], nav.tabs button[data-view=shop]').count() === 0, 'no Kitchen, Shop or Car tabs');
await A.p.click('nav.tabs button[data-view=home]'); await sleep(200);
await A.p.click('#view-home .seg button:has-text("Supplies")'); await sleep(200);
await A.p.click('#view-home .chips button:has-text("Bin bags")'); await sleep(250);
await A.p.click('#view-home .ho-sup:has-text("Bin bags") .ho-lv button[title="Out"]'); await sleep(300);
s = await state(A.p); check(Object.values(s.supplies).some(x => x.name === 'Bin bags' && x.level === 'out' && x.lowAt === '2026-11-16') && !Object.values(s.shopping || {}).some(x => x.name === 'Bin bags'), 'a supply marked out is to buy, and no shopping row is written');
await A.p.click('#view-home .seg button:has-text("Chores")'); await sleep(200);

console.log('a chore on the calendar');
await A.p.click('nav.tabs button[data-view=home]'); await sleep(300);
await A.p.click('#view-home .chore:has-text("Laundry") button:has-text("Find a time")'); await sleep(400);
await A.p.click('.sheet .ch-slots .item >> nth=0'); await sleep(900);
s = await state(A.p);
check(s.chores.c1.next?.eventId, 'the chore remembers its calendar event');
const evs = () => [...g.calendars.get('primary').events.values()].filter(e => e.status !== 'cancelled' && e.extendedProperties?.private?.calamansi === 'chore');
check(evs().length === 1 && /Laundry/.test(evs()[0].summary), 'the time is in the calendar');
await A.p.click('#view-home .chore:has-text("Laundry") button:has-text("Done")'); await sleep(900);
check(evs().length === 0 && (await state(A.p)).chores.c1.lastDone === '2026-11-16', 'done early: the calendar time is removed, last-done is today');

console.log('what Citrus gets');
await sync(A.p);
const st = g.readJsonAt(['My Apps', 'hub', 'calamansi'], 'status.json');
check(st?.app === 'calamansi' && st.contract === 2 && st.summary, `status.json: "${st?.summary}"`);
check(Array.isArray(st.extra?.chores) && st.extra.supplies.need.some(x => x.name === 'Bin bags' && x.level === 'out') && !st.extra.meals && !st.extra.shopping && !st.asks.length, 'extra carries chores and supplies to buy; no meals, list or car');
// Zest reports what was bought; the next sync stocks the supply here
g.put('status.json', g.path(['My Apps', 'hub', 'zest']), { ...zestStatus, extra: { ...zestStatus.extra, shopping: { open: 1, items: ['Milk'], bought: [{ name: 'bin bags', date: '2026-11-16' }] } } });
await A.p.evaluate(() => window.__calamansi.refreshAll(true, { full: true })); await until(A.p, () => !window.__calamansi.rt.syncing); await sleep(400);
check(Object.values((await state(A.p)).supplies).some(x => x.name === 'Bin bags' && x.level === 'ok' && x.bought.includes('2026-11-16')), 'bought in Zest → stocked in Calamansi');
check(JSON.stringify(g.readJsonAt(['My Apps', 'hub', 'autolime'], 'status.json')) === JSON.stringify(autoStatus) && !g.tree().some(l => /zest|autolime/.test(l) && /state\.json/.test(l)), 'Zest’s and Autolime’s folders are only read');
check(!!g.readJsonAt(['My Apps', 'hub', 'calamansi'], 'state.json'), 'state.json in hub/calamansi');
check(JSON.stringify(g.readJsonAt(['My Apps', 'hub', 'citrus'], 'state.json')) === JSON.stringify(citrusState) && JSON.stringify(g.readJsonAt(['My Apps', 'hub', 'mandarin'], 'shifts.json')) === JSON.stringify(shifts), "Citrus's and Mandarin's files are untouched");
const files = g.tree().join('\n');
check(!/Rotas/.test(files) && !/📄 contacts\.json/.test(files), 'nothing written outside hub/calamansi');

console.log('a second device');
const B = await device('desktop', { width: 1400 });
await sleep(500);
check(!(await B.p.locator('.sheet h2:has-text("Bring your chores over")').count()), 'the second device does not ask again');
await sync(B.p);
const sb = await state(B.p); check(sb.chores.c1 && Object.values(sb.supplies).some(x => x.name === 'Bin bags'), 'the desktop has the phone’s data');
const addSupply = (name) => { const id = 'h' + Date.now(); window.__calamansi.store.update(s => ({ ...s, supplies: { ...s.supplies, [id]: { id, name, icon: '🧴', level: 'low', lowAt: '2026-11-16', bought: [], shared: false, at: Date.now() } } })); };
await B.p.evaluate(addSupply, 'Coffee filters'); await sleep(300);
await A.p.evaluate(() => window.__calamansi.store.update(s => { const r = { ...s.supplies }; const id = Object.keys(r).find(k => r[k].name === 'Bin bags'); delete r[id]; return { ...s, supplies: r, deleted: { ...s.deleted, [`supply:${id}`]: Date.now() } }; })); await sleep(300);
await sync(B.p); await sync(A.p); await sync(B.p);
const [ea, eb] = [await state(A.p), await state(B.p)];
check(Object.values(ea.supplies).some(x => x.name === 'Coffee filters') && Object.values(eb.supplies).some(x => x.name === 'Coffee filters'), 'a supply added on the desktop reaches the phone');
check(!Object.values(ea.supplies).some(x => x.name === 'Bin bags') && !Object.values(eb.supplies).some(x => x.name === 'Bin bags'), 'a supply deleted on the phone stays deleted on both');
const twins = g.tree().filter(l => /(status|state)\.json/.test(l) && !/backups|citrus|mandarin/.test(l));
check(twins.length === new Set(twins).size, `no duplicate files (${twins.length})`);

// ---- drive-layout.md: folders found by tag; Citrus moves them and Calamansi follows ----
const folder = (name, parentParts) => g.find(name, g.path(parentParts, false));
const own = folder('calamansi', ['My Apps', 'hub']);
check(own?.appProperties?.citrusApp === 'calamansi', 'Calamansi tagged its own folder (citrusApp = calamansi)');
check(g.readJsonAt(['My Apps', 'hub', 'calamansi'], 'status.json')?.drive?.byTag === true, 'status.json says drive.byTag');
check(!folder('mandarin', ['My Apps', 'hub']).appProperties?.citrusApp && !folder('citrus', ['My Apps', 'hub']).appProperties?.citrusApp, "other apps' folders are never tagged by Calamansi");
// Citrus's organiser: tag Mandarin and Citrus, move all three into Citrus/…, renamed
const moveTo = (f, parts, name, tag) => { f.parents = [g.path(parts)]; f.name = name; if (tag) f.appProperties = { ...(f.appProperties || {}), citrusApp: tag }; g.touch(f); };
const mand = folder('mandarin', ['My Apps', 'hub']), cit = folder('citrus', ['My Apps', 'hub']);
moveTo(own, ['Citrus', 'Life'], 'Home & Kitchen - Calamansi');
moveTo(mand, ['Citrus', 'Work'], 'Mandarin', 'mandarin');
moveTo(cit, ['Citrus', '00 Hub'], 'Citrus', 'citrus');
await A.p.evaluate(addSupply, 'Cardamom pods'); await sleep(300);
await sync(A.p);
const moved = ['Citrus', 'Life', 'Home & Kitchen - Calamansi'];
check(Object.values(g.readJsonAt(moved, 'state.json')?.supplies || {}).some(x => x.name === 'Cardamom pods'), 'after the move, the phone saves into the moved folder');
check(g.readJsonAt(moved, 'status.json')?.drive?.byTag === true, 'and status.json is there too');
check(!g.path(['My Apps', 'hub', 'calamansi'], false), 'no new My Apps/hub/calamansi appeared');
const C = await device('fresh tablet', { width: 800 });
await sync(C.p);
const sc = await state(C.p);
check(Object.values(sc.supplies || {}).some(x => x.name === 'Cardamom pods') && sc.chores.c1, 'a fresh device after the move finds the data by tag');
check(await until(C.p, () => window.__calamansi.R.has()), "and reads Mandarin's shifts from Mandarin's moved folder");
check(!g.path(['My Apps', 'hub', 'calamansi'], false) && !g.path(['My Apps', 'hub', 'mandarin'], false), 'and recreates nothing at the old paths');
check(!C.p.errors.length, `no page errors on the fresh device${C.p.errors.slice(0, 2).join(' | ')}`);

check(!A.p.errors.length && !B.p.errors.length, `no page errors${[...A.p.errors, ...B.p.errors].slice(0, 2).join(' | ')}`);
await browser.close(); server.close();
if (bad()) { console.log(`${bad()} hub check(s) FAILED`); process.exit(1); }
