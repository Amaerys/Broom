// logoplay.js for broom: made by the logo task from one source. Do not edit it here; ask there for changes.
// Broom, the home: it sweeps along its own name with the dust in front of it, hops back, and the corner sparkles.
const SCENE = { below: 1.2, play({ m, E, an, pin, group, add, back, front, $, name, vb, box, night, press }) {
  const T = 2000, sweep = $('.sweep'), spark = $('.spark'), run = Math.min((name ? name.r : 240) - 6, box.r - 60), dust = ['#c79468', '#a9744f', '#d8ad86']; if (!sweep) return 1;
  const walk = group(sweep);
  if (night || press % 4 === 3) {   // evenings, and now and then: it flies
    pin(sweep, 0, 0); const P = [[0, 0, 0], [6, 10, 40], [run * .4, -6, 84], [run * .85, 8, 100], [run, 22, 170], [run * .7, 40, 262], [run * .3, 26, 285], [18, 8, 330], [0, 0, 360]];
    an(walk, P.map(([x, y], i) => ({ transform: `translate(${x}px,${y}px)`, offset: i / 8 })), T, 0, E.line); an(sweep, P.map(([, , a], i) => ({ transform: `rotate(${a}deg) scale(${i && i < 8 ? .72 : 1})`, offset: i / 8 })), T, 0, E.line);
    for (let i = 1; i < 14; i++) { const t = i / 15, s = t * 8, a = P[Math.floor(s)], b = P[Math.ceil(s)], f = s % 1, x = a[0] + (b[0] - a[0]) * f, y = a[1] + (b[1] - a[1]) * f, d = add(`<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${3 + i % 3 * 1.6}" fill="#f7bd3b"/>`, back); pin(d, x, y); d.style.opacity = 0; an(d, { opacity: [1, 0], transform: ['scale(1.2)', 'translateY(9px) scale(0)'] }, 520, t * T + 60, E.line, { fill: 'forwards' }); }
  } else {
    const steps = 4, fr = [{ transform: 'none', offset: 0 }], sw = [{ transform: 'none', offset: 0 }, { transform: 'rotate(18deg)', offset: .07 }];
    for (let i = 1; i <= steps; i++) { const o = .07 + i * .135; fr.push({ transform: `translateX(${(run * (i - .55) / steps).toFixed(1)}px)`, offset: +(o - .07).toFixed(3) }, { transform: `translateX(${(run * i / steps).toFixed(1)}px)`, offset: +o.toFixed(3) }); sw.push({ transform: 'rotate(-22deg)', offset: +(o - .035).toFixed(3) }, { transform: i < steps ? 'rotate(16deg)' : 'rotate(4deg)', offset: +(o + .02).toFixed(3) }); }
    fr.push({ transform: `translate(${(run * .5).toFixed(1)}px,-30px)`, offset: .76 }, { transform: 'none', offset: .9 }, { transform: 'none', offset: 1 }); sw.push({ transform: 'rotate(-26deg)', offset: .74 }, { transform: 'rotate(8deg)', offset: .92 }, { transform: 'none', offset: 1 });
    pin(sweep, 0, -40); an(walk, fr, T, 0, E.io); an(sweep, sw, T, 0, E.io);
    for (let i = 0; i < 12; i++) { const at = .1 + Math.floor(i / 3) * .135, x = run * (Math.floor(i / 3) + .55) / 4 + 24, d = add(`<circle cx="${x.toFixed(1)}" cy="${40 - i % 3 * 4}" r="${4.5 + i % 3 * 2}" fill="${dust[i % 3]}"/>`, front); pin(d, x, 40); d.style.opacity = 0; an(d, [{ transform: 'scale(.3)', opacity: 0 }, { transform: `translate(${14 + i % 3 * 9}px,${-6 - i % 3 * 9}px)`, opacity: 1, offset: .4 }, { transform: `translate(${34 + i % 3 * 14}px,${-10 - i % 3 * 12}px) scale(1.5)`, opacity: 0 }], 720, at * T + i % 3 * 40, E.out); }
  }
  if (spark) { pin(spark, 36, -28); an(spark, [{ transform: 'scale(0)', offset: 0 }, { transform: 'scale(0)', offset: .84 }, { transform: 'scale(1.9) rotate(50deg)', offset: .92 }, { transform: 'scale(1) rotate(90deg)', offset: 1 }], T + 200, 0, E.out); }
  return T + 200;
} };

