import { activaEdicion } from './tanda13.js';
import { fichaAutor, fichaExtra, enlazaFicha } from './ficha16.js';
import { ficha17, enlaza17 } from './tanda17.js';
import { copia, restaurar, duplicadoDe, avisarDuplicado, unirEn } from './tanda12.js';
import { forma } from './formas.js';
import { pl } from './plural.js';
import { importarDocumento, tipoDe, importarAudio } from './documentos.js';
import { abrirCatalogo, disponible as hayCatalogo } from './catalogo.js';
import { S, ST, FORMATS, MODELOS, byId, coverUrl, addBook, saveBook, removeBook, recuperar, setStatus, addPages, today, fd, emit } from './state.js';
import { $, $$, esc, ic, openSheet, closeSheet, toast, toastAccion } from './ui.js';
import { coverColors, fallbackColors } from './color.js';
import { lookupISBN, canScan, startScan } from './isbn.js';
import { shrinkImage } from './color.js';
import { getClientId, setClientId, isEnabled, lastSync, hasToken, connect, syncNow, disable as disableSync } from './sync.js';

export function coverFace(b, cls = 'cover') {
  const u = coverUrl(b);
  const style = `--forma:${forma(b)};--c1:${b.c1 || '#555'};--tx:${b.dark === false ? '#1b1b1b' : '#F6F0E2'}`;
  if (u) return `<div class="${cls} img" style="${style}"><img src="${u}" alt="Portada de ${esc(b.t)}"></div>`;
  return `<div class="${cls}" style="${style}"><small>${esc(b.f)}</small><b>${esc(b.t)}</b><small>${esc(b.a)}</small></div>`;
}
export function miniFace(b) {
  const u = coverUrl(b);
  return `<div class="mini" style="--c1:${b.c1 || '#555'};--tx:${b.dark === false ? '#1b1b1b' : '#F6F0E2'}">${u ? `<img src="${u}" alt="">` : esc((b.t || '?')[0])}</div>`;
}
export function datesLine(b) {
  if (b.s === 'porleer') return 'Aún sin empezar';
  if (b.s === 'leyendo') return `Empezó el ${fd(b.st)}`;
  if (b.s === 'leido') return `${fd(b.st)} → ${fd(b.en)}`;
  return `Empezó el ${fd(b.st)} · lo dejó el ${fd(b.en)}`;
}

