// What this screen remembers between openings on this device: the filter you picked, how many days, which part of a tab. Never synced,
// never data: losing it costs a tap. (A filter that jumps back after a refresh reads as a fault.)
const KEY = 'calamansi.view';
let mem = null;
const all = () => { if (mem) return mem; try { const v = JSON.parse(localStorage.getItem(KEY) || '{}'); mem = v && typeof v === 'object' && !Array.isArray(v) ? v : {}; } catch { mem = {}; } return mem; };
/** recall('freeSeg', 'grid', (v) => ['grid', 'family'].includes(v)): the kept value when it still makes sense, else the usual one. */
export function recall(id, usual, ok = (v) => typeof v === typeof usual) { const v = all()[id]; try { return v !== undefined && ok(v) ? v : usual; } catch { return usual; } }
export function keep(id, v) { const m = all(); if (JSON.stringify(m[id]) === JSON.stringify(v)) return v; m[id] = v; try { localStorage.setItem(KEY, JSON.stringify(m)); } catch {} return v; }
/** Read again from the device (tests, and after everything on the device was erased). */
export function forget() { mem = null; }
