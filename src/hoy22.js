// Tanda 22 (Hoy y sistema): resumen semanal, un ratito justo, deslizar entre pestañas, páginas de Más por uso,
// reseña borrador y «poner todo en orden».
import { S, byId, saveMeta, saveBook } from './state.js';
import { P } from './prefs.js';
import { $, $$, esc, toast } from './ui.js';
import { visible } from './bloqueo.js';
import { iso, pace, fmtDur } from './metrics.js';

const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];

/* ---------- resumen de la semana ---------- */
function semanaPasada() {
  const hoy = new Date(), dow = hoy.getDay(); if (dow !== 1 && dow !== 2) return null;     // lunes o martes
  const fin = new Date(hoy); fin.setDate(hoy.getDate() - (dow === 0 ? 7 : dow)); const ini = new Date(fin); ini.setDate(fin.getDate() - 6);
  const dias = Array.from({ length: 7 }, (_, i) => { const d = new Date(ini); d.setDate(ini.getDate() + i); return iso(d); });
  const l = S.log.filter(x => dias.includes(x.date)); if (!l.length) return null;
  const por = dias.map(f => l.filter(x => x.date === f).reduce((a, x) => a + (x.secs || 0), 0));
  const paginas = new Map(); l.forEach(x => paginas.set(x.bookId, (paginas.get(x.bookId) || 0) + (x.pages || 0)));
  const top = [...paginas].sort((a, z) => z[1] - a[1])[0], mejor = por.indexOf(Math.max(...por));
  const min = Math.round(por.reduce((a, x) => a + x, 0) / 60);
  if (!min && !top?.[1]) return null;
  return { clave: dias[0], por, min, activos: por.filter(x => x > 0).length || new Set(l.map(x => x.date)).size, mejor: por[mejor] > 0 ? DIAS[new Date(dias[mejor] + 'T00:00:00').getDay()] : '', libro: top && top[1] > 0 ? byId(top[0]) : null, pag: top?.[1] || 0 };
}
const semana = () => {
  const w = semanaPasada(); if (!w || S.meta.semOk === w.clave) return '';
  const mx = Math.max(...w.por, 1);
  return `<div class="card hc sm22"><div class="rw" style="display:flex;justify-content:space-between;align-items:center"><div class="small" style="letter-spacing:.08em;text-transform:uppercase;font-weight:700">Tu semana</div><button class="chip" data-h22="semno" aria-label="Ocultar">✕</button></div>
    <h3 style="font-size:20px;margin:4px 0 8px">${w.min ? fmtDur(w.min) : 'Leíste'} en ${w.activos} ${w.activos === 1 ? 'día' : 'días'}</h3>
    <div style="display:grid;grid-template-columns:repeat(7,1fr);align-items:end;gap:4px;height:44px">${w.por.map(x => `<i style="background:var(--accent,#E4B861);height:${Math.max(8, x / mx * 100)}%;border-radius:3px;opacity:${x ? 1 : .25}"></i>`).join('')}</div>
    <div class="small" style="margin-top:8px">${w.mejor ? `Mejor día: ${w.mejor}` : ''}${w.libro ? ` · Avanzó más: ${esc(w.libro.t)} (+${w.pag} págs.)` : ''}</div>
    <div class="row" style="margin-top:8px"><button class="btn ghost" data-h22="semsh">Compartir</button></div></div>`;
};

/* ---------- un ratito justo ---------- */
const minTipico = () => {
  const m = S.log.filter(l => l.secs > 120).slice(-40).map(l => l.secs / 60).sort((a, z) => a - z); if (!m.length) return 20;
  const med = m[Math.floor(m.length / 2)]; return [10, 20, 40].reduce((a, x) => Math.abs(x - med) < Math.abs(a - med) ? x : a, 20);
};
const sugiere = min => {
  const pg = Math.max(3, Math.round(min * pace() / 60)), act = S.books.filter(b => b.s === 'leyendo' && visible(b));
  const ult = act.sort((a, z) => (z.lastAt || 0) - (a.lastAt || 0))[0];
  const corto = S.books.filter(b => b.s === 'porleer' && visible(b) && b.p > 0 && b.p <= pg * 1.15).sort((a, z) => z.p - a.p)[0];
  if (min <= 10 && corto) return { b: corto, t: `Cabe entero: ${corto.t}`, s: `${corto.p} págs. ≈ ${fmtDur(corto.p / pace() * 60)}` };
  if (ult) return { b: ult, t: `Sigue con ${ult.t}`, s: `Unas ${pg} páginas, más o menos ${fmtDur(min)}` };
  if (corto) return { b: corto, t: `Cabe entero: ${corto.t}`, s: `${corto.p} págs. ≈ ${fmtDur(corto.p / pace() * 60)}` };
  return null;
};
const cuerpoRatito = min => { const r = sugiere(min); return r ? `<b>${esc(r.t)}</b><span class="small" style="display:block">${esc(r.s)}</span><button class="btn" style="margin-top:6px" data-h22="ver" data-id="${r.b.id}">Abrir</button>` : '<span class="small">Agrega un libro para tener una sugerencia.</span>'; };
const ratito = () => {
  if (!S.books.some(b => b.s === 'leyendo' || b.s === 'porleer')) return '';
  const m = minTipico();
  return `<div class="card hc rt22"><h3>¿Tienes un ratito?</h3><div class="sub">Por lo que sueles leer, te sirven unos ${m} minutos.</div>
    <div class="row" style="gap:6px;margin:8px 0">${[10, 20, 40].map(x => `<button class="chip ${x === m ? 'on' : ''}" data-h22="min" data-m="${x}">${x} min</button>`).join('')}</div><div id="rt22b" class="c20row" style="display:block">${cuerpoRatito(m)}</div></div>`;
};

