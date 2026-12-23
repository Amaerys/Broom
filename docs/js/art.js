// Every picture in Broom comes from here: the family's seventies print (seventies.js, one shared source, never edited here) and the few
// things only a home has, drawn the same way: flat shapes, no outlines, two to four inks, box 48 × 48.
// An icon saved with a chore, a supply or a bill stays as it was saved (an old emoji or a key such as 'washer'); it is only shown as its drawing.
import { PRINT, printSvg, keyOf } from './seventies.js';
import { h } from './util.js';

Object.assign(PRINT, {
  ac: 'W:M6 9H42Q45 9 45 12V24Q45 27 42 27H6Q3 27 3 24V12Q3 9 6 9Z|S:M3 20.5H45V24Q45 27 42 27H6Q3 27 3 24Z|T:M35 13H40.5V16.5H35Z|L3:M12 33Q9 37 12 41|T3:M24 33Q21 38 24 43|L3:M36 33Q33 37 36 41',
  heater: 'R:M14 4H34Q39 4 39 9V33Q39 38 34 38H14Q9 38 9 33V9Q9 4 14 4Z|O:M9 12H39V18H9Z|W:M18.5 27A5.5 5.5 0 1 0 29.5 27A5.5 5.5 0 1 0 18.5 27Z|P2.4:M24 27L27 24.2|T3:M17 38V45|P3:M31 38V45',
  washer: 'W:M9 4H39Q42 4 42 7V41Q42 44 39 44H9Q6 44 6 41V7Q6 4 9 4Z|S:M6 13V7Q6 4 9 4H39Q42 4 42 7V13Z|O:M12 28A12 12 0 1 0 36 28A12 12 0 1 0 12 28Z|L:M15 28A9 9 0 1 0 33 28A9 9 0 1 0 15 28Z|T:M15.3 30Q20 26 24 30T32.7 30A9 9 0 0 1 15.3 30Z|R:M33 8.5A2 2 0 1 0 37 8.5A2 2 0 1 0 33 8.5Z',
  smoke: 'W:M5 17H43L40 26Q39 29 36 29H12Q9 29 8 26Z|S:M8 10H40Q43 10 43 13V17H5V13Q5 10 8 10Z|R:M21.5 22.5A2.5 2.5 0 1 0 26.5 22.5A2.5 2.5 0 1 0 21.5 22.5Z|O3:M14 34.5Q16.5 38.5 14 42.5|Y3:M24 34.5Q26.5 38.5 24 42.5|O3:M34 34.5Q36.5 38.5 34 42.5',
  tap: 'L:M6 14H22V8H28V14H31Q42 14 42 25V29H34V26Q34 23 31 23H6Z|T:M18 3H32Q34 3 34 5V6Q34 8 32 8H18Q16 8 16 6V5Q16 3 18 3Z|D:M3 10H8V27H3Z|T:M38 33C41 37 43 39 43 41.5A5 5 0 0 1 33 41.5C33 39 35 37 38 33Z',
  sofa: 'R:M9 12Q9 8 13 8H35Q39 8 39 12V26H9Z|P:M3 22Q3 18 7 18Q11 18 11 22V29H37V22Q37 18 41 18Q45 18 45 22V36Q45 38 43 38H5Q3 38 3 36Z|O:M11 25H23V32H11ZM25 25H37V32H25Z|N:M8 38H13V42H8ZM35 38H40V42H35Z',
  door: 'K:M11 4H37Q39 4 39 6V44H9V6Q9 4 11 4Z|O:M14 9H34V23H14Z|B:M14 29H34V39H14Z|Y:M29.5 26A2.3 2.3 0 1 0 34.1 26A2.3 2.3 0 1 0 29.5 26Z',
  toilet: 'W:M10 4H26Q28 4 28 6V20H8V6Q8 4 10 4Z|S:M8 22H42Q41 33 30 35V44H14V34Q8 31 8 22Z|W:M8 18H43V23H8Z|T:M12 8H18V11H12Z',
  socket: 'W:M8 5H40Q43 5 43 8V40Q43 43 40 43H8Q5 43 5 40V8Q5 5 8 5Z|S:M12.5 24A11.5 11.5 0 1 0 35.5 24A11.5 11.5 0 1 0 12.5 24Z|N:M18 22.5H21V28H18ZM27 22.5H30V28H27ZM22.5 15.5H25.5V19.5H22.5Z',
  panel: 'S:M9 3H39Q42 3 42 6V42Q42 45 39 45H9Q6 45 6 42V6Q6 3 9 3Z|W:M11 10H37V38H11Z|N:M14 14H19V34H14ZM21.5 14H26.5V34H21.5ZM29 14H34V34H29Z|G:M15 15.5H18V22H15ZM22.5 15.5H25.5V22H22.5Z|R:M30 26H33V32.5H30Z',
  extinguisher: 'R:M14 16Q14 12 18 12H28Q32 12 32 16V42Q32 45 29 45H17Q14 45 14 42Z|W:M14 24H32V33H14Z|N:M19 5H27V12H19Z|N3:M27 7Q38 7 38 18V25|N3:M14 7H21',
  window: 'L:M7 5H41V39H7Z|Y:M28 15A5 5 0 1 0 38 15A5 5 0 1 0 28 15Z|W:M7 5H41V8.5H7ZM7 5H10.5V39H7ZM37.5 5H41V39H37.5ZM22.2 5H25.8V39H22.2ZM7 20.2H41V23.8H7Z|K:M4 39H44V44H4Z',
  tank: 'T:M9 10H39V36Q39 41 24 41Q9 41 9 36Z|L:M9 10Q9 5 24 5Q39 5 39 10Q39 15 24 15Q9 15 9 10Z|D:M9 20H39V23H9ZM9 29H39V32H9Z|N:M12 39.5H17V45H12ZM31 39.5H36V45H31Z',
  stove: 'W:M6 8H42V44H6Z|S:M6 8H42V16.5H6Z|N:M11 22H37V38H11Z|O:M14 25H34V35H14Z|R:M11 10.5H14V13.5H11ZM18 10.5H21V13.5H18ZM27 10.5H30V13.5H27ZM34 10.5H37V13.5H34Z|P:M9 4H20V8H9ZM28 4H39V8H28Z',
  hood: 'W:M18 3H30V18H18Z|S:M18 18H30L43 30H5Z|K:M5 30H43V36H5Z|Y:M12 31.8H17V34.2H12ZM31 31.8H36V34.2H31Z|L3:M16 40V44|T3:M24 40V45|L3:M32 40V44',
  gasbottle: 'O:M12 18Q12 13 17 13H31Q36 13 36 18V38Q36 43 31 43H17Q12 43 12 38Z|K:M12 26H36V32H12Z|N:M20 6H28V13H20Z|N:M15 4H33V7H15Z|B:M15 43H33V46H15Z',
  mop: 'K3:M34 3L20 29|T:M12 28L26 34L24 45Q14 46 6 40Z|L3:M14 32L9 41|L3:M19 34L16 44|L:M36 32Q43 32 43 38Q43 44 36 44Q30 44 30 38Q30 32 36 32Z',
  dishes: 'L:M4 20A14 14 0 1 0 32 20A14 14 0 1 0 4 20Z|W:M9 20A9 9 0 1 0 27 20A9 9 0 1 0 9 20Z|O:M26 22H42V34Q42 40 36 40H32Q26 40 26 34Z|O3:M42 26Q46 27 45 31Q44 34 41 34|D:M4 41H44V45H4Z',
  desk: 'K:M3 20H45V26H3Z|B:M6 26H11V44H6ZM37 26H42V44H37Z|T:M14 5H33V17H14Z|L:M16.5 7.5H30.5V14.5H16.5Z|N:M22 17H25V20H22Z|R:M36 13H41V20H36Z',
  dust: 'S:M6 38Q4 30 12 29Q14 20 23 23Q31 17 35 26Q44 27 42 37Q41 41 36 41H11Q7 41 6 38Z|H:M15 36Q14 31 19 31Q23 27 27 32Q32 32 31 37Q30 39 27 39H18Q15 39 15 36Z|N:M20 34.5A1.4 1.4 0 1 0 22.8 34.5A1.4 1.4 0 1 0 20 34.5ZM25.5 34.5A1.4 1.4 0 1 0 28.3 34.5A1.4 1.4 0 1 0 25.5 34.5Z|S:M8 14A2.6 2.6 0 1 0 13.2 14A2.6 2.6 0 1 0 8 14ZM30 10A2 2 0 1 0 34 10A2 2 0 1 0 30 10Z',
});
/** The key of the drawing for a saved icon: a key as it is, an emoji through the shared list, '' when nothing stands for it. */
export const artKey = (icon) => { const s = String(icon || '').trim(); return Object.hasOwn(PRINT, s) ? s : keyOf(s); };
export const isKey = (s) => typeof s === 'string' && Object.hasOwn(PRINT, s);
/** A picture as an element. Beside words it is silent for a screen reader; alone it needs a `label`. */
export function pic(icon, size = 26, { label = '', cls = '', usual = 'dot' } = {}) {
  const el = h('span', { class: `pic${cls ? ` ${cls}` : ''}` }); el.innerHTML = printSvg(artKey(icon) || usual, { size, label }); return el;
}
export const art = (icon, size = 24) => printSvg(artKey(icon) || 'dot', { size });

