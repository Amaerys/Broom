// Google for Calamansi: sign-in (Google Identity Services token client), Calendar and Drive.
// One Cloud project / web client for all the apps (Yuzu, Mephisto, Orange, Sinus…), no backend, no secret.
//
// Sign-in: quiet.js, the same file in every Citrus app. One sign-in counts for all of them; the one-hour token lives in localStorage on
// this device only, the lasting part never reaches a page.
//
// Drive layout (claude/drive-layout.md): Calamansi's folder is found by tag (citrusApp = calamansi); today My Apps/hub/calamansi,
// later Citrus/Life/Home & Kitchen - Calamansi. Inside it: {state,status}.json · backups/state-YYYY-MM-DD.json.
// Calamansi only READS other apps' files (mandarin/shifts.json for your shifts, citrus/state.json once for the migration,
// citrus/plan.json for Plan's blocks);
// it never writes into another app's folder, and never touches My Apps/Rotas (Opus's).
//
// What keeps it fast and solid:
//  - folder ids cached by path and verified once per app session (one request for the deepest folder vouches for the path)
//  - one in-flight lookup per path (parallel steps never create twin folders); writes to one file are queued
//  - the Drive changes feed answers "anything new?" in one request; only what changed is read again
//  - every file Calamansi writes carries a content fingerprint (appProperties.h): identical content is never re-uploaded,
//    and other devices can tell what changed from the changes feed without downloading
//  - state.json is written only after checking nobody else wrote it since we read it (else: pull, merge, write)
//  - duplicates (a create whose answer was lost) are healed: newest wins, the rest go to the trash
//  - retries with jittered backoff for dropped connections (~25 s), rate limits and 5xx; offline fails fast

import { quietToken, keepFresh, tapSignIn, signInReturn, signOutShared, showTop } from './quiet.js';
import { salvageJSON } from './store.js';

const SCOPES = 'https://www.googleapis.com/auth/drive https://www.googleapis.com/auth/calendar https://www.googleapis.com/auth/userinfo.email';
const TOKEN_KEY = 'calamansi.google';     // {access_token, exp, email}
const IDS_KEY = 'calamansi.drive.ids';    // path → folder id, file ids by "path/name"
export const DRIVE = 'https://www.googleapis.com/drive/v3';
export const UPLOAD = 'https://www.googleapis.com/upload/drive/v3';
const FOLDER = 'application/vnd.google-apps.folder';

export class GoogleError extends Error {
  constructor(message, { status = 0, auth = false, retryable = false, network = false } = {}) { super(message); this.status = status; this.auth = auth; this.retryable = retryable; this.network = network; }
}
export const stats = { requests: 0, retries: 0, errors: 0, lastError: '', lastErrorAt: 0, skippedWrites: 0, bytesUp: 0, bytesDown: 0, healed: 0 };
export const auth = { needsSignIn: false, lastError: '', lastEvent: '' };

// ════════════════════════════════════════ token & sign-in
let token = loadToken();
let clientId = '';
const authListeners = new Set();

function loadToken() { try { return JSON.parse(localStorage.getItem(TOKEN_KEY) || 'null'); } catch { return null; } }
function saveToken(t) {
  token = t ? { ...(token || {}), ...t } : null;
  try { token ? localStorage.setItem(TOKEN_KEY, JSON.stringify(token)) : localStorage.removeItem(TOKEN_KEY); } catch {}
  for (const fn of authListeners) fn(isSignedIn());
}
function expireToken() { if (token) { auth.needsSignIn = true; saveToken({ access_token: '', exp: 0 }); } }
export function onAuthChange(fn) { authListeners.add(fn); return () => authListeners.delete(fn); }
export function isSignedIn() { return !!(token?.access_token && token.exp - Date.now() > 60000); }
export function wasSignedIn() { return !!(token?.email); }
export function accountEmail() { return token?.email || ''; }
export function tokenMinutesLeft() { return token?.exp ? Math.max(0, Math.round((token.exp - Date.now()) / 60000)) : 0; }

