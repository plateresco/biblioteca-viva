// Tanda 13: filtros, búsqueda en la biblioteca, libros recientes, cierre de libro, editar tocando, tirar para sincronizar y deshacer al reordenar.
import { S, ST, byId, saveBook, persistBook, saveMeta, newId, today, emit, coverUrl } from './state.js';
import { P } from './prefs.js';
import { $, $$, esc, ic, toast, toastAccion, openSheet, closeSheet } from './ui.js';
import { norm } from './importar.js';
import { pl } from './plural.js';
import { visible } from './bloqueo.js';
import { lastReadOf } from './metrics.js';
import { smart } from './smart.js';
import { copia, restaurar } from './tanda12.js';
import { resetSpineCache } from './spine.js';
import { haptic } from './native.js';
import { cabeEn } from './tanda17.js';

/* ---------- Filtros que se suman (nota, género, formato) ---------- */
export const filtros = () => P.fil || {};
export const hayFiltro = () => { const f = filtros(); return !!(f.n || f.g || f.f || f.m || f.t); };
export const filtroOk = b => { const f = filtros(); if (f.n && (b.rating || 0) < 4) return false; if (f.g && !(b.gen || []).includes(f.g)) return false; if (f.f && b.f !== f.f) return false; if (f.m && !(b.mom || []).includes(f.m)) return false; if (f.t && !cabeEn(b, +f.t)) return false; return true; };
export const generos = () => { const m = new Map(); for (const b of S.books.filter(visible)) for (const g of b.gen || []) m.set(g, (m.get(g) || 0) + 1); return [...m].sort((a, b) => b[1] - a[1]).slice(0, 8).map(x => x[0]); };
export const momentosUsados = () => { const m = new Map(); for (const b of S.books.filter(visible)) for (const x of b.mom || []) m.set(x, (m.get(x) || 0) + 1); return [...m].sort((a, b) => b[1] - a[1]).map(x => x[0]); };
export const formatos = () => [...new Set(S.books.filter(visible).map(b => b.f).filter(Boolean))];
// La combinación activa, como colección inteligente con nombre.
export function guardarComoColeccion(estado) {
  const f = filtros(), r = { estado: estado && estado !== 'todos' ? estado : 'todos' };
  if (f.n) r.estrellas = 4; if (f.g) r.genero = f.g; if (f.f) r.formato = f.f; if (f.m) r.momento = f.m;
  const o = openSheet(`<h3>Guardar como colección</h3><div class="sub">Los libros que cumplan esto entrarán solos.</div><form class="form" id="cf" style="margin-top:12px"><label>Nombre<input name="n" required maxlength="40" placeholder="Ej.: Ficción que recomiendo" value="${esc(nombreSugerido(r))}"></label><div class="row"><button class="btn" type="submit">Crear colección</button></div></form>`);
  $('#cf', o).onsubmit = async e => { e.preventDefault(); smart().push({ id: newId(), n: new FormData(e.target).get('n').trim(), r }); await saveMeta(); closeSheet(); toast('Colección inteligente creada'); };
}
const nombreSugerido = r => [r.estrellas ? '★ 4 o más' : '', r.genero || '', r.formato || '', r.momento || '', r.estado !== 'todos' ? ST[r.estado]?.n : ''].filter(Boolean).join(' · ');

/* ---------- Buscar dentro de la biblioteca ---------- */
export const resalta = (texto, q) => {
  const t = String(texto || ''), n = norm(t), k = norm(q || '').trim(), i = k ? n.indexOf(k) : -1;
  return i < 0 || n.length !== t.length ? esc(t) : esc(t.slice(0, i)) + '<mark>' + esc(t.slice(i, i + k.length)) + '</mark>' + esc(t.slice(i + k.length));
};

/* ---------- Libros abiertos hace poco ---------- */
export function recientes(n = 8) {
  const f = b => Math.max(b.abierto || 0, (() => { const d = lastReadOf(b.id); return d ? new Date(d + 'T12:00:00').getTime() : 0; })());
  return S.books.filter(visible).map(b => [b, f(b)]).filter(x => x[1] > 0).sort((a, b) => b[1] - a[1]).slice(0, n).map(x => x[0]);
}
export function filaRecientes() {
  const rs = recientes(); if (rs.length < 2 || P.recientes === false) return '';
  return `<div class="recs"><div class="small">Abiertos hace poco</div><div class="rrow">${rs.map(b => { const cu = coverUrl(b); return `<button class="rec" data-id="${b.id}" aria-label="${esc(b.t)}, ${Math.round((b.r || 0) / (b.p || 1) * 100)} %"><span class="cv" style="--c1:${b.c1 || '#555'};${cu ? `--art:url('${cu}')` : ''}"><i style="width:${Math.round((b.r || 0) / (b.p || 1) * 100)}%"></i></span><small>${esc(b.t)}</small></button>`; }).join('')}</div></div>`;
}

