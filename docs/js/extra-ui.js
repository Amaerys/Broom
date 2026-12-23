// Two fields everything in Broom can carry: "only until" (temporary: it steps aside after that day) and "to check" (what is not sure yet).
import { h } from './util.js';
const field = (label, x) => h('div', { class: 'field' }, h('label', {}, label), x);
/** The two inputs, and what they hold now: { el, value() }. */
export function extraFields(x) {
  const until = h('input', { type: 'date', value: x?.until || '' }), check = h('input', { value: x?.check || '', maxlength: 160, placeholder: 'what is not sure yet' });
  return { el: h('div', { class: 'grid2' }, field('Only until (temporary)', until), field('To check', check)), value: () => ({ until: until.value, check: check.value.trim() }) };
}
const isKey = (v) => /^\d{4}-\d\d-\d\d$/.test(v || '');
/** For the functions that rebuild a record from the fields they know. */
export const keepExtra = (x) => ({ ...(isKey(x.until) ? { until: x.until } : {}), ...(String(x.check || '').trim() ? { check: String(x.check).trim().slice(0, 160) } : {}), ...(x.src ? { src: String(x.src).slice(0, 20) } : {}) });
