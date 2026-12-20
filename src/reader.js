import { cierreLibro } from './tanda13.js';
import * as L22 from './lector22.js';
import ePub from 'epubjs';
import lit4 from '@fontsource/literata/files/literata-latin-400-normal.woff2?url';
import lit4i from '@fontsource/literata/files/literata-latin-400-italic.woff2?url';
import lit7 from '@fontsource/literata/files/literata-latin-700-normal.woff2?url';
import lit7i from '@fontsource/literata/files/literata-latin-700-italic.woff2?url';
import * as L17m from './lector17.js';
import { S, byId, getFile, setStatus, persistBook, addPages, addTime, saveNote, removeNote, emit } from './state.js';
import { $, $$, esc, ic, toast } from './ui.js';
import { hayAsistente, abrirTraductor, abrirAsistente, grabarNota } from './tanda5.js';
import { ensureEpub } from './sync.js';
import { acentoLibro } from './diseno.js';
import { instalarAyudas } from './ayudas.js';
import { dockear } from './dock.js';
import { nombreDispositivo, hace } from './dispositivo.js';
import { SONIDOS, sonar, volumen, parar as pararAmb } from './ambient.js';
import { P } from './prefs.js';
import { pagesToday, streak } from './metrics.js';
import * as db from './db.js';
import { resumenSugerido, mezcla, contraste, ampliarImagen, luz } from './lector16.js';

const TH = { paper: ['#F1ECE0', '#26221B'], sepia: ['#E6D8B8', '#3B2E17'], night: ['#12181B', '#D7DBD6'], warm: ['#1D1610', '#E9D3B0'] };
const FONTS = { libro: ['Original del libro', null], kindle: ['Estilo Kindle (Literata)', "'Literata',Georgia,serif"], serif: ['Serif (Georgia)', "Georgia,'Times New Roman',serif"], sans: ['Sans', "system-ui,'Segoe UI',Roboto,sans-serif"], mono: ['Monoespaciada', "ui-monospace,Consolas,monospace"], legible: ['Para dislexia (espaciada)', 'Verdana,Tahoma,sans-serif'] };
const RATES = [0.8, 1, 1.2, 1.5, 1.8], SLEEPS = [['Apagado', 0], ['15 min', 15], ['30 min', 30], ['60 min', 60], ['Fin del capítulo', -1]];
const prefs = (() => { try { return JSON.parse(localStorage.getItem('bv-rprefs')) || {}; } catch { return {}; } })();
const ESTK = ['theme', 'fsz', 'font', 'lh', 'mar', 'just', 'impreso', 'cbg', 'cfg'];   // lo que cada libro recuerda por su cuenta
let libroEst = null;
const setPref = (k, v) => {
  prefs[k] = v; try { localStorage.setItem('bv-rprefs', JSON.stringify(prefs)); } catch { }
  if (libroEst && ESTK.includes(k)) { const primera = !libroEst.est; libroEst.est = { ...(libroEst.est || {}), [k]: v }; persistBook(libroEst); if (primera && !libroEst._avisoEst) { libroEst._avisoEst = true; setTimeout(() => toast('Este libro recordará su propio estilo de lectura'), 400); } }
};

const palabraEn = (d, x, y) => { try { const r = d.caretRangeFromPoint ? d.caretRangeFromPoint(x, y) : null; if (!r || r.startContainer.nodeType !== 3) return ''; const t = r.startContainer.nodeValue, i = r.startOffset; let a = i, z = i; while (a > 0 && /[\p{L}'’-]/u.test(t[a - 1])) a--; while (z < t.length && /[\p{L}'’-]/u.test(t[z])) z++; const w = t.slice(a, z); return w.length >= 2 ? w : ''; } catch { return ''; } };
const fraseEn = (d, x, y) => { try { const r = d.caretRangeFromPoint(x, y), t = r.startContainer.nodeValue, i = r.startOffset; const a = Math.max(t.lastIndexOf('.', i - 1), t.lastIndexOf('?', i - 1), t.lastIndexOf('!', i - 1)) + 1; let z = t.slice(i).search(/[.?!]/); z = z < 0 ? t.length : i + z + 1; return t.slice(a, z).trim().slice(0, 240); } catch { return ''; } };
let cur = null;
export const rprefs = prefs, setRPref = setPref;
export function closeReader() { if (cur) cur.close(); }
const esPoesia = b => b.poe === true || (b.poe == null && /poes|teatro|verso|drama/i.test((b.gen || []).join(' ')) && !/novela/i.test((b.gen || []).join(' ')));

