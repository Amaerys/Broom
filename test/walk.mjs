// A walk through the real app in jsdom: every card folds, holds and swipes work, a rescue from start to end, "not now", rooms, menus, search,
// and what a 2.4.0 device had saved is still there afterwards. JSDOM_DIR=/folder/with/jsdom node test/walk.mjs [busy|empty|old]
import { boot, $, $$, text, press, hold, wait, byText, closeAll, ok, done } from './dom.mjs';
import { spawnSync } from 'node:child_process';
const mode = process.argv[2], self = new URL(import.meta.url).pathname;
if (!mode) {
  let bad = 0;
  for (const [m, ui] of [['busy', 'paper'], ['busy', 'arcade'], ['empty', 'clean'], ['old', 'clean']]) bad |= spawnSync(process.execPath, [self, m, ui], { stdio: 'inherit' }).status;
  process.exit(bad);
}
const NOW = '2026-12-24T13:30:00+03:00', S = () => window.__calamansi.store.get(), clone = (x) => JSON.parse(JSON.stringify(x));
let state, shifts;
if (mode === 'old') ({ state, shifts } = await import('./fixture.mjs'));
else { const L = await import('./lab/seed.js'); state = L.seed(mode, new Date(NOW)); shifts = L.shifts(new Date(NOW)); }
const before = clone(state);
await boot({ time: mode === 'old' ? '2026-11-17T21:30:00+03:00' : NOW, ui: process.argv[3] || 'paper', store: { 'calamansi.state.v1': state, 'calamansi.shifts': shifts } });
const EMOJI = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{26FF}\u{2B00}-\u{2BFF}\u{FE0F}]/u, tab = (v) => press($(`nav.tabs button[data-view=${v}]`));
const clean = (where) => {
  const all = document.body.textContent, m = EMOJI.exec(all);
  ok(`no emoji on ${where}`, !m, m && all.slice(Math.max(0, m.index - 30), m.index + 10));
  ok(`no undefined on ${where}`, !/undefined|NaN|\[object/.test(all));
};

if (mode === 'old') {
  for (const v of ['today', 'home', 'life']) { await tab(v); clean(v); }
  const s = window.__calamansi.store.get();
  for (const k of ['chores', 'bills', 'supplies', 'recipes', 'meals', 'pantry', 'shopping', 'cars']) {
    for (const [id, x] of Object.entries(before[k] || {})) {
      const now = s[k]?.[id]; ok(`${k}.${id} is still there`, !!now);
      if (now) for (const [f, v] of Object.entries(x)) ok(`${k}.${id}.${f} is unchanged`, JSON.stringify(now[f]) === JSON.stringify(v), `${JSON.stringify(v)} became ${JSON.stringify(now[f])}`);
    }
  }
  done(`walk ${mode}`);
}
clean('Today');
if (mode === 'empty') {
  ok('starts with small jobs', !!$('.st-row')); await press($('.st-row')); ok('one press adds one', Object.keys(S().chores).length === 1);
  await press(byText('.btn', 'That’s enough')); ok('then the flat shows', !!$('.fl-card'));
  await tab('home'); clean('Home'); await tab('life'); clean('Bills'); await tab('today');
  await press($('#btnAdd')); await press(byText('.mn-tile', 'Bill')); ok('+ opens a bill', !!$('.sheet')); await closeAll(); done(`walk ${mode}`);
}
// folds
const cards = $$('#view-today .can-fold'); ok('Today has cards that fold', cards.length >= 5, cards.length);
for (const id of cards.map(c => c.dataset.card)) {
  const c = () => $(`[data-card="${id}"]`), was = c().classList.contains('folded'), name = text(c().querySelector('.fold-bar b'));
  ok(`${id} has a name`, name.length > 2 && name !== 'Card', name);
  await press(c().querySelector('.fold-btn')); ok(`${id} folds`, c().classList.contains('folded') !== was);
  window.__calamansi.store.update(s => ({ ...s })); await wait(20); ok(`${id} stays so`, c()?.classList.contains('folded') !== was);
  await press(c().querySelector(was ? '.fold-btn' : '.fold-bar')); ok(`${id} opens again`, c().classList.contains('folded') === was);
}
// the flat
ok('five rooms', $$('.fl-room').length === 5); await press($('.fl-room[data-room=bathroom]')); ok('a room opens', /Bathroom/.test(text('.fl-sheet h2'))); clean('a room'); await closeAll();
await hold($('.fl-room[data-room=kitchen]')); ok('a hold starts a rescue there', !!$('.rs-sheet')); ok('with jobs', $$('.rs-list .rs-row').length > 0); await closeAll();
// a chore: menu, not now, undo
const line = () => $('.ch-line[data-chore=c1]');
ok('laundry is on Today', !!line()); await hold(line()); ok('hold opens its menu', /Laundry/.test(text('.menu-sheet h2'))); clean('the menu');
await press(byText('.mn-tile', 'Not now')); await press(byText('.mn-row', 'Tomorrow')); await wait(300); ok('it waits until tomorrow', S().chores.c1.snooze === '2026-12-25' && !line(), `${S().chores.c1.snooze} ${!!line()} ${text(line())}`);
ok('when it was last done did not move', S().chores.c1.lastDone === before.chores.c1.lastDone);
await press(byText('.t-btn', 'Undo')); await wait(300); ok('Undo brings it back', !!line() && !S().chores.c1.snooze);
await press(line().querySelector('.ch-tick')); ok('one press ticks it', S().chores.c1.lastDone === '2026-12-24');
// swipe
const swipe = async (el, dx) => {
  const ev = (t, x) => { const e = new Event(t, { bubbles: true, cancelable: true }), p = [{ clientX: x, clientY: 300 }]; e.touches = t === 'touchend' ? [] : p; e.changedTouches = p; el.dispatchEvent(e); };
  ev('touchstart', 195); ev('touchend', 195 + dx); await wait(40);
};
const other = $('.ch-line');
if (other) { const id = other.dataset.chore, last = S().chores[id].lastDone; await swipe(other, 120); ok('a swipe to the right ticks', S().chores[id].lastDone !== last || S().chores[id].lastDone === '2026-12-24'); }
// rescue
await press(byText('.rs-mode', '10 min')); ok('the list opens', $$('.rs-list .rs-row').length >= 3); clean('the rescue list');
const n0 = $$('.rs-list .rs-row').length; await press($('.rs-list .btn')); ok('Swap gives another', $$('.rs-list .rs-row').length >= n0 - 1);
await press($('.rs-top .step-b[aria-label="More time"]')); ok('more time, more jobs', $$('.rs-list .rs-row').length > n0 - 1);
await press($('.rs-go')); ok('it runs', !!$('.rs-run h2')); clean('the rescue');
await press($('.rs-run .sheet-x')); await wait(300); ok('left halfway it waits on Today', !!$('.rs-back')); await press($('.rs-back'));
await press(byText('.rs-acts .btn', 'Skip')); for (let i = 0; i < 40 && !$('.rs-end'); i++) await press(byText('.rs-acts .btn', 'Done'));
ok('it ends with a count', /jobs? done/.test(text('.rs-end'))); ok('it is kept', !!S().settings.rescue); await press(byText('.rs-end .btn', 'Nice')); await wait(300); ok('and closes', !$('.rs-run') && !$('.rs-back'));
// home
await tab('home'); clean('Home'); await press(byText('.ch-rooms .chip', 'Bathroom')); ok('one room at a time', $$('.card.chore').length >= 1 && $$('.card.chore').length < 6); await press(byText('.ch-rooms .chip', 'All'));
for (const p of ['Supplies', 'Flat', 'Chores']) { const b = $$('#view-home .seg button').find(x => text(x).toLowerCase().includes(p.toLowerCase())); ok(`${p} part`, !!b); if (b) { await press(b); clean(p); } }
ok('the part is remembered', !!JSON.parse(localStorage.getItem('calamansi.view') || '{}')['home.seg']);
await press($('.card.chore button[aria-label^="More for"]')); await press(byText('.mn-row', 'Change it')); ok('the edit sheet', !!$('.ch-sheet')); clean('the edit sheet'); await closeAll();
await press($('#btnAdd')); clean('Add'); await press(byText('.mn-tile', 'Chore'));
const nm = $('.ch-sheet input'); nm.value = 'Fix the shelf'; nm.dispatchEvent(new Event('input', { bubbles: true })); await press(byText('.ch-sheet .seg button', 'Just once')); await press($('.ch-sheet .sh-foot .btn.primary'));
const once = Object.values(S().chores).find(c => c.title === 'Fix the shelf'); ok('a one-time chore', !!once?.once, JSON.stringify(once)); await closeAll();
// bills
await tab('life'); clean('Bills'); await hold($('.lf-bill[data-bill=b1]')); ok('a bill has a menu', /Rent/.test(text('.menu-sheet h2'))); await press(byText('.mn-tile', 'Paid')); await wait(300); ok('paid moves it on', S().bills.b1.due > before.bills.b1.due);
await press($('.lf-bill .lf-open')); await press(byText('.menu-sheet button', 'Change it')); ok('its sheet', !!$('.ch-sheet')); clean('the bill sheet'); await closeAll();
// settings, search
await press($('#btnMore')); clean('Settings'); ok('diagnostics start closed', $('[data-card="set.diag"]').classList.contains('folded'));
await press($('#btnSearch')); const q = $('.search input'); q.value = 'bins'; q.dispatchEvent(new Event('input', { bubbles: true })); await wait(); ok('search finds it', /Take the bins out/.test(text('.search .res'))); clean('search');
await press($('.search .item')); ok('and opens its menu', !!$('.menu-sheet')); await closeAll();
// everything that was there is still there
const s = S(); for (const k of ['chores', 'supplies', 'bills']) for (const id of Object.keys(before[k])) ok(`${k}.${id} kept`, !!s[k][id]);
ok('saved signs stay as they were saved', s.chores.c1.icon === before.chores.c1.icon);
done(`walk ${mode} ${process.argv[3] || ''}`);
