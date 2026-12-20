import { forma } from './formas.js';
import { cuerpo16, esVista16, VISTAS16 } from './vistas16.js';
import { enSeleccion, alternarSel, entrarSeleccion, iniciarPulsacion, repintarSel, buscarLibros } from './tanda12.js';
import { TIEMPOS } from './tanda17.js';
import { chipsActivos, avisoDatos, enlazaBiblio18, filaColecciones } from './biblio18.js';
import { momentosUsados, filtroOk, hayFiltro, filtros, generos, formatos, guardarComoColeccion, resalta, filaRecientes, conDeshacerOrden, iniciarTirar } from './tanda13.js';
import { pl } from './plural.js';
import { setStatus } from './state.js';
import { S, ST, cnt, byId, moveBook, moveToIndex, spineGeom, saveMeta, startManual, arrange, removePiso, reorderPisos, newId, pisoOf } from './state.js';
import { P, setPref } from './prefs.js';
import { $, $$, esc, ic, toast, toastAccion, reduce, openSheet, closeSheet, ilustVacia, viajar } from './ui.js';
import { openCover, openAdd, openSync } from './sheets.js';
import { spineStyle, spineInner, spineStyleClass } from './spine.js';
import { openScene } from './scene.js';
import { drawDetail } from './detail.js';
import { openPalette } from './palette.js';
import { OBJ, PISO_H } from './objects.js';
import { haptic } from './native.js';
import { ordenar, series as seriesMapa } from './orden.js';
import { visible } from './bloqueo.js';
import { smart, cumple } from './smart.js';
const nn = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const qMap = () => { const q = (S.ui.q || '').trim(); if (!q) return null; const m = new Set(buscarLibros(q, S.books.filter(visible)).map(x => x.b.id)); if (q.length > 3) { const k = nn(q); for (const n of S.notes) if (nn(n.text).includes(k) || nn(n.comment).includes(k)) m.add(n.bookId); } return m; };
const lista = () => { const m = qMap(); const l = ordenar(S.books.filter(b => visible(b) && (!m || m.has(b.id))), P.sort); return P.sort && P.sort !== 'orden' ? [...l.filter(b => b.fijo), ...l.filter(b => !b.fijo)] : l; };
const ORDENES = [['orden', 'Mi orden'], ['add', 'Recién añadidos'], ['t', 'Título'], ['p', 'Páginas'], ['r', 'Mejor valorados'], ['lec', 'Últimas lecturas'], ['color', 'Color'], ['serie', 'Serie'], ['autor', 'Autor']];
import { coverUrl } from './state.js';

export const isWide = () => innerWidth >= 1000;
const BOOKEND = 37;
let suppressClick = false;

function packRows(books, avail) {
  const rows = []; let cur = [], w = 0;
  for (const b of books) {
    const bw = spineGeom(b).w + 2;
    if (cur.length && w + bw > avail) { rows.push(cur); cur = []; w = 0; }
    cur.push(b); w += bw;
  }
  if (cur.length) rows.push(cur);
  return rows;
}
export const inCol = b => {
  const c = S.ui.col; if (c === null) return true; if (c === '_loan') return !!b.loan;
  if (String(c).startsWith('s:')) { const sc = smart().find(x => 's:' + x.id === c); return sc ? cumple(b, sc.r) : true; }
  return (b.cols || []).includes(c);
};
const stateOk = b => S.ui.filter === 'todos' || b.s === S.ui.filter;
const dimmed = b => !stateOk(b) || !inCol(b) || !filtroOk(b);
const hit = b => (S.ui.filter !== 'todos' || S.ui.col !== null || hayFiltro()) && !dimmed(b);

function spineHTML(b, extra = '') {
  const u = S.ui;
  return `<button class="spine ${spineStyleClass(b)} ${u.pick === b.id ? 'pick' : ''} ${u.sel === b.id ? 'sel' : ''} ${dimmed(b) ? 'dim' : ''} ${hit(b) ? 'hitb' : ''} ${u.lastOut === b.id ? 'lean' : ''} ${extra}" data-id="${b.id}" style="${spineStyle(b)}" aria-label="${esc(b.t)}, ${ST[b.s].n}">${spineInner(b)}</button>`;
}
const pisoBooks = (p, first) => { const m = qMap(); return ordenar(S.books.filter(b => visible(b) && (!m || m.has(b.id)) && (b.piso === p.id || (first && !S.meta.pisos.some(x => x.id === b.piso)))), P.sort); };
// Con orden por serie, cada saga lleva una pequeña separación y su nombre.
function conSeries(bs, mk) {
  if (P.sort !== 'serie') return bs.map(b => mk(b)).join('');
  const mapa = seriesMapa(); let prev = '', h = '';
  for (const b of bs) { const s = mapa.get(b.id)?.serie || ''; if (s && s !== prev) h += `<i class="sep" title="${esc(s)}"><em>${esc(s.slice(0, 18))}</em></i>`; prev = s; h += mk(b); }
  return h;
}

