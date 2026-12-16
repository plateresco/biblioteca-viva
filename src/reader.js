import { cierreLibro } from './tanda13.js';
import ePub from 'epubjs';
import lit4 from '@fontsource/literata/files/literata-latin-400-normal.woff2?url';
import lit4i from '@fontsource/literata/files/literata-latin-400-italic.woff2?url';
import lit7 from '@fontsource/literata/files/literata-latin-700-normal.woff2?url';
import lit7i from '@fontsource/literata/files/literata-latin-700-italic.woff2?url';
import { S, byId, getFile, setStatus, persistBook, addPages, addTime, saveNote, removeNote, emit } from './state.js';
import { $, $$, esc, ic, toast } from './ui.js';
import { hayAsistente, abrirTraductor, abrirAsistente, grabarNota } from './tanda5.js';
import { ensureEpub } from './sync.js';
import { acentoLibro } from './diseno.js';
import { instalarAyudas } from './ayudas.js';
import { dockear } from './dock.js';
import { nombreDispositivo, hace } from './dispositivo.js';
import { SONIDOS, sonar, volumen, parar as pararAmb } from './ambient.js';

const TH = { paper: ['#F1ECE0', '#26221B'], sepia: ['#E6D8B8', '#3B2E17'], night: ['#12181B', '#D7DBD6'], warm: ['#1D1610', '#E9D3B0'] };
const FONTS = { libro: ['Original del libro', null], kindle: ['Estilo Kindle (Literata)', "'Literata',Georgia,serif"], serif: ['Serif (Georgia)', "Georgia,'Times New Roman',serif"], sans: ['Sans', "system-ui,'Segoe UI',Roboto,sans-serif"], mono: ['Monoespaciada', "ui-monospace,Consolas,monospace"], legible: ['Para dislexia (espaciada)', 'Verdana,Tahoma,sans-serif'] };
const RATES = [0.8, 1, 1.2, 1.5, 1.8], SLEEPS = [['Apagado', 0], ['15 min', 15], ['30 min', 30], ['60 min', 60], ['Fin del capítulo', -1]];
const prefs = (() => { try { return JSON.parse(localStorage.getItem('bv-rprefs')) || {}; } catch { return {}; } })();
const setPref = (k, v) => { prefs[k] = v; try { localStorage.setItem('bv-rprefs', JSON.stringify(prefs)); } catch { } };

let cur = null;
export const rprefs = prefs, setRPref = setPref;
export function closeReader() { if (cur) cur.close(); }

