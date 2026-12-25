// Broom service worker: the app starts from this device, at once and whole. A release is fetched in the background, checked file by
// file against the list below, and takes over only when all of it is here: a start never mixes two releases (in the minute after a deploy
// Cloudflare may still answer with old files beside new ones; before that could give an empty screen).
const CACHE = 'calamansi-8db8733bfe';
const FONTS = 'calamansi-fonts-v1';   // kept across releases: font files are immutable, no need to fetch them again
const FONT_CSS = 'https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@500;600;700;800&family=Unbounded:wght@600;700;800&family=Manrope:wght@500;600;700;800&family=Pixelify+Sans:wght@500;700&family=Source+Sans+3:wght@400;600;700&family=JetBrains+Mono:wght@500&display=swap';   // the same address as in index.html, or the headings have no font offline
// Every file of the app and the start of its SHA-256 (scripts-bump.sh writes this line). The page is ./ and never index.html: Cloudflare
// answers /index.html with a redirect (308) to /, and a cached redirect cannot open the app offline. It has no sum, because a proxy may add to it; it must carry the release's name instead.
const FILES = { './': 'has:content="8db8733bfe"', './css/app.css': '53163dd32f1f1ec8', './js/app.js': 'c5d5fd6993f3a4c2', './js/art.js': '336b3f517b12138c', './js/backup-check.js': '49a62a249bc2e718', './js/chores-cal.js': '443d0c22c3c0094f', './js/chores.js': '58c700793aaafbc0', './js/coming.js': 'ce4bb370c73a9f83', './js/costs.js': 'e98a4e831f7e1d81', './js/custom.js': 'a74fc8ecb6b642ef', './js/day.js': '669af46c94956a8e', './js/extra-ui.js': '0464f6729429a48a', './js/feedback.js': '667c025658a58148', './js/flat-art.js': '4ee1b5304dfc23d2', './js/flat-ui.js': '2e88061f742bff90', './js/fold.js': '086532ccc9ca3d3b', './js/google.js': 'cfbf68c56d23ff6e', './js/hint.js': 'aa12c75c2f924fc2', './js/hold.js': '12343ecc5089ff3a', './js/home-ui.js': '96c52a3173a884b9', './js/house.js': 'a39d25139006f864', './js/hub.js': '0eab4ba6984ef36d', './js/inbox.js': '48fb4cfe6fe34e08', './js/keep.js': 'dfd0968e2e7b978c', './js/life-ui.js': '4c3fbf270fc7a003', './js/life.js': '513cf0c0a8ee8c76', './js/lists-ui.js': 'ed8a7f5bfd8cadd3', './js/lists.js': '9d57e76c15f82fda', './js/logoplay.js': 'a633602a196124c8', './js/memory-ui.js': '45002bc061db39e9', './js/memory.js': '3c9c7e333ffc7d3d', './js/menu.js': '783c7e77cc46098a', './js/migrate.js': '5f4339bf9bd0a0f8', './js/money-ui.js': '61145c61d1f77cb2', './js/onebox-ui.js': '41a762b8bc74af97', './js/onebox.js': '3ffb20a5468dc9e9', './js/others.js': '31df7e29354b2f18', './js/photos.js': 'a5f4cef506338c54', './js/quiet.js': '25d0aa0385c4a6a0', './js/rescue-ui.js': '8d08ae81b89ecaa3', './js/rescue.js': 'db3e304cedc01d80', './js/rooms.js': '9127592a9a3f0f10', './js/roster.js': 'b80abdebfbc78fe2', './js/seventies.js': '3e47fb4b7f347ca2', './js/store-alerts.js': '5f0414d2eada3079', './js/store.js': '736aa8ebbeb0728e', './js/syncsign.js': 'a80be6493abc0e82', './js/take-ui.js': '845f85f2e45fd61f', './js/take.js': 'a334f9a9750240d6', './js/today-ui.js': 'c4bc52ce664ee6ed', './js/trouble.js': 'eb52107a6a3c70a4', './js/turn.js': '62ac75caaf7443a8', './js/typing.js': 'fca2cc5729bd3552', './js/updates.js': 'b1208d10664c7d55', './js/util.js': '2443897c6e5db2a6', './icons/icon-192.png': 'a85299d98ba90b10', './icons/icon-512-maskable.png': 'fa5b193e8df48f61', './icons/icon-512.png': '881533b75d23469f', './icons/icon-dark.svg': 'deec182778a8c3c8', './icons/icon.svg': '90cc458de2041a66', './manifest.webmanifest': 'e642747ef136bb32' };
const TRIES = 6, PAUSE = 1500;
const here = new URL('./', self.location.href), keyOf = (url) => './' + new URL(url, here).pathname.slice(here.pathname.length);
const isApp = (u) => /^\.\/(index\.html)?$/.test(keyOf(u.href));
const isFont = (u) => u.hostname === 'fonts.googleapis.com' || u.hostname === 'fonts.gstatic.com';
const sum = async (buf) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', buf))].map(b => b.toString(16).padStart(2, '0')).join('').slice(0, 16);
// a sum, or 'has:…': words that must be in it (the page carries its release in a meta line)
const right = async (res, want) => !want || (want.startsWith('has:') ? (await res.clone().text()).includes(want.slice(4)) : (await sum(await res.clone().arrayBuffer())) === want);

