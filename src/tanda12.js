// Tanda 12: calidad de vida. Selección múltiple, deshacer, duplicados, anotar páginas y búsqueda que perdona faltas.
import { S, ST, byId, saveBook, setStatus, removeBook, recuperar, addPages, addBook, today, emit } from './state.js';
import { $, $$, esc, ic, toast, toastAccion, openSheet, closeSheet } from './ui.js';
import { norm } from './importar.js';
import { pl } from './plural.js';
import { haptic } from './native.js';
import * as db from './db.js';

/* ---------- Deshacer: foto de lo que puede cambiar en un libro ---------- */
const CAMPOS = ['s', 'st', 'en', 'r', 'progress', 'cfi', 'cols', 'rtags', 'piso', 'rating', 'serie', 'tomo', 't', 'a', 'p'];
export const copia = b => { const c = {}; for (const k of CAMPOS) if (b[k] !== undefined) c[k] = Array.isArray(b[k]) ? [...b[k]] : b[k]; return c; };
export async function restaurar(b, antes) {
  for (const k of CAMPOS) { if (antes[k] === undefined) delete b[k]; else b[k] = Array.isArray(antes[k]) ? [...antes[k]] : antes[k]; }
  await saveBook(b);
}
// Cambia algo y deja un aviso con «Deshacer». «hacer» recibe el libro.
export async function conDeshacer(libros, mensaje, hacer) {
  const lista = libros.filter(Boolean), antes = lista.map(b => [b, copia(b)]);
  for (const b of lista) await hacer(b);
  const undo = async () => { for (const [b, a] of antes) await restaurar(b, a); };
  import('./tanda20.js').then(m => m.registra(mensaje, undo)).catch(() => { });
  toastAccion(mensaje, 'Deshacer', undo);
}

/* ---------- Selección múltiple ---------- */
const RTAGS = ['Lo recomendaría', 'Para releer', 'Me cambió la forma de pensar', 'Largo pero valió la pena'];
let sel = null, dock = null;
export const enSeleccion = () => !!sel;
export const seleccionados = () => [...(sel || [])];

export function entrarSeleccion(id) {
  if (!sel) { sel = new Set(); haptic('pesado'); }
  if (id != null) sel.add(id);
  S.ui.msel = true; pinta();
}
export function salirSeleccion() {
  sel = null; S.ui.msel = false; dock?.remove(); dock = null;
  $$('#v-lib .msel').forEach(e => e.classList.remove('msel'));
  document.body.classList.remove('haysel');
}
export function alternarSel(id) {
  if (!sel) return entrarSeleccion(id);
  if (sel.has(id)) sel.delete(id); else sel.add(id);
  haptic('tick');
  if (!sel.size) return salirSeleccion();
  pinta();
}
function pinta() {
  if (!sel) return;
  $$('#v-lib .spine, #v-lib .btile, #v-lib .lrow').forEach(e => e.classList.toggle('msel', sel.has(+e.dataset.id)));
  if (!dock) {
    dock = document.createElement('div'); dock.id = 'mdock'; dock.setAttribute('role', 'toolbar'); dock.setAttribute('aria-label', 'Acciones para los libros seleccionados');
    document.body.appendChild(dock); document.body.classList.add('haysel');
    dock.addEventListener('click', e => {
      const a = e.target.closest('[data-a]')?.dataset.a; if (!a) return;
      if (a === 'x') salirSeleccion();
      else if (a === 'todos') {
        const vis = $$('#v-lib .spine:not(.dim), #v-lib .btile:not(.dim), #v-lib .lrow:not(.dim)').map(x => +x.dataset.id);
        sel = new Set(sel.size === vis.length ? [] : vis); if (!sel.size) return salirSeleccion(); pinta();
      } else accion(a);
    });
    requestAnimationFrame(() => dock?.classList.add('on'));
  }
  const n = sel.size;
  dock.innerHTML = `<div class="mtop"><button class="iconbtn" data-a="x" aria-label="Salir de la selección">${ic('x')}</button><b>${pl(n, 'seleccionado', 'seleccionados')}</b><button class="chip" data-a="todos">Todos</button></div>
    <div class="macts"><button data-a="estado">${ic('check')}Estado</button><button data-a="etiqueta">${ic('tag')}Etiqueta</button><button data-a="coleccion">${ic('shelf')}Colección</button><button data-a="papelera">${ic('trash')}Papelera</button></div>`;
}
const libros = () => seleccionados().map(byId).filter(Boolean);