/* ---------- Ficha del libro ---------- */
const RTAGS = ['Lo recomendaría', 'Para releer', 'Me cambió la forma de pensar', 'Largo pero valió la pena'];
import { pestanas, cierreLibro } from './ficha18.js';
export function openCover(id, { onClose, openReader } = {}) {
  const b = byId(id); if (!b) return;
  const pct = Math.round((b.r || 0) / b.p * 100), canRead = b.hasFile;
  const stars = n => [1, 2, 3, 4, 5].map(i => `<button type="button" class="${i <= n ? 'on' : ''}" data-s="${i}" aria-label="${i} ${i === 1 ? 'estrella' : 'estrellas'}">★</button>`).join('');
  const o = openSheet(`
    <div class="stagebook">${coverFace(b)}
      <div style="min-width:0;padding-bottom:4px"><h3><span class="ed" data-f="t" title="Toca para corregir">${esc(b.t)}</span></h3><div class="sub"><span class="ed" data-f="a" title="Toca para corregir">${esc(b.a)}</span></div>
      <div style="margin-top:10px"><select id="est" aria-label="Estado">${Object.entries(ST).map(([k, v]) => `<option value="${k}" ${k === b.s ? 'selected' : ''}>${v.n}</option>`).join('')}</select></div></div></div>
    <dl class="kv"><dt>Formato</dt><dd>${esc(b.f)}</dd><dt>Páginas</dt><dd>${b.r || 0} de <span class="ed" data-f="p" title="Toca para corregir">${b.p}</span>${b.hasFile ? ' (estimadas)' : ''}</dd>
      ${b.st ? `<dt>Empezó</dt><dd>${fd(b.st)}</dd>` : ''}${b.en && b.s === 'leido' ? `<dt>Terminó</dt><dd>${fd(b.en)}</dd>` : ''}${b.en && b.s === 'abandonado' ? `<dt>Lo dejó</dt><dd>${fd(b.en)}</dd>` : ''}${b.loan ? `<dt>Prestado a</dt><dd>${esc(b.loan.to)}</dd>` : ''}</dl>
    ${fichaAutor(b)}
    <div class="pbar" style="margin:12px 0 16px"><i style="width:${pct}%"></i></div>
    ${canRead ? '' : `<div class="form" style="margin:0 0 14px"><label>¿Hasta qué página llegaste?<div class="row" style="flex-wrap:nowrap"><input id="pg" type="number" min="0" max="${b.p}" value="${b.r || 0}" inputmode="numeric"><button class="btn" id="savepg" style="flex:none">Guardar</button></div></label></div>`}
    <div class="row" style="margin-bottom:16px">${canRead ? `<button class="btn" id="op">${ic('book')}${b.progress > 0 && b.s !== 'leido' ? 'Continuar leyendo' : 'Abrir en el lector'}</button>` : ''}<button class="btn ghost" id="ed">${ic('edit')}Editar</button></div>
    <div class="rvbox"><h4>Tu reseña <span class="small">(solo para ti)</span></h4><div class="starsb" id="stb">${stars(b.rating || 0)}</div>
      <div class="rchips" id="rch">${RTAGS.map(t => `<button type="button" aria-pressed="${(b.rtags || []).includes(t)}">${t}</button>`).join('')}</div>
      <textarea id="rv" rows="3" maxlength="800" placeholder="Lo que me dejó este libro…" aria-label="Reseña">${esc(b.rev || '')}</textarea></div>
    <div class="rvbox"><h4>Colecciones y serie</h4>
      ${S.meta.cols.length ? `<div class="rchips" id="cch">${S.meta.cols.map(c => `<button type="button" data-c="${c.id}" aria-pressed="${(b.cols || []).includes(c.id)}">${esc(c.n)}</button>`).join('')}</div>` : '<div class="small">Crea colecciones en Más → Colecciones y préstamos.</div>'}
      <label class="inl2">Serie o saga<input id="ser" value="${esc(b.series || '')}" placeholder="Ej. Saga Dune" maxlength="40"></label>
      ${S.meta.mode === 'manual' && S.meta.pisos.length ? `<label class="inl2">Piso<select id="pis">${S.meta.pisos.map(p => `<option value="${p.id}" ${b.piso === p.id ? 'selected' : ''}>${esc(p.n)}</option>`).join('')}</select></label>` : ''}</div>
    ${fichaExtra(b)}${ficha17(b)}`, { onClose });
  activaEdicion(o, b); enlazaFicha(o, b); enlaza17(o, b); o._bid = b.id; pestanas(o);
  $('#op', o)?.addEventListener('click', () => { closeSheet(); openReader(b.id); });
  $('#ed', o).addEventListener('click', () => { closeSheet(); openEdit(b.id); });
  $('#est', o).addEventListener('change', async e => { const antes = copia(b); await setStatus(b, e.target.value); if (e.target.value === 'leido' && !antes.rating) setTimeout(() => cierreLibro(b), 350); toastAccion('Estado actualizado', 'Deshacer', async () => { await restaurar(b, antes); const sl = $('#sheet #est'); if (sl) sl.value = b.s; }); });
  $('#stb', o).addEventListener('click', async e => { const s = e.target.closest('[data-s]'); if (!s) return; const n = +s.dataset.s; b.rating = b.rating === n ? 0 : n; $('#stb', o).innerHTML = stars(b.rating); await saveBook(b); });
  $('#rch', o).addEventListener('click', async e => { const t = e.target.closest('button'); if (!t) return; const on = t.getAttribute('aria-pressed') !== 'true'; t.setAttribute('aria-pressed', on); const k = t.textContent; b.rtags = (b.rtags || []).filter(x => x !== k); if (on) b.rtags.push(k); await saveBook(b); });
  $('#rv', o).addEventListener('change', async e => { b.rev = e.target.value.trim(); await saveBook(b); });
  $('#cch', o)?.addEventListener('click', async e => { const t = e.target.closest('[data-c]'); if (!t) return; const on = t.getAttribute('aria-pressed') !== 'true'; t.setAttribute('aria-pressed', on); const id = t.dataset.c; b.cols = (b.cols || []).filter(x => x !== id); if (on) b.cols.push(id); await saveBook(b); });
  $('#ser', o).addEventListener('change', async e => { b.series = e.target.value.trim(); await saveBook(b); });
  $('#pis', o)?.addEventListener('change', async e => { const antes = copia(b); b.piso = e.target.value; await saveBook(b); toastAccion('Cambiaste de piso', 'Deshacer', async () => { await restaurar(b, antes); const sl = $('#pis'); if (sl) sl.value = b.piso || ''; }); });
  $('#savepg', o)?.addEventListener('click', async () => {
    const v = Math.min(b.p, Math.max(0, +$('#pg', o).value || 0));
    if (v > (b.r || 0)) await addPages(b.id, v - (b.r || 0));
    b.r = v; b.progress = v / b.p;
    if (v > 0 && b.s === 'porleer') { b.s = 'leyendo'; b.st = today(); }
    if (v >= b.p && b.s !== 'leido') { await setStatus(b, 'leido'); toast('¡Terminado! Quedó en leídos.'); setTimeout(() => cierreLibro(b), 600); } else { await saveBook(b); toast('Avance guardado'); }
    closeSheet(); onClose && onClose();
  });
}

