// When a new release takes over (updates.js): a start that nobody touched follows at once, also when the page before it let the release in.
import { createRequire } from 'node:module';
const { JSDOM } = createRequire((process.env.JSDOM_DIR || process.cwd()) + '/x.js')('jsdom');
let bad = 0, n = 0; const ok = (name, c, x = '') => { n++; if (!c) { bad++; console.log(`✗ ${name}`, x); } }, tick = () => new Promise(r => setTimeout(r, 20));
async function world({ waiting = null, controller = {}, used = false } = {}) {
  const dom = new JSDOM('<!DOCTYPE html><body><div id="toasts"></div></body>', { url: 'https://example.org/' }), w = dom.window, sw = new EventTarget(), reg = new EventTarget(), log = { reloads: 0, updates: 0, asked: [] };
  Object.assign(reg, { waiting: waiting && { postMessage: (m) => log.asked.push(m) }, installing: null, update: async () => { log.updates++; } }); Object.assign(sw, { controller, register: async () => reg });
  const set = (k, v) => Object.defineProperty(globalThis, k, { value: v, configurable: true, writable: true });
  set('window', w); set('document', w.document); set('navigator', { serviceWorker: sw }); set('location', { reload: () => { log.reloads++; } }); set('addEventListener', w.addEventListener.bind(w)); set('localStorage', w.localStorage); set('Node', w.Node); set('HTMLElement', w.HTMLElement); set('SVGElement', w.SVGElement); set('matchMedia', () => ({ matches: false })); set('requestAnimationFrame', (f) => setTimeout(f, 0));
  const U = await import(`../docs/js/updates.js?${n}${Math.random()}`); await U.startUpdates({ used }); await tick();
  return { log, reg, sw, w, U, touch: () => w.dispatchEvent(new w.Event('pointerdown')) };
}
{ const x = await world(); ok('every start asks for a new release', x.log.updates === 1, x.log); ok('nothing new, nothing happens', !x.log.reloads && !x.log.asked.length); }
{ const x = await world({ waiting: true }); ok('one that waits is let in at a start', x.log.asked.join() === 'go'); x.sw.dispatchEvent(new Event('controllerchange')); ok('and the page starts with it', x.log.reloads === 1); }
{ const x = await world(); x.sw.dispatchEvent(new Event('controllerchange')); ok('let in by the page before this one: this page follows', x.log.reloads === 1); }
{ const x = await world(); x.touch(); x.sw.dispatchEvent(new Event('controllerchange')); await tick(); ok('in use: it only says so', !x.log.reloads && /new version/.test(x.w.document.body.textContent), x.w.document.body.textContent); }
{ const x = await world(); x.w.document.body.append(Object.assign(x.w.document.createElement('div'), { className: 'sheet-bg' })); x.sw.dispatchEvent(new Event('controllerchange')); ok('something is open: no restart', !x.log.reloads); }
{ const x = await world({ controller: null }); x.sw.dispatchEvent(new Event('controllerchange')); ok('the first install needs no restart', !x.log.reloads); }
{ const x = await world({ waiting: true, used: true }); ok('opened by a link: it asks instead of restarting', !x.log.asked.length && !x.log.reloads && /new version/.test(x.w.document.body.textContent)); }
{ const x = await world({ waiting: true, used: true }), see = (v) => { Object.defineProperty(x.w.document, 'visibilityState', { value: v, configurable: true }); x.w.document.dispatchEvent(new x.w.Event('visibilitychange')); }; see('hidden'); await tick(); ok('hidden: not at once', !x.log.asked.length); await new Promise(r => setTimeout(r, 1300)); ok('still hidden: it goes in', x.log.asked.join() === 'go'); }
console.log(bad ? `FAILED ${bad} of ${n}` : `✓ updates: ${n} checks`); process.exit(bad ? 1 : 0);
