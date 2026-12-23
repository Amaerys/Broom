// The ten-minute rescue: the few jobs that make the flat feel clean, fitted to the minutes you have and the rooms you pick. Pure (no DOM).
// How the list is made: what changes a room most per minute comes first; the rubbish and the dishes go before the surfaces, the floor last; a job done
// yesterday waits; a chore of yours that is due and short enough goes in and is ticked when you finish it; after ten at night nothing loud.
import { keyOf, fromKey, startOfDay, uid } from './util.js';
import * as C from './chores.js';
import * as RM from './rooms.js';

/** [id, room kinds ('' = any), title, how, minutes, how much it changes 1–5, order 0–9, flags: l loud, w water, o on the way out, d after dust, s before sleep], drawing */
export const JOBS = [
  ['bag', '', 'One bag, one round', 'Take a bin bag through the flat. Only rubbish goes in, nothing is sorted.', 2, 5, 1, '', 'bin'],
  ['cups', '', 'Cups and plates to the kitchen', 'Everything that belongs in the sink, in one trip.', 1, 4, 1, '', 'plate'],
  ['basket', 'living bedroom hall', 'One basket for what lies around', 'It goes in the basket and the basket goes in a corner. Put away another day.', 3, 5, 2, '', 'basket'],
  ['air', 'living bedroom', 'Open a window', 'Ten minutes of fresh air. Skip it in dust or at noon in summer.', 1, 2, 0, '', 'window'],
  ['bed', 'bedroom', 'Make the bed', 'Pull the cover straight and stand the pillows up. Half the room is done.', 1, 5, 3, '', 'bed'],
  ['clothes', 'bedroom', 'Clothes off the chair', 'Worn ones in the basket, clean ones on one hanger or one pile.', 2, 4, 2, '', 'shirt'],
  ['night', 'bedroom desk', 'Clear one surface', 'The bedside table or the desk: everything off, one wipe, only three things back.', 2, 3, 4, '', 'desk'],
  ['sofa', 'living', 'Sofa and cushions', 'Shake the cushions, fold the blanket, brush the crumbs down to the floor.', 1, 4, 3, '', 'sofa'],
  ['table', 'living', 'Wipe the table', 'Clear it, then one damp cloth from one end to the other.', 1, 4, 4, '', 'sponge'],
  ['soak', 'kitchen', 'Hot water in the sink', 'A drop of soap and the pans go in. The water works while you do the rest.', 1, 2, 0, 'w', 'bubbles'],
  ['dishes', 'kitchen', 'The dishes', 'Glasses, then plates, then pans. Let them dry in the air.', 5, 8, 3, 'w', 'dishes'],
  ['worktop', 'kitchen', 'Worktop and stove', 'Crumbs to the sink, then a wet cloth over the top and the hob once it is cold.', 2, 5, 4, '', 'stove'],
  ['fridgelook', 'kitchen', 'One look in the fridge', 'Whatever is past its day goes in the bag. Nothing else.', 2, 2, 1, '', 'fridge'],
  ['sinkend', 'kitchen', 'Rinse and dry the sink', 'A dry sink makes the whole kitchen look clean.', 1, 3, 6, 'w', 'drop'],
  ['toilet', 'bathroom', 'The toilet', 'Cleaner in the bowl and brush. A separate cloth for the seat. One cleaner only, never two together.', 2, 5, 3, 'w', 'toilet'],
  ['basin', 'bathroom', 'Basin and tap', 'Hair out, wipe around, dry the tap until it shines.', 1, 5, 4, 'w', 'tap'],
  ['mirror', 'bathroom hall', 'The mirror', 'A damp cloth, then a dry one.', 1, 3, 5, '', 'sparkle'],
  ['showerend', 'bathroom', 'Rinse the shower', 'Hot water down the walls, hair out of the drain, door open to dry.', 2, 3, 4, 'w', 'shower'],
  ['towel', 'bathroom', 'Fresh towel, straight mat', 'The two things a guest sees.', 1, 3, 6, '', 'paper'],
  ['shoes', 'hall', 'Shoes in a row', 'Pairs together, the rest out of sight.', 1, 4, 3, '', 'foot'],
  ['doormat', 'hall', 'The way in', 'Shake the mat, sweep the first two metres.', 2, 3, 7, '', 'door'],
  ['sweep', 'living kitchen bedroom hall', 'Sweep where you walk', 'Only the open floor. The corners keep.', 3, 5, 8, '', 'broom'],
  ['vacuum', 'living bedroom', 'Vacuum the open floor', 'The carpet and the middle of the room.', 4, 5, 8, 'l', 'dust'],
  ['wash', 'laundry bathroom', 'Start a wash', 'Scrubs first. Set a timer so it doesn’t sit there wet.', 2, 3, 0, 'l', 'washer'],
  ['fold', 'bedroom laundry living', 'Fold ten things', 'Ten, then stop.', 3, 3, 5, '', 'shirt'],
  ['screen', 'desk living', 'Dust the screens', 'A dry soft cloth over the screen and the shelf under it.', 1, 2, 5, '', 'tv'],
  ['ready', 'bedroom hall', 'Tomorrow by the door', 'Scrubs, badge, keys and charger in one place. Future you says thanks.', 2, 5, 6, 's', 'suitcase'],
  ['water', 'bedroom', 'A glass of water by the bed', 'And the phone on its charger.', 1, 3, 7, 's', 'drop'],
  ['plants', 'balcony living', 'Water the plants', 'Until the saucer is just wet.', 1, 2, 5, 'w', 'plant'],
  ['sweepout', 'balcony', 'Sweep the dust outside', 'Towards the drain, not over the edge.', 3, 4, 8, '', 'broom'],
  ['sill', 'living bedroom kitchen', 'Window sills', 'Wet cloth, not dry: dry only moves the dust.', 2, 3, 4, 'd', 'window'],
  ['surfaces', 'living bedroom desk', 'Wet cloth over the flat surfaces', 'Tables, shelves, screens last with a dry one.', 3, 5, 5, 'd', 'sponge'],
  ['filterlook', 'living bedroom', 'Look at the air conditioner’s filter', 'Off first. If it is grey, rinse it and let it dry fully before it goes back.', 4, 4, 3, 'd', 'ac'],
  ['mopdust', 'living kitchen hall', 'Wet mop, not a dry broom', 'Fine dust flies up again under a dry broom.', 5, 5, 9, 'd', 'mop'],
  ['binsout', '', 'The bag goes out', 'Tie it and stand it at the door, or take it down now.', 2, 4, 9, 'o', 'bin'],
].map(([id, kinds, title, how, mins, win, order, flags, icon]) => ({ id, kinds: kinds ? kinds.split(' ') : [], title, how, mins, win, order, flags, icon: icon === 'sparkle' ? 'star' : icon }));