export const hoy22 = () => semana() + ratito();

export function enlazaHoy22(v, redibuja) {
  $$('[data-h22]', v).forEach(x => x.onclick = async () => {
    const a = x.dataset.h22;
    if (a === 'semno') { const w = semanaPasada(); S.meta.semOk = w?.clave; await saveMeta(); redibuja(); }
    else if (a === 'semsh') {
      const w = semanaPasada(); if (!w) return; const { imgTarjeta, shareImage } = await import('./share.js'); toast('Preparando la imagen…');
      await shareImage(await imgTarjeta({ g: ['#33505C', '#10202a'], k: 'Mi semana de lectura', big: w.min ? fmtDur(w.min) : 'Leí', p: `${w.activos} días leyendo${w.mejor ? ` · mejor día: ${w.mejor}` : ''}${w.libro ? ` · avancé más en ${w.libro.t}` : ''}` }), 'mi-semana.png', 'Mi semana de lectura');
    }
    else if (a === 'min') { $$('[data-h22="min"]', v).forEach(c => c.classList.toggle('on', c === x)); const t = $('#rt22b', v); t.innerHTML = cuerpoRatito(+x.dataset.m); enlazaHoy22(t, redibuja); }
    else if (a === 'ver') import('./sheets.js').then(m => m.openCover(+x.dataset.id, { openReader: () => document.querySelector('#goCur')?.click() }));
  });
}

/* ---------- deslizar entre pestañas ---------- */
export function iniciarPestanas() {
  const ORDEN = ['hoy', 'lib', 'fr', 'stats', 'more'];
  let x0 = 0, y0 = 0, t0 = 0, ok = false;
  const horizontal = el => { for (let e = el; e && e !== document.body; e = e.parentElement) { const o = getComputedStyle(e).overflowX; if ((o === 'auto' || o === 'scroll') && e.scrollWidth > e.clientWidth + 4) return true; } return false; };
  addEventListener('touchstart', e => {
    const t = e.touches[0]; x0 = t.clientX; y0 = t.clientY; t0 = Date.now();
    ok = P.pestanas !== false && e.touches.length === 1 && !!e.target.closest('.screen') && !e.target.closest('.lrow, .btile, input, textarea, select, .sheet, #sheet, .modal, [data-noswipe], svg.pgraph') && !horizontal(e.target) && !document.querySelector('#reader, .sheet.on, .scrim.on, #scene.on');
  }, { passive: true });
  addEventListener('touchend', e => {
    if (!ok) return; ok = false; const t = e.changedTouches[0], dx = t.clientX - x0, dy = t.clientY - y0;
    if (Math.abs(dx) < 90 || Math.abs(dy) > Math.abs(dx) * .5 || Date.now() - t0 > 600) return;
    if (S.ui.sel || getSelection()?.toString()) return;
    const i = ORDEN.indexOf(S.ui.tab), n = i + (dx < 0 ? 1 : -1); if (i < 0 || n < 0 || n >= ORDEN.length) return;
    document.querySelector(`.tab[data-t="${ORDEN[n]}"]`)?.click();
  }, { passive: true });
}

/* ---------- Más: lo que más usas ---------- */
const KU = 'bv-uso22';
const uso = () => { try { return JSON.parse(localStorage.getItem(KU)) || {}; } catch { return {}; } };
export function cuentaUso(k) {
  const u = uso(), ahora = Date.now(), d = u[k] || { n: 0, t: ahora }; d.n = d.n * Math.pow(.5, (ahora - d.t) / (30 * 864e5)) + 1; d.t = ahora; u[k] = d;
  try { localStorage.setItem(KU, JSON.stringify(u)); } catch { }
}
export const masUsadas = (excluir = [], max = 4) => Object.entries(uso()).filter(([k, d]) => !excluir.includes(k) && d.n >= 2).sort((a, z) => z[1].n - a[1].n).slice(0, max).map(x => x[0]);

