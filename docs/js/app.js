// Calamansi — Home & daily life. Chores fitted around your shifts and shared with flatmates, household supplies, the flat and bills.
// Split out of Citrus Maxima (16/11/2026); since 2.0 (25/11/2026) food is Zest's and the car Vehicular's (others.js links and reads
// them). Your shifts are read from Mandarin (shifts.json).
// Vanilla ES modules, no build step.
import * as store from './store.js';
import { mergeStates } from './store.js';
import * as G from './google.js';
import { createFeedback, openFix } from './feedback.js';
import * as R from './roster.js';
import * as D from './day.js';
import * as C from './chores.js';
import * as L from './life.js';
import * as CZ from './custom.js';
import * as HUB from './hub.js';
import * as MIG from './migrate.js';
import * as HU from './home-ui.js';
import * as HO from './house.js';
import * as LU from './life-ui.js';
import * as OT from './others.js';
import * as TU from './today-ui.js';
import * as FU from './flat-ui.js';
import * as RU from './rescue-ui.js';
import * as RM from './rooms.js';
import * as M from './memory.js';
import * as MU from './memory-ui.js';
import * as PH from './photos.js';
import * as MO from './money-ui.js';
import * as OB from './onebox.js';
import * as LI from './lists.js';
import * as LS from './lists-ui.js';
import { initOnebox, linkSheet } from './onebox-ui.js';
import * as CO from './costs.js';
import { takeSheet, initTake, inboxPart } from './take-ui.js';
import { isAdd } from './take.js';
import * as IB from './inbox.js';
import { initMenu, menuSheet } from './menu.js';
import { foldable } from './fold.js';
import { closeHints, hint } from './hint.js';
import { pic, plain } from './art.js';
import { startUpdates, checkNow } from './updates.js';
import { checkBackup, describeCounts } from './backup-check.js';
import { startLogoPlay } from './logoplay.js';
import { keepTyping, holdTyping, giveBack } from './typing.js';
import { drawSign } from './syncsign.js';
import { h, toast, keyOf, fromKey, addDays, startOfDay, fmtDate, pad2, DAY_NAMES, MONTHS, uid } from './util.js';

export const VERSION = '3.5.0';
const CITRUS_URL = 'https://citrus.citrusgrove.dev/';
const MANDARIN_URL = 'https://opus.citrusgrove.dev/';

// ---------------- runtime state (not persisted) ----------------
const rt = {
  view: 'today',
  events: {},             // dateKey -> events[] (Google Calendar), for "you are busy then"
  calendars: [],
  syncing: false,
  online: navigator.onLine,
  hub: { at: 0, shiftsAt: '', plan: null, zest: null, autolime: null },
  fromCitrus: false,
};
const $ = (s, el = document) => el.querySelector(s);
const S = () => store.get();

