// The real app in jsdom, for a machine with no browser: boot(seed, {time, width}) loads index.html and app.js with made-up people.
//   npm i jsdom (outside this repo); JSDOM_DIR=/that/folder node test/walk.mjs
process.env.TZ ||= 'Asia/Riyadh';
import { createRequire } from 'node:module'; import fs from 'node:fs'; import path from 'node:path';
const here = path.dirname(new URL(import.meta.url).pathname), ROOT = path.resolve(here, '../docs');
export const errors = [];
export async function boot({ time = '2026-12-24T09:30:00+03:00', width = 390, store = {}, hash = '', ui = 'paper' } = {}) {
  let JSDOM; try { ({ JSDOM } = createRequire(path.join(process.env.JSDOM_DIR || process.cwd(), 'x.js'))('jsdom')); } catch { console.log('jsdom not found: set JSDOM_DIR (skipped)'); process.exit(0); }
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8').replace(/<script[\s\S]*?<\/script>/g, '').replace(/<link[^>]*>/g, ''), w = new JSDOM(html, { url: `https://broom.test/${hash}`, pretendToBeVisual: true }).window;
  const Real = Date, offset = new Real(time).getTime() - Real.now(); globalThis.Date = w.Date = class extends Real { constructor(...a) { if (a.length) super(...a); else super(Real.now() + offset); } static now() { return Real.now() + offset; } };
  for (const k of ['document', 'location', 'history', 'localStorage', 'sessionStorage', 'Node', 'Element', 'HTMLElement', 'MutationObserver', 'Event', 'MouseEvent', 'KeyboardEvent', 'File', 'Blob', 'FileReader', 'getComputedStyle', 'DOMParser', 'requestAnimationFrame']) globalThis[k] = typeof w[k] === 'function' && k === 'getComputedStyle' ? w[k].bind(w) : w[k];
  Object.defineProperty(globalThis, 'navigator', { value: w.navigator, configurable: true }); globalThis.window = w; w.innerWidth = globalThis.innerWidth = width; w.innerHeight = globalThis.innerHeight = 900;
  w.matchMedia = globalThis.matchMedia = (q) => { const lo = /min-width:\s*(\d+)/.exec(q), hi = /max-width:\s*(\d+)/.exec(q); return { matches: /hover:\s*none|coarse/.test(q) ? width < 900 : /hover: hover/.test(q) ? width >= 900 : /reduced/.test(q) ? true : (!lo || width >= +lo[1]) && (!hi || width <= +hi[1]) && !!(lo || hi), addEventListener() {}, removeEventListener() {} }; };
  w.scrollTo = globalThis.scrollTo = () => {}; w.Element.prototype.scrollIntoView = () => {}; w.confirm = globalThis.confirm = () => true; w.prompt = globalThis.prompt = () => 'Test'; w.open = globalThis.open = () => null;
  globalThis.addEventListener = w.addEventListener.bind(w); globalThis.removeEventListener = w.removeEventListener.bind(w); globalThis.dispatchEvent = w.dispatchEvent.bind(w);
  globalThis.fetch = w.fetch = async () => { throw Object.assign(new Error('offline'), { network: true }); };
  process.on('unhandledRejection', (e) => errors.push(`unhandled: ${e?.stack || e}`)); console.error = (...a) => errors.push(a.map(x => x?.stack || String(x)).join(' ')); console.warn = () => {};
  w.localStorage.setItem('calamansi.ui', JSON.stringify({ ui })); for (const [k, v] of Object.entries(store)) w.localStorage.setItem(k, typeof v === 'string' ? v : JSON.stringify(v));
  try { const F = createRequire(path.join(process.env.JSDOM_DIR || process.cwd(), 'x.js'))('fake-indexeddb'); globalThis.indexedDB = w.indexedDB = F.indexedDB || F.default || F; } catch {}
  await import(`file://${ROOT}/js/app.js`); await wait(300); return w;
}
export const wait = (ms = 30) => new Promise(r => setTimeout(r, ms));
export const $ = (s, el = document) => el.querySelector(s), $$ = (s, el = document) => [...el.querySelectorAll(s)];
export const text = (s) => (typeof s === 'string' ? $(s) : s)?.textContent.replace(/\s+/g, ' ').trim() || '';
export const press = async (el, ms = 30) => { if (!el) throw new Error('nothing to press'); el.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true })); await wait(ms); };
export const hold = async (el) => { el.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true })); await wait(30); };
export const byText = (sel, t, el = document) => $$(sel, el).find(x => text(x).includes(t));
export const closeAll = async () => { for (let i = 0; i < 6 && $('.sheet-bg'); i++) { $$('.sheet-bg').pop().remove(); await wait(10); } await wait(300); };
let bad = 0, n = 0; export const ok = (name, cond, extra = '') => { n++; if (cond) return; bad++; console.log(`✗ ${name}${extra ? `: ${String(extra).slice(0, 300)}` : ''}`); };
export const done = (name) => { for (const e of errors) { bad++; console.log(`✗ error: ${e.slice(0, 500)}`); } console.log(bad ? `FAILED ${bad} of ${n} (${name})` : `✓ ${name}: ${n} checks`); process.exit(bad ? 1 : 0); };
