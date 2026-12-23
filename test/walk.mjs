// A walk through the real app in jsdom: every card folds, holds and swipes work, a rescue from start to end, "not now", rooms, menus, search,
// and what a 2.4.0 device had saved is still there afterwards. JSDOM_DIR=/folder/with/jsdom node test/walk.mjs [busy|empty|old]
import { boot, $, $$, text, press, hold, wait, byText, closeAll, ok, done } from './dom.mjs';
import { spawnSync } from 'node:child_process';
const mode = process.argv[2], self = new URL(import.meta.url).pathname;
if (!mode) {
  let bad = 0;
  for (const [m, ui] of [['busy', 'paper'], ['busy', 'arcade'], ['empty', 'clean'], ['old', 'clean'], ['link', 'paper']]) bad |= spawnSync(process.execPath, [self, m, ui], { stdio: 'inherit' }).status;
  process.exit(bad);
}
const NOW = '2026-12-24T13:30:00+03:00', S = () => window.__calamansi.store.get(), clone = (x) => JSON.parse(JSON.stringify(x));
let state, shifts;
if (mode === 'old') ({ state, shifts } = await import('./fixture.mjs'));
else { const L = await import('./lab/seed.js'); state = L.seed(mode === 'link' ? 'busy' : mode, new Date(NOW)); shifts = L.shifts(new Date(NOW)); }
const before = clone(state);
const line1 = Buffer.from(JSON.stringify({ id: 'zz99', to: 'calamansi', type: 'bill', date: '2026-12-24', data: { title: 'Test club', sar: 30, every: 0 }, raw: 'club 30' })).toString('base64url');
await boot({ hash: mode === 'link' ? `?do=take&from=citrus#item=${line1}` : '', time: mode === 'old' ? '2026-11-17T21:30:00+03:00' : NOW, ui: process.argv[3] || 'paper', store: { 'calamansi.state.v1': state, 'calamansi.shifts': shifts } });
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
if (mode === 'link') {   // a line from Citrus by link: shown, saved only by a press
  await wait(300); ok('the sheet shows it', /A new bill: Test club, 30 SAR/.test(text('.sheet'))); ok('nothing is saved yet', !S().bills['cx-zz99']); ok('the address is clean', !/item=/.test(location.href)); clean('the link');
  await press(byText('.sheet .btn', 'Save')); ok('a press saves it', S().bills['cx-zz99']?.amount === 30 && S().cx['cx-zz99'].s === 'done'); await wait(300); await press(byText('.t-btn', 'Undo')); ok('Undo takes it back', !S().bills['cx-zz99']); done(`walk ${mode}`);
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
for (const p of ['Supplies', 'Things', 'The flat', 'Chores']) { const b = $$('#view-home .seg button').find(x => text(x).toLowerCase().includes(p.toLowerCase())); ok(`${p} part`, !!b); if (b) { await press(b); clean(p); } }
ok('the part is remembered', !!JSON.parse(localStorage.getItem('calamansi.view') || '{}')['home.seg']);
await press($('.card.chore button[aria-label^="More for"]')); await press(byText('.mn-row', 'Change it')); ok('the edit sheet', !!$('.ch-sheet')); clean('the edit sheet'); await closeAll();
await press($('#btnAdd')); clean('Add'); await press(byText('.mn-tile', 'Chore'));
const nm = $('.ch-sheet input'); nm.value = 'Fix the shelf'; nm.dispatchEvent(new Event('input', { bubbles: true })); await press(byText('.ch-sheet .seg button', 'Just once')); await press($('.ch-sheet .sh-foot .btn.primary'));
const once = Object.values(S().chores).find(c => c.title === 'Fix the shelf'); ok('a one-time chore', !!once?.once, JSON.stringify(once)); await closeAll();
// bills
await tab('life'); clean('Bills'); await hold($('.lf-bill[data-bill=b1]')); ok('a bill has a menu', /Rent/.test(text('.menu-sheet h2'))); await press(byText('.mn-tile', 'Paid')); await wait(300); ok('paid moves it on', S().bills.b1.due > before.bills.b1.due);
await press($('.lf-bill .lf-open')); await press(byText('.menu-sheet button', 'Change it')); ok('its sheet', !!$('.ch-sheet')); clean('the bill sheet'); await closeAll();
// things and repairs
const seg = (p) => press($$('#view-home .seg button').find(x => text(x).startsWith(p)));
await tab('home'); await seg('Things'); clean('Things'); ok('things are listed', $$('[data-thing]').length === 3); ok('the open repair is there', !!$('[data-repair=r1]'));
await press($('[data-thing=t2] .ch-open')); ok('a thing opens', /Water heater/.test(text('.mm-sheet h2'))); clean('a thing'); ok('an unknown check asks once', !!byText('.mm-sheet .chip', 'Half a year ago'));
await press(byText('.mm-sheet .chip', 'Half a year ago')); ok('and remembers', !!S().things.t2.care[0].last); ok('the sheet stays open', !!$('.mm-sheet'));
await press(byText('.mm-sheet .btn', 'Something’s wrong')); await wait(300); ok('what is wrong', !!$('.mm-em')); clean('what is wrong'); ok('the heater’s emergencies come first', /shock|tingle/i.test(text($('.mm-emb'))));
await press($('.mm-emb')); ok('steps and a number to call', $$('.mm-steps li').length >= 4 && !!$('.mm-call.sos[href="tel:911"]')); clean('an emergency');
await press(byText('.mm-sheet .btn', 'Mark it out of use')); await wait(300); ok('it is out of use', !!S().things.t2.stop); clean('a dangerous repair');
const danger = Object.values(S().repairs).find(r => r.danger); await press(byText('.mm-sheet .btn', 'It’s fixed')); await press(byText('.sheet .btn', 'Save')); await wait(300);
ok('fixed without a professional’s word: still out of use', !!S().things.t2.stop && S().repairs[danger.id].status !== 'done'); await closeAll();
await tab('today'); ok('Today says so, on top', /out of use/.test(text('.mm-needs')) && $('.td-cards .card').classList.contains('mm-needs')); clean('Today with a danger'); ok('and the picture', /out of use/.test($('.fl-room[data-room=bathroom]').getAttribute('aria-label')));
await press(byText('.mm-needs .ch-open', 'Water heater')); await press(byText('.mm-stop .btn', 'A professional checked it')); const who = $$('.sheet').pop().querySelector('input[list]'); who.value = 'Test Electrician'; await press(byText('.sheet .btn', 'Yes, it is checked')); await wait(300);
ok('back in use after the check', !S().things.t2.stop && S().repairs[danger.id].status === 'done' && S().repairs[danger.id].by === 'Test Electrician'); await closeAll();
await press(byText('.mm-needs .ch-open', 'The tap drips')); ok('the repair opens', /tap drips/.test(text('.mm-sheet h2'))); await press(byText('.mn-row', 'Find a time for the visit')); clean('visit times'); ok('times when you are home', $$('.sheet .mn-row b').some(x => /–/.test(text(x))));
await press([...document.querySelectorAll('.sheet-bg')].pop().querySelector('.mn-row')); await wait(300); ok('the visit is planned', S().repairs.r1.status === 'booked' && !!S().repairs.r1.when?.date, JSON.stringify(S().repairs.r1)); ok('and waits for the calendar', S().outbox.some(o => o.meta?.repair === 'r1'));
await press(byText('.mn-row', 'Write to a technician')); ok('the message is in Arabic', /السلام/.test($('.mm-ar').value)); clean('the message'); await closeAll();
await press($('#btnAdd')); await press(byText('.mn-tile', 'Thing')); await press(byText('.mm-kinds .mn-tile', 'Fridge')); await press(byText('.mm-sheet .btn', 'Save')); await wait(300); ok('a new thing with its checks', Object.values(S().things).some(t => t.kind === 'fridge' && t.care.length)); await closeAll();
// shared money
await tab('home'); await seg('The flat'); clean('The flat'); ok('who gives how much', $$('.mo-line').length >= 1 && /gives|give/.test(text('.mo-line'))); const c0 = Object.keys(S().costs).length;
await press(byText('.mo-card .btn', 'Add a cost')); clean('a cost'); { const i = $('.mo-amt'); i.value = '30'; i.dispatchEvent(new Event('input', { bubbles: true })); await wait(); ok('it says how much each', /10 SAR each/.test(text('.mo-each')), text('.mo-each')); }
await press(byText('.mo-usual .chip', 'Gas cylinder')); ok('a usual one is one press', $('.mo-amt').value === '30'); await press(byText('.sheet .btn', 'Save')); await wait(300); ok('saved', Object.keys(S().costs).length === c0 + 1);
await press(byText('.t-btn', 'Tell the flat')); ok('a message for the group', /I paid 30 SAR for Gas cylinder/.test($('.mm-ar').value), $('.mm-ar')?.value); await press(byText('.mm-sheet .chip', 'العربية')); ok('in Arabic too', /ريال/.test($('.mm-ar').value)); await press(byText('.mm-sheet .chip', 'Where we stand')); clean('the message for the group'); await closeAll();
for (let i = 0; i < 4 && $('.mo-line'); i++) { await press($('.mo-line .ch-tick')); await wait(30); } ok('one press each and it is even', /Everybody is even/.test(text('.mo-card')));
await press($('[data-cost=k1] .ch-open')); ok('a cost opens to change', $('.mo-amt').value === '60'); await press(byText('.sheet .chip', 'Not the same')); ok('parts of their own', $$('.mo-parts input').length === 3); await closeAll();
await tab('life'); await press($('[data-bill=b2] .btn')); ok('a shared bill asks who paid', /Who paid/.test(text('.mm-sheet'))); clean('a shared bill'); await press(byText('.sheet .btn', 'Paid')); await wait(300); ok('it is shared at once', Object.values(S().costs).some(c => c.bill === 'b2' && c.who.length === 3)); await closeAll();
await tab('home'); await seg('Supplies'); await press($('.ho-sic')); ok('a supply has a menu', !!byText('.mn-tile', 'share it')); clean('a supply’s menu'); await closeAll();
// the logo plays, the name goes home
{
  const lp = (x) => $(`.topbar [data-lp=${x}]`), view = () => $('nav.tabs button.active')?.dataset.view;
  await tab('life'); await press(lp('logo')); ok('the logo stays on the page', view() === 'life'); await press(lp('name')); ok('the name opens Today', view() === 'today');
  ok('one brand for each width', $$('[data-lp=logo] svg').length === 2 && $$('[data-lp=name]').every(b => b.type === 'button' && b.getAttribute('aria-label'))); await tab('home');
}
// lists, coming up, the machine
await seg('The flat'); await press($('[data-list=list-away]')); clean('a list'); const li0 = $$('.li-item').length; ok('a ready-made list', li0 >= 8); await press($('.li-item')); ok('a tick stays', $$('.li-item.on').length === 1 && !!S().lists['list-away']); await closeAll();
await tab('today'); ok('a begun list shows on Today', /Going away/.test(text('[data-card="today.lists"]'))); await press($('[data-card="today.lists"] .li-row')); await press(byText('.sheet .btn', 'Start over')); await closeAll(); ok('and goes when you start over', !$('[data-card="today.lists"]'));
await press($('#btnAdd')); await press(byText('.mn-row', 'The machine is running')); clean('the machine'); await press(byText('.mn-tile', '45 min')); await wait(330); ok('Today counts', /4[45] min left/.test(text('.ma-card')), text('.ma-card')); await press($('.ma-card .ch-tick')); ok('out, and the chore is done', !$('.ma-card') && S().chores.c1.lastDone === '2026-12-24'); await wait(300);
await tab('life'); ok('coming up', $$('.cm-row').length === 5); clean('coming up'); await press(byText('#view-life .btn', 'All ')); ok('all of it', $$('.cm-row').length > 5); await press($('.cm-row')); ok('a line opens what it is', !!$('.sheet')); await closeAll();
// a file with facts, through Settings
await press($("#btnMore")); { const f = $$('#view-more input[type=file]').find(x => /json/.test(x.accept)), blob = { name: 'x.json', text: async () => JSON.stringify({ app: 'calamansi', kind: 'broom-add', contract: 1, title: 'Test facts', things: [{ id: 'ex-1', name: 'Test lamp', kind: 'other', check: 'whose?' }, { id: 'ex-2', name: 'Left out', kind: 'other' }] }) }; Object.defineProperty(f, 'files', { value: [blob], configurable: true }); f.dispatchEvent(new Event('change', { bubbles: true })); await wait(60); }
ok('its preview has ticks', $$('.tk-row.on').length === 2); clean('the import'); await press($$('.tk-row')[1]); await press(byText('.sheet .btn', 'Put 1 in')); await wait(300); ok('only what was ticked goes in', !!S().things['ex-1'] && !S().things['ex-2']); ok('and it is on the list to check', /whose\?/.test(text('#view-home')));
await press($('#btnSearch')); { const i = $('.search input'); i.value = 'cupboard'; i.dispatchEvent(new Event('input', { bubbles: true })); await wait(); ok('search knows where the drill is', /Drill/.test(text('.search .res'))); } await closeAll(); $('.search')?.remove(); await wait(300);
// settings, search
await press($('#btnMore')); clean('Settings'); ok('diagnostics start closed', $('[data-card="set.diag"]').classList.contains('folded'));
await press($('#btnSearch')); const q = $('.search input'); q.value = 'bins'; q.dispatchEvent(new Event('input', { bubbles: true })); await wait(); ok('search finds it', /Take the bins out/.test(text('.search .res'))); clean('search');
await press($('.search .item')); ok('and opens its menu', !!$('.menu-sheet')); await closeAll();
// everything that was there is still there
const s = S(); for (const k of ['chores', 'supplies', 'bills', 'things', 'repairs', 'pros', 'notes', 'costs']) for (const id of Object.keys(before[k])) ok(`${k}.${id} kept`, !!s[k][id]);
ok('saved signs stay as they were saved', s.chores.c1.icon === before.chores.c1.icon);
done(`walk ${mode} ${process.argv[3] || ''}`);
