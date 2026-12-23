// Shared money in the flat. Pure (no DOM). Broom keeps the sums; it never pays, asks or sends anything itself.
// A cost: { id, title, icon, date, amount, paidBy, who: [ids], exact: {id: SAR} | null, kind: 'cost' | 'settle', to, bill, supply, note, check, until, src, at }.
// Everything is counted in halalas, so nothing is lost in rounding: the odd halala goes to a different person each time (by the cost's id).
// The words are neutral on purpose: who gets how much back, never who does less.
import { keyOf, fromKey, uid, fmtDate } from './util.js';
import { keepExtra } from './extra-ui.js';
import { people, ME } from './house.js';

const txt = (v, n) => String(v ?? '').trim().slice(0, n), isKey = (v) => /^\d{4}-\d\d-\d\d$/.test(v || '');
/** "11,5", "١١٫٥" and 11.5 → 1150 halalas; 0 when it is no amount. */
export const hal = (v) => {
  let t = String(v ?? '').replace(/[٠-٩]/g, c => String(c.charCodeAt(0) - 0x660)).replace(/٫/g, '.').replace(/٬/g, '').replace(/[^\d.,]/g, '');
  // "1,250" is a thousand, "11,5" eleven and a half; with both signs the last one is the decimal point
  if (t.includes(',') && t.includes('.')) t = t.lastIndexOf('.') > t.lastIndexOf(',') ? t.replace(/,/g, '') : t.replace(/\./g, '').replace(',', '.'); else if (/^\d{1,3}(,\d{3})+$/.test(t)) t = t.replace(/,/g, ''); else t = t.replace(',', '.');
  const n = +t; return Number.isFinite(n) && n > 0 ? Math.round(Math.min(n, 1e7) * 100) : 0;
};
export const sar = (h) => { const a = Math.abs(h); return `${Math.floor(a / 100).toLocaleString('en-US')}${a % 100 ? `.${String(a % 100).padStart(2, '0')}` : ''}`; };
const cents = (x) => Math.round((+x.amount || 0) * 100);

// ───────────────────────── names, those who moved out too
const past = (s) => { const l = s?.settings?.house?.past; return Array.isArray(l) ? l.filter(p => p && typeof p.id === 'string' && typeof p.name === 'string') : []; };
export const name = (s, id) => id === ME ? 'You' : people(s).find(p => p.id === id)?.name || past(s).find(p => p.id === id)?.name || 'Someone';
export const here = (s, id) => id === ME || people(s).some(p => p.id === id);

// ───────────────────────── saving
const cleanWho = (l) => Array.isArray(l) ? [...new Set(l.filter(x => typeof x === 'string' && x).map(x => x.slice(0, 20)))].slice(0, 9) : [];
export function saveCost(s, x) {
  const amount = hal(x.amount) / 100, kind = x.kind === 'settle' ? 'settle' : 'cost', paidBy = txt(x.paidBy, 20) || ME; if (!amount) return s;
  let who = cleanWho(x.who); if (kind === 'settle' ? !x.to || x.to === paidBy : !who.length) return s;
  let exact = null; if (kind === 'cost' && x.exact && typeof x.exact === 'object') { const e = Object.fromEntries(who.map(id => [id, hal(x.exact[id])])); if (Object.values(e).reduce((a, b) => a + b, 0) === Math.round(amount * 100)) { exact = Object.fromEntries(Object.entries(e).map(([id, h]) => [id, h / 100])); who = who.filter(id => e[id]); } }
  const id = txt(x.id, 60) || 'k' + uid(), rec = { id, title: txt(x.title, 60) || (kind === 'settle' ? 'Paid back' : 'Shared cost'), icon: txt(x.icon, 16) || (kind === 'settle' ? 'handshake' : 'coins'), date: isKey(x.date) ? x.date : keyOf(new Date()), amount, paidBy, who: kind === 'settle' ? [] : who, exact, kind, to: kind === 'settle' ? txt(x.to, 20) : '',
    ...(x.bill ? { bill: txt(x.bill, 40) } : {}), ...(x.supply ? { supply: txt(x.supply, 40) } : {}), note: txt(x.note, 200), ...keepExtra(x), at: Date.now() };
  return { ...s, costs: { ...(s.costs || {}), [id]: rec } };
}
export function removeCost(s, id) { const costs = { ...(s.costs || {}) }; delete costs[id]; return { ...s, costs, deleted: { ...(s.deleted || {}), [`cost:${id}`]: Date.now() } }; }
export const costList = (s) => Object.values(s.costs || {}).sort((a, b) => b.date.localeCompare(a.date) || (b.at || 0) - (a.at || 0));