/* ---------- Agregar libros: EPUB, ISBN o a mano ---------- */
export function openAdd(mode) {
  const o = openSheet(`<h3>Agregar libros</h3><div class="sub">Con un EPUB la app toma sola el título, el autor, la portada y la sinopsis, y lo puedes leer aquí mismo.</div>
    <div class="imp" id="drop">${ic('file')}<div style="margin:6px 0 12px">Arrastra tus archivos aquí<br>EPUB, PDF, cómics (CBZ) o audiolibros</div>
      <button class="btn" id="pickf">Elegir archivos</button><input id="fi" type="file" accept=".epub,.pdf,.cbz,.zip,.m4b,.mp3,.m4a,.ogg,.opus,application/epub+zip,application/pdf,audio/*" multiple hidden></div>
    ${hayCatalogo() ? `<button class="btn ghost" id="catb" style="width:100%;margin-bottom:10px">Clásicos gratis (catálogo)</button>` : ''}
    <div id="log"></div>
    <div class="rvbox" id="isbnc"><h4>Libro de papel · ISBN</h4><div class="sub">El ISBN está en la contraportada, junto al código de barras. Los datos vienen de Open Library, gratis.</div>
      <div class="isbnrow"><input id="isbn" inputmode="numeric" placeholder="Escribe o pega el ISBN" aria-label="ISBN" autocomplete="off"><button class="btn" id="isbnGo">Buscar</button></div>
      ${canScan() ? `<button class="btn ghost" id="scanBtn" style="width:100%;margin-top:8px">${ic('camera')}Escanear con la cámara</button>${window.AndroidApp?.escanearIsbn ? `<label class="chk2"><input type="checkbox" id="rafaga"> Modo ráfaga: agregar cada libro escaneado y seguir con el siguiente</label>` : ''}` : '<div class="small" style="margin-top:6px">Este navegador no lee códigos de barras: escribe el número.</div>'}
      <div class="cam" id="cam" hidden><video id="vid" muted playsinline></video><div class="frame"><i></i><i></i><i></i><i></i></div><div class="scan"></div><div class="msg" id="camMsg">Apunta al código de barras</div><button class="shut" id="camStop">Cancelar</button></div>
      <div id="isbnRes"></div></div>
    <button class="btn ghost" id="manual" style="width:100%">Agregar sin archivo (audiolibro u otro)</button>`);
  const fi = $('#fi', o), drop = $('#drop', o), log = $('#log', o);
  $('#pickf', o).onclick = () => fi.click();
  $('#manual', o).onclick = () => { closeSheet(); openEdit(null); };
  $('#catb', o)?.addEventListener('click', () => { closeSheet(); abrirCatalogo(); });
  fi.onchange = () => run([...fi.files]);
  ['dragover', 'dragenter'].forEach(ev => drop.addEventListener(ev, e => { e.preventDefault(); drop.classList.add('over'); }));
  ['dragleave', 'drop'].forEach(ev => drop.addEventListener(ev, e => { e.preventDefault(); drop.classList.remove('over'); }));
  drop.addEventListener('drop', e => run([...e.dataTransfer.files]));
  let corriendo = false;
  async function run(files) {
    files = files.filter(f => tipoDe(f) && tipoDe(f) !== 'txt');
    if (!files.length) return toast('Elige archivos EPUB, PDF, CBZ o de audio');
    const audios = files.filter(f => tipoDe(f) === 'audio'); if (audios.length > 1) files = files.filter(f => tipoDe(f) !== 'audio').concat([{ __audios: audios, name: audios[0].name }]);
    if (corriendo) return toast('Espera: todavía se están agregando libros');
    corriendo = true;
    const res = { nuevo: 0, repetido: 0, fallo: [] }, resumen = document.createElement('div'); resumen.className = 'found'; log.prepend(resumen);
    const avance = i => { resumen.innerHTML = `<span class="spin"></span><div class="small"><b>Libro ${Math.min(i + 1, files.length)} de ${files.length}</b> · ${res.nuevo} agregados · ${res.repetido} ya estaban${res.fallo.length ? ` · ${res.fallo.length} con error` : ''}</div>`; };
    for (let i = 0; i < files.length; i++) {
      const f = files[i]; avance(i);
      const row = document.createElement('div'); row.className = 'found';
      row.innerHTML = `<span class="spin"></span><div style="min-width:0"><b>${esc(f.name)}</b><div class="small" data-s>Leyendo el libro…</div></div>`;
      resumen.after(row);
      try {
        const r = f.__audios ? await importarAudio(f.__audios) : await importarDocumento(f, p => { row.querySelector('[data-s]').textContent = `Contando páginas… ${Math.round(p * 100)} %`; });
        if (r.estado === 'nuevo') { res.nuevo++; row.innerHTML = `${miniFace(r.libro)}<div style="min-width:0"><b>${esc(r.libro.t)}</b><div class="small">${esc(r.libro.a)} · ${r.libro.p} págs. estimadas</div></div>`; }
        else { res.repetido++; row.innerHTML = `${miniFace(r.libro)}<div style="min-width:0"><b>${esc(r.libro.t)}</b><div class="small">Ya lo tenías: no se agregó otra vez</div></div>`; }
      } catch (err) {
        console.error(err); res.fallo.push(f.name);
        row.innerHTML = `<div><b>${esc(f.name)}</b><div class="small" style="color:var(--bad)">No se pudo leer este archivo. ¿Es un EPUB válido?</div></div>`;
      }
      await new Promise(r => setTimeout(r, 30));   // deja respirar a la pantalla entre libros
    }
    corriendo = false;
    resumen.innerHTML = `<div class="small"><b>Listo.</b> ${res.nuevo} agregados · ${res.repetido} ya estaban${res.fallo.length ? ` · ${res.fallo.length} con error (${res.fallo.slice(0, 3).map(esc).join(', ')}${res.fallo.length > 3 ? '…' : ''})` : ''}</div>`;
    fi.value = '';
    toast(res.nuevo ? `${pl(res.nuevo, 'libro agregado', 'libros agregados')}` : 'No hubo libros nuevos');
  }
  // ISBN: búsqueda por número o con la cámara
  const res = $('#isbnRes', o); let stopCam = null;
  const stop = () => { stopCam && stopCam(); stopCam = null; $('#cam', o).hidden = true; $('#cam', o).classList.remove('scanning'); };
  let rafagaN = 0;
  // Ráfaga: se busca el ISBN, se agrega a «Por leer» y se vuelve a abrir el escáner para el siguiente.
  async function agregarRafaga(code) {
    try {
      const d = await lookupISBN(code), col = d.cover ? await coverColors(d.cover, d.title) : fallbackColors(d.title);
      if (S.books.some(x => x.isbn && x.isbn === d.isbn)) toast(`«${d.title}» ya estaba`);
      else { await addBook({ t: d.title, a: d.author, p: d.pages || 250, f: 'Papel', cover: d.cover, syn: d.syn, isbn: d.isbn, hasFile: false, ...col }); rafagaN++; toast(`Agregado: ${d.title}`); }
    } catch (e) { toast(e.message || 'No encontré ese ISBN'); }
    setTimeout(() => window.AndroidApp.escanearIsbn(), 900);
  }
  async function find(code) {
    stop(); res.innerHTML = `<div class="found"><span class="spin"></span><div class="small">Buscando ${esc(code)}…</div></div>`;
    try {
      const d = await lookupISBN(code), col = d.cover ? await coverColors(d.cover, d.title) : fallbackColors(d.title), cu = d.cover ? URL.createObjectURL(d.cover) : null;
      res.innerHTML = `<div class="found"><div class="cover ${cu ? 'img' : ''}" style="--c1:${col.c1};--tx:#F6F0E2">${cu ? `<img src="${cu}" alt="">` : `<b>${esc(d.title)}</b>`}</div><div style="min-width:0;flex:1"><b>${esc(d.title)}</b><div class="small">${esc(d.author)}</div>
        <label class="inl2" style="margin-top:8px">Páginas<input id="ipg" type="number" min="1" value="${d.pages || 250}" inputmode="numeric"></label>${d.pages ? '' : '<div class="small">Open Library no trae las páginas; ajústalas si lo sabes.</div>'}
        <button class="btn" id="isbnAdd" style="margin-top:10px">Agregar a «Por leer»</button></div></div>`;
      $('#isbnAdd', o).onclick = async () => {
        const dup = duplicadoDe(d.title, d.author);
        if (dup) {
          const r = await avisarDuplicado(dup);
          if (r === 'ir') { const { openReader } = await import('./reader.js'); openCover(dup.id, { openReader }); return; }
          if (r === 'unir') { await unirEn(dup, { cover: d.cover, syn: d.syn, isbn: d.isbn, p: d.pages, ...col }); toast('Unido con el que ya tenías'); return; }
          if (r !== 'igual') return;
        }
        const nb = await addBook({ t: d.title, a: d.author, p: Math.max(1, +$('#ipg', o).value || 250), f: 'Papel', cover: d.cover, syn: d.syn, isbn: d.isbn, hasFile: false, ...col });
        res.innerHTML = `<div class="found">${miniFace(nb)}<div><b>${esc(nb.t)}</b><div class="small">Agregado a tu estantería</div></div></div>`; $('#isbn', o).value = ''; toast('Libro agregado');
      };
    } catch (e) { res.innerHTML = `<div class="small" style="color:var(--bad);margin-top:8px">${esc(e.message)}</div>`; }
  }
  $('#isbnGo', o).onclick = () => find($('#isbn', o).value);
  $('#isbn', o).addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); find($('#isbn', o).value); } });
  $('#scanBtn', o)?.addEventListener('click', async () => {
    if (window.AndroidApp?.escanearIsbn) {            // dentro de la app: escáner de Google
      window.__isbnEscaneado = code => ($('#rafaga', o)?.checked ? agregarRafaga(code) : find(code));
      window.__isbnCancelado = () => { if (rafagaN) { toast(`${rafagaN} ${rafagaN === 1 ? 'libro agregado' : 'libros agregados'}`); rafagaN = 0; } };
      window.__isbnError = () => { res.innerHTML = `<div class="small" style="color:var(--bad);margin-top:8px">No pude abrir el escáner. Escribe el número.</div>`; };
      window.AndroidApp.escanearIsbn(); return;
    }
    const cam = $('#cam', o); cam.hidden = false; cam.classList.add('scanning'); $('#camMsg', o).textContent = 'Apunta al código de barras';
    try { stopCam = await startScan($('#vid', o), code => { $('#camMsg', o).textContent = 'Código detectado'; try { navigator.vibrate && navigator.vibrate(12); } catch { } find(code); }, () => document.body.contains(o)); }
    catch (e) { stop(); res.innerHTML = `<div class="small" style="color:var(--bad);margin-top:8px">No pude abrir la cámara. Revisa el permiso o escribe el número.</div>`; }
  });
  $('#camStop', o)?.addEventListener('click', stop);
  if (mode === 'isbn') { setTimeout(() => { $('#isbnc', o).scrollIntoView({ block: 'center' }); $('#scanBtn', o) ? $('#scanBtn', o).click() : $('#isbn', o).focus(); }, 250); }
  if (mode === 'manual') { closeSheet(); openEdit(null); }
}

