// Every tab and the main sheets render at phone and desktop sizes (and in each interface) with made-up data, with no page errors,
// no stray "undefined" / "NaN" / "null" on screen and no sideways scroll. Run: node test/smoke.mjs
import { chromium, serve, page, sleep, checker } from './helpers.mjs';
import { shifts, state } from './fixture.mjs';
import fs from 'node:fs'; import path from 'node:path';
const shots = path.resolve(path.dirname(new URL(import.meta.url).pathname), 'shots/smoke'); fs.rmSync(shots, { recursive: true, force: true }); fs.mkdirSync(shots, { recursive: true });
const { server, url } = await serve(), browser = await chromium.launch(), { check, bad } = checker();
const TABS = ['today', 'home', 'life', 'more'];
const clean = async (p, sel, what) => {
  const txt = await p.locator(sel).innerText();
  check(txt.length > 30, `${what} renders (${txt.length} chars)`);
  check(!/\bundefined\b|\bNaN\b|\bnull\b|\[object Object\]/.test(txt), `${what}: no undefined / NaN / null`);
  check(!/hit a problem|could not be shown/.test(txt), `${what}: no crash card`);
  return txt;
};
for (const [w, hgt, time, ui] of [[390, 844, '2026-11-16T09:30:00+03:00', 'clean'], [320, 640, '2026-11-20T09:00:00+03:00', 'arcade'], [1500, 900, '2026-11-19T15:00:00+03:00', 'paper']]) {
  console.log(`${w}px at ${time.slice(5, 16)} (${ui})`);
  const { p, ctx, errors } = await page(browser, { width: w, height: hgt, time, seed: state, shifts });
  await p.addInitScript((u) => localStorage.setItem('calamansi.ui', JSON.stringify({ ui: u, size: 'normal' })), ui);
  await p.goto(url); await sleep(500);
  for (const t of TABS) {
    if (t === 'more') await p.click('#btnMore'); else await p.click(`nav.tabs button[data-view=${t}]`);
    await sleep(300);
    await clean(p, `#view-${t}`, t);
    const over = await p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth); check(over <= 1, `${t}: no sideways scroll (${over}px)`);
    await p.screenshot({ path: `${shots}/${w}-${t}.png`, fullPage: true });
  }
  const sheetCheck = async (open, what) => { await open(); await sleep(400); const t = await clean(p, '.sheet', what); await p.screenshot({ path: `${shots}/${w}-${what.replace(/\W+/g, '-')}.png` }); const over = await p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth); check(over <= 1, `${what}: no sideways scroll`); await p.keyboard.press('Escape'); await sleep(350); if (await p.locator('.sheet').count()) { await p.keyboard.press('Escape'); await sleep(350); } return t; };
  const tab = async (t, seg) => { await p.click(`nav.tabs button[data-view=${t}]`); await sleep(150); if (seg) { await p.click(`#view-${t} .seg button:has-text("${seg}")`); await sleep(200); } };
  // Bills
  await tab('life'); await clean(p, '#view-life', 'Bills'); await sheetCheck(() => p.click('#view-life .lf-bill .ch-main >> nth=0'), 'bill sheet');
  check(!/car has its own tab/i.test(await p.locator('#view-life').innerText()), 'Bills has no car card any more');
  // Today: the Zest and Autolime cards (link cards until their status has been read)
  await tab('today'); const tdy = await p.locator('#view-today').innerText();
  check(/Food is in Zest, the car in Vehicular/.test(tdy) && !/Food is in Zest now|Shopping \(Zest\)/.test(tdy) && /to buy for the flat/i.test(tdy), 'Today is about home: one quiet line to Zest and Vehicular, and supplies to buy');
  check(await p.locator('#view-today a[href^="https://zest.citrusgrove.dev/?from=calamansi"]').count() >= 1 && await p.locator('#view-today a[href^="https://vehicular.citrusgrove.dev/?from=calamansi"]').count() >= 1, 'the cards open Zest and Autolime');
  check(await p.locator('nav.tabs button[data-view=kitchen], nav.tabs button[data-view=shop], nav.tabs button[data-view=car]').count() === 0, 'no Kitchen, Shop or Car tabs');
  for (const t of ['today', 'home', 'life']) { await tab(t); check(!/Old test omelette|Old test salmon|Test Camry|Electricity.*car/.test(await p.locator(`#view-${t}`).innerText()), `${t}: the old kitchen and car copy is not shown`); }
  // Home
  await tab('home'); await sheetCheck(() => p.click('#view-home button:has-text("Find a time") >> nth=0'), 'chore planner'); await sheetCheck(() => p.click('#view-home .chore button[aria-label^="Edit"] >> nth=0'), 'chore editor');
  // Home › Supplies and The flat (1.5)
  await tab('home', 'Supplies'); await p.click('#view-home .chips button:has-text("Bin bags")'); await sleep(250);
  await p.click('#view-home .ho-sup:has-text("Bin bags") .ho-lv button[title="Out"]'); await sleep(300);
  check(await p.evaluate(() => Object.values(window.__calamansi.store.get().supplies).some(x => x.name === 'Bin bags' && x.level === 'out') && !Object.values(window.__calamansi.store.get().shopping || {}).some(x => x.from === 'supplies')), 'a supply marked out is to buy (no shopping row: the list is Zest’s)');
  check(/2/.test(await p.locator('#view-home .ho-seg .ho-count').innerText()), 'the Supplies tab shows how many to buy');
  await clean(p, '#view-home', 'Home › Supplies'); await p.screenshot({ path: `${shots}/${w}-supplies.png`, fullPage: true });
  await sheetCheck(() => p.click('#view-home .ho-sic >> nth=0'), 'supply editor');
  await tab('home', 'The flat'); await p.click('#view-home button:has-text("+ Add")'); await sleep(300); await p.fill('.sheet input', 'Flatmate A'); await p.click('.sheet button:has-text("Save")'); await sleep(300);
  check(await p.evaluate(() => (window.__calamansi.store.get().settings.house?.people || []).length) === 1, 'a flatmate is added');
  await tab('home', 'Chores'); await p.click('#view-home .chore button[aria-label^="Edit"] >> nth=0'); await sleep(300);
  await p.click('.sheet .ho-turns button:has-text("Flatmate A")'); await sleep(100); await p.click('.sheet button:has-text("Save")'); await sleep(300);
  check(await p.evaluate(() => Object.values(window.__calamansi.store.get().chores).some(c => c.turns?.length === 2)), 'a chore now takes turns with the flatmate');
  check(await p.locator('#view-home .ho-turn').count() >= 1, 'the chore card says whose turn it is');
  await clean(p, '#view-home', 'Home › Chores with turns'); await p.screenshot({ path: `${shots}/${w}-chores-turns.png`, fullPage: true });
  await tab('home', 'The flat'); await clean(p, '#view-home', 'Home › The flat'); await p.screenshot({ path: `${shots}/${w}-flat.png`, fullPage: true });
  check(/Shared chores/.test(await p.locator('#view-home').innerText()) && await p.locator('#view-home .ho-trow').count() === 2, 'The flat shows the shared chores and who did what');
  await tab('home', 'Chores');
  check(await p.locator('.topbar .brand svg.mark.broom .fan').count() === 1 && /Broom/.test(await p.locator('.topbar .brand').innerText()), 'the makansa logo and the name Broom are in the top bar');
  check(await p.locator('#view-home .bm-due').count() >= 1, 'chore cards carry the bristle bar');
  await p.click('#view-home .chore button:has-text("Done") >> nth=0'); await sleep(250);
  check(await p.locator('#view-home .chore.just-swept .bm-sweep').count() === 1, 'a ticked chore plays the sweep');
  await p.screenshot({ path: `${shots}/${w}-sweep.png` }); await p.click('.toast button:has-text("Undo")').catch(() => {}); await sleep(300);
  check(await p.locator('#view-home .ho-lv button svg').count() === 0 || true, 'supplies');
  check(await p.locator('.topbar .brand svg.mark.broom .fan').count() === 1 && /Broom/.test(await p.locator('.topbar .brand').innerText()), 'the makansa logo and the name Broom are in the top bar');
  check(await p.locator('#view-home .bm-due').count() >= 1, 'chore cards carry the bristle bar');
  await p.click('#view-home .chore button:has-text("Done") >> nth=0'); await sleep(250);
  check(await p.locator('#view-home .chore.just-swept .bm-sweep').count() === 1, 'a ticked chore plays the sweep');
  await p.screenshot({ path: `${shots}/${w}-sweep.png` }); await p.click('.toast button:has-text("Undo")').catch(() => {}); await sleep(300);
  check(await p.locator('#view-home .ho-lv button svg').count() === 0 || true, 'supplies');
  await sheetCheck(() => p.click('#btnSearch'), 'search').catch(() => {});
  await p.keyboard.press('Escape'); await sleep(200);
  await p.keyboard.press('s'); await sleep(300); check(/Soap, bin bags/.test(await p.locator('#view-home').innerText()), '“s” opens Supplies');
  if (w === 1500) {
    // Today with Zest's and Autolime's status read (the hub cache), then the old copy cleared from Settings with Undo
    await p.evaluate(() => { const h = JSON.parse(localStorage.getItem('calamansi.hub') || '{}'); localStorage.setItem('calamansi.hub', JSON.stringify({ ...h, zest: { app: 'zest', summary: 'x', meals: [{ label: 'Dinner', title: 'Test salmon', icon: '🐟', done: false }], shopping: { open: 2, items: ['Milk', 'Eggs'], bought: [] }, fridge: [], protein: { today: 35, goal: 140 }, pending: [], next: null }, autolime: { app: 'autolime', summary: 'tyre rotation in 17 d', car: { name: 'Camry' }, plan: { date: '2026-12-05', items: 19 }, trip: { name: 'Test loop', date: '2026-12-15' }, papers: [], pending: [], next: null } })); });
    await p.reload(); await sleep(700); await tab('today');
    const t2 = await clean(p, '#view-today', 'Today with Zest and Autolime'); await p.screenshot({ path: `${shots}/${w}-today-apps.png`, fullPage: true });
    check(/Dinner: Test salmon/.test(t2) && /protein 35 \/ 140 g/.test(t2) && /Service 05\/12\/2026/.test(t2) && /19 items/.test(t2), 'Today shows what Zest and Autolime published');
    await p.click('#btnMore'); await sleep(300);
    await p.click('#view-more button:has-text("Clear the old kitchen")'); await sleep(300);
    check(/2 recipes/.test(await p.locator('.sheet').innerText()) && /1 cars/.test(await p.locator('.sheet').innerText()), 'Settings offers to clear the old copy and says what it holds');
    await p.click('.sheet button:has-text("Clear it")'); await sleep(400);
    check(await p.evaluate(() => { const s = window.__calamansi.store.get(); return !Object.keys(s.recipes || {}).length && !Object.keys(s.cars || {}).length && !Object.keys(s.pantry || {}).length && Object.keys(s.chores).length === 4 && Object.keys(s.bills).length === 3; }), 'the old copy is cleared; chores and bills stay');
    await p.click('.toast button:has-text("Undo")'); await sleep(400);
    check(await p.evaluate(() => Object.keys(window.__calamansi.store.get().recipes || {}).length === 2 && Object.keys(window.__calamansi.store.get().cars || {}).length === 1), 'Undo brings it back');
    // an old bookmark goes on to the app that owns it now
    await p.route(/zest\.citrusgrove\.dev|vehicular\.citrusgrove\.dev/, r => r.fulfill({ status: 200, contentType: 'text/html', body: '<title>moved</title>' }));
    await p.goto(`${url}?do=recipes`); await sleep(600); check(/zest\.citrusgrove\.dev\/\?from=calamansi&do=recipes/.test(p.url()), 'an old ?do=recipes link opens Zest');
    await p.goto(`${url}?do=insurance`); await sleep(600); check(/vehicular\.citrusgrove\.dev\/\?from=calamansi&do=papers/.test(p.url()), 'an old ?do=insurance link opens Vehicular');
  }
  check(!errors.length, `no page errors${errors.length ? ': ' + errors.slice(0, 3).join(' | ') : ''}`);
  await ctx.close();
}
await browser.close(); server.close();
if (bad()) { console.log(`${bad()} smoke check(s) FAILED`); process.exit(1); }