export function selectBook(id, ctx) {
  S.ui.sel = id;
  $$('#v-lib .spine, #v-lib .btile, #v-lib .lrow').forEach(e => e.classList.toggle('sel', +e.dataset.id === id));
  drawDetail(ctx);
}

export function drawLib(ctx) {
  const v = $('#v-lib'), u = S.ui, f = u.filter, view = P.view, manual = S.meta.mode === 'manual' && view === 'shelf';
  const FL = [['todos', 'Todos'], ['leyendo', 'Leyendo'], ['porleer', 'Por leer'], ['leido', 'Leído'], ['abandonado', 'Abandonado']];
  const count = k => k === 'todos' ? S.books.length : cnt(k);
  const avail = Math.max(200, v.clientWidth - 24 - 20 - 4 - BOOKEND);

  const armaCuerpo = () => {
  let body = '';
  if (!S.books.length) body = `<div class="welcome">${ilustVacia()}<h3>Tu estantería está vacía</h3>Agrega tu primer libro en EPUB, con el ISBN de un libro de papel o desde un archivo CSV.<ol class="pasos18"><li>Toca <b>Agregar libros</b>.</li><li>Elige un EPUB o escribe el ISBN del libro de papel.</li><li>Ábrelo y toca los bordes de la pantalla para pasar de página.</li></ol><button class="btn" id="regalo18" style="margin-top:14px">Probar con un clásico gratis</button></div>`;
  else if (esVista16(view)) body = cuerpo16(view, lista(), u);
  else if (view === 'shelf' && !manual) {
    body = packRows(lista(), avail).map(r => `<div class="shelfrow"><div class="shelf ${u.reorder ? 'reorder' : ''}">${conSeries(r, b => spineHTML(b))}<i class="bookend"></i></div><div class="board"></div></div>`).join('');
  } else if (view === 'shelf') {
    body = S.meta.pisos.map((p, i) => {
      const bs = pisoBooks(p, i === 0), tall = bs.filter(b => spineGeom(b).h > (PISO_H[p.h] || 196) - 14).length;
      return `<section class="piso" data-piso="${p.id}"><div class="plq"><button class="plate" data-pe="${p.id}" aria-label="Editar piso ${esc(p.n)}">${esc(p.n)}</button><em>${bs.length} ${bs.length === 1 ? 'libro' : 'libros'}${tall ? ` · ${tall} más alto${tall > 1 ? 's' : ''} que el piso` : ''}</em><span class="grow"></span><button class="mbtn" data-pe="${p.id}" aria-label="Opciones del piso">${ic('more')}</button></div>
        <div class="shelf h-${p.h || 'normal'} ${u.reorder ? 'reorder' : ''}" data-p="${p.id}">${conSeries(bs, b => spineHTML(b, spineGeom(b).h > (PISO_H[p.h] || 196) - 14 ? 'big' : '')) || '<div class="empty">Piso vacío. Mantén presionado un libro y arrástralo hasta aquí.</div>'}${p.o ? OBJ[p.o] : ''}<i class="bookend"></i></div><div class="board"></div></section>`;
    }).join('') + `<button class="addp" id="addp">${ic('plus')} Agregar piso</button>`;
  } else if (view === 'grid') {
    body = `<div class="cgrid">${lista().map(b => { const cu = coverUrl(b); return `<button class="btile ${u.sel === b.id ? 'sel' : ''} ${dimmed(b) ? 'dim' : ''}" data-id="${b.id}"><span class="cv" style="--c1:${b.c1 || '#555'};--forma:${forma(b)};${cu ? `--art:url('${cu}')` : ''}">${cu ? '' : `<span>${esc(b.t)}</span>`}</span><b>${esc(b.t)}</b><small>${esc(b.a)}</small><i class="tp" style="--w:${Math.round((b.r || 0) / b.p * 100)}%;--sc:${ST[b.s].c}"></i></button>`; }).join('')}</div>`;
  } else {
    body = `<div class="lrows">${lista().map(b => { const cu = coverUrl(b); return `<button class="lrow ${u.sel === b.id ? 'sel' : ''} ${dimmed(b) ? 'dim' : ''}" data-id="${b.id}"><span class="lc" style="--c1:${b.c1 || '#555'};--forma:${forma(b)};${cu ? `--art:url('${cu}')` : ''}"></span><span class="lt"><b>${resalta(b.t, u.q)}</b><small>${resalta(b.a, u.q)}</small></span><span class="spill" style="--c:${ST[b.s].c}"><i></i>${ST[b.s].n}</span><span class="lp">${b.p} págs.</span><span class="lb2"><i style="width:${Math.round((b.r || 0) / b.p * 100)}%"></i></span></button>`; }).join('')}</div>`;
  }
  if (u.q && S.books.length && !lista().length) body = `<div class="welcome"><h3>Nada con «${esc(u.q)}»</h3>Prueba con menos letras o con el autor.</div>`;
  else if (u.q) body = `<div class="small" style="padding:0 20px 8px">${pl(lista().length, 'libro', 'libros')}</div>` + body;
  return body;
  };
  const cols = [...S.meta.cols, ...smart().map(x => ({ id: 's:' + x.id, n: '✦ ' + x.n }))];
  v.innerHTML = `<div class="glow"></div>
  <div class="apphead"><div><h2>Mi biblioteca</h2><div class="sub">${pl(S.books.length, 'libro', 'libros')} · ${pl(cnt('leido'), 'leído', 'leídos')}</div></div>
    <div class="row" style="gap:8px"><button class="iconbtn" id="srch" aria-label="Buscar">${ic('search')}</button><button class="iconbtn" id="syn" aria-label="Sincronizar con Google Drive">${ic('cloud')}</button>
    <button class="iconbtn" id="selv" aria-label="Seleccionar libros" ${S.books.length < 2 ? 'hidden' : ''}>${ic('check')}</button>
    <button class="iconbtn" id="reo" aria-pressed="${u.reorder}" aria-label="Reordenar libros" ${S.books.length < 2 ? 'hidden' : ''}>${ic('move')}</button></div></div>
  ${S.books.length ? `<div class="tb"><div class="fbar"><div class="chips" id="chips"><span class="ind" id="ind"></span>${FL.map(([k, n]) => `<button class="chip" data-f="${k}" aria-pressed="${f === k}">${n} <em>${count(k)}</em></button>`).join('')}</div></div>
    <button class="chip estbtn" id="est" aria-haspopup="dialog">${FL.find(x => x[0] === f)?.[1] || 'Todos'} <em>${count(f)}</em> ▾</button>
    <button class="chip fbtn" id="flt" aria-label="Filtros y orden">${ic('list')} Filtros${(P.sort && P.sort !== 'orden') || u.col !== null || manual || hayFiltro() ? '<i class="fdot"></i>' : ''}</button><div class="vw" role="group" aria-label="Vista">${[['shelf', 'shelf', 'Estantería'], ['grid', 'grid', 'Portadas'], ['list', 'list', 'Lista']].map(([k, i, n]) => `<button data-v="${k}" aria-pressed="${view === k}" aria-label="${n}" title="${n}">${ic(i)}</button>`).join('')}</div></div>` : ''}
  ${S.books.length > 4 ? `<label class="msearch lsearch">${ic('search')}<input id="lq" type="search" placeholder="Buscar en mis libros…" value="${esc(u.q || '')}" autocomplete="off" aria-label="Buscar en mi biblioteca"></label>` : ''}
  <div id="lcol">${filaColecciones()}</div><div id="lact">${chipsActivos()}</div><div id="lavi">${u.q ? '' : avisoDatos()}</div>
  <div id="lrec">${u.q ? '' : filaRecientes()}</div>
  ${u.reorder ? `<div class="hint" style="margin:4px 20px 8px">${u.pick ? 'Ahora toca el libro donde quieres dejarlo.' : 'Toca un libro para levantarlo, o mantenlo presionado para arrastrarlo.'}</div>` : ''}
  <div id="lbody">${armaCuerpo()}</div>
  ${view === 'shelf' ? `<div class="shelfrow"><div class="shelf" style="align-items:center;height:150px"><div class="slots"><button class="slot" id="addBtn">${ic('plus')}Agregar libros</button></div></div><div class="board"></div></div>` : `<div style="padding:8px 18px 20px"><button class="slot" id="addBtn" style="height:90px;width:100%">${ic('plus')}Agregar libros</button></div>`}
  <div class="legend">${Object.values(ST).map(s => `<span><i style="--sc:${s.c}"></i>${s.n}</span>`).join('')}</div>`;

  // filtros: la píldora dorada se desliza
  const chips = $('#chips', v), ind = $('#ind', v);
  if (chips) {
    const moveInd = () => { const on = $('.chip[aria-pressed="true"]', chips); if (on) { ind.style.width = on.offsetWidth + 'px'; ind.style.transform = `translateX(${on.offsetLeft}px)`; } };
    const edges = () => { const m = chips.scrollWidth - chips.clientWidth; chips.style.setProperty('--fl', chips.scrollLeft > 4 ? '28px' : '0px'); chips.style.setProperty('--fr', chips.scrollLeft < m - 4 ? '34px' : '0px'); };
    chips.addEventListener('scroll', edges); edges();
    requestAnimationFrame(() => { moveInd(); requestAnimationFrame(() => ind.classList.add('go')); });
    $$('.chip', chips).forEach(c => c.onclick = () => {
      u.filter = c.dataset.f; $$('.chip', chips).forEach(x => x.setAttribute('aria-pressed', x === c)); moveInd();
      c.scrollIntoView({ inline: 'center', block: 'nearest', behavior: reduce ? 'auto' : 'smooth' });
      applyDim(v);
    });
  }
  $$('.vw button', v).forEach(b => b.onclick = () => { setPref('view', b.dataset.v); drawLib(ctx); });
  $('#est', v)?.addEventListener('click', () => {
    const o = openSheet(`<h3>Mostrar libros</h3><div class="mlist" style="margin-top:12px">${FL.map(([k, n]) => `<button class="ml" data-f="${k}" aria-pressed="${f === k}"><span class="mt"><b>${n}</b></span><span class="sub">${count(k)}</span></button>`).join('')}</div>`);
    $$('[data-f]', o).forEach(b => b.onclick = () => { u.filter = b.dataset.f; closeSheet(); drawLib(ctx); });
  });
  $('#flt', v)?.addEventListener('click', () => {
    const o = openSheet(`<h3>Filtros y orden</h3><div class="sub">Cambia cómo se ven y se ordenan tus libros.</div>
      <div class="lbl" style="margin-top:14px">Vista</div><div class="row" id="vwsel" style="gap:6px;margin-top:6px">${[['shelf', 'Estantería'], ['grid', 'Portadas'], ['list', 'Lista'], ...VISTAS16].map(([k, n]) => `<button class="chip" data-v="${k}" aria-pressed="${view === k}">${n}</button>`).join('')}</div>
      <div class="lbl" style="margin-top:14px">Orden</div><div class="row" id="ordseg" style="gap:6px;margin-top:6px">${ORDENES.map(([k, n]) => `<button class="chip" data-o="${k}" aria-pressed="${(P.sort || 'orden') === k}">${n}</button>`).join('')}</div>
      ${view === 'shelf' ? `<div class="lbl" style="margin-top:14px">Pisos</div><div class="row" style="gap:6px;margin-top:6px"><button class="chip" data-pm="auto" aria-pressed="${S.meta.mode !== 'manual'}">Automático</button><button class="chip" data-pm="manual" aria-pressed="${S.meta.mode === 'manual'}">Manual</button></div>` : ''}
      ${cols.length || S.books.some(b => b.loan) ? `<div class="lbl" style="margin-top:14px">Colección</div><div class="row" style="gap:6px;margin-top:6px;flex-wrap:wrap"><button class="chip" data-c="" aria-pressed="${u.col === null}">Todas</button>${cols.map(c => `<button class="chip" data-c="${c.id}" aria-pressed="${u.col === c.id}">${esc(c.n)}</button>`).join('')}${S.books.some(b => b.loan) ? `<button class="chip" data-c="_loan" aria-pressed="${u.col === '_loan'}">Prestados</button>` : ''}</div>` : ''}
      <div class="lbl" style="margin-top:14px">Filtrar</div><div class="row" id="filsel" style="gap:6px;margin-top:6px;flex-wrap:wrap"><button class="chip" data-fk="n" aria-pressed="${!!filtros().n}">★ 4 o más</button>${generos().map(g => `<button class="chip" data-fk="g" data-v="${esc(g)}" aria-pressed="${filtros().g === g}">${esc(g)}</button>`).join('')}${formatos().map(f2 => `<button class="chip" data-fk="f" data-v="${esc(f2)}" aria-pressed="${filtros().f === f2}">${esc(f2)}</button>`).join('')}</div>
      ${momentosUsados().length ? `<div class="lbl" style="margin-top:14px">Para qué momento</div><div class="row" id="momsel" style="gap:6px;margin-top:6px;flex-wrap:wrap">${momentosUsados().map(m => `<button class="chip" data-fk="m" data-v="${esc(m)}" aria-pressed="${filtros().m === m}">${esc(m)}</button>`).join('')}</div>` : ''}
      <div class="lbl" style="margin-top:14px">Tengo tiempo</div><div class="row" id="tmsel" style="gap:6px;margin-top:6px;flex-wrap:wrap">${TIEMPOS.map(([m, n]) => `<button class="chip" data-fk="t" data-v="${m}" aria-pressed="${String(filtros().t) === String(m)}">${n}</button>`).join('')}</div>
      <div class="row" style="margin-top:8px"><button class="chip" id="fgc" ${hayFiltro() || f !== 'todos' ? '' : 'hidden'}>＋ Guardar como colección inteligente</button></div>
      <div class="lbl" style="margin-top:14px">Libros recientes</div><div class="row" style="margin-top:6px"><button class="chip" id="recb" aria-pressed="${P.recientes !== false}">Mostrar «Abiertos hace poco» arriba</button></div>
      ${view !== 'shelf' ? `<div class="lbl" style="margin-top:14px">Tamaño</div><div class="row" id="dnsel" style="gap:6px;margin-top:6px">${[['c', 'Compacta'], ['n', 'Cómoda'], ['g', 'Grande']].map(([k, n]) => `<button class="chip" data-dn="${k}" aria-pressed="${(P.tam || 'n') === k}">${n}</button>`).join('')}</div>` : ''}
      <div class="lbl" style="margin-top:14px">Selección</div><div class="row" style="margin-top:6px"><button class="chip" id="selb">Seleccionar varios libros</button></div>
      <div class="row" style="margin-top:18px"><button class="btn" data-x>Listo</button></div>`);
    $$('[data-dn]', o).forEach(b => b.onclick = () => { setPref('tam', b.dataset.dn); closeSheet(); drawLib(ctx); });
    $$('[data-fk]', o).forEach(b => b.onclick = () => {
      const k = b.dataset.fk, f0 = { ...filtros() }, on = b.getAttribute('aria-pressed') !== 'true';
      if (k === 'n') f0.n = on; else f0[k] = on ? b.dataset.v : '';
      setPref('fil', f0); $$('[data-fk]', o).forEach(x => { const kk = x.dataset.fk; x.setAttribute('aria-pressed', kk === 'n' ? !!f0.n : f0[kk] === x.dataset.v); });
      applyDim(v); $('#fgc', o).hidden = !(hayFiltro() || u.filter !== 'todos'); $('#flt', v)?.classList.toggle('on', hayFiltro());
    });
    $('#fgc', o).onclick = () => guardarComoColeccion(u.filter);
    $('#recb', o).onclick = e => { setPref('recientes', P.recientes === false); e.currentTarget.setAttribute('aria-pressed', P.recientes !== false); $('#lrec', v).innerHTML = u.q ? '' : filaRecientes(); enlazaRec(); };
    $('#selb', o).onclick = () => { closeSheet(); entrarSeleccion(null); toast('Toca los libros que quieras'); };
    $$('#vwsel [data-v]', o).forEach(b => b.onclick = () => { setPref('view', b.dataset.v); closeSheet(); drawLib(ctx); });
    $$('[data-o]', o).forEach(b => b.onclick = () => { setPref('sort', b.dataset.o); if (b.dataset.o !== 'orden' && u.reorder) { u.reorder = false; u.pick = null; toast('Para mover libros a mano, vuelve a «Mi orden»'); } closeSheet(); drawLib(ctx); });
    $$('[data-c]', o).forEach(c => c.onclick = () => { u.col = c.dataset.c === '' ? null : c.dataset.c; $$('[data-c]', o).forEach(x => x.setAttribute('aria-pressed', x === c)); applyDim(v); $('#flt', v)?.classList.toggle('on', u.col !== null); });
    $$('[data-pm]', o).forEach(b => b.onclick = async () => {
      if (b.dataset.pm === 'manual' && S.meta.mode !== 'manual') { await startManual(packRows(S.books, avail)); toast('Ahora decides tú qué va en cada piso'); }
      else if (b.dataset.pm === 'auto' && S.meta.mode !== 'auto') { S.meta.mode = 'auto'; await saveMeta(); toast('Los pisos se llenan solos'); }
      closeSheet();
    });
  });
  $('#reo', v).onclick = () => { if (P.sort && P.sort !== 'orden' && !u.reorder) { setPref('sort', 'orden'); toast('Volvió «Mi orden» para que puedas mover libros'); } u.reorder = !u.reorder; u.pick = null; drawLib(ctx); };
  $$('#addBtn', v).forEach(b => b.onclick = openAdd);
  $('#syn', v).onclick = openSync;
  $('#srch', v).onclick = openPalette;
  $('#addp', v)?.addEventListener('click', async () => { S.meta.pisos.push({ id: newId(), n: 'Piso ' + (S.meta.pisos.length + 1), h: 'normal', o: '' }); await saveMeta(); setTimeout(() => { const m = $('#v-lib'); m.scrollTop = m.scrollHeight; }, 50); });
  $$('[data-pe]', v).forEach(b => b.onclick = () => openPisoSheet(b.dataset.pe));
  const open = (id, el) => {
    if (suppressClick) return;
    if (enSeleccion()) { alternarSel(id); return; }
    if (u.reorder) {
      (async () => {
        if (!u.pick) u.pick = id; else if (u.pick === id) u.pick = null; else { const de = u.pick; await conDeshacerOrden(() => moveBook(de, id)); u.pick = null; }
        drawLib(ctx);
      })(); return;
    }
    if (isWide()) selectBook(id, ctx);
    else if (el.classList.contains('spine')) openScene(id, el, ctx);
    else if (el.classList.contains('v16')) openCover(id, { openReader: ctx.openReader });
    else viajar(el.querySelector('.cv, .lc'), () => openCover(id, { openReader: ctx.openReader }));
  };
  const enlaza = () => { $$('[data-ts]', v).forEach(h => h.onclick = () => { const t = u.ts || { k: 't', d: 1 }; u.ts = { k: h.dataset.ts, d: t.k === h.dataset.ts ? -t.d : 1 }; drawLib(ctx); }); $$('[data-pais]', v).forEach(h => h.onclick = () => { u.pais = h.dataset.pais; drawLib(ctx); }); $$('.spine, .btile, .lrow, .v16', v).forEach(e => { e.onclick = () => open(+e.dataset.id, e); e.ondblclick = () => { if (isWide() && e.classList.contains('spine')) openScene(+e.dataset.id, e, ctx); }; }); };
  const enlazaRec = () => $$('#lrec .rec', v).forEach(r => r.onclick = () => { const b = byId(+r.dataset.id); if (!b) return; b.hasFile ? ctx.openReader(b.id) : ctx.openSheet(b.id); });
  enlaza(); enlazaRec(); enlazaBiblio18(v);
  $('#selv', v)?.addEventListener('click', () => { entrarSeleccion(null); toast('Toca los libros que quieras'); });
  let qt;
  $('#lq', v)?.addEventListener('input', e => {
    clearTimeout(qt); const val = e.target.value;
    qt = setTimeout(() => { u.q = val; $('#lbody', v).innerHTML = armaCuerpo(); $('#lrec', v).innerHTML = u.q.trim() ? '' : filaRecientes(); enlaza(); enlazaRec(); repintarSel(); }, 110);
  });
  if (!v._drag) { v._drag = true; setupDrag(v, ctx); setupTip(v); setupSwipe(v); }
  iniciarPulsacion(v); v.dataset.dens = P.tam || 'n'; repintarSel(); iniciarTirar(v);
  drawDetail(ctx);
}