// ---------------- boot ----------------
async function boot() {
  applyTheme(); watchSheets(); applyTiming();
  for (const b of document.querySelectorAll('nav.tabs button[data-view]')) b.addEventListener('click', () => go(b.dataset.view));
  $('#btnRefresh').addEventListener('click', topPress);
  $('#btnReconnect').addEventListener('click', topPress);
  $('#btnAdd').addEventListener('click', addMenu);
  $('#btnMore').addEventListener('click', () => show('more'));
  $('#btnSearch').addEventListener('click', () => openSearch());
  document.addEventListener('keydown', (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName || '') || document.activeElement?.isContentEditable;
    if (e.key === 'Escape') { const sr = document.querySelector('.search'); if (sr) { sr.remove(); e.stopImmediatePropagation(); return; } closeTopSheet(); return; }
    if (typing) return;
    if (e.key === '/' && !document.querySelector('.search')) { openSearch(); e.preventDefault(); return; }
    if (document.querySelector('.sheet-bg, .search')) return;   // tab shortcuts never switch the page behind a sheet
    const tabs = CZ.visibleTabs(S());
    if (/^[1-5]$/.test(e.key) && tabs[+e.key - 1]) { show(tabs[+e.key - 1]); e.preventDefault(); }
    else if (e.key === 'r') topPress();
    else if (e.key === ',') show('more');
    else if (e.key === 's') { go('home', 'supplies'); e.preventDefault(); }
    else if (e.key === 'c') { HU.editSheet(null); e.preventDefault(); }
    else if (e.key === 'e') { RU.running() ? RU.openRun() : RU.planSheet('quick'); e.preventDefault(); }
    else if (e.key === '+' || e.key === 'a') { addMenu(); e.preventDefault(); }
    else if (e.key === '?') { shortcutsSheet(); e.preventDefault(); }
  });
  window.addEventListener('online', () => { rt.online = true; renderSync(); flushOutbox().then(render).catch(() => {}); });
  window.addEventListener('offline', () => { rt.online = false; renderSync(); });
  const sub = { S, update: (fn) => { for (const t of document.querySelectorAll('.toast.act')) if (Date.now() - (+t.dataset.at || 0) > 400) t.remove(); return store.update(fn); },   // an Undo from before the next thing you do would take that back too
     revert: store.revert, sheet: (c) => sheet(c), render: () => render(), go: (v, p) => go(v, p), busyOf, cheer, undoTo,
    planBlocks, summary: () => HUB.buildStatus(S(), new Date()).summary, hasShifts: () => R.has(), other: (app) => rt.hub[app] || null, signedIn: () => G.isSignedIn() || G.wasSignedIn(), foldable, nextOff: TU.nextOff, takePhoto, photoUrl, binPhoto, openOther, editOther: (coll, x) => coll === 'chores' ? HU.editSheet(x) : HU.supplySheet(x) };
  HU.initHome(sub); LU.initLife(sub); TU.initToday(sub); initMenu(sub); FU.initFlat(sub); RU.initRescue(sub); MU.initMemory(sub); initTake(sub); IB.initInbox({ S, update: (fn) => store.update(fn), render: () => render(), file: () => rt.hub.picks, undo: (before) => undoTo(before), ...inboxPart }); MO.initMoney(sub); initOnebox(sub); LS.initLists(sub); FU.setBroken(MU.broken); FU.setRoomExtra(MU.roomExtra);
  store.subscribe(() => { applyTiming(); render(); publishSoon(); });
  store.onRemoteSync(scheduleRemoteSave);
  loadCachedEvents(); R.load(); loadHubCache();
  const coming = G.takeRedirect().catch(e => ({ ok: false, message: e.message })); renderSync();   // back from Google? Its answer leaves the address at once; the app opens meanwhile
  handleIncoming();
  if (!rt.handled) show(location.hash.replace('#', '') || CZ.custom(S()).start);
  coming.finally(() => setTimeout(() => startUpdates({ used: !!rt.linked }), 700));   // never a restart while Google's answer is being exchanged, nor before a link (?do=…) has opened its sheet
  const cid = S().settings.clientId;
  G.onAuthChange(() => { renderSync(); render(); if (G.isSignedIn()) restoreFromCitrus(); });
  G.renewOnTap(() => { render(); refreshAll(false); });   // the hourly token renews on your next tap (phones only allow Google's window inside a tap)
  G.init(cid); G.stayFresh(() => { render(); refreshAll(false); });   // also when the app was opened without a connection
  const back = await coming; renderSync();
  if (cid && rt.online) {
    await G.renewQuietly();   // no tap needed while one of the Citrus apps is signed in on this device
    if (G.isSignedIn() && !back?.ok) refreshAll(false);
    else if (!G.isSignedIn() && G.wasSignedIn()) { G.auth.needsSignIn = true; renderSync(); render(); }
  }
  if (back) { toast(back.ok ? 'Signed in' : back.message, back.ok ? 'ok' : 'err'); if (back.ok) refreshAll(true, { full: true }); }
  restoreFromCitrus(true);
  navigator.storage?.persist?.().then(ok => { rt.storagePersisted = ok; }).catch(() => {});
  navigator.storage?.estimate?.().then(e => { rt.storageEst = e; }).catch(() => {});
  setInterval(() => {
    const busy = document.querySelector('.sheet-bg, .search, .hint-pop') || /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName || '');
    if (rt.view === 'today' && document.visibilityState === 'visible' && !busy) render();
  }, 60000);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') { flushRemoteSave(); return; }
    if (G.isSignedIn() && Date.now() - (S().google.lastSync || 0) > 2 * 60000) refreshAll(false);
    render();
  });
  window.addEventListener('pagehide', flushRemoteSave);
  setInterval(() => { if (document.visibilityState === 'visible' && G.isSignedIn() && rt.online && Date.now() - (S().google.lastSync || 0) > 5 * 60000) refreshAll(false); }, 60000);
  let wide = matchMedia('(min-width: 1100px)').matches; addEventListener('resize', () => { const w = matchMedia('(min-width: 1100px)').matches; if (w !== wide) { wide = w; render(); } });
  renderSync(); window.broomUp?.();
}
function applyTiming() { D.setTiming(CZ.custom(S()).day); applyLook(); }
/** Customise › Look: accent colour, bubbly or classic shapes, comfy or compact, celebrations — synced, set on <html>. */
function applyLook() { const l = CZ.custom(S()).look, r = document.documentElement; r.dataset.accent = l.accent; r.dataset.shape = l.shape; r.dataset.density = l.density; r.dataset.fun = l.fun ? 'on' : 'off'; }
/** A small burst of confetti from the middle of the screen (when celebrations are on and motion is welcome). */
function cheer(from) {
  if (!CZ.custom(S()).look.fun || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const r = (from?.getBoundingClientRect?.() || { left: innerWidth / 2, top: innerHeight / 2, width: 0, height: 0 }), x = r.left + r.width / 2, y = r.top + r.height / 2;
  // Broom: the dust is swept off to the right and a few sparkles rise (terracotta, peach, cream), not confetti
  const colors = ['#e2714f', '#f0a07f', '#c95a3a', '#ffd2bd'];
  for (let i = 0; i < 14; i++) {
    const p = document.createElement('i'), a = -Math.PI / 2 + (Math.random() - .3) * 1.6, d = 40 + Math.random() * 80;
    p.className = `confetti ${i % 3 ? 'dust' : 'sparkle'}`; p.style.cssText = `left:${x}px;top:${y}px;background:${colors[i % colors.length]};--dx:${Math.cos(a) * d + 30}px;--dy:${Math.sin(a) * d}px;--r:${Math.random() * 180 - 90}deg;`;
    document.body.append(p); setTimeout(() => p.remove(), 1000);
  }
}
/** Undo to an earlier copy, so that it holds on every device (tombstones for what was added since, fresh times for what came back). */
function undoTo(before) { store.replaceState(store.rebase(before), { bump: true, exact: S() }); render(); toast('Undone'); }
/** Citrus's planned blocks for Broom on a day (hub/citrus/plan.json). */
function planBlocks(key) { const p = rt.hub.plan; const day = p?.days?.[key]; return (Array.isArray(day?.blocks) ? day.blocks : []).filter(b => b && b.app === 'calamansi' && typeof b.title === 'string' && /^\d\d:\d\d$/.test(b.start || '') && b.status !== 'dismissed').slice(0, 4); }
// Arriving from another app or a link: ?from=citrus shows "← Citrus"; ?do=<action> (or #view) jumps straight there.
const DO = { today: ['today'], chores: ['home', 'chores'], home: ['home', 'chores'], chore: ['home', 'new'], supplies: ['home', 'supplies'], flat: ['home', 'flat'], bills: ['life', 'bills'], life: ['life', 'bills'], rescue: ['today', 'rescue'], things: ['home', 'things'], wrong: ['home', 'things'], open: ['today'], money: ['home', 'flat'], cost: ['home', 'flat'], take: ['today'], machine: ['today'], lists: ['home', 'flat'] };
function handleIncoming() {
  try {
    const q = new URLSearchParams(location.search);
    const from = String(q.get('from') || '').toLowerCase(), action = String(q.get('do') || '').toLowerCase();
    // food and the car moved to Zest and Autolime (2.0): an old link or bookmark goes straight on to them
    const moved = OT.movedTo(action) || OT.movedTo(location.hash.replace('#', '').split('&')[0]);
    if (moved) { rt.handled = true; location.replace(moved); return; }
    if (action === 'restore' && /^[\w-]{3,}$/.test(q.get('file') || '')) { try { sessionStorage.setItem(RESTORE, q.get('file')); } catch {} history.replaceState(null, '', location.pathname + '#more'); rt.handled = true; go('more'); return; }
    if (from === 'citrus') { rt.fromCitrus = true; try { sessionStorage.setItem('calamansi.fromCitrus', '1'); } catch {} }
    else { try { if (sessionStorage.getItem('calamansi.fromCitrus')) rt.fromCitrus = true; } catch {} }   // kept over a reload
    if (from === 'mandarin') rt.fromMandarin = true;
    const item = action === 'take' ? OB.fromLink(location.hash) : null;
    const target = DO[action] || DO[location.hash.replace('#', '')] || null;
    if (q.toString()) history.replaceState(null, '', location.pathname + (target ? `#${target[0]}` : location.hash || '#today'));
    if (!target) return;
    rt.handled = true; rt.linked = !!DO[action]; go(target[0], target[1]);
    if (target[0] === 'home' && target[1] === 'new') setTimeout(() => HU.editSheet(null), 300);
    if (action === 'wrong') setTimeout(() => MU.troubleSheet(), 200);
    if (action === 'open') setTimeout(() => openById(String(q.get('id') || '')), 200);
    if (action === 'machine') setTimeout(() => LS.machineMenu(), 200);
    if (action === 'take') setTimeout(() => linkSheet(item, (rt.hub.box || []).find(x => x?.id === item?.id)), 200);
    if (action === 'cost') setTimeout(() => MO.costSheet(null), 200);
    if (action === 'rescue') setTimeout(() => RU.running() ? RU.openRun() : RU.planSheet(String(q.get('mode') || 'quick')), 200);
  } catch (e) { console.warn('incoming', e); }
}

// Shown at the top of every screen when Google has been out of reach for a day. Before that a small "Sign in" in the top bar is
// enough: the hourly token has nearly always run out when you open the app, and nothing on screen needs it.
const longAgo = () => Date.now() - (S().google.lastSync || 0) > 24 * 3600000;
async function reconnect() { try { const going = G.signIn(); renderSync(); await going; renderSync(); toast('Signed in', 'ok'); refreshAll(true); } catch (e) { renderSync(); toast(e.message, 'err'); } }
/** The button at the top (and the r key): signs in when you are signed out, syncs when you are signed in. */
function topPress() { const t = renderSync(); if (t.act === 'signin') reconnect(); else if (t.act === 'sync' || !rt.online || rt.syncing) refreshAll(true); }
function authBanner() {
  if (!G.auth.needsSignIn || !rt.online || (G.wasSignedIn() && !longAgo())) return null;
  return h('div', { class: 'banner' }, h('span', { class: 'grow' }, 'Google needs a tap to reconnect. Nothing is lost.'),
    h('button', { class: 'btn sm primary', onClick: reconnect }, 'Sign in'));
}
/** "← Citrus" while you came from Citrus: one tap back, and Citrus toasts "Back from Broom" and refreshes its hub. */
function backBar() {
  if (!rt.fromCitrus && !rt.fromMandarin) return null;
  const to = rt.fromCitrus ? ['Citrus', `${CITRUS_URL}?from=calamansi`] : ['Opus', `${MANDARIN_URL}?from=calamansi`];
  return h('div', { class: 'back-bar' }, h('a', { class: 'btn sm ghost', href: to[1] }, `← ${to[0]}`), h('button', { class: 'btn sm ghost', 'aria-label': 'Hide', onClick: () => { rt.fromCitrus = rt.fromMandarin = false; try { sessionStorage.removeItem('calamansi.fromCitrus'); } catch {} render(); } }, '✕'));
}

/** ?do=open&id=chore-<id> (or thing, repair, bill, supply): straight to that one thing. */
function openById(ref) { const [, kind, id] = /^(chore|thing|repair|bill|supply|cost)-(.+)$/.exec(ref) || [], s = S(), named = { chore: 'chores', thing: 'things', repair: 'repairs', bill: 'bills', supply: 'supplies', cost: 'costs' }[kind]; let coll = named && s[named]?.[id] ? named : '', x = coll && s[coll][id]; if (!x) { coll = ['chores', 'bills', 'things', 'repairs', 'supplies', 'costs', 'pros', 'notes'].find(c => s[c]?.[ref]); x = coll && s[coll][ref]; }   // Citrus sends the bare id
  if (!x) return toast('That is no longer in Broom'); MU.openItem(coll, x); }
/** What the flat's memory does not open itself. */
function openOther(coll, x) { if (coll === 'bills') LU.billMenu(L.current(x)); else if (coll === 'chores') HU.choreMenu(x); else if (coll === 'supplies') HU.supplyMenu(x); else if (coll === 'costs') MO.costSheet(x); }

const VIEWS = ['today', 'home', 'life', 'more'];
const VIEW_NAMES = { today: 'Today', home: 'Home', life: 'Bills', more: 'Settings' };
const OLD = { chores: 'home', supplies: 'home', flat: 'home', bills: 'life', settings: 'more' };
/** Bottom tabs / rail in your order; hidden ones disappear (Settings › Customise). Today and Settings always stay. */
function applyTabs(c) {
  const nav = document.querySelector('nav.tabs'); if (!nav) return;
  for (const id of c.tabs.order) { const b = nav.querySelector(`button[data-view="${id}"]`); if (b) nav.insertBefore(b, nav.querySelector('#btnAdd')); }
  for (const b of nav.querySelectorAll('button[data-view]')) b.hidden = c.tabs.hidden.includes(b.dataset.view);
  nav.style.setProperty('--tabs', String(CZ.TABS.length - c.tabs.hidden.length + 1));
}
/** Open a tab, and optionally a part of it: go('people', 'birthdays'), go('free', 'family'). */
function go(view, part) {
  if (view === 'home' && part) HU.homePart(part === 'new' ? 'chores' : part);
  show(view);
}
function show(view) { document.documentElement.dataset.view = OLD[view] || view;
  view = OLD[view] || view;
  if (!VIEWS.includes(view)) view = 'today';
  rt.view = view;
  for (const s of document.querySelectorAll('section.view')) s.classList.toggle('active', s.id === `view-${view}`);
  for (const b of document.querySelectorAll('nav.tabs button[data-view]')) { b.classList.toggle('active', b.dataset.view === view); if (b.dataset.view === view) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); }
  history.replaceState(null, '', `#${view}`);
  render();
  window.scrollTo(0, 0);
}
function render() {
  applyTabs(CZ.custom(S())); closeHints();
  const fn = { today: TU.renderToday, home: HU.renderHome, life: LU.renderLife, more: renderMore }[rt.view] || TU.renderToday;
  const el = $(`#view-${rt.view}`); if (!el) return;
  const typing = holdTyping(el);   // a redraw while you type leaves the box as it is
  const y = window.scrollY, focus = document.activeElement && el.contains(document.activeElement) && document.activeElement.matches('.dir-search') ? { v: true } : null;
  let body;
  try { body = fn(); } catch (e) { console.error(e); body = crashCard(e); }   // one broken screen never blanks the app
  el.replaceChildren(...[backBar(), authBanner(), body].flat(Infinity).filter(Boolean));
  for (const c of el.querySelectorAll('.card[data-fold]')) foldCard(c);
  if (!el.querySelector('h1')) el.prepend(h('h1', { class: 'sr-only' }, VIEW_NAMES[rt.view] || 'Broom'));
  if (focus) { const i = el.querySelector('.kt-search'); if (i) { i.focus({ preventScroll: true }); i.setSelectionRange(i.value.length, i.value.length); } }
  if (Math.abs(window.scrollY - y) > 2) window.scrollTo(0, y);
  const pt = document.getElementById('pageTitle'), d = new Date(); if (pt) pt.textContent = rt.view === 'today' ? '' : `${DAY_NAMES[d.getDay()]} ${d.getDate()} ${MONTHS[d.getMonth()]}`;   // Today says the date in its own heading
  typing(); giveBack(el);
}
/** Every card with data-fold gets its corner: the name is its title, data-note is what a closed one still says, data-shut one that starts closed. */
function foldCard(c) { if (c.classList.contains('can-fold')) return; const t = c.querySelector('.title'), name = c.dataset.name || (t ? [...t.childNodes].filter(n => n.nodeType === 3).map(n => n.data).join(' ').trim() : '') || 'Card'; foldable(c, c.dataset.fold, name, { note: c.dataset.note || '', shut: c.dataset.shut === '1' }); }
/** The "+" beside the tabs: everything you can add, wherever you are. */
function addMenu() {
  menuSheet({ title: 'Add' }, [{ icon: 'broom', label: 'Chore', run: () => HU.editSheet(null) }, { icon: 'basket', label: 'Supply', run: () => HU.supplySheet(null) }, { icon: 'receipt', label: 'Bill', run: () => LU.billSheet(null) }, { icon: 'box', label: 'Thing', run: () => MU.pickKind() }, { icon: 'coins', label: 'Shared cost', run: () => MO.costSheet(null) }, { icon: 'people', label: 'Flatmate', run: () => HU.personSheet(null) }],
    [{ icon: 'wrench', label: 'Something’s wrong', run: () => MU.troubleSheet() }, { icon: 'bolt', label: RU.running() ? 'Carry on with the rescue' : 'Start a rescue', run: () => RU.running() ? RU.openRun() : RU.planSheet('quick') }, RM.rooms(S()).length < RM.LIMIT ? { icon: 'door', label: 'Room', run: () => FU.roomEdit(null) } : null, { icon: 'washer', label: 'The machine is running', run: () => LS.machineMenu() }, { icon: 'phone', label: 'Somebody to call', run: () => MU.proEdit(null) }, { icon: 'note', label: 'Note about the flat', run: () => MU.noteEdit(null) }, { icon: 'check', label: 'List to tick off', run: () => LS.editList(null) }]);
}
const fb = createFeedback({ key: 'calamansi.feedback', app: 'calamansi', name: 'Broom', version: VERSION, screen: () => VIEW_NAMES[rt.view] || rt.view, signedIn: () => G.isSignedIn(), api: (u, o) => G.gfetch(u, o) });   // "Needs a fix or an idea": to his own Drive, for Claude to read when he asks
function crashCard(e) {
  return h('div', { class: 'card warn' }, h('div', { class: 'title' }, 'This screen hit a problem'), h('div', { class: 'small' }, 'Your data is safe. Try another tab or sync. If it stays, send it as a fix, with what you tapped.'),
    h('div', { class: 'tiny dim', style: { marginTop: '6px' } }, String(e?.message || e).slice(0, 160)),
    h('div', { class: 'row wrap', style: { marginTop: '8px' } }, h('button', { class: 'btn sm', onClick: () => location.reload() }, 'Reload'), h('button', { class: 'btn sm', onClick: () => openFix({ kind: 'fault', id: String(e?.message || e), title: 'This screen hit a problem' }) }, 'Send it as a fix'), h('button', { class: 'btn sm', onClick: downloadBackup }, 'Backup')));
}