/* ---------- Al terminar un libro ---------- */
export function abrirLibro(id) {
  const b = byId(id); if (!b) return;
  if (b.f === 'PDF') return import('./pdfreader.js').then(m => m.openPdf(id));
  if (b.f === 'Cómic') return import('./comicreader.js').then(m => m.openComic(id));
  if (b.audio) return import('./audioplayer.js').then(m => m.openAudio(id));
  return import('./reader.js').then(m => m.openReader(id));
}
export async function cierreLibro(b) {
  if (b.cierre) return toast('¡Terminaste el libro! Quedó en «Leídos».');
  b.cierre = true; await persistBook(b);
  const dias = b.st ? Math.max(1, Math.round((Date.now() - new Date(b.st + 'T00:00:00')) / 864e5)) : 0;
  const secs = S.log.filter(l => l.bookId === b.id).reduce((s, l) => s + (l.secs || 0), 0), horas = secs / 3600;
  const dato = (v, t) => `<div style="text-align:center"><b class="fnum">${v}</b><div class="small">${t}</div></div>`;
  const datos = [dias ? dato(dias, dias === 1 ? 'día' : 'días') : '', dias ? dato(Math.round((b.p || 0) / dias), 'págs. al día') : '', horas >= .2 ? dato(horas >= 10 ? Math.round(horas) + ' h' : horas.toFixed(1).replace('.', ',') + ' h', 'leyendo') : dato(b.p || 0, 'páginas')].join('');
  const { sugerencias } = await import('./sugerir.js'); let sug = []; try { sug = sugerencias().filter(x => x.b.id !== b.id).slice(0, 2); } catch { }
  const o = openSheet(`<div class="confeti" aria-hidden="true">${Array.from({ length: 24 }, (_, i) => `<i style="left:${(i * 37 + 11) % 100}%;background:${['#62B7AB', '#E0A23B', '#E07A70', '#8FA8F0'][i % 4]};animation-delay:${(i % 6) * .08}s"></i>`).join('')}</div>
    <div style="text-align:center"><div class="small">¡Libro terminado!</div><h3 style="font-size:24px;margin-top:2px">${esc(b.t)}</h3><div class="sub">${esc(b.a)}</div></div>
    <div class="cdatos">${datos}</div>
    <div class="estrellas" id="cst" role="radiogroup" aria-label="Tu nota">${[1, 2, 3, 4, 5].map(i => `<button type="button" data-i="${i}" role="radio" aria-label="${i} estrellas" class="${i <= (b.rating || 0) ? 'on' : ''}">★</button>`).join('')}</div>
    <input id="cfr" maxlength="200" placeholder="Una frase para recordarlo (opcional)" value="${esc(b.rev || '')}" aria-label="Una frase para recordarlo">
    ${sug.length ? `<div class="small" style="margin-top:4px">Para seguir</div>${sug.map(x => `<button class="found" data-n="${x.b.id}" style="text-align:left;width:100%"><div><b>${esc(x.b.t)}</b><div class="small">${esc(x.why || x.b.a)}</div></div></button>`).join('')}` : ''}
    <div class="row" style="margin-top:12px"><button class="btn" data-x>Listo</button></div>`);
  $('#cst', o).onclick = async e => { const i = +(e.target.closest('[data-i]')?.dataset.i || 0); if (!i) return; b.rating = b.rating === i ? 0 : i; $$('#cst button', o).forEach(x => x.classList.toggle('on', +x.dataset.i <= b.rating)); haptic('tick'); await saveBook(b); };
  $('#cfr', o).onchange = async e => { b.rev = e.target.value.trim(); await saveBook(b); };
  $$('[data-n]', o).forEach(x => x.onclick = async () => { const f = $('#cfr', o); if (f && f.value.trim() !== (b.rev || '')) { b.rev = f.value.trim(); await saveBook(b); } const id = +x.dataset.n; closeSheet(); document.querySelector('#reader')?.querySelector('#rBack')?.click(); setTimeout(() => import('./sheets.js').then(m => m.openCover(id, { openReader: abrirLibro })), 450); });
}

/* ---------- Editar tocando en la ficha ---------- */
export function activaEdicion(o, b) {
  $$('.ed', o).forEach(el => el.addEventListener('click', () => {
    if (el.querySelector('input')) return;
    const k = el.dataset.f, ant = String(b[k] ?? '');
    el.innerHTML = `<input class="edi ${k}" value="${esc(ant)}" ${k === 'p' ? 'type="number" min="1" inputmode="numeric"' : 'maxlength="120"'} aria-label="${k === 't' ? 'Título' : k === 'a' ? 'Autor' : 'Páginas'}">`;
    const i = el.firstChild; i.focus(); i.select();
    let hecho = false;
    const sale = txt => { hecho = true; el.textContent = txt; };
    const ok = async () => {
      if (hecho) return; let v = i.value.trim();
      if (k === 'p') { v = Math.max(1, Math.round(+v || +ant)); } else if (!v) v = ant;
      if (String(v) === ant) return sale(ant);
      sale(v);
      const antes = copia(b); b[k] = k === 'p' ? v : v; if (k === 'p') b.r = Math.min(b.r || 0, b.p);
      resetSpineCache(); await saveBook(b);
      toastAccion('Guardado', 'Deshacer', async () => { await restaurar(b, antes); resetSpineCache(); emit(); const e2 = $(`#sheet .ed[data-f="${k}"]`); if (e2 && !e2.querySelector('input')) e2.textContent = b[k]; });
    };
    i.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); ok(); } else if (e.key === 'Escape') { e.stopPropagation(); sale(ant); } });
    i.addEventListener('blur', ok);
  }));
}