// The moving logo and the way home. One drawing layer over the page: it takes no taps, moves nothing on the page and is gone when it ends.
// In the page: <button data-lp="logo"> round the logo's <svg>, <button data-lp="name"> round the app's name. See README.md.
const EASE = { out: 'cubic-bezier(.2,.8,.2,1)', in: 'cubic-bezier(.6,0,.9,.4)', io: 'cubic-bezier(.45,0,.4,1)', back: 'cubic-bezier(.3,1.5,.5,1)', line: 'linear' };
const NS = 'http://www.w3.org/2000/svg';
const COPY = ['fill', 'fill-opacity', 'stroke', 'stroke-width', 'stroke-opacity', 'stroke-linecap', 'stroke-linejoin', 'display', 'shape-rendering'];
let opt = {}, now = null, presses = 0;

const visible = (el) => { const r = el.getBoundingClientRect(); return r.width > 4 && r.height > 4 && r.bottom > 0 && r.right > 0 ? r : null; };
const markOf = (b) => [...b.querySelectorAll('svg')].find((s) => visible(s)) || null;
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches || (({ motion, effects }) => motion === 'off' || effects === 'off')(document.documentElement.dataset) || document.documentElement.classList.contains('nomotion') || !!opt.still?.();
const el = (name, at = {}) => { const e = document.createElementNS(NS, name); for (const [k, v] of Object.entries(at)) e.setAttribute(k, v); return e; };

/** A copy of the logo that keeps today's colours, whatever theme gave them. */
function copyOf(svg) {
  const g = el('g'); for (const c of svg.childNodes) if (c.nodeType === 1) g.append(c.cloneNode(true));
  const from = [...svg.querySelectorAll('*')], to = [...g.querySelectorAll('*')];
  from.forEach((f, i) => {
    const s = getComputedStyle(f), t = to[i].style, busy = f.getAnimations().length > 0;
    for (const p of COPY) t.setProperty(p, s.getPropertyValue(p));
    if (!busy) { t.opacity = s.opacity; t.strokeDasharray = s.strokeDasharray; }
    t.setProperty('animation', 'none', 'important'); t.setProperty('transition', 'none', 'important');
  });
  return g;
}

export function stopLogo() {
  if (!now) return; const n = now; now = null;
  clearTimeout(n.timer); for (const a of n.anims) { try { a.cancel(); } catch { /* gone */ } }
  n.stage.remove(); delete document.documentElement.dataset.lpOn;
}
/** Where the logo stands now; the layer goes with it. False when it is no longer there or something lies over it. */
function place(first) {
  if (!now) return false; const n = now;
  let b = n.button; if (!b.isConnected) b = n.button = [...document.querySelectorAll('[data-lp="logo"]')].find(visible) || b;
  const svg = b.isConnected && markOf(b), r = svg && svg.getBoundingClientRect(); if (!r) return false;
  const over = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); if (!first && !(over && b.contains(over))) return false;
  n.cam.setAttribute('transform', `translate(${r.left} ${r.top}) scale(${n.k}) translate(${-n.vb.x} ${-n.vb.y})`); return true;
}

