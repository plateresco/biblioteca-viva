// Lector (tanda 17b): abrir al azar, solo lo subrayado, preguntas abiertas, página del papel, nombres para los colores,
// «Saber más» (Wikipedia), lectura fácil, sacudir para pausar, atenuación para dormir, marcadores con nombre y búsqueda sin spoilers.
import { S, saveBook, persistBook } from './state.js';
import { $, $$, esc, toast, openSheet, closeSheet } from './ui.js';

export const ITEMS = [['l17libros', 'Cambiar a otro libro abierto'], ['l17tam', 'Encontrar mi tamaño de letra'], ['l17azar', 'Abrir en un punto al azar'], ['l17sub', 'Solo lo subrayado'], ['l17preg', 'Mis preguntas abiertas'], ['l17papel', 'Página del papel'], ['l17cnom', 'Ponerle nombre a los colores'], ['l17fac', 'Lectura fácil (activar o quitar)']];
const COLS = { amarillo: '#F2C94C', verde: '#7BC47F', azul: '#7FB2F0', rosa: '#F29AB8' };

// Menú ⋯ en grupos, con una frase corta por opción.
const MENU = { rToc: ['menu', 'Capítulos', 'con lo que dura cada uno'], rSearch: ['search', 'Buscar en el libro', 'con resultados por capítulo'], l17azar: ['quote', 'Abrir al azar', 'con botón para volver'], l17libros: ['quote', 'Cambiar de libro', 'entre tus lecturas abiertas'],
  rNotes: ['quote', 'Subrayados y notas', 'todo lo que marcaste'], l17sub: ['quote', 'Solo lo subrayado', 'tus pasajes, en orden'], l17preg: ['quote', 'Preguntas abiertas', 'las que dejaste pendientes'], l22res: ['quote', 'Resumen hasta aquí', 'lo que ha pasado, sin spoilers'], l17cnom: ['quote', 'Nombrar los colores', 'amarillo = importante…'], l17papel: ['quote', 'Página del papel', 'equivalencia con la edición impresa'],
  rListen: ['phones', 'Escuchar en voz alta', 'con voz natural'], l17tam: ['quote', 'Mi tamaño de letra', 'cinco muestras para elegir'], l17fac: ['quote', 'Lectura fácil', 'más espacio entre letras'], l18solo: ['quote', 'Solo texto', 'esconde todo menos la página'] };
const GRUPOS = [['Moverme', ['rToc', 'rSearch', 'l17azar', 'l17libros']], ['Estudiar', ['rNotes', 'l22res', 'l17sub', 'l17preg', 'l17cnom', 'l17papel']], ['Escuchar y leer', ['rListen', 'l17tam', 'l17fac', 'l18solo']]];
export const menuHtml = (ic, hayPapel) => GRUPOS.map(([g, ids]) => `<div class="gh">${g}</div>` + ids.filter(id => id !== 'l17papel' || hayPapel).map(id => `<button role="menuitem" data-a="${id}">${ic(MENU[id][0])}<span class="mt"><b>${MENU[id][1]}</b><small>${MENU[id][2]}</small></span></button>`).join('')).join('');

export const esRtl = (book, rendition) => { try { return (rendition.settings?.direction || book.packaging?.metadata?.direction || book.package?.metadata?.direction) === 'rtl'; } catch { return false; } };
export const swapRtl = m => { const x = { sig: 'ant', ant: 'sig' }; return Object.fromEntries(Object.entries(m).map(([k, v]) => [k, x[v] || v])); };
export const nombreColor = (prefs, c) => (prefs.cnom || {})[c] || c;

// Minutos de cada capítulo, a partir de las posiciones del libro.
export function minCapitulo(book, href, hrefSig, fmtMin) {
  try {
    const L = book.locations, n = L.length(); if (!n) return '';
    const pos = h => { const it = book.spine.get(String(h).split('#')[0]); if (!it) return null; const base = `/6/${(it.index + 1) * 2}`; const i = L._locations.findIndex(c => c.includes(base + '!') || c.includes(base + '[')); return i < 0 ? null : i / n; };
    const a = pos(href); if (a == null) return '';
    let z = hrefSig ? pos(hrefSig) : 1; if (z == null || z <= a) z = Math.min(1, a + .02);
    return fmtMin((z - a) * n * .85);
  } catch { return ''; }
}