// Una lista que se aplica a todos; si todos ya lo tienen, se quita.
function selector(titulo, items, tieneTodos, aplica) {
  const o = openSheet(`<h3>${titulo}</h3><div class="sub">${pl(sel.size, 'libro', 'libros')}</div><div class="mlist" style="margin-top:12px">${items.map(([k, n]) => { const t = tieneTodos(k); return `<button class="ml" data-k="${esc(k)}"><span class="mt"><b>${esc(n)}</b></span><span class="sub">${t ? 'Quitar' : 'Añadir'}</span></button>`; }).join('')}</div>`);
  $$('[data-k]', o).forEach(b => b.onclick = async () => { const k = b.dataset.k, quitar = tieneTodos(k); closeSheet(); await aplica(k, quitar); });
}
async function accion(a) {
  const bs = libros(); if (!bs.length) return;
  const n = bs.length;
  if (a === 'estado') {
    const o = openSheet(`<h3>Cambiar estado</h3><div class="sub">${pl(n, 'libro', 'libros')}</div><div class="mlist" style="margin-top:12px">${Object.entries(ST).map(([k, v]) => `<button class="ml" data-k="${k}"><span class="mt"><b>${v.n}</b></span></button>`).join('')}</div>`);
    $$('[data-k]', o).forEach(b => b.onclick = async () => { const k = b.dataset.k; closeSheet(); salirSeleccion(); await conDeshacer(bs, `${pl(n, 'libro', 'libros')} → «${ST[k].n}»`, x => x.s === k ? null : setStatus(x, k)); });
  } else if (a === 'etiqueta') {
    selector('Etiqueta', RTAGS.map(t => [t, t]), k => bs.every(b => (b.rtags || []).includes(k)),
      async (k, quitar) => { salirSeleccion(); await conDeshacer(bs, quitar ? `Etiqueta quitada de ${pl(n, 'libro', 'libros')}` : `Etiqueta añadida a ${pl(n, 'libro', 'libros')}`, b => { b.rtags = (b.rtags || []).filter(x => x !== k); if (!quitar) b.rtags.push(k); return saveBook(b); }); });
  } else if (a === 'coleccion') {
    if (!S.meta.cols.length) return toast('Crea colecciones en Más → Colecciones y préstamos');
    selector('Colección', S.meta.cols.map(c => [c.id, c.n]), k => bs.every(b => (b.cols || []).includes(k)),
      async (k, quitar) => { salirSeleccion(); await conDeshacer(bs, quitar ? `${pl(n, 'libro', 'libros')} fuera de la colección` : `${pl(n, 'libro', 'libros')} en la colección`, b => { b.cols = (b.cols || []).filter(x => x !== k); if (!quitar) b.cols.push(k); return saveBook(b); }); });
  } else if (a === 'papelera') {
    salirSeleccion(); const tids = [];
    for (const b of bs) { const t = await removeBook(b.id); if (t) tids.push(t); }
    toastAccion(`${pl(n, 'libro fue', 'libros fueron')} a la papelera`, 'Deshacer', async () => { for (const t of tids) await recuperar(t); toast(n > 1 ? 'Libros recuperados' : 'Libro recuperado'); });
  }
}