// ───────────────────────── the sums
/** What each one carries of a cost, in halalas: always adds up to the amount. */
export function shares(x) {
  const total = cents(x), who = x.who || []; if (!who.length) return {};
  if (x.exact) return Object.fromEntries(who.map(id => [id, Math.round((+x.exact[id] || 0) * 100)]));
  const base = Math.floor(total / who.length), odd = total - base * who.length, start = [...String(x.id)].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7) % who.length;
  return Object.fromEntries(who.map((id, i) => [id, base + ((i - start + who.length) % who.length < odd ? 1 : 0)]));
}
/** id → halalas: above zero gets money back, below zero gives some. Adds up to zero. */
export function balance(s) {
  const b = {}, add = (id, h) => { b[id] = (b[id] || 0) + h; };
  for (const x of Object.values(s.costs || {})) { if (x.kind === 'settle') { add(x.paidBy, cents(x)); add(x.to, -cents(x)); } else { add(x.paidBy, cents(x)); for (const [id, h] of Object.entries(shares(x))) add(id, -h); } }
  return b;
}
/** The fewest payments that make everybody even: [{from, to, h}]. Yours first. */
export function transfers(s) {
  const b = Object.entries(balance(s)).filter(([, h]) => h), give = b.filter(x => x[1] < 0).map(([id, h]) => [id, -h]).sort((x, y) => y[1] - x[1] || x[0].localeCompare(y[0])), get = b.filter(x => x[1] > 0).map(x => [...x]).sort((x, y) => y[1] - x[1] || x[0].localeCompare(y[0])), out = [];
  for (const g of give) { const same = get.find(t => t[1] === g[1]); if (same) { out.push({ from: g[0], to: same[0], h: g[1] }); same[1] = g[1] = 0; } }   // two that match go first: one payment instead of two
  for (const g of give) for (const t of get) { const h = Math.min(g[1], t[1]); if (h > 0) { out.push({ from: g[0], to: t[0], h }); g[1] -= h; t[1] -= h; } }
  const mine = (x) => x.from === ME || x.to === ME ? 0 : 1; return out.sort((x, y) => mine(x) - mine(y) || y.h - x.h);
}
export const settle = (s, { from, to, h }, date = keyOf(new Date())) => saveCost(s, { kind: 'settle', paidBy: from, to, amount: h / 100, date });
/** "Bo gives you 30 SAR" */
export const transferText = (s, t) => t.to === ME ? `${name(s, t.from)} gives you ${sar(t.h)} SAR` : t.from === ME ? `You give ${name(s, t.to)} ${sar(t.h)} SAR` : `${name(s, t.from)} gives ${name(s, t.to)} ${sar(t.h)} SAR`;
/** What the flat spent together from a day on, and your part of it. */
export function spentSince(s, from, to = '9999') { const l = costList(s).filter(x => x.kind !== 'settle' && x.date >= from && x.date <= to); return { n: l.length, all: l.reduce((a, x) => a + cents(x), 0), mine: l.reduce((a, x) => a + (shares(x)[ME] || 0), 0), list: l }; }
export const monthStart = (now = new Date()) => keyOf(new Date(now.getFullYear(), now.getMonth(), 1));

// ───────────────────────── a message for the flat's group (you send it)
const AR = { me: 'أنا' }, dm = (k) => fmtDate(fromKey(k)).slice(0, 5);
const people2 = (s, ids, lang) => ids.map(id => id === ME ? (lang === 'ar' ? AR.me : 'me') : name(s, id));
/** One cost: "I paid 45 SAR for the gas cylinder. That is 11.25 each (me, Bo, Cy, Di)." */
export function costText(s, x, lang = 'en') {
  const sh = Object.entries(shares(x)), even = sh.every(([, h]) => Math.abs(h - sh[0][1]) <= 1), a = sar(cents(x)), each = sar(Math.max(...sh.map(([, h]) => h))), who = x.paidBy === ME ? null : name(s, x.paidBy), names = people2(s, sh.map(([id]) => id), lang);
  if (lang === 'ar') return `${who ? `${x.title} (${dm(x.date)}): ${a} ريال، مدفوع من ${who}` : `دفعت ${a} ريال: ${x.title} (${dm(x.date)})`}.\n${even ? `على كل واحد ${each} ريال: ${names.join('، ')}.` : sh.map(([id, h], i) => `${names[i]}: ${sar(h)} ريال`).join('\n')}`;
  return `${who ? `${who} paid` : 'I paid'} ${a} SAR for ${x.title} (${dm(x.date)}).\n${even ? `That is ${each} each: ${names.join(', ')}.` : sh.map(([id, h], i) => `${names[i]}: ${sar(h)} SAR`).join('\n')}`;
}
/** Where everybody stands: one line per payment that would make it even. */
export function standText(s, lang = 'en') {
  const t = transfers(s); if (!t.length) return lang === 'ar' ? 'حساب الشقة متعادل، ما على أحد شيء.' : 'The flat is even. Nobody owes anything.';
  if (lang === 'ar') return ['حساب الشقة:', ...t.map(x => x.to === ME ? `• من ${name(s, x.from)} إليّ: ${sar(x.h)} ريال` : x.from === ME ? `• مني إلى ${name(s, x.to)}: ${sar(x.h)} ريال` : `• من ${name(s, x.from)} إلى ${name(s, x.to)}: ${sar(x.h)} ريال`)].join('\n');
  return ['The flat’s sums, to make it even:', ...t.map(x => x.to === ME ? `• ${name(s, x.from)} to me: ${sar(x.h)} SAR` : x.from === ME ? `• me to ${name(s, x.to)}: ${sar(x.h)} SAR` : `• ${name(s, x.from)} to ${name(s, x.to)}: ${sar(x.h)} SAR`)].join('\n');
}
/** Everything since a day, then where everybody stands. */
export function listText(s, from, lang = 'en') {
  const { list, all } = spentSince(s, from); if (!list.length) return standText(s, lang); const rows = [...list].reverse().map(x => `• ${dm(x.date)} ${x.title}: ${sar(cents(x))} (${x.paidBy === ME ? (lang === 'ar' ? AR.me : 'me') : name(s, x.paidBy)})`);
  return [lang === 'ar' ? `مصاريف الشقة من ${dm(from)}: ${sar(all)} ريال` : `Flat costs since ${dm(from)}: ${sar(all)} SAR`, ...rows, '', standText(s, lang)].join('\n');
}
/** Titles you use again and again, newest first, for one press. */
export const usual = (s, n = 6) => [...new Map(costList(s).filter(x => x.kind !== 'settle').map(x => [x.title.toLowerCase(), { title: x.title, icon: x.icon, who: x.who, amount: x.amount }])).values()].slice(0, n);
