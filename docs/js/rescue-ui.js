// The rescue on the screen: pick the minutes and the rooms, look at the list, then one job at a time in big letters with a clock that never pushes.
// A rescue that is running survives a refresh, a phone call and the screen going dark: it is kept on this device until you end it.
import { h, toast } from './util.js';
import { pic } from './art.js';
import { hint } from './hint.js';
import { recall, keep } from './keep.js';
import * as RS from './rescue.js';
import * as RM from './rooms.js';

let ctx = null; const S = () => ctx.S(), KEY = 'calamansi.run', plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
export function initRescue(c) { ctx = c; }
const load = () => { try { const r = JSON.parse(localStorage.getItem(KEY) || 'null'); return r && Array.isArray(r.steps) && r.steps.length && Date.now() - r.start < 6 * 36e5 ? r : null; } catch { return null; } };
const save = (r) => { try { r ? localStorage.setItem(KEY, JSON.stringify(r)) : localStorage.removeItem(KEY); } catch {} };
/** A rescue that was left halfway today. */
export const running = () => { const r = load(); return r && r.i < r.steps.length ? r : null; };

// ───────────────────────── on Today: four buttons, no reading
export function rescueCard() {
  const run = running(), now = new Date(), late = RS.isLate(now), modes = RS.MODES;
  return h('div', { class: 'card rs-card', 'data-fold': 'today.rescue' }, h('div', { class: 'title' }, 'Rescue', hint('About the rescue', ['Pick how much you have in you. Broom chooses the jobs that change the most in that time, in an order that never makes you walk twice.', 'Your own chores that are due and short go in too, and are ticked when you finish them.', 'After ten at night it leaves out anything loud.'])),
    run ? h('button', { class: 'btn primary rs-back', onClick: openRun }, pic('play', 24), `Carry on: ${plural(run.steps.length - run.i, 'job')} left`) : null,
    h('div', { class: 'rs-modes' }, modes.map(m => h('button', { class: 'rs-mode', onClick: () => planSheet(m.id) }, pic(m.icon, 34), h('b', {}, m.name), h('span', {}, `${m.mins} min`)))),
    late && !run ? h('div', { class: 'tiny dim rs-late' }, 'Quiet jobs only at this hour.') : null);
}

// ───────────────────────── the list, before you start
export function planSheet(mode = 'quick', { rooms = null } = {}) {
  const now = new Date(); let m = RS.modeOf(mode), mins = recall(`rs.${m.id}`, m.mins, v => v >= 1 && v <= 90), picked = rooms || recall(`rs.rooms.${m.id}`, [], v => Array.isArray(v) && v.every(id => RM.roomOf(S(), id))), skip = [], steps = [], box = null;
  const list = h('div', { class: 'rs-list' }), head = h('div', { class: 'rs-top' }), place = h('div', { class: 'chips rs-rooms' });
  const plan = () => { steps = RS.buildPlan(S(), { mode: m.id, mins, rooms: picked, now, skip }); };
  const draw = () => {
    plan(); const t = RS.total(steps);
    head.replaceChildren(h('button', { class: 'step-b', 'aria-label': 'Less time', disabled: mins <= 2 || null, onClick: () => set(mins <= 5 ? mins - 1 : mins <= 20 ? mins - 5 : mins - 10) }, '−'), h('div', { class: 'rs-min' }, h('b', {}, String(mins)), h('span', {}, 'minutes')), h('button', { class: 'step-b', 'aria-label': 'More time', disabled: mins >= 90 || null, onClick: () => set(mins < 5 ? mins + 1 : mins < 20 ? mins + 5 : mins + 10) }, '+'));
    place.replaceChildren(h('button', { class: `chip${picked.length ? '' : ' sel'}`, 'aria-pressed': String(!picked.length), onClick: () => room(null) }, m.rooms ? 'The usual rooms' : 'Everywhere'), ...RM.rooms(S()).map(r => h('button', { class: `chip${picked.includes(r.id) ? ' sel' : ''}`, 'aria-pressed': String(picked.includes(r.id)), onClick: () => room(r.id) }, r.name)));
    list.replaceChildren(...(steps.length ? steps.map(x => h('div', { class: 'rs-row' }, pic(x.icon, 28), h('div', { class: 'grow' }, h('b', {}, x.title), h('span', { class: 'tiny dim' }, [x.roomName, `${x.mins} min`, x.chore ? 'your chore' : ''].filter(Boolean).join(' · '))), h('button', { class: 'btn sm ghost', 'aria-label': `Another job instead of ${x.title}`, onClick: () => { skip.push(x.id); draw(); } }, 'Swap'))) : [h('div', { class: 'empty small' }, 'Nothing left to suggest here. More minutes or another room brings more.')]));
    go.textContent = steps.length ? `Start · ${plural(steps.length, 'job')}, about ${t} min` : 'Nothing to start'; go.disabled = !steps.length;
  };
  const set = (v) => { mins = keep(`rs.${m.id}`, Math.max(2, Math.min(90, v))); skip = []; draw(); }, room = (id) => { picked = id == null ? [] : picked.includes(id) ? picked.filter(x => x !== id) : [...picked, id]; if (!rooms) keep(`rs.rooms.${m.id}`, picked); skip = []; draw(); };
  const go = h('button', { class: 'btn primary grow rs-go', onClick: () => { save({ start: Date.now(), mode: m.id, i: 0, done: [], steps, at: Date.now(), left: steps[0].mins * 60, paused: false }); box.close(); openRun(); } });
  box = ctx.sheet([h('h2', {}, m.id === 'quick' && mins === 10 ? 'Ten-minute rescue' : m.name), h('div', { class: 'small muted' }, m.say), head, place, list, h('div', { class: 'row sh-foot' }, go, h('button', { class: 'btn', onClick: () => { box.close(); jobsSheet(); } }, 'My jobs'))]);
  box.box.classList.add('rs-sheet'); draw();
}

