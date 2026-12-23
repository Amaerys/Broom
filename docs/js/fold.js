// The folded corner of a card is a button, as in Opus and Sudachi: press it and the card shrinks to one line, press again and it opens.
// What you left open or shut is remembered on this device. Until you touch a card, `shut` decides (chores fold themselves on a hard day).
// A closed card draws its own line: its name, a short note and what must not be missed (`must`).
import { h } from './util.js';

const KEY = 'calamansi.folded';
const load = () => { try { const v = JSON.parse(localStorage.getItem(KEY) || '{}'); return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; } catch { return {}; } };
const save = (m) => { try { localStorage.setItem(KEY, JSON.stringify(Object.fromEntries(Object.entries(m).slice(-120)))); } catch {} };
export const isFolded = (id, shut = false) => { const v = load()[id]; return typeof v === 'boolean' ? v : shut; };
export function setFolded(id, on) { const m = load(); delete m[id]; m[id] = on; save(m); }
/** Give a card its corner. id: stable, never made from words that change. */
export function foldable(card, id, name, { note = '', must = [], shut = false } = {}) {
  if (!card) return card;
  const paint = (on) => { card.classList.toggle('folded', on); btn.setAttribute('aria-expanded', String(!on)); btn.setAttribute('aria-label', `${on ? 'Open' : 'Fold'} ${name}`); btn.title = on ? 'Open' : 'Fold'; };
  const flip = (e) => { e?.stopPropagation(); const on = !card.classList.contains('folded'); setFolded(id, on); paint(on); if (e && on) btn.focus({ preventScroll: true }); };
  const btn = h('button', { type: 'button', class: 'fold-btn', onClick: flip }, h('i', { 'aria-hidden': 'true' }));
  const list = must.filter(Boolean).slice(0, 3);
  card.prepend(h('button', { type: 'button', class: 'fold-bar', 'aria-label': `Open ${name}`, onClick: flip }, h('b', {}, name), note ? h('span', {}, note) : null), list.length ? h('div', { class: 'fold-must' }, list.map(t => h('div', {}, t))) : null);
  card.append(btn); card.classList.add('can-fold'); card.dataset.card = id; paint(isFolded(id, shut));
  return card;
}