export async function openReader(id, cfiTarget) {
  closeReader();
  const b = byId(id);
  try { const fr = JSON.parse(localStorage.getItem('bv-rprefs')) || {}; for (const k of ESTK) { if (k in fr) prefs[k] = fr[k]; else delete prefs[k]; } } catch { }
  if (b?.est) Object.assign(prefs, b.est);
  libroEst = b || null;
  let file = b && await getFile(id);
  if (b && !file && b.hasFile) { // libro agregado desde otro dispositivo: se baja de Drive la primera vez
    try { toast('Descargando el libro desde Google Drive…'); file = await ensureEpub(b); } catch (e) { toast(e.message || 'No se pudo descargar el libro'); return; }
  }
  if (!file) { toast('Este libro no tiene archivo EPUB'); return; }

  const root = document.createElement('div');
  root.id = 'reader'; root.dataset.theme = prefs.theme || 'paper';
  acentoLibro(root, b);
  root.innerHTML = `
    <div class="rmini top"><span id="rmCap"></span><span id="rmHora"></span></div><div class="rmini bot"><span id="rmPag"></span><span id="rmPct"></span></div>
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
    <div class="vwrap"><div id="viewer"></div><div class="rskel" id="rskel" aria-hidden="true">${[90, 100, 96, 100, 70, 0, 100, 94, 100, 60].map(w => w ? `<div class="skel" style="width:${w}%"></div>` : '<div style="height:8px"></div>').join('')}</div><div class="fband" id="fband" hidden></div><div class="hilo" id="hilo"></div><div class="pct3" id="pct3"></div><div class="fnpop" id="fnpop"></div><div class="brstrip" id="brstrip" aria-hidden="true"></div><div class="brstrip der" id="rstrip" aria-hidden="true"></div><div class="brtip" id="brtip" hidden></div><button class="rib16" id="rRib" type="button" aria-label="Marcar esta página"></button><div id="panel" class="panel" hidden></div></div>
    <div class="veil" id="veil"></div>
    <div class="listen" id="listen" hidden><div class="lrow1"><button class="iconbtn" id="lPrev" aria-label="Frase anterior">${ic('left')}</button><button class="play" id="lPlay" aria-label="Pausar">${ic('pause')}</button><button class="iconbtn" id="lNext" aria-label="Frase siguiente">${ic('right')}</button>
      <div style="flex:1;min-width:0"><b style="font-size:14px">Leyendo en voz alta</b><div class="small" id="lInfo">&nbsp;</div></div>
      <button class="iconbtn" id="lStop" aria-label="Detener">${ic('x')}</button></div>
      <div class="lrow2"><button class="lchip" id="lRate">Velocidad <b>1x</b></button><button class="lchip" id="lSleep">Dormir <b>Apagado</b></button></div></div>
    <div class="rfoot"><div class="nav">
      <button class="iconbtn" id="rPrev" aria-label="Página anterior">${ic('left')}</button>
      <div class="rwrap"><input type="range" id="rSlide" min="0" max="1000" value="0" aria-label="Posición en el libro" disabled><div class="ticks" id="rTicks"></div><div class="bub14" id="rbub"><b></b><i></i></div><button class="rvolver" id="rVolver" type="button" hidden>↩ Volver a la pág. <span id="rVo"></span></button></div>
      <button class="iconbtn" id="rNext" aria-label="Página siguiente">${ic('right')}</button>
      <button class="iconbtn" id="rListen" aria-label="Escuchar en voz alta">${ic('phones')}</button></div>
      <div class="small" id="rPage" role="button" tabindex="0" aria-label="Cambiar el dato del pie"></div></div>
    <div class="resu14" id="resu" aria-hidden="true"></div>`;
  document.body.appendChild(root); dockear(true);

  const AN = window.AndroidApp;
  let fuenteURL = null;
  try { const fo = await db.get('meta', 'fuente'); if (fo?.blob) { fuenteURL = URL.createObjectURL(fo.blob); FONTS.mia = ['Tu letra: ' + (fo.n || 'importada'), "'MiLetra',Georgia,serif"]; } else delete FONTS.mia; } catch { }
  const book = ePub(await file.arrayBuffer());
  await book.ready;
  const cont = prefs.cont === true; root.classList.toggle('cont', cont);
  const rendition = book.renderTo($('#viewer', root), cont ? { width: '100%', height: '100%', flow: 'scrolled', manager: 'continuous', spread: 'none', allowScriptedContent: false } : { width: '100%', height: '100%', flow: 'paginated', spread: 'auto', minSpreadWidth: 900, allowScriptedContent: false });
  // Estilos del texto: se vuelven a registrar cada vez que cambia algo (fuente, interlineado, márgenes, justificado).
  function registrarTemas() {
    const lh = (prefs.lh || 16) / 10, fam = FONTS[prefs.font || 'kindle']?.[1], poe = esPoesia(b), ancho = prefs.ancho !== false;
    TH.custom = [prefs.cbg || '#1b2a2f', prefs.cfg || '#e6ecea'];
    for (const [k, [bg, fg]] of Object.entries(TH)) {
      const reglas = {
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
      };
      if (poe) {   // versos y teatro: cada línea queda como la escribió el autor, sin justificar ni sangrar
        reglas['p, li'] = { 'text-align': 'left !important', hyphens: 'manual', '-webkit-hyphens': 'manual' };
        reglas.p = { 'text-indent': '0 !important', margin: '0 0 .55em !important', 'text-align': 'left !important' };
        delete reglas['h1 + p::first-letter, h2 + p::first-letter'];
      }
      rendition.themes.register(k, reglas);
    }
  }
  registrarTemas();
  const ayudas = (() => { try { return instalarAyudas({ root, rendition, ePub, b, guardar: () => { import('./state.js').then(m => m.saveBook(b)); }, tam: () => fsz }); } catch (e) { console.warn('ayudas', e); return { html: () => '', poner() { }, rafaga: () => false, modo: () => '' }; } })();
  // Literata (parecida a la letra de Kindle) viaja dentro de la app: se declara en cada página del libro.
  rendition.hooks.content.register(contents => {
    try {
      const abs = u => new URL(u, location.href).href, d = contents.document, st = d.createElement('style');
      st.textContent = [[lit4, 400, 'normal'], [lit4i, 400, 'italic'], [lit7, 700, 'normal'], [lit7i, 700, 'italic']].map(([u, w, i]) => `@font-face{font-family:'Literata';font-weight:${w};font-style:${i};font-display:swap;src:url('${abs(u)}') format('woff2')}`).join('');
      if (fuenteURL) st.textContent += `@font-face{font-family:'MiLetra';src:url('${fuenteURL}')}`;
      d.head.appendChild(st);
    } catch { }
  });
  rendition.hooks.content.register(contents => {
    try {
      contents.document.addEventListener('click', ev => {
        if (prefs.zoomImg !== false) { const im = ev.target.closest?.('img'); if (im && !im.closest('a[href]') && (im.naturalWidth || 0) >= 160) { ev.preventDefault(); ev.stopPropagation(); ev.stopImmediatePropagation(); ampliarImagen(root, im.currentSrc || im.src); return; } }
        const a = ev.target.closest?.('a[href]'); if (!a) return; const href = a.getAttribute('href') || ''; if (!href.includes('#') || /^[a-z]+:/i.test(href)) return;
        const et = (a.getAttribute('epub:type') || a.getAttribute('role') || '') + '', t = (a.textContent || '').trim();
        if (!(/noteref/.test(et) || /^[\[(]?(\d{1,3}|[*†‡§])[\])]?$/.test(t) || a.closest('sup'))) return;
        ev.preventDefault(); ev.stopPropagation(); ev.stopImmediatePropagation(); verNota(href, contents);
      }, true);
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
  const aplicaPropio = () => { if (root.dataset.theme === 'custom') { const bg = prefs.cbg || '#1b2a2f', fg = prefs.cfg || '#e6ecea'; root.style.setProperty('--rb', bg); root.style.setProperty('--rf', fg); root.style.setProperty('--rm', mezcla(bg, fg, .55)); } else ['--rb', '--rf', '--rm'].forEach(k => root.style.removeProperty(k)); };
  const applyTheme = t => { root.dataset.theme = t; aplicaPropio(); rendition.themes.select(t); setPref('theme', t); if (prefs.barras === 'pag') setTimeout(() => import('./native.js').then(n => n.pintarBarras()), 80); };
  // Los márgenes se aplican al visor entero (así funcionan también con dos páginas) y se vuelve a paginar.
  const margenReal = () => { let m = prefs.mar ?? 14; if (prefs.ancho !== false) { const W = $('.vwrap', root).clientWidth || innerWidth, pag = W >= 900 ? 2 : 1, extra = (W / pag - 680) / 2; if (extra > m) m = Math.round(extra); } return m; };
  const aplicarMargen = (sinResize) => { const m = margenReal(); const v = $('#viewer', root); v.style.left = v.style.right = m + 'px'; if (!sinResize) try { rendition.resize(); } catch { } };
  const reestilo = () => { registrarTemas(); rendition.themes.select(root.dataset.theme); };
  // «Noche cálida» automática: de noche, el lector pasa solo al fondo cálido (si no elegiste otro a mano esta vez).
  const horaNoche = () => { const h = new Date().getHours(); return h >= 22 || h < 6; };
  // Perfiles Día / Noche / Cama: guardan fondo, tamaño y brillo. Con «al anochecer» se cambia solo una vez al llegar la noche y otra al amanecer.
  const PERF0 = { dia: { th: 'paper', dim: 0 }, noche: { th: 'night', dim: .15 }, cama: { th: 'warm', dim: .3 } };
  const perfiles = () => { prefs.perfiles = prefs.perfiles || {}; for (const k in PERF0) prefs.perfiles[k] = prefs.perfiles[k] || { ...PERF0[k], fsz: prefs.fsz || 110 }; return prefs.perfiles; };
  const poneP = k => { const f = perfiles()[k]; prefs.perfil = k; prefs.theme = f.th; prefs.fsz = f.fsz; prefs.dim = f.dim; setPref('perfiles', prefs.perfiles); setPref('perfil', k); setPref('theme', f.th); setPref('fsz', f.fsz); setPref('dim', f.dim); };
  const guardaP = () => { if (!prefs.perfil) return; const f = perfiles()[prefs.perfil]; f.th = root.dataset.theme; f.fsz = fsz; f.dim = prefs.dim || 0; setPref('perfiles', prefs.perfiles); };
  if (prefs.perfAuto) { const h = new Date().getHours(), meta = (h >= 20 || h < 6) ? 'noche' : 'dia'; if (prefs.perfAutoVez !== meta) { poneP(meta); setPref('perfAutoVez', meta); root.dataset.theme = prefs.theme; } }
  if (prefs.autoNoche && horaNoche() && root.dataset.theme !== 'night') root.dataset.theme = 'warm';
  const apre22 = L22.aprende(prefs, root);
  var fsz = prefs.fsz || 110;
  let autoPausa = false, ntAbierta = 0, lastAct = Date.now(), enPausa = false, idxCap = null, rzT = 0;
  const toca = () => { lastAct = Date.now(); enPausa = false; };
  const onRz = () => { clearTimeout(rzT); rzT = setTimeout(() => aplicarMargen(), 220); };
  addEventListener('resize', onRz);
  const applySize = () => rendition.themes.fontSize(fsz + '%');
  applyTheme(root.dataset.theme); applySize();

  /* ----- estado de lectura ----- */
  if (b.muestra) toast('Es una muestra: no cuenta como lectura');
  if (!b.lang) book.loaded?.metadata?.then(m => { const l = String(m?.language || '').slice(0, 2).toLowerCase(); if (l) { b.lang = l; persist(); } }).catch(() => { });
  if (!b.muestra && b.s !== 'leyendo' && b.s !== 'leido') { const prev = b.s; await setStatus(b, 'leyendo'); if (prev === 'porleer') toast('Empezaste este libro: quedó en “Leyendo”'); }
  let L17 = null;
  let ready = false, finishedAsked = b.s === 'leido', saveT;
  const persist = () => { clearTimeout(saveT); b.dev = { n: nombreDispositivo(), t: Date.now() }; saveT = setTimeout(() => persistBook(b), 600); };
  // Si lo leías en otro dispositivo hace poco, se avisa que se continúa desde ahí.
  if (b.cfi && b.dev && b.dev.n !== nombreDispositivo() && Date.now() - b.dev.t < 14 * 864e5) toast(`Sigues desde donde lo dejaste en tu ${b.dev.n.toLowerCase()} (${hace(b.dev.t)})`);

  // Pie de página: un toque cambia el dato (página y %, capítulo, libro entero, hora y batería).
  let info = null, bateria = null;
  try { navigator.getBattery?.().then(bt => { bateria = bt; }); } catch { }
  const fmtMin = m => m < 60 ? `${Math.max(1, Math.round(m))} min` : `${Math.floor(m / 60)} h ${String(Math.round(m % 60)).padStart(2, '0')} min`;
  function pintaPie() {
    const el = $('#rPage', root), md = prefs.pie || 0; if (!el) return;
    if (md === 3) { const h = new Date(); el.textContent = `${h.getHours()}:${String(h.getMinutes()).padStart(2, '0')}${bateria ? ` · batería ${Math.round(bateria.level * 100)} %` : ''}`; return; }
    if (!info) { el.textContent = ''; return; }
    const { d, falta, pr, read, hasLocs } = info;
    if (md === 1 || (md === 0 && cont)) el.textContent = hasLocs ? `Pág. ~${Math.max(1, read)} de ~${b.p} · ${Math.round(pr * 100)} %` : '';
    else if (md === 2) el.textContent = hasLocs ? `Quedan unos ${fmtMin((1 - pr) * book.locations.length() * .85)} en el libro` : '';
    else el.textContent = d ? `Capítulo: página ${d.page} de ${d.total}${falta ? ` · unos ${Math.max(1, Math.ceil(falta * 1.1))} min para terminar el capítulo` : ' · última página del capítulo'}` : '';
  }
  function pintaMini() {
    const h = new Date(); $('#rmHora', root).textContent = `${h.getHours()}:${String(h.getMinutes()).padStart(2, '0')}`;
    if (!info) { $('#rmCap', root).textContent = b.t; return; }
    $('#rmCap', root).textContent = ([...capis].reverse().find(x => x.i <= info.idx) || {}).l || b.t;
    $('#rmPag', root).textContent = info.hasLocs ? `Pág. ${Math.max(1, info.read)} de ${b.p}` : '';
    $('#rmPct', root).textContent = info.hasLocs ? Math.round(info.pr * 100) + ' %' : '';
  }
  pintaMini();
  $('#rPage', root).onclick = () => { setPref('pie', ((prefs.pie || 0) + 1) % 4); pintaPie(); };
  const pieT = setInterval(() => { if (prefs.pie === 3) pintaPie(); pintaMini(); }, 20000);
  // Desplazamiento continuo: un hilo muy fino que aparece solo mientras mueves el dedo.
  let hiloT, ultPr = 0; const hilo = $('#hilo', root), pct3 = $('#pct3', root);
  function moverHilo(pr) { if (pr != null) ultPr = pr; const H = $('.vwrap', root).clientHeight || 600, hh = 36; hilo.style.height = hh + 'px'; hilo.style.transform = `translateY(${Math.round(ultPr * (H - hh))}px)`; pct3.textContent = Math.round(ultPr * 100) + ' %'; }
  const mostrarHilo = () => { toca(); if (!cont) return; moverHilo(); hilo.classList.add('on'); pct3.classList.add('on'); clearTimeout(hiloT); hiloT = setTimeout(() => { hilo.classList.remove('on'); pct3.classList.remove('on'); }, 700); };
  async function onProgress(loc) {
    b.cfi = loc.start.cfi;
    const hasLocs = book.locations.length() > 0;
    const pr = hasLocs ? book.locations.percentageFromCfi(loc.start.cfi) : (loc.start.index / Math.max(1, book.spine.length));
    const read = Math.round(pr * b.p), delta = read - (b.r || 0);
    if (hasLocs && delta > 0) { if (delta <= 30) await addPages(b.id, delta); b.r = read; b.progress = pr; }
    $('#rLoc', root).textContent = hasLocs ? `Página ~${Math.max(1, read)} de ~${b.p}  ·  ${Math.round(pr * 100)} %` : 'Calculando páginas…';
    const d = loc.start.displayed, falta = d ? Math.max(0, d.total - d.page) : 0;
    info = { d, falta, pr, read, hasLocs, idx: loc.start.index }; pintaPie(); pintaMini(); moverHilo(pr); capituloCambio(loc.start.index);
    if (hasLocs) $('#rSlide', root).value = Math.round(pr * 1000);
    if (hasLocs && pr >= 0.985 && !finishedAsked) { finishedAsked = true; await setStatus(b, 'leido'); cierreLibro(b); }
    persist();
  }
  rendition.on('relocated', onProgress); rendition.on('relocated', toca); root.addEventListener('pointerdown', toca, true);
  // Al pasar al capítulo siguiente: un respiro corto con el avance y, si quieres, un resumen de una línea (la app propone uno).
  const avisados = new Set();
  async function capituloCambio(idx) {
    const prev = idxCap; idxCap = idx;
    if (prev == null || prefs.respiro === false || cont || idx !== prev + 1 || avisados.has(prev) || tts.on) return;
    avisados.add(prev);
    const label = ([...capis].reverse().find(x => x.i <= prev) || {}).l || 'Capítulo ' + (prev + 1);
    let sug = ''; try { const it = book.spine.get(prev); const doc = await it.load(book.load.bind(book)); sug = resumenSugerido(doc?.body?.textContent || ''); it.unload(); } catch { }
    const caja = document.createElement('div'); caja.className = 'resp16'; const pr = Math.round((info?.pr || 0) * 100);
    caja.innerHTML = `<b>${esc(label)} terminado</b><span class="small">${pr ? pr + ' % del libro' : ''}</span><textarea rows="2" maxlength="260" placeholder="Si quieres, escribe qué pasó (una línea)" aria-label="Resumen del capítulo">${esc(sug)}</textarea>${sug ? '<span class="small">✨ Resumen propuesto por la app; cámbialo si quieres.</span>' : ''}<div class="rw"><button class="btn g" data-g>Guardar y seguir</button><button class="btn" data-n>Seguir</button></div>`;
    $('.vwrap', root).appendChild(caja); requestAnimationFrame(() => caja.classList.add('on'));
    const quita = () => { caja.classList.remove('on'); setTimeout(() => caja.remove(), 250); };
    caja.querySelector('[data-n]').onclick = quita;
    caja.querySelector('[data-g]').onclick = async () => { const t = caja.querySelector('textarea').value.trim(); if (t) { (b.resu = b.resu || []).push({ cap: label, t }); await persistBook(b); toast('Resumen guardado en la ficha'); } quita(); };
    setTimeout(() => { if (caja.isConnected && document.activeElement !== caja.querySelector('textarea')) quita(); }, 14000);
  }
  // Marcadores: una página marcada con un toque; se ven en el panel de subrayados.
  const marks = () => (b.marks = b.marks || []);
  const marcaDe = loc => { try { const c = new ePub.CFI(); return marks().find(m => c.compare(m.cfi, loc.start.cfi) >= 0 && c.compare(m.cfi, loc.end.cfi) <= 0); } catch { return null; } };
  const pintaMark = loc => { try { loc = loc && loc.start ? loc : rendition.currentLocation(); const on = !!(loc?.start && marcaDe(loc)); $('#rMark', root).setAttribute('aria-pressed', String(on)); $('#rRib', root).classList.toggle('on', on); } catch { } };
  rendition.on('relocated', pintaMark);
  const R22 = L22.iniciar22({ root, b, rendition, prefs, setPref, antes: apre22 });
  import('./margen20.js').then(m => m.iniciarMargen({ root, rendition, book, b })).catch(() => { });
  setTimeout(() => import('./glosario.js').then(m => m.prepararDiccionario(b)).catch(() => { }), 20000);
  $('#rMark', root).onclick = async () => {
    let loc = null; try { loc = rendition.currentLocation(); } catch { }
    if (!loc?.start) return toast('Espera a que cargue la página');
    const m = marcaDe(loc);
    if (m) { b.marks = marks().filter(x => x !== m); toast('Marcador quitado'); }
    else { const pr = book.locations.length() > 0 ? book.locations.percentageFromCfi(loc.start.cfi) : 0; marks().push({ cfi: loc.start.cfi, pct: Math.round(pr * 100), t: Date.now() }); toast('Página marcada'); }
    await persistBook(b); pintaMark();
  };

  $('#rRib', root).onclick = () => $('#rMark', root).click();
  if (prefs.dnd && AN?.noMolestar) { try { AN.noMolestar(true); } catch { } }
  // Brillo cálido de noche, teclas de volumen para pasar página y pantalla siempre encendida
  const calido = document.createElement('div'); calido.id = 'warm'; calido.hidden = true; root.appendChild(calido);
  const pintaCalido = () => { const h = new Date().getHours(); calido.hidden = !(prefs.calido && (h >= 22 || h < 6)); };
  pintaCalido(); const calT = setInterval(pintaCalido, 300000);
  const usaVolumen = () => { try { if (AN?.teclasVolumen) { const on = prefs.vol !== false; AN.teclasVolumen(on); window.__volumen = on ? d => go(d === 'up' ? -1 : 1) : null; } } catch { } };
  const aplicaBarras = () => { try { const m = prefs.barras || 'off'; if (AN?.pantallaCompleta) AN.pantallaCompleta(m === 'off'); if (m === 'pag') setTimeout(() => import('./native.js').then(n => n.pintarBarras()), 80); } catch { } };
  try { aplicaBarras(); if (AN?.orientacion && prefs.orie && prefs.orie !== 'auto') AN.orientacion(prefs.orie); } catch { }
  usaVolumen(); try { if (AN?.pantallaEncendida && prefs.pant !== false) AN.pantallaEncendida(true); } catch { }
  aplicarMargen(true);      // antes de mostrar la primera página solo se fija el ancho; no se re-pagina
  if (prefs.amb) { sonar(prefs.amb, prefs.ambv ?? .35); root.addEventListener('pointerdown', () => { if (prefs.amb) sonar(prefs.amb, prefs.ambv ?? .35); }, { once: true }); }
  await rendition.display(cfiTarget || b.cfi || undefined);
  $('#rskel', root)?.remove();
  import('./recuerdos.js').then(m => m.antesDeSeguir(b));

  // Marcas de capítulo sobre la barra de avance (según el lugar de cada capítulo en el libro).
  const capis = [];
  async function pintaTicks() {
    try {
      const nav = await book.loaded.navigation, n = book.spine.length || 1, ps = new Set();
      capis.length = 0;
      const walk = a => a.forEach(t => { const it = book.spine.get((t.href || '').split('#')[0]); if (it) capis.push({ i: it.index, l: (t.label || '').trim() }); if (it && it.index > 0) ps.add(Math.round(it.index / n * 1000) / 10); t.subitems && walk(t.subitems); }); walk(nav.toc); capis.sort((x, y) => x.i - y.i);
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
    if (cont) { stopTTS(); hideSave(); const c = rendition.manager?.container; if (c) c.scrollBy({ top: dir * Math.round(c.clientHeight * .9), behavior: 'smooth' }); return; }
    ocultaUI(); if (ocupado) return; ocupado = true; stopTTS(); hideSave();
    const ef = prefs.efecto || 'desliza', v = $('#viewer', root), a = animar() && ef !== 'nada';
    const T = d => `translateX(${d * (ef === 'fundido' ? 0 : 26)}px)${ef === 'papel' ? ` perspective(900px) rotateY(${d * 32}deg)` : ''}`, T0 = ef === 'papel' ? 'translateX(0px) perspective(900px) rotateY(0deg)' : 'translateX(0px)';
    try {
      if (a) await v.animate([{ opacity: 1, transform: T0 }, { opacity: .05, transform: T(-dir) }], { duration: ef === 'papel' ? 140 : 90, fill: 'forwards' }).finished;
      await (dir > 0 ? rendition.next() : rendition.prev());
      if (a) { const i = v.animate([{ opacity: .05, transform: T(dir) }, { opacity: 1, transform: T0 }], { duration: ef === 'papel' ? 200 : 130, easing: 'ease-out' }); v.getAnimations().forEach(x => { if (x !== i) x.cancel(); }); await i.finished; }
    } catch { }
    v.getAnimations().forEach(x => x.cancel()); ocupado = false;
  };
  $('#rPrev', root).onclick = () => go(-1);
  $('#rNext', root).onclick = () => go(1);
  const onKey = e => { if (/^(INPUT|TEXTAREA|SELECT)$/.test(e.target?.tagName || '')) return; if (e.key === 'b' || e.key === 'B') { $('#rMark', root).click(); } if ((e.key === 'd' || e.key === 'D') && selCfi && bar) { bar.querySelector('[data-def]')?.click(); } if (e.key === '+' || e.key === '=') $('#fp', root)?.click(); if (e.key === '-') $('#fm', root)?.click(); if (e.key === 'h' || e.key === 'H') { if (selCfi && bar) saveHL(lastColor); } if (e.key === '/') { e.preventDefault?.(); $('#rSearch', root).click(); } const rt = L17m.esRtl(book, rendition) ? -1 : 1; if (e.key === 'ArrowRight') go(rt); if (e.key === 'PageDown') go(1); if (e.key === 'ArrowLeft') go(-rt); if (e.key === 'PageUp') go(-1); if (e.key === 'Escape') { if (!$('#panel', root).hidden) hidePanel(); else close(); } };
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
        const t = e.changedTouches[0], ahora = Date.now(), fx = fxDe(c.window, t.clientX);
        if (fx < .25 || fx > .75) { ult = null; return; }
        if (ult && ahora - ult.t < 320 && Math.hypot(t.clientX - ult.x, t.clientY - ult.y) < 30) {
          ult = null; const pal = prefs.dtDef !== false ? palabraEn(d, t.clientX, t.clientY) : '';
          if (pal) { try { c.window.getSelection().removeAllRanges(); } catch { } fnCierra(); import('./glosario.js').then(m => m.definir(pal, fraseEn(d, t.clientX, t.clientY), b)); }
          else { $('#rMark', root).click(); const h = document.createElement('div'); h.className = 'heartx'; h.textContent = '♥'; $('.vwrap', root).appendChild(h); setTimeout(() => h.remove(), 750); }
        } else ult = { t: ahora, x: t.clientX, y: t.clientY };
      }, { passive: true });
    } catch { }
  });
  rendition.on('touchstart', e => { toca(); tx = e.changedTouches[0].screenX; ty = e.changedTouches[0].screenY; });
  rendition.on('touchend', e => { if (cont) return; const dx = e.changedTouches[0].screenX - tx, dy = e.changedTouches[0].screenY - ty; if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5) go(dx < 0 ? 1 : -1); });
  const ZDEF = { norm: { izq: 'ant', der: 'sig', arr: 'menu', aba: 'barra', cen: 'ambas' }, tercios: { izq: 'ant', der: 'sig', arr: 'menu', aba: 'barra', cen: 'ambas' }, zurdo: { izq: 'sig', der: 'ant', arr: 'menu', aba: 'barra', cen: 'ambas' }, solo: { izq: 'nada', der: 'sig', arr: 'menu', aba: 'barra', cen: 'ambas' } };
  const ZNOM = { izq: 'Borde izquierdo', der: 'Borde derecho', arr: 'Franja de arriba', aba: 'Franja de abajo', cen: 'Centro' };
  const ZACC = { sig: 'Página siguiente', ant: 'Página anterior', menu: 'Mostrar la cabecera', barra: 'Mostrar la barra de avance', ambas: 'Mostrar u ocultar las dos', nada: 'No hace nada' };
  const zmapa0 = () => prefs.zonas === 'perso' ? { ...ZDEF.norm, ...(prefs.zmap || {}) } : (ZDEF[prefs.zonas || 'norm'] || ZDEF.norm);
  const zmapa = () => L17m.esRtl(book, rendition) ? L17m.swapRtl(zmapa0()) : zmapa0();
  // Zonas por defecto: un tercio a cada lado y el centro; sin franjas arriba ni abajo (solo en «Personalizada»).
  const geom = () => { const z = prefs.zonas || 'norm'; const G = { norm: [true, 30, 30, 14, 90], zurdo: [true, 70, 70, 14, 90], tercios: [false, 33, 67, 0, 100], solo: [false, 15, 45, 0, 100], perso: [true, 22, 78, 12, 88] }[z] || [true, 30, 30, 14, 90]; return { filas: G[0], L: G[1], R: G[2], T: G[3], B: G[4] }; };
  const zonaDe = (xf, yf) => { const { filas, L, R, T, B } = geom(); if (filas && yf < T / 100) return 'arr'; if (filas && yf > B / 100) return 'aba'; if (xf < L / 100) return 'izq'; if (xf > R / 100) return 'der'; return 'cen'; };
  // Posición horizontal del toque sobre la pantalla (0 a 1). El iframe de epub.js mide todo el capítulo, así que se mide contra el marco visible.
  const fxDe = (view, x) => { try { const fe = view.frameElement.getBoundingClientRect(), wr = $('.vwrap', root).getBoundingClientRect(); return Math.min(1, Math.max(0, (fe.left + x - wr.left) / wr.width)); } catch { const w = view.innerWidth || 1; return (x % w) / w; } };
  function accion(a) {
    if (a === 'sig') go(1); else if (a === 'ant') go(-1); else if (a === 'menu') muestraUI(true, false); else if (a === 'barra') muestraUI(false, true); else if (a === 'ambas') alternarBarras();
  }
  rendition.on('click', e => { // cada parte de la pantalla hace una cosa (se elige en Letra y voz → Comodidad)
    toca(); if (Date.now() - ntAbierta < 450) return;
    fnCierra();
    const w = e.view?.innerWidth || 0; if (!w || (e.view.getSelection && String(e.view.getSelection()))) return;
    const wr = $('.vwrap', root).getBoundingClientRect(), vr = $('#viewer', root).getBoundingClientRect(), fx = fxDe(e.view, e.clientX);
    let yf = .5; try { const fe = e.view.frameElement.getBoundingClientRect(); yf = (fe.top + e.clientY - wr.top) / wr.height; } catch { }
    const z = zonaDe(fx, yf), m = zmapa(); L17?.destello(fx * wr.width, yf * wr.height);
    if (z === 'cen') { if (!panel.hidden) return hidePanel(); if (+prefs.auto && !tts.on) { autoPausa = !autoPausa; toast(autoPausa ? 'Avance automático en pausa' : 'Avance automático activado'); return; } if (prefs.focus) moverBanda(e.clientY); if (tts.on) { saltarA(e); return; } if (!prefs.focus) accion(m.cen); else if (root.classList.contains('ui-t') || root.classList.contains('ui-b')) ocultaUI(); return; }
    if (!panel.hidden) return hidePanel();
    accion(m[z]);
  });
  // Toques en los márgenes (fuera del texto): arriba, abajo y a los lados también cuentan.
  $('.vwrap', root).addEventListener('click', e => {
    const t = e.target; if (!(t.classList.contains('vwrap') || t.id === 'viewer' || t.classList.contains('epub-container') || t.classList.contains('epub-view'))) return;
    toca(); const wr = $('.vwrap', root).getBoundingClientRect(); if (!wr.width || !wr.height) return;
    if (!panel.hidden) return hidePanel();
    const z = zonaDe((e.clientX - wr.left) / wr.width, (e.clientY - wr.top) / wr.height); L17?.destello(e.clientX - wr.left, e.clientY - wr.top); accion(zmapa()[z]);
  });
  // Modo enfoque: una banda clara que se mueve donde tocas; el resto de la página se atenúa.
  const banda = $('#fband', root);
  function moverBanda(y) { banda.style.setProperty('--y', Math.round(y) + 'px'); }
  function aplicarEnfoque() { banda.hidden = !prefs.focus; if (prefs.focus && !banda.style.getPropertyValue('--y')) moverBanda($('.vwrap', root).clientHeight * .4); }
  aplicarEnfoque();
  if (cont) setTimeout(() => { try { rendition.manager.container.addEventListener('scroll', mostrarHilo, { passive: true }); } catch { } }, 400);
  // Arrastrar por un borde: brillo o tamaño de la letra (según lo elegido). Un toque en la tira hace lo que diga esa zona.
  const veil = $('#veil', root), tip = $('#brtip', root); let tipT;
  const aplicarBrillo = () => { veil.style.opacity = String(Math.min(.75, Math.max(0, prefs.dim || 0))); };
  aplicarBrillo();
  const tira = (el, lado) => {
    el.addEventListener('pointerdown', e => {
      const modo = lado === 'izq' ? (prefs.dragL || 'brillo') : (prefs.dragR || 'nada'), y0 = e.clientY, h = $('.vwrap', root).clientHeight || 600;
      const d0 = modo === 'brillo' ? (prefs.dim || 0) : fsz; let movio = false; el.setPointerCapture(e.pointerId);
      const mv = ev => {
        const dy = ev.clientY - y0; if (Math.abs(dy) > 8) movio = true; if (!movio || modo === 'nada') return;
        if (modo === 'brillo') { prefs.dim = Math.min(.75, Math.max(0, d0 + dy / h)); aplicarBrillo(); tip.textContent = `Brillo ${Math.round((1 - (prefs.dim || 0) / .75 * .8) * 100)} %`; }
        else { const n = Math.max(70, Math.min(220, Math.round((d0 - dy / h * 140) / 10) * 10)); if (n !== fsz) { fsz = n; setPref('fsz', fsz); applySize(); } tip.textContent = `Letra al ${fsz} %`; }
        tip.hidden = false; clearTimeout(tipT);
      };
      const up = () => {
        el.removeEventListener('pointermove', mv); el.removeEventListener('pointerup', up); el.removeEventListener('pointercancel', up);
        if (movio && modo !== 'nada') { if (modo === 'brillo') { setPref('dim', prefs.dim || 0); } guardaP(); tipT = setTimeout(() => { tip.hidden = true; }, 700); }
        else accion(zmapa()[lado]);
      };
      el.addEventListener('pointermove', mv); el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
    });
  };
  const sL = $('#brstrip', root), sR = $('#rstrip', root); tira(sL, 'izq'); tira(sR, 'der');
  // Avance automático: la página pasa sola (o el texto se desliza) a la velocidad que elijas; un toque en el centro lo pausa.
  const AUTOS = { 1: [14, 60], 2: [28, 40], 3: [50, 25] }; let autoT = null, acumPx = 0;
  function aplicaAuto() {
    clearInterval(autoT); autoT = null; const k = +(prefs.auto || 0); autoPausa = false; root.classList.toggle('auto16', !!k); if (!k) return;
    const [pxs, spp] = AUTOS[k]; let seg = 0;
    autoT = setInterval(() => {
      if (autoPausa || tts.on || !panel.hidden || !ready) return;
      if (cont) { const c = rendition.manager?.container; if (!c) return; acumPx += pxs * .05; const n = Math.floor(acumPx); if (n >= 1) { c.scrollBy(0, n); acumPx -= n; } }
      else { seg += .05; if (seg >= spp) { seg = 0; go(1); } }
    }, 50);
  }
  const aplicaTiras = () => { sL.style.pointerEvents = (prefs.dragL || 'brillo') === 'nada' ? 'none' : ''; sR.style.pointerEvents = (prefs.dragR || 'nada') === 'nada' ? 'none' : ''; };
  aplicaTiras();
  // Después de saltar lejos (barra o capítulos) aparece un botón para volver al punto exacto donde estabas.
  let origen = null, volverT;
  const aqui = () => ({ cfi: b.cfi, pag: Math.round(+$('#rSlide', root).value / 1000 * b.p) });
  const chipV = $('#rVolver', root);
  const ofrecer = o => { origen = o; muestraUI(false, true); $('#rVo', root).textContent = Math.max(1, o.pag); chipV.hidden = false; requestAnimationFrame(() => chipV.classList.add('on')); clearTimeout(volverT); volverT = setTimeout(escondeV, 14000); };
  const escondeV = () => { chipV.classList.remove('on'); setTimeout(() => { if (!chipV.classList.contains('on')) chipV.hidden = true; }, 250); };
  const preparaV = () => { if (!chipV.classList.contains('on')) origen = aqui(); };
  $('#rSlide', root).addEventListener('pointerdown', preparaV); $('#rSlide', root).addEventListener('keydown', preparaV);
  $('#rSlide', root).addEventListener('input', e => { if (!origen) return; const p = Math.round(e.target.value / 1000 * b.p); if (Math.abs(p - origen.pag) > 20) ofrecer(origen); else escondeV(); });
  chipV.onclick = () => { if (origen?.cfi) { stopTTS(); rendition.display(origen.cfi); } escondeV(); };
  const bub = $('#rbub', root); let bubT = 0, bubRun = 0;
  $('#rSlide', root).addEventListener('input', e => {
    if (!ready) return; const pc = e.target.value / 1000, pag = Math.max(1, Math.round(pc * b.p)), my = ++bubRun;
    bub.style.left = Math.min(78, Math.max(22, pc * 100)) + '%'; bub.classList.add('on'); clearTimeout(bubT); bubT = setTimeout(() => bub.classList.remove('on'), 1500);
    let cfi = null; try { cfi = book.locations.cfiFromPercentage(pc); } catch { }
    let cap = ''; try { const idx = book.spine.get(cfi)?.index ?? 0; cap = ([...capis].reverse().find(x => x.i <= idx) || {}).l || ''; } catch { }
    $('b', bub).textContent = `${cap ? cap + ' · ' : ''}pág. ${pag}`; $('i', bub).textContent = '';
    setTimeout(async () => { if (my !== bubRun || !cfi) return; try { const r = await book.getRange(cfi); if (my !== bubRun || !r) return; const t = (r.toString() || '').replace(/\s+/g, ' ').trim().slice(0, 70); if (t) $('i', bub).textContent = '«' + t + '…»'; } catch { } }, 160);
  });
  $('#rSlide', root).addEventListener('change', () => { clearTimeout(bubT); bubT = setTimeout(() => bub.classList.remove('on'), 400); });
  $('#rSlide', root).oninput = e => { if (!ready) return; stopTTS(); const c = book.locations.cfiFromPercentage(e.target.value / 1000); if (c) rendition.display(c); };

  /* ----- paneles ----- */
  const panel = $('#panel', root);
  const dock = () => { root.classList.toggle('pan', !panel.hidden); if (innerWidth >= 1000) setTimeout(() => { try { rendition.resize(); } catch { } }, 90); };
  const showPanel = html => { panel.innerHTML = html; panel.hidden = false; ocultaUI(); dock(); };
  const hidePanel = () => { panel.hidden = true; panel.innerHTML = ''; dock(); };
  const togglePanel = (name, html, after) => { if (!panel.hidden && panel.dataset.k === name) return hidePanel(); panel.dataset.k = name; showPanel(html); after && after(); };

  $('#rMas', root).onclick = () => {
    const viejo = $('.rmenu', root); if (viejo) return viejo.remove();
    const m = document.createElement('div'); m.className = 'rmenu'; m.setAttribute('role', 'menu');
    m.innerHTML = L17m.menuHtml(ic, !!book.pageList?.pages?.length);
    root.appendChild(m);
    m.onclick = e => { const a = e.target.closest('[data-a]')?.dataset.a; if (!a) return; m.remove(); if (a === 'l22res') return R22.resumen(); if (/^l1[78]/.test(a)) return L17?.accion(a); $('#' + a, root).click(); };
    setTimeout(() => root.addEventListener('click', function fuera(e) { if (!e.target.closest('.rmenu,#rMas')) { m.remove(); root.removeEventListener('click', fuera); } }), 0);
  };
  // La cabecera y la barra de avance salen por encima de la página solo cuando las llamas; se esconden solas.
  let uiT;
  const ocultaUI = () => { clearTimeout(uiT); root.classList.remove('ui-t', 'ui-b'); $('.rmenu', root)?.remove(); };
  const muestraUI = (t, bb) => { root.classList.toggle('ui-t', !!t); root.classList.toggle('ui-b', !!bb); clearTimeout(uiT); if (t || bb) uiT = setTimeout(ocultaUI, 5500); };
  root.addEventListener('pointerdown', e => { if (e.target.closest('.rbar,.rfoot,.rmenu')) muestraUI(root.classList.contains('ui-t'), root.classList.contains('ui-b')); }, true);
  const alternarBarras = () => { if (!panel.hidden) return hidePanel(); if (root.classList.contains('ui-t') || root.classList.contains('ui-b')) ocultaUI(); else muestraUI(true, true); };

  $('#rToc', root).onclick = () => togglePanel('toc', `<h3>Capítulos</h3><div class="toc" id="tocl">Cargando…</div>`, async () => {
    const nav = await book.loaded.navigation, flat = [];
    const walk = (a, d) => a.forEach(t => { flat.push([t.label.trim(), t.href, d]); t.subitems && walk(t.subitems, d + 1); }); walk(nav.toc, 0);
    $('#tocl', root).innerHTML = flat.length ? flat.map(([l, h, d], i) => { const mm = L17m.minCapitulo(book, h, flat[i + 1]?.[1], fmtMin); return `<a data-i="${i}" style="padding-left:${d * 16}px">${esc(l)}${mm ? ` <span class="small" style="opacity:.6">· ${mm}</span>` : ''}</a>`; }).join('') : 'Este libro no trae índice.';
    $$('#tocl a', root).forEach(a => a.onclick = () => { stopTTS(); const o = aqui(); rendition.display(flat[+a.dataset.i][1]); hidePanel(); if (o.cfi) ofrecer(o); });
  });

  let lastHL = null;
  $('#rSearch', root).onclick = () => togglePanel('search', `<h3>Buscar en el libro</h3><input type="search" id="q" placeholder="Palabra o frase" aria-label="Buscar en el libro"><div class="rchips" id="qrec" style="margin-top:8px"></div><div class="rchips" id="qf16" style="margin-top:6px"><button type="button" data-f="" aria-pressed="true">Todo</button><button type="button" data-f="d" aria-pressed="false">Solo diálogos</button><button type="button" data-f="n" aria-pressed="false">Mis notas</button></div><div class="small" id="qc" style="margin:8px 0"></div><div id="qr"></div>`, () => {
    const q = $('#q', root); q.focus(); let run = 0;
    const recs = () => { try { return JSON.parse(localStorage.getItem('bv-qrec') || '[]'); } catch { return []; } };
    const pintaRec = () => { $('#qrec', root).innerHTML = recs().map(x => `<button type="button" data-r="${esc(x)}">${esc(x)}</button>`).join(''); $$('#qrec [data-r]', root).forEach(x => x.onclick = () => { q.value = x.dataset.r; q.onkeydown({ key: 'Enter' }); }); };
    pintaRec();
    $$('#qf16 button', root).forEach(x => x.onclick = () => { $$('#qf16 button', root).forEach(y => y.setAttribute('aria-pressed', y === x)); $('#qr', root).dataset.f = x.dataset.f; if (x.dataset.f === 'n') { const t = q.value.trim().toLowerCase(); const l = S.notes.filter(n => n.bookId === b.id && t && ((n.text || '') + ' ' + (n.comment || '')).toLowerCase().includes(t)); $('#qc', root).textContent = l.length ? `${l.length} en tus notas y subrayados` : 'Ninguna de tus notas lo menciona'; $('#qn16', root)?.remove(); const bx = document.createElement('div'); bx.id = 'qn16'; bx.innerHTML = l.map(n => `<button class="hit" data-c="${esc(n.cfi || '')}">${n.emo ? n.emo + ' ' : ''}${esc((n.comment || n.text).slice(0, 140))}</button>`).join(''); $('#qr', root).before(bx); $$('[data-c]', bx).forEach(a => a.onclick = () => { if (a.dataset.c) { rendition.display(a.dataset.c); hidePanel(); } }); } else $('#qn16', root)?.remove(); });
    q.onkeydown = async e => {
      if (e.key !== 'Enter' || !q.value.trim()) return;
      const my = ++run, term = q.value.trim(), out = $('#qr', root); out.innerHTML = ''; let n = 0;
      try { localStorage.setItem('bv-qrec', JSON.stringify([term, ...recs().filter(x => x !== term)].slice(0, 6))); pintaRec(); } catch { }
      const re = new RegExp('(' + term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + ')', 'ig');
      for (const item of book.spine.spineItems) {
        if (my !== run) return;
        $('#qc', root).textContent = n ? `${n} resultados… buscando` : 'Buscando…';
        try {
          await item.load(book.load.bind(book));
          const lbl = ([...capis].reverse().find(x => x.i <= item.index) || {}).l || ''; let titulo = false;
          for (const h of item.find(term)) {
            if (!titulo && lbl) { titulo = true; out.insertAdjacentHTML('beforeend', `<div class="small grp16">${esc(lbl)}</div>`); }
            if (prefs.nospoil && L17?.futuro(h.cfi)) continue;
            n++; const a = document.createElement('button'); a.className = 'hit'; a.dataset.d = /[—«“]/.test(h.excerpt) ? '1' : ''; a.innerHTML = esc(h.excerpt).replace(re, '<mark>$1</mark>');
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
  const nativa = !!(AN && AN.ttsDisponible && AN.ttsDisponible());
  // Voz neuronal sin conexión (si está instalada y elegida); si no, la voz de Android o la del navegador.
  const neuralId = () => { try { return AN && AN.neuralLista && prefs.neural && AN.neuralLista(prefs.neural) ? prefs.neural : null; } catch { return null; } };
  const propia = () => nativa || !!neuralId();      // las dos avisan desde Android cuando termina cada frase
  const hayVoz = () => nativa || !!neuralId() || ('speechSynthesis' in window);
  const vozLang = v => b.lang && !/^es/.test(b.lang) ? v.find(x => String(x.lang || '').toLowerCase().startsWith(b.lang)) : null;
  const voices = () => {
    try {
      if (nativa) return JSON.parse(AN.ttsVoces() || '[]').sort((a, b) => (b.net - a.net) || (b.q - a.q) || a.name.localeCompare(b.name));
      return (speechSynthesis.getVoices() || []).filter(v => v.lang.toLowerCase().startsWith('es')).map(v => ({ name: v.name, lang: v.lang, net: false }));
    } catch { return []; }
  };
  let mgT = 0;
  const seg = (name, items, cur) => `<div class="seg">${items.map(([k, n]) => `<button data-${name}="${k}" aria-selected="${cur === k}">${n}</button>`).join('')}</div>`;
  let pestana = 'texto';
  const abrirOpt = () => togglePanel('opt', `<div class="phead"><h3>Letra y voz</h3><button class="iconbtn" id="pcerrar" aria-label="Cerrar">${ic('x')}</button></div>
    <div class="ptabs" role="tablist">${[['texto', 'Texto'], ['comodidad', 'Comodidad'], ['voz', 'Voz y sonido']].map(([k, n]) => `<button role="tab" data-tab="${k}" aria-selected="${pestana === k}">${n}</button>`).join('')}</div>
    <div class="opts" data-pane="texto" ${pestana === 'texto' ? '' : 'hidden'}>
      <input type="range" id="fszr" data-n="Letra" data-ic="size" data-u=" %" min="70" max="220" step="10" value="${fsz}">
      <input type="range" id="lh" data-n="Interlineado" data-ic="lh" data-div="10" min="12" max="24" value="${prefs.lh || 16}">
      <input type="range" id="mg" data-n="Márgenes" data-ic="mar" data-u=" px" min="0" max="40" value="${Math.min(40, prefs.mar ?? 14)}">
    <div><div class="small" style="margin-bottom:6px">Perfil de lectura</div>${seg('pf', [['dia', 'Día'], ['noche', 'Noche'], ['cama', 'Cama']], prefs.perfil)}
      <label class="chk"><input type="checkbox" id="perfA" ${prefs.perfAuto ? 'checked' : ''}> Pasar solo a «Noche» al anochecer (20:00) y a «Día» al amanecer</label></div>
    <div><div class="small" style="margin-bottom:6px">Fondo</div>${seg('th', [['paper', 'Papel'], ['sepia', 'Sepia'], ['night', 'Noche'], ['warm', 'Noche cálida'], ['custom', 'Propio']], root.dataset.theme)}
      <div class="row" id="cprop" ${root.dataset.theme === 'custom' ? '' : 'hidden'} style="gap:8px;align-items:center;margin-top:8px"><label class="chk" style="gap:6px">Fondo <input type="color" id="cbg" value="${prefs.cbg || '#1b2a2f'}"></label><label class="chk" style="gap:6px">Texto <input type="color" id="cfg" value="${prefs.cfg || '#e6ecea'}"></label><button class="btn ghost" id="cpor" type="button" style="color:inherit">✨ Colores de la portada</button></div>
      <label class="chk"><input type="checkbox" id="autoN" ${prefs.autoNoche ? 'checked' : ''}> Noche cálida automática (22:00 a 6:00)</label></div>
    <label>Tipografía<select id="fsel">${Object.entries(FONTS).map(([k, [n]]) => `<option value="${k}" ${(prefs.font || 'kindle') === k ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
    <label>Tu propia letra (.ttf, .otf)<input type="file" id="ffile" accept=".ttf,.otf,.woff,.woff2"></label>
    <div class="row"><label class="chk"><input type="checkbox" id="poec" ${esPoesia(b) ? 'checked' : ''}> Formato de versos (poesía y teatro)</label><label class="chk"><input type="checkbox" id="anch" ${prefs.ancho !== false ? 'checked' : ''}> Limitar el ancho de la línea en pantallas grandes</label><label class="chk"><input type="checkbox" id="impr" ${prefs.impreso !== false ? 'checked' : ''}> Estilo de libro impreso</label><label class="chk"><input type="checkbox" id="just" ${prefs.just ? 'checked' : ''}> Justificado</label><label class="chk"><input type="checkbox" id="focus" ${prefs.focus ? 'checked' : ''}> Modo enfoque</label><label class="chk"><input type="checkbox" id="anim" ${prefs.anim !== false ? 'checked' : ''}> Animar páginas</label><label class="chk"><input type="checkbox" id="contc" ${cont ? 'checked' : ''}> Desplazamiento continuo (deslizar en vez de pasar página)</label></div>
    </div>
    <div class="opts" data-pane="comodidad" ${pestana === 'comodidad' ? '' : 'hidden'}>
      <input type="range" id="br" data-n="Brillo" data-ic="sun" data-u=" %" min="20" max="100" value="${Math.round((1 - (prefs.dim || 0) / .75 * .8) * 100)}">
    ${ayudas.html()}
    <div class="row"><label class="chk"><input type="checkbox" id="dtd" ${prefs.dtDef !== false ? 'checked' : ''}> Doble toque en una palabra para definirla</label><label class="chk"><input type="checkbox" id="pal" ${prefs.palAuto !== false ? 'checked' : ''}> Guardar solas las palabras que defino</label><label class="chk"><input type="checkbox" id="rap" ${prefs.rapido ? 'checked' : ''}> Subrayado rápido (al elegir un texto se subraya solo)</label><label class="chk"><input type="checkbox" id="frm" ${prefs.formas ? 'checked' : ''}> Subrayados con forma (liso, punteado, rayas) además del color</label><label class="chk"><input type="checkbox" id="rea" ${prefs.reac !== false ? 'checked' : ''}> Reacciones (😢 😂 😮) al elegir un texto</label><label class="chk"><input type="checkbox" id="zim" ${prefs.zoomImg !== false ? 'checked' : ''}> Tocar una imagen del libro la agranda</label><label class="chk"><input type="checkbox" id="hon" ${prefs.honesto !== false ? 'checked' : ''}> Tiempo honesto (no cuenta si pasan 3 min sin tocar)</label><label class="chk"><input type="checkbox" id="oj" ${prefs.ojos ? 'checked' : ''}> Descanso para los ojos cada 20 minutos</label><label class="chk"><input type="checkbox" id="rsp" ${prefs.respiro !== false ? 'checked' : ''}> Un respiro al terminar cada capítulo</label></div>
    <label>Avance automático<select id="aut">${[['0', 'Apagado'], ['1', 'Lento'], ['2', 'Medio'], ['3', 'Rápido']].map(([k, n]) => `<option value="${k}" ${String(prefs.auto || 0) === k ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
    <label>Al pasar de página<select id="efe">${[['desliza', 'Deslizar'], ['fundido', 'Desvanecer'], ['papel', 'Como papel'], ['nada', 'Sin efecto']].map(([k, n]) => `<option value="${k}" ${(prefs.efecto || 'desliza') === k ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
    <div class="row"><label class="chk"><input type="checkbox" id="bioc" ${prefs.bio ? 'checked' : ''}> Lectura asistida (resalta el inicio de cada palabra)</label><label class="chk"><input type="checkbox" id="cal" ${prefs.calido ? 'checked' : ''}> Brillo cálido de noche (22:00 a 6:00)</label>
      ${AN?.teclasVolumen ? `<label class="chk"><input type="checkbox" id="vol" ${prefs.vol !== false ? 'checked' : ''}> Pasar página con las teclas de volumen</label><label class="chk"><input type="checkbox" id="pan" ${prefs.pant !== false ? 'checked' : ''}> Mantener la pantalla encendida</label>` : ''}</div>
    ${AN?.pantallaCompleta ? `<label>Barras del teléfono<select id="barr"><option value="off" ${(prefs.barras || 'off') === 'off' ? 'selected' : ''}>Ocultas (se ven al deslizar desde el borde)</option><option value="pag" ${prefs.barras === 'pag' ? 'selected' : ''}>Del color de la página</option><option value="azul" ${prefs.barras === 'azul' ? 'selected' : ''}>Como antes</option></select></label><label>Orientación<select id="orie"><option value="auto" ${(prefs.orie || 'auto') === 'auto' ? 'selected' : ''}>Automática</option><option value="v" ${prefs.orie === 'v' ? 'selected' : ''}>Vertical</option><option value="h" ${prefs.orie === 'h' ? 'selected' : ''}>Horizontal</option></select></label>` : ''}
    <label class="chk"><input type="checkbox" id="resc" ${prefs.resumen !== false ? 'checked' : ''}> Resumen al salir (si leíste 2 minutos o más)</label>
    <label class="chk"><input type="checkbox" id="ges" ${prefs.gestos !== false ? 'checked' : ''}> Gestos: doble toque marca la página y pellizcar cambia la letra</label>
    <label>Zonas de toque<select id="zon"><option value="norm" ${(prefs.zonas || 'norm') === 'norm' ? 'selected' : ''}>Estándar (derecha avanza, izquierda vuelve, arriba y abajo abren menús)</option><option value="zurdo" ${prefs.zonas === 'zurdo' ? 'selected' : ''}>Zurdo (invertido)</option><option value="tercios" ${prefs.zonas === 'tercios' ? 'selected' : ''}>Tercios (el centro abre el menú)</option><option value="solo" ${prefs.zonas === 'solo' ? 'selected' : ''}>Una mano (casi todo avanza, sin franjas)</option><option value="perso" ${prefs.zonas === 'perso' ? 'selected' : ''}>Personalizadas</option></select></label>
    <div id="zdet" class="zdet">${Object.keys(ZNOM).map(k => `<label>${ZNOM[k]}<select data-zs="${k}">${Object.entries(ZACC).map(([a, n]) => `<option value="${a}" ${zmapa()[k] === a ? 'selected' : ''}>${n}</option>`).join('')}</select></label>`).join('')}
      <label>Arrastrar por el borde izquierdo<select id="dgl"><option value="brillo" ${(prefs.dragL || 'brillo') === 'brillo' ? 'selected' : ''}>Cambia el brillo</option><option value="letra" ${prefs.dragL === 'letra' ? 'selected' : ''}>Cambia el tamaño de la letra</option><option value="nada" ${prefs.dragL === 'nada' ? 'selected' : ''}>Nada</option></select></label>
      <label>Arrastrar por el borde derecho<select id="dgr"><option value="nada" ${(prefs.dragR || 'nada') === 'nada' ? 'selected' : ''}>Nada</option><option value="letra" ${prefs.dragR === 'letra' ? 'selected' : ''}>Cambia el tamaño de la letra</option><option value="brillo" ${prefs.dragR === 'brillo' ? 'selected' : ''}>Cambia el brillo</option></select></label>
      <button class="btn ghost" id="zver" type="button" style="color:inherit">Ver las zonas sobre la página</button></div>
    <label class="chk"><input type="checkbox" id="l17c-facil" ${prefs.facil ? 'checked' : ''}> Lectura fácil: más espacio entre letras y palabras</label>
    <label class="chk"><input type="checkbox" id="l17c-aprende" ${prefs.aprende !== false ? 'checked' : ''}> Aprender mi luz y mi letra según la hora</label>
    <label class="chk"><input type="checkbox" id="l17c-sugiere" ${prefs.sugiere !== false ? 'checked' : ''}> Proponer frases para guardar al terminar un capítulo</label>
    <label class="chk"><input type="checkbox" id="l17c-nospoil" ${prefs.nospoil ? 'checked' : ''}> Buscar sin spoilers (oculta lo que aún no has leído)</label>
    <label class="chk"><input type="checkbox" id="l17c-sacude" ${prefs.sacude !== false ? 'checked' : ''}> Sacudir el teléfono pausa la lectura en voz alta</label>
    <label class="chk"><input type="checkbox" id="l17c-atenua" ${prefs.atenua !== false ? 'checked' : ''}> Oscurecer poco a poco los últimos 5 minutos del temporizador de sueño</label>
    ${window.AndroidApp?.noMolestar ? `<label class="chk"><input type="checkbox" id="dnd" ${prefs.dnd ? 'checked' : ''}> No molestar mientras leo</label>` : ''}
    </div>
    <div class="opts" data-pane="voz" ${pestana === 'voz' ? '' : 'hidden'}>
    <label>Voz para leer en voz alta<select id="vsel">${voices().map(v => `<option value="${esc(v.name)}" ${v.name === prefs.voice ? 'selected' : ''}>${esc(nativa ? v.name.replace(/-/g, ' ') : v.name)} (${esc(v.lang)})${v.net ? ' · alta calidad' : ''}</option>`).join('') || '<option value="">Voz predeterminada del dispositivo</option>'}</select></label>
    <div id="vneu"></div>
    <label>Voz de los diálogos (lo que va entre rayas)<select id="vsel2"><option value="">Igual que el narrador${nativa ? '' : ' (un poco más aguda)'}</option>${voices().map(v => `<option value="${esc(v.name)}" ${v.name === prefs.voice2 ? 'selected' : ''}>${esc(nativa ? v.name.replace(/-/g, ' ') : v.name)}</option>`).join('')}</select></label>
    <label>Velocidad<select id="rate">${RATES.map(r => `<option value="${r}" ${(prefs.rate || 1) === r ? 'selected' : ''}>${String(r).replace('.', ',')}x</option>`).join('')}</select></label>
    <label>Sonido ambiente<select id="amb">${SONIDOS.map(([k, n]) => `<option value="${k}" ${(prefs.amb || '') === k ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
      <input type="range" id="ambv" data-n="Volumen del sonido" data-ic="vol" data-u=" %" min="5" max="100" value="${Math.round((prefs.ambv ?? .35) * 100)}">
    </div>`, () => {
    $('#pcerrar', root).onclick = () => hidePanel();
    $$('[data-tab]', root).forEach(t => t.onclick = () => { pestana = t.dataset.tab; $$('[data-tab]', root).forEach(x => x.setAttribute('aria-selected', x === t)); $$('[data-pane]', root).forEach(x => { x.hidden = x.dataset.pane !== pestana; }); $('#panel', root).scrollTop = 0; });
    $$('[data-th]', root).forEach(b2 => b2.onclick = () => { applyTheme(b2.dataset.th); $$('[data-th]', root).forEach(x => x.setAttribute('aria-selected', x === b2)); guardaP(); });
    $$('[data-pf]', root).forEach(b2 => b2.onclick = () => {
      const k = b2.dataset.pf; poneP(k); fsz = prefs.fsz; applyTheme(prefs.theme); applySize(); aplicarBrillo();
      $$('[data-pf]', root).forEach(x => x.setAttribute('aria-selected', x === b2)); $$('[data-th]', root).forEach(x => x.setAttribute('aria-selected', x.dataset.th === prefs.theme));
      const z = $('#fszr', root), br2 = $('#br', root); z.value = fsz; z.dispatchEvent(new Event('input')); br2.value = Math.round((1 - (prefs.dim || 0) / .75 * .8) * 100); br2.dispatchEvent(new Event('input'));
    });
    $('#perfA', root).onchange = e => { setPref('perfAuto', e.target.checked); setPref('perfAutoVez', ''); };
    $('#contc', root).onchange = e => { setPref('cont', e.target.checked); toast(e.target.checked ? 'Desplazamiento continuo activado' : 'Páginas activadas'); const c = b.cfi, id = b.id; close(); setTimeout(() => openReader(id, c), 250); };
    $('#resc', root).onchange = e => setPref('resumen', e.target.checked);
    $('#barr', root)?.addEventListener('change', e => { setPref('barras', e.target.value); aplicaBarras(); });
    $('#orie', root)?.addEventListener('change', e => { setPref('orie', e.target.value); try { AN.orientacion(e.target.value); } catch { } });
    $('#ayu', root)?.addEventListener('change', e => ayudas.poner(e.target.value));
    if ($('#raf', root)) $('#raf', root).onclick = () => { if (!ayudas.rafaga(prefs.ppm || 300, v => { setPref('ppm', v); prefs.ppm = v; })) toast('No hay texto para la ráfaga aquí'); else abrirOpt(); };
    $('#autoN', root).onchange = e => { setPref('autoNoche', e.target.checked); prefs.autoNoche = e.target.checked; };
    $('#fsel', root).onchange = e => { setPref('font', e.target.value); reestilo(); };
    $('#fszr', root).oninput = e => { fsz = +e.target.value; setPref('fsz', fsz); applySize(); guardaP(); };
    $('#lh', root).oninput = e => { setPref('lh', +e.target.value); clearTimeout(mgT); mgT = setTimeout(reestilo, 120); };
    $('#mg', root).oninput = e => { setPref('mar', +e.target.value); clearTimeout(mgT); mgT = setTimeout(aplicarMargen, 120); };
    $('#impr', root).onchange = e => { setPref('impreso', e.target.checked); reestilo(); };
    $('#bioc', root).onchange = async e => { setPref('bio', e.target.checked); prefs.bio = e.target.checked; toast('Se aplica al pasar de página'); try { const c = rendition.currentLocation()?.start?.cfi; if (c) await rendition.display(c); } catch { } };
    $('#cal', root).onchange = e => { setPref('calido', e.target.checked); pintaCalido(); };
    $('#vol', root)?.addEventListener('change', e => { setPref('vol', e.target.checked); usaVolumen(); });
    $('#pan', root)?.addEventListener('change', e => { setPref('pant', e.target.checked); try { AN.pantallaEncendida(e.target.checked); } catch { } });
    $('#zon', root).onchange = e => { setPref('zonas', e.target.value); prefs.zonas = e.target.value; $$('[data-zs]', root).forEach(x => { x.value = zmapa()[x.dataset.zs]; }); };
    $$('[data-zs]', root).forEach(x => x.onchange = () => { const mp = { ...zmapa(), [x.dataset.zs]: x.value }; prefs.zmap = mp; setPref('zmap', mp); prefs.zonas = 'perso'; setPref('zonas', 'perso'); $('#zon', root).value = 'perso'; });
    $('#dgl', root).onchange = e => { setPref('dragL', e.target.value); aplicaTiras(); };
    $('#dgr', root).onchange = e => { setPref('dragR', e.target.value); aplicaTiras(); };
    $('#zver', root).onclick = () => {
      const { filas, L, R, T, B } = geom(), m = zmapa(), g = filas ? { arr: [0, 0, 100, T], aba: [0, B, 100, 100 - B], izq: [0, T, L, B - T], der: [R, T, 100 - R, B - T], ...(R > L ? { cen: [L, T, R - L, B - T] } : {}) } : { izq: [0, 0, L, 100], der: [R, 0, 100 - R, 100], cen: [L, 0, R - L, 100] };
      hidePanel(); const zv = document.createElement('div'); zv.className = 'zv';
      zv.innerHTML = Object.entries(g).map(([k, [x, y, w2, h2]]) => `<div style="left:${x}%;top:${y}%;width:${w2}%;height:${h2}%">${ZNOM[k]}<small>${ZACC[m[k]]}</small></div>`).join('');
      $('.vwrap', root).appendChild(zv); zv.onclick = () => zv.remove(); setTimeout(() => zv.remove(), 5000);
    };
    $('#ges', root).onchange = e => { setPref('gestos', e.target.checked); prefs.gestos = e.target.checked; };
    $('#just', root).onchange = e => { setPref('just', e.target.checked); reestilo(); };
    $('#focus', root).onchange = e => { setPref('focus', e.target.checked); aplicarEnfoque(); };
    $('#anim', root).onchange = e => setPref('anim', e.target.checked);
    $('#br', root).oninput = e => { setPref('dim', Math.max(0, (100 - e.target.value) / 80 * .75)); aplicarBrillo(); guardaP(); };
    $('#vsel', root).onchange = e => setPref('voice', e.target.value);
    $('#dnd', root)?.addEventListener('change', e => {
      const ok = AN.noMolestar(e.target.checked);
      if (!ok && e.target.checked) { e.target.checked = false; toast('Concede el permiso «No molestar» a Mi Biblioteca y vuelve a activarlo'); return; }
      setPref('dnd', e.target.checked);
    });
    $('#amb', root).onchange = e => { setPref('amb', e.target.value); sonar(e.target.value, prefs.ambv ?? .35); };
    $('#ambv', root).oninput = e => { setPref('ambv', e.target.value / 100); volumen(e.target.value / 100); };
    import('./voz.js').then(m => m.dibujarVozNeuronal($('#vneu', root), prefs, setPref));
    const ck = (id, k, f) => $('#' + id, root).onchange = e => { setPref(k, e.target.checked); prefs[k] = e.target.checked; f && f(e.target.checked); };
    ck('dtd', 'dtDef'); ck('pal', 'palAuto'); ck('rap', 'rapido'); ck('rea', 'reac'); ck('zim', 'zoomImg'); ck('hon', 'honesto'); ck('oj', 'ojos'); ck('rsp', 'respiro');
    ck('frm', 'formas', () => { toast('Se aplica al volver a abrir el libro'); });
    ck('anch', 'ancho', () => { aplicarMargen(); });
    $('#poec', root).onchange = e => { b.poe = e.target.checked; persistBook(b); reestilo(); };
    $('#aut', root).onchange = e => { setPref('auto', +e.target.value); prefs.auto = +e.target.value; aplicaAuto(); if (+e.target.value) { hidePanel(); toast('Avance automático: toca el centro para pausarlo'); } };
    $('#efe', root).onchange = e => setPref('efecto', e.target.value);
    $('#vsel2', root).onchange = e => setPref('voice2', e.target.value);
    $$('[data-th]', root).forEach(b2 => b2.addEventListener('click', () => { $('#cprop', root).hidden = b2.dataset.th !== 'custom'; }));
    const propio = () => { registrarTemas(); aplicaPropio(); rendition.themes.select('custom'); };
    $('#cbg', root).oninput = e => { setPref('cbg', e.target.value); prefs.cbg = e.target.value; propio(); };
    $('#cfg', root).oninput = e => { setPref('cfg', e.target.value); prefs.cfg = e.target.value; propio(); };
    $('#cpor', root).onclick = () => {
      const base = b.c1 || '#2b3a42', oscuro = luz(base) < .5, bg = oscuro ? mezcla(base, '#000000', .55) : mezcla(base, '#ffffff', .82), fg = contraste(bg);
      setPref('cbg', bg); setPref('cfg', fg); prefs.cbg = bg; prefs.cfg = fg; $('#cbg', root).value = bg; $('#cfg', root).value = fg; propio(); toast('Colores tomados de la portada');
    };
    $('#ffile', root).onchange = async e => {
      const f = e.target.files[0]; if (!f) return;
      await db.put('meta', { key: 'fuente', n: f.name.replace(/\.[^.]+$/, ''), blob: f }); setPref('font', 'mia'); toast('Letra importada: se reabre el libro');
      const c = b.cfi, id = b.id; close(); setTimeout(() => openReader(id, c), 250);
    };
    $('#rate', root).onchange = e => { setPref('rate', +e.target.value); prefs.rate = +e.target.value; actualizarChips(); };
  });

  /* ----- subrayados de colores (cada uno queda también como frase guardada) ----- */
  const COL = { amarillo: '#F2C94C', verde: '#7BC47F', azul: '#7FB2F0', rosa: '#F29AB8' };
  let lastColor = prefs.hl || 'amarillo', bar = null, barT, selText = '', selCfi = '', selWin = null;
  const hideSave = () => { bar && bar.remove(); bar = null; clearTimeout(barT); };
  const FORMA = { amarillo: 'relleno', verde: 'liso', azul: 'punto', rosa: 'guion' };
  const paint = (cfi, color, nota) => {
    const cb = () => { if (nota) abreNota(nota); };
    try {
      const f = prefs.formas ? FORMA[color] || 'relleno' : 'relleno';
      if (f === 'relleno') rendition.annotations.highlight(cfi, {}, cb, 'hl-' + color, { fill: COL[color] || COL.amarillo, 'fill-opacity': '.45', 'mix-blend-mode': 'multiply' });
      else rendition.annotations.underline(cfi, {}, cb, 'ul-' + color, { stroke: COL[color] || COL.amarillo, 'stroke-opacity': '.95', 'stroke-width': f === 'punto' ? '3px' : '2px', ...(f === 'punto' ? { 'stroke-dasharray': '1 4', 'stroke-linecap': 'round' } : f === 'guion' ? { 'stroke-dasharray': '7 4' } : {}) });
    } catch { }
  };
  const quitaMarca = cfi => { for (const t of ['highlight', 'underline']) { try { rendition.annotations.remove(cfi, t); } catch { } } };
  function abreNota(n) {
    ntAbierta = Date.now();
    fnp.innerHTML = `<div class="pn">${n.comment ? 'Tu nota' : 'Tu subrayado'}</div><div class="px">${esc((n.emo ? n.emo + ' ' : '') + (n.comment || n.text))}</div>${n.comment ? `<div class="small" style="margin:-4px 0 8px;font-style:italic">«${esc(n.text.slice(0, 120))}»</div>` : ''}<div class="rw"><button class="btn g" data-ed>${n.comment ? 'Editar nota' : 'Agregar nota'}</button><button class="btn" data-rm>Quitar</button><button class="btn" data-no>Cerrar</button></div>`;
    fnp.querySelector('[data-no]').onclick = fnCierra;
    fnp.querySelector('[data-ed]').onclick = () => { fnCierra(); import('./frases.js').then(m => m.editarNota(n, () => { })); };
    fnp.querySelector('[data-rm]').onclick = async () => { fnCierra(); quitaMarca(n.cfi); await removeNote(n.id); toast('Subrayado quitado'); };
    fnp.classList.add('on');
  }
  async function saveHL(color, comment, emo) {
    if (!selCfi) return;
    setPref('hl', color); lastColor = color;
    const nt = await saveNote({ bookId: b.id, title: `${b.t} · ${b.a}`, text: selText.slice(0, 600), cfi: selCfi, color, ...(comment ? { comment } : {}), ...(emo ? { emo } : {}), createdAt: Date.now() });
    paint(selCfi, color, nt); import('./frases22.js').then(m => m.avisaParecida(nt)); try { selWin?.getSelection().removeAllRanges(); } catch { }
    selCfi = ''; hideSave(); toast(emo ? `Reacción ${emo} guardada` : comment ? 'Nota guardada' : 'Subrayado guardado en tus frases'); if (panel.dataset.k === 'notes' && !panel.hidden) $('#rNotes', root).click(), $('#rNotes', root).click();
  }
  rendition.on('selected', (cfiRange, contents) => {
    const text = (contents.window.getSelection().toString() || '').replace(/\s+/g, ' ').trim();
    if (text.length < 3) return;
    selText = text; selCfi = cfiRange; selWin = contents.window; hideSave();
    if (prefs.rapido) { saveHL(lastColor); return; }
    const svg = d => `<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
    bar = document.createElement('div'); bar.className = 'savebar sb14';
    bar.innerHTML = `${Object.keys(COL).map(c => `<button class="hdotb" data-c="${c}" style="background:${COL[c]}" aria-label="Subrayar en ${L17m.nombreColor(prefs, c)}" title="${L17m.nombreColor(prefs, c)}"></button>`).join('')}<button class="defbtn" data-nota>${svg('<path d="M12 20h9M16.5 3.5a2.1 2.1 0 013 3L7 19l-4 1 1-4z"/>')}Nota</button><button class="defbtn" data-cp>${svg('<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V6a2 2 0 012-2h9"/>')}Copiar</button><button class="defbtn" data-ci>Citar</button><button class="defbtn" data-mas18>Más ⌄</button><span class="sbmas" hidden><button class="defbtn" data-sm>Saber más</button><button class="defbtn" data-pq>Pregunta</button><span class="sep"></span><button class="defbtn" data-def>Definir</button><button class="defbtn" data-tr>Traducir</button><button class="defbtn" data-bus>Buscar</button>${hayAsistente() ? '<button class="defbtn" data-ia>Explicar</button>' : ''}</span>${prefs.reac !== false ? `<div class="emorow">${['😢', '😂', '😮', '❤️', '🤔'].map(x => `<button class="emob" data-e="${x}" aria-label="Reacción ${x}">${x}</button>`).join('')}</div>` : ''}<input class="sbin" placeholder="Escribe tu nota y pulsa Enter" hidden>`;
    $('.vwrap', root).appendChild(bar);
    // junto al texto elegido (si no se puede calcular, queda abajo, centrada)
    try {
      const rc = contents.window.getSelection().getRangeAt(0).getBoundingClientRect(), fe = contents.window.frameElement.getBoundingClientRect(), vw = $('.vwrap', root).getBoundingClientRect();
      const grande = fe.width > vw.width * 1.5, vl = $('#viewer', root).getBoundingClientRect().left - vw.left; let x = grande ? vl + (rc.left % vw.width) : fe.left + rc.left - vw.left; const yt = fe.top + rc.top - vw.top, yb = fe.top + rc.bottom - vw.top, bw = bar.offsetWidth, bh = bar.offsetHeight;
      if (x < -40 || x > vw.width || yb < 0 || yt > vw.height) throw 0;
      x = Math.max(8, Math.min(vw.width - bw - 8, x)); let y = yt - bh - 10; if (y < 8) y = Math.min(vw.height - bh - 8, yb + 12);
      bar.style.left = x + 'px'; bar.style.top = y + 'px'; bar.style.bottom = 'auto'; bar.style.transform = 'none';
    } catch { }
    const inp = bar.querySelector('.sbin');
    inp.onkeydown = ev => { if (ev.key === 'Enter' && inp.value.trim()) saveHL(lastColor, (inp.dataset.pq ? '❓ ' : '') + inp.value.trim()); ev.stopPropagation(); };
    inp.onkeyup = ev => ev.stopPropagation();
    bar.onclick = e => {
      if (e.target.closest('[data-tr]')) { abrirTraductor(selText, b); return; }
      if (e.target.closest('[data-ia]')) { let sec = ''; try { sec = contents.document.body.innerText || ''; } catch { } abrirAsistente(selText, sec, b); return; }
      if (e.target.closest('[data-def]')) { const pal = selText.split(/\s+/)[0]; import('./glosario.js').then(m => m.definir(pal, selText, b)); return; }
      if (e.target.closest('[data-nota]')) { clearTimeout(barT); inp.hidden = false; inp.focus(); return; }
      if (e.target.closest('[data-mas18]')) { const sm = bar.querySelector('.sbmas'); sm.hidden = !sm.hidden; return; }
      if (e.target.closest('[data-sm]')) { const t = selText; hideSave(); L17?.saberMas(t); return; }
      if (e.target.closest('[data-pq]')) { clearTimeout(barT); inp.hidden = false; inp.placeholder = 'Escribe tu pregunta y pulsa Enter'; inp.dataset.pq = '1'; inp.focus(); return; }
      if (e.target.closest('[data-ci]')) { const t = selText, pg = (b.r || 0) ? `, p. ${b.r}` : ''; hideSave(); (navigator.clipboard?.writeText(`«${t}»\n— ${b.a}, ${b.t}${pg}.`) || Promise.reject()).then(() => toast('Cita copiada con autor, libro y página'), () => toast('No se pudo copiar')); return; }
      if (e.target.closest('[data-cp]')) { const t = selText; hideSave(); (navigator.clipboard?.writeText(t) || Promise.reject()).then(() => toast('Frase copiada'), () => toast('No se pudo copiar')); return; }
      if (e.target.closest('[data-bus]')) { const t = selText.slice(0, 60); hideSave(); if (panel.dataset.k === 'search' && !panel.hidden) hidePanel(); $('#rSearch', root).click(); const q = $('#q', root); if (q) { q.value = t; q.onkeydown({ key: 'Enter' }); } return; }
      const em = e.target.closest('[data-e]'); if (em) { saveHL(lastColor, null, em.dataset.e); return; }
      const c = e.target.closest('[data-c]'); if (c) saveHL(c.dataset.c);
    };
    barT = setTimeout(hideSave, 12000);
  });
  // Notas al pie: un toque en el número abre una ventana con el texto, sin saltar al final del capítulo.
  const fnp = $('#fnpop', root);
  function fnCierra() { fnp.classList.remove('on'); }
  async function verNota(href, contents) {
    try {
      const [f, id] = href.split('#'); let el = null, it = null;
      if (!f) el = contents.document.getElementById(id);
      else {
        const base = book.spine.get(contents.sectionIndex)?.href || '';
        const abs = new URL(f, 'http://x/' + base).pathname.slice(1);
        it = book.spine.get(abs) || book.spine.get(f);
        if (it) { await it.load(book.load.bind(book)); el = it.document.getElementById(id); }
      }
      const blk = el && (el.closest('li,aside,p,div,section,blockquote') || el.parentElement);
      const tx = blk ? blk.textContent.replace(/\s+/g, ' ').replace(/^[\s\d*†‡§\[\]().]+/, '').replace(/[\s↩↑⏎]+$/, '').trim().slice(0, 700) : '';
      if (it && it.index !== contents.sectionIndex) { try { it.unload(); } catch { } }
      if (!tx) { rendition.display(href); return; }
      fnp.innerHTML = `<div class="pn">Nota</div><div class="px">${esc(tx)}</div><div class="rw"><button class="btn g" data-ir>Ir a la nota</button><button class="btn" data-no>Cerrar</button></div>`;
      fnp.querySelector('[data-no]').onclick = fnCierra; fnp.querySelector('[data-ir]').onclick = () => { fnCierra(); rendition.display(href); };
      fnp.classList.add('on');
    } catch { rendition.display(href); }
  }
  rendition.hooks.content.register(() => { // vuelve a marcar los subrayados de este libro, cada uno con su color
    S.notes.filter(n => n.bookId === b.id && n.cfi).forEach(n => paint(n.cfi, n.color || 'amarillo', n));
  });
  $('#rNotes', root).onclick = () => togglePanel('notes', `<h3>Subrayados</h3><div id="mapa16"></div><div id="mkl"></div><div id="nl"></div><div class="row" style="margin-top:10px;gap:8px"><button class="btn ghost" id="expn" style="color:inherit">Exportar este libro</button><button class="btn ghost" id="pjn" style="color:inherit">Personajes</button><button class="btn ghost" id="vzn" style="color:inherit">Nota de voz</button></div>`, () => {
    try {
      if (book.locations.length()) {
        const pc = cfi => { try { return book.locations.percentageFromCfi(cfi) * 100; } catch { return null; } };
        const pts = [...S.notes.filter(n => n.bookId === b.id && n.cfi).map(n => ({ p: pc(n.cfi), c: COL[n.color] || COL.amarillo, cfi: n.cfi })), ...marks().map(m => ({ p: m.pct, c: '#C0392B', cfi: m.cfi, m: 1 }))].filter(x => x.p != null);
        const ahora = Math.round((info?.pr || 0) * 100);
        $('#mapa16', root).innerHTML = pts.length ? `<div class="small" style="margin-bottom:6px">Mapa del libro</div><div class="mapa16"><i class="ya" style="width:${ahora}%"></i>${pts.map((x, i) => `<button type="button" data-mp="${i}" class="${x.m ? 'mk' : ''}" style="left:${Math.min(98, x.p)}%;background:${x.c}" aria-label="Ir a ${Math.round(x.p)} %"></button>`).join('')}</div><div class="small" style="margin:4px 0 10px">Tus subrayados, notas y marcadores a lo largo del libro.</div>` : '';
        $$('[data-mp]', root).forEach(x => x.onclick = () => { stopTTS(); rendition.display(pts[+x.dataset.mp].cfi); if (innerWidth < 1000) hidePanel(); });
      }
    } catch { }
    $('#mkl', root).innerHTML = marks().length ? `<div class="small" style="margin-bottom:6px">Marcadores</div>${marks().slice().sort((x, y) => x.pct - y.pct).map((m, i) => `<div class="hit nt"><button data-mk="${i}" style="text-align:left;flex:1">${ic('bookmark')} ${m.nom ? esc(m.nom) : 'Página marcada'}${m.pct ? ` · ${m.pct} %` : ''}</button><button data-mn="${m.t}" aria-label="Ponerle nombre">✎</button><button data-mx="${m.t}" aria-label="Quitar marcador">×</button></div>`).join('')}<div class="small" style="margin:10px 0 6px">Subrayados</div>` : '';
    const ordenadas = marks().slice().sort((x, y) => x.pct - y.pct);
    $$('[data-mk]', root).forEach(x => x.onclick = () => { stopTTS(); rendition.display(ordenadas[+x.dataset.mk].cfi); if (innerWidth < 1000) hidePanel(); });
    $$('[data-mn]', root).forEach(x => x.onclick = () => { const m = marks().find(k => String(k.t) === x.dataset.mn); if (m) L17.marcadorNombre(m, async () => { await persistBook(b); $('#rNotes', root).click(); $('#rNotes', root).click(); }); });
    $$('[data-mx]', root).forEach(x => x.onclick = async () => { b.marks = marks().filter(m => String(m.t) !== x.dataset.mx); await persistBook(b); x.closest('.nt').remove(); pintaMark(); });
    $('#pjn', root).onclick = () => import('./personajes.js').then(m => m.abrirPersonajes(b));
    $('#vzn', root).onclick = () => grabarNota(b, Math.round((b.progress || 0) * 100) + ' %');
    $('#expn', root).onclick = () => import('./exportar.js').then(m => m.abrirExportar(b.id));
    const mine = S.notes.filter(n => n.bookId === b.id).sort((x, y) => (x.createdAt || 0) - (y.createdAt || 0));
    $('#nl', root).innerHTML = mine.length ? mine.map(n => `<div class="hit nt"><button data-g="${n.id}" style="text-align:left;flex:1"><i class="ndot" style="background:${COL[n.color] || COL.amarillo}"></i>${esc(n.text.slice(0, 140))}${n.text.length > 140 ? '…' : ''}</button><button data-c="${n.id}" aria-label="Nota">${ic('edit')}</button><button data-x="${n.id}" aria-label="Quitar">×</button></div>${n.comment ? `<div class="qnote" style="margin:-2px 0 8px 18px">${esc(n.comment)}</div>` : ''}`).join('') : '<div class="small">Aún no hay subrayados. Selecciona un texto y elige un color.</div>';
    $$('[data-g]', root).forEach(x => x.onclick = () => { const n = S.notes.find(z => z.id === +x.dataset.g); if (n?.cfi) { stopTTS(); rendition.display(n.cfi); if (innerWidth < 1000) hidePanel(); } });
    $$('[data-c]', root).forEach(x => x.onclick = () => import('./frases.js').then(m => m.editarNota(S.notes.find(z => z.id === +x.dataset.c), () => { $('#rNotes', root).click(); $('#rNotes', root).click(); })));
    $$('[data-x]', root).forEach(x => x.onclick = async () => { const n = S.notes.find(z => z.id === +x.dataset.x); if (n?.cfi) quitaMarca(n.cfi); await removeNote(+x.dataset.x); x.closest('.nt').remove(); });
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
  const esDialogo = t => prefs.dial !== false && /^\s*[—–«"“]/.test(t);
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
        const v = voices(), pick = vozLang(v) || (esDialogo(text) && prefs.voice2 && v.find(x => x.name === prefs.voice2)) || v.find(x => x.name === prefs.voice) || v[0];
        AN.ttsHablar(id, text, pick ? pick.name : '', prefs.rate || 1); return;
      }
      const u = new SpeechSynthesisUtterance(text);
      const dl = esDialogo(text), v = voices(), pick = vozLang(v) || (dl && prefs.voice2 && v.find(x => x.name === prefs.voice2)) || v.find(x => x.name === prefs.voice) || v[0];
      if (dl && !prefs.voice2) u.pitch = 1.3;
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

  let acc = 0, flushed = 0, bloqueOjos = 0;
  function descansoOjos() {
    const c = document.createElement('div'); c.className = 'ojos16'; let n = 20;
    c.innerHTML = `<b>Descansa la vista</b><span>Mira algo lejano unos segundos</span><i id="oj16n">20</i><button class="btn" data-s>Seguir leyendo</button>`;
    $('.vwrap', root).appendChild(c); requestAnimationFrame(() => c.classList.add('on'));
    const t = setInterval(() => { n--; const e = c.querySelector('#oj16n'); if (e) e.textContent = n; if (n <= 0) fin(); }, 1000);
    const fin = () => { clearInterval(t); c.classList.remove('on'); setTimeout(() => c.remove(), 250); };
    c.querySelector('[data-s]').onclick = fin;
  }
  const timeT = setInterval(() => {
    if (document.visibilityState !== 'visible' || !document.hasFocus()) return;
    if (prefs.honesto !== false && !tts.on && Date.now() - lastAct > 180000) { if (!enPausa) { enPausa = true; toast('Sesión en pausa: no cuenta el tiempo sin tocar la pantalla'); } return; }
    acc += 5; bloqueOjos += 5; if (acc - flushed >= 20) { if (!b.muestra) addTime(b.id, acc - flushed); flushed = acc; }
    if (prefs.ojos && bloqueOjos >= 1200) { bloqueOjos = 0; descansoOjos(); }
  }, 5000);
  function close() {
    clearInterval(timeT); clearInterval(autoT); removeEventListener('resize', onRz); libroEst = null; try { fuenteURL && URL.revokeObjectURL(fuenteURL); } catch { } if (acc > flushed && !b.muestra) addTime(b.id, acc - flushed);
    R22?.destroy(); try { L22.registra(prefs, root, fsz); } catch { } L17?.destroy(); stopTTS(); hideSave(); clearTimeout(saveT); persistBook(b); delete window.__lecturaAccion; pararAmb(); clearInterval(calT); try { AN?.teclasVolumen && AN.teclasVolumen(false); AN?.pantallaEncendida && AN.pantallaEncendida(false); } catch { } delete window.__volumen; if (prefs.dnd && AN?.noMolestar) { try { AN.noMolestar(false); } catch { } }
    document.removeEventListener('keyup', onKey);
    try { book.destroy(); } catch { }
    clearInterval(pieT); try { if (AN?.pantallaCompleta) { AN.pantallaCompleta(false); AN.orientacion('auto'); } } catch { }
    root.remove(); dockear(false); cur = null; emit(); setTimeout(() => import('./native.js').then(n => n.pintarBarras()), 80);
  }
  // Al salir tras leer un rato: una tarjeta corta con el tiempo, las páginas y la meta de hoy.
  const pag0 = b.r || 0; let resuT;
  function salir() {
    const min = Math.round(acc / 60), pg = Math.max(0, (b.r || 0) - pag0);
    if (prefs.resumen === false || acc < 120) return close();
    const meta = P.goalDay || 20, hoy = pagesToday(), pc = Math.min(100, Math.round(hoy / meta * 100)), rac = streak();
    const r = $('#resu', root); r.setAttribute('aria-hidden', 'false');
    r.innerHTML = `<div class="grip"></div><div class="rrow"><div class="ring14" style="--p:${pc}"><i>${pc}%</i></div><div><b>${pc >= 100 ? '¡Meta de hoy cumplida!' : 'Buen rato de lectura'}</b><div class="small">Meta de hoy: ${hoy} de ${meta} páginas</div></div></div>
      <div class="rstat"><div><b>${min} min</b><span>leyendo</span></div><div><b>${pg}</b><span>páginas</span></div>${pg > 0 && acc >= 120 ? `<div><b>${Math.round(pg * 275 / (acc / 60))}</b><span>palabras/min</span></div>` : ''}<div><b>${rac}</b><span>${rac === 1 ? 'día seguido' : 'días seguidos'}</span></div></div>
      <div class="small" style="margin:6px 0 2px">¿Dónde leíste?</div><div class="rrow" id="lug17" style="gap:6px;flex-wrap:wrap">${['🏠 Casa', '🚌 Transporte', '☕ Café', '🛏 Cama', '🌳 Afuera'].map(x => `<button class="btn ghost" data-l="${x}" style="padding:4px 10px;flex:none">${x}</button>`).join('')}</div>
      <div class="rrow"><button class="btn g" data-s style="flex:1">Seguir leyendo</button><button class="btn" data-o style="flex:1">Salir</button></div>`;
    requestAnimationFrame(() => r.classList.add('on'));
    r.querySelectorAll('#lug17 [data-l]').forEach(x => x.onclick = () => { clearTimeout(resuT); resuT = setTimeout(close, 9000); const k = x.dataset.l, l = S.meta.lugar = S.meta.lugar || {}; l[k] = (l[k] || 0) + Math.max(1, min); import('./state.js').then(m => m.saveMeta()); r.querySelectorAll('#lug17 [data-l]').forEach(y => y.setAttribute('aria-pressed', y === x)); toast('Anotado: ' + k); });
    r.querySelector('[data-s]').onclick = () => { clearTimeout(resuT); r.classList.remove('on'); r.setAttribute('aria-hidden', 'true'); };
    r.querySelector('[data-o]').onclick = () => { clearTimeout(resuT); close(); };
    resuT = setTimeout(close, 9000);
  }
  $('#rBack', root).onclick = salir;
  $('#rOpt', root).onclick = () => { if (!panel.hidden) hidePanel(); L17.rapido(); };
  L17 = L17m.iniciar({ root, b, book, rendition, tts, prefs, setPref, aqui, ofrecer, hidePanel, fmtMin, stopTTS, q: { getFsz: () => fsz, setFsz: n => { fsz = n; setPref('fsz', n); applySize(); guardaP(); }, applyTheme: t => { applyTheme(t); guardaP(); }, reestilo, aplicarMargen, aplicarBrillo, abrirOpt, FONTS, cont, cambia: id => { close(); setTimeout(() => openReader(id), 250); }, recarga: () => { const c = b.cfi, id = b.id; close(); setTimeout(() => openReader(id, c), 250); } } });
  if (!localStorage.getItem('bv-zonas18') && (prefs.zonas || 'norm') === 'norm') { localStorage.setItem('bv-zonas18', '1'); setTimeout(() => L17?.tutorial(), 1500); }
  aplicaAuto();
  cur = { close };
}