export function iniciar(c) {
  const { root, b, book, rendition, tts, prefs, setPref, aqui, ofrecer, hidePanel, fmtMin } = c;
  const pct = cfi => { try { return book.locations.percentageFromCfi(cfi); } catch { return null; } };
  const pide = (titulo, valor, ph, ok) => {
    const o = openSheet(`<h3>${esc(titulo)}</h3><input id="l17t" value="${esc(valor || '')}" placeholder="${esc(ph || '')}" maxlength="80" style="width:100%;margin-top:10px"><div class="row" style="margin-top:14px"><button class="btn" id="l17ok">Guardar</button><button class="btn ghost" data-x>Cancelar</button></div>`);
    $('#l17t', o).focus(); $('#l17ok', o).onclick = () => { ok($('#l17t', o).value.trim()); closeSheet(); };
  };
  const notasDe = () => S.notes.filter(n => n.bookId === b.id).sort((x, y) => (pct(x.cfi) ?? 2) - (pct(y.cfi) ?? 2));
  const ir = cfi => { tts.on && c.stopTTS(); rendition.display(cfi); };

  /* ---- lectura fácil ---- */
  const facil = () => { try { const on = !!prefs.facil; rendition.themes.override('letter-spacing', on ? '.05em' : 'normal'); rendition.themes.override('word-spacing', on ? '.18em' : 'normal'); } catch { } };
  if (prefs.facil) setTimeout(facil, 600);

  /* ---- ajustes rápidos (botón Aa): un solo lugar para letra, fondo, espacio, modo y brillo ---- */
  let rq = null; const q0 = c.q;
  const cierraRq = () => { rq?.remove(); rq = null; };
  const rapido = () => {
    if (rq) return cierraRq();
    const q = c.q, f = prefs.font || 'kindle', th = root.dataset.theme, lh = prefs.lh || 16, mar = prefs.mar ?? 14, br = Math.round((1 - (prefs.dim || 0) / .75 * .8) * 100);
    const seg = (k, items, cur) => `<div class="rq-seg">${items.map(([v, n, st]) => `<button type="button" data-${k}="${v}" aria-pressed="${String(cur) === String(v)}" ${st ? `style="${st}"` : ''}>${n}</button>`).join('')}</div>`;
    const TEMAS = [['paper', 'Papel', '#F1ECE0;color:#26221B'], ['sepia', 'Sepia', '#E6D8B8;color:#3B2E17'], ['night', 'Noche', '#12181B;color:#D7DBD6'], ['warm', 'Cálida', '#1d1712;color:#e8d3b0']];
    rq = document.createElement('div'); rq.className = 'rq17'; rq.setAttribute('role', 'dialog'); rq.setAttribute('aria-label', 'Ajustes de lectura');
    rq.innerHTML = `<div class="rq-h"><b>Ajustes de lectura</b><button type="button" class="iconbtn" data-cerrar aria-label="Cerrar">✕</button></div>
      <div class="rq-r"><span>Letra</span><div class="rq-sz"><button type="button" data-sz="-10" aria-label="Letra más chica">A−</button><b id="rq-fsz">${q.getFsz()} %</b><button type="button" data-sz="10" aria-label="Letra más grande">A+</button></div></div>
      <div class="rq-r"><span>Fondo</span><div class="rq-seg">${TEMAS.map(([v, n, st]) => `<button type="button" data-th2="${v}" aria-pressed="${th === v}" style="background:${st}">${n}</button>`).join('')}</div></div>
      <div class="rq-r"><span>Tipografía</span>${seg('fo', [['kindle', 'Literata'], ['serif', 'Serif'], ['sans', 'Sans'], ['libro', 'Del libro']], f)}</div>
      <div class="rq-r"><span>Interlineado</span>${seg('lh2', [[13, 'Junto'], [16, 'Normal'], [20, 'Amplio']], lh <= 14 ? 13 : lh >= 18 ? 20 : 16)}</div>
      <div class="rq-r"><span>Márgenes</span>${seg('mg2', [[4, 'Estrechos'], [14, 'Medios'], [30, 'Anchos']], mar <= 8 ? 4 : mar >= 22 ? 30 : 14)}</div>
      <div class="rq-r"><span>Modo</span>${seg('md', [['pag', 'Páginas'], ['cont', 'Desplazar']], q.cont ? 'cont' : 'pag')}</div>
      <div class="rq-r"><span>Notas al margen</span>${seg('mg', [['s', 'Ver'], ['n', 'Ocultar']], prefs.margen === false ? 'n' : 's')}</div>
      <div class="rq-r"><span>Pantalla</span>${seg('sol', [['n', 'Normal'], ['s', 'Solo texto']], prefs.solo ? 's' : 'n')}</div>
      ${b.est ? '<div class="rq-r"><span>Estilo</span><div><div class="mu" style="font-size:12px;opacity:.75">Este libro usa su propio estilo.</div><button type="button" data-rst>↺ Volver al estilo general</button></div></div>' : ''}
      <div class="rq-r"><span>Brillo</span><input type="range" id="rq-br" min="20" max="100" value="${br}" aria-label="Brillo"></div>
      <button type="button" class="rq-mas" data-mas>Más ajustes: voz, comodidad, gestos…</button>`;
    root.appendChild(rq);
    rq.onclick = e => {
      const t = e.target.closest('button'); if (!t) return;
      const press = k => $$(`[data-${k}]`, rq).forEach(x => x.setAttribute('aria-pressed', x === t));
      if (t.dataset.cerrar !== undefined) return cierraRq();
      if (t.dataset.rst !== undefined) { delete b.est; persistBook(b).then(() => { toast('Listo: vuelve el estilo general'); cierraRq(); q.recarga(); }); return; }
      if (t.dataset.mg) { const on = t.dataset.mg === 's'; setPref('margen', on); prefs.margen = on; press('mg'); dispatchEvent(new Event('resize')); return; }
      if (t.dataset.sol) { const on = t.dataset.sol === 's'; setPref('solo', on); prefs.solo = on; aplicaSolo(); press('sol'); if (on) toast('Solo texto: toca arriba para ver el menú'); return; }
      if (t.dataset.mas !== undefined) { cierraRq(); return q.abrirOpt(); }
      if (t.dataset.sz) { const n = Math.max(70, Math.min(220, q.getFsz() + +t.dataset.sz)); q.setFsz(n); $('#rq-fsz', rq).textContent = n + ' %'; }
      else if (t.dataset.th2) { q.applyTheme(t.dataset.th2); press('th2'); }
      else if (t.dataset.fo) { setPref('font', t.dataset.fo); prefs.font = t.dataset.fo; q.reestilo(); press('fo'); }
      else if (t.dataset.lh2) { setPref('lh', +t.dataset.lh2); prefs.lh = +t.dataset.lh2; q.reestilo(); press('lh2'); }
      else if (t.dataset.mg2) { setPref('mar', +t.dataset.mg2); prefs.mar = +t.dataset.mg2; q.aplicarMargen(); press('mg2'); }
      else if (t.dataset.md) { const cont = t.dataset.md === 'cont'; if (cont === !!q.cont) return; setPref('cont', cont); toast(cont ? 'Desplazamiento continuo activado' : 'Páginas activadas'); cierraRq(); q.recarga(); }
    };
    $('#rq-br', rq).oninput = e => { prefs.dim = Math.min(.75, Math.max(0, (1 - e.target.value / 100) / .8 * .75)); q.aplicarBrillo(); };
    $('#rq-br', rq).onchange = () => setPref('dim', prefs.dim || 0);
    setTimeout(() => root.addEventListener('pointerdown', function fuera(e) { if (!rq) return root.removeEventListener('pointerdown', fuera); if (!e.target.closest('.rq17,#rOpt')) { cierraRq(); root.removeEventListener('pointerdown', fuera); } }), 0);
  };

  /* ---- solo texto ---- */
  const aplicaSolo = () => root.classList.toggle('solo18', !!prefs.solo);
  aplicaSolo();
  const destello = (x, y) => { const w = $('.vwrap', root); if (!w) return; const d = document.createElement('i'); d.className = 'dot18'; d.style.left = x + 'px'; d.style.top = y + 'px'; w.appendChild(d); setTimeout(() => d.remove(), 520); };
  const tutorial = () => {
    const w = $('.vwrap', root); if (!w || w.querySelector('.tut18')) return;
    const t = document.createElement('div'); t.className = 'tut18';
    t.innerHTML = '<div class="z" style="left:0;top:14%;width:30%;bottom:10%;background:#5a78c88c"><b>Volver</b><small>izquierda</small></div><div class="z" style="left:30%;top:14%;right:0;bottom:10%;background:#2E8B7A73"><b>Avanzar</b><small>derecha</small></div><div class="z" style="left:0;top:0;right:0;height:14%;background:#E0A23Bb3"><b>Menú</b></div><div class="z" style="left:0;bottom:0;right:0;height:10%;background:#E0A23Bb3"><b>Avance</b></div><div class="ok"><b>Toca para entender</b></div>';
    w.appendChild(t); const f = () => t.remove(); t.onclick = f; setTimeout(f, 9000);
  };
  const flush = () => { if (document.visibilityState === 'hidden') persistBook(b); };
  document.addEventListener('visibilitychange', flush); addEventListener('pagehide', flush);
  if ((b.r || 0) > 1) setTimeout(() => toast(`Sigues en la pág. ${b.r}`), 1400);

  const acciones = {
    l18solo() { const on = !prefs.solo; setPref('solo', on); prefs.solo = on; aplicaSolo(); toast(prefs.solo ? 'Solo texto: toca arriba para ver el menú' : 'Se vuelve a ver todo'); },
    l17libros() {
      const l = S.books.filter(x => x.id !== b.id && x.hasFile && x.f !== 'Audio' && (x.s === 'leyendo' || x.abierto)).sort((x, y) => (y.abierto || 0) - (x.abierto || 0)).slice(0, 8);
      const o = openSheet(`<h3>Cambiar de libro</h3><div class="sub">Tu avance en «${esc(b.t)}» ya queda guardado.</div><div style="display:grid;gap:6px;margin-top:12px;max-height:60vh;overflow:auto">${l.map(x => `<button data-id="${x.id}" class="rowi" style="text-align:left;border:0;border-radius:12px;padding:10px 12px;background:rgba(127,127,127,.16);color:inherit"><b>${esc(x.t)}</b><div class="small" style="opacity:.7">${esc(x.a || '')} · ${Math.round((x.progress || 0) * 100)} %</div></button>`).join('') || '<div class="sub">No hay otros libros abiertos con archivo.</div>'}</div><div class="row" style="margin-top:12px"><button class="btn ghost" data-x>Cerrar</button></div>`);
      $$('[data-id]', o).forEach(x => x.onclick = () => { closeSheet(); c.q.cambia(+x.dataset.id); });
    },
    l17tam() {
      const tams = [90, 110, 130, 150, 170], txt = 'En un lugar de la Mancha, de cuyo nombre no quiero acordarme, no ha mucho tiempo que vivía un hidalgo de los de lanza en astillero.';
      const o = openSheet(`<h3>Encuentra tu tamaño de letra</h3><div class="sub">Lee las cinco muestras sosteniendo el teléfono como cuando lees. Toca la que se lea sin esfuerzo.</div><div style="display:grid;gap:8px;margin-top:12px;max-height:62vh;overflow:auto">${tams.map(t => `<button data-t="${t}" style="text-align:left;border:2px solid ${c.q.getFsz() === t ? 'var(--accent,#2E8B7A)' : 'transparent'};border-radius:12px;padding:10px 12px;background:rgba(127,127,127,.16);color:inherit;font:${t / 100 * 15}px/1.5 Georgia,serif">${txt}<div style="font:11px system-ui;opacity:.6;margin-top:4px">${t} %</div></button>`).join('')}</div><div class="row" style="margin-top:12px"><button class="btn ghost" data-x>Cancelar</button></div>`);
      $$('[data-t]', o).forEach(x => x.onclick = () => { c.q.setFsz(+x.dataset.t); closeSheet(); toast(`Letra al ${x.dataset.t} %: si no te convence, ajústala con Aa`); });
    },
    l17azar() {
      if (!book.locations.length()) return toast('Espera a que el libro termine de prepararse');
      const o = aqui(), p = .05 + Math.random() * .9, cfi = book.locations.cfiFromPercentage(p);
      window.__azar = { p, cfi };
      if (o.cfi) ofrecer(o); toast(`Estás al ${Math.round(p * 100)} %: puedes volver a donde ibas`);
      rendition.display(cfi).catch(() => toast('No pude saltar a ese punto'));
    },
    l17sub() {
      const l = notasDe().filter(n => !String(n.comment || '').startsWith('❓'));
      const o = openSheet(`<h3>Solo lo subrayado</h3><div class="sub">${l.length} ${l.length === 1 ? 'pasaje' : 'pasajes'} de «${esc(b.t)}», en orden. Toca uno para ir a él.</div><div style="display:grid;gap:10px;margin-top:12px;max-height:60vh;overflow:auto">${l.map((n, i) => `<button data-i="${i}" style="text-align:left;border:0;border-left:4px solid ${COLS[n.color] || COLS.amarillo};background:none;color:inherit;padding:2px 0 2px 10px;font:italic 15px/1.5 Georgia,serif">${esc(n.text)}${n.comment ? `<div style="font:12px system-ui;opacity:.7;margin-top:2px">${esc(n.comment)}</div>` : ''}</button>`).join('') || '<div class="sub">Aún no has subrayado nada.</div>'}</div><div class="row" style="margin-top:12px"><button class="btn ghost" data-x>Cerrar</button></div>`);
      $$('[data-i]', o).forEach(x => x.onclick = () => { closeSheet(); const n = l[+x.dataset.i]; if (n.cfi) ir(n.cfi); });
    },
    l17preg() {
      const l = notasDe().filter(n => String(n.comment || '').startsWith('❓'));
      const o = openSheet(`<h3>Mis preguntas abiertas</h3><div class="sub">Selecciona un texto y toca «Pregunta» para dejar una. Cuando la respondas, ábrela y marca «Resuelta».</div><div style="display:grid;gap:10px;margin-top:12px;max-height:60vh;overflow:auto">${l.map((n, i) => `<div><button data-i="${i}" style="text-align:left;border:0;background:none;color:inherit;padding:0"><b>${esc(n.comment.slice(1).trim())}</b><div class="sub" style="font-style:italic">«${esc(n.text.slice(0, 120))}»</div></button> <button class="chip" data-r="${i}">Resuelta</button></div>`).join('') || '<div class="sub">No tienes preguntas abiertas.</div>'}</div><div class="row" style="margin-top:12px"><button class="btn ghost" data-x>Cerrar</button></div>`);
      $$('[data-i]', o).forEach(x => x.onclick = () => { closeSheet(); const n = l[+x.dataset.i]; if (n.cfi) ir(n.cfi); });
      $$('[data-r]', o).forEach(x => x.onclick = async () => { const n = l[+x.dataset.r]; n.comment = '✔' + n.comment.slice(1); const { saveNote } = await import('./state.js'); await saveNote(n); x.closest('div').remove(); toast('Pregunta resuelta'); });
    },
    l17papel() {
      try {
        const pl = book.pageList; if (!pl?.pages?.length) return toast('Este libro no trae la numeración del papel');
        const loc = rendition.currentLocation(), p = pl.pageFromCfi(loc.start.cfi);
        toast(p > 0 ? `Equivale a la página ${p} de la edición en papel (de ${pl.pages[pl.pages.length - 1]})` : 'No pude ubicar esta página en el papel');
      } catch { toast('No pude ubicar esta página en el papel'); }
    },
    l17cnom() {
      const o = openSheet(`<h3>Qué significa cada color</h3><div class="sub">Por ejemplo: amarillo = importante, azul = duda. El nombre aparece al elegir el color.</div>${Object.keys(COLS).map(k => `<label style="display:flex;gap:10px;align-items:center;margin-top:10px"><i style="width:22px;height:22px;border-radius:50%;background:${COLS[k]};flex:none"></i><input data-k="${k}" value="${esc((prefs.cnom || {})[k] || '')}" placeholder="${k}" maxlength="20" style="flex:1"></label>`).join('')}<div class="row" style="margin-top:16px"><button class="btn" id="l17g">Guardar</button><button class="btn ghost" data-x>Cancelar</button></div>`);
      $('#l17g', o).onclick = () => { const m = {}; $$('[data-k]', o).forEach(i => { if (i.value.trim()) m[i.dataset.k] = i.value.trim(); }); setPref('cnom', m); prefs.cnom = m; closeSheet(); toast('Nombres guardados'); };
    },
    l17fac() { const on = !prefs.facil; setPref('facil', on); prefs.facil = on; facil(); toast(prefs.facil ? 'Lectura fácil: más espacio entre letras y palabras' : 'Lectura fácil desactivada'); },
  };

  /* ---- sacudir para pausar ---- */
  let ult = 0;
  const motion = e => {
    if (prefs.sacude === false || !tts.on || tts.pausa) return;
    const a = e.acceleration; if (!a) return; const m = Math.hypot(a.x || 0, a.y || 0, a.z || 0);
    if (m > 22 && Date.now() - ult > 1500) { ult = Date.now(); $('#lPlay', root)?.click(); toast('Pausa: lo sacudiste'); }
  };
  addEventListener('devicemotion', motion);

  /* ---- atenuación para dormir ---- */
  let vel = null;
  const at = setInterval(() => {
    if (prefs.atenua === false || !tts.on || !tts.sleepAt) { if (vel) { vel.remove(); vel = null; } return; }
    const rem = tts.sleepAt - Date.now(); if (rem > 300000) { if (vel) { vel.remove(); vel = null; } return; }
    if (!vel) { vel = document.createElement('div'); vel.style.cssText = 'position:fixed;inset:0;background:#000;pointer-events:none;z-index:50;transition:opacity 20s linear;opacity:0'; root.appendChild(vel); }
    vel.style.opacity = String(Math.min(.75, .75 * (1 - Math.max(0, rem) / 300000)));
  }, 15000);

  /* ---- opciones nuevas dentro de «Comodidad» ---- */
  root.addEventListener('change', e => {
    const t = e.target; if (!t.id || !t.id.startsWith('l17c-')) return; const k = t.id.slice(5);
    setPref(k, t.checked); prefs[k] = t.checked; if (k === 'facil') facil();
  });

  return {
    accion: id => acciones[id]?.(),
    rapido, destello, tutorial,
    destroy: () => { cierraRq(); document.removeEventListener('visibilitychange', flush); removeEventListener('pagehide', flush); removeEventListener('devicemotion', motion); clearInterval(at); vel?.remove(); },
    futuro: cfi => { const p = pct(cfi); return p != null && p > (b.progress || 0) + .01; },
    marcadorNombre: (m, cb) => pide('Nombre del marcador', m.nom, 'Ej.: el discurso del final', v => { if (v) m.nom = v; else delete m.nom; cb(); }),
    saberMas: async txt => {
      const q = String(txt).trim().slice(0, 80); if (!q) return;
      const o = openSheet(`<h3>${esc(q)}</h3><div class="sub" id="l17s">Buscando en Wikipedia…</div><div class="row" style="margin-top:12px" id="l17b"></div>`);
      try {
        const lang = /^(es|en|fr|de|it|pt|ca)$/.test(b.lang || '') ? b.lang : 'es';
        const bus = await (await fetch(`https://${lang}.wikipedia.org/w/api.php?action=opensearch&limit=1&format=json&origin=*&search=${encodeURIComponent(q)}`)).json();
        const t = bus?.[1]?.[0]; if (!t) { $('#l17s', o).textContent = 'No encontré nada en Wikipedia.'; return; }
        const r = await (await fetch(`https://${lang}.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(t)}`)).json();
        $('#l17s', o).innerHTML = `<b>${esc(r.title || t)}</b><div style="margin-top:6px;line-height:1.5">${esc(r.extract || 'Sin resumen.')}</div>`;
        $('#l17b', o).innerHTML = `<a class="btn ghost" target="_blank" rel="noopener" href="${esc(r.content_urls?.mobile?.page || '#')}">Abrir en Wikipedia</a><button class="btn ghost" data-x>Cerrar</button>`;
      } catch { $('#l17s', o).textContent = 'No pude consultarlo. ¿Hay conexión a internet?'; }
    },
  };
}