// Una sola etiqueta compartida (en vez de una por libro): aparece al pasar el cursor por un lomo.
function setupTip(v) {
  if (!matchMedia('(hover:hover)').matches) return;
  let tip = $('#sptip'); if (!tip) { tip = document.createElement('div'); tip.id = 'sptip'; document.body.appendChild(tip); }
  v.addEventListener('pointerover', e => {
    const s = e.target.closest('.spine'); if (!s || s.classList.contains('drag')) return;
    const b = byId(+s.dataset.id); if (!b) return;
    tip.textContent = `${b.t} · ${b.p} págs.`;
    const r = s.getBoundingClientRect(), w = tip.offsetWidth;
    tip.style.left = Math.max(8, Math.min(innerWidth - w - 8, r.left + r.width / 2 - w / 2)) + 'px'; tip.style.top = Math.max(8, r.top - 44) + 'px';
    tip.classList.add('on');
  });
  v.addEventListener('pointerout', e => { if (e.target.closest('.spine')) tip.classList.remove('on'); });
  v.addEventListener('pointerdown', () => tip.classList.remove('on'));
}

function applyDim(v) {
  $$('.spine, .btile, .lrow', v).forEach(s => { const b = byId(+s.dataset.id); if (!b) return; s.classList.toggle('dim', dimmed(b)); s.classList.toggle('hitb', hit(b)); });
}