// Interfaces (Orange 8.12 pattern): Arcade / Clean / Paper + text size, chosen per device (localStorage, never synced); index.html applies them before first paint.
const UI_KEY = 'calamansi.ui';
function getUi() { let u = {}; try { u = JSON.parse(localStorage.getItem(UI_KEY) || '{}') || {}; } catch {} if (!u.ui) u.ui = 'paper'; /* 1.1: bright unless you pick Clean or Arcade */ if (!u.size) u.size = 'normal'; return u; }
function setUi(patch) { const u = { ...getUi(), ...patch }; try { localStorage.setItem(UI_KEY, JSON.stringify(u)); } catch {} applyTheme(); render(); if (rt.view === 'more') document.querySelector('#view-more .ui-pick')?.scrollIntoView({ block: 'nearest' }); }
function applyTheme() { const u = getUi(), r = document.documentElement; r.dataset.ui = u.ui; r.dataset.size = u.size; r.dataset.theme = u.ui === 'paper' ? 'light' : 'dark'; const m = document.querySelector('meta[name=theme-color]'); if (m) m.content = u.ui === 'paper' ? '#fff3e6' : u.ui === 'arcade' ? '#1c0f0a' : '#1a0f0b'; }

// ---------------- sync ----------------
function renderSync() {
  const dot = $('#syncDot'), txt = $('#syncText'), signed = G.isSignedIn(), top = G.showTop($('#btnReconnect'), $('#btnRefresh'), { signedIn: signed, before: G.wasSignedIn(), syncing: rt.syncing });
  drawSign(dot, txt, { online: rt.online, signed, before: G.wasSignedIn(), syncing: rt.syncing || top.word === 'Syncing…', saving: !!saving, dirty: rt.saveDirty, waiting: (S().outbox || []).length, problems: rt.lastProblems || [] }, S().google.email || 'Google');
  return top;
}
// state.json is written at most every 2.5 s, only when its content changed, and only if no other device wrote it since we
// read it — otherwise Calamansi pulls, merges and writes the merged copy. Drive answers "anything new?" through its changes
// feed, so a sync where nothing moved is a single request; only what changed is read again.
let saveTimer = null, saving = null;
// "not on Drive yet" survives closing the app: an edit made just before it closed would otherwise wait for the next edit to go up
const DIRTY_KEY = 'calamansi.dirty';
function markDirty(on) { rt.saveDirty = on; try { on ? localStorage.setItem(DIRTY_KEY, '1') : localStorage.removeItem(DIRTY_KEY); } catch {} }
try { if (localStorage.getItem(DIRTY_KEY)) rt.saveDirty = true; } catch {}
function scheduleRemoteSave() {
  if (!G.wasSignedIn()) return;
  markDirty(true);
  renderSync();
  clearTimeout(saveTimer);
  if (!G.isSignedIn() || !rt.online) return;   // stays dirty: the next sync saves it
  saveTimer = setTimeout(() => saveStateNow().catch(e => console.warn('remote save failed', e.message)), 2500);
}
function flushRemoteSave() { if (rt.saveDirty && G.isSignedIn() && rt.online) { clearTimeout(saveTimer); saveStateNow().catch(() => {}); } }
async function saveStateNow() {
  if (saving) { await saving.catch(() => {}); if (!rt.saveDirty) return; }
  saving = (async () => {
    const root = S().settings.driveFolder;
    rt.saveDirty = false;
    if (store.needsMerge()) await pullState(true);              // a copy recovered from damage never goes out before Drive's is merged in
    try { await G.saveRemoteState(root, stripForRemote(S())); }
    catch (e) {
      if (!e.conflict) { rt.saveDirty = true; throw e; }
      await pullState(true);                                   // someone else saved first: take theirs in, then write the union
      try { await G.saveRemoteState(root, stripForRemote(S()), { force: true }); } catch (e2) { rt.saveDirty = true; throw e2; }
    }
    rt.lastSave = Date.now(); if (!rt.saveDirty) markDirty(false);
  })().finally(() => { saving = null; renderSync(); }); renderSync();
  return saving;
}
// what goes to Drive: everything except what belongs to this device (sync bookkeeping, calendar outbox)
function stripForRemote(s) { const { outbox, google, ...rest } = s; return rest; }
const comparable = (s) => G.fingerprint(stripForRemote(s || {}), ['updatedAt']);
/** Read state.json and merge it in. Writes back only if the merged copy holds something Drive doesn't. */
async function pullState(fromConflict = false) {
  const remote = await G.loadRemoteState(S().settings.driveFolder);
  if (!remote) { store.merged(); scheduleRemoteSave(); return false; }
  if (typeof remote !== 'object' || (remote.app && remote.app !== 'calamansi')) throw new Error('state.json on Drive is not Broom’s — kept your copy (backups are in hub/calamansi/backups)');
  const force = fromConflict || store.needsMerge(); store.merged();
  if ((!force && (remote.updatedAt || 0) === (S().updatedAt || 0)) || comparable(remote) === comparable(S())) return false;
  const merged = mergeStates(S(), remote);
  merged.updatedAt = Math.max(S().updatedAt || 0, remote.updatedAt || 0) + (comparable({ ...merged, updatedAt: 0 }) !== comparable({ ...remote, updatedAt: 0 }) ? 1 : 0);
  store.replaceState(merged);
  if (comparable(merged) !== comparable(remote)) { if (fromConflict) rt.saveDirty = true; else scheduleRemoteSave(); }
  rt.lastPull = Date.now();
  return true;
}
const WATCH_KEY = 'calamansi.drive.watch';
function loadWatch() { try { const w = JSON.parse(localStorage.getItem(WATCH_KEY) || 'null'); return w && w.root === S().settings.driveFolder ? w : null; } catch { return null; } }
function saveWatch(w) { rt.watch = w; try { w ? localStorage.setItem(WATCH_KEY, JSON.stringify(w)) : localStorage.removeItem(WATCH_KEY); } catch {} }

async function syncCalendar(force) {
  if (!force && Date.now() - (rt.calendarAt || 0) < 4 * 60000) return;   // calendar has no cheap "anything new?", so it's throttled
  rt.calendars = await G.listCalendars();
  const now = new Date();
  await loadEvents(startOfDay(now), addDays(startOfDay(now), 43));
  rt.calendarAt = Date.now();
}
async function refreshAll(manual, { full = false } = {}) {
  if (!rt.online && manual) { toast('Offline — Broom syncs when you are back online'); return; }
  if (!G.isSignedIn()) { if (manual) toast(G.wasSignedIn() ? 'Tap Sign in at the top' : S().settings.clientId ? 'Tap Sign in at the top' : 'Add your Google client ID in Settings'); render(); return; }
  if (!rt.online) { if (manual) toast('You are offline'); return; }
  if (rt.syncing) { if (manual) toast('Already syncing…'); return; }   // one sync at a time
  rt.syncing = true; renderSync();
  const root = S().settings.driveFolder, problems = [];
  const step = async (label, fn) => { try { await fn(); } catch (e) { problems.push(`${label}: ${e.message}`); } };
  const t0 = performance.now();
  try {
    // 1. what moved on Drive since last time?
    let watch = loadWatch(), plan = null, newToken = '';
    const stale = !watch?.token || Date.now() - (watch.fullAt || 0) > 12 * 3600000;   // a full pass at least twice a day, whatever the feed says
    if (!full && !manual && !stale) {
      try { const ch = await G.changesSince(watch.token); if (ch) { newToken = ch.token; plan = classifyChanges(ch.changes, watch); if (ch.more) plan = null; } }
      catch (e) { if (e.auth) throw e; }
    }
    if (!plan) { G.reverify(); newToken = await G.startToken().catch(() => ''); plan = { full: true, state: true, hub: true }; }
    if (!G.seenStateRev() && !rt.stateLoaded) plan.state = true;   // read state.json once per app session at least
    rt.syncMode = plan.full ? 'full' : plan.state || plan.hub ? 'changes' : 'nothing new';
    // 2. state first (the merge decides what everything else shows), then the rest in parallel
    if (plan.state) await step('state', async () => { await pullState(); rt.stateLoaded = true; });
    await Promise.all([
      step('account', async () => { if (!S().google.email) { const u = await G.userInfo(); store.update(s => ({ ...s, google: { ...s.google, email: u.email } }), { remote: false, silent: true }); } }),
      plan.hub || !rt.hub.at ? step('hub', () => syncHub({ full: plan.full })) : null,
      step('calendar', () => syncCalendar(manual || plan.full)),
    ]);
    // 3. queued calendar writes, unsaved local changes
    await step('outbox', flushOutbox);
    await step('photos', flushPhotos);
    if (rt.saveDirty) await step('save', saveStateNow);
    // 4. remember where we are in the feed — only when everything worked, so a failed step is retried next time
    if (!problems.length && newToken) {
      const next = { ...(watch || {}), root, token: newToken };
      if (plan.full) Object.assign(next, await G.watchedFolders(root).catch(() => ({})), { fullAt: Date.now() });
      saveWatch(next);
    }
    // 5. a daily snapshot on Drive (14 kept), then tell the other apps
    if (!problems.length) G.backupDaily(root, stripForRemote(S()), keyOf(new Date())).catch(e => console.warn('backup', e.message));
    await step('publish', publish);
    store.update(s => ({ ...s, google: { ...s.google, lastSync: Date.now() } }), { remote: false, silent: true });
    rt.lastProblems = problems; rt.lastSyncMs = Math.round(performance.now() - t0);
    if (manual) toast(problems.length ? 'Synced with issues — see Settings › Diagnostics' : 'Synced', problems.length ? 'err' : 'ok');
    else if (problems.length) console.warn(problems);
  } catch (e) {
    rt.lastProblems = [e.message];
    if (manual) toast(e.message, 'err');
  } finally { rt.syncing = false; renderSync(); render(); }
}
const TAG_WATCH = { calamansi: 'me', mandarin: 'mandarin', citrus: 'citrus', zest: 'zest', autolime: 'autolime' };   // drive-layout.md tag → watch key
/** Turn a page of Drive changes into the smallest sync that covers them. null = can't tell, do a full pass. */
function classifyChanges(changes, w) {
  const plan = { state: false, hub: false }; if (w.claude === undefined) plan.hub = true;   // folders remembered by an older version: look until the next full pass
  const roots = new Set([w.hub, w.me].filter(Boolean));
  for (const c of changes) {
    if (roots.has(c.id) && (c.removed || c.trashed || !(c.parents || []).length)) { G.forgetFolders(); return null; }   // one of our folders vanished: rebuild
    const par = c.parents || [];
    if (w.claude && par.includes(w.claude) && c.name === 'picks-broom.json') plan.hub = true;
    if (par.includes(w.me) && c.name === 'state.json' && (c.props?.rev || '') !== G.seenStateRev()) plan.state = true;
    if (w.mandarin && par.includes(w.mandarin) && c.name === 'shifts.json') plan.hub = true;
    if (w.citrus && par.includes(w.citrus) && (c.name === 'plan.json' || c.name === 'outbox.json')) plan.hub = true;
    if ((w.zest && par.includes(w.zest)) || (w.autolime && par.includes(w.autolime))) { if (c.name === 'status.json') plan.hub = true; }
    if (par.includes(w.hub) && c.mimeType === 'application/vnd.google-apps.folder' && (c.name === 'mandarin' || c.name === 'citrus') && c.id !== w.mandarin && c.id !== w.citrus) return null;   // a folder Broom reads appeared: full pass
    const tag = c.mimeType === 'application/vnd.google-apps.folder' && !c.trashed && !c.removed ? c.props?.citrusApp : '';
    if (tag && TAG_WATCH[tag] && c.id !== w[TAG_WATCH[tag]]) { G.forgetApp(tag); return null; }   // a folder Calamansi uses got (re)tagged elsewhere: look again
  }
  return plan;
}

