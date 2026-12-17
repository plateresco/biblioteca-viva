// Lector (tanda 17b): abrir al azar, solo lo subrayado, preguntas abiertas, página del papel, nombres para los colores,
// «Saber más» (Wikipedia), lectura fácil, sacudir para pausar, atenuación para dormir, marcadores con nombre y búsqueda sin spoilers.
import { S, saveBook } from './state.js';
import { $, $$, esc, toast, openSheet, closeSheet } from './ui.js';

export const ITEMS = [['l17azar', 'Abrir en un punto al azar'], ['l17sub', 'Solo lo subrayado'], ['l17preg', 'Mis preguntas abiertas'], ['l17papel', 'Página del papel'], ['l17cnom', 'Ponerle nombre a los colores'], ['l17fac', 'Lectura fácil (activar o quitar)']];
const COLS = { amarillo: '#F2C94C', verde: '#7BC47F', azul: '#7FB2F0', rosa: '#F29AB8' };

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

  const acciones = {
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
    l17fac() { setPref('facil', !prefs.facil); prefs.facil = !prefs.facil; facil(); toast(prefs.facil ? 'Lectura fácil: más espacio entre letras y palabras' : 'Lectura fácil desactivada'); },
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
    destroy: () => { removeEventListener('devicemotion', motion); clearInterval(at); vel?.remove(); },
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