/* ---------- reseña borrador ---------- */
export function borradorResena(b) {
  const l = S.log.filter(x => x.bookId === b.id), dias = new Set(l.map(x => x.date)), nts = S.notes.filter(n => n.bookId === b.id && (n.text || '').length > 15);
  const partes = [];
  if (dias.size > 1) { const f = [...dias].sort(); const span = Math.max(1, Math.round((new Date(f[f.length - 1]) - new Date(f[0])) / 864e5) + 1); partes.push(`Lo leí en ${span} ${span === 1 ? 'día' : 'días'}.`); }
  if (nts.length) {
    const fav = nts.filter(n => n.comment).sort((a, z) => (z.comment || '').length - (a.comment || '').length)[0] || nts.slice().sort((a, z) => z.text.length - a.text.length).filter(n => n.text.length < 140)[0] || nts[0];
    partes.push(`Subrayé ${nts.length} ${nts.length === 1 ? 'pasaje' : 'pasajes'}; el que más me marcó fue «${fav.text.replace(/\s+/g, ' ').slice(0, 110).trim()}${fav.text.length > 110 ? '…' : ''}».`);
  }
  const emo = {}; nts.forEach(n => n.emo && (emo[n.emo] = (emo[n.emo] || 0) + 1)); const e = Object.entries(emo).sort((a, z) => z[1] - a[1])[0]; if (e) partes.push(`Me hizo sentir ${e[0]}.`);
  return partes.join(' ');
}

/* ---------- poner todo en orden ---------- */
export function paginaOrden(el) {
  const sinPortada = S.books.filter(x => !x.cover).length;
  const claveT = x => String(x.t || '').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '') + '|' + String(x.a || '').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
  const m = new Map(); S.books.forEach(x => m.set(claveT(x), (m.get(claveT(x)) || 0) + 1)); const rep = [...m.values()].filter(n => n > 1).length;
  el.innerHTML = `<div class="card"><h3>Tu biblioteca, en orden</h3><div class="sub">Hace de una vez lo que la app puede arreglar sola. No borra nada.</div>
    <div id="o22" style="display:grid;gap:8px;margin:12px 0"></div><button class="btn" id="g22">Poner todo en orden</button><div class="small" id="r22" style="margin-top:10px"></div></div>`;
  const T = [['portadas', `Buscar ${sinPortada} ${sinPortada === 1 ? 'portada que falta' : 'portadas que faltan'}`], ['datos', 'Completar autor, año y géneros'], ['sagas', 'Agrupar las sagas que detecte'], ['rep', rep ? `Avisarte de ${rep} ${rep === 1 ? 'libro repetido' : 'libros repetidos'} (no los junto sin que lo decidas)` : 'Revisar libros repetidos']];
  const p = n => { $('#o22', el).innerHTML = T.map(([, t], i) => `<div style="display:flex;gap:10px;align-items:center"><span style="width:20px;height:20px;border-radius:50%;border:2px solid ${i < n ? 'var(--accent,#E4B861)' : 'rgba(127,127,127,.5)'};background:${i < n ? 'var(--accent,#E4B861)' : 'none'};color:#111;display:grid;place-items:center;font-size:11px;font-weight:800">${i < n ? '✓' : ''}</span><span style="${i < n ? 'opacity:.6' : ''}">${t}</span></div>`).join(''); };
  p(0);
  $('#g22', el).onclick = async () => {
    const bt = $('#g22', el); bt.disabled = true; const r = []; let cambios = 0;
    try { if (sinPortada && navigator.onLine) { const m = await import('./portadas.js'), a = S.books.filter(x => !x.cover).length; await m.completarPortadas(); cambios += Math.max(0, a - S.books.filter(x => !x.cover).length); } } catch { } p(1);
    try { const m = await import('./autodatos.js'); if (navigator.onLine) { for (let i = 0; i < 4 && m.hayPendientes(); i++) cambios += (await m.completarTodo(8)) || 0; } } catch { } p(2);
    try { const m = await import('./biblio22.js'); for (const s of m.sagas()) { await m.creaSagaPublica(s); cambios++; } } catch { } p(3);
    p(4); bt.textContent = cambios ? 'Listo' : 'Todo estaba en orden';
    r.push(cambios ? `Hice ${cambios} ${cambios === 1 ? 'cambio' : 'cambios'}.` : 'No encontré nada que arreglar con conexión.'); if (rep) r.push('Tienes libros repetidos: revísalos en «Libros repetidos».');
    if (!navigator.onLine) r.push('Sin conexión no pude buscar portadas ni datos.');
    $('#r22', el).textContent = r.join(' ');
  };
}