// ──────────── signing in: quiet.js does it, the same in every Citrus app (its first lines say how). This part only keeps the key.
// The return address (this app's own, with the slash) must be listed under "Authorized redirect URIs" of the shared OAuth client.
export { showTop, gfetch };
export async function init(id) { clientId = id || ''; return !!clientId; }
export const ready = () => !!clientId;
const say = () => { for (const fn of authListeners) fn(isSignedIn()); };
async function take(key) {
  auth.needsSignIn = false; auth.lastError = '';
  saveToken({ access_token: key.access_token, exp: key.exp, own: !!key.own, ...(key.email ? { email: key.email } : {}) });
  if (!token.email) { try { const u = await userInfo(); if (token) saveToken({ email: u.email || '' }); } catch {} }
}
/** At the start, called before the address is read (it wipes Google's answer from it at once). → null | { ok: true } | { ok: false, message } */
export async function takeRedirect() {
  const back = await signInReturn({ email: token?.email || '' }); if (!back) return null;
  auth.lastEvent = back.ok ? 'back from Google: signed in' : `back from Google: ${back.message}`; if (!back.ok) auth.lastError = back.message; else await take(back.key);
  return { ok: back.ok, message: back.message };
}
/** From a tap: signed in at once when another app is, or the page goes to Google and comes back. Throws with one plain sentence. */
export async function signIn() {
  try { await take(await tapSignIn({ clientId, scope: SCOPES, hint: token?.email || '' })); auth.lastEvent = 'tap: signed in'; }
  catch (e) { auth.lastEvent = `tap: ${e.message}`; auth.lastError = e.message; throw e instanceof GoogleError ? e : new GoogleError(e.message, { auth: true }); }
}
/** The next hour's key without a tap. → true when signed in afterwards. */
export async function renewQuietly({ early = false } = {}) {
  if (isSignedIn() && !early) return true;
  if (!wasSignedIn() || !clientId) return false;
  const run = quietToken({ clientId, scope: SCOPES, hint: token?.email || '' }), was = isSignedIn(); if (!was) say();
  const key = await run; if (key && token) { auth.lastEvent = 'by itself: signed in'; await take(key); return true; }
  if (!isSignedIn()) { if (wasSignedIn()) auth.needsSignIn = true; say(); }
  return isSignedIn();
}
export function stayFresh(onRenewed) { keepFresh({ minutesLeft: () => wasSignedIn() ? tokenMinutesLeft() : 60, renew: () => { const was = isSignedIn(); renewQuietly({ early: true }).then(ok => { if (ok && !was) onRenewed?.(); }); } }); }
/** A tap anywhere after the hour: try once more by itself. Google's own screen only opens from Sign in. */
let tapHooked = false;
export function renewOnTap(onRenewed) {
  if (tapHooked) return; tapHooked = true;
  document.addEventListener('pointerup', () => { if (!isSignedIn() && wasSignedIn() && !auth.needsSignIn) setTimeout(() => renewQuietly().then(ok => { if (ok) onRenewed?.(); }), 400); }, { capture: true });   // after the tap: a redraw between press and release swallows a click
}
// signed in or out in another window of this app: this one follows
globalThis.addEventListener?.('storage', (e) => { if (e.key !== TOKEN_KEY) return; token = loadToken(); if (isSignedIn()) auth.needsSignIn = false; say(); });

/** Ends the sign-in here and in every Citrus app that shares it. → true when it was a shared one */
export function signOut() {
  const all = signOutShared(token);
  saveToken(null); auth.needsSignIn = false; ids = {}; persistIds(); verified.clear();
  return all;
}

// ════════════════════════════════════════ requests
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
const backoff = (attempt, retryAfter) => sleep(retryAfter ? Math.min(30000, retryAfter * 1000) : Math.min(16000, 800 * 2 ** attempt) * (0.75 + Math.random() * 0.5));
const SAFE = /^(GET|HEAD|PATCH|PUT|DELETE)$/i;

/** Authenticated fetch: retries what can be retried, plain-word errors, a 401 asks for a tap. `raw` returns bytes. */
async function gfetch(url, opts = {}) {
  if (!isSignedIn()) { if (wasSignedIn()) auth.needsSignIn = true; throw new GoogleError(wasSignedIn() ? 'Google needs a tap to reconnect.' : 'Not signed in to Google.', { status: 401, auth: true }); }
  if (navigator.onLine === false) throw new GoogleError('You\'re offline — nothing is lost; Broom syncs when you\'re back.', { network: true, retryable: true });
  const method = opts.method || 'GET';
  let res, msg = '';
  for (let attempt = 0; ; attempt++) {
    stats.requests++;
    try { res = await fetch(url, { ...opts, cache: 'no-store', headers: { ...(opts.headers || {}), Authorization: `Bearer ${token.access_token}` } }); }
    catch (e) {
      // a dropped connection: repeat requests that are safe to send twice, for ~25 s
      if ((SAFE.test(method) || opts.retrySafe) && attempt < 5) { stats.retries++; await backoff(attempt); continue; }
      fail('Network error'); throw new GoogleError('Google couldn\'t be reached — the connection dropped.', { network: true, retryable: true });
    }
    msg = '';
    if (res.status === 403 || res.status === 429) { try { const j = await res.clone().json(); msg = `${j?.error?.message || ''} ${(j?.error?.errors || []).map(x => x.reason).join(' ')}`; } catch {} }
    const slowDown = res.status === 429 || (res.status === 403 && /rate ?limit|quota|userRateLimitExceeded|rateLimitExceeded/i.test(msg));
    if ((slowDown || res.status >= 500) && attempt < 6) { stats.retries++; await backoff(attempt + 1, +res.headers.get('retry-after') || 0); continue; }
    break;
  }
  if (res.ok) {
    if (res.status === 204) return null;
    if (opts.raw) { const b = await res.arrayBuffer(); stats.bytesDown += b.byteLength; return b; }
    const ct = res.headers.get('content-type') || '';
    return ct.includes('json') ? res.json() : res.arrayBuffer();
  }
  if (!msg) { try { msg = (await res.clone().json())?.error?.message || ''; } catch {} }
  if (res.status === 401 || (res.status === 403 && /insufficient|scope/i.test(msg))) { expireToken(); fail('Sign-in expired'); throw new GoogleError('Google needs a tap to reconnect.', { status: res.status, auth: true }); }
  fail(`${res.status} ${msg.trim() || res.statusText}`);
  throw new GoogleError(res.status === 404 ? 'Not found on Drive.' : res.status >= 500 || res.status === 429 ? `Google is busy (${res.status}) — Broom tries again later.` : `Google ${res.status}: ${msg.trim() || res.statusText}`, { status: res.status, retryable: res.status >= 500 || res.status === 429 });
}
function fail(m) { stats.errors++; stats.lastError = m; stats.lastErrorAt = Date.now(); }

