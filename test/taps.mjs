// 2.4, few taps: what you bought from Today, typing sheets that open with the keyboard and save on Enter, full-size supply buttons,
// sheets that stay above the keyboard, and a start on a weak signal. Made-up data only.
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
import { chromium, serve, page, root, sleep, checker } from './helpers.mjs';
import { state, shifts } from './fixture.mjs';
const mime = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml', '.png': 'image/png' };
const { server, url } = await serve(), browser = await chromium.launch(), { check, bad } = checker();

const S = (p) => p.evaluate(() => JSON.parse(localStorage.getItem('calamansi.state.v1'))), time = '2026-11-16T21:15:00+03:00';
console.log('back from the shop');
{
  const { p, ctx, errors } = await page(browser, { width: 384, height: 832, time, seed: state, shifts }); await p.goto(url); await sleep(700);
  await p.click('#view-today .td-buy .chip:has-text("Dish soap")'); await sleep(400); let s = await S(p);
  check(s.supplies.h1.level === 'ok' && s.supplies.h1.bought.at(-1) === '2026-11-16' && !(await p.locator('#view-today .td-buy').count()), 'one tap on Today: bought, and off the list');
  await p.click('.toast button:has-text("Undo")'); await sleep(400); s = await S(p); check(s.supplies.h1.level === 'low' && await p.locator('#view-today .td-buy .chip').count() === 1, 'Undo puts it back on the list');
  await p.click('nav.tabs button[data-view=home]'); await sleep(200); await p.click('#view-home .seg button:has-text("Supplies")'); await sleep(300);
  const box = await p.locator('#view-home .ho-lv button').first().boundingBox(); check(box.width >= 44 && box.height >= 44, `the three broom buttons are thumb size (${Math.round(box.width)} px)`);
  await p.click('#view-home .chip:has-text("Your own")'); await sleep(300); await p.keyboard.type('Test filters'); await p.keyboard.press('Enter'); await sleep(400);
  check(Object.values((await S(p)).supplies).some(x => x.name === 'Test filters') && !(await p.locator('.sheet').count()), 'a supply of your own: type and Enter');
  await p.click('#view-home .seg button:has-text("Chores")'); await sleep(200); await p.click('#view-home .chip:has-text("Your own")'); await sleep(300); await p.keyboard.type('Test windows'); await p.keyboard.press('Enter'); await sleep(400);
  check(Object.values((await S(p)).chores).some(x => x.title === 'Test windows' && x.every === 7), 'a chore of your own: type and Enter');
  await p.click('#view-home .seg button:has-text("The flat")'); await sleep(200); await p.click('#view-home button:has-text("+ Add")'); await sleep(300); await p.keyboard.type('Flatmate X'); await p.keyboard.press('Enter'); await sleep(400);
  check(/Flatmate X/.test(await p.locator('#view-home').innerText()), 'a flatmate: type and Enter');
  await p.click('#view-home .ho-person:has-text("Flatmate X")'); await sleep(300); check(await p.evaluate(() => document.activeElement?.tagName !== 'INPUT'), 'editing something that has a name does not throw the keyboard up'); await p.keyboard.press('Escape'); await sleep(300);
  check(!errors.length, `no page errors ${errors.slice(0, 2).join(' | ')}`); await ctx.close();
}

console.log('a restore keeps everything');
{ const { checkBackup } = await import('../docs/js/backup-check.js'), { RECORD_MAPS } = await import('../docs/js/store.js'), full = Object.fromEntries(Object.keys(RECORD_MAPS).map(k => [k, { a1: { id: 'a1', name: 'x', title: 'x', of: 'thing:a1', at: 1 } }])), r = checkBackup({ app: 'calamansi', ...full });
  const lost = Object.keys(RECORD_MAPS).filter(k => !r.state?.[k]?.a1); check(!lost.length, `every collection survives a restore ${lost.join(', ')}`); }

console.log('the keyboard');
{
  const { p, ctx, errors } = await page(browser, { time, seed: state, shifts }); await p.goto(url); await sleep(600);
  check(/interactive-widget=resizes-content/.test(await p.locator('meta[name=viewport]').getAttribute('content')), 'the page gives the keyboard its room, so a sheet’s Save stays above it');
  await p.setViewportSize({ width: 390, height: 470 }); await sleep(200);
  check(!(await p.locator('nav.tabs').isVisible()), 'with the keyboard up the tabs step aside');
  await p.evaluate(() => [...document.querySelectorAll('#view-today .btn')].find(b => /New chore/.test(b.textContent)).click()); await sleep(300);
  const see = await p.evaluate(() => { const b = document.querySelector('.sheet .btn.primary').getBoundingClientRect(); return b.top >= 0 && b.bottom <= innerHeight; }); check(see, 'Save is in view above the keyboard');
  await p.keyboard.press('Escape'); await sleep(400);
  await p.setViewportSize({ width: 390, height: 844 }); await sleep(200); check(await p.locator('nav.tabs').isVisible(), 'and come back after it');
  check(!errors.length, `no page errors ${errors.slice(0, 2).join(' | ')}`); await ctx.close();
}

console.log('a weak signal: the start does not wait for every file in turn');
{
  let hang = false;
  const srv = http.createServer((q, r) => { if (hang) return; let f = path.join(root, decodeURIComponent(q.url.split('?')[0])); if (f.endsWith('/')) f += 'index.html'; if (!fs.existsSync(f)) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': mime[path.extname(f)] || 'application/octet-stream', 'cache-control': 'no-cache' }); r.end(fs.readFileSync(f)); }).listen(0);
  await new Promise(r => srv.on('listening', r)); const at = `http://localhost:${srv.address().port}/`, ctx = await browser.newContext({ timezoneId: 'Asia/Riyadh' }), p = await ctx.newPage();
  await ctx.route(/fonts\.(googleapis|gstatic)\.com|accounts\.google\.com/, r => r.fulfill({ status: 200, body: '' }));
  await p.goto(at); await p.evaluate(() => navigator.serviceWorker.ready); await sleep(1000); await p.goto(at); await sleep(1000);
  hang = true; const t0 = Date.now(); await p.goto(at, { waitUntil: 'commit' }); await p.waitForSelector('section.view.active h1', { state: 'attached', timeout: 60000 }); const ms = Date.now() - t0;
  check(ms < 6000, `the server hangs: the app is up from the saved copy after ${(ms / 1000).toFixed(1)} s (one wait, not one per import level)`);
  await ctx.close(); srv.closeAllConnections(); srv.close();
}
await browser.close(); server.close();
console.log(bad() ? `\n${bad()} FAILED` : '\nall passed'); process.exit(bad() ? 1 : 0);