// ───────────────────────── running
let lock = null; const awake = async (on) => { try { if (on && !lock) { lock = await navigator.wakeLock?.request('screen'); lock?.addEventListener?.('release', () => { lock = null; }); } else if (!on) { await lock?.release(); lock = null; } } catch { lock = null; } };
/** Two soft notes, made here: no file, no permission. */
function chime(up = false) { if (!recall('rs.sound', true)) return; try { const A = window.AudioContext || window.webkitAudioContext; if (!A) return; const a = new A(); (up ? [523, 659, 784] : [659, 523]).forEach((f, i) => { const o = a.createOscillator(), g = a.createGain(), t = a.currentTime + i * .16; o.type = 'sine'; o.frequency.value = f; g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(.12, t + .03); g.gain.exponentialRampToValueAtTime(.0001, t + .5); o.connect(g).connect(a.destination); o.start(t); o.stop(t + .55); }); setTimeout(() => a.close().catch(() => {}), 1500); } catch {} }
function speak(x) { if (!recall('rs.voice', false)) return; try { speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(`${x.title}. ${x.how}`); u.lang = 'en-GB'; u.rate = 1; speechSynthesis.speak(u); } catch {} }
const mmss = (s) => `${Math.floor(Math.abs(s) / 60)}:${String(Math.floor(Math.abs(s) % 60)).padStart(2, '0')}`;