/* ---------- Sincronización ---------- */
export function openSync() {
  const draw = (msg = '') => {
    const cid = getClientId(), on = isEnabled(), ls = lastSync();
    const o = openSync._o && document.body.contains(openSync._o) ? openSync._o : (openSync._o = openSheet('<div id="sy"></div>'));
    $('#sy', o).innerHTML = `<h3>Sincronizar con Google Drive</h3>
      <div class="sub">Tu biblioteca, tus fechas, tus frases y tus EPUB quedan guardados en una carpeta oculta de tu Drive, para verlos igual en el PC y en el teléfono. Solo esta app puede leerla.</div>
      ${cid ? '' : `<form class="form" id="cidf"><label>ID de cliente de Google<input id="cid" required placeholder="123456-abc.apps.googleusercontent.com" autocomplete="off"></label><button class="btn" type="submit">Guardar</button><div class="small">Se crea una sola vez; los pasos están en el archivo GUIA_SINCRONIZACION.md.</div></form>`}
      ${cid ? `<div class="note" style="margin:14px 0">${on ? (ls ? `Última sincronización: ${new Date(ls).toLocaleString('es-CL')}` : 'Conectado. Aún no se ha sincronizado.') : 'Sin conectar.'}</div>
        <div id="sst" class="small" style="min-height:20px;margin-bottom:10px">${esc(msg)}</div>
        <div class="row"><button class="btn" id="go">${on ? 'Sincronizar ahora' : 'Conectar con Google'}</button>
          ${on ? '<button class="btn ghost" id="off">Desconectar</button>' : ''}<button class="btn ghost" id="chg">Cambiar ID</button></div>` : ''}`;
    $('#cidf', o)?.addEventListener('submit', e => { e.preventDefault(); setClientId($('#cid', o).value); draw(); });
    $('#chg', o)?.addEventListener('click', () => { setClientId(''); draw(); });
    $('#off', o)?.addEventListener('click', () => { disableSync(); draw('Desconectado. Lo que ya está en Drive se conserva.'); });
    $('#go', o)?.addEventListener('click', async () => {
      const st = t => { const el = $('#sst', o); if (el) el.textContent = t; };
      try { if (!hasToken()) { st('Abriendo Google…'); await connect(true); } await syncNow(st); toast('Biblioteca sincronizada'); draw('Listo.'); }
      catch (err) { console.error(err); st(err.message || 'No se pudo sincronizar'); }
    });
  };
  draw();
}