// ---------------- the hub: what Calamansi reads from other apps, and what it publishes ----------------
const HUB_KEY = 'calamansi.hub';
function loadHubCache() { try { const j = JSON.parse(localStorage.getItem(HUB_KEY) || 'null'); if (j && typeof j === 'object') rt.hub = { ...rt.hub, ...j }; } catch {} }
function saveHubCache() { try { localStorage.setItem(HUB_KEY, JSON.stringify(rt.hub)); } catch {} }
/** Read Mandarin's shifts.json (your shifts), Citrus's plan.json (blocks for Broom), Zest's and Vehicular's status.json (the
 *  food and car cards on Today; what Zest bought stocks your supplies) and, until the chores are taken over, Citrus's state (once). Read only. */
async function syncHub({ full = false } = {}) {
  const root = S().settings.driveFolder;
  const [sh, pl, zs, al, bx] = await Promise.all([G.readOtherFile(root, 'mandarin', 'shifts.json').catch(() => null), G.readOtherFile(root, 'citrus', 'plan.json').catch(() => null),
    G.readOtherFile(root, 'zest', 'status.json').catch(() => null), G.readOtherFile(root, 'autolime', 'status.json').catch(() => null), G.readOtherFile(root, 'citrus', 'outbox.json').catch(() => null)]);
  takeBox(bx?.data);
  rt.hub.zest = OT.cleanStatus(zs?.data, 'zest'); rt.hub.autolime = OT.cleanStatus(al?.data, 'autolime');
  const got = rt.hub.zest?.shopping?.bought || [];
  if (got.length && HO.needed(S()).length) { const r = HO.boughtFrom(S(), got); if (r.stocked.length) { const before = S(); store.update(() => r.state); toast(`Bought in Zest, stocked here: ${r.stocked.join(', ')}`, 'ok', { action: { label: 'Undo', run: () => undoTo(before) } }); } }
  if (sh?.data) { if (R.set(sh.data)) { rt.hub.shiftsAt = sh.modifiedTime || ''; rt.hub.shiftsError = ''; } else rt.hub.shiftsError = 'Opus’s shifts.json could not be read'; }
  else rt.hub.shiftsError = 'Opus has not published shifts.json yet';
  if (pl?.data && typeof pl.data === 'object' && !Array.isArray(pl.data)) rt.hub.plan = { days: pl.data.days && typeof pl.data.days === 'object' ? Object.fromEntries(Object.entries(pl.data.days).filter(([k]) => k >= keyOf(addDays(new Date(), -1))).slice(0, 21)) : {}, at: pl.modifiedTime || '' };
  { const f = await IB.read(G, root, 'picks-broom.json', rt.hub.picks); rt.hub.picks = f; if (f && !IB.waits()) rt.hub.picks = null; }   // things Claude picked for here: one line on Today, kept on this device only while it waits
  rt.hub.at = Date.now();
  if (!S().migrated) {
    const citrus = await G.readOtherFile(root, 'citrus', 'state.json').catch(() => null);
    if (citrus?.data && !S().migrated) offerMigration(citrus.data, 'Citrus on Drive');
  }
  saveHubCache(); void full;
}
// Taking over the chores from Citrus: offered once, with an Undo and a copy kept on Drive before it runs
let migrationOffered = false;
/** Lines typed in Citrus's one box: in at once, because he said yes there. What fits nothing waits on Today. */
function takeBox(file) {
  if (!file) return; rt.hub.box = (Array.isArray(file.items) ? file.items : []).filter(x => x?.to === 'calamansi').slice(0, 200);
  const before = S(), r = OB.takeAll(before, file); if (r.s === before) return; store.update(() => r.s); for (const d of r.drops) CAL.remove(d); if (r.said.length) toast(`From Citrus: ${r.said.slice(0, 3).join(' · ')}${r.said.length > 3 ? ` and ${r.said.length - 3} more` : ''}`, 'ok', { action: { label: 'Undo', run: () => undoTo(before) } });
}
function offerMigration(citrus, source) {
  const { counts } = MIG.homePart(citrus); if (!counts.chores) { if (source !== 'Citrus on Drive') toast(`No chores in ${source}`); return; } if (migrationOffered) return;
  migrationOffered = true;
  setTimeout(() => {
    const { close } = sheet([h('h2', {}, 'Bring your chores over from Citrus?'),
      h('p', { class: 'small' }, `Found in ${source}: ${MIG.describe(counts)}, with when each was last done and any time already planned in your calendar.`),
      h('p', { class: 'small muted' }, 'Broom copies them and owns them from now on. Nothing is deleted in Citrus. Anything you already changed here is kept: for each chore the newest edit wins. A copy of your Broom data as it is now is kept on Drive first, and you can Undo.'),
      h('div', { class: 'row wrap sh-foot' }, h('button', { class: 'btn primary grow', onClick: () => { close(); runMigration(citrus, source); } }, 'Bring them over'), h('button', { class: 'btn ghost', onClick: () => { close(); store.update(s => ({ ...s, migrated: { from: 'skipped', at: Date.now(), counts: {} } })); toast('Skipped. You can do it later in Settings › Backup and data.'); } }, 'Not now'))]);
  }, 300);
}
function backupBefore(what) { if (G.isSignedIn()) G.backupBefore(S().settings.driveFolder, stripForRemote(S()), what).catch(e => console.warn('backup before', e.message)); }
function runMigration(citrus, source) {
  const before = S(), r = MIG.applyMigration(before, citrus);
  if (!r.changed) { toast('No chores found'); return; }
  backupBefore('migration');
  try { store.replaceState(r.state, { bump: true }); smokeRender(); }
  catch (e) { console.warn(e); store.replaceState(before, { bump: true, exact: S() }); toast(`That copy would break the app (${String(e.message).slice(0, 60)}). Nothing was changed.`, 'err'); return; }
  render(); toast(`Brought over: ${MIG.describe(r.counts)}`, 'ok', { action: { label: 'Undo', run: () => { store.replaceState(before, { bump: true, exact: S() }); render(); toast('Undone: back to before the migration'); } } });
}
async function migrateNow() {
  if (!G.isSignedIn()) return toast('Sign in with Google first', 'err');
  try { const c = await G.readOtherFile(S().settings.driveFolder, 'citrus', 'state.json'); if (!c?.data) return toast('No Citrus data found on Drive'); migrationOffered = false; offerMigration(c.data, 'Citrus on Drive'); }
  catch (e) { toast(e.message, 'err'); }
}
// What Calamansi publishes: status.json for Citrus. At most every few seconds, only when it changed.
let pubTimer = null;
function publishSoon() { clearTimeout(pubTimer); if (!G.isSignedIn() || !rt.online) return; pubTimer = setTimeout(() => publish().catch(e => console.warn('publish', e.message)), 4000); }
async function publish() {
  if (!G.isSignedIn() || !rt.online) return;
  const root = S().settings.driveFolder, now = new Date();
  await G.writeOwnFile(root, 'status.json', HUB.buildStatus(S(), now), { omit: ['updatedAt'] });
  rt.publishedAt = Date.now();
}

// ---------------- calendar: your events (busy time); chores you plan are put on it by chores-cal.js ----------------
const busyEvent = (e) => !e.allDay && e.tag !== 'shift' && e.citrus !== 'shift' && !/^(shift|mandarin)$/.test(e.tag || '');
/** Minutes of `date` you are busy in Google Calendar (timed events only; your shifts come from Opus, so its shift mirror is left out). */
function busyOf(date) {
  const k = keyOf(date), out = [];
  for (const e of rt.events[k] || []) { if (!busyEvent(e)) continue; const a = (e.start - startOfDay(date)) / 60000, b = (e.end - startOfDay(date)) / 60000; if (b > 0 && a < 1440) out.push([Math.max(0, Math.round(a)), Math.min(1440, Math.round(b))]); }
  return out;
}
async function loadEvents(from, to) {
  if (!G.isSignedIn()) return;
  const ids = S().settings.calendarIds?.length ? S().settings.calendarIds : ['primary'], all = [];
  for (const id of ids) { try { all.push(...await G.listEvents(id, from, to)); } catch (e) { console.warn('cal', id, e.message); } }
  rt.events = {};
  for (const ev of all) (rt.events[keyOf(ev.start)] ||= []).push(ev);
  cacheEvents();
}
function cacheEvents() { try { localStorage.setItem('calamansi.events', JSON.stringify(rt.events, (k, v) => v instanceof Date ? v.toISOString() : v)); } catch {} }
function loadCachedEvents() { try { const raw = JSON.parse(localStorage.getItem('calamansi.events') || '{}'); for (const [k, list] of Object.entries(raw)) rt.events[k] = list.map(e => ({ ...e, start: new Date(e.start), end: new Date(e.end) })); } catch {} }
let flushing = null;
function flushOutbox() { if (!flushing) flushing = flushOutboxOnce().finally(() => { flushing = null; }); return flushing; }
async function flushOutboxOnce() {
  const ops = S().outbox || []; if (!ops.length || !G.isSignedIn() || !rt.online) return;
  const done = new Set();
  for (const op of ops) {
    if (op.meta?.timer && new Date(op.payload?.end) < new Date()) { done.add(op.id); continue; }   // the machine finished long ago: nothing to ring for
    try {
      if (op.type === 'create') {
        // a create whose answer was lost may already be in the calendar: look for it by its key before sending it again
        const payload = { ...op.payload, start: new Date(op.payload.start), end: new Date(op.payload.end), key: op.id };
        let ev = op.tried ? await G.findEventByKey(op.calendarId, op.id, addDays(payload.start, -1), addDays(payload.end, 1)).catch(() => null) : null;
        if (!ev) { store.update(s => ({ ...s, outbox: (s.outbox || []).map(o => o.id === op.id ? { ...o, tried: true } : o) }), { silent: true, remote: false }); ev = await G.createEvent(op.calendarId, payload); }
        // the chore it belongs to remembers the event, so moving it, ticking it early or deleting it later removes it
        const rid = op.meta?.repair; if (rid && ev?.id) store.update(s => s.repairs?.[rid]?.when?.key === op.id ? M.patch(s, 'repairs', rid, { when: { ...s.repairs[rid].when, eventId: ev.id, calendarId: op.calendarId } }) : s, { silent: true });
        const cid = op.meta?.chore; if (cid && ev?.id) store.update(s => s.chores?.[cid]?.next?.key === op.id ? C.updateChore(s, cid, { next: { ...s.chores[cid].next, eventId: ev.id, calendarId: op.calendarId } }) : s, { silent: true });
      } else if (op.type === 'delete') await G.deleteEvent(op.calendarId, op.eventId);
      done.add(op.id);
    } catch (e) { if (e.status && e.status >= 400 && e.status < 500 && e.status !== 401 && e.status !== 429) done.add(op.id); }   // rejected for good: don't retry forever
  }
  store.update(s => ({ ...s, outbox: (s.outbox || []).filter(op => !done.has(op.id)) }), { silent: true, remote: false });
}

