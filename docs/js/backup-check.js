// Checks a backup / restored state before it replaces this device's copy. Pure (no DOM, no storage).
// A file that parses as JSON can still blank every tab: `{"recipes":{"x":"no"}}` is valid JSON but not a recipe.
// The rules mirror store.js sanitize() and go one level deeper, so whatever survives here also survives a reload.

// collections that are maps id → record
const MAPS = ['chores', 'recipes', 'meals', 'pantry', 'shopping', 'bills', 'cars', 'supplies', 'things', 'repairs', 'pros', 'notes', 'photos', 'costs', 'cx', 'lists', 'deleted', 'stamps'];   // every collection in store.js RECORD_MAPS (test/taps.mjs checks): one left out here is lost by a restore
const NAME = { chores: 'title', recipes: 'title', pantry: 'name', shopping: 'name', bills: 'title', cars: 'name', supplies: 'name', things: 'name', repairs: 'title', pros: 'name', notes: 'title', photos: 'of', costs: 'title', lists: 'title' };
const OWN = new Set([...MAPS, 'app', 'version', 'updatedAt', 'settings', 'migrated', 'outbox', 'google']);
const SCALAR_MAPS = new Set(['deleted', 'stamps']);
const isObj = (x) => !!x && typeof x === 'object' && !Array.isArray(x);

/**
 * json: the parsed file. → { ok, error, state (cleaned copy), dropped: [what was left out], summary: { savedAt, counts: {..} } }
 * ok is false (and state null) only when nothing usable is in it; otherwise bad records are dropped and listed.
 */
export function checkBackup(json) {
  if (isObj(json) && json.kind === 'family-backup') {   // one file with every app in it (Citrus › Settings › Backup): only Broom's part is looked at
    json = json.apps?.calamansi?.data; if (!isObj(json)) return { ok: false, error: 'There is nothing from Broom in this backup.', state: null, dropped: [], summary: null };
  }
  if (!isObj(json)) return { ok: false, error: 'This is not a Broom backup (no data in it).', state: null, dropped: [], summary: null };
  if (json.app && json.app !== 'calamansi') return { ok: false, error: `This is a backup of ${String(json.app).slice(0, 20)}, not Broom. To bring your chores over from Citrus, use Settings › Bring chores over from Citrus.`, state: null, dropped: [], summary: null };
  if (!MAPS.slice(0, -2).some(k => isObj(json[k]))) return { ok: false, error: 'This is not a Broom backup: it has no chores, recipes, meals or bills.', state: null, dropped: [], summary: null };
  const s = JSON.parse(JSON.stringify(json)), dropped = [];
  for (const k of MAPS) {
    if (!(k in s)) continue;
    if (!isObj(s[k])) { dropped.push(`${k} (not a list)`); delete s[k]; continue; }
    if (SCALAR_MAPS.has(k)) continue;
    let bad = 0; for (const [id, v] of Object.entries(s[k])) if (!isObj(v) || (NAME[k] && typeof v[NAME[k]] !== 'string')) { delete s[k][id]; bad++; }
    if (bad) dropped.push(`${bad} unreadable ${k} entr${bad > 1 ? 'ies' : 'y'}`);
  }
  if ('outbox' in s && !Array.isArray(s.outbox)) delete s.outbox;
  // only what Calamansi owns comes in: rotas, tasks, notes and the rest stay with their own app
  const foreign = Object.keys(s).filter(k => !OWN.has(k)); for (const k of foreign) delete s[k];
  if (foreign.length) dropped.push(`not Broom's: ${foreign.slice(0, 6).join(', ')}${foreign.length > 6 ? '…' : ''}`);
  for (const k of ['settings', 'google']) if (k in s && !isObj(s[k])) { delete s[k]; dropped.push(`${k} (unreadable)`); }
  const n = (k) => isObj(s[k]) ? Object.keys(s[k]).length : 0;
  const counts = { chores: n('chores'), recipes: n('recipes'), meals: n('meals'), 'fridge items': n('pantry'), 'shopping items': n('shopping'), bills: n('bills'), cars: n('cars'), 'household supplies': n('supplies'), things: n('things'), repairs: n('repairs'), 'people to call': n('pros'), notes: n('notes'), 'shared costs': n('costs'), lists: n('lists') };
  return { ok: true, error: '', state: s, dropped, summary: { savedAt: +s.updatedAt || 0, counts } };
}

/** One line for the preview: "5 chores · 12 recipes" (zeros left out). */
export const describeCounts = (c) => Object.entries(c || {}).filter(([, v]) => v).map(([k, v]) => `${v} ${v === 1 ? k.replace(/s$/, '').replace(/ie$/, 'y') : k}`).join(' · ') || 'nothing but settings';