/* ---------- Crear / editar ---------- */
export function openEdit(id) {
  const b = id ? byId(id) : { t: '', a: '', p: 250, f: 'Papel', s: 'porleer', r: 0, st: null, en: null };
  const o = openSheet(`<h3>${id ? 'Editar libro' : 'Libro nuevo'}</h3>
    <form class="form" id="f">
      <label>Título<input name="t" required value="${esc(b.t)}"></label>
      <label>Autor<input name="a" value="${esc(b.a)}"></label>
      <div class="two"><label>Páginas<input name="p" type="number" min="1" required value="${b.p}" inputmode="numeric"></label>
        <label>Formato<select name="f">${FORMATS.map(x => `<option ${x === b.f ? 'selected' : ''}>${x}</option>`).join('')}</select></label></div>
      <div class="two"><label>Serie o saga<input name="serie" value="${esc(b.serie || '')}" placeholder="Ej.: Dune"></label><label>Tomo<input name="tomo" type="number" min="0" value="${b.tomo || ''}" inputmode="numeric"></label></div>
      <label class="chk2"><input type="checkbox" name="oculto" ${b.oculto ? 'checked' : ''}> Ocultar este libro de la estantería (se ve al desbloquear en Privacidad)</label>
      <label>Modelo de lomo<select name="modelo">${MODELOS.map(([k, n]) => `<option value="${k}" ${(b.modelo || '') === k ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
      <label>Géneros (separados por coma)<input name="gen" value="${esc((b.gen || []).join(', '))}" placeholder="Ficción, ciencia ficción"></label>
      <label>Estado<select name="s">${Object.entries(ST).map(([k, v]) => `<option value="${k}" ${k === b.s ? 'selected' : ''}>${v.n}</option>`).join('')}</select></label>
      <div class="two"><label>Empezó<input name="st" type="date" value="${b.st || ''}"></label><label>Terminó o lo dejó<input name="en" type="date" value="${b.en || ''}"></label></div>
      <label>Sinopsis (opcional, se ve en la contraportada)<textarea name="syn" rows="3" maxlength="600">${esc(b.syn || '')}</textarea></label>
      <label>Portada (opcional)<input name="cov" type="file" accept="image/*"></label>
      <div class="row"><button class="btn" type="submit">${id ? 'Guardar cambios' : 'Agregar a la estantería'}</button>
        ${id ? `<button class="btn danger" type="button" id="del">${ic('trash')}Quitar</button>` : ''}</div>
    </form>`);
  $('#f', o).addEventListener('submit', async e => {
    e.preventDefault();
    const d = new FormData(e.target);
    const prevS = b.s;
    b.t = d.get('t').trim(); b.a = (d.get('a') || '').trim() || 'Autor desconocido';
    b.p = Math.max(1, +d.get('p') || 1); b.f = d.get('f'); b.syn = (d.get('syn') || '').trim();
    b.st = d.get('st') || null; b.en = d.get('en') || null;
    const sv = (d.get('serie') || '').trim(); if (sv) b.serie = sv; else delete b.serie; b.tomo = +d.get('tomo') || 0; if (d.get('modelo')) b.modelo = d.get('modelo'); else delete b.modelo; if (d.get('oculto')) b.oculto = true; else delete b.oculto; b.gen = (d.get('gen') || '').split(',').map(x => x.trim()).filter(Boolean);
    const ns = d.get('s');
    const file = d.get('cov');
    if (file && file.size) { b.cover = await shrinkImage(file); Object.assign(b, await coverColors(b.cover, b.t)); }
    else if (!b.c1) Object.assign(b, fallbackColors(b.t));
    if (b.id) {
      b.s = ns;
      if (ns !== prevS) { const keepSt = b.st, keepEn = b.en; await setStatus(b, ns); if (keepSt) b.st = keepSt; if (keepEn && ns !== 'leyendo' && ns !== 'porleer') b.en = keepEn; }
      b.r = Math.min(b.r || 0, b.p);
      await saveBook(b);
    } else {
      const dup = duplicadoDe(b.t, b.a);
      if (dup) {
        const r = await avisarDuplicado(dup);
        if (r === 'ir') { const { openReader } = await import('./reader.js'); openCover(dup.id, { openReader }); return; }
        if (r === 'unir') { await unirEn(dup, b); toast('Unido con el que ya tenías'); return; }
        if (r !== 'igual') return;
      }
      b.s = 'porleer'; const nb = await addBook({ ...b, hasFile: false });
      if (ns !== 'porleer') { const keepSt = b.st, keepEn = b.en; await setStatus(nb, ns); if (keepSt) nb.st = keepSt; if (keepEn) nb.en = keepEn; await saveBook(nb); }
    }
    closeSheet(); toast('Guardado');
  });
  let armed = false;
  $('#del', o)?.addEventListener('click', async ev => {
    if (!armed) { armed = true; ev.currentTarget.textContent = 'Toca otra vez para quitarlo'; return; }
    const tid = await removeBook(b.id); closeSheet();
    if (tid) toastAccion(`«${b.t}» fue a la papelera`, 'Deshacer', async () => { await recuperar(tid); toast('Libro recuperado'); }); else toast('Libro quitado');
  });
}

// EPUB recibidos desde otras apps (Abrir con… o Compartir): se agregan sin abrir la hoja de agregar.
export async function importarEpubs(files, onDone) {
  for (const f of files) {
    try {
      toast(`Leyendo «${f.name}»…`);
      const r = await importarArchivo(f);
      toast(r.estado === 'nuevo' ? `Agregado: ${r.libro.t}` : `Ya lo tenías: ${r.libro.t}`); onDone && onDone(r.libro);
    } catch (e) { console.error(e); toast('No pude leer ese archivo. ¿Es un EPUB válido?'); }
  }
}