/** While it plays: it follows the bar, and stops when the page is hidden, turned, or something opens over the logo. */
let watching = false;
function watch() {
  if (watching) return; watching = true; const check = () => { if (now && !place()) stopLogo(); };
  addEventListener('scroll', check, { passive: true, capture: true }); addEventListener('click', () => { if (now) requestAnimationFrame(check); }, true);
  addEventListener('resize', stopLogo); addEventListener('pagehide', stopLogo); document.addEventListener('visibilitychange', () => { if (document.hidden) stopLogo(); });
}
/** Plays the logo in this button from its start. A second press starts it again. */
export function playLogo(button = [...document.querySelectorAll('[data-lp="logo"]')].find(visible)) {
  watch(); stopLogo(); const svg = button && markOf(button); if (!svg || document.hidden || !svg.animate) return false;
  if (calm()) { svg.animate({ opacity: [1, 0.55, 1] }, { duration: 260 }); return true; }   // no movement: one short dim says that the press landed
  const r = svg.getBoundingClientRect(), v = svg.viewBox.baseVal, vb = v && v.width ? { x: v.x, y: v.y, w: v.width, h: v.height } : { x: 0, y: 0, w: r.width, h: r.height };
  const k = r.width / vb.w, W = document.documentElement.clientWidth, H = Math.min(innerHeight, Math.round(r.bottom + (SCENE.below ?? 2.4) * r.height));
  const stage = el('svg', { width: W, height: H, 'aria-hidden': 'true', focusable: 'false' });
  stage.style.cssText = `position:fixed;left:0;top:0;width:${W}px;height:${H}px;overflow:hidden;pointer-events:none;z-index:9999;margin:0;contain:strict;display:block`;
  const cam = el('g'), back = el('g'), m = copyOf(svg), front = el('g'); cam.append(back, m, front); stage.append(cam);
  document.documentElement.append(stage); document.documentElement.dataset.lpOn = '';
  const n = now = { button, stage, cam, k, vb, anims: [], timer: 0 }; place(true);
  const nameEl = [...document.querySelectorAll('[data-lp="name"]')].find(visible), nr = nameEl?.getBoundingClientRect();
  const X = (px) => (px - r.left) / k + vb.x, Y = (px) => (px - r.top) / k + vb.y, hour = new Date().getHours();
  const kit = {
    m, E: EASE, vb, k, press: presses++, hour, night: hour >= 18 || hour < 5,
    box: { l: X(0), t: Y(0), r: X(W), b: Y(H) }, name: nr ? { l: X(nr.left), r: X(nr.right), t: Y(nr.top), b: Y(nr.bottom) } : null,
    $: (s) => m.querySelector(s), $$: (s) => [...m.querySelectorAll(s)],
    /** One movement: one per element and property. at and ms in milliseconds. The easing is for each step between two frames, never for the whole, so an offset is a real moment. */
    an(e, frames, ms, at = 0, ease = EASE.io, more) { const f = Array.isArray(frames) ? frames.map((x) => ({ easing: ease, ...x })) : { easing: ease, ...frames }, a = e.animate(f, { duration: ms, delay: at, fill: 'both', ...more }); n.anims.push(a); return a; },
    pin(e, x, y) { e.style.transformBox = 'view-box'; e.style.transformOrigin = `${x}px ${y}px`; return e; },
    /** A group round these parts, in their place, so that they can move together. */
    group(...parts) { const g = el('g'); parts = parts.flat().filter(Boolean); parts[0].before(g); g.append(...parts); return g; },
    add(html, where = front) { const g = el('g'); g.innerHTML = html; where.append(g); return g; }, back, front,
    /** The logo comes closer and goes back. It stays inside the screen. */
    zoom(e, s, ms, inAt = 0.14, outAt = 0.84) {
      const cx = vb.x + vb.w / 2, cy = vb.y + vb.h / 2, dx = Math.max(0, X(3) - (cx - vb.w / 2 * s)), dy = Math.max(0, Y(3) - (cy - vb.h / 2 * s)), far = `translate(${dx}px,${dy}px) scale(${s})`;
      kit.pin(e, cx, cy); return kit.an(e, [{ transform: 'none', easing: EASE.out }, { transform: far, offset: inAt }, { transform: far, offset: outAt, easing: EASE.io }, { transform: 'none' }], ms, 0, EASE.line);
    },
  };
  let ms = 0; try { ms = SCENE.play(kit); } catch (err) { console.warn('logo', err); stopLogo(); return false; }   // a drawing that changed never costs the logo
  n.timer = setTimeout(stopLogo, ms + 20); return true;
}

// ---- a quick box on a page (keep: a selector for boxes that stand once on their page, never one that belongs to a card, a person or a question) ----
const typed = new Map(); let held = [], asked = 0;
const sign = (f) => [f.id, f.className, f.placeholder, f.getAttribute('aria-label')].join('|');
function holdTyped() {
  document.activeElement?.blur?.();   // a field that saves when you leave it saves now
  if (opt.keep) for (const [f, v] of typed) if (f.isConnected && f.value === v && v && f.getClientRects().length) held = [...held.filter((x) => x.s !== sign(f)), { s: sign(f), v }];
  typed.clear();
}
function giveBack() {
  if (held.length) for (const f of document.querySelectorAll(opt.keep)) { if (f.value || !f.getClientRects().length) continue; const i = held.findIndex((x) => x.s === sign(f)); if (i < 0) continue; f.value = held.splice(i, 1)[0].v; f.dispatchEvent(new Event('input', { bubbles: true })); }
}

function press(e) {
  const b = e.target.closest?.('[data-lp]');
  if (!b) { if (held.length) setTimeout(giveBack, 80); return; }
  if (b.dataset.lp === 'logo') { playLogo(b); return; }
  if (b.dataset.lp !== 'name') return;
  e.preventDefault(); if (now) stopLogo();
  if (opt.atHome?.()) { (opt.top || (() => scrollTo({ top: 0, behavior: calm() ? 'auto' : 'smooth' })))(); return; }
  const open = Date.now() - asked > 6000 && opt.unsaved?.(); if (open) { asked = Date.now(); e.stopImmediatePropagation(); opt.tell?.(open); return; }   // words that only live on this page: say so, a second press leaves
  holdTyped(); opt.home?.();
}
/** home: opens the app's home page. unsaved: a sentence when something typed here would be lost, shown by tell. atHome: true when it is open (then the name goes to its top). still: true when the app's own motion switch is off. */
export function startLogoPlay(o = {}) {
  const again = !!opt.home; opt = o; if (again) return;
  document.addEventListener('click', press, true);
  document.addEventListener('input', (e) => { if (e.isTrusted && opt.keep && e.target.matches?.(opt.keep)) typed.set(e.target, e.target.value); }, true);
  addEventListener('popstate', () => setTimeout(giveBack, 80));
}
