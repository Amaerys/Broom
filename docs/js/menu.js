// What a hold or a right click opens: big tiles for the usual things, rows for the rest. A hold is the short way, never the only way.
import { h } from './util.js';
import { pic } from './art.js';

let ctx = null;
export function initMenu(c) { ctx = c; }
/** head: { icon, title, sub }. tiles and rows: { icon, label, meta, run | href, off }. A press closes the menu first. */
export function menuSheet({ icon = '', title, sub = '' }, tiles = [], rows = []) {
  let ref = null; const act = (cls, it, ...kids) => it.href ? h('a', { class: cls, href: it.href, target: '_blank', rel: 'noopener', onClick: () => setTimeout(() => ref.close(), 60) }, ...kids) : h('button', { class: cls, type: 'button', disabled: it.off || null, onClick: () => { ref.close(); it.run(); } }, ...kids);
  const T = tiles.filter(Boolean), L = rows.filter(Boolean);
  ref = ctx.sheet([h('div', { class: 'mn-head' }, icon ? pic(icon, 44) : null, h('div', { class: 'grow' }, h('h2', {}, title), sub ? h('div', { class: 'small muted' }, sub) : null)),
    T.length ? h('div', { class: `mn-tiles n${T.length}` }, T.map(it => act('mn-tile', it, pic(it.icon, 34), h('b', {}, it.label)))) : null,
    L.length ? h('div', { class: 'mn-rows' }, L.map(it => act('mn-row', it, pic(it.icon || 'open', 26), h('span', { class: 'grow' }, h('b', {}, it.label), it.meta ? h('small', {}, it.meta) : null)))) : null]);
  ref.box.classList.add('menu-sheet'); return ref;
}