// ---------------- photos ----------------
/** Pick or take a picture for a thing or a repair: shrunk, kept on this device at once, on Drive at the next sync. → its record, or null */
function takePhoto(of, kind = 'thing') {
  return new Promise((resolve) => {
    const inp = h('input', { type: 'file', accept: 'image/*', style: { display: 'none' } });
    inp.addEventListener('cancel', () => { inp.remove(); resolve(null); });
    inp.addEventListener('change', async () => {
      const f = inp.files?.[0]; inp.remove(); if (!f) return resolve(null);
      try { const blob = await PH.shrink(f), rec = PH.newRecord(of, kind); await PH.putLocal(rec.id, blob); store.update(s => M.save(s, 'photos', rec)); toast(`Photo kept${G.isSignedIn() ? '' : ' on this device, on Drive once you sign in'}`, 'ok'); resolve(rec); flushPhotos().catch(e => console.warn('photos', e.message)); }
      catch (e) { toast(`Couldn’t keep that photo: ${e.message}`, 'err'); resolve(null); }
    });
    document.body.append(inp); inp.click();
  });
}
let photoFlight = null;
function flushPhotos() {
  if (!G.isSignedIn() || !rt.online) return Promise.resolve(0);
  emptyBin();
  return photoFlight ||= PH.flush(S(), (kind, name, blob, props) => G.uploadPhoto(S().settings.driveFolder, kind, name, blob, props), (id, file) => { if (S().photos?.[id]) store.update(s => M.patch(s, 'photos', id, { file }), { background: true }); else G.binPhoto(file).catch(() => {}); }).finally(() => { photoFlight = null; });
}
const photoUrl = (p) => PH.urlOf(p, G.isSignedIn() ? (id) => G.photoBlob(id) : null);
/** The picture goes to Drive's bin a little later, so that Undo still finds it. */
const BIN = 'calamansi.photoBin', bin = (v) => { try { if (v) { localStorage.setItem(BIN, JSON.stringify(v.slice(-200))); return v; } return JSON.parse(localStorage.getItem(BIN) || '[]').filter(x => x?.id); } catch { return v || []; } };
function binPhoto(p) { bin([...bin(), { id: p.id, file: p.file || '', at: Date.now() }]); setTimeout(emptyBin, 8500); }
/** Also at every sync, so a photo removed offline or just before closing still goes. One that came back by Undo stays. */
function emptyBin() { for (const x of bin()) { if (Date.now() - x.at < 8000) continue; const drop = () => bin(bin().filter(y => y.id !== x.id)); if (S().photos?.[x.id]) { drop(); continue; } if (x.file && !G.isSignedIn()) continue; PH.dropLocal(x.id); if (x.file) G.binPhoto(x.file).then(drop, (e) => { if (e?.status === 404) drop(); }); else drop(); } }

// ---------------- sheets ----------------
const topSheet = () => [...document.querySelectorAll('.sheet-bg, body > .search')].pop() || null;
const sheetOpeners = new WeakMap();
function sheet(content) {
  const opener = document.activeElement && document.activeElement !== document.body ? document.activeElement : null;
  const bg = h('div', { class: 'sheet-bg', onClick: (e) => { if (e.target === bg) { if (topSheet() === bg) closeTopSheet(true); else close(); } } });
  const x = h('button', { class: 'sheet-x', type: 'button', 'aria-label': 'Close', title: 'Close (Esc)', onClick: () => { if (topSheet() === bg) closeTopSheet(); else close(); } }, '✕');
  const box = h('div', { class: 'sheet', role: 'dialog', 'aria-modal': 'true', tabindex: '-1' }, h('div', { class: 'handle' }), x, ...[content].flat());
  const title = box.querySelector('h2'); if (title) { title.id ||= 'sh-' + uid(); box.setAttribute('aria-labelledby', title.id); } else box.setAttribute('aria-label', 'Details');
  // remember typed edits, so Escape asks before throwing them away
  box.addEventListener('input', (e) => { if (e.target.matches?.('textarea, input:not([type=checkbox]):not([type=radio]):not([type=range]):not([type=search]):not([type=file]):not([data-nodirty])')) bg.dataset.dirty = '1'; });
  bg.append(box); document.body.append(bg); sheetOpeners.set(bg, opener); giveBack(box);
  const close = () => bg.remove();
  queueMicrotask(() => { if (!bg.isConnected || box.contains(document.activeElement)) return; const f = box.querySelector('input:not([type=hidden]):not([type=file]):not([type=checkbox]):not([data-nofocus]), textarea:not([data-nofocus]), select:not([data-nofocus])'); (f && !matchMedia('(hover: none)').matches ? f : box).focus({ preventScroll: true }); });
  return { close, box };
}
/** Escape, ✕ or a press beside it: close the top sheet; with unsaved typing, the first one only warns. */
function closeTopSheet(finger = matchMedia('(hover: none)').matches) {
  const bg = topSheet(); if (!bg) return false;
  if (bg.dataset.dirty && !bg.dataset.warned) { bg.dataset.warned = '1'; toast(finger ? 'Not saved yet: press again to throw it away' : 'Unsaved changes: press Esc again to discard'); setTimeout(() => { delete bg.dataset.warned; }, 4000); return true; }
  bg.remove(); return true;
}
function shortcutsSheet() {
  const rows = [['1 – 3', 'Today, Home, Bills (in your tab order)'], ['a', 'Add something'], ['e', 'Rescue'], [',', 'Settings'], ['/', 'Search everything'], ['c', 'New chore'], ['s', 'Household supplies'], ['r', 'Sync with Google now'], ['Esc', 'close the top sheet or the search'], ['?', 'this list']];
  sheet([h('h2', {}, 'Keyboard shortcuts'), h('div', { class: 'kv keys' }, rows.flatMap(([k, v]) => [h('kbd', {}, k), h('span', {}, v)]))]);
}
// Back button closes the top sheet: one history entry guards all open sheets.
let sheetGuard = false, sheetSelfBack = false, lastSheetClose = 0;
// the second tap of a double-tap on Save lands on whatever was under the sheet (the bottom tabs): swallow it
document.addEventListener('click', (e) => { if (Date.now() - lastSheetClose < 280 && !e.target.closest?.('.sheet, .toast')) { e.preventDefault(); e.stopPropagation(); } }, true);
function watchSheets() {
  new MutationObserver((muts) => {
    const removed = muts.flatMap(m => [...m.removedNodes]).filter(n => n.classList?.contains('sheet-bg') || n.classList?.contains('search')), open = document.querySelectorAll('.sheet-bg, body > .search').length;
    if (removed.length) lastSheetClose = Date.now();
    document.documentElement.classList.toggle('sheet-open', open > 0);
    for (const bg of removed) { const o = sheetOpeners.get(bg); if (o?.isConnected && !topSheet()) o.focus({ preventScroll: true }); }
    if (open && !sheetGuard) { history.pushState({ cSheet: 1 }, '', location.href); sheetGuard = true; }
    else if (!open && sheetGuard && !sheetSelfBack && history.state?.cSheet) { sheetSelfBack = true; history.back(); }
  }).observe(document.body, { childList: true });
  addEventListener('popstate', () => {
    if (sheetSelfBack) { sheetSelfBack = false; sheetGuard = false; if (topSheet()) { history.pushState({ cSheet: 1 }, '', location.href); sheetGuard = true; } return; }
    sheetGuard = false; const bg = topSheet(); if (bg) { bg.remove(); if (topSheet()) { history.pushState({ cSheet: 1 }, '', location.href); sheetGuard = true; } }
  });
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Tab') return; const bg = topSheet(); if (!bg) return;
    const f = [...bg.querySelectorAll('a[href], button:not([disabled]), input:not([disabled]):not([type=hidden]), select, textarea, [tabindex]:not([tabindex="-1"])')].filter(x => x.offsetParent !== null || x === document.activeElement);
    if (!f.length) { e.preventDefault(); return; }
    const i = f.indexOf(document.activeElement);
    if (!bg.contains(document.activeElement) || (e.shiftKey && i <= 0) || (!e.shiftKey && i === f.length - 1)) { e.preventDefault(); (e.shiftKey ? f[f.length - 1] : f[0]).focus(); }
  });
}

// ---------------- search: everything in the app
function openSearch() {
  if (document.querySelector('.search')) return;
  const s = S(), all = [];
  for (const c of C.choreList(s)) all.push({ icon: c.icon, name: c.title, sub: `chore · ${c.once ? 'once' : `every ${c.every} days`}${c.note ? ` · ${c.note}` : ''}`, open: () => HU.choreMenu(c) });
  for (const x of HO.supplyList(s)) all.push({ icon: x.icon, name: x.name, sub: `household supply · ${HO.LEVELS.find(l => l[0] === x.level)[1].toLowerCase()}`, open: () => go('home', 'supplies') });
  for (const b of L.billList(s)) all.push({ icon: b.icon, name: b.title, sub: `${b.kind} · due ${fmtDate(fromKey(b.due))}`, open: () => LU.billMenu(b) });
  for (const r of RM.rooms(s)) all.push({ icon: RM.kindOf(r.kind)[2], name: r.name, sub: 'room', open: () => FU.roomSheet(r.id) });
  for (const t of M.list(s, 'things')) all.push({ icon: t.icon, name: t.name, sub: ['thing', t.where, RM.roomOf(s, M.roomFor(s, t))?.name, t.brand, t.model, t.serial, t.note].filter(Boolean).join(' · '), open: () => MU.thingSheet(t.id) });
  for (const r of M.list(s, 'repairs')) all.push({ icon: r.icon, name: r.title, sub: ['repair', s.things?.[r.thing]?.name, r.by, r.note].filter(Boolean).join(' · '), open: () => MU.repairSheet(r.id) });
  for (const p of M.pros(s)) all.push({ icon: 'phone', name: p.name, sub: ['to call', p.trade, p.note].filter(Boolean).join(' · '), open: () => MU.proEdit(p) });
  for (const n of M.list(s, 'notes')) all.push({ icon: 'note', name: n.title, sub: `note · ${n.text}`, open: () => MU.noteEdit(n) });
  for (const l of LI.lists(s)) all.push({ icon: l.icon, name: l.title, sub: `list · ${l.items.map(i => i.t).join(' · ')}`, open: () => LS.listSheet(l.id) });
  for (const x of CO.costList(s)) all.push({ icon: x.icon, name: x.title, sub: `shared cost · ${CO.sar(CO.hal(x.amount))} SAR · ${fmtDate(fromKey(x.date))}`, open: () => MO.costSheet(x) });
  for (const p of HO.people(s)) all.push({ icon: 'person', name: p.name, sub: 'flatmate', open: () => go('home', 'flat') });
  all.push({ icon: 'wrench', name: 'Something’s wrong', sub: 'broken leak shock gas smell fire technician emergency', open: () => MU.troubleSheet() }, { icon: 'bolt', name: 'Rescue', sub: 'ten minutes clean tidy guests', open: () => RU.planSheet('quick') }, { icon: 'gear', name: 'Settings', sub: 'look backup google customise', open: () => show('more') }, { icon: 'plate', name: 'Zest', sub: 'recipes meals fridge shopping list food', open: () => { location.href = OT.zestLink('today'); } }, { icon: 'car', name: 'Vehicular', sub: 'car service papers fuel trip', open: () => { location.href = OT.autolimeLink('dash'); } });
  let sel = 0, hits = [];
  const list = h('div', { class: 'res' });
  const paint = (q) => {
    const qq = q.trim().toLowerCase();
    hits = qq ? all.filter(x => x.name.toLowerCase().includes(qq) || x.sub.toLowerCase().includes(qq)).slice(0, 30) : all.slice(0, 12); sel = 0;
    list.replaceChildren(...(hits.length ? hits.map((x, i) => h('button', { class: `item ${i === sel ? 'hl' : ''}`, onClick: () => { box.remove(); x.open(); } }, pic(x.icon, 26), h('div', { class: 'grow' }, h('div', { class: 'name' }, x.name), h('div', { class: 'meta' }, x.sub.slice(0, 90))))) : [h('div', { class: 'empty small' }, 'Nothing found')]));
  };
  const inp = h('input', { type: 'search', placeholder: 'Search everything at home', onInput: (e) => paint(e.target.value), onKeydown: (e) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { sel = Math.max(0, Math.min(hits.length - 1, sel + (e.key === 'ArrowDown' ? 1 : -1))); [...list.children].forEach((c, i) => c.classList.toggle('hl', i === sel)); list.children[sel]?.scrollIntoView({ block: 'nearest' }); e.preventDefault(); }
    else if (e.key === 'Enter' && hits[sel]) { box.remove(); hits[sel].open(); }
  } });
  const box = h('div', { class: 'search', onClick: (e) => { if (e.target === box) box.remove(); } }, h('div', { class: 'box', role: 'dialog', 'aria-label': 'Search' }, inp, list));
  document.body.append(box); paint(''); setTimeout(() => inp.focus(), 30);
}