/* ---- Hoja de un piso: nombre, alto, objeto, orden y borrar ---- */
function openPisoSheet(id) {
  const p = pisoOf(id); if (!p) return;
  const i = S.meta.pisos.findIndex(x => x.id === id), n = S.meta.pisos.length;
  const o = openSheet(`<h3>Piso</h3><form class="form" id="pf">
    <label>Nombre<input name="n" maxlength="24" value="${esc(p.n)}"></label>
    <div><div class="small" style="margin-bottom:6px">Alto del piso</div><div class="seg" style="margin:0" id="ph">${[['bajo', 'Bajo'], ['normal', 'Normal'], ['alto', 'Alto']].map(([k, t]) => `<button type="button" data-h="${k}" aria-selected="${p.h === k}">${t}</button>`).join('')}</div></div>
    <div><div class="small" style="margin-bottom:6px">Objeto decorativo</div><div class="seg" style="margin:0;grid-template-columns:repeat(4,1fr)" id="po">${[['', 'Ninguno'], ['planta', 'Planta'], ['reloj', 'Reloj'], ['trofeo', 'Trofeo']].map(([k, t]) => `<button type="button" data-o="${k}" aria-selected="${(p.o || '') === k}">${t}</button>`).join('')}</div></div>
    <div class="row"><button class="btn" type="submit">Guardar</button><button class="btn ghost" type="button" id="up" ${i === 0 ? 'disabled' : ''}>Subir</button><button class="btn ghost" type="button" id="dn" ${i === n - 1 ? 'disabled' : ''}>Bajar</button>
      <button class="btn danger" type="button" id="del" ${n === 1 ? 'disabled' : ''}>Quitar piso</button></div></form>`);
  let h = p.h || 'normal', ob = p.o || '';
  $$('#ph button', o).forEach(b => b.onclick = () => { h = b.dataset.h; $$('#ph button', o).forEach(x => x.setAttribute('aria-selected', x === b)); });
  $$('#po button', o).forEach(b => b.onclick = () => { ob = b.dataset.o; $$('#po button', o).forEach(x => x.setAttribute('aria-selected', x === b)); });
  $('#pf', o).onsubmit = async e => { e.preventDefault(); p.n = (new FormData(e.target).get('n') || '').trim() || p.n; p.h = h; p.o = ob; await saveMeta(); closeSheet(); };
  const move = async d => { const ids = S.meta.pisos.map(x => x.id); const j = ids.indexOf(id); [ids[j], ids[j + d]] = [ids[j + d], ids[j]]; await reorderPisos(ids); closeSheet(); };
  $('#up', o).onclick = () => move(-1); $('#dn', o).onclick = () => move(1);
  let armed = false;
  $('#del', o).onclick = async ev => { if (!armed) { armed = true; ev.currentTarget.textContent = 'Toca otra vez: sus libros pasan al piso vecino'; return; } await removePiso(id); closeSheet(); };
}