export async function userInfo() { return gfetch('https://www.googleapis.com/oauth2/v3/userinfo'); }

// ════════════════════════════════════════ Calendar
const CAL = 'https://www.googleapis.com/calendar/v3';
export async function listCalendars() {
  const j = await gfetch(`${CAL}/users/me/calendarList?minAccessRole=reader`);
  return (j.items || []).map(c => ({ id: c.id, name: c.summaryOverride || c.summary, primary: !!c.primary, color: c.backgroundColor, accessRole: c.accessRole }));
}
export async function listEvents(calendarId, from, to) {
  const out = []; let page = '';
  do {
    const q = new URLSearchParams({ timeMin: from.toISOString(), timeMax: to.toISOString(), singleEvents: 'true', orderBy: 'startTime', maxResults: '2500', ...(page ? { pageToken: page } : {}) });
    const j = await gfetch(`${CAL}/calendars/${encodeURIComponent(calendarId)}/events?${q}`);
    out.push(...(j.items || []).filter(e => e.status !== 'cancelled').map(e => normalizeEvent(e, calendarId)));
    page = j.nextPageToken || '';
  } while (page);
  return out;
}
function normalizeEvent(e, calendarId) {
  const allDay = !!e.start?.date;
  const start = allDay ? new Date(e.start.date + 'T00:00:00') : new Date(e.start.dateTime);
  const end = allDay ? new Date(e.end.date + 'T00:00:00') : new Date(e.end.dateTime);
  return { id: e.id, calendarId, title: e.summary || '(no title)', start, end, allDay, location: e.location || '', tag: e.extendedProperties?.private?.calamansi || '', citrus: e.extendedProperties?.private?.citrus || '', htmlLink: e.htmlLink, color: e.colorId };
}
export async function createEvent(calendarId, { title, start, end, description = '', location = '', tag = '', colorId, key = '', reminders = null, recurrence = null, timeZone = '' }) {
  const body = { summary: title, description, location, start: { dateTime: start.toISOString() }, end: { dateTime: end.toISOString() }, extendedProperties: { private: { calamansi: tag || 'event', ...(key ? { key } : {}) } } };
  if (colorId) body.colorId = colorId;
  // alarms: minutes before the start, as pop-ups (your phone's Calendar app rings them even when Broom is closed)
  if (Array.isArray(reminders)) body.reminders = { useDefault: false, overrides: reminders.slice(0, 5).map(m => ({ method: 'popup', minutes: Math.max(0, Math.min(40320, +m || 0)) })) };
  if (Array.isArray(recurrence) && recurrence.length) { const tz = timeZone || Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'; body.recurrence = recurrence; body.start = { dateTime: start.toISOString(), timeZone: tz }; body.end = { dateTime: end.toISOString(), timeZone: tz }; }
  const j = await gfetch(`${CAL}/calendars/${encodeURIComponent(calendarId)}/events`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  return normalizeEvent(j, calendarId);
}
/** Find an event Calamansi created earlier by its key (so a create whose answer was lost isn't made twice). */
export async function findEventByKey(calendarId, key, from, to) {
  const q = new URLSearchParams({ privateExtendedProperty: `key=${key}`, timeMin: from.toISOString(), timeMax: to.toISOString(), singleEvents: 'true', maxResults: '5' });
  const j = await gfetch(`${CAL}/calendars/${encodeURIComponent(calendarId)}/events?${q}`);
  const e = (j.items || []).find(x => x.status !== 'cancelled'); return e ? normalizeEvent(e, calendarId) : null;
}
export async function patchEvent(calendarId, eventId, patch) {
  const body = {};
  if (patch.title) body.summary = patch.title;
  if (patch.start) body.start = { dateTime: patch.start.toISOString() };
  if (patch.end) body.end = { dateTime: patch.end.toISOString() };
  const j = await gfetch(`${CAL}/calendars/${encodeURIComponent(calendarId)}/events/${encodeURIComponent(eventId)}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  return normalizeEvent(j, calendarId);
}
export async function deleteEvent(calendarId, eventId) {
  try { await gfetch(`${CAL}/calendars/${encodeURIComponent(calendarId)}/events/${encodeURIComponent(eventId)}`, { method: 'DELETE' }); }
  catch (e) { if (e.status !== 404 && e.status !== 410) throw e; }   // already gone is fine
}
export async function ensureCalendar(name) {
  const cals = await listCalendars();
  const found = cals.find(c => c.name === name);
  if (found) return found.id;
  const j = await gfetch(`${CAL}/calendars`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ summary: name, timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone }) });
  return j.id;
}
/** Make the Calamansi-tagged events in a range match `wanted` (creates the missing, deletes the extra, leaves the rest). */
export async function syncTaggedEvents(calendarId, tag, from, to, wanted) {
  const existing = (await listEvents(calendarId, from, to)).filter(e => e.tag === tag);
  const key = (e) => `${e.title}|${e.start.toISOString()}|${e.end.toISOString()}`;
  const have = new Map(); const extra = [];
  for (const e of existing) { if (have.has(key(e))) extra.push(e); else have.set(key(e), e); }   // twins from an earlier lost answer
  const want = new Map(wanted.map(e => [key(e), e]));
  let created = 0, deleted = 0;
  for (const e of extra) { await deleteEvent(calendarId, e.id); deleted++; }
  for (const [k, e] of have) if (!want.has(k)) { await deleteEvent(calendarId, e.id); deleted++; }
  for (const [k, e] of want) if (!have.has(k)) { await createEvent(calendarId, { ...e, tag }); created++; }
  return { created, deleted };
}

// ════════════════════════════════════════ Drive basics
const q = (s) => String(s).replace(/\\/g, '\\\\').replace(/'/g, "\\'");
let ids = {};
try { ids = JSON.parse(localStorage.getItem(IDS_KEY) || '{}') || {}; } catch {}
function persistIds() { try { localStorage.setItem(IDS_KEY, JSON.stringify(ids)); } catch {} }
const verified = new Set();       // ids confirmed to exist this session
export function knownFolderIds() { return { ...ids }; }
/** Check every cached folder id again on next use (a full sync does this). */
export function reverify() { verified.clear(); }
/** Forget every cached id (a watched folder was deleted or moved): paths are looked up again, created if missing. */
export function forgetFolders() { ids = {}; persistIds(); verified.clear(); seenState = null; }

const FIELDS = 'id,name,mimeType,createdTime,modifiedTime,size,md5Checksum,appProperties,parents,trashed';
async function list(parentId, { name, folders, extra, all } = {}) {
  const parts = ['trashed = false', `'${q(parentId)}' in parents`];
  if (name) parts.push(`name = '${q(name)}'`);
  if (folders) parts.push(`mimeType = '${FOLDER}'`);
  if (extra) parts.push(extra);
  const out = []; let page = '';
  do {
    const p = new URLSearchParams({ q: parts.join(' and '), fields: `nextPageToken,files(${FIELDS})`, pageSize: all ? '1000' : '100', orderBy: 'modifiedTime desc', spaces: 'drive', ...(page ? { pageToken: page } : {}) });
    const j = await gfetch(`${DRIVE}/files?${p}`);
    out.push(...(j.files || []));
    page = all ? j.nextPageToken || '' : '';
  } while (page);
  return out;
}
export async function fileMeta(id, fields = FIELDS) { return gfetch(`${DRIVE}/files/${encodeURIComponent(id)}?fields=${encodeURIComponent(fields)}`); }
async function mkdir(name, parentId, description = '') {
  const j = await gfetch(`${DRIVE}/files?fields=id`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name, mimeType: FOLDER, parents: [parentId], ...(description ? { description } : {}) }) });
  return j.id;
}
async function trash(id) { await gfetch(`${DRIVE}/files/${encodeURIComponent(id)}?fields=id`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ trashed: true }) }); }

async function exists(id) {
  if (verified.has(id)) return true;
  try { const f = await fileMeta(id, 'id,trashed'); if (f && !f.trashed) { verified.add(id); return true; } } catch (e) { if (e.status !== 404) throw e; }
  return false;
}
// Folder id for a path like ['My Apps','hub','calamansi'], created where missing. Each level is resolved once at a time.
const pathInflight = new Map();
export async function ensurePath(parts, { create = true } = {}) {
  const key = parts.join('/');
  // fast path: the cached deepest id, checked once per session, vouches for the whole path
  if (ids[key] && await exists(ids[key])) return ids[key];
  if (ids[key]) { for (const k of Object.keys(ids)) if (k === key || k.startsWith(key + '/')) delete ids[k]; persistIds(); }
  return resolve(parts, create);
}
function resolve(parts, create) {
  if (!parts.length) return Promise.resolve('root');
  const key = parts.join('/');
  if (ids[key] && verified.has(ids[key])) return Promise.resolve(ids[key]);
  if (pathInflight.has(key)) return pathInflight.get(key);
  if (!create && pathInflight.has(key + '?')) return pathInflight.get(key + '?');
  const flight = key + (create ? '' : '?');
  const p = (async () => {
    const parent = await resolve(parts.slice(0, -1), create);
    if (!parent) return null;
    if (ids[key] && await exists(ids[key])) return ids[key];
    const name = parts[parts.length - 1];
    const found = await list(parent, { name, folders: true });
    // twins (an earlier race): the oldest is the real one; Repair Drive merges the others into it
    const pick = found.sort((a, b) => (a.createdTime || a.modifiedTime || '').localeCompare(b.createdTime || b.modifiedTime || ''))[0];
    const id = pick ? pick.id : create ? await mkdir(name, parent) : null;
    if (id) { ids[key] = id; verified.add(id); persistIds(); }
    return id;
  })().finally(() => pathInflight.delete(flight));
  pathInflight.set(flight, p);
  return p;
}

/** The newest file called `name` in a folder; older twins are returned so the caller can heal them. */
async function findFile(folderId, name) {
  const files = await list(folderId, { name });
  files.sort((a, b) => (b.modifiedTime || '').localeCompare(a.modifiedTime || ''));
  return { file: files[0] || null, twins: files.slice(1) };
}
export async function downloadFile(fileId) { return gfetch(`${DRIVE}/files/${encodeURIComponent(fileId)}?alt=media`, { raw: true }); }
const decode = (buf) => new TextDecoder().decode(buf);

// Fingerprint of a JSON payload (FNV-1a over canonical JSON: keys sorted, so key order never matters), stored as appProperties.h
export function fingerprint(obj, omit = ['updatedAt']) {
  const s = JSON.stringify(obj, (k, v) => (omit.includes(k) ? undefined : v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.keys(v).sort().map(x => [x, v[x]])) : v));
  let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return (h >>> 0).toString(16) + ':' + s.length;
}

// One write at a time per file; the same content is never uploaded twice.
const writeQueue = new Map();
const lastWritten = new Map();   // "folder/name" → fingerprint we last uploaded
function putJson(folderId, name, obj, { props = {}, fileId = null, healTwins = false, omit, always = false } = {}) {
  const key = `${folderId}/${name}`;
  const prev = writeQueue.get(key) || Promise.resolve();
  const next = prev.catch(() => {}).then(() => putJsonOnce(folderId, name, obj, props, fileId, healTwins, key, omit, always));
  writeQueue.set(key, next);
  next.finally(() => { if (writeQueue.get(key) === next) writeQueue.delete(key); }).catch(() => {});
  return next;
}
async function putJsonOnce(folderId, name, obj, props, fileId, healTwins, key, omit, always) {
  const h = fingerprint(obj, omit);
  const idKey = `file:${key}`;
  let id = fileId || ids[idKey] || null;
  let twins = [];
  if (!id) { const r = await findFile(folderId, name); id = r.file?.id || null; twins = r.twins; if (!always && r.file?.appProperties?.h === h) { ids[idKey] = id; persistIds(); lastWritten.set(key, h); stats.skippedWrites++; return { id, modifiedTime: r.file.modifiedTime, skipped: true }; } }
  else if (!always && lastWritten.get(key) === h) { stats.skippedWrites++; return { id, skipped: true }; }
  const body = JSON.stringify(obj);
  const boundary = 'calamansi' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  const meta = id ? { appProperties: { ...props, h } } : { name, parents: [folderId], mimeType: 'application/json', appProperties: { ...props, h } };
  const payload = `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(meta)}\r\n--${boundary}\r\nContent-Type: application/json\r\n\r\n${body}\r\n--${boundary}--`;
  let r;
  try { r = await gfetch(`${UPLOAD}/files${id ? '/' + encodeURIComponent(id) : ''}?uploadType=multipart&fields=id,modifiedTime`, { method: id ? 'PATCH' : 'POST', headers: { 'Content-Type': `multipart/related; boundary=${boundary}` }, body: payload }); }
  catch (e) {
    if (e.status === 404 && id) { delete ids[idKey]; persistIds(); return putJsonOnce(folderId, name, obj, props, null, healTwins, key, omit, always); }   // deleted on Drive: create again
    if (e.network && !id) {   // a create whose answer was lost may have happened: look before trying again
      const again = await findFile(folderId, name).catch(() => null);
      if (again?.file?.appProperties?.h === h) { ids[idKey] = again.file.id; persistIds(); lastWritten.set(key, h); return { id: again.file.id, modifiedTime: again.file.modifiedTime }; }
    }
    throw e;
  }
  stats.bytesUp += body.length;
  ids[idKey] = r.id; persistIds(); lastWritten.set(key, h);
  if (healTwins && twins.length) for (const t of twins) trash(t.id).catch(() => {});
  return r;
}
async function readJsonFile(file) {
  const buf = await downloadFile(file.id);
  try { return JSON.parse(decode(buf)); } catch { return null; }
}

// ════════════════════════════════════════ changes feed
/** A token marking "now" in the Drive changes feed. */
export async function startToken() { return (await gfetch(`${DRIVE}/changes/startPageToken`))?.startPageToken || ''; }
/** Everything that changed in My Drive since `token` (one request when nothing did). null when the token expired (start over). */
export async function changesSince(tokenStr, maxPages = 20) {
  const out = []; let t = tokenStr; let next = tokenStr;
  for (let i = 0; i < maxPages && t; i++) {
    let page;
    try { page = await gfetch(`${DRIVE}/changes?pageToken=${encodeURIComponent(t)}&fields=${encodeURIComponent('nextPageToken,newStartPageToken,changes(fileId,removed,file(id,name,mimeType,parents,trashed,modifiedTime,appProperties))')}&pageSize=1000&spaces=drive&includeRemoved=true`); }
    catch (e) { if (e.status === 404 || e.status === 410 || e.status === 400) return null; throw e; }
    for (const c of page.changes || []) { const f = c.file || {}; out.push({ id: f.id || c.fileId, removed: !!c.removed, name: f.name, mimeType: f.mimeType, parents: f.parents || [], trashed: !!f.trashed, modifiedTime: f.modifiedTime, props: f.appProperties || {} }); }
    if (page.newStartPageToken) { next = page.newStartPageToken; t = ''; } else { t = page.nextPageToken || ''; next = t || next; }
  }
  return { changes: out, token: next, more: !!t };
}

// ════════════════════════════════════════ the hub
// Folders are found by tag, never by path (claude/drive-layout.md): every app folder carries appProperties.citrusApp = '<id>'.
// Citrus moves and renames them into Citrus/…; Calamansi only follows the tag. Until a folder is tagged, the old path
// My Apps/hub/<id> is the fallback; Calamansi's own folder is tagged as soon as it is found or made there.
export const APP = 'calamansi';
const P = (root) => ({ hub: [root, 'hub'], me: [root, 'hub', APP], other: (app) => [root, 'hub', app] });
const tagInflight = new Map();

/** Every folder tagged citrusApp = app, anywhere in My Drive, oldest first. */
export async function taggedFolders(app) {
  const p = new URLSearchParams({ q: `mimeType = '${FOLDER}' and trashed = false and appProperties has { key='citrusApp' and value='${q(app)}' }`, fields: 'files(id,name,parents,createdTime)', pageSize: '20', spaces: 'drive' });
  const j = await gfetch(`${DRIVE}/files?${p}`);
  return (j.files || []).sort((a, b) => (a.createdTime || '').localeCompare(b.createdTime || ''));
}
async function tagFolder(id, app) {
  await gfetch(`${DRIVE}/files/${encodeURIComponent(id)}?fields=id`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ appProperties: { citrusApp: app } }) });
}
/** An app's folder: by tag first (the oldest if there are several), else the old path. Only Broom's own folder is ever
 *  created (and tagged at once); another app's folder is read where its tag says, never made or tagged here. */
export function appFolder(root, app, { create = app === APP } = {}) {
  const key = `tag:${app}`, own = app === APP, flight = key + (create ? '+' : '');
  if (tagInflight.has(flight)) return tagInflight.get(flight);
  const p = (async () => {
    if (ids[key] && await exists(ids[key])) return ids[key];
    if (ids[key]) { delete ids[key]; persistIds(); }
    const tagged = await taggedFolders(app);
    let id = tagged[0]?.id || null;
    if (!id) {
      // nothing tagged yet: the old place. Never create by path once a tagged folder exists anywhere (that is how twins appear).
      id = await ensurePath(P(root).other(app), { create: own && create });
      if (id && own) await tagFolder(id, app).catch(e => console.warn('tag folder', e.message));
    }
    if (id) { ids[key] = id; verified.add(id); persistIds(); }
    return id;
  })().finally(() => tagInflight.delete(flight));
  tagInflight.set(flight, p);
  return p;
}
const meDir = (root) => appFolder(root, APP);
/** A folder inside one Calamansi owns (backups/), found by name under its parent's id, so it moves with the parent. */
async function childDir(parentId, name, create = true) {
  const key = `${parentId}/${name}`;
  if (ids[key] && await exists(ids[key])) return ids[key];
  const found = (await list(parentId, { name, folders: true })).sort((a, b) => (a.createdTime || '').localeCompare(b.createdTime || ''));
  const id = found[0]?.id || (create ? await mkdir(name, parentId) : null);
  if (id) { ids[key] = id; verified.add(id); persistIds(); }
  return id;
}
const backupsDir = async (root, create = true) => { const me = await meDir(root); return me ? childDir(me, 'backups', create) : null; };

/** Folder ids Calamansi watches in the changes feed: its own folder, and the folders of the apps it reads (Mandarin, Citrus). */
export async function watchedFolders(root) {
  const me = await meDir(root);
  const [mandarin, citrus, zest, autolime, hub] = await Promise.all([appFolder(root, 'mandarin'), appFolder(root, 'citrus'), appFolder(root, 'zest', { create: false }), appFolder(root, 'autolime', { create: false }), ensurePath(P(root).hub, { create: false })]);
  const claude = await appFolder(root, 'claude', { create: false }).catch(() => null);   // the Claude inbox: only looked up
  return { hub: hub || '', claude: claude || '', me, mandarin: mandarin || '', citrus: citrus || '', zest: zest || '', autolime: autolime || '' };
}
/** Forget the cached folder of an app (its tag now points elsewhere): the next read looks it up again. */
export function forgetApp(app) { delete ids[`tag:${app}`]; persistIds(); }

/** Calamansi's small public file in hub/calamansi: status.json (what Citrus shows). */
export async function writeOwnFile(root, name, obj, { omit = ['updatedAt'] } = {}) { const dir = await meDir(root); return putJson(dir, name, obj, { omit, healTwins: true }); }

/** Another app's JSON file, read only, from the folder its tag points to (old path hub/<app> until tagged). null when it is not there. Twins are left alone (not ours to tidy). */
export async function readOtherFile(root, app, name) {
  const dir = await appFolder(root, app, { create: false }); if (!dir) return null;
  const { file } = await findFile(dir, name); if (!file) return null;
  const data = await readJsonFile(file);
  return data && typeof data === 'object' ? { data, modifiedTime: file.modifiedTime, id: file.id } : null;
}

// ── Calamansi's own state: read with its revision, written only if nobody else wrote it since
let seenState = null;   // {id, rev, modifiedTime} of the state.json we last read or wrote
export async function loadRemoteState(root) {
  const dir = await meDir(root);
  const { file, twins } = await findFile(dir, 'state.json');
  if (!file) { seenState = null; return null; }
  for (const t of twins) trash(t.id).catch(() => {});
  ids[`file:${dir}/state.json`] = file.id; persistIds();
  let data = await readJsonFile(file);
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    // unreadable (cut off, garbage): merge in whatever can still be read, and move the damaged file aside instead of overwriting it
    let text = ''; try { text = decode(await downloadFile(file.id)); } catch {}
    data = salvageJSON(text);
    await gfetch(`${DRIVE}/files/${encodeURIComponent(file.id)}?fields=id`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: `state.damaged-${new Date().toISOString().replace(/[:.]/g, '-')}.json` }) }).catch(() => {});
    delete ids[`file:${dir}/state.json`]; persistIds(); lastWritten.delete(`${dir}/state.json`); seenState = null; stats.healed++;
    return data;
  }
  seenState = { id: file.id, rev: file.appProperties?.rev || '', modifiedTime: file.modifiedTime };
  if (file.appProperties?.h) lastWritten.set(`${dir}/state.json`, file.appProperties.h); else lastWritten.delete(`${dir}/state.json`);
  return data;
}
/** Has another device written state.json since we last read it? (one metadata request) */
export async function remoteStateMoved() {
  if (!seenState?.id) return false;
  try { const m = await fileMeta(seenState.id, 'id,modifiedTime,trashed,appProperties'); return !m || m.trashed ? true : (m.appProperties?.rev || '') !== seenState.rev; }
  catch (e) { if (e.status === 404) return true; throw e; }
}
export async function saveRemoteState(root, state, { force = false } = {}) {
  const dir = await meDir(root);
  // never read on this device, but there is one on Drive: read and merge it first, never write over it
  if (!force && (seenState?.id ? await remoteStateMoved() : !!(await findFile(dir, 'state.json')).file)) { const e = new GoogleError('Another device saved first.', { status: 409 }); e.conflict = true; throw e; }
  const rev = `${Date.now().toString(36)}.${Math.random().toString(36).slice(2, 7)}`;
  const r = await putJson(dir, 'state.json', state, { props: { rev }, fileId: seenState?.id || null, always: force });
  if (!r.skipped) seenState = { id: r.id, rev, modifiedTime: r.modifiedTime };
  return r;
}
export function seenStateRev() { return seenState?.rev || ''; }

// ── daily backups of state.json: hub/calamansi/backups/state-YYYY-MM-DD.json, the newest 14 kept
export async function backupDaily(root, state, dayKey) {
  const dir = await backupsDir(root);
  const name = `state-${dayKey}.json`, size = JSON.stringify(state).length;
  // today's copy is taken again when the data has grown a lot since (the first sync of day one was an empty 717 B: beta T5-07)
  const had = +ids[`backup:${name}`] || 0;
  if (had && (had === 1 || size < had * 1.5 + 4000)) return false;
  const existing = await list(dir, { extra: "name contains 'state-'" });
  const same = existing.find(f => f.name === name);
  if (same && !had) { ids[`backup:${name}`] = String(+same.size || 1); persistIds(); return backupDaily(root, state, dayKey); }
  if (same) await trash(same.id).catch(() => {});
  await putJson(dir, name, state);
  ids[`backup:${name}`] = String(size); persistIds();
  const old = existing.filter(f => f.name !== name).sort((a, b) => b.name.localeCompare(a.name)).slice(13);
  for (const f of old) trash(f.id).catch(() => {});
  return true;
}
/** A copy kept just before a risky step (migration, restore, replace): hub/calamansi/backups/state-YYYY-MM-DD-before-<what>.json. */
export async function backupBefore(root, state, what) {
  const dir = await backupsDir(root);
  const d = new Date(), p2 = (n) => String(n).padStart(2, '0');
  await putJson(dir, `state-${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}-before-${what}-${p2(d.getHours())}${p2(d.getMinutes())}.json`, state);
}
export async function listBackups(root) {
  const dir = await backupsDir(root, false); if (!dir) return [];
  return (await list(dir, { extra: "name contains 'state-'" })).sort((a, b) => b.name.localeCompare(a.name)).map(f => ({ id: f.id, name: f.name, date: f.name.slice(6, 16), size: +f.size || 0 }));
}
export async function readBackup(id) { return readJsonFile({ id }); }

/** A picture into photos/<kind>/ in Broom's own folder. → { id, name } */
export async function uploadPhoto(root, kind, name, blob, props = {}) {
  const dir = await childDir(await childDir(await meDir(root), 'photos'), kind), boundary = 'calamansi' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  const meta = { name, parents: [dir], mimeType: blob.type || 'image/jpeg', appProperties: { calamansi: kind, ...props } };
  const body = new Blob([`--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(meta)}\r\n--${boundary}\r\nContent-Type: ${meta.mimeType}\r\n\r\n`, blob, `\r\n--${boundary}--`]);
  const r = await gfetch(`${UPLOAD}/files?uploadType=multipart&fields=id,name`, { method: 'POST', headers: { 'Content-Type': `multipart/related; boundary=${boundary}` }, body }); stats.bytesUp += blob.size || 0; return r;
}
export async function photoBlob(id, type = 'image/jpeg') { return new Blob([await downloadFile(id)], { type }); }
/** To Drive's bin: it can be brought back for 30 days. */
export async function binPhoto(id) { await trash(id); }

// ════════════════════════════════════════ scan & repair the whole My Apps tree
/** Walk My Apps and report what's out of place: twin folders, twin files, stray old roots. Read-only. */
/** Check Calamansi's own Drive folder for duplicates. The folder is found by its tag (wherever Citrus has put it); only when nothing
 *  is tagged yet is the old `My Apps/hub/calamansi` path looked at. Twin files and twin sub-folders inside it can be fixed; two
 *  folders carrying the calamansi tag are only reported, because moving or merging app folders is Citrus's job. */
export async function scanDrive(root) {
  const report = { folders: 0, files: 0, twinFolders: [], twinFiles: [], strayRoots: [], tree: [], where: '' };
  const tagged = await taggedFolders(APP);
  let base = tagged[0]?.id || null;
  if (tagged.length > 1) report.twinFolders.push({ path: 'Broom folder (tagged more than once)', fixable: false, tagged: true, items: tagged.map(g => ({ id: g.id, createdTime: g.createdTime })) });
  report.where = base ? 'Broom folder (found by its tag)' : `${root}/hub/${APP}`;
  if (!base) base = await ensurePath(P(root).other(APP), { create: false });
  if (!base) return report;
  const walk = async (id, path, depth) => {
    const kids = await list(id, { all: true });
    const byName = new Map();
    for (const k of kids) { const key = `${k.mimeType === FOLDER ? 'd' : 'f'}:${k.name}`; (byName.get(key) || byName.set(key, []).get(key)).push(k); }
    for (const [key, group] of byName) {
      const isDir = key.startsWith('d:'); const name = key.slice(2);
      if (isDir) report.folders += group.length; else report.files += group.length;
      if (group.length > 1) (isDir ? report.twinFolders : report.twinFiles).push({ path: [...path, name].join('/'), fixable: true, items: group.map(g => ({ id: g.id, modifiedTime: g.modifiedTime, createdTime: g.createdTime, size: +g.size || 0 })) });
      if (depth < 3) report.tree.push(`${'  '.repeat(depth)}${isDir ? '▸' : '·'} ${name}${group.length > 1 ? ` ×${group.length}` : ''}`);
      if (isDir && depth < 3) for (const g of group) await walk(g.id, [...path, name], depth + 1);
    }
  };
  await walk(base, ['Broom'], 0);
  return report;
}

export async function repairDrive(report) {
  let moved = 0, trashed = 0;
  for (const t of report.twinFiles.filter(x => x.fixable)) {
    const keep = [...t.items].sort((a, b) => (b.modifiedTime || '').localeCompare(a.modifiedTime || ''))[0];
    for (const it of t.items) if (it.id !== keep.id) { await trash(it.id); trashed++; }
  }
  for (const t of report.twinFolders.filter(x => x.fixable)) {
    const keep = [...t.items].sort((a, b) => (a.createdTime || a.modifiedTime || '').localeCompare(b.createdTime || b.modifiedTime || ''))[0];
    for (const it of t.items) {
      if (it.id === keep.id) continue;
      for (const child of await list(it.id, { all: true })) {
        await gfetch(`${DRIVE}/files/${encodeURIComponent(child.id)}?addParents=${encodeURIComponent(keep.id)}&removeParents=${encodeURIComponent(it.id)}&fields=id`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: '{}' });
        moved++;
      }
      await trash(it.id); trashed++;
    }
  }
  ids = {}; persistIds(); verified.clear();   // folder ids may have changed
  return { moved, trashed };
}