// ---------------- backups, restore, Drive check ----------------
async function backupsSheet() {
  let list = [];
  try { list = await G.listBackups(S().settings.driveFolder); } catch (e) { return toast(e.message, 'err'); }
  const { close } = sheet([h('h2', {}, 'Restore a daily backup'),
    h('p', { class: 'small muted' }, 'Broom keeps one snapshot of your chores, supplies, flat, repairs and bills per day on Drive (its backups folder, newest 14). Restoring replaces this copy and syncs it to your other devices.'),
    list.length ? h('div', { class: 'list' }, ...list.map(b => h('div', { class: 'item' }, h('div', { class: 'grow' }, h('div', { class: 'name' }, b.name.replace(/^state-|\.json$/g, '')), h('div', { class: 'meta' }, `${Math.max(1, Math.round(b.size / 1024))} KB`)),
      h('button', { class: 'btn sm', onClick: async () => { try { const j = await G.readBackup(b.id); close(); restoreSheet(j, { source: `Drive backup ${b.name}` }); } catch (e) { toast(e.message, 'err'); } } }, 'Restore')))) : h('div', { class: 'muted small' }, 'No backups yet — the first is made after today\'s sync.')]);
}
const PRE_KEY = 'calamansi.preRestore';
function preRestore() { if (rt.preRestore) return rt.preRestore; try { return JSON.parse(localStorage.getItem(PRE_KEY) || 'null'); } catch { return null; } }
function keepPreRestore() { const snap = { at: Date.now(), state: S() }; rt.preRestore = snap; try { localStorage.setItem(PRE_KEY, JSON.stringify(snap)); return true; } catch { return false; } }
function dropPreRestore() { rt.preRestore = null; try { localStorage.removeItem(PRE_KEY); } catch {} }
/** Draw every main screen off-page; a state that throws anywhere is rolled back before anyone sees an empty app. */
function smokeRender() { for (const fn of [TU.renderToday, HU.renderHome, LU.renderLife]) fn(); HUB.buildStatus(S(), new Date()); }
const when = (t) => t ? new Date(t).toLocaleString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : 'unknown date';
const RESTORE = 'calamansi.restore';   // a Drive file id, for this visit only: it survives the trip to Google's sign-in
/** Citrus › Backup sends you here with its dated file of every app: the usual preview, and nothing changes before you choose. */
async function restoreFromCitrus(say = false) {
  let id = ''; try { id = sessionStorage.getItem(RESTORE) || ''; } catch {} if (!id) return;
  if (!G.isSignedIn()) { if (say) toast('Sign in to Google first, then the backup opens here'); return; }
  try { sessionStorage.removeItem(RESTORE); } catch {}
  try { restoreSheet(await G.readBackup(id), { source: 'Your one backup from Citrus' }); } catch (e) { toast(e.message, 'err'); }
}
function restoreSheet(json, { source = 'Backup file' } = {}) {
  const chk = checkBackup(json); if (!chk.ok) { toast(`${source}: ${chk.error}`, 'err'); return; }
  const sm = chk.summary, cur = checkBackup({ ...S(), app: 'calamansi' }).summary, older = sm.savedAt && (S().updatedAt || 0) > sm.savedAt;
  const kv = (rows) => h('div', { class: 'kv' }, ...rows.flatMap(([a, b]) => [h('b', {}, a), h('span', {}, b)]));
  const { close } = sheet([h('h2', {}, 'Restore this backup?'), h('div', { class: 'small muted', style: { marginBottom: '10px' } }, source),
    h('div', { class: 'rs-cols' }, h('div', { class: 'card rs-in' }, h('div', { class: 'title' }, 'In the backup'), kv([['Saved', when(sm.savedAt)], ['Holds', describeCounts(sm.counts)]])), h('div', { class: 'card' }, h('div', { class: 'title' }, 'On this device now'), kv([['Saved', when(S().updatedAt)], ['Holds', describeCounts(cur?.counts)]]))),
    older ? h('div', { class: 'small late', style: { margin: '8px 0' } }, 'This backup is older than the data on this device. “Merge into mine” keeps your newer changes.') : null,
    chk.dropped.length ? h('div', { class: 'card warn' }, h('div', { class: 'title' }, `Left out: ${chk.dropped.length} part${chk.dropped.length > 1 ? 's' : ''}`), h('div', { class: 'tiny' }, chk.dropped.slice(0, 8).join(' · '))) : null,
    h('p', { class: 'small muted' }, 'Replace puts the backup in place of everything here, then on your other devices. Merge keeps both: for each item the newest edit wins. Either way Broom keeps a copy of your data as it is now, so you can undo.'),
    h('div', { class: 'row wrap' }, h('button', { class: 'btn danger grow', onClick: () => { close(); applyRestore(chk.state, { merge: false }); } }, 'Replace everything'), h('button', { class: 'btn primary grow', onClick: () => { close(); applyRestore(chk.state, { merge: true }); } }, 'Merge into mine'), h('button', { class: 'btn ghost', onClick: () => close() }, 'Cancel'))]);
}
function applyRestore(next, { merge = false } = {}) {
  const before = S(), kept = keepPreRestore();
  backupBefore(merge ? 'merge' : 'restore');
  const target = merge ? { ...mergeStates(before, next), updatedAt: Math.max(before.updatedAt || 0, next.updatedAt || 0) } : { ...next, outbox: before.outbox, google: before.google };
  try { store.replaceState(target); smokeRender(); }
  catch (e) { console.warn('restore rolled back', e); store.replaceState(before); dropPreRestore(); render(); toast(`That backup would break the app (${String(e.message).slice(0, 60)}). Nothing was changed.`, 'err'); return false; }
  store.replaceState(S(), { bump: true, exact: merge ? null : before });
  render();
  toast(`${merge ? 'Merged' : 'Restored'}${kept ? '' : ' (undo copy kept until you close the app)'}`, 'ok', { action: { label: 'Undo', run: undoRestore } });
  return true;
}
function undoRestore() { const snap = preRestore(); if (!snap?.state) { toast('Nothing to undo'); return; } store.replaceState(snap.state, { bump: true, exact: S() }); dropPreRestore(); render(); toast(`Back to your data from ${when(snap.at)}`, 'ok'); }
async function repairSheet() {
  const body = h('div', {}, h('div', { class: 'muted small' }, 'Looking through Broom’s Drive folder…'));
  const { close } = sheet([h('h2', {}, 'Check Drive'), body]);
  let rep; try { rep = await G.scanDrive(S().settings.driveFolder); } catch (e) { body.replaceChildren(h('div', { class: 'small' }, e.message)); return; }
  const issues = [...rep.twinFolders, ...rep.twinFiles].filter(t => t.fixable).length;
  body.replaceChildren(...[
    h('div', { class: 'small' }, `${rep.where ? rep.where + ' · ' : ''}${rep.folders} folders · ${rep.files} files · ${issues ? `${issues} duplicate${issues > 1 ? 's' : ''}` : 'no duplicates'}`),
    ...rep.twinFolders.map(t => h('div', { class: 'small', style: { marginTop: '6px' } }, t.fixable ? `▸ ${t.path} ×${t.items.length} — contents will be merged into the oldest` : t.tagged ? `▸ ${t.path} ×${t.items.length} — Citrus tidies app folders; open Citrus › Check Drive` : `▸ ${t.path} ×${t.items.length} — belongs to its own app; open that app to tidy it`)),
    ...rep.twinFiles.filter(t => t.fixable).map(t => h('div', { class: 'small', style: { marginTop: '6px' } }, `· ${t.path} ×${t.items.length} — newest kept, others to the trash`)),
    h('pre', { class: 'tiny', style: { background: 'var(--bg2)', padding: '10px', borderRadius: '10px', overflow: 'auto', marginTop: '10px', maxHeight: '40vh' } }, rep.tree.join('\n') || '(empty)'),
    issues ? h('button', { class: 'btn primary', style: { marginTop: '10px' }, onClick: async (e) => { e.target.disabled = true; e.target.textContent = 'Fixing…'; try { const r = await G.repairDrive(rep); saveWatch(null); close(); toast(`Fixed: ${r.moved} moved, ${r.trashed} to the trash (restorable for 30 days)`, 'ok'); refreshAll(false, { full: true }); } catch (err) { toast(err.message, 'err'); e.target.disabled = false; e.target.textContent = 'Fix duplicates'; } } }, 'Fix duplicates') : null].filter(Boolean));
}