/* ---- Arrastrar para reordenar: mantén presionado un libro, llévalo (incluso a otro piso) y suéltalo en el hueco ---- */
function setupDrag(v, ctx) {
  let drag = null;
  v.addEventListener('pointerdown', e => {
    const el = e.target.closest('.spine');
    if (!el || drag || e.button > 0 || enSeleccion()) return;
    const sx = e.clientX, sy = e.clientY;
    const timer = setTimeout(() => { cleanup(); begin(el, sx, sy); }, reduce ? 0 : 230);
    const cleanup = () => { clearTimeout(timer); removeEventListener('pointerup', cleanup); removeEventListener('pointercancel', cleanup); removeEventListener('pointermove', mv); };
    const mv = ev => { if (Math.hypot(ev.clientX - sx, ev.clientY - sy) > 9) cleanup(); };
    addEventListener('pointerup', cleanup); addEventListener('pointercancel', cleanup); addEventListener('pointermove', mv);
  });
  function begin(el, sx, sy) {
    const r = el.getBoundingClientRect(), ph = document.createElement('div');
    ph.className = 'ph'; ph.style.width = r.width + 'px'; ph.style.height = r.height + 'px'; ph.innerHTML = '<span class="pos"></span>';
    el.parentElement.insertBefore(ph, el); el.classList.add('drag');
    Object.assign(el.style, { left: r.left + 'px', top: r.top + 'px', width: r.width + 'px', height: r.height + 'px' });
    const offX = sx - r.left, offY = sy - r.top;
    drag = { el, ph }; suppressClick = true; document.body.style.userSelect = 'none';
    haptic('pesado');
    const spines = () => $$('.spine', v).filter(s => s !== el);
    const label = () => { const all = $$('.spine, .ph', v).filter(c => c !== el); ph.firstChild.textContent = (all.indexOf(ph) + 1) + '.º'; };
    label();
    let lastY = sy;
    const nextOf = () => { let n = ph.nextElementSibling; if (n === el) n = n.nextElementSibling; return n; };
    const place = (cx, cy) => {
      const rows = $$('.shelf', v).filter(s => s.querySelector('.bookend'));
      let row = rows[0], best = 1e9;
      for (const s of rows) { const b = s.getBoundingClientRect(), d = cy < b.top ? b.top - cy : cy > b.bottom ? cy - b.bottom : 0; if (d < best) { best = d; row = s; } }
      row.querySelector('.empty')?.style.setProperty('display', 'none');
      let before = null;
      for (const s of $$('.spine', row).filter(x => x !== el)) { const b = s.getBoundingClientRect(); if (cx < b.left + b.width / 2) { before = s; break; } }
      const tgt = before || row.querySelector('.bookend');
      if (row === ph.parentElement && nextOf() === tgt) return;
      const first = new Map(spines().map(s => [s, s.getBoundingClientRect()]));
      row.insertBefore(ph, tgt); label();
      if (!reduce) spines().forEach(s => {
        const a = first.get(s), b = s.getBoundingClientRect(), dx = a.left - b.left, dy = a.top - b.top;
        if (dx || dy) { s.style.transition = 'none'; s.style.translate = `${dx}px ${dy}px`; s.getBoundingClientRect(); s.style.transition = 'translate .2s cubic-bezier(.2,.8,.3,1)'; s.style.translate = ''; setTimeout(() => { s.style.transition = ''; }, 230); }
      });
    };
    // el libro sigue al dedo en cada evento, pero el cálculo de dónde cae se hace una vez por cuadro
    let pend = null;
    const move = ev => {
      lastY = ev.clientY; el.style.left = (ev.clientX - offX) + 'px'; el.style.top = (ev.clientY - offY) + 'px';
      if (pend) { pend.x = ev.clientX; pend.y = ev.clientY; return; }
      pend = { x: ev.clientX, y: ev.clientY };
      requestAnimationFrame(() => { const p = pend; pend = null; if (p && drag) place(p.x - offX + r.width / 2, p.y); });
    };
    let raf = 0;
    const scroll = () => { const vb = v.getBoundingClientRect(); if (lastY < vb.top + 90) v.scrollTop -= 9; else if (lastY > vb.bottom - 90) v.scrollTop += 9; raf = requestAnimationFrame(scroll); };
    raf = requestAnimationFrame(scroll);
    const prevent = ev => ev.preventDefault();
    addEventListener('touchmove', prevent, { passive: false });
    const up = async () => {
      removeEventListener('pointermove', move); removeEventListener('pointerup', up); removeEventListener('pointercancel', up); removeEventListener('touchmove', prevent);
      cancelAnimationFrame(raf);
      const all = $$('.spine, .ph', v).filter(c => c !== el), idx = all.indexOf(ph), pr = ph.getBoundingClientRect();
      const fin = async () => {
        haptic('tick');
        document.body.style.userSelect = ''; drag = null; setTimeout(() => { suppressClick = false; }, 350);
        if (S.meta.mode === 'manual' && P.view === 'shelf') {
          const id = +el.dataset.id, plan = $$('.piso', v).map(sec => ({ pisoId: sec.dataset.piso, ids: [...$('.shelf', sec).children].map(c => c === ph ? id : (c.classList.contains('spine') && c !== el ? +c.dataset.id : null)).filter(x => x !== null) }));
          await conDeshacerOrden(() => arrange(plan));
        } else await conDeshacerOrden(() => moveToIndex(+el.dataset.id, idx));
      };
      if (reduce) return fin();
      const cur = el.getBoundingClientRect();
      const a = el.animate([{ left: cur.left + 'px', top: cur.top + 'px', transform: 'translateY(-14px) rotate(3deg)' }, { left: pr.left + 'px', top: pr.top + 'px', transform: 'none' }], { duration: 220, easing: 'cubic-bezier(.2,.8,.3,1)', fill: 'forwards' });
      a.onfinish = fin;
    };
    addEventListener('pointermove', move); addEventListener('pointerup', up); addEventListener('pointercancel', up);
  }
}