// Mantener presionado un libro de la lista o de las portadas empieza la selección.
export function iniciarPulsacion(v) {
  if (v._pulsa) return; v._pulsa = true;
  let largo = false;
  v.addEventListener('pointerdown', e => {
    largo = false;
    const el = e.target.closest('.lrow, .btile'); if (!el || e.button > 0 || enSeleccion()) return;
    const sx = e.clientX, sy = e.clientY, id = +el.dataset.id;
    const fin = () => { clearTimeout(t); removeEventListener('pointerup', fin); removeEventListener('pointercancel', fin); removeEventListener('pointermove', mv); };
    const mv = ev => { if (Math.hypot(ev.clientX - sx, ev.clientY - sy) > 9) fin(); };
    const t = setTimeout(() => { fin(); largo = true; import('./biblio18.js').then(m => m.menuLibro(id, sx, sy)); }, 480);
    addEventListener('pointerup', fin); addEventListener('pointercancel', fin); addEventListener('pointermove', mv);
  });
  v.addEventListener('click', e => { if (largo) { largo = false; e.stopPropagation(); e.preventDefault(); } }, true);
  v.addEventListener('contextmenu', e => { if (e.target.closest('.lrow, .btile')) e.preventDefault(); });
}

/* ---------- Duplicados ---------- */
export const clave = s => norm(String(s || '')).replace(/[^a-z0-9ñ ]/g, '').replace(/\s+/g, ' ').trim();
export function duplicadoDe(t, a, exceptId) {
  const kt = clave(t); if (!kt) return null;
  const ka = clave(a), sin = x => !x || x === 'autor desconocido';
  return S.books.find(b => b.id !== exceptId && clave(b.t) === kt && (sin(ka) || sin(clave(b.a)) || clave(b.a) === ka)) || null;
}
// Devuelve 'ir', 'unir', 'igual' o null (cerró la ventana).
export function avisarDuplicado(ex) {
  return new Promise(res => {
    let v = null;
    const o = openSheet(`<h3>Ya tienes este libro</h3><div class="found" style="margin:12px 0"><b>${esc(ex.t)}</b><div class="small">${esc(ex.a)} · ${ST[ex.s].n}${ex.r ? ` · pág. ${ex.r} de ${ex.p}` : ''}</div></div>
      <div class="form"><button class="btn" data-v="ir">Ir al que tengo</button><button class="btn ghost" data-v="unir">Unir los dos (completa lo que falte)</button><button class="btn ghost" data-v="igual">Añadir igual (otra edición)</button></div>`, { onClose: () => res(v) });
    $$('[data-v]', o).forEach(b => b.onclick = () => { v = b.dataset.v; closeSheet(); });
  });
}
// Completa el libro que ya está con lo que traía el nuevo, sin quitarle nada.
export async function unirEn(ex, d) {
  for (const k of ['syn', 'isbn', 'serie', 'c1', 'c2', 'dark']) if (ex[k] === undefined || ex[k] === '' || ex[k] === null) { if (d[k] !== undefined && d[k] !== '' && d[k] !== null) ex[k] = d[k]; }
  if (!ex.cover && d.cover) { ex.cover = d.cover; if (d.c1) { ex.c1 = d.c1; ex.c2 = d.c2; } }
  if (!(ex.gen || []).length && (d.gen || []).length) ex.gen = d.gen;
  if ((d.r || 0) > (ex.r || 0)) { ex.r = d.r; ex.progress = d.progress || ex.r / ex.p; }
  await saveBook(ex);
}

