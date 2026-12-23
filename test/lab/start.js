// The lab's start (docs/lab.html): a made-up home in, the app up, then what a finger would do, for a picture.
const o = window.LAB, put = (k, v) => localStorage.setItem(k, typeof v === 'string' ? v : JSON.stringify(v));
if (o.ui) put('calamansi.ui', { ui: o.ui });
if (o.seed) { const L = await import('./seed.js'), now = new Date(); put('calamansi.state.v1', L.seed(o.seed, now)); put('calamansi.shifts', L.shifts(now)); }
if (o.view) location.hash = '#' + o.view;
await import('../../docs/js/app.js');
// do=text:Arrange this|click:.fold-btn|hold:.room|type:#x=words|scroll:600|wait:300
if (o.do) { const pause = (ms) => new Promise(r => setTimeout(r, ms)), seen = (el) => el.getClientRects().length > 0; await pause(900);
  for (const step of o.do.split('|')) { const [, act, arg] = /^(\w+):(.*)$/s.exec(step) || []; if (!act) continue; const all = act === 'text' ? [...document.querySelectorAll('button, a, summary, [role=button]')].filter(e => (e.textContent + (e.getAttribute('aria-label') || '')).includes(arg)) : ['click', 'hold'].includes(act) ? [...document.querySelectorAll(arg)] : [], top = [...document.querySelectorAll('.sheet-bg')].pop(), el = all.filter(seen).find(e => !top || top.contains(e)) || all.filter(seen)[0];
    if (act === 'wait') await pause(+arg); else if (act === 'type') { const [sel, words] = arg.split('='); const i = document.querySelector(sel); if (i) { i.value = words; i.dispatchEvent(new Event('input', { bubbles: true })); i.dispatchEvent(new Event('change', { bubbles: true })); } } else if (act === 'scroll') { (top?.querySelector('.sheet') || window).scrollTo(0, +arg); } else if (!el) o.say(`✗ nothing for ${step}`); else if (act === 'hold') el.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true })); else el.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true })); await pause(350); } }
