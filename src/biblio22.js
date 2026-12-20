// Tanda 22 (biblioteca): sagas detectadas solas, colecciones propuestas, archivo (limpieza suave) y deseos que se revisan solos.
import { S, saveMeta, saveBook, newId, onChange } from './state.js';
import { $, $$, esc, toast } from './ui.js';
import { visible } from './bloqueo.js';

const norm = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, ' ').replace(/\s+/g, ' ').trim();
const GEN = new Set('historia cuentos obras libro poemas antologia novela diario cartas ensayos teatro poesia vida mundo'.split(' '));
const DE = new Set('el la los las un una de del the a an of y'.split(' '));
const libres = () => S.books.filter(b => !b.arch);

/* ---------- sagas ---------- */
export function sagas() {
  const no = new Set(S.meta.propNo || []), porAutor = new Map();
  for (const b of libres()) { if (b.serie || b.series || !b.a || /desconocid/i.test(b.a)) continue; const k = norm(b.a); (porAutor.get(k) || porAutor.set(k, []).get(k)).push(b); }
  const out = [];
  for (const [, l] of porAutor) {
    if (l.length < 2) continue;
    const tok = l.map(b => norm(b.t).split(' ').filter(Boolean)), usados = new Set();
    for (let i = 0; i < l.length; i++) {
      if (usados.has(i)) continue;
      const clave = tok[i].find(w => !DE.has(w) && w.length >= 4 && !GEN.has(w)); if (!clave) continue;
      const grupo = l.map((b, j) => j).filter(j => !usados.has(j) && (tok[j][0] === clave || tok[j].includes(clave) && (tok[j].length === 1 || tok[i].length === 1 || tok[j][0] === clave || tok[i][0] === clave)));
      if (grupo.length < 2 || !grupo.includes(i)) continue;
      if (grupo.length > 8) continue;
      grupo.forEach(j => usados.add(j));
      const libros = grupo.map(j => l[j]);
      const pref = libros.map(b => b.t.trim().split(/\s+/)).reduce((x, y) => { let k = 0; while (k < x.length && k < y.length && norm(x[k]) === norm(y[k])) k++; return x.slice(0, k); });
      while (pref.length && /^\d+$|^[ivx]+$/i.test(pref[pref.length - 1])) pref.pop();
      const nombre = pref.length && norm(pref.join(' ')).length >= 4 ? pref.join(' ').replace(/[:,\-–]+$/, '') : (libros.map(b => b.t.split(/[\s:]+/).find(w => norm(w) === clave)).find(Boolean) || clave);
      const num = b => { const m = String(b.t).match(/(\d+)\s*$/); return m ? +m[1] : 0; };
      libros.sort((a, z) => num(a) - num(z) || a.t.length - z.t.length || a.t.localeCompare(z.t));
      const k = 'saga:' + clave + ':' + norm(libros[0].a); if (no.has(k)) continue;
      out.push({ k, nombre, libros });
    }
  }
  return out.slice(0, 3);
}
async function creaSaga(s) {
  for (let i = 0; i < s.libros.length; i++) { const b = s.libros[i]; b.serie = b.series = s.nombre; b.tomo = i + 1; await saveBook(b); }
  toast(`Saga «${s.nombre}» creada con ${s.libros.length} libros`);
}

export const creaSagaPublica = creaSaga;

