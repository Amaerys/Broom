// The picture of the flat on Today and what a press on a room opens. The picture says how the rooms are; the words are one press away.
import { h, toast } from './util.js';
import { pic } from './art.js';
import { hint } from './hint.js';
import { onHold } from './hold.js';
import * as FA from './flat-art.js';
import * as RM from './rooms.js';
import * as HU from './home-ui.js';
import * as RU from './rescue-ui.js';

let ctx = null; const S = () => ctx.S(), plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
export function initFlat(c) { ctx = c; }
const el = (svg) => { const s = h('span', { class: 'fl-wrap' }); s.innerHTML = svg; return s; };
/** Things in a room that are out of use or need a look (the flat's memory fills this in). */
let brokenIn = () => []; export const setBroken = (fn) => { brokenIn = fn; };
let extra = () => []; export const setRoomExtra = (fn) => { extra = fn; };

export function flatCard() {
  const s = S(), now = new Date(), at = FA.timeOfDay(now), list = RM.rooms(s), rows = FA.layout(list.length), st = new Map(list.map(r => [r.id, { ...RM.roomState(s, r.id, now), broken: brokenIn(r.id) }]));
  const due = list.filter(r => st.get(r.id).due), known = list.some(r => st.get(r.id).dust != null); let i = 0;
  const cell = (r) => { const x = st.get(r.id), words = [x.broken.length ? `${x.broken[0].name}: out of use` : '', x.due ? plural(x.due, 'chore') + ' due' : x.dust == null ? '' : RM.DUST_WORDS[x.dust]].filter(Boolean).join(', ');
    const b = h('button', { class: `fl-room${x.due ? ' due' : ''}`, 'data-room': r.id, 'aria-label': `${r.name}${words ? `: ${words}` : ''}`, onClick: () => roomSheet(r.id) }, el(FA.roomSvg(r.kind, { dust: x.dust, broken: x.broken.length > 0, at })), h('span', { class: 'fl-name' }, r.name, x.due ? h('i', {}, String(x.due)) : null));
    onHold(b, () => RU.planSheet('quick', { rooms: [r.id] })); return b; };
  return h('div', { class: `card fl-card at-${at}`, 'data-fold': 'today.flat', 'data-name': 'The flat', 'data-note': due.length ? `${plural(due.length, 'room')} could use you` : '' }, h('div', { class: 'fl-sky' }, el(FA.roofSvg(at))),
    h('div', { class: 'fl-house' }, rows.map(n => h('div', { class: `fl-row n${n}` }, list.slice(i, i += n).map(cell)))),
    h('div', { class: 'fl-foot' }, h('span', { class: 'grow small' }, due.length ? `${due.slice(0, 2).map(r => r.name).join(due.length > 2 ? ', ' : ' and ')}${due.length > 2 ? ` and ${due.length - 2} more` : ''} could use you.` : known ? 'Every room is fine.' : 'Tick a chore and its room comes alive.'), hint('About the picture', ['Every room is a button: press it for its chores, hold it to rescue only that room.', 'Dust gathers in a room when its chores wait. Stars mean it was just cleaned.', 'Change the rooms under a room’s own page, or in Home, The flat.'])));
}

export function roomSheet(id) {
  const box = ctx.sheet([]); box.box.classList.add('fl-sheet');
  const draw = () => {
    const s = S(), r = RM.roomOf(s, id); if (!r) return box.close(); const now = new Date(), x = RM.roomState(s, id, now), broken = brokenIn(id), y = box.box.scrollTop;
    box.box.querySelectorAll(':scope > :not(.handle):not(.sheet-x)').forEach(n => n.remove());
    box.box.append(h('div', { class: 'fl-big' }, el(FA.roomSvg(r.kind, { dust: x.dust, broken: broken.length > 0, at: FA.timeOfDay(now) }))),
      h('div', { class: 'row' }, h('h2', { class: 'grow' }, r.name), h('span', { class: 'small muted' }, x.dust == null ? '' : RM.DUST_WORDS[x.dust])),
      h('button', { class: 'btn primary fl-go', onClick: () => { box.close(); RU.planSheet('quick', { rooms: [id] }); } }, pic('bolt', 24), 'Ten minutes in here'),
      ...extra(id, () => draw()),
      x.chores.length ? h('div', { class: 'fl-list' }, x.chores.map(c => HU.choreRow(c, { after: draw }))) : h('div', { class: 'small muted' }, 'No chores belong to this room yet.'),
      h('div', { class: 'row wrap sh-foot' }, h('button', { class: 'btn', onClick: () => { box.close(); HU.editSheet(null, { room: id }); } }, 'Add a chore here'), h('button', { class: 'btn ghost', onClick: () => { box.close(); roomEdit(r); } }, 'Change the room')));
    box.box.scrollTop = y;
  };
  draw();
}
export function roomEdit(r = null) {
  let kind = r?.kind || 'bedroom'; const n = h('input', { value: r?.name || '', maxlength: 24, placeholder: 'e.g. My room', 'aria-label': 'Name' }), kinds = h('div', { class: 'fl-kinds' });
  const draw = () => kinds.replaceChildren(...RM.KINDS.map(([k, l]) => h('button', { type: 'button', class: kind === k ? 'on' : '', 'aria-pressed': String(kind === k), onClick: () => { if (!n.value.trim() || RM.KINDS.some(x => x[1] === n.value.trim())) n.value = l; kind = k; draw(); } }, el(FA.roomSvg(k, {})), h('span', {}, l)))); draw();
  const box = ctx.sheet([h('h2', {}, r ? 'Change the room' : 'Add a room'), kinds, h('div', { class: 'field' }, h('label', {}, 'Name'), n), h('div', { class: 'row wrap sh-foot' }, h('button', { class: 'btn primary grow', onClick: () => { const name = n.value.trim() || RM.kindOf(kind)[1]; ctx.update(s => r ? RM.renameRoom(s, r.id, name, kind) : RM.addRoom(s, kind, name)); box.close(); ctx.render(); } }, 'Save'),
    r && RM.rooms(S()).length > 1 ? h('button', { class: 'btn danger', onClick: () => { const before = S(); ctx.update(s => RM.removeRoom(s, r.id)); box.close(); ctx.render(); toast(`${r.name} is off the picture. Its chores stay.`, '', { action: { label: 'Undo', run: () => ctx.undoTo(before) } }); } }, 'Take it off') : null)]);
  box.box.classList.add('fl-sheet');
}
/** Home, The flat: the rooms in their order. */
export function roomsCard() {
  const list = RM.rooms(S());
  return h('div', { class: 'card', 'data-fold': 'flat.rooms' }, h('div', { class: 'row' }, h('div', { class: 'title grow' }, 'Rooms'), list.length < RM.LIMIT ? h('button', { class: 'btn sm', onClick: () => roomEdit(null) }, 'Add') : null),
    list.map((r, i) => h('div', { class: 'row fl-line' }, pic(RM.kindOf(r.kind)[2], 26), h('button', { class: 'grow fl-nm', onClick: () => roomEdit(r) }, r.name), h('button', { class: 'btn sm ghost', 'aria-label': `Move ${r.name} up`, disabled: !i || null, onClick: () => { ctx.update(s => RM.moveRoom(s, r.id, -1)); ctx.render(); } }, '↑'), h('button', { class: 'btn sm ghost', 'aria-label': `Move ${r.name} down`, disabled: i === list.length - 1 || null, onClick: () => { ctx.update(s => RM.moveRoom(s, r.id, 1)); ctx.render(); } }, '↓'))));
}