/* ---------- Anotar páginas ---------- */
async function quitarPaginas(bookId, n) {
  const e = S.log.find(l => l.bookId === bookId && l.date === today()); if (!e) return;
  e.pages = Math.max(0, e.pages - n);
  if (!e.pages) { await db.del('log', e.id); S.log = S.log.filter(x => x !== e); } else await db.put('log', e);
  emit();
}
export function anotarPaginas(b, despues) {
  let modo = 'leidas', v = 0;
  const o = openSheet(`<h3>Anotar lectura</h3><div class="sub">${esc(b.t)} · vas en la pág. ${b.r || 0} de ${b.p}</div>
    <div class="seg" style="margin:12px 0 0" id="am"><button type="button" data-m="leidas" aria-selected="true">Páginas leídas</button><button type="button" data-m="pagina" aria-selected="false">Estoy en la página</button></div>
    <div class="anota"><output id="av" aria-live="polite">0</output><div class="sub" id="ah">páginas leídas hoy</div>
      <div class="akeys">${[['-1', '−1'], ['1', '+1'], ['5', '+5'], ['10', '+10'], ['20', '+20']].map(([k, t]) => `<button type="button" class="chip" data-k="${k}">${t}</button>`).join('')}</div></div>
    <div class="row" style="margin-top:14px"><button class="btn" id="ag" disabled>Guardar</button></div>`);
  const pinta = () => {
    $('#av', o).textContent = v; $('#ah', o).textContent = modo === 'leidas' ? 'páginas leídas hoy' : 'la página en la que vas';
    const n = modo === 'leidas' ? v : v - (b.r || 0), g = $('#ag', o);
    g.disabled = modo === 'leidas' ? n <= 0 : v === (b.r || 0) || v > b.p;
    g.textContent = n > 0 ? `Guardar ${pl(n, 'página', 'páginas')}` : 'Guardar';
  };
  $$('#am button', o).forEach(x => x.onclick = () => { modo = x.dataset.m; $$('#am button', o).forEach(y => y.setAttribute('aria-selected', y === x)); v = modo === 'pagina' ? (b.r || 0) : 0; pinta(); });
  $$('[data-k]', o).forEach(x => x.onclick = () => { v = Math.max(0, Math.min(modo === 'pagina' ? b.p : 9999, v + +x.dataset.k)); haptic('tick'); pinta(); });
  $('#ag', o).onclick = async () => {
    const antes = copia(b), n = modo === 'leidas' ? v : v - (b.r || 0);
    const nueva = modo === 'leidas' ? Math.min(b.p, (b.r || 0) + v) : v;
    if (n > 0) await addPages(b.id, n);
    b.r = nueva; b.progress = nueva / b.p;
    if (nueva > 0 && b.s === 'porleer') { b.s = 'leyendo'; b.st = today(); }
    if (nueva >= b.p && b.s !== 'leido') await setStatus(b, 'leido'); else await saveBook(b);
    closeSheet(); despues && despues();
    toastAccion(n > 0 ? `${pl(n, 'página anotada', 'páginas anotadas')}` : 'Avance guardado', 'Deshacer', async () => { if (n > 0) await quitarPaginas(b.id, n); await restaurar(b, antes); despues && despues(); });
  };
  pinta();
}

/* ---------- Búsqueda que perdona una letra cambiada ---------- */
const lev = (a, b) => {
  const m = Array.from({ length: a.length + 1 }, (_, i) => [i]); for (let j = 1; j <= b.length; j++) m[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) m[i][j] = Math.min(m[i - 1][j] + 1, m[i][j - 1] + 1, m[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return m[a.length][b.length];
};
// Devuelve [{ b, exacto }]: primero lo que coincide completo, luego lo parecido.
export function buscarLibros(texto, lista) {
  const q = norm(texto.trim()); if (!q) return [];
  const ws = q.split(/\s+/);
  const exactos = [], parecidos = [];
  for (const b of lista) {
    const t = norm(b.t + ' ' + b.a);
    if (ws.every(w => t.includes(w))) { exactos.push({ b, exacto: true }); continue; }
    const pal = t.split(/\s+/); let s = 0, ok = true;
    for (const w of ws) {
      if (t.includes(w)) continue;
      const tol = w.length > 5 ? 2 : w.length > 3 ? 1 : 0; if (!tol) { ok = false; break; }
      const d = Math.min(...pal.map(x => Math.min(lev(w, x), lev(w, x.slice(0, w.length)))));
      if (d > tol) { ok = false; break; } s += d;
    }
    if (ok) parecidos.push({ b, exacto: false, s });
  }
  return exactos.concat(parecidos.sort((a, c) => a.s - c.s));
}
export const repintarSel = () => { if (sel) pinta(); };
