// Your choices for how Calamansi looks and behaves — synced with your state (settings.custom), unlike the per-device interface.
// Pure: defaults, sanitising and small getters. Settings › Customise edits it.
export const TABS = [['today', 'Today'], ['home', 'Home'], ['life', 'Bills']];
export const SECTIONS = [['flat', 'The flat, as a picture'], ['day', 'Your day'], ['rescue', 'Rescue'], ['chores', 'Chores'], ['needs', 'What the flat needs'], ['supplies', 'Supplies to buy'], ['bills', 'Bills'], ['food', 'Food (from Zest)'], ['car', 'The car (from Vehicular)'], ['actions', 'Quick actions']];
export const ACCENTS = [['calamansi', 'Terracotta', '#e2714f'], ['leaf', 'Leaf', '#4cc27a'], ['pulp', 'Pulp', '#f6b93b'], ['mint', 'Mint', '#4fd6b0'], ['clementine', 'Clementine', '#ff6a3d'], ['sky', 'Sky', '#4fb4ff']];
export const DEFAULTS = {
  start: 'today',
  tabs: { hidden: [], order: TABS.map(t => t[0]) },
  day: { wake: 8 * 60, late: 23 * 60 },
  today: { sections: { order: [], hidden: [] } },
  look: { accent: 'calamansi', shape: 'bubbly', density: 'comfy', fun: true },
};
const arr = (v, ok) => Array.isArray(v) ? [...new Set(v.filter(x => ok.includes(x)))] : [];
const num = (v, lo, hi, d) => Number.isFinite(+v) && v !== '' && v !== null && v !== undefined ? Math.max(lo, Math.min(hi, Math.round(+v))) : d;
/** Cards that came with an update stand where they usually stand, not at the end of an order you made earlier. */
const place = (kept, all) => { const out = [...kept]; for (const [i, id] of all.entries()) if (!out.includes(id)) { const before = all.slice(0, i).reverse().find(x => out.includes(x)); out.splice(before ? out.indexOf(before) + 1 : 0, 0, id); } return out; };
const ids = (l) => l.map(x => Array.isArray(x) ? x[0] : x);
/** Clean, complete settings — never trust what came from storage or another device. */
export function custom(s) {
  const c = s?.settings?.custom || {}, t = c.tabs || {};
  const order = [...arr(t.order, ids(TABS)), ...ids(TABS).filter(x => !(t.order || []).includes(x))];
  const hidden = arr(t.hidden, ids(TABS)).filter(x => x !== 'today');
  const dy = c.day || {}, so = arr(c.today?.sections?.order, ids(SECTIONS)), l = c.look || {};
  const out = {
    start: ids(TABS).includes(c.start) && !hidden.includes(c.start) ? c.start : 'today',
    tabs: { hidden, order },
    day: { wake: num(dy.wake, 4 * 60, 14 * 60, 480), late: num(dy.late, 18 * 60, 26 * 60, 1380) },
    today: { sections: { order: place(so, ids(SECTIONS)), hidden: arr(c.today?.sections?.hidden, ids(SECTIONS)) } },
    look: { accent: ids(ACCENTS).includes(l.accent) ? l.accent : 'calamansi', shape: ['bubbly', 'classic'].includes(l.shape) ? l.shape : 'bubbly', density: ['comfy', 'compact'].includes(l.density) ? l.density : 'comfy', fun: l.fun !== false },
  };
  if (out.day.late - out.day.wake < 4 * 60) out.day.late = Math.min(26 * 60, out.day.wake + 4 * 60);
  return out;
}
/** Change one part: returns the new state (patch is merged one level deep). */
export function setCustom(s, part, patch) { const cur = custom(s); return { ...s, settings: { ...s.settings, custom: { ...cur, [part]: typeof patch === 'object' && !Array.isArray(patch) ? { ...cur[part], ...patch } : patch } } }; }
export const toggleIn = (list, id) => list.includes(id) ? list.filter(x => x !== id) : [...list, id];
export function move(list, id, dir) { const i = list.indexOf(id), j = i + dir; if (i < 0 || j < 0 || j >= list.length) return list; const l = [...list]; [l[i], l[j]] = [l[j], l[i]]; return l; }
export const visibleTabs = (s) => { const c = custom(s); return c.tabs.order.filter(t => !c.tabs.hidden.includes(t)); };