/* ---------- colecciones propuestas ---------- */
export function coleccionesPropuestas() {
  const no = new Set(S.meta.propNo || []), cols = S.meta.cols.map(c => norm(c.n)), out = [], v = libres().filter(visible);
  const yaHay = n => cols.some(c => c.includes(norm(n)));
  const aut = new Map(); v.forEach(b => { if (b.a && !/desconocid/i.test(b.a)) (aut.get(b.a) || aut.set(b.a, []).get(b.a)).push(b); });
  for (const [a, l] of aut) { const ap = a.split(/\s+/).pop(), k = 'col:a:' + norm(a); if (l.length >= 5 && !yaHay(ap) && !no.has(k)) out.push({ k, t: `${l.length} libros de ${a}`, tipo: 'Autor', n: a, libros: l }); }
  const gen = new Map(); v.forEach(b => { const g = b.gen && b.gen[0]; if (g) (gen.get(g) || gen.set(g, []).get(g)).push(b); });
  for (const [g, l] of gen) { const k = 'col:g:' + norm(g); if (l.length >= 6 && !yaHay(g) && !no.has(k)) out.push({ k, t: `${l.length} libros de ${g.toLowerCase()}`, tipo: 'Género', n: g, libros: l }); }
  const cortos = v.filter(b => b.p > 0 && b.p < 200), kc = 'col:cortos';
  if (cortos.length >= 5 && !yaHay('cortos') && !no.has(kc)) out.push({ k: kc, t: `${cortos.length} libros de menos de 200 págs.`, tipo: 'Cortos', n: 'Lecturas cortas', libros: cortos });
  return out.slice(0, 2);
}
async function creaColeccion(p) {
  const c = { id: newId(), n: p.n }; S.meta.cols.push(c); await saveMeta();
  for (const b of p.libros) { b.cols = [...(b.cols || []), c.id]; await saveBook(b); }
  toast(`Colección «${p.n}» creada`);
}

/* ---------- archivo ---------- */
export const candidatosArchivo = () => {
  const lim = Date.now() - 365 * 864e5;
  return libres().filter(b => (b.s === 'porleer' || b.s === 'abandonado') && !b.loan && !(b.progress > 0) && !S.log.some(l => l.bookId === b.id) && (b.addedAt ? Date.parse(b.addedAt) : Date.now()) < lim);
};
export const archivados = () => S.books.filter(b => b.arch);
export async function archiva(b, on = true) { if (on) b.arch = Date.now(); else delete b.arch; await saveBook(b); }

export function paginaArchivo(el) {
  const c = candidatosArchivo(), a = archivados();
  el.innerHTML = `<div class="card"><h3>Sin abrir hace más de un año</h3><div class="sub">Archivar no borra nada: el libro sale del estante y vuelve cuando quieras.</div>
    <div id="ar-c" style="display:grid;gap:8px;margin-top:10px">${c.map(b => `<div class="c20row"><div style="flex:1;min-width:0"><b>${esc(b.t)}</b><span class="small" style="display:block">${esc(b.a || '')}</span></div><button class="btn ghost" data-ar="${b.id}">Archivar</button></div>`).join('') || '<div class="small">Estante al día: no hay nada que archivar.</div>'}</div>
    ${c.length > 1 ? '<button class="btn" id="ar-t" style="margin-top:10px">Archivar todos</button>' : ''}</div>
    <div class="card"><h3>Archivo</h3><div class="sub">${a.length} ${a.length === 1 ? 'libro guardado' : 'libros guardados'} fuera del estante.</div>
    <div style="display:grid;gap:8px;margin-top:10px">${a.map(b => `<div class="c20row"><div style="flex:1;min-width:0"><b>${esc(b.t)}</b><span class="small" style="display:block">${esc(b.a || '')}</span></div><button class="btn ghost" data-rc="${b.id}">Recuperar</button></div>`).join('') || '<div class="small">Aún no has archivado nada.</div>'}</div></div>`;
  $$('[data-ar]', el).forEach(x => x.onclick = async () => { await archiva(S.books.find(b => b.id === +x.dataset.ar)); toast('Archivado. Lo recuperas desde aquí.'); });
  $$('[data-rc]', el).forEach(x => x.onclick = async () => { await archiva(S.books.find(b => b.id === +x.dataset.rc), false); toast('Vuelve a estar en el estante'); });
  $('#ar-t', el)?.addEventListener('click', async () => { for (const b of c) await archiva(b); toast(`${c.length} libros archivados`); });
}

