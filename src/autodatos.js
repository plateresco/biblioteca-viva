// Datos que la app completa sola: foto y biografía del autor (Wikipedia y Wikidata), país, premios, año y géneros (Open Library).
// Todo es gratis y sin cuenta. Si no hay internet, queda pendiente y se completa después.
import { S, persistBook, emit, saveMeta, byId } from './state.js';
import { $, $$, esc, openSheet, closeSheet, toast } from './ui.js';

const lim = n => String(n || '').split(/,| y | & |;/)[0].trim();
export const autorPrincipal = b => { const a = lim(b.a); return !a || /desconocid/i.test(a) ? '' : a; };
export const claveAutor = b => autorPrincipal(b).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

async function pedir(url) {
  const c = new AbortController(), t = setTimeout(() => c.abort(), 12000);
  try { const r = await fetch(url, { signal: c.signal }); if (r.status === 404) return null; if (!r.ok) return undefined; return await r.json(); }
  catch { return undefined; } finally { clearTimeout(t); }
}
const ESCRITOR = /escritor|autor|novelista|poeta|dramaturg|ensayista|periodista|fil[oó]sof|cuentista|guionista|historiador|cient[ií]fic|writer|author|novelist|poet|playwright|essayist|philosopher|journalist|dibujante|ilustrador|cartoonist/i;
const HUMANO = /\b(\d{4})\b|nació|born|fallec|\(.*\d{4}/;

async function resumenWiki(nombre) {
  const probar = async (host, titulo) => { const j = await pedir(`https://${host}/api/rest_v1/page/summary/${encodeURIComponent(titulo.replace(/ /g, '_'))}?redirect=true`); return j && j.type === 'standard' && ESCRITOR.test((j.description || '') + ' ' + (j.extract || '').slice(0, 220)) ? j : j === undefined ? undefined : null; };
  for (const [h, t] of [['es.wikipedia.org', nombre], ['es.wikipedia.org', nombre + ' (escritor)'], ['en.wikipedia.org', nombre], ['en.wikipedia.org', nombre + ' (writer)']]) {
    const r = await probar(h, t); if (r === undefined) return undefined; if (r) return { ...r, _h: h };
  }
  return null;
}
async function fotoChica(url) {
  try {
    const bl = await (await fetch(url)).blob(), bm = await createImageBitmap(bl), k = 160 / Math.max(bm.width, bm.height, 1), c = document.createElement('canvas');
    c.width = Math.round(bm.width * Math.min(1, k)); c.height = Math.round(bm.height * Math.min(1, k)); c.getContext('2d').drawImage(bm, 0, 0, c.width, c.height);
    return c.toDataURL('image/jpeg', .78);
  } catch { return null; }
}
const recorta = t => { if (t.length <= 520) return t; const c = t.slice(0, 520), i = c.lastIndexOf('. '); return i > 200 ? c.slice(0, i + 1) : c.replace(/\s+\S*$/, '') + '…'; };
const anio = t => { const m = /([+-]?\d{1,4})-/.exec(t || ''); return m ? +m[1] : null; };
const bandera = iso => /^[A-Za-z]{2}$/.test(iso || '') ? String.fromCodePoint(...[...iso.toUpperCase()].map(c => 127397 + c.charCodeAt(0))) : '';
const PRIORIDAD = /literat|cervantes|nobel|booker|planeta|hugo|nebula|pulitzer|goncourt|pr[ií]ncipe de asturias|nadal|alfaguara|biblioteca|national book|edgar|rómulo|romulo|reina sof/i;

async function datosWikidata(q) {
  const e = await pedir(`https://www.wikidata.org/w/api.php?action=wbgetentities&ids=${q}&props=claims&format=json&origin=*`);
  const cl = e?.entities?.[q]?.claims; if (!cl) return {};
  const val = (p, i = 0) => cl[p]?.[i]?.mainsnak?.datavalue?.value;
  const nac = anio(val('P569')?.time), mue = anio(val('P570')?.time);
  const idsPais = (cl.P27 || []).map(x => x.mainsnak?.datavalue?.value?.id).filter(Boolean).slice(0, 1);
  const idsPrem = [...new Set((cl.P166 || []).map(x => x.mainsnak?.datavalue?.value?.id).filter(Boolean))].slice(0, 30);
  const out = { nac, mue, pais: '', iso: '', prem: [] };
  const ids = [...idsPais, ...idsPrem]; if (!ids.length) return out;
  const L = await pedir(`https://www.wikidata.org/w/api.php?action=wbgetentities&ids=${ids.join('|')}&props=labels${idsPais.length ? '|claims' : ''}&languages=es|en&format=json&origin=*`);
  const lab = id => L?.entities?.[id]?.labels?.es?.value || L?.entities?.[id]?.labels?.en?.value || '';
  if (idsPais[0]) { out.pais = lab(idsPais[0]); out.iso = L?.entities?.[idsPais[0]]?.claims?.P297?.[0]?.mainsnak?.datavalue?.value || ''; }
  const prem = idsPrem.map(lab).filter(Boolean); out.prem = [...prem.filter(x => PRIORIDAD.test(x)), ...prem.filter(x => !PRIORIDAD.test(x))].slice(0, 4);
  return out;
}
export async function buscarAutor(nombre) {
  const w = await resumenWiki(nombre); if (w === undefined) return undefined; if (!w) return { nada: true, t: Date.now() };
  const wd = w.wikibase_item ? (await datosWikidata(w.wikibase_item)) || {} : {};
  const f = w.thumbnail?.source ? await fotoChica(w.thumbnail.source) : null;
  return { n: w.title || nombre, d: w.description || '', bio: recorta(w.extract || ''), f, url: w.content_urls?.desktop?.page || '', q: w.wikibase_item || '', ...wd, t: Date.now() };
}

const GEN = [[/science fiction|ciencia ficci/i, 'Ciencia ficción'], [/fantasy|fantas/i, 'Fantasía'], [/mystery|detective|crime|misterio|policial/i, 'Misterio'], [/love stor|romantic|romance fiction|romance novel|novela rom/i, 'Romance'], [/horror|terror/i, 'Terror'], [/histor/i, 'Historia'], [/poetry|poem|poes/i, 'Poesía'], [/biograph|memoir/i, 'Biografía'], [/philosoph|filosof/i, 'Filosofía'], [/adventure|aventura/i, 'Aventuras'], [/classic|cl[aá]sic/i, 'Clásicos'], [/short stor|cuento/i, 'Cuentos'], [/essay|ensayo/i, 'Ensayo'], [/child|juvenile|infantil/i, 'Infantil'], [/graphic novel|comic|c[oó]mic/i, 'Cómic'], [/drama|play|teatro|theat/i, 'Teatro'], [/psycholog|psicolog/i, 'Psicología'], [/science|ciencia/i, 'Ciencia'], [/econom/i, 'Economía'], [/fiction|novel|ficci|novela/i, 'Novela']];
export async function buscarObra(b) {
  const q = `https://openlibrary.org/search.json?title=${encodeURIComponent(b.t)}${autorPrincipal(b) ? '&author=' + encodeURIComponent(autorPrincipal(b)) : ''}&limit=1&fields=first_publish_year,subject,number_of_pages_median`;
  const j = await pedir(q); if (j === undefined) return undefined; const d = j?.docs?.[0]; if (!d) return { nada: true, t: Date.now() };
  const subj = (d.subject || []).slice(0, 25), gen = []; for (const [re, n] of GEN) if (subj.some(s => re.test(s)) && !gen.includes(n)) gen.push(n);
  return { anio: d.first_publish_year || null, gen: gen.slice(0, 3), pag: d.number_of_pages_median || null, t: Date.now() };
}

let corriendo = false, ultimo = 0;
const pendiente = b => b.f !== 'Audio' && ((!b.au || (b.au.nada && Date.now() - b.au.t > 30 * 864e5)) && autorPrincipal(b) || (!b.ol || (b.ol.nada && Date.now() - b.ol.t > 30 * 864e5)));
export const hayPendientes = () => S.books.some(pendiente);
export async function completarTodo(max = 8) {
  if (corriendo || !navigator.onLine) return 0; corriendo = true; let hechos = 0, cambio = false;
  try {
    for (const b of S.books.filter(pendiente).slice(0, max)) {
      const k = claveAutor(b);
      if (k && !b.au) {
        const otro = S.books.find(x => x !== b && x.au && !x.au.nada && claveAutor(x) === k);
        if (otro) { b.au = otro.au; cambio = true; }
        else { const r = await buscarAutor(autorPrincipal(b)); if (r === undefined) break; b.au = r; cambio = true; hechos++; }
      } else if (k && b.au?.nada && Date.now() - b.au.t > 30 * 864e5) { const r = await buscarAutor(autorPrincipal(b)); if (r === undefined) break; b.au = r; cambio = true; }
      if (!b.ol || b.ol.nada && Date.now() - b.ol.t > 30 * 864e5) {
        const r = await buscarObra(b); if (r === undefined) break; b.ol = r; cambio = true;
        if (!r.nada) { if (!(b.gen || []).length && r.gen.length) b.gen = r.gen; if (r.anio && !b.anio) b.anio = r.anio; }
      }
      await persistBook(b); await new Promise(r => setTimeout(r, 900));
    }
  } finally { corriendo = false; }
  if (cambio) emit(); return hechos;
}
export function iniciarAutodatos() {
  const tic = () => { if (Date.now() - ultimo < 60000) return; ultimo = Date.now(); if (hayPendientes()) completarTodo().catch(() => { }); };
  setTimeout(tic, 6000); addEventListener('online', () => setTimeout(tic, 1500));
  let t; import('./state.js').then(m => m.onChange(() => { clearTimeout(t); t = setTimeout(tic, 25000); }));
}

/* ---------- Seguir autores: avisa de obras nuevas ---------- */
export const seguidos = () => (S.meta.seguir = S.meta.seguir || []);
export const sigue = b => seguidos().includes(claveAutor(b));
export async function seguirAutor(b, si) {
  const k = claveAutor(b); S.meta.seguir = seguidos().filter(x => x !== k); if (si) S.meta.seguir.push(k); await saveMeta();
  if (si) revisarNovedades(true).catch(() => { });
}
export const novedades = () => (S.meta.novAut || []).filter(n => !n.no);
export async function revisarNovedades(forzar = false) {
  const hoy = new Date().toISOString().slice(0, 10); if (!navigator.onLine || !seguidos().length) return;
  if (!forzar && S.meta.novChk === hoy) return;
  const anioMin = new Date().getFullYear() - 1, prev = S.meta.novAut || [], tengo = new Set(S.books.map(b => b.t.toLowerCase())), out = [];
  for (const k of seguidos()) {
    const b = S.books.find(x => claveAutor(x) === k); if (!b) continue;
    const j = await pedir(`https://openlibrary.org/search.json?author=${encodeURIComponent(autorPrincipal(b))}&sort=new&limit=6&fields=title,first_publish_year,language`); if (!j) continue;
    for (const d of j.docs || []) {
      if (!d.title || (d.first_publish_year || 0) < anioMin || tengo.has(d.title.toLowerCase())) continue;
      const lang = d.language || []; if (lang.length && !lang.includes('spa') && !lang.includes('eng')) continue;
      const ya = prev.find(x => x.t === d.title && x.k === k); out.push(ya || { k, a: autorPrincipal(b), t: d.title, y: d.first_publish_year });
    }
  }
  S.meta.novAut = out; S.meta.novChk = hoy; await saveMeta();
}

/* ---------- Hoja del autor ---------- */
export function abrirAutor(b) {
  const nom = autorPrincipal(b); if (!nom) return toast('Este libro no tiene autor');
  const au = () => S.books.find(x => claveAutor(x) === claveAutor(b) && x.au && !x.au.nada)?.au || null;
  const suyos = S.books.filter(x => claveAutor(x) === claveAutor(b));
  const pinta = o => {
    const a = au(), cuerpo = $('#aucuerpo', o); if (!cuerpo) return;
    const ini = nom.split(/\s+/).map(x => x[0]).slice(0, 2).join('').toUpperCase();
    const nacmue = a && (a.nac || a.mue) ? `${a.nac ?? '?'}–${a.mue ?? ''}` : '';
    cuerpo.innerHTML = `<div class="au16"><div class="foto">${a?.f ? `<img src="${a.f}" alt="Foto de ${esc(nom)}">` : esc(ini)}</div><div style="min-width:0"><b>${esc(a?.n || nom)}</b><div class="small">${[nacmue, a?.pais ? `${bandera(a.iso)} ${esc(a.pais)}`.trim() : ''].filter(Boolean).join(' · ') || esc(a?.d || '')}</div>${a?.prem?.length ? `<div class="rchips" style="margin-top:6px">${a.prem.map(p => `<span class="chip16">${esc(p)}</span>`).join('')}</div>` : ''}</div></div>
      ${a?.bio ? `<div class="aubio">${esc(a.bio)}</div><div class="small" style="margin-top:4px">Datos de Wikipedia y Wikidata, completados solos.</div>` : `<div class="small" style="margin:10px 0">${navigator.onLine ? 'Aún no encontré datos de este autor.' : 'Se completará solo cuando haya conexión.'}</div><button class="btn ghost" id="aubus">Buscar ahora</button>`}
      <div class="lbl" style="margin-top:14px">Tus libros suyos</div><div class="small" style="margin-top:4px">${suyos.map(x => `${esc(x.t)} (${x.s === 'leido' ? 'leído' : x.s === 'leyendo' ? 'leyendo' : x.s === 'porleer' ? 'por leer' : 'abandonado'})`).join(' · ')}</div>
      <div class="row" style="margin-top:14px;gap:8px"><button class="btn ${sigue(b) ? '' : 'ghost'}" id="ausg">${sigue(b) ? '🔔 Siguiendo' : '🔔 Seguir autor'}</button>${a?.url ? `<a class="btn ghost" href="${esc(a.url)}" target="_blank" rel="noopener">Abrir en Wikipedia</a>` : ''}</div>
      ${sigue(b) ? '<div class="small" style="margin-top:6px">Te aviso en «Hoy» cuando salga una obra nueva suya (se revisa una vez al día).</div>' : ''}`;
    $('#aubus', o)?.addEventListener('click', async e => { e.target.textContent = 'Buscando…'; const r = await buscarAutor(nom); if (r === undefined) { toast('Sin conexión: se intentará más tarde'); e.target.textContent = 'Buscar ahora'; return; } suyos.forEach(x => { x.au = r; persistBook(x); }); emit(); pinta(o); });
    $('#ausg', o)?.addEventListener('click', async () => { await seguirAutor(b, !sigue(b)); toast(sigue(b) ? 'Te aviso de sus obras nuevas' : 'Dejaste de seguirlo'); pinta(o); });
  };
  const o = openSheet(`<div id="aucuerpo"></div>`); pinta(o);
}
export { bandera };