// ---------------- SETTINGS ----------------
const czOpen = new Set(['Look']);
const hhmm = (m) => `${pad2(Math.floor(m / 60) % 24)}:${pad2(m % 60)}`;
const hmIn = (m, label, onChange) => h('input', { type: 'time', value: hhmm(m % 1440), 'aria-label': label, step: 900, onChange: (e) => { const [a, b] = e.target.value.split(':').map(Number); if (Number.isFinite(a)) onChange(a * 60 + (b || 0)); } });
function customiseCard() {
  const c = CZ.custom(S()), set = (part, patch) => store.update(s => CZ.setCustom(s, part, patch));
  const sec = (title, sub, ...kids) => h('details', { class: 'cz-sec', open: czOpen.has(title), onToggle: (e) => { e.currentTarget.open ? czOpen.add(title) : czOpen.delete(title); } }, h('summary', {}, h('b', {}, title), h('small', {}, sub)), ...kids);
  const chip = (on, label, onClick, extra = {}) => h('button', { class: `chip ${on ? 'sel' : ''}`, 'aria-pressed': on ? 'true' : 'false', onClick, ...extra }, label);
  const tabRow = ([id, label]) => { const hidden = c.tabs.hidden.includes(id), i = c.tabs.order.indexOf(id);
    return h('div', { class: 'cz-row' }, h('span', { class: 'grow' }, label), h('button', { class: 'btn sm ghost', 'aria-label': `Move ${label} up`, disabled: i === 0, onClick: () => set('tabs', { order: CZ.move(c.tabs.order, id, -1) }) }, '↑'), h('button', { class: 'btn sm ghost', 'aria-label': `Move ${label} down`, disabled: i === c.tabs.order.length - 1, onClick: () => set('tabs', { order: CZ.move(c.tabs.order, id, 1) }) }, '↓'),
      id === 'today' ? h('span', { class: 'tiny dim cz-fixed' }, 'always') : chip(!hidden, hidden ? 'Hidden' : 'Shown', () => set('tabs', { hidden: CZ.toggleIn(c.tabs.hidden, id) }))); };
  const numIn = (v, label, lo, hi, onChange) => h('input', { type: 'number', min: lo, max: hi, value: v || '', placeholder: 'off', inputmode: 'numeric', 'aria-label': label, style: { maxWidth: '110px' }, onChange: (e) => onChange(e.target.value === '' ? 0 : +e.target.value) });
  return h('div', { class: 'card cz', 'data-fold': 'set.custom' }, h('div', { class: 'title' }, 'Customise', hint('About Customise', 'What you choose here is the same on all your devices.')),
    sec('Your day', 'when home things can start and end',
      h('div', { class: 'tiny dim' }, 'Chores are fitted between these, around your shifts. After a night Broom always leaves about 8 hours for sleep first.'),
      h('div', { class: 'cz-row' }, h('span', { class: 'grow small' }, 'Up from'), hmIn(c.day.wake, 'Up from', (m) => set('day', { wake: m }))),
      h('div', { class: 'cz-row' }, h('span', { class: 'grow small' }, 'Nothing after'), hmIn(c.day.late, 'Nothing after', (m) => set('day', { late: m <= 6 * 60 ? m + 1440 : m })))),
    sec('Today', 'which cards, in what order',
      ...c.today.sections.order.map((id, i) => { const lab = CZ.SECTIONS.find(x => x[0] === id)[1], hidden = c.today.sections.hidden.includes(id);
        return h('div', { class: 'cz-row' }, h('span', { class: 'grow' }, lab), h('button', { class: 'btn sm ghost', 'aria-label': `Move ${lab} up`, disabled: i === 0, onClick: () => set('today', { sections: { ...c.today.sections, order: CZ.move(c.today.sections.order, id, -1) } }) }, '↑'), h('button', { class: 'btn sm ghost', 'aria-label': `Move ${lab} down`, disabled: i === c.today.sections.order.length - 1, onClick: () => set('today', { sections: { ...c.today.sections, order: CZ.move(c.today.sections.order, id, 1) } }) }, '↓'),
          chip(!hidden, hidden ? 'Hidden' : 'Shown', () => set('today', { sections: { ...c.today.sections, hidden: CZ.toggleIn(c.today.sections.hidden, id) } }))); })),
    sec('Look', 'colour, shapes, spacing, celebrations',
      h('div', { class: 'tiny dim' }, 'Accent colour'), h('div', { class: 'cz-accents', role: 'radiogroup', 'aria-label': 'Accent colour' }, CZ.ACCENTS.map(([id, l, hex]) => h('button', { class: `cz-acc ${c.look.accent === id ? 'sel' : ''}`, role: 'radio', 'aria-checked': String(c.look.accent === id), style: { '--c': hex }, onClick: () => set('look', { accent: id }) }, h('i'), l))),
      h('div', { class: 'cz-row' }, h('span', { class: 'grow small' }, 'Shapes'), h('div', { class: 'seg' }, [['bubbly', 'Bubbly'], ['classic', 'Classic']].map(([k, l]) => h('button', { class: c.look.shape === k ? 'active' : '', 'aria-pressed': String(c.look.shape === k), onClick: () => set('look', { shape: k }) }, l)))),
      h('div', { class: 'cz-row' }, h('span', { class: 'grow small' }, 'Spacing'), h('div', { class: 'seg' }, [['comfy', 'Comfy'], ['compact', 'Compact']].map(([k, l]) => h('button', { class: c.look.density === k ? 'active' : '', 'aria-pressed': String(c.look.density === k), onClick: () => set('look', { density: k }) }, l)))),
      h('div', { class: 'cz-row' }, h('span', { class: 'grow small' }, 'Celebrations (a little confetti when you finish something)'), chip(c.look.fun, c.look.fun ? 'On' : 'Off', () => set('look', { fun: !c.look.fun })))),
    sec('Tabs', 'order, hide, start tab', ...[...c.tabs.order].map(id => tabRow(CZ.TABS.find(t => t[0] === id))), h('div', { class: 'cz-row' }, h('span', { class: 'grow small' }, 'Open on'), h('select', { 'aria-label': 'Open on', onChange: (e) => set('start', e.target.value) }, CZ.TABS.filter(([id]) => !c.tabs.hidden.includes(id)).map(([id, l]) => h('option', { value: id, selected: c.start === id }, l))))),
    h('button', { class: 'btn sm ghost', style: { marginTop: '8px' }, onClick: () => { const before = S(); store.update(s => ({ ...s, settings: { ...s.settings, custom: {} } })); toast('Customise back to the defaults', '', { action: { label: 'Undo', run: () => undoTo(before) } }); } }, 'Reset Customise'));
}
function uiPicker() {
  const u = getUi(), opt = (id, name, note) => h('button', { class: `ui-opt ${u.ui === id ? 'sel' : ''}`, 'aria-pressed': u.ui === id ? 'true' : 'false', onClick: () => setUi({ ui: id }) }, h('span', { class: `ui-thumb ui-${id}` }, h('i'), h('i'), h('b', {}, 'Aa')), h('b', {}, name), h('small', {}, note));
  return h('div', { class: 'ui-pick' }, h('div', { class: 'title' }, 'Interface on this device'), h('div', { class: 'ui-opts' }, opt('arcade', 'Arcade', '8-bit, the family look'), opt('clean', 'Clean', 'Dark, with colour'), opt('paper', 'Paper', 'Light, for daylight')),
    h('div', { class: 'row', style: { marginTop: '10px' } }, h('span', { class: 'small grow' }, 'Text size'), h('div', { class: 'seg ui-size' }, [['small', 'S'], ['normal', 'M'], ['large', 'L']].map(([k, l]) => h('button', { class: u.size === k ? 'active' : '', 'aria-label': `Text size ${k}`, 'aria-pressed': String(u.size === k), onClick: () => setUi({ size: k }) }, l)))));
}
function diagnosticsCard() {
  const s = S(), n = (k) => Object.keys(s[k] || {}).length;
  const rows = [
    ['Google', G.isSignedIn() ? `signed in as ${G.accountEmail() || s.google.email || '?'}` : G.wasSignedIn() ? 'session expired — tap Sign in' : 'not signed in'],
    ['Session', G.isSignedIn() ? `${G.tokenMinutesLeft()} min left · renews on your next tap` : '—'],
    ['Last sync', s.google.lastSync ? `${new Date(s.google.lastSync).toLocaleString('en-GB')}${rt.syncMode ? ` · ${rt.syncMode}` : ''}${rt.lastSyncMs ? ` · ${(rt.lastSyncMs / 1000).toFixed(1)} s` : ''}` : 'never'],
    ['Drive requests', `${G.stats.requests} sent · ${G.stats.retries} retried · ${G.stats.errors} failed · ${G.stats.skippedWrites} unchanged writes skipped`],
    ['Last Google error', G.stats.lastError ? `${G.stats.lastError} (${new Date(G.stats.lastErrorAt).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })})` : 'none'],
    ['Unsaved to Drive', rt.saveDirty ? 'yes — saves on the next sync' : 'no'],
    ['This device', `${store.persistence.ok ? 'saved' : 'not saved: ' + store.persistence.lastError} · ${Math.round(store.persistence.bytes / 1024)} KB${rt.storagePersisted ? ' · protected from clean-up' : ''}`],
    ['Sync issues', (rt.lastProblems || []).length ? rt.lastProblems.join(' · ') : 'none'],
    ['Shifts from Opus', R.has() ? `you: ${R.meName() || 'not picked in Opus'} · to ${R.coverEnd() ? fmtDate(R.coverEnd()) : '?'} · published ${R.updatedAt() ? new Date(R.updatedAt()).toLocaleString('en-GB') : '?'}` : (rt.hub.shiftsError || 'not read yet')],
    ['Citrus plan', rt.hub.plan ? `read ${rt.hub.plan.at ? new Date(rt.hub.plan.at).toLocaleString('en-GB') : ''}` : 'not read yet'],
    ['Published to the hub', rt.publishedAt ? `status.json at ${new Date(rt.publishedAt).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}` : 'not yet this session'],
    ['Your data', `${n('chores')} chores · ${n('supplies')} supplies · ${HO.people(s).length} flatmates · ${n('bills')} bills · ${n('things')} things · ${n('repairs')} repairs · ${n('photos')} photos · ${n('costs')} shared costs`],
    ['From Zest / Vehicular', `${rt.hub.zest ? 'Zest read' : 'Zest not read yet'} · ${rt.hub.autolime ? 'Vehicular read' : 'Vehicular not read yet'}`],
    ['Taken over from Citrus', s.migrated ? (s.migrated.from === 'skipped' ? 'skipped' : `${new Date(s.migrated.at).toLocaleDateString('en-GB')} · ${MIG.describe(s.migrated.counts || {})}`) : 'not yet'],
    ['Queued calendar writes', String((s.outbox || []).length)],
    ['Version', VERSION], ['Online', rt.online ? 'yes' : 'no'], ['Installed', window.matchMedia('(display-mode: standalone)').matches ? 'yes (home screen)' : 'browser tab'],
  ];
  return h('div', { class: 'card', 'data-fold': 'set.diag', 'data-shut': '1', 'data-note': `Broom ${VERSION}` }, h('div', { class: 'title' }, 'Diagnostics'), h('div', { class: 'kv' }, ...rows.flatMap(([a, b]) => [h('b', {}, a), h('span', {}, b)])),
    h('div', { class: 'row', style: { marginTop: '10px' } }, h('button', { class: 'btn sm', onClick: () => refreshAll(true) }, 'Sync now'), h('button', { class: 'btn sm', onClick: async (e) => { const b = e.currentTarget; b.disabled = true; b.textContent = 'Looking…'; const r = await checkNow(); b.disabled = false; b.textContent = 'Check for a new version'; toast(r === 'new' ? 'A new version is on its way' : r === 'offline' ? 'No connection just now' : 'You have the newest version', r === 'offline' ? 'err' : 'ok'); } }, 'Check for a new version'), h('button', { class: 'btn sm', onClick: async () => { const regs = await navigator.serviceWorker?.getRegistrations?.() || []; for (const r of regs) await r.unregister(); const ks = await caches.keys(); for (const k of ks) await caches.delete(k); location.reload(); } }, 'Reinstall app files')));
}
function renderMore() {
  const s = S(), signed = G.isSignedIn();
  const out = [h('h1', {}, 'Settings'), h('div', { class: 'card', 'data-fold': 'set.ui', 'data-name': 'Look' }, uiPicker()), customiseCard()];
  const cid = h('input', { type: 'text', value: s.settings.clientId, placeholder: '1234567890-xxxx.apps.googleusercontent.com', spellcheck: false, 'aria-label': 'OAuth client ID' });
  out.push(h('div', { class: 'card', 'data-fold': 'set.google' }, h('div', { class: 'title' }, 'Google', hint('About Google', ['Drive keeps Broom in step on all your devices and with your other apps (in Broom’s own folder), and brings your shifts from Opus.', 'Calendar takes your events out of your free time and holds the chores you plan.', 'Signing out signs out all your Citrus apps, on every device.'])),
    h('div', { class: 'row wrap', style: { marginTop: '8px' } },
      signed ? h('button', { class: 'btn', onClick: () => { const all = G.signOut(); saveWatch(null); render(); toast(all ? 'Signed out of Google in all your Citrus apps' : 'Signed out of Google', 'ok'); } }, 'Sign out of all Citrus apps') : h('button', { class: 'btn primary', onClick: async () => { try { if (cid.value.trim() !== s.settings.clientId) { store.update(x => ({ ...x, settings: { ...x.settings, clientId: cid.value.trim() } }), { remote: false }); } await G.init(cid.value.trim() || s.settings.clientId); const going = G.signIn(); renderSync(); await going; toast('Signed in', 'ok'); refreshAll(true, { full: true }); } catch (e) { toast(e.message, 'err'); } } }, 'Sign in with Google'),
      signed ? h('button', { class: 'btn', onClick: () => refreshAll(true) }, '↻ Sync now') : null),
    signed ? h('div', { class: 'small muted', style: { marginTop: '8px' } }, `${s.google.email || 'signed in'}${s.google.lastSync ? ` · last sync ${new Date(s.google.lastSync).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}` : ''}`) : null,
    h('details', { class: 'adv' }, h('summary', { class: 'small' }, 'Advanced'), h('div', { class: 'field' }, h('label', {}, 'OAuth client ID (the one Google Cloud client all your apps share)'), cid, h('div', { class: 'tiny dim' }, 'Only the client ID, never the secret. This site must be in the client’s "Authorised JavaScript origins".')),
      h('button', { class: 'btn sm', onClick: async () => { store.update(x => ({ ...x, settings: { ...x.settings, clientId: cid.value.trim() } }), { remote: false }); try { await G.init(cid.value.trim()); toast('Saved', 'ok'); } catch (e) { toast(e.message, 'err'); } } }, 'Save ID'),
      h('div', { class: 'field', style: { marginTop: '10px' } }, h('label', {}, 'Drive folder'), h('input', { value: s.settings.driveFolder, 'aria-label': 'Drive folder', onChange: (e) => { const v = e.target.value.trim() || 'My Apps'; if (/[\/\\]/.test(v) || v.length > 60) { e.target.value = s.settings.driveFolder; return toast('One folder name only (no “/”)', 'err'); } if (v !== 'My Apps' && !confirm(`Your apps share one folder, “My Apps”. Use “${v}” for Broom anyway? Opus's shifts and Citrus will not be found there.`)) { e.target.value = s.settings.driveFolder; return; } store.update(x => ({ ...x, settings: { ...x.settings, driveFolder: v } })); } }), h('div', { class: 'tiny dim' }, 'Keep “My Apps”: every app reads the hub there. Broom keeps its files in My Apps/hub/calamansi/.')))));
  if (signed) {
    const cals = rt.calendars, writable = cals.filter(c => /owner|writer/.test(c.accessRole || 'owner'));
    out.push(h('div', { class: 'card', 'data-fold': 'set.cals' }, h('div', { class: 'title' }, 'Calendars'),
      h('div', { class: 'tiny dim' }, 'Events in these calendars count as busy time.'),
      cals.length ? h('div', {}, ...cals.map(c => toggleRow(`${c.name}${c.primary ? ' (primary)' : ''}`, s.settings.calendarIds.includes(c.id), (on) => { store.update(x => ({ ...x, settings: { ...x.settings, calendarIds: on ? [...new Set([...x.settings.calendarIds, c.id])] : x.settings.calendarIds.filter(i => i !== c.id) } })); syncCalendar(true).then(render).catch(() => {}); }))) : h('div', { class: 'muted small' }, 'Sync to load calendars'),
      writable.length ? h('div', { class: 'field', style: { marginTop: '8px' } }, h('label', {}, 'Put planned chores on'), h('select', { onChange: (e) => store.update(x => ({ ...x, settings: { ...x.settings, planCalendarId: e.target.value } })) }, writable.map(c => h('option', { value: c.id, selected: (s.settings.planCalendarId || 'primary') === c.id || (c.primary && s.settings.planCalendarId === 'primary') }, c.name)))) : null,
      h('div', { class: 'field' }, h('label', {}, 'Alarm before a planned chore'), h('select', { onChange: (e) => store.update(x => ({ ...x, settings: { ...x.settings, alarmPlan: +e.target.value } })) }, [[0, 'No alarm'], [5, '5 minutes'], [10, '10 minutes'], [30, '30 minutes'], [60, '1 hour']].map(([v, l]) => h('option', { value: v, selected: (s.settings.alarmPlan ?? 10) === v }, l)))),
      h('div', { class: 'row wrap', style: { marginTop: '10px' } }, h('button', { class: 'btn sm', onClick: backupsSheet }, 'Daily backups'), h('button', { class: 'btn sm', onClick: repairSheet }, 'Check Drive'))));
  }
  out.push(h('div', { class: 'card', 'data-fold': 'set.apps' }, h('div', { class: 'title' }, 'Your apps', hint('What the apps share', 'Broom owns home: chores (shared with flatmates), household supplies, the flat and bills. Food is in Zest and the car in Vehicular. Broom writes its status.json (what Citrus shows: your chores due, supplies to buy, bills as dated tasks) and reads Opus’s shifts, Citrus’s plan, and Zest’s and Vehicular’s status for the cards on Today. It never writes into another app’s files.')),
    R.has() ? null : h('div', { class: 'small', style: { marginTop: '6px' } }, rt.hub.shiftsError ? `Shifts: ${rt.hub.shiftsError}.` : 'Shifts: sign in to read them from Opus.'),
    h('div', { class: 'row wrap', style: { marginTop: '8px' } }, h('a', { class: 'btn sm', href: `${CITRUS_URL}?from=calamansi`, target: '_blank', rel: 'noopener' }, 'Citrus'), h('a', { class: 'btn sm', href: `${MANDARIN_URL}?from=calamansi`, target: '_blank', rel: 'noopener' }, 'Opus'), h('a', { class: 'btn sm', href: OT.zestLink('today') }, 'Zest'), h('a', { class: 'btn sm', href: OT.autolimeLink('dash') }, 'Vehicular'), signed ? h('button', { class: 'btn sm', onClick: () => publish().then(() => toast('Published', 'ok')).catch(e => toast(e.message, 'err')) }, 'Publish now') : null)));
  out.push(diagnosticsCard());
  out.push(h('div', { class: 'card', 'data-fold': 'set.backup' }, h('div', { class: 'title' }, 'Backup and data'),
    h('div', { class: 'row wrap' },
      h('button', { class: 'btn', onClick: downloadBackup }, 'Backup'),
      (() => { const inp = h('input', { type: 'file', accept: '.json,application/json', style: { display: 'none' }, onChange: async (e) => { const f = e.target.files[0]; e.target.value = ''; if (!f) return; let j; try { j = JSON.parse(await f.text()); } catch { return toast(`${f.name} is not a backup file (it isn’t JSON)`, 'err'); } if (MIG.looksLikeCitrus(j)) { migrationOffered = false; offerMigration(j, f.name); return; } if (isAdd(j)) return takeSheet(j); restoreSheet(j, { source: f.name }); } }); return h('span', {}, inp, h('button', { class: 'btn', title: 'A Broom backup, or a Citrus backup to bring your chores over', onClick: () => inp.click() }, 'Restore or import')); })(), IB.inboxButton(),
      preRestore() ? h('button', { class: 'btn', onClick: undoRestore }, 'Undo restore') : null,
      signed ? h('button', { class: 'btn', onClick: migrateNow }, 'Bring chores over from Citrus') : null,
      oldCopyButton(),
      h('button', { class: 'btn danger', onClick: eraseSheet }, 'Erase this device…')),
    h('div', { class: 'tiny dim', style: { marginTop: '10px' } }, `Broom ${VERSION} · Home & daily life · your data lives in this browser and your own Google Drive.`)));
  out.push(fb.row());
  return out;
}
/** The kitchen and car records from before 2.0 stay in Calamansi's file as a fallback until you clear them (a Drive copy first, Undo). */
const OLD_PARTS = ['recipes', 'meals', 'pantry', 'shopping', 'cars'];
function oldCopy(s) { return OLD_PARTS.reduce((n, k) => n + Object.keys(s[k] || {}).length, 0) + (s.settings?.prices && Object.keys(s.settings.prices).length ? 1 : 0) + (s.settings?.driver ? 1 : 0); }
function oldCopyButton() {
  const s = S(), n = oldCopy(s); if (!n) return null;
  return h('button', { class: 'btn', title: 'Recipes, meals, the fridge, the old list and the car now live in Zest and Vehicular', onClick: () => {
    const { close } = sheet([h('h2', {}, 'Clear the old kitchen and car copy?'),
      h('p', { class: 'small' }, `Broom still holds the copy you moved to Zest and Vehicular: ${OLD_PARTS.map(k => [k, Object.keys(s[k] || {}).length]).filter(x => x[1]).map(([k, c]) => `${c} ${k === 'pantry' ? 'fridge items' : k === 'shopping' ? 'list items' : k}`).join(', ') || 'settings'}.`),
      h('p', { class: 'small muted' }, 'Zest and Vehicular are not touched. A copy of Broom as it is now goes to Drive first, and you can Undo.'),
      h('div', { class: 'row wrap sh-foot' }, h('button', { class: 'btn danger grow', onClick: () => { close(); clearOldCopy(); } }, 'Clear it'), h('button', { class: 'btn ghost', onClick: () => close() }, 'Keep it for now'))]);
  } }, 'Clear the old kitchen and car copy');
}
function clearOldCopy() {
  const before = S(); backupBefore('clear-old-kitchen-car');
  store.update(s => { const { prices, driver, ...settings } = s.settings || {}; return { ...s, ...Object.fromEntries(OLD_PARTS.map(k => [k, {}])), settings }; });
  render(); toast('Old kitchen and car copy cleared', 'ok', { action: { label: 'Undo', run: () => undoTo(before) } });
}
function downloadBackup() { const blob = new Blob([store.exportJSON()], { type: 'application/json' }); const a = h('a', { href: URL.createObjectURL(blob), download: `broom-backup-${keyOf(new Date())}.json` }); document.body.append(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000); }
const ownKeys = () => { const out = []; try { for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k && k.startsWith('calamansi.')) out.push(k); } } catch {} return out; };
function eraseSheet() {
  const signed = G.isSignedIn() || G.wasSignedIn();
  const { close } = sheet([h('h2', {}, 'Erase Broom on this device?'),
    h('p', { class: 'small' }, `This removes Broom's data from this browser only: chores, supplies, flatmates, things, repairs, photos, bills, settings and the interface choice (${ownKeys().length} saved items).`),
    h('p', { class: 'small muted' }, signed ? 'Your Google Drive copy is not touched. If you sign in again here, the next sync brings everything back from Drive.' : 'You are not using Google sync, so nothing else holds a copy: download a backup first if you may want it back.'),
    h('div', { class: 'row wrap sh-foot' }, h('button', { class: 'btn', onClick: downloadBackup }, 'Backup first'), h('button', { class: 'btn danger grow', onClick: () => { for (const k of ownKeys()) try { localStorage.removeItem(k); } catch {} close(); PH.wipe().finally(() => location.reload()); } }, 'Erase this device'), h('button', { class: 'btn ghost', onClick: () => close() }, 'Cancel'))]);
}
function toggleRow(label, on, cb) {
  const t = h('button', { class: `toggle ${on ? 'on' : ''}`, role: 'switch', 'aria-checked': on ? 'true' : 'false', 'aria-label': label, onClick: () => { on = !on; t.classList.toggle('on', on); t.setAttribute('aria-checked', on ? 'true' : 'false'); cb(on); } });
  return h('div', { class: 'switch' }, h('span', { class: 'small' }, label), t);
}

window.__calamansi = { refreshAll, publish, saveStateNow, pullState, store, G, R, rt, VERSION, HUB };   // for the console and the tests

  keepTyping('calamansi', (t) => toast(t, 'ok'));
  startLogoPlay({ home: () => go('today'), atHome: () => rt.view === 'today' });   // the logo plays, the name goes home
boot();