export function openRun() {
  let r = load(); if (!r) return; document.querySelector('.rs-run')?.remove(); let rung = false, tick = 0;
  const leftNow = () => r.paused ? r.left : r.left - (Date.now() - r.at) / 1000;
  const el = h('div', { class: 'sheet-bg rs-run', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Rescue' }), inner = h('div', { class: 'sheet rs-stage' }); el.append(inner);
  const stop = () => { clearInterval(tick); awake(false); try { speechSynthesis?.cancel(); } catch {} el.remove(); ctx.render(); };
  const next = (did) => { const x = r.steps[r.i]; if (did) { r.done.push(x.key || x.id); chime(true); try { navigator.vibrate?.(18); } catch {} } r.i++; rung = false; const n = r.steps[r.i]; if (!n) return end(); r.left = n.mins * 60; r.at = Date.now(); r.paused = false; save(r); draw(); speak(n); };
  const end = () => {
    const did = r.steps.filter(x => r.done.includes(x.key || x.id)), minutes = (Date.now() - r.start) / 60000; save(null); clearInterval(tick); awake(false);
    if (!did.length) { stop(); return; } const before = S(); ctx.update(s => RS.finish(s, did, { minutes, mode: r.mode }));
    const places = [...new Set(did.map(x => x.roomName).filter(Boolean))], ch = did.filter(x => x.chore).length;
    inner.replaceChildren(h('div', { class: 'rs-end' }, pic('star', 96), h('h2', {}, `${plural(did.length, 'job')} done`), h('div', { class: 'muted' }, [`in ${plural(Math.max(1, Math.round(minutes)), 'minute')}`, places.length ? places.join(', ') : ''].filter(Boolean).join(' · ')), ch ? h('div', { class: 'small' }, `${plural(ch, 'chore')} of yours ticked too.`) : null,
      h('button', { class: 'btn primary', onClick: () => { stop(); ctx.cheer?.(); } }, 'Nice'), h('button', { class: 'btn ghost', onClick: () => { ctx.undoTo(before); stop(); } }, 'Undo')));
    ctx.cheer?.(inner);
  };
  const ring = h('div', { class: 'rs-ring' }), sw = (id, usual, on, off) => { const v = recall(id, usual); return h('button', { class: `chip${v ? ' sel' : ''}`, 'aria-pressed': String(v), onClick: () => { keep(id, !v); if (id === 'rs.voice') { if (!v) speak(r.steps[r.i]); else try { speechSynthesis.cancel(); } catch {} } draw(); } }, v ? on : off); };
  const clockFace = () => { const l = leftNow(), x = r.steps[r.i], f = Math.max(0, Math.min(1, l / (x.mins * 60))), C = 2 * Math.PI * 52; ring.innerHTML = `<svg viewBox="0 0 120 120" aria-hidden="true"><circle cx="60" cy="60" r="52" class="bg"/><circle cx="60" cy="60" r="52" class="fg" stroke-dasharray="${C}" stroke-dashoffset="${C * (1 - f)}"/></svg><b>${l >= 0 ? mmss(l) : 'no rush'}</b>`; ring.classList.toggle('over', l < 0); if (l < 0 && !rung && !r.paused) { rung = true; chime(); } };
  const draw = () => {
    const x = r.steps[r.i]; if (!x) return end(); const after = r.steps[r.i + 1];
    inner.replaceChildren(h('div', { class: 'rs-dots', 'aria-hidden': 'true' }, r.steps.map((y, i) => h('i', { class: i < r.i ? (r.done.includes(y.key || y.id) ? 'did' : 'skip') : i === r.i ? 'now' : '' }))), h('button', { class: 'sheet-x', 'aria-label': 'Leave it for now', title: 'Leave it for now', onClick: () => { r.left = Math.round(leftNow()); r.paused = true; save(r); stop(); toast('Kept: carry on from Today'); } }, '✕'),
      h('div', { class: 'rs-now' }, h('div', { class: 'rs-pic' }, ring, pic(x.icon, 68)), h('div', { class: 'rs-room' }, x.roomName || 'The whole flat'), h('h2', { 'aria-live': 'polite' }, x.title), h('p', {}, x.how)),
      h('div', { class: 'rs-acts' }, h('button', { class: 'btn', onClick: () => next(false) }, 'Skip'), h('button', { class: 'btn primary', onClick: () => next(true) }, 'Done'), h('button', { class: 'btn', onClick: () => { if (r.paused) { r.at = Date.now(); r.paused = false; } else { r.left = leftNow(); r.paused = true; } save(r); draw(); } }, r.paused ? 'Go on' : 'Pause')),
      h('div', { class: 'rs-more' }, h('span', { class: 'small muted grow' }, after ? `Then: ${after.title}` : 'The last one'), sw('rs.sound', true, 'Sound on', 'Sound off'), sw('rs.voice', false, 'Voice on', 'Voice off')), h('button', { class: 'btn ghost rs-stop', onClick: end }, r.done.length ? 'That’s enough for today' : 'Stop')); clockFace();
  };
  document.body.append(el); draw(); awake(true); tick = setInterval(() => { if (!el.isConnected) { clearInterval(tick); awake(false); ctx.render(); return; } if (!r.paused) clockFace(); }, 1000);
  document.addEventListener('visibilitychange', function again() { if (!el.isConnected) return document.removeEventListener('visibilitychange', again); if (document.visibilityState === 'visible') awake(true); });
  if (!r.i && !r.done.length) speak(r.steps[0]);
}

// ───────────────────────── your own jobs, and the ones you never want to see
export function jobsSheet() {
  const box = ctx.sheet([]); box.box.classList.add('rs-sheet');
  const draw = () => {
    const y = box.box.scrollTop, k = RS.kept(S()), t = h('input', { placeholder: 'e.g. Charge the vacuum', maxlength: 60, 'aria-label': 'Your own job' }), mn = h('input', { type: 'number', min: 1, max: 30, value: 2, inputmode: 'numeric', 'aria-label': 'Minutes' }), rm = h('select', { 'aria-label': 'Where' }, h('option', { value: '' }, 'Anywhere'), RM.KINDS.map(([id, l]) => h('option', { value: id }, l)));
    const add = h('button', { class: 'btn primary', onClick: () => { if (!t.value.trim()) return t.focus(); ctx.update(s => RS.addOwn(s, { title: t.value, mins: mn.value, kinds: rm.value ? [rm.value] : [] })); draw(); } }, 'Add');
    t.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); add.click(); } });
    const row = (j) => { const on = !k.off.includes(j.id); return h('div', { class: `rs-row${on ? '' : ' off'}` }, pic(j.icon, 26), h('div', { class: 'grow' }, h('b', {}, j.title), h('span', { class: 'tiny dim' }, `${j.mins} min${j.kinds.length ? ` · ${j.kinds.map(x => RM.kindOf(x)[1].toLowerCase()).join(', ')}` : ''}`)), j.own ? h('button', { class: 'btn sm ghost', 'aria-label': `Remove ${j.title}`, onClick: () => { const before = S(); ctx.update(s => RS.removeOwn(s, j.id)); draw(); toast(`${j.title} removed`, '', { action: { label: 'Undo', run: () => { ctx.undoTo(before); draw(); } } }); } }, 'Remove') : null, h('button', { class: `chip${on ? ' sel' : ''}`, 'aria-pressed': String(on), 'aria-label': `${j.title}: ${on ? 'may be suggested' : 'never suggested'}`, onClick: () => { ctx.update(s => RS.toggleJob(s, j.id)); draw(); } }, on ? 'On' : 'Off')); };
    box.box.querySelectorAll(':scope > :not(.handle):not(.sheet-x)').forEach(x => x.remove());
    box.box.append(h('h2', {}, 'Rescue jobs'), h('div', { class: 'rs-add' }, t, mn, rm, add), h('div', { class: 'rs-list' }, [...k.own, ...RS.JOBS].map(row)));
    box.box.scrollTop = y; box.box.closest('.sheet-bg').removeAttribute('data-dirty');
  };
  draw();
}