export async function openReader(id, cfiTarget) {
  closeReader();
  const b = byId(id);
  let file = b && await getFile(id);
  if (b && !file && b.hasFile) { // libro agregado desde otro dispositivo: se baja de Drive la primera vez
    try { toast('Descargando el libro desde Google Drive…'); file = await ensureEpub(b); } catch (e) { toast(e.message || 'No se pudo descargar el libro'); return; }
  }
  if (!file) { toast('Este libro no tiene archivo EPUB'); return; }

  const root = document.createElement('div');
  root.id = 'reader'; root.dataset.theme = prefs.theme || 'paper';
  acentoLibro(root, b);
  root.innerHTML = `
    <div class="rbar">
      <button class="iconbtn" id="rBack" aria-label="Volver a la biblioteca">${ic('back')}</button>
      <div class="ti"><b>${esc(b.t)}</b><span id="rLoc">Abriendo…</span></div>
      <button class="iconbtn" id="rToc" aria-label="Capítulos" hidden>${ic('menu')}</button>
      <button class="iconbtn" id="rSearch" aria-label="Buscar en el libro" hidden>${ic('search')}</button>
      <button class="iconbtn" id="rMark" aria-label="Marcar esta página" aria-pressed="false">${ic('bookmark')}</button>
      <button class="iconbtn" id="rNotes" aria-label="Subrayados" hidden>${ic('quote')}</button>
      <button class="iconbtn" id="rOpt" aria-label="Letra y voz">${ic('aa')}</button>
      <button class="iconbtn" id="rMas" aria-label="Más opciones" aria-haspopup="menu">${ic('more')}</button>
    </div>
    <div class="vwrap"><div id="viewer"></div><div class="rskel" id="rskel" aria-hidden="true">${[90, 100, 96, 100, 70, 0, 100, 94, 100, 60].map(w => w ? `<div class="skel" style="width:${w}%"></div>` : '<div style="height:8px"></div>').join('')}</div><div class="fband" id="fband" hidden></div><div class="brstrip" id="brstrip" aria-hidden="true"></div><div class="brtip" id="brtip" hidden></div><div id="panel" class="panel" hidden></div></div>
    <div class="veil" id="veil"></div>
    <div class="listen" id="listen" hidden><div class="lrow1"><button class="iconbtn" id="lPrev" aria-label="Frase anterior">${ic('left')}</button><button class="play" id="lPlay" aria-label="Pausar">${ic('pause')}</button><button class="iconbtn" id="lNext" aria-label="Frase siguiente">${ic('right')}</button>
      <div style="flex:1;min-width:0"><b style="font-size:14px">Leyendo en voz alta</b><div class="small" id="lInfo">&nbsp;</div></div>
      <button class="iconbtn" id="lStop" aria-label="Detener">${ic('x')}</button></div>
      <div class="lrow2"><button class="lchip" id="lRate">Velocidad <b>1x</b></button><button class="lchip" id="lSleep">Dormir <b>Apagado</b></button></div></div>
    <div class="rfoot"><div class="nav">
      <button class="iconbtn" id="rPrev" aria-label="Página anterior">${ic('left')}</button>
      <div class="rwrap"><input type="range" id="rSlide" min="0" max="1000" value="0" aria-label="Posición en el libro" disabled><div class="ticks" id="rTicks"></div><button class="rvolver" id="rVolver" type="button" hidden>↩ Volver a la pág. <span id="rVo"></span></button></div>
      <button class="iconbtn" id="rNext" aria-label="Página siguiente">${ic('right')}</button>
      <button class="iconbtn" id="rListen" aria-label="Escuchar en voz alta">${ic('phones')}</button></div>
      <div class="small" id="rPage"></div></div>`;
  document.body.appendChild(root); dockear(true);

  const book = ePub(await file.arrayBuffer());
  await book.ready;
  const rendition = book.renderTo($('#viewer', root), { width: '100%', height: '100%', flow: 'paginated', spread: 'auto', minSpreadWidth: 900, allowScriptedContent: false });
  // Estilos del texto: se vuelven a registrar cada vez que cambia algo (fuente, interlineado, márgenes, justificado).
  function registrarTemas() {
    const lh = (prefs.lh || 16) / 10, fam = FONTS[prefs.font || 'kindle']?.[1];
    for (const [k, [bg, fg]] of Object.entries(TH)) {
      rendition.themes.register(k, {
        body: { background: `${bg} !important`, color: `${fg} !important`, 'line-height': `${lh} !important`, ...(prefs.font === 'legible' ? { 'letter-spacing': '0.03em !important', 'word-spacing': '0.12em !important' } : {}) },
        '*': { color: `${fg} !important`, 'background-color': 'transparent !important', ...(fam ? { 'font-family': `${fam} !important` } : {}) },
        ...(prefs.just || prefs.impreso !== false ? { 'p, li': { 'text-align': 'justify !important', hyphens: 'auto', '-webkit-hyphens': 'auto' } } : {}),
        // Estilo de libro impreso: sangría en los párrafos, sin espacio entre ellos y capitular al abrir un capítulo.
        ...(prefs.impreso !== false ? {
          p: { 'text-indent': '1.2em !important', margin: '0 !important' },
          'h1 + p, h2 + p, h3 + p, hr + p, blockquote p': { 'text-indent': '0 !important' },
          'h1 + p::first-letter, h2 + p::first-letter': { float: 'left', 'font-size': '3.1em', 'line-height': '.82', padding: '.06em .1em 0 0', 'font-weight': '600' },
          'h1, h2': { 'text-align': 'center !important', 'letter-spacing': '.06em', margin: '1.4em 0 1em !important' },
        } : {}),
        'a, a *': { color: 'inherit !important', 'text-decoration': 'underline' },
        img: { 'max-width': '100% !important', 'background-color': 'transparent !important' },
      });
    }
  }
  registrarTemas();
  const ayudas = (() => { try { return instalarAyudas({ root, rendition, ePub, b, guardar: () => { import('./state.js').then(m => m.saveBook(b)); }, tam: () => fsz }); } catch (e) { console.warn('ayudas', e); return { html: () => '', poner() { }, rafaga: () => false, modo: () => '' }; } })();
  // Literata (parecida a la letra de Kindle) viaja dentro de la app: se declara en cada página del libro.
  rendition.hooks.content.register(contents => {
    try {
      const abs = u => new URL(u, location.href).href, d = contents.document, st = d.createElement('style');
      st.textContent = [[lit4, 400, 'normal'], [lit4i, 400, 'italic'], [lit7, 700, 'normal'], [lit7i, 700, 'italic']].map(([u, w, i]) => `@font-face{font-family:'Literata';font-weight:${w};font-style:${i};font-display:swap;src:url('${abs(u)}') format('woff2')}`).join('');
      d.head.appendChild(st);
    } catch { }
  });
  // Lectura asistida: se resalta el comienzo de cada palabra para que el ojo avance con menos esfuerzo.
  rendition.hooks.content.register(contents => {
    if (!prefs.bio) return;
    try {
      const d = contents.document, w = d.createTreeWalker(d.body, NodeFilter.SHOW_TEXT, { acceptNode: n => /^(SCRIPT|STYLE|PRE|CODE|SVG|B)$/i.test(n.parentNode.nodeName) || n.nodeValue.trim().length < 3 ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT }), nodos = [];
      let x; while ((x = w.nextNode())) nodos.push(x);
      for (const n of nodos) {
        const f = d.createDocumentFragment();
        n.nodeValue.split(/(\s+)/).forEach(t => { if (/^\s*$/.test(t) || t.length < 3) { f.append(t); return; } const k = Math.max(1, Math.ceil(t.replace(/[^\p{L}]/gu, '').length * .4)); let c = 0, i = 0; for (; i < t.length && c < k; i++) if (/\p{L}/u.test(t[i])) c++; const b = d.createElement('b'); b.className = 'bio'; b.textContent = t.slice(0, i); f.append(b, t.slice(i)); });
        n.parentNode.replaceChild(f, n);
      }
    } catch { }
  });
  const applyTheme = t => { root.dataset.theme = t; rendition.themes.select(t); setPref('theme', t); };
  // Los márgenes se aplican al visor entero (así funcionan también con dos páginas) y se vuelve a paginar.
  const aplicarMargen = (sinResize) => { const m = prefs.mar ?? 8; const v = $('#viewer', root); v.style.left = v.style.right = m + 'px'; if (!sinResize) try { rendition.resize(); } catch { } };
  const reestilo = () => { registrarTemas(); rendition.themes.select(root.dataset.theme); };
  // «Noche cálida» automática: de noche, el lector pasa solo al fondo cálido (si no elegiste otro a mano esta vez).
  const horaNoche = () => { const h = new Date().getHours(); return h >= 22 || h < 6; };
  if (prefs.autoNoche && horaNoche() && root.dataset.theme !== 'night') root.dataset.theme = 'warm';
  let fsz = prefs.fsz || 110;
  const applySize = () => rendition.themes.fontSize(fsz + '%');
  applyTheme(root.dataset.theme); applySize();

  /* ----- estado de lectura ----- */
  if (b.s !== 'leyendo' && b.s !== 'leido') { const prev = b.s; await setStatus(b, 'leyendo'); if (prev === 'porleer') toast('Empezaste este libro: quedó en “Leyendo”'); }
  let ready = false, finishedAsked = b.s === 'leido', saveT;
  const persist = () => { clearTimeout(saveT); b.dev = { n: nombreDispositivo(), t: Date.now() }; saveT = setTimeout(() => persistBook(b), 600); };
  // Si lo leías en otro dispositivo hace poco, se avisa que se continúa desde ahí.
  if (b.cfi && b.dev && b.dev.n !== nombreDispositivo() && Date.now() - b.dev.t < 14 * 864e5) toast(`Sigues desde donde lo dejaste en tu ${b.dev.n.toLowerCase()} (${hace(b.dev.t)})`);

  async function onProgress(loc) {
    b.cfi = loc.start.cfi;
    const hasLocs = book.locations.length() > 0;
    const pr = hasLocs ? book.locations.percentageFromCfi(loc.start.cfi) : (loc.start.index / Math.max(1, book.spine.length));
    const read = Math.round(pr * b.p), delta = read - (b.r || 0);
    if (hasLocs && delta > 0) { if (delta <= 30) await addPages(b.id, delta); b.r = read; b.progress = pr; }
    $('#rLoc', root).textContent = hasLocs ? `Página ~${Math.max(1, read)} de ~${b.p}  ·  ${Math.round(pr * 100)} %` : 'Calculando páginas…';
    const d = loc.start.displayed, falta = d ? Math.max(0, d.total - d.page) : 0;
    $('#rPage', root).textContent = d ? `Capítulo: página ${d.page} de ${d.total}${falta ? ` · unos ${Math.max(1, Math.ceil(falta * 1.1))} min para terminar el capítulo` : ' · última página del capítulo'}` : '';
    if (hasLocs) $('#rSlide', root).value = Math.round(pr * 1000);
    if (hasLocs && pr >= 0.985 && !finishedAsked) { finishedAsked = true; await setStatus(b, 'leido'); cierreLibro(b); }
    persist();
  }
  rendition.on('relocated', onProgress);
  // Marcadores: una página marcada con un toque; se ven en el panel de subrayados.
  const marks = () => (b.marks = b.marks || []);
  const marcaDe = loc => { try { const c = new ePub.CFI(); return marks().find(m => c.compare(m.cfi, loc.start.cfi) >= 0 && c.compare(m.cfi, loc.end.cfi) <= 0); } catch { return null; } };
  const pintaMark = loc => { try { loc = loc && loc.start ? loc : rendition.currentLocation(); $('#rMark', root).setAttribute('aria-pressed', String(!!(loc?.start && marcaDe(loc)))); } catch { } };
  rendition.on('relocated', pintaMark);
  $('#rMark', root).onclick = async () => {
    let loc = null; try { loc = rendition.currentLocation(); } catch { }
    if (!loc?.start) return toast('Espera a que cargue la página');
    const m = marcaDe(loc);
    if (m) { b.marks = marks().filter(x => x !== m); toast('Marcador quitado'); }
    else { const pr = book.locations.length() > 0 ? book.locations.percentageFromCfi(loc.start.cfi) : 0; marks().push({ cfi: loc.start.cfi, pct: Math.round(pr * 100), t: Date.now() }); toast('Página marcada'); }
    await persistBook(b); pintaMark();
  };

  if (prefs.dnd && AN?.noMolestar) { try { AN.noMolestar(true); } catch { } }
  // Brillo cálido de noche, teclas de volumen para pasar página y pantalla siempre encendida
  const calido = document.createElement('div'); calido.id = 'warm'; calido.hidden = true; root.appendChild(calido);
  const pintaCalido = () => { const h = new Date().getHours(); calido.hidden = !(prefs.calido && (h >= 22 || h < 6)); };
  pintaCalido(); const calT = setInterval(pintaCalido, 300000);
  const usaVolumen = () => { try { if (AN?.teclasVolumen) { const on = prefs.vol !== false; AN.teclasVolumen(on); window.__volumen = on ? d => go(d === 'up' ? -1 : 1) : null; } } catch { } };
  usaVolumen(); try { if (AN?.pantallaEncendida && prefs.pant !== false) AN.pantallaEncendida(true); } catch { }
  if (prefs.mar != null) aplicarMargen(true);      // antes de mostrar la primera página solo se fija el ancho; no se re-pagina
  if (prefs.amb) { sonar(prefs.amb, prefs.ambv ?? .35); root.addEventListener('pointerdown', () => { if (prefs.amb) sonar(prefs.amb, prefs.ambv ?? .35); }, { once: true }); }
  await rendition.display(cfiTarget || b.cfi || undefined);
  $('#rskel', root)?.remove();
  import('./recuerdos.js').then(m => m.antesDeSeguir(b));

  // Marcas de capítulo sobre la barra de avance (según el lugar de cada capítulo en el libro).
  async function pintaTicks() {
    try {
      const nav = await book.loaded.navigation, n = book.spine.length || 1, ps = new Set();
      const walk = a => a.forEach(t => { const it = book.spine.get((t.href || '').split('#')[0]); if (it && it.index > 0) ps.add(Math.round(it.index / n * 1000) / 10); t.subitems && walk(t.subitems); }); walk(nav.toc);
      $('#rTicks', root).innerHTML = [...ps].slice(0, 80).map(p => `<i style="left:${p}%"></i>`).join('');
    } catch { }
  }
  // Posiciones del libro (para el porcentaje y las páginas). Se calculan una vez y se guardan.
  (async () => {
    try {
      if (b.locs) book.locations.load(b.locs);
      else { await book.ready; await book.locations.generate(1100); b.locs = book.locations.save(); await persistBook(b); }
      ready = true; $('#rSlide', root).disabled = false; pintaTicks();
      const loc = rendition.currentLocation(); if (loc && loc.start) onProgress(loc);
    } catch (e) { console.warn('locations', e); }
  })();
  if (b.locs) { ready = true; $('#rSlide', root).disabled = false; pintaTicks(); }

  /* ----- navegación ----- */
  let ocupado = false;
  const animar = () => prefs.anim !== false && !matchMedia('(prefers-reduced-motion:reduce)').matches;
  const go = async dir => {
    if (ocupado) return; ocupado = true; stopTTS(); hideSave();
    const v = $('#viewer', root), a = animar();
    try {
      if (a) await v.animate([{ opacity: 1, transform: 'translateX(0)' }, { opacity: .05, transform: `translateX(${-dir * 26}px)` }], { duration: 90, fill: 'forwards' }).finished;
      await (dir > 0 ? rendition.next() : rendition.prev());
      if (a) { const i = v.animate([{ opacity: .05, transform: `translateX(${dir * 26}px)` }, { opacity: 1, transform: 'translateX(0)' }], { duration: 130, easing: 'ease-out' }); v.getAnimations().forEach(x => { if (x !== i) x.cancel(); }); await i.finished; }
    } catch { }
    v.getAnimations().forEach(x => x.cancel()); ocupado = false;
  };
  $('#rPrev', root).onclick = () => go(-1);
  $('#rNext', root).onclick = () => go(1);
  const onKey = e => { if (/^(INPUT|TEXTAREA|SELECT)$/.test(e.target?.tagName || '')) return; if (e.key === 'b' || e.key === 'B') { $('#rMark', root).click(); } if ((e.key === 'd' || e.key === 'D') && selCfi && bar) { bar.querySelector('[data-def]')?.click(); } if (e.key === '+' || e.key === '=') $('#fp', root)?.click(); if (e.key === '-') $('#fm', root)?.click(); if (e.key === 'h' || e.key === 'H') { if (selCfi && bar) saveHL(lastColor); } if (e.key === '/') { e.preventDefault?.(); $('#rSearch', root).click(); } if (e.key === 'ArrowRight' || e.key === 'PageDown') go(1); if (e.key === 'ArrowLeft' || e.key === 'PageUp') go(-1); if (e.key === 'Escape') { if (!$('#panel', root).hidden) hidePanel(); else close(); } };
  rendition.on('keyup', onKey); document.addEventListener('keyup', onKey);
  let tx = 0, ty = 0;
  // Gestos dentro del libro: doble toque en el centro marca la página; pellizcar cambia el tamaño de la letra.
  rendition.hooks.content.register(c => {
    try {
      const d = c.document, W = () => c.window.innerWidth || 1; let ult = null, d0 = null;
      const dist = t => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY);
      d.addEventListener('touchstart', e => { if (prefs.gestos === false) return; if (e.touches.length === 2) d0 = dist(e.touches); }, { passive: true });
      d.addEventListener('touchmove', e => {
        if (prefs.gestos === false || e.touches.length !== 2 || !d0) return; e.preventDefault();
        const r = dist(e.touches) / d0;
        if (r > 1.3 || r < .77) { fsz = Math.max(70, Math.min(220, fsz + (r > 1 ? 10 : -10))); setPref('fsz', fsz); applySize(); d0 = dist(e.touches); toast('Letra al ' + fsz + ' %'); }
      }, { passive: false });
      d.addEventListener('touchend', e => {
        if (e.touches.length === 0) d0 = null; if (prefs.gestos === false || e.changedTouches.length !== 1 || e.touches.length) return;
        const t = e.changedTouches[0], ahora = Date.now(), fx = (t.clientX % W()) / W();
        if (fx < .25 || fx > .75) { ult = null; return; }
        if (ult && ahora - ult.t < 320 && Math.hypot(t.clientX - ult.x, t.clientY - ult.y) < 30) {
          ult = null; $('#rMark', root).click();
          const h = document.createElement('div'); h.className = 'heartx'; h.textContent = '♥'; $('.vwrap', root).appendChild(h); setTimeout(() => h.remove(), 750);
        } else ult = { t: ahora, x: t.clientX, y: t.clientY };
      }, { passive: true });
    } catch { }
  });
  rendition.on('touchstart', e => { tx = e.changedTouches[0].screenX; ty = e.changedTouches[0].screenY; });
  rendition.on('touchend', e => { const dx = e.changedTouches[0].screenX - tx, dy = e.changedTouches[0].screenY - ty; if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5) go(dx < 0 ? 1 : -1); });
  rendition.on('click', e => { // toque en los costados = pasar de página; en el centro, mueve el enfoque o salta a esa frase
    const w = e.view?.innerWidth || 0; if (!w || (e.view.getSelection && String(e.view.getSelection()))) return;
    const x = e.clientX % w, z = prefs.zonas || 'norm';
    if (z === 'solo') { if (x > w * .45) go(1); else if (x < w * .15) go(-1); else { if (prefs.focus) moverBanda(e.clientY); if (tts.on) saltarA(e); } return; }
    const izq = z === 'zurdo' ? 1 : -1;
    if (x < w * .22) go(izq); else if (x > w * .78) go(-izq);
    else { if (prefs.focus) moverBanda(e.clientY); if (tts.on) saltarA(e); else if (!prefs.focus) alternarBarras(); }
  });
  // Modo enfoque: una banda clara que se mueve donde tocas; el resto de la página se atenúa.
  const banda = $('#fband', root);
  function moverBanda(y) { banda.style.setProperty('--y', Math.round(y) + 'px'); }
  function aplicarEnfoque() { banda.hidden = !prefs.focus; if (prefs.focus && !banda.style.getPropertyValue('--y')) moverBanda($('.vwrap', root).clientHeight * .4); }
  aplicarEnfoque();
  // Brillo con un gesto: arrastrar hacia arriba o abajo en el borde izquierdo (un toque ahí pasa a la página anterior).
  const veil = $('#veil', root), tip = $('#brtip', root); let tipT;
  const aplicarBrillo = () => { veil.style.opacity = String(Math.min(.75, Math.max(0, prefs.dim || 0))); };
  aplicarBrillo();
  const strip = $('#brstrip', root);
  strip.addEventListener('pointerdown', e => {
    const y0 = e.clientY, d0 = prefs.dim || 0, h = $('.vwrap', root).clientHeight || 600; let movio = false; strip.setPointerCapture(e.pointerId);
    const mv = ev => { const dy = ev.clientY - y0; if (Math.abs(dy) > 8) movio = true; if (!movio) return; prefs.dim = Math.min(.75, Math.max(0, d0 + dy / h)); aplicarBrillo(); tip.hidden = false; tip.textContent = `Brillo ${Math.round((1 - (prefs.dim || 0) / .75 * .8) * 100)} %`; clearTimeout(tipT); };
    const up = () => { strip.removeEventListener('pointermove', mv); strip.removeEventListener('pointerup', up); strip.removeEventListener('pointercancel', up); if (movio) { setPref('dim', prefs.dim || 0); tipT = setTimeout(() => { tip.hidden = true; }, 700); } else go(-1); };
    strip.addEventListener('pointermove', mv); strip.addEventListener('pointerup', up); strip.addEventListener('pointercancel', up);
  });
  // Después de saltar lejos (barra o capítulos) aparece un botón para volver al punto exacto donde estabas.
  let origen = null, volverT;
  const aqui = () => ({ cfi: b.cfi, pag: Math.round(+$('#rSlide', root).value / 1000 * b.p) });
  const chipV = $('#rVolver', root);
  const ofrecer = o => { origen = o; $('#rVo', root).textContent = Math.max(1, o.pag); chipV.hidden = false; requestAnimationFrame(() => chipV.classList.add('on')); clearTimeout(volverT); volverT = setTimeout(escondeV, 14000); };
  const escondeV = () => { chipV.classList.remove('on'); setTimeout(() => { if (!chipV.classList.contains('on')) chipV.hidden = true; }, 250); };
  const preparaV = () => { if (!chipV.classList.contains('on')) origen = aqui(); };
  $('#rSlide', root).addEventListener('pointerdown', preparaV); $('#rSlide', root).addEventListener('keydown', preparaV);
  $('#rSlide', root).addEventListener('input', e => { if (!origen) return; const p = Math.round(e.target.value / 1000 * b.p); if (Math.abs(p - origen.pag) > 20) ofrecer(origen); else escondeV(); });
  chipV.onclick = () => { if (origen?.cfi) { stopTTS(); rendition.display(origen.cfi); } escondeV(); };
  $('#rSlide', root).oninput = e => { if (!ready) return; stopTTS(); const c = book.locations.cfiFromPercentage(e.target.value / 1000); if (c) rendition.display(c); };

  /* ----- paneles ----- */
  const panel = $('#panel', root);
  const dock = () => { root.classList.toggle('pan', !panel.hidden); if (innerWidth >= 1000) setTimeout(() => { try { rendition.resize(); } catch { } }, 90); };
  const showPanel = html => { panel.innerHTML = html; panel.hidden = false; dock(); };
  const hidePanel = () => { panel.hidden = true; panel.innerHTML = ''; dock(); };
  const togglePanel = (name, html, after) => { if (!panel.hidden && panel.dataset.k === name) return hidePanel(); panel.dataset.k = name; showPanel(html); after && after(); };

  $('#rMas', root).onclick = () => {
    const viejo = $('.rmenu', root); if (viejo) return viejo.remove();
    const m = document.createElement('div'); m.className = 'rmenu'; m.setAttribute('role', 'menu');
    m.innerHTML = [['rToc', 'menu', 'Capítulos'], ['rSearch', 'search', 'Buscar en el libro'], ['rNotes', 'quote', 'Subrayados y notas'], ['rListen', 'phones', 'Escuchar en voz alta']].map(([id, i, n]) => `<button role="menuitem" data-a="${id}">${ic(i)}${n}</button>`).join('');
    root.appendChild(m);
    m.onclick = e => { const a = e.target.closest('[data-a]')?.dataset.a; if (!a) return; m.remove(); $('#' + a, root).click(); };
    setTimeout(() => root.addEventListener('click', function fuera(e) { if (!e.target.closest('.rmenu,#rMas')) { m.remove(); root.removeEventListener('click', fuera); } }), 0);
  };
  const alternarBarras = () => { if (!panel.hidden) return hidePanel(); root.classList.toggle('limpio'); };

  $('#rToc', root).onclick = () => togglePanel('toc', `<h3>Capítulos</h3><div class="toc" id="tocl">Cargando…</div>`, async () => {
    const nav = await book.loaded.navigation, flat = [];
    const walk = (a, d) => a.forEach(t => { flat.push([t.label.trim(), t.href, d]); t.subitems && walk(t.subitems, d + 1); }); walk(nav.toc, 0);
    $('#tocl', root).innerHTML = flat.length ? flat.map(([l, h, d], i) => `<a data-i="${i}" style="padding-left:${d * 16}px">${esc(l)}</a>`).join('') : 'Este libro no trae índice.';
    $$('#tocl a', root).forEach(a => a.onclick = () => { stopTTS(); const o = aqui(); rendition.display(flat[+a.dataset.i][1]); hidePanel(); if (o.cfi) ofrecer(o); });
  });

  let lastHL = null;
  $('#rSearch', root).onclick = () => togglePanel('search', `<h3>Buscar en el libro</h3><input type="search" id="q" placeholder="Palabra o frase" aria-label="Buscar en el libro"><div class="small" id="qc" style="margin:8px 0"></div><div id="qr"></div>`, () => {
    const q = $('#q', root); q.focus(); let run = 0;
    q.onkeydown = async e => {
      if (e.key !== 'Enter' || !q.value.trim()) return;
      const my = ++run, term = q.value.trim(), out = $('#qr', root); out.innerHTML = ''; let n = 0;
      const re = new RegExp('(' + term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + ')', 'ig');
      for (const item of book.spine.spineItems) {
        if (my !== run) return;
        $('#qc', root).textContent = n ? `${n} resultados… buscando` : 'Buscando…';
        try {
          await item.load(book.load.bind(book));
          for (const h of item.find(term)) {
            n++; const a = document.createElement('button'); a.className = 'hit'; a.innerHTML = esc(h.excerpt).replace(re, '<mark>$1</mark>');
            a.onclick = async () => { stopTTS(); await rendition.display(h.cfi); if (lastHL) rendition.annotations.remove(lastHL, 'highlight'); lastHL = h.cfi; rendition.annotations.highlight(h.cfi, {}, () => { }, 'hl-search', { fill: '#F2C94C', 'fill-opacity': '.55' }); hidePanel(); };
            out.appendChild(a); if (n >= 300) break;
          }
          item.unload();
        } catch { }
        if (n >= 300) break;
      }
      if (my === run) $('#qc', root).textContent = n ? `${n} resultado${n > 1 ? 's' : ''}${n >= 300 ? ' (se muestran los primeros 300)' : ''}` : 'Sin resultados';
    };
  });

  // Voz: en la app de Android se usa la voz nativa (Google); en el navegador, la del propio navegador.
  const AN = window.AndroidApp, nativa = !!(AN && AN.ttsDisponible && AN.ttsDisponible());
  // Voz neuronal sin conexión (si está instalada y elegida); si no, la voz de Android o la del navegador.
  const neuralId = () => { try { return AN && AN.neuralLista && prefs.neural && AN.neuralLista(prefs.neural) ? prefs.neural : null; } catch { return null; } };
  const propia = () => nativa || !!neuralId();      // las dos avisan desde Android cuando termina cada frase
  const hayVoz = () => nativa || !!neuralId() || ('speechSynthesis' in window);
  const voices = () => {
    try {
      if (nativa) return JSON.parse(AN.ttsVoces() || '[]').sort((a, b) => (b.net - a.net) || (b.q - a.q) || a.name.localeCompare(b.name));
      return (speechSynthesis.getVoices() || []).filter(v => v.lang.toLowerCase().startsWith('es')).map(v => ({ name: v.name, lang: v.lang, net: false }));
    } catch { return []; }
  };
  let mgT = 0;
  const seg = (name, items, cur) => `<div class="seg">${items.map(([k, n]) => `<button data-${name}="${k}" aria-selected="${cur === k}">${n}</button>`).join('')}</div>`;
  let pestana = 'texto';
  $('#rOpt', root).onclick = () => togglePanel('opt', `<div class="phead"><h3>Letra y voz</h3><button class="iconbtn" id="pcerrar" aria-label="Cerrar">${ic('x')}</button></div>
    <div class="ptabs" role="tablist">${[['texto', 'Texto'], ['comodidad', 'Comodidad'], ['voz', 'Voz y sonido']].map(([k, n]) => `<button role="tab" data-tab="${k}" aria-selected="${pestana === k}">${n}</button>`).join('')}</div>
    <div class="opts" data-pane="texto" ${pestana === 'texto' ? '' : 'hidden'}>
      <input type="range" id="fszr" data-n="Letra" data-ic="size" data-u=" %" min="70" max="220" step="10" value="${fsz}">
      <input type="range" id="lh" data-n="Interlineado" data-ic="lh" data-div="10" min="12" max="24" value="${prefs.lh || 16}">
      <input type="range" id="mg" data-n="Márgenes" data-ic="mar" data-u=" px" min="0" max="60" value="${prefs.mar ?? 8}">
    <div><div class="small" style="margin-bottom:6px">Fondo</div>${seg('th', [['paper', 'Papel'], ['sepia', 'Sepia'], ['night', 'Noche'], ['warm', 'Noche cálida']], root.dataset.theme)}
      <label class="chk"><input type="checkbox" id="autoN" ${prefs.autoNoche ? 'checked' : ''}> Noche cálida automática (22:00 a 6:00)</label></div>
    <label>Tipografía<select id="fsel">${Object.entries(FONTS).map(([k, [n]]) => `<option value="${k}" ${(prefs.font || 'kindle') === k ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
    <div class="row"><label class="chk"><input type="checkbox" id="impr" ${prefs.impreso !== false ? 'checked' : ''}> Estilo de libro impreso</label><label class="chk"><input type="checkbox" id="just" ${prefs.just ? 'checked' : ''}> Justificado</label><label class="chk"><input type="checkbox" id="focus" ${prefs.focus ? 'checked' : ''}> Modo enfoque</label><label class="chk"><input type="checkbox" id="anim" ${prefs.anim !== false ? 'checked' : ''}> Animar páginas</label></div>
    </div>
    <div class="opts" data-pane="comodidad" ${pestana === 'comodidad' ? '' : 'hidden'}>
      <input type="range" id="br" data-n="Brillo" data-ic="sun" data-u=" %" min="20" max="100" value="${Math.round((1 - (prefs.dim || 0) / .75 * .8) * 100)}">
    ${ayudas.html()}
    <div class="row"><label class="chk"><input type="checkbox" id="bioc" ${prefs.bio ? 'checked' : ''}> Lectura asistida (resalta el inicio de cada palabra)</label><label class="chk"><input type="checkbox" id="cal" ${prefs.calido ? 'checked' : ''}> Brillo cálido de noche (22:00 a 6:00)</label>
      ${AN?.teclasVolumen ? `<label class="chk"><input type="checkbox" id="vol" ${prefs.vol !== false ? 'checked' : ''}> Pasar página con las teclas de volumen</label><label class="chk"><input type="checkbox" id="pan" ${prefs.pant !== false ? 'checked' : ''}> Mantener la pantalla encendida</label>` : ''}</div>
    <label class="chk"><input type="checkbox" id="ges" ${prefs.gestos !== false ? 'checked' : ''}> Gestos: doble toque marca la página y pellizcar cambia la letra</label>
    <label>Zonas de toque<select id="zon"><option value="norm" ${(prefs.zonas || 'norm') === 'norm' ? 'selected' : ''}>Estándar: borde izquierdo atrás, derecho adelante</option><option value="zurdo" ${prefs.zonas === 'zurdo' ? 'selected' : ''}>Zurdo: invertidas</option><option value="solo" ${prefs.zonas === 'solo' ? 'selected' : ''}>Solo derecha: casi toda la pantalla avanza</option></select></label>
    ${window.AndroidApp?.noMolestar ? `<label class="chk"><input type="checkbox" id="dnd" ${prefs.dnd ? 'checked' : ''}> No molestar mientras leo</label>` : ''}
    </div>
    <div class="opts" data-pane="voz" ${pestana === 'voz' ? '' : 'hidden'}>
    <label>Voz para leer en voz alta<select id="vsel">${voices().map(v => `<option value="${esc(v.name)}" ${v.name === prefs.voice ? 'selected' : ''}>${esc(nativa ? v.name.replace(/-/g, ' ') : v.name)} (${esc(v.lang)})${v.net ? ' · alta calidad' : ''}</option>`).join('') || '<option value="">Voz predeterminada del dispositivo</option>'}</select></label>
    <div id="vneu"></div>
    <label>Velocidad<select id="rate">${RATES.map(r => `<option value="${r}" ${(prefs.rate || 1) === r ? 'selected' : ''}>${String(r).replace('.', ',')}x</option>`).join('')}</select></label>
    <label>Sonido ambiente<select id="amb">${SONIDOS.map(([k, n]) => `<option value="${k}" ${(prefs.amb || '') === k ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
      <input type="range" id="ambv" data-n="Volumen del sonido" data-ic="vol" data-u=" %" min="5" max="100" value="${Math.round((prefs.ambv ?? .35) * 100)}">
    </div>`, () => {
    $('#pcerrar', root).onclick = () => hidePanel();
    $$('[data-tab]', root).forEach(t => t.onclick = () => { pestana = t.dataset.tab; $$('[data-tab]', root).forEach(x => x.setAttribute('aria-selected', x === t)); $$('[data-pane]', root).forEach(x => { x.hidden = x.dataset.pane !== pestana; }); $('#panel', root).scrollTop = 0; });
    $$('[data-th]', root).forEach(b2 => b2.onclick = () => { applyTheme(b2.dataset.th); $$('[data-th]', root).forEach(x => x.setAttribute('aria-selected', x === b2)); });
    $('#ayu', root)?.addEventListener('change', e => ayudas.poner(e.target.value));
    if ($('#raf', root)) $('#raf', root).onclick = () => { if (!ayudas.rafaga(prefs.ppm || 300, v => { setPref('ppm', v); prefs.ppm = v; })) toast('No hay texto para la ráfaga aquí'); else $('#rOpt', root).click(); };
    $('#autoN', root).onchange = e => { setPref('autoNoche', e.target.checked); prefs.autoNoche = e.target.checked; };
    $('#fsel', root).onchange = e => { setPref('font', e.target.value); reestilo(); };
    $('#fszr', root).oninput = e => { fsz = +e.target.value; setPref('fsz', fsz); applySize(); };
    $('#lh', root).oninput = e => { setPref('lh', +e.target.value); clearTimeout(mgT); mgT = setTimeout(reestilo, 120); };
    $('#mg', root).oninput = e => { setPref('mar', +e.target.value); clearTimeout(mgT); mgT = setTimeout(aplicarMargen, 120); };
    $('#impr', root).onchange = e => { setPref('impreso', e.target.checked); reestilo(); };
    $('#bioc', root).onchange = async e => { setPref('bio', e.target.checked); prefs.bio = e.target.checked; toast('Se aplica al pasar de página'); try { const c = rendition.currentLocation()?.start?.cfi; if (c) await rendition.display(c); } catch { } };
    $('#cal', root).onchange = e => { setPref('calido', e.target.checked); pintaCalido(); };
    $('#vol', root)?.addEventListener('change', e => { setPref('vol', e.target.checked); usaVolumen(); });
    $('#pan', root)?.addEventListener('change', e => { setPref('pant', e.target.checked); try { AN.pantallaEncendida(e.target.checked); } catch { } });
    $('#zon', root).onchange = e => { setPref('zonas', e.target.value); };
    $('#ges', root).onchange = e => { setPref('gestos', e.target.checked); prefs.gestos = e.target.checked; };
    $('#just', root).onchange = e => { setPref('just', e.target.checked); reestilo(); };
    $('#focus', root).onchange = e => { setPref('focus', e.target.checked); aplicarEnfoque(); };
    $('#anim', root).onchange = e => setPref('anim', e.target.checked);
    $('#br', root).oninput = e => { setPref('dim', Math.max(0, (100 - e.target.value) / 80 * .75)); aplicarBrillo(); };
    $('#vsel', root).onchange = e => setPref('voice', e.target.value);
    $('#dnd', root)?.addEventListener('change', e => {
      const ok = AN.noMolestar(e.target.checked);
      if (!ok && e.target.checked) { e.target.checked = false; toast('Concede el permiso «No molestar» a Mi Biblioteca y vuelve a activarlo'); return; }
      setPref('dnd', e.target.checked);
    });
    $('#amb', root).onchange = e => { setPref('amb', e.target.value); sonar(e.target.value, prefs.ambv ?? .35); };
    $('#ambv', root).oninput = e => { setPref('ambv', e.target.value / 100); volumen(e.target.value / 100); };
    import('./voz.js').then(m => m.dibujarVozNeuronal($('#vneu', root), prefs, setPref));
    $('#rate', root).onchange = e => { setPref('rate', +e.target.value); prefs.rate = +e.target.value; actualizarChips(); };
  });

  /* ----- subrayados de colores (cada uno queda también como frase guardada) ----- */
  const COL = { amarillo: '#F2C94C', verde: '#7BC47F', azul: '#7FB2F0', rosa: '#F29AB8' };
  let lastColor = prefs.hl || 'amarillo', bar = null, barT, selText = '', selCfi = '', selWin = null;
  const hideSave = () => { bar && bar.remove(); bar = null; clearTimeout(barT); };
  const paint = (cfi, color) => { try { rendition.annotations.highlight(cfi, {}, () => { }, 'hl-' + color, { fill: COL[color] || COL.amarillo, 'fill-opacity': '.45', 'mix-blend-mode': 'multiply' }); } catch { } };
  async function saveHL(color) {
    if (!selCfi) return;
    setPref('hl', color); lastColor = color;
    await saveNote({ bookId: b.id, title: `${b.t} · ${b.a}`, text: selText.slice(0, 600), cfi: selCfi, color, createdAt: Date.now() });
    paint(selCfi, color); try { selWin?.getSelection().removeAllRanges(); } catch { }
    selCfi = ''; hideSave(); toast('Subrayado guardado en tus frases'); if (panel.dataset.k === 'notes' && !panel.hidden) $('#rNotes', root).click(), $('#rNotes', root).click();
  }
  rendition.on('selected', (cfiRange, contents) => {
    const text = (contents.window.getSelection().toString() || '').replace(/\s+/g, ' ').trim();
    if (text.length < 3) return;
    selText = text; selCfi = cfiRange; selWin = contents.window; hideSave();
    bar = document.createElement('div'); bar.className = 'savebar';
    bar.innerHTML = `<span>Subrayar</span>${Object.keys(COL).map(c => `<button class="hdotb" data-c="${c}" style="background:${COL[c]}" aria-label="Subrayar en ${c}"></button>`).join('')}<button class="defbtn" data-def>Definir</button><button class="defbtn" data-tr>Traducir</button>${hayAsistente() ? '<button class="defbtn" data-ia>Explicar</button>' : ''}`;
    $('.vwrap', root).appendChild(bar);
    bar.onclick = e => {
      if (e.target.closest('[data-tr]')) { abrirTraductor(selText, b); return; }
      if (e.target.closest('[data-ia]')) { let sec = ''; try { sec = contents.document.body.innerText || ''; } catch { } abrirAsistente(selText, sec, b); return; }
      if (e.target.closest('[data-def]')) { const pal = selText.split(/\s+/)[0]; import('./glosario.js').then(m => m.definir(pal, selText, b)); return; }
      const c = e.target.closest('[data-c]'); if (c) saveHL(c.dataset.c);
    };
    barT = setTimeout(hideSave, 10000);
  });
  rendition.hooks.content.register(() => { // vuelve a marcar los subrayados de este libro, cada uno con su color
    S.notes.filter(n => n.bookId === b.id && n.cfi).forEach(n => paint(n.cfi, n.color || 'amarillo'));
  });
  $('#rNotes', root).onclick = () => togglePanel('notes', `<h3>Subrayados</h3><div id="mkl"></div><div id="nl"></div><div class="row" style="margin-top:10px;gap:8px"><button class="btn ghost" id="expn" style="color:inherit">Exportar este libro</button><button class="btn ghost" id="pjn" style="color:inherit">Personajes</button><button class="btn ghost" id="vzn" style="color:inherit">Nota de voz</button></div>`, () => {
    $('#mkl', root).innerHTML = marks().length ? `<div class="small" style="margin-bottom:6px">Marcadores</div>${marks().slice().sort((x, y) => x.pct - y.pct).map((m, i) => `<div class="hit nt"><button data-mk="${i}" style="text-align:left;flex:1">${ic('bookmark')} Página marcada${m.pct ? ` · ${m.pct} %` : ''}</button><button data-mx="${m.t}" aria-label="Quitar marcador">×</button></div>`).join('')}<div class="small" style="margin:10px 0 6px">Subrayados</div>` : '';
    const ordenadas = marks().slice().sort((x, y) => x.pct - y.pct);
    $$('[data-mk]', root).forEach(x => x.onclick = () => { stopTTS(); rendition.display(ordenadas[+x.dataset.mk].cfi); if (innerWidth < 1000) hidePanel(); });
    $$('[data-mx]', root).forEach(x => x.onclick = async () => { b.marks = marks().filter(m => String(m.t) !== x.dataset.mx); await persistBook(b); x.closest('.nt').remove(); pintaMark(); });
    $('#pjn', root).onclick = () => import('./personajes.js').then(m => m.abrirPersonajes(b));
    $('#vzn', root).onclick = () => grabarNota(b, Math.round((b.progress || 0) * 100) + ' %');
    $('#expn', root).onclick = () => import('./exportar.js').then(m => m.abrirExportar(b.id));
    const mine = S.notes.filter(n => n.bookId === b.id).sort((x, y) => (x.createdAt || 0) - (y.createdAt || 0));
    $('#nl', root).innerHTML = mine.length ? mine.map(n => `<div class="hit nt"><button data-g="${n.id}" style="text-align:left;flex:1"><i class="ndot" style="background:${COL[n.color] || COL.amarillo}"></i>${esc(n.text.slice(0, 140))}${n.text.length > 140 ? '…' : ''}</button><button data-c="${n.id}" aria-label="Nota">${ic('edit')}</button><button data-x="${n.id}" aria-label="Quitar">×</button></div>${n.comment ? `<div class="qnote" style="margin:-2px 0 8px 18px">${esc(n.comment)}</div>` : ''}`).join('') : '<div class="small">Aún no hay subrayados. Selecciona un texto y elige un color.</div>';
    $$('[data-g]', root).forEach(x => x.onclick = () => { const n = S.notes.find(z => z.id === +x.dataset.g); if (n?.cfi) { stopTTS(); rendition.display(n.cfi); if (innerWidth < 1000) hidePanel(); } });
    $$('[data-c]', root).forEach(x => x.onclick = () => import('./frases.js').then(m => m.editarNota(S.notes.find(z => z.id === +x.dataset.c), () => { $('#rNotes', root).click(); $('#rNotes', root).click(); })));
    $$('[data-x]', root).forEach(x => x.onclick = async () => { const n = S.notes.find(z => z.id === +x.dataset.x); if (n?.cfi) { try { rendition.annotations.remove(n.cfi, 'highlight'); } catch { } } await removeNote(+x.dataset.x); x.closest('.nt').remove(); });
  });

  /* ----- leer en voz alta (voz del dispositivo): frase resaltada, saltos, velocidad y temporizador ----- */
  const tts = { on: false, token: 0, pausa: false, cortada: false, jump: null, sleepAt: 0, sleepFin: false, fr: [], i: 0, marca: null };
  const dormir = () => { stopTTS(); toast('Lectura detenida: ya era hora de dormir'); };
  // Texto de la página actual con el lugar exacto de cada frase dentro del documento (para poder resaltarla).
  function frasesDePagina() {
    const loc = rendition.currentLocation(), c = rendition.getContents()[0]; if (!c) return [];
    const doc = c.document; let r = null;
    try { const s0 = new ePub.CFI(loc.start.cfi).toRange(doc), e0 = new ePub.CFI(loc.end.cfi).toRange(doc); r = doc.createRange(); r.setStart(s0.startContainer, s0.startOffset); r.setEnd(e0.endContainer, e0.endOffset); } catch { r = null; }
    const nodes = [], w = doc.createTreeWalker(r ? (r.commonAncestorContainer.nodeType === 3 ? r.commonAncestorContainer.parentNode : r.commonAncestorContainer) : doc.body, NodeFilter.SHOW_TEXT); let n;
    while ((n = w.nextNode())) {
      if (r && !r.intersectsNode(n)) continue;
      let a0 = 0, b0 = n.nodeValue.length; if (r && n === r.startContainer) a0 = r.startOffset; if (r && n === r.endContainer) b0 = r.endOffset;
      if (b0 > a0) nodes.push({ n, a: a0, b: b0 });
    }
    let raw = ''; const map = [];
    for (const x of nodes) { const sl = x.n.nodeValue.slice(x.a, x.b), sep = /\s$/.test(sl) ? '' : ' '; map.push({ ...x, off: raw.length, len: sl.length }); raw += sl + sep; }
    const pos = o => { for (const m of map) if (o >= m.off && o < m.off + m.len) return [m.n, m.a + (o - m.off)]; const l = map[map.length - 1]; return l ? [l.n, l.b] : null; };
    const out = [], re = /[^.!?…;:]+[.!?…;:]*\s*/g; let m;
    while ((m = re.exec(raw))) {
      const text = m[0].replace(/\s+/g, ' ').trim(); if (text.length < 2) continue;
      try { const p0 = pos(m.index), p1 = pos(Math.min(raw.length - 1, m.index + m[0].trimEnd().length - 1)); if (!p0 || !p1) throw 0; const rg = doc.createRange(); rg.setStart(p0[0], p0[1]); rg.setEnd(p1[0], Math.min(p1[0].nodeValue.length, p1[1] + 1)); out.push({ text, range: rg }); }
      catch { out.push({ text, range: null }); }
    }
    return out;
  }
  function marcar(f) {
    quitarMarca(); if (!f || !f.range) return;
    try {
      const c = rendition.getContents()[0], cfi = c.cfiFromRange(f.range), col = getComputedStyle(document.documentElement).getPropertyValue('--accent').trim() || '#62B7AB';
      rendition.annotations.highlight(cfi, {}, () => { }, 'tts-hl', { fill: col, 'fill-opacity': '.38', 'mix-blend-mode': 'multiply' }); tts.marca = cfi;
    } catch { }
  }
  function quitarMarca() { if (tts.marca) { try { rendition.annotations.remove(tts.marca, 'highlight'); } catch { } tts.marca = null; } }
  const cancelarVoz = () => { try { if (AN?.neuralParar) AN.neuralParar(); } catch { } try { nativa ? AN.ttsParar() : speechSynthesis.cancel(); } catch { } };
  function saltarA(e) { // tocar una frase mientras se lee: sigue desde ahí
    try {
      const d = e.view.document, cr = d.caretRangeFromPoint ? d.caretRangeFromPoint(e.clientX, e.clientY) : null; if (!cr) return;
      const k = tts.fr.findIndex(f => f.range && f.range.comparePoint(cr.startContainer, cr.startOffset) === 0);
      if (k >= 0) { tts.jump = k; cancelarVoz(); }
    } catch { }
  }
  const actualizarChips = () => { $('#lRate b', root).textContent = String(prefs.rate || 1).replace('.', ',') + 'x'; };
  let sIdx = 0;
  $('#lRate', root).onclick = () => { const i = (RATES.indexOf(prefs.rate || 1) + 1) % RATES.length; setPref('rate', RATES[i]); prefs.rate = RATES[i]; actualizarChips(); if (tts.on) { tts.jump = tts.i; cancelarVoz(); } };
  $('#lSleep', root).onclick = () => {
    sIdx = (sIdx + 1) % SLEEPS.length; const [n, min] = SLEEPS[sIdx];
    tts.sleepAt = min > 0 ? Date.now() + min * 60000 : 0; tts.sleepFin = min < 0; $('#lSleep b', root).textContent = n;
  };
  $('#lPrev', root).onclick = () => { if (tts.on) { tts.jump = Math.max(0, tts.i - 1); cancelarVoz(); } };
  $('#lNext', root).onclick = () => { if (tts.on) { tts.jump = Math.min(tts.fr.length, tts.i + 1); cancelarVoz(); } };
  const esperar = ms => new Promise(r => setTimeout(r, ms));
  let ttsId = 0;
  // Dice una frase y devuelve true si terminó sin que la hayan cancelado. Si alguna voz propia falla, cae a la siguiente.
  function speak(text, token) {
    return new Promise(res => {
      if (neuralId()) {
        const id = String(++ttsId);
        window.__ttsFin = (i, st) => {
          if (i !== id) return;
          if (st === 0) { prefs.neural = ''; toast('La voz neuronal falló; se usa la voz de Android.'); tts.jump = tts.i; }   // repite la frase con otra voz
          tts.cortada = st === 2; res(token === tts.token);
        };
        AN.neuralHablar(id, neuralId(), text, tts.fr?.[tts.i + 1]?.text || '', prefs.rate || 1); return;
      }
      if (nativa) {
        const id = String(++ttsId);
        window.__ttsFin = (i, st) => { if (i === id) { tts.cortada = st === 2; res(token === tts.token); } };
        const v = voices(), pick = v.find(x => x.name === prefs.voice) || v[0];
        AN.ttsHablar(id, text, pick ? pick.name : '', prefs.rate || 1); return;
      }
      const u = new SpeechSynthesisUtterance(text);
      const v = voices(), pick = v.find(x => x.name === prefs.voice) || v[0];
      if (pick) { u.voice = speechSynthesis.getVoices().find(x => x.name === pick.name) || null; u.lang = pick.lang; } else u.lang = 'es-ES';
      u.rate = prefs.rate || 1;
      u.onend = u.onerror = () => res(token === tts.token);
      speechSynthesis.speak(u);
    });
  }
  async function listenLoop() {
    const token = ++tts.token; tts.on = true; tts.pausa = false; tts.jump = null; $('#listen', root).hidden = false;
    $('#lPlay', root).innerHTML = ic('pause'); actualizarChips(); estadoNativo();
    let desde = 0;
    while (tts.on && token === tts.token) {
      tts.fr = frasesDePagina(); const idx0 = rendition.currentLocation()?.start?.index;
      for (let i = desde; i < tts.fr.length; i++) {
        desde = 0;
        if (!tts.on || token !== tts.token) return;
        if (tts.sleepAt && Date.now() >= tts.sleepAt) return dormir();
        tts.i = i; marcar(tts.fr[i]); $('#lInfo', root).textContent = tts.fr[i].text.slice(0, 70); estadoNativo();
        if (!(await speak(tts.fr[i].text, token))) return;
        if (tts.jump !== null) { tts.cortada = false; i = tts.jump - 1; tts.jump = null; continue; }
        if (propia() && tts.cortada) {                      // pausa en la voz nativa: se espera y se repite la frase
          tts.cortada = false;
          while (tts.pausa && tts.on && token === tts.token) await esperar(150);
          if (!tts.on || token !== tts.token) return;
          i--; continue;
        }
      }
      quitarMarca();
      if (!tts.on || token !== tts.token) return;
      const before = rendition.currentLocation()?.start?.cfi;
      await rendition.next();
      await esperar(350);
      if (rendition.currentLocation()?.start?.cfi === before) { stopTTS(); toast('Llegaste al final'); return; }
      if (tts.sleepFin && rendition.currentLocation()?.start?.index !== idx0) return dormir();
    }
  }
  function stopTTS() { tts.on = false; tts.token++; tts.pausa = false; tts.jump = null; tts.sleepAt = 0; tts.sleepFin = false; sIdx = 0; $('#lSleep b', root).textContent = 'Apagado'; cancelarVoz(); quitarMarca(); $('#listen', root).hidden = true; estadoNativo(); }
  // Aviso a Android: notificación con controles aunque la pantalla esté apagada.
  function estadoNativo() { try { AN?.lecturaEstado && AN.lecturaEstado(tts.on, tts.pausa, b.t, tts.fr[tts.i]?.text?.slice(0, 80) || ''); } catch { } }
  window.__lecturaAccion = a => {
    if (!tts.on) return;
    if (a === 'pausa') $('#lPlay', root).click(); else if (a === 'prev') $('#lPrev', root).click(); else if (a === 'next') $('#lNext', root).click(); else if (a === 'stop') stopTTS();
  };
  $('#rListen', root).onclick = () => { if (!hayVoz()) return toast('Este dispositivo no tiene lectura en voz alta'); tts.on ? stopTTS() : listenLoop(); };
  $('#lStop', root).onclick = stopTTS;
  $('#lPlay', root).onclick = () => {
    if (propia()) {
      if (tts.pausa) { tts.pausa = false; $('#lPlay', root).innerHTML = ic('pause'); } else { tts.pausa = true; cancelarVoz(); $('#lPlay', root).innerHTML = ic('play'); }
      estadoNativo(); return;
    }
    if (speechSynthesis.paused) { speechSynthesis.resume(); tts.pausa = false; $('#lPlay', root).innerHTML = ic('pause'); }
    else { speechSynthesis.pause(); tts.pausa = true; $('#lPlay', root).innerHTML = ic('play'); }
    estadoNativo();
  };
  try { if (!nativa && 'speechSynthesis' in window) speechSynthesis.getVoices(); } catch { }

  let acc = 0, flushed = 0;
  const timeT = setInterval(() => { if (document.visibilityState === 'visible' && document.hasFocus()) { acc += 5; if (acc - flushed >= 20) { addTime(b.id, acc - flushed); flushed = acc; } } }, 5000);
  function close() {
    clearInterval(timeT); if (acc > flushed) addTime(b.id, acc - flushed);
    stopTTS(); hideSave(); clearTimeout(saveT); persistBook(b); delete window.__lecturaAccion; pararAmb(); clearInterval(calT); try { AN?.teclasVolumen && AN.teclasVolumen(false); AN?.pantallaEncendida && AN.pantallaEncendida(false); } catch { } delete window.__volumen; if (prefs.dnd && AN?.noMolestar) { try { AN.noMolestar(false); } catch { } }
    document.removeEventListener('keyup', onKey);
    try { book.destroy(); } catch { }
    root.remove(); dockear(false); cur = null; emit();
  }
  $('#rBack', root).onclick = close;
  cur = { close };
}