export const MODES = [
  { id: 'one', name: 'Just one', mins: 2, icon: 'spark', say: 'One small thing. That counts.' },
  { id: 'quick', name: 'Rescue', mins: 10, icon: 'bolt', say: 'The few things that make it feel clean.' },
  { id: 'guests', name: 'Guests', mins: 20, icon: 'bell', rooms: ['hall', 'living', 'bathroom'], say: 'The way in, the sofa, the bathroom.' },
  { id: 'reset', name: 'Full reset', mins: 45, icon: 'broom', say: 'Every room, floor last.' },
  { id: 'storm', name: 'After dust', mins: 25, icon: 'wind', flag: 'd', say: 'Wet cloths first, the filter, then the floor.' },
  { id: 'sleep', name: 'Before bed', mins: 5, icon: 'moon', rooms: ['bedroom', 'kitchen'], quiet: true, say: 'So tomorrow starts clean.' },
];
export const modeOf = (id) => MODES.find(m => m.id === id) || MODES[1];
const isKey = (v) => /^\d{4}-\d\d-\d\d$/.test(v || '');
const txt = (v, n) => String(v ?? '').trim().slice(0, n);
/** What is kept (settings.rescue): jobs you switched off, your own jobs, when each was last done, the last rescues. */
export function kept(s) {
  const r = s?.settings?.rescue || {}, obj = (v) => v && typeof v === 'object' && !Array.isArray(v) ? v : {};
  return { off: Array.isArray(r.off) ? r.off.filter(x => typeof x === 'string') : [], own: (Array.isArray(r.own) ? r.own : []).filter(j => j && typeof j.id === 'string' && txt(j.title, 60)).map(j => ({ id: j.id, kinds: Array.isArray(j.kinds) ? j.kinds.filter(k => typeof k === 'string') : [], title: txt(j.title, 60), how: txt(j.how, 160), mins: Math.max(1, Math.min(30, Math.round(+j.mins) || 2)), win: 4, order: 5, flags: '', icon: txt(j.icon, 16) || 'star', own: true })),
    last: Object.fromEntries(Object.entries(obj(r.last)).filter(([, v]) => isKey(v))), log: (Array.isArray(r.log) ? r.log : []).filter(x => Array.isArray(x) && isKey(x[0])).slice(-60) };
}
const setKept = (s, patch) => ({ ...s, settings: { ...(s.settings || {}), rescue: { ...kept(s), ...patch } } });
export const toggleJob = (s, id) => { const k = kept(s); return setKept(s, { off: k.off.includes(id) ? k.off.filter(x => x !== id) : [...k.off, id] }); };
export const addOwn = (s, j) => { const k = kept(s), title = txt(j.title, 60); return title ? setKept(s, { own: [...k.own.filter(x => x.id !== j.id), { id: j.id || 'o' + uid(), title, how: txt(j.how, 160), mins: +j.mins || 2, kinds: j.kinds || [], icon: j.icon || 'star' }] }) : s; };
export const removeOwn = (s, id) => setKept(s, { own: kept(s).own.filter(x => x.id !== id) });
export const allJobs = (s) => [...JOBS, ...kept(s).own];

