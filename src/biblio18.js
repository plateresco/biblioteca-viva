// Tanda 18 (biblioteca): filtros activos como etiquetas, aviso de datos faltantes, menú al mantener pulsado un libro y mosaico de colecciones.
import { S, byId, setStatus, saveBook, saveMeta, emit, coverUrl, today } from './state.js';
import { P, setPref } from './prefs.js';
import { $, $$, esc, toast } from './ui.js';
import { visible } from './bloqueo.js';
import { entrarSeleccion, conDeshacer } from './tanda12.js';

/* ---------- Filtros activos ---------- */
const ETQ = f => ({ n: f.n && '★ 4 o más', g: f.g, f: f.f, m: f.m, t: f.t && `Cabe en ${+f.t < 60 ? f.t + ' min' : +f.t / 60 + ' h'}` });
export function chipsActivos() {
  const f = P.fil || {}, e = ETQ(f), act = Object.keys(e).filter(k => f[k] && e[k]);
  const extra = S.ui.filter && S.ui.filter !== 'todos' ? [['estado', { leyendo: 'Leyendo', leido: 'Leídos', porleer: 'Por leer', abandonado: 'Abandonados' }[S.ui.filter] || S.ui.filter]] : [];
  const col = S.ui.col ? [['col', (S.meta.cols.find(c => c.id === S.ui.col) || {}).n]] : [];
  const todos = [...extra, ...col, ...act.map(k => [k, e[k]])].filter(x => x[1]);
  if (!todos.length) return '';
  return `<div class="act18" role="group" aria-label="Filtros activos">${todos.map(([k, t]) => `<button class="chip on" data-q18="${k}" aria-label="Quitar filtro ${esc(t)}">${esc(t)} <span aria-hidden="true">✕</span></button>`).join('')}${todos.length > 1 ? '<button class="chip" data-q18="*" style="border-style:dashed">Quitar todos</button>' : ''}</div>`;
}

/* ---------- Colecciones como filtro de un toque ---------- */
export function filaColecciones() {
  const l = S.meta.cols.filter(c => S.books.some(x => (x.cols || []).includes(c.id))); if (!l.length) return '';
  return `<div class="col20" role="group" aria-label="Colecciones">${l.map(c => `<button class="chip ${S.ui.col === c.id ? 'on' : ''}" data-col20="${c.id}" aria-pressed="${S.ui.col === c.id}">${c.color ? `<i class="cd20" style="background:${c.color}"></i>` : ''}${esc(c.n)}</button>`).join('')}</div>`;
}

/* ---------- Datos faltantes ---------- */
export function avisoDatos() {
  const falta = S.books.filter(b => !b.cover && b.f !== 'Audio' && visible(b)).length;
  if (falta < 3 || !navigator.onLine) return '';
  const vis = S.meta.avisoDatos; if (vis && (Date.now() - vis) < 7 * 864e5) return '';
  return `<div class="av18"><span class="ic18">✨</span><div><b>${falta} libros sin portada</b><div class="small">Puedo buscarlas solas; tarda un rato y es gratis.</div></div><button class="btn" data-av18="go">Completar</button><button class="iconbtn" data-av18="no" aria-label="Ahora no">✕</button></div>`;
}

export function enlazaBiblio18(v) {
  $$('[data-col20]', v).forEach(b => b.onclick = () => { S.ui.col = S.ui.col === b.dataset.col20 ? null : b.dataset.col20; emit(); });
  $$('[data-q18]', v).forEach(b => b.onclick = async () => {
    const k = b.dataset.q18;
    const limpia = x => { if (x === 'estado') S.ui.filter = 'todos'; else if (x === 'col') S.ui.col = null; else { const f = { ...(P.fil || {}) }; delete f[x]; setPref('fil', f); } };
    if (k === '*') { ['estado', 'col', 'n', 'g', 'f', 'm', 't'].forEach(limpia); } else limpia(k);
    emit();
  });
  $('#regalo18', v)?.addEventListener('click', () => import('./catalogo.js').then(m => m.abrirCatalogo()));
  $('[data-av18=no]', v)?.addEventListener('click', async () => { S.meta.avisoDatos = Date.now(); await saveMeta(); $('#lavi', v).innerHTML = ''; });
  $('[data-av18=go]', v)?.addEventListener('click', async e => {
    const btn = e.currentTarget; btn.disabled = true;
    const { completarPortadas } = await import('./portadas.js');
    const ok = await completarPortadas((i, n) => { btn.textContent = `${i} de ${n}…`; });
    S.meta.avisoDatos = Date.now(); await saveMeta(); toast(ok ? `Encontré ${ok} portadas` : 'No encontré portadas nuevas'); emit();
  });
}

/* ---------- Menú al mantener pulsado ---------- */
let menu = null;
export const cierraMenu = () => { menu?.remove(); menu = null; };
export function menuLibro(id, x, y) {
  const b = byId(id); if (!b) return; cierraMenu();
  const fijo = !!b.fijo, leido = b.s === 'leido';
  menu = document.createElement('div'); menu.className = 'ctx18'; menu.setAttribute('role', 'menu');
  menu.innerHTML = `<div class="ct"><b>${esc(b.t)}</b></div>${[['ver', 'Ver la ficha'], ['leer', b.hasFile ? 'Abrir y leer' : 'Abrir'], ['est', leido ? 'Volver a «Por leer»' : 'Marcar como leído'], ['fijo', fijo ? 'Quitar de fijados' : 'Fijar arriba'], ['sel', 'Seleccionar varios']].map(([k, t]) => `<button role="menuitem" data-k="${k}">${t}</button>`).join('')}`;
  document.body.appendChild(menu);
  const w = menu.offsetWidth, h = menu.offsetHeight;
  menu.style.left = Math.max(8, Math.min(innerWidth - w - 8, x - w / 2)) + 'px'; menu.style.top = Math.max(8, Math.min(innerHeight - h - 8, y - 20)) + 'px';
  menu.onclick = async e => {
    const k = e.target.closest('[data-k]')?.dataset.k; if (!k) return; cierraMenu();
    if (k === 'ver') (await import('./sheets.js')).openCover(id, { openReader: (i, ...a) => (document.querySelector(`[data-id="${i}"]`)?.click()) });
    else if (k === 'leer') document.querySelector(`.lrow[data-id="${id}"], .btile[data-id="${id}"]`)?.click();
    else if (k === 'est') await conDeshacer([b], leido ? `«${b.t}» → Por leer` : `«${b.t}» → Leído`, x2 => setStatus(x2, leido ? 'porleer' : 'leido'));
    else if (k === 'fijo') { if (fijo) delete b.fijo; else b.fijo = true; await saveBook(b); toast(fijo ? 'Ya no está fijado' : 'Fijado arriba'); }
    else if (k === 'sel') entrarSeleccion(id);
  };
  setTimeout(() => { const f = e => { if (!menu || e.target.closest('.ctx18')) return; cierraMenu(); removeEventListener('pointerdown', f, true); }; addEventListener('pointerdown', f, true); }, 0);
}

/* ---------- Mosaico de colecciones ---------- */
export function mosaico(colId) {
  const l = S.books.filter(x => (x.cols || []).includes(colId)).slice(0, 4);
  const cel = i => { const b = l[i]; if (!b) return '<i style="background:var(--line,#2c3a40);opacity:.5"></i>'; const u = coverUrl(b); return `<i style="background:${u ? `url('${u}') center/cover` : `linear-gradient(160deg,${b.c1 || '#555'},#10181B)`}"></i>`; };
  return `<span class="mos18" aria-hidden="true">${[0, 1, 2, 3].map(cel).join('')}</span>`;
}