/** One file of this release: from an older cache when it did not change, else from the network, again and again until it is the right one. */
async function get(url, want, old) {
  if (want) for (const c of old) { const r = await c.match(url); if (r && await right(r, want)) return r; }
  for (let i = 0; ; i++) {
    try { const r = await fetch(url, { cache: 'no-cache' }); if (r.ok && !r.redirected && await right(r, want)) return r; } catch {}
    if (i + 1 >= TRIES) throw new Error(`This release is not complete yet: ${url}`);
    await new Promise(res => setTimeout(res, PAUSE * (i + 1)));
  }
}
self.addEventListener('install', e => {
  e.waitUntil((async () => {
    const names = (await caches.keys()).filter(k => k.startsWith('calamansi-') && k !== FONTS && k !== CACHE), old = await Promise.all(names.map(k => caches.open(k)));
    const all = await Promise.all(Object.entries(FILES).map(async ([url, want]) => [url, await get(url, want, old)]));   // one that is missing: the install fails, the old release stays, and the next start tries again
    const c = await caches.open(CACHE); for (const [url, r] of all) await c.put(url, r);
    await cacheFonts();
  })());
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('calamansi-') && k !== CACHE && k !== FONTS).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
// The open page says when: it has finished starting and nothing is being typed (updates.js).
self.addEventListener('message', e => { if (e.data === 'go') self.skipWaiting(); });

// Fonts: fetch the stylesheet (Google returns the right formats for this browser), cache it, and precache the latin
// font files it names; other subsets are cached the first time a page needs them. Best effort: never fails the install.
async function cacheFonts() {
  try {
    const c = await caches.open(FONTS), res = await fetch(FONT_CSS, { mode: 'cors', credentials: 'omit' }); if (!res.ok) return;
    await c.put(FONT_CSS, res.clone()); const css = await res.text(), urls = [];
    for (const m of css.matchAll(/\/\*\s*([\w-]+)\s*\*\/\s*@font-face\s*{[^}]*?url\(([^)]+)\)/g)) if (m[1] === 'latin') urls.push(m[2].replace(/['"]/g, ''));
    if (!urls.length) for (const m of css.matchAll(/url\(([^)]+)\)/g)) urls.push(m[1].replace(/['"]/g, ''));   // no subset comments: take all
    await Promise.all([...new Set(urls)].map(async u => { if (!(await c.match(u))) { const r = await fetch(u, { mode: 'cors', credentials: 'omit' }); if (r.ok) await c.put(u, r); } }));
  } catch { /* offline at install time: fonts get cached on first online use instead */ }
}
// Fonts: cache first (they never change at a given URL); the stylesheet is refreshed in the background so a new font version arrives next time.
async function fontResponse(req) {
  const c = await caches.open(FONTS), hit = await c.match(req, { ignoreVary: true });
  const fromNet = () => fetch(req).then(r => { if (r.ok || r.type === 'opaque') c.put(req, r.clone()); return r; });
  if (hit) { if (new URL(req.url).hostname === 'fonts.googleapis.com') fromNet().catch(() => {}); return hit; }
  return fromNet().catch(() => Response.error());
}
// The app itself: this release's files from this device; the network only when one is gone. Whatever the address says (?do=…), the page is
// asked for without its query.
async function shellResponse(key) {
  const c = await caches.open(CACHE), hit = await c.match(key); if (hit) return hit;
  try { const r = await fetch(new Request(key)); if (r.ok && !r.redirected && await right(r, FILES[key])) await c.put(key, r.clone()); return r; } catch { return Response.error(); }
}
self.addEventListener('fetch', e => {
  const req = e.request, url = new URL(req.url); if (req.method !== 'GET') return;
  if (isFont(url)) return e.respondWith(fontResponse(req));
  if (url.origin !== location.origin) return;   // Google APIs, sign-in: straight to the network
  const key = req.mode === 'navigate' && isApp(url) ? './' : keyOf(req.url); if (key in FILES) e.respondWith(shellResponse(key));
});
