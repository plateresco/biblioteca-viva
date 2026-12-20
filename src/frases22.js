// Tanda 22 (frases y ficha): frases que se parecen entre libros, vocabulario del libro y tarjeta para recomendar.
import { S, byId } from './state.js';
import { palabras } from './glosario.js';
import { $, $$, esc, toast, openSheet, toastAccion } from './ui.js';

const norm = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const VACIAS = new Set('para como pero porque cuando donde desde hasta entre sobre bajo tiene tienen puede pueden hacer sido esta este esto estos estas todo todos nada algo cada otra otro mucho muchos poco ella ellos ellas aunque mismo misma siempre nunca tambien ahora antes despues entonces solo sino mas menos muy cual cuales quien quienes ser estar haber tener fue era eran seria hay'.split(' '));
const claves = t => new Set(norm(t).match(/\p{L}{5,}/gu)?.filter(w => !VACIAS.has(w)) || []);
let cache = { n: -1, idx: null };
function indice() {
  const v = S.notes.length; if (cache.n === v && cache.idx) return cache.idx;
  const idx = S.notes.filter(n => (n.text || '').length > 25).map(n => ({ n, k: claves(n.text) })).filter(x => x.k.size >= 3);
  cache = { n: v, idx }; return idx;
}
export function parecida(nota, max = 2) {
  const mi = claves(nota.text); if (mi.size < 3) return [];
  const out = [];
  for (const x of indice()) {
    if (x.n.id === nota.id || x.n.bookId === nota.bookId) continue;
    const comunes = [...mi].filter(w => x.k.has(w)); if (comunes.length < 2) continue;
    out.push({ n: x.n, comunes, s: comunes.length / Math.sqrt(mi.size * x.k.size) });
  }
  return out.sort((a, z) => z.s - a.s).slice(0, max);
}
export const tieneParecida = n => parecida(n, 1).length > 0;
export function verParecidas(nota) {
  const l = parecida(nota, 3);
  openSheet(`<h3>Se parece a…</h3><div class="sub" style="font-style:italic;margin-bottom:10px">«${esc(nota.text.slice(0, 120))}${nota.text.length > 120 ? '…' : ''}»</div>
    <div style="display:grid;gap:10px">${l.map(x => `<div style="border-left:4px solid #7FB2F0;padding:6px 10px;font-style:italic;line-height:1.5">«${esc(x.n.text.slice(0, 220))}»<div class="small" style="font-style:normal;opacity:.7">${esc(byId(x.n.bookId)?.t || '')} · comparten: ${esc(x.comunes.slice(0, 3).join(', '))}</div></div>`).join('') || '<div class="small">No encontré frases parecidas.</div>'}</div>`);
}
/** Al guardar una frase en el lector: si se parece a otra de otro libro, lo avisa. */
export function avisaParecida(nota) {
  try { const l = parecida(nota, 1); if (l[0]) toastAccion(`Se parece a una frase de «${(byId(l[0].n.bookId)?.t || '').slice(0, 30)}»`, 'Ver', () => verParecidas(nota)); } catch { }
}

/* ---------- vocabulario del libro ---------- */
export function vocabulario(b) {
  const m = new Map();
  (b.dic || []).forEach(([w, d]) => m.set(w, d)); palabras().filter(x => x.bookUid === b.uid && x.def).forEach(x => m.set(x.w, x.def));
  const l = [...m]; if (!l.length) return toast('Aún no hay palabras de este libro. Se juntan solas al leer con conexión.');
  let i = 0, v = false;
  const o = openSheet(`<h3>Palabras de ${esc(b.t)}</h3><div class="sub">${l.length} listas. Toca la tarjeta para ver el significado.</div>
    <div id="vc22" role="button" tabindex="0" style="margin:14px 0;border-radius:16px;background:rgba(127,127,127,.14);min-height:110px;display:grid;place-content:center;text-align:center;padding:16px;cursor:pointer"></div>
    <div class="row" style="justify-content:space-between"><button class="btn ghost" id="vp22">Anterior</button><span class="small" id="vn22"></span><button class="btn" id="vs22">Siguiente</button></div>`);
  const p = () => { $('#vc22', o).innerHTML = v ? `<div style="line-height:1.5">${esc(l[i][1])}</div>` : `<b style="font-size:24px">${esc(l[i][0])}</b>`; $('#vn22', o).textContent = `${i + 1} de ${l.length}`; };
  $('#vc22', o).onclick = () => { v = !v; p(); };
  $('#vs22', o).onclick = () => { i = (i + 1) % l.length; v = false; p(); }; $('#vp22', o).onclick = () => { i = (i - 1 + l.length) % l.length; v = false; p(); };
  p();
}

/* ---------- tarjeta para recomendar ---------- */
const PAL = [['#2F5D8E', '#10181B'], ['#8E2F3A', '#1b1013'], ['#3A7D5C', '#0f1a14'], ['#6B3E8E', '#14101b'], ['#B07A2A', '#1b1509']];
export async function recomendar(b) {
  const nts = S.notes.filter(n => n.bookId === b.id && n.text), fav = nts.filter(n => n.text.length < 150).sort((a, z) => (z.comment ? 1 : 0) - (a.comment ? 1 : 0))[0];
  const est = b.rating ? '★'.repeat(b.rating) + '☆'.repeat(5 - b.rating) + '  ' : '';
  const { imgTarjeta, shareImage } = await import('./share.js'); toast('Preparando la imagen…');
  const g = PAL[(b.t || '').length % PAL.length];
  await shareImage(await imgTarjeta({ g, k: 'Te lo recomiendo', big: (b.t || '').slice(0, 40), p: `${est}${b.a || ''}${fav ? ` — «${fav.text.replace(/\s+/g, ' ')}»` : (b.rev ? ` — ${b.rev}` : '')}` }), 'te-lo-recomiendo.png', `Te recomiendo «${b.t}»`);
}

/* ---------- botones en la ficha ---------- */
export const bloqueFicha22 = b => `<div class="rel20b" style="display:flex;gap:8px;flex-wrap:wrap;margin:10px 0"><button class="btn ghost" data-f22="rec">Recomendar este libro</button>${(b.dic?.length || palabras().some(x => x.bookUid === b.uid)) ? '<button class="btn ghost" data-f22="voc">Palabras del libro</button>' : ''}</div>`;
export function enlazaFicha22(el, b) { $$('[data-f22]', el).forEach(x => x.onclick = () => x.dataset.f22 === 'rec' ? recomendar(b) : vocabulario(b)); }