/* ---- Deslizar un libro de la lista o de las portadas: a la derecha = Leído, a la izquierda = Por leer (con Deshacer) ---- */
function setupSwipe(v) {
  v.addEventListener('pointerdown', e => {
    const el = e.target.closest('.lrow, .btile'); if (!el || e.pointerType === 'mouse' || e.button > 0 || enSeleccion()) return;
    const sx = e.clientX, sy = e.clientY, w = el.getBoundingClientRect().width; let on = false, dx = 0;
    const mv = ev => {
      dx = ev.clientX - sx; const dy = ev.clientY - sy;
      if (!on) { if (Math.abs(dx) > 14 && Math.abs(dx) > Math.abs(dy) * 1.6) { on = true; el.style.transition = 'none'; try { el.setPointerCapture(ev.pointerId); } catch { } } else if (Math.abs(dy) > 12) return end(); else return; }
      el.style.transform = `translateX(${dx * .85}px)`; el.style.opacity = String(1 - Math.min(.45, Math.abs(dx) / w * .8));
      el.style.background = dx > 0 ? 'color-mix(in srgb,#2FA66B 30%,transparent)' : 'color-mix(in srgb,#8A9794 30%,transparent)';
    };
    const end = async () => {
      removeEventListener('pointermove', mv); removeEventListener('pointerup', end); removeEventListener('pointercancel', end);
      if (!on) return;
      el.addEventListener('click', ev => { ev.stopPropagation(); ev.preventDefault(); }, { capture: true, once: true });   // que el gesto no abra el libro
      const b = byId(+el.dataset.id), hecho = Math.abs(dx) > Math.min(110, w * .35);
      el.style.transition = 'transform .2s,opacity .2s,background .2s'; el.style.transform = ''; el.style.opacity = ''; el.style.background = '';
      if (!hecho || !b) return;
      const antes = { s: b.s, st: b.st, en: b.en, r: b.r, progress: b.progress, cfi: b.cfi }, nuevo = dx > 0 ? 'leido' : 'porleer';
      if (antes.s === nuevo) return toast(dx > 0 ? 'Ya estaba como leído' : 'Ya estaba en «Por leer»');
      haptic('exito'); await setStatus(b, nuevo);
      toastAccion(nuevo === 'leido' ? `«${b.t}» marcado como leído` : `«${b.t}» pasó a «Por leer»`, 'Deshacer', async () => { Object.assign(b, antes); const { saveBook } = await import('./state.js'); await saveBook(b); });
    };
    addEventListener('pointermove', mv); addEventListener('pointerup', end); addEventListener('pointercancel', end);
  });
}