const daysAgo = (k, now) => isKey(k) ? Math.round((startOfDay(now) - fromKey(k)) / 864e5) : 99;
export const isLate = (now) => now.getHours() >= 22 || now.getHours() < 8;
/** The list. mode: a MODES id; mins: how long; rooms: room ids (empty = the mode's own, or all); skip: job ids not wanted this time (another shuffle). */
export function buildPlan(s, { mode = 'quick', mins = 0, rooms = [], now = new Date(), skip = [], quiet = isLate(now) } = {}) {
  const m = modeOf(mode), time = mins || m.mins, k = kept(s), all = RM.rooms(s), inKinds = m.rooms ? all.filter(r => m.rooms.includes(r.kind)) : all, where = rooms.length ? all.filter(r => rooms.includes(r.id)) : inKinds.length ? inKinds : all;
  const cand = [];
  for (const j of allJobs(s)) {
    if (k.off.includes(j.id) || skip.includes(j.id)) continue; if (j.flags.includes('l') && (quiet || m.quiet)) continue; if (j.flags.includes('d') !== (m.flag === 'd') && (j.flags.includes('d') || !['doormat', 'sweepout'].includes(j.id))) continue; if (j.flags.includes('s') && m.id !== 'sleep') continue; if (m.id === 'sleep' && ['bed', 'shoes', 'air'].includes(j.id)) continue;
    if (rooms.length && !j.kinds.length && !j.own && j.id !== 'bag' && j.id !== 'cups') continue;   // you picked rooms: the round through the flat stays, taking the bins out doesn't
    const places = j.kinds.length ? where.filter(r => j.kinds.includes(r.kind)) : [null]; if (!places.length) continue;
    const ago = daysAgo(k.last[j.id], now), worn = ago <= 0 ? .25 : ago === 1 ? .6 : 1;
    // the same job in three rooms: the dustiest room first, and only once unless there is a lot of time
    const ranked = places.map(r => ({ r, d: r ? RM.roomState(s, r.id, now).dust ?? 1 : 1 })).sort((a, b) => b.d - a.d);
    ranked.slice(0, time >= 40 || m.flag === 'd' ? 3 : 1).forEach(({ r, d }, i) => cand.push({ ...j, key: r ? `${j.id}@${r.id}` : j.id, room: r?.id || '', roomName: r?.name || '', score: (j.win * worn * (1 + d * .12) * (i ? .6 : 1)) / Math.sqrt(j.mins) }));
  }
  // your own chores that are due and short enough: worth more than any quick job, because they come off the list
  if (m.flag !== 'd') for (const c of C.choreList(s, now)) {
    if (!C.myTurn(c) || !C.isDue(c, now) || c.mins > Math.max(10, time * .5) || c.mins > time || (m.quiet && c.mins > 3) || skip.includes('c:' + c.id)) continue; const rid = RM.roomIdOf(s, c); if (rid && !where.some(r => r.id === rid)) continue; if (!rid && (rooms.length || m.rooms)) continue;
    if (mode === 'one' && c.mins > 5) continue;
    cand.push({ id: 'c:' + c.id, key: 'c:' + c.id, chore: c.id, title: c.title, how: 'A chore of yours that is due. Done here, it is ticked there.', mins: c.mins, win: 5, order: /bin|rubbish|trash/i.test(c.title) ? 9 : /laundry|wash/i.test(c.title) ? 0 : 5, flags: '', icon: c.icon, room: rid, roomName: RM.roomOf(s, rid)?.name || '', score: 6 / Math.sqrt(c.mins) + 4 });
  }
  const out = []; let left = time; const has = (re) => out.some(x => re.test(x.id + ' ' + x.title));
  for (const x of cand.sort((a, b) => b.score - a.score || a.key.localeCompare(b.key))) {
    if (x.mins > left + (time >= 10 ? 1 : 0)) continue; if (out.length >= (mode === 'one' ? 1 : 40)) break;
    if (x.id === 'binsout' && (time < 8 || has(/bins? out|rubbish/i))) continue; if (x.chore && /bin|rubbish/i.test(x.title)) { const i = out.findIndex(y => y.id === 'binsout'); if (i >= 0) { left += out[i].mins; out.splice(i, 1); } }
    if (x.id === 'vacuum' && has(/^sweep@|^mopdust/)) continue; if (x.id === 'sweep' && has(/^vacuum@|^mopdust/)) continue;
    out.push(x); left -= x.mins;
  }
  const at = new Map(where.map((r, i) => [r.id, i])), step = (x) => x.order <= 1 ? x.order : x.order >= 8 ? x.order : 2 + (at.get(x.room) ?? 0) / 10 + x.order / 1000;   // first the rounds through the flat, then room by room, the floor and the bag last
  return out.sort((a, b) => step(a) - step(b) || a.order - b.order);
}
export const total = (steps) => steps.reduce((n, x) => n + x.mins, 0);
/** Finished: the jobs are remembered, your chores among them are ticked, and the rescue goes in the log. */
export function finish(s, done, { now = new Date(), minutes = 0, mode = 'quick' } = {}) {
  const t = keyOf(now), k = kept(s); let out = s; for (const x of done) if (x.chore) out = C.markDone(out, x.chore, t, 'me');
  const last = { ...k.last }; for (const x of done) if (!x.chore) last[x.id] = t;
  return setKept(out, { last, log: done.length ? [...k.log, [t, Math.max(1, Math.round(minutes)), done.length, mode]].slice(-60) : k.log });
}