/* ---------- Tirar hacia abajo para sincronizar ---------- */
export function iniciarTirar(v) {
  if (!v || v._tira) return; v._tira = true;
  let y0 = null, x0 = 0, d = 0, ocupado = false, ind = null;
  const pon = () => { if (ind) return ind; ind = document.createElement('div'); ind.id = 'tirar'; ind.innerHTML = '<span class="ti">↓</span><span class="tt"></span>'; ind.hidden = true; document.body.appendChild(ind); return ind; };
  const habilitado = async () => { const m = await import('./sync.js'); return m.isEnabled() ? m : null; };
  const muestra = (h, txt, icono) => { const e = pon(); e.hidden = false; e.style.setProperty('--h', h + 'px'); $('.tt', e).textContent = txt; const t = $('.ti', e); t.textContent = icono; t.classList.toggle('gira', icono === '⟳'); t.style.transform = icono === '↓' ? `rotate(${Math.min(180, h * 3)}deg)` : ''; };
  const oculta = () => { if (ind) { ind.style.setProperty('--h', '0px'); setTimeout(() => { if (ind) ind.hidden = true; }, 250); } };
  v.addEventListener('touchstart', e => { if (ocupado || e.touches.length !== 1 || v.scrollTop > 0 || S.ui.reorder || S.ui.msel || document.querySelector('#sheet, #scene, #reader')) { y0 = null; return; } y0 = e.touches[0].clientY; x0 = e.touches[0].clientX; d = 0; }, { passive: true });
  v.addEventListener('touchmove', e => {
    if (y0 === null) return; const dy = e.touches[0].clientY - y0, dx = Math.abs(e.touches[0].clientX - x0);
    if (dy < 6 || dx > dy || v.scrollTop > 0) { if (d) { d = 0; oculta(); } return; }
    if (e.cancelable) e.preventDefault();
    d = dy * .5; muestra(Math.min(84, d), d >= 56 ? 'Suelta para sincronizar' : 'Sigue tirando…', '↓');
  }, { passive: false });
  const suelta = async () => {
    if (y0 === null) return; y0 = null; const llego = d >= 56; d = 0;
    if (!llego) return oculta();
    const m = await habilitado(); if (!m) return oculta();
    if (!navigator.onLine) { oculta(); return toast('Sin conexión: se sincronizará cuando vuelva'); }
    ocupado = true; haptic('tick'); muestra(52, 'Sincronizando…', '⟳');
    try { if (!m.hasToken()) await m.connect(false); await m.syncNow(); muestra(52, 'Al día', '✓'); }
    catch { muestra(52, 'No se pudo sincronizar', '!'); toast('Toca la nube de arriba para iniciar sesión de nuevo'); }
    setTimeout(() => { oculta(); ocupado = false; }, 1100);
  };
  v.addEventListener('touchend', suelta); v.addEventListener('touchcancel', suelta);
}

/* ---------- Deshacer al reordenar ---------- */
const instantaneaOrden = () => S.books.map(b => [b, b.order, b.piso]);
async function restaurarOrden(snap) {
  S.books = snap.map(x => x[0]).filter(b => S.books.includes(b));
  for (const [b, o, p] of snap) if (S.books.includes(b) && (b.order !== o || b.piso !== p)) { b.order = o; if (p === undefined) delete b.piso; else b.piso = p; await persistBook(b); }
  emit();
}
export async function conDeshacerOrden(hacer, msg = 'Libro movido') {
  const snap = instantaneaOrden(); await hacer();
  toastAccion(msg, 'Deshacer', () => restaurarOrden(snap));
}

/* ---------- Buscar en Más: marcar la opción exacta ---------- */
export function resaltaOpcion(v, q) {
  const w = norm(q).split(/\s+/).filter(x => x.length > 2).map(x => x.length > 4 ? x.slice(0, x.length - 1) : x); if (!w.length) return;
  const cand = $$('label, h3, h4, .set, .ml, .card > b, .sub, .small, .swatches button, .dotrow button', v).filter(e => !e.closest('.apphead'));
  const el = cand.find(e => w.some(x => norm(e.textContent).includes(x)) && e.textContent.length < 160);
  if (!el) return;
  el.scrollIntoView({ block: 'center', behavior: 'smooth' }); el.classList.remove('flash13'); void el.offsetWidth; el.classList.add('flash13');
}
