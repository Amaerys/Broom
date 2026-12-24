// Food and the car live in their own apps since Calamansi 2.0 (25/11/2026): Zest (food & cooking) and Autolime (the car).
// Calamansi reads their status.json (read only, from the folders their tags point to) to show a card on Today, and sends old
// links (?do=recipes, ?do=car…) on to them. Pure apart from the URLs; no DOM.
export const ZEST_URL = 'https://zest.citrusgrove.dev/';
export const AUTOLIME_URL = 'https://vehicular.citrusgrove.dev/';

/** Old Calamansi deep links → the app that owns them now, and its own ?do=. */
const MOVED = {
  plan: ['zest', 'plan'], kitchen: ['zest', 'plan'], meals: ['zest', 'plan'], recipes: ['zest', 'recipes'], recipe: ['zest', 'recipes'], cook: ['zest', 'cook'], eggs: ['zest', 'recipes'], prices: ['zest', 'shop'],
  shop: ['zest', 'shop'], list: ['zest', 'shop'], add: ['zest', 'shop'], fridge: ['zest', 'fridge'],
  car: ['autolime', 'dash'], service: ['autolime', 'service'], papers: ['autolime', 'papers'], insurance: ['autolime', 'papers'], trip: ['autolime', 'trip'], anatomy: ['autolime', 'anatomy'], accident: ['autolime', 'accident'],
};
/** Where an old link should go now: a full URL, or null if it is still Calamansi's. */
export function movedTo(action) {
  const m = MOVED[String(action || '').toLowerCase()]; if (!m) return null;
  return `${m[0] === 'zest' ? ZEST_URL : AUTOLIME_URL}?from=calamansi&do=${m[1]}`;
}
export const zestLink = (what = 'today') => `${ZEST_URL}?from=calamansi&do=${what}`;
export const autolimeLink = (what = 'dash') => `${AUTOLIME_URL}?from=calamansi&do=${what}`;

const isObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const str = (v, n = 120) => typeof v === 'string' ? v.slice(0, n) : '';
/** The day a status was written, here: its "today" and "in 3 days" only count on that day. */
const localDay = (v) => { const d = new Date(v || NaN); return Number.isNaN(+d) ? '' : `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
/** A cleaned copy of another app's status.json: only what the cards show, every field checked (it is outside input). */
export function cleanStatus(j, app) {
  if (!isObj(j) || j.app !== app) return null;
  const ex = isObj(j.extra) ? j.extra : {};
  const out = { app, summary: str(j.summary, 140), updatedAt: str(j.updatedAt, 40), day: str(j.today?.date, 10) || localDay(j.updatedAt), next: isObj(j.next) ? { title: str(j.next.title, 80) } : null,
    pending: Array.isArray(j.pending) ? j.pending.filter(x => typeof x === 'string').slice(0, 4).map(x => x.slice(0, 100)) : [] };
  if (app === 'zest') {
    const meals = isObj(ex.meals) ? ex.meals : {}, sh = isObj(ex.shopping) ? ex.shopping : {}, nu = isObj(ex.nutrition?.today) ? ex.nutrition.today : {};
    out.meals = (Array.isArray(meals.today) ? meals.today : []).filter(isObj).slice(0, 5).map(m => ({ label: str(m.label, 20), title: str(m.title, 60), icon: str(m.icon, 8), done: !!m.done }));
    out.shopping = { open: Number.isFinite(+sh.open) ? Math.max(0, Math.round(+sh.open)) : 0, items: (Array.isArray(sh.items) ? sh.items : []).filter(x => typeof x === 'string').slice(0, 8).map(x => x.slice(0, 40)),
      // what was bought lately [{name, date}] — Calamansi marks matching household supplies stocked (once Zest publishes it)
      bought: (Array.isArray(sh.bought) ? sh.bought : []).filter(b => isObj(b) && typeof b.name === 'string' && /^\d{4}-\d\d-\d\d$/.test(b.date || '')).slice(0, 60).map(b => ({ name: b.name.slice(0, 40), date: b.date })) };
    out.fridge = (Array.isArray(ex.fridge) ? ex.fridge : []).filter(f => isObj(f) && typeof f.name === 'string').slice(0, 4).map(f => ({ name: f.name.slice(0, 40), days: Number.isFinite(+f.days) ? Math.round(+f.days) : null }));
    const g = isObj(nu.goal) ? nu.goal : {};
    out.protein = { today: Math.max(0, Math.round(+nu.protein || 0)), goal: Math.max(0, Math.round(+g.protein || 0)) };
  }
  if (app === 'autolime') {
    const car = isObj(ex.car) ? ex.car : {}, plan = isObj(ex.plan) ? ex.plan : null, trip = isObj(ex.trip) ? ex.trip : null;
    out.car = { name: str(car.name, 30) || 'The car' };
    out.plan = plan && /^\d{4}-\d\d-\d\d$/.test(plan.date || '') ? { date: plan.date, items: Array.isArray(plan.items) ? plan.items.length : 0 } : null;
    out.trip = trip && /^\d{4}-\d\d-\d\d$/.test(trip.date || '') ? { name: str(trip.name, 50), date: trip.date } : null;
    out.papers = (Array.isArray(ex.papers) ? ex.papers : []).filter(p => isObj(p) && typeof p.kind === 'string' && Number.isFinite(+p.days)).slice(0, 6).map(p => ({ kind: p.kind.slice(0, 20), days: Math.round(+p.days) }));
  }
  return out;
}
