// The preview of a file with facts about the flat (take.js): tick what goes in. Everything can be changed, given a last day or removed afterwards.
import { h, toast } from './util.js';
import { pic } from './art.js';
import * as TK from './take.js';
import * as IB from './inbox.js';

let ctx = null;
export function initTake(c) { ctx = c; }
export function takeSheet(json) {
  const r = TK.readAdd(json, ctx.S()); if (!r.ok) return toast(r.error, 'err');
  const fresh = r.items.filter(i => i.at === 'new'), on = new Set(fresh), rest = r.items.filter(i => i.at !== 'new'), list = h('div', { class: 'tk-list' }), go = h('button', { class: 'btn primary grow', onClick: () => save() });
  const draw = () => { list.replaceChildren(...r.items.filter(i => i.at !== 'here').map(i => { const sel = on.has(i); return h('button', { class: `tk-row${sel ? ' on' : ''}`, 'aria-pressed': String(sel), onClick: () => { sel ? on.delete(i) : on.add(i); draw(); } }, pic(i.icon, 30), h('span', { class: 'grow ch-main' }, h('b', {}, i.name), h('span', { class: 'tiny dim' }, i.at === 'gone' ? `${i.sub} · you removed this one` : i.sub), i.check ? h('span', { class: 'ch-status due' }, `To check: ${i.check}`) : null), h('i', { class: 'tk-box', 'aria-hidden': 'true' })); })); go.textContent = on.size ? `Put ${on.size} in` : 'Nothing picked'; go.disabled = !on.size; };
  const save = () => { const before = ctx.S(), n = on.size; ctx.update(s => TK.applyAdd(s, [...on])); box.close(); ctx.go('home', 'things'); toast(`${n} added. Change or remove any of them where they are`, 'ok', { ms: 9000, action: { label: 'Undo', run: () => ctx.undoTo(before) } }); };
  const here = rest.filter(i => i.at === 'here').length, box = ctx.sheet([h('h2', {}, r.title), h('div', { class: 'small muted' }, `Press one to leave it out.${here ? ` ${here} ${here === 1 ? 'is' : 'are'} already in Broom and ${here === 1 ? 'stays' : 'stay'} as you have ${here === 1 ? 'it' : 'them'}.` : ''}`), list, h('div', { class: 'row wrap sh-foot' }, go, h('button', { class: 'btn', onClick: () => box.close() }, 'Not now'))]);
  draw(); box.box.classList.add('mm-sheet');
}
/** Picks from Claude (inbox.js). Lines that carry a question go in too and wait under Things, To check. */
export const inboxPart = {
  look(f, s, mark) { const r = TK.readAdd(f, s); return r.ok ? { title: r.title, ready: r.items.filter(i => IB.isNew(mark, i.x.id, i.at)).map(i => ({ ...i, id: i.x.id })), ask: [], names: 0 } : null; },
  put: (s, ready) => TK.applyAdd(s, ready), see: (f) => takeSheet(f),
};
