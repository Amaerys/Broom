// Small photos of things, repairs and receipts. A picture is shrunk on the phone (longest side 1280 px), kept on this device first (IndexedDB),
// then uploaded to Broom's own Drive folder (photos/<kind>/) at the next sync. Only its record is in state.json: {of: 'thing:<id>', kind, date, file}.
import { uid, keyOf } from './util.js';

export async function shrink(file, max = 1280, q = 0.8) {
  if (typeof createImageBitmap !== 'function') return file;
  try {
    const bmp = await createImageBitmap(file), k = Math.min(1, max / Math.max(bmp.width, bmp.height)), c = document.createElement('canvas'); c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
    c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height); bmp.close?.();
    const blob = await new Promise(r => c.toBlob(r, 'image/jpeg', q)); return blob && blob.size < file.size ? blob : file;
  } catch { return file; }
}
const DB = 'broom.photos', STORE = 'blobs'; let dbp = null;
const db = () => dbp ||= new Promise((res, rej) => { if (typeof indexedDB === 'undefined') return rej(new Error('this browser keeps no photos')); const r = indexedDB.open(DB, 1); r.onupgradeneeded = () => r.result.createObjectStore(STORE); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
const tx = async (mode, fn) => { const d = await db(); return new Promise((res, rej) => { const t = d.transaction(STORE, mode), r = fn(t.objectStore(STORE)); t.oncomplete = () => res(r?.result); t.onerror = t.onabort = () => rej(t.error); }); };
export const putLocal = (id, blob) => tx('readwrite', st => st.put(blob, id));
export const getLocal = (id) => tx('readonly', st => st.get(id)).catch(() => null);
export const dropLocal = (id) => tx('readwrite', st => st.delete(id)).catch(() => {});
export const wipe = () => new Promise((res) => { try { dbp = null; const r = indexedDB.deleteDatabase(DB); r.onsuccess = r.onerror = r.onblocked = () => res(); } catch { res(); } });
export const newRecord = (of, kind) => { const id = 'p' + uid(), date = keyOf(new Date()); return { id, of, kind, file: '', name: `${kind}-${date}-${id.slice(1, 7)}.jpg`, date, note: '' }; };
/** Upload every photo that is still only on this device. upload(kind, name, blob, props) → {id}. */
export async function flush(s, upload, onDone) { let n = 0; for (const p of Object.values(s.photos || {})) { if (p.file) continue; const blob = await getLocal(p.id); if (!blob) continue; try { const r = await upload(p.kind, p.name || `${p.id}.jpg`, blob, { photo: p.id }); onDone(p.id, r.id); n++; } catch (e) { if (e.auth) throw e; console.warn('photo', e.message); /* waits for the next sync, holds nobody up */ } } return n; }
const urls = new Map();
export async function urlOf(p, download) { if (urls.has(p.id)) return urls.get(p.id); let blob = await getLocal(p.id); if (!blob && p.file && download) { blob = await download(p.file); putLocal(p.id, blob).catch(() => {}); } if (!blob) return ''; const u = URL.createObjectURL(blob); urls.set(p.id, u); return u; }