/** What to choose from for a chore, a supply, a bill or a device. */
export const PICKS = {
  chore: ['broom', 'mop', 'basket', 'washer', 'bed', 'shirt', 'bin', 'dishes', 'sponge', 'shower', 'toilet', 'fridge', 'stove', 'window', 'dust', 'sofa', 'desk', 'plant', 'cart', 'wrench', 'cat', 'home', 'candle', 'star'],
  supply: ['bottle', 'bubbles', 'sponge', 'bin', 'paper', 'tissue', 'drop', 'gasbottle', 'battery', 'bulb', 'basket', 'flower', 'pill', 'tooth', 'coffee', 'box'],
  bill: ['receipt', 'home', 'bulb', 'tap', 'wifi', 'mobile', 'film', 'music', 'game', 'dumbbell', 'gasbottle', 'id', 'graduate', 'stethoscope', 'heart', 'shield', 'car', 'card'],
  thing: ['ac', 'heater', 'washer', 'fridge', 'stove', 'hood', 'smoke', 'extinguisher', 'gasbottle', 'panel', 'socket', 'tap', 'shower', 'toilet', 'tank', 'wifi', 'tv', 'computer', 'sofa', 'bed', 'door', 'key', 'bulb', 'toolbox', 'suitcase', 'box', 'folder', 'camera'],
};
/** A row of drawings to pick from. `value()` is the picked key (or the icon it had). */
export function iconPicker(kind, icon) {
  let cur = icon || PICKS[kind][0]; const list = PICKS[kind], k0 = artKey(cur);
  const box = h('div', { class: 'ic-pick no-swipe', role: 'radiogroup', 'aria-label': 'Picture' });
  const draw = () => box.replaceChildren(...[...(k0 && !list.includes(k0) ? [k0] : []), ...list].map(k => { const on = artKey(cur) === k; const b = h('button', { type: 'button', class: on ? 'on' : '', role: 'radio', 'aria-checked': String(on), 'aria-label': k, onClick: () => { cur = k === k0 && icon ? icon : k; const x = box.scrollLeft; draw(); box.scrollLeft = x; } }); b.innerHTML = printSvg(k, { size: 28 }); return b; }));
  draw(); return { el: box, value: () => cur };
}
/** Words without a sign in them: a title from another app, a line for a message or the calendar. Letters, digits and ordinary marks stay. */
export const plain = (s) => String(s ?? '').replace(/[\p{Extended_Pictographic}\u{1F1E6}-\u{1F1FF}\u{1F3FB}-\u{1F3FF}\uFE0F\u200D\u20E3]/gu, '').replace(/\s{2,}/g, ' ').trim();