/* ---------- deseos: revisar si ya son gratis (Project Gutenberg, vía Gutendex) ---------- */
export async function revisaDeseos() {
  if (!navigator.onLine || !S.meta.wish?.length) return;
  const g = (S.meta.wishGratis = S.meta.wishGratis || {}); let cambio = false;
  for (const w of S.meta.wish.slice(0, 12)) {
    const r = g[w.id]; if (r && Date.now() - r.at < 7 * 864e5) continue;
    try {
      const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 8000);
      const j = await (await fetch('https://gutendex.com/books?search=' + encodeURIComponent((w.t + ' ' + (w.a || '')).trim()), { signal: ctl.signal })).json(); clearTimeout(t);
      const nt = norm(w.t), hit = (j.results || []).find(x => norm(x.title).includes(nt) || nt.includes(norm(x.title).split(' ').slice(0, 3).join(' ')));
      g[w.id] = { at: Date.now(), ok: !!hit, t: hit?.title || '' }; cambio = true;
    } catch { break; }
    await new Promise(z => setTimeout(z, 400));
  }
  if (cambio) await saveMeta();
}
export const deseosGratis = () => (S.meta.wish || []).filter(w => S.meta.wishGratis?.[w.id]?.ok && !S.meta.wishNo?.includes(w.id));

/* ---------- tarjeta de Hoy: lo que la app propone ---------- */
export function hoyBiblio() {
  const sg = sagas(), cp = coleccionesPropuestas(), dg = deseosGratis(), ar = candidatosArchivo();
  if (!sg.length && !cp.length && !dg.length && ar.length < 5) return '';
  const fila = (a, k, t, s, bt) => `<div class="c20row"><div style="flex:1;min-width:0"><b>${esc(t)}</b><span class="small" style="display:block">${esc(s)}</span></div><button class="btn" data-p22="${a}" data-k="${esc(k)}">${bt}</button><button class="chip" data-p22="no" data-k="${esc(k)}" aria-label="Descartar">✕</button></div>`;
  return `<div class="card hc pr22"><h3>La app propone</h3><div class="sub">Se arma con lo que ya tienes. Aceptas o descartas.</div>
    ${sg.map(s => fila('saga', s.k, `Veo una saga: ${s.nombre} (${s.libros.length} libros)`, s.libros.map(b => b.t).join(' · '), 'Agrupar')).join('')}
    ${cp.map(p => fila('col', p.k, p.t, p.tipo, 'Crear')).join('')}
    ${dg.slice(0, 2).map(w => fila('gratis', 'w:' + w.id, `«${w.t}» ya es gratis`, 'Está en el catálogo de clásicos gratis', 'Verlo')).join('')}
    ${ar.length >= 5 ? `<div class="c20row"><div style="flex:1"><b>${ar.length} libros sin abrir hace más de un año</b><span class="small" style="display:block">Puedes archivarlos sin borrar nada</span></div><button class="btn ghost" data-p22="arch">Revisar</button></div>` : ''}</div>`;
}
export function enlazaHoyBiblio(v, redibuja) {
  $$('[data-p22]', v).forEach(x => x.onclick = async () => {
    const a = x.dataset.p22, k = x.dataset.k;
    if (a === 'no') { (S.meta.propNo = S.meta.propNo || []).push(k); if (k.startsWith('w:')) (S.meta.wishNo = S.meta.wishNo || []).push(k.slice(2)); await saveMeta(); redibuja(); }
    else if (a === 'saga') { const s = sagas().find(z => z.k === k); if (s) { await creaSaga(s); redibuja(); } }
    else if (a === 'col') { const p = coleccionesPropuestas().find(z => z.k === k); if (p) { await creaColeccion(p); redibuja(); } }
    else if (a === 'gratis') { const w = S.meta.wish.find(z => 'w:' + z.id === k); import('./catalogo.js').then(m => m.abrirCatalogo(w?.t || '')); }
    else if (a === 'arch') { document.querySelector('.tab[data-t="more"]')?.click(); setTimeout(() => document.querySelector('#mq') && (document.querySelector('#mq').value = 'archivo', document.querySelector('#mq').dispatchEvent(new Event('input'))), 300); }
  });
}
