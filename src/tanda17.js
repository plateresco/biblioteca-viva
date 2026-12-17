// Tanda 17: ficha ampliada (otros formatos, huecos de la saga, nota de otros lectores, cápsula del tiempo…), tarjetas nuevas en Hoy,
// más datos en Cifras (idiomas, gusto con los años, tipo de lector, historia, podio, historias del año) y «tengo tiempo» en Filtros.
import { S, saveBook, saveMeta, setStatus, addBook, byId, today, fd, MES, coverUrl } from './state.js';
import { P, setPref } from './prefs.js';
import { $, $$, esc, toast, openSheet, closeSheet } from './ui.js';
import { norm } from './importar.js';
import { visible } from './bloqueo.js';
import { iso, pagesOn, daysSince, lastReadOf, hourHistogram, yearStats, streak } from './metrics.js';
import { fallbackColors } from './color.js';

const nf = n => Math.round(n).toLocaleString('es-CL');
const hoyD = () => new Date();
const mismoLibro = (a, b) => a !== b && norm(a.t) === norm(b.t) && norm(a.a) === norm(b.a);
const NO_FIC = /ficci|novela|cuento|fantas|poes|teatro|c[oó]mic|thriller|romance|terror|aventura|polic/i;
export const esNoFiccion = b => (b.gen || []).length > 0 && !(b.gen || []).some(g => NO_FIC.test(g));

/* ---------- Cuánto tarda un libro (para «tengo tiempo» y «ligero o denso») ---------- */
export function paginasPorMin() {
  const lim = iso(new Date(Date.now() - 60 * 864e5)), ls = S.log.filter(l => l.date >= lim && l.secs > 60 && l.pages > 0);
  const p = ls.reduce((a, l) => a + l.pages, 0), s = ls.reduce((a, l) => a + l.secs, 0);
  return s > 600 ? Math.min(3, Math.max(.4, p / (s / 60))) : 1.2;
}
export const minRestantes = b => Math.max(1, ((b.p || 250) - (b.r || 0)) / paginasPorMin());
export function peso(b) {
  const p = b.p || 0, g = (b.gen || []).join(' '); let s = p <= 200 ? 0 : p <= 450 ? 1 : 2;
  if (/ensayo|filosof|historia|ciencia\b|biograf/i.test(g)) s = Math.min(2, s + 1);
  if (/infantil|juvenil|c[oó]mic|humor/i.test(g)) s = Math.max(0, s - 1);
  return ['Ligero', 'Medio', 'Denso'][s];
}
export const cabeEn = (b, min) => b.s !== 'leido' && b.s !== 'abandonado' && minRestantes(b) <= min;

/* ---------- Ficha ---------- */
const tiempoTxt = d => d < 45 ? `${Math.max(1, d)} días` : d < 540 ? `${Math.round(d / 30)} meses` : `${(d / 365).toFixed(1).replace('.', ',')} años`;
function faltantes(b) {
  if (!b.serie) return [];
  const mios = S.books.filter(x => x.serie && norm(x.serie) === norm(b.serie) && +x.tomo > 0), tomos = new Set(mios.map(x => +x.tomo));
  const mx = Math.max(0, ...tomos); const out = []; for (let n = 1; n < mx; n++) if (!tomos.has(n)) out.push(n);
  return out.length <= 8 ? out : [];
}
export function ficha17(b) {
  const otros = S.books.filter(o => mismoLibro(b, o)), cap = b.cap, falt = faltantes(b);
  const pct = b.p ? Math.min(1, (b.r || 0) / b.p) : 0;
  const esp = b.s === 'porleer' && b.addedAt ? daysSince(b.addedAt) : null;
  const abierta = cap && !cap.ab && ((cap.al === 'fin' && b.s === 'leido') || (cap.al !== 'fin' && cap.al <= today()));
  return `<div class="rvbox f16"><h4>Este libro</h4><div class="rchips"><span class="chip">${peso(b)}</span>${esp != null && esp > 20 ? `<span class="chip">Lleva ${tiempoTxt(esp)} esperando</span>` : ''}<button type="button" class="chip ${b.fijo ? 'on' : ''}" id="fij17" aria-pressed="${!!b.fijo}">📌 ${b.fijo ? 'Fijado arriba' : 'Fijar arriba'}</button></div>
      <div id="mun17" class="small" style="margin-top:6px"></div>
      ${b.s === 'porleer' ? `<div class="row" style="gap:6px;margin-top:8px;flex-wrap:wrap">${b.hasFile ? `<button class="chip" id="mue17" type="button">${b.muestra ? 'Dejar de probarlo' : '📖 Probar unas páginas'}</button>` : ''}<button class="chip" id="grat17" type="button">🆓 Buscar copia gratis</button></div>${b.muestra ? '<div class="small">Es una muestra: no cuenta como lectura hasta que lo confirmes.</div>' : ''}` : ''}</div>
    ${otros.length ? `<div class="rvbox f16"><h4>También lo tienes en</h4>${otros.map(o => `<div class="lec16"><span>${esc(o.f)}${o.p ? ` · ${o.p} págs.` : ''}</span><span>${b.p && o.p ? `equivale a la pág. ${Math.round(pct * o.p)}` : `${Math.round(pct * 100)} %`}</span><button class="btn ghost" data-ab17="${o.id}" type="button" style="padding:3px 10px;margin-left:8px">Abrir</button></div>`).join('')}</div>` : ''}
    ${falt.length ? `<div class="rvbox f16"><h4>Huecos en «${esc(b.serie)}»</h4><div class="rchips">${falt.map(n => `<button class="chip sug" data-hue17="${n}" type="button">Tomo ${n}</button>`).join('')}</div><div class="small">No los tienes. Un toque lo agrega a tu lista de deseos.</div></div>` : ''}
    ${abierta ? `<div class="rvbox f16"><h4>📬 Tu cápsula del tiempo</h4><div style="font-style:italic;margin:4px 0">«${esc(cap.t)}»</div><div class="small">La escribiste ${cap.ya ? fd(cap.ya) : 'antes de empezar'}. ¿Tenías razón?</div><button class="btn ghost" id="capok17" type="button" style="margin-top:6px">Guardar y cerrar</button></div>`
      : !cap && b.s !== 'leido' ? `<div class="rvbox f16"><h4>Cápsula del tiempo</h4><textarea id="cap17" rows="2" maxlength="300" placeholder="Una nota para ti: ¿qué esperas de este libro?" style="width:100%"></textarea><div class="row" style="gap:6px;margin-top:6px"><select id="capw17"><option value="fin">Abrirla al terminarlo</option><option value="año">Abrirla en un año</option></select><button class="btn ghost" id="capg17" type="button">Guardar</button></div></div>`
      : cap && !cap.ab ? `<div class="rvbox f16"><h4>Cápsula del tiempo</h4><div class="small">🔒 Guardada. Se abre ${cap.al === 'fin' ? 'al terminar el libro' : 'el ' + fd(cap.al)}.</div></div>` : ''}
    ${b.s === 'leido' && esNoFiccion(b) ? `<div class="rvbox f16"><h4>Lo que aprendí</h4>${[0, 1, 2].map(i => `<input class="apr17" data-i="${i}" maxlength="120" placeholder="${['La idea principal', 'Algo que no sabía', 'Qué voy a hacer distinto'][i]}" value="${esc((b.apr || [])[i] || '')}" style="margin-top:5px">`).join('')}</div>` : ''}
    <div class="rvbox f16"><h4>Más datos tuyos <span class="small">(opcionales)</span></h4>
      <label class="inl2">Me lo prestó<input id="pre17" value="${esc(b.pres?.de || '')}" maxlength="30" placeholder="Nombre de quien te lo prestó"></label>
      <label class="inl2">Préstamo de biblioteca vence<input id="pub17" type="date" value="${b.pub || ''}"></label>
      <label class="inl2">Se lo recomendé a<input id="ra17" value="${esc(b.recA || '')}" maxlength="40" placeholder="Nombre"></label>
      ${b.f === 'Papel' || !b.hasFile ? `<div class="row" style="gap:8px;align-items:center;margin-top:6px"><label class="btn ghost" style="cursor:pointer">📷 Foto del estante<input id="fe17" type="file" accept="image/*" capture="environment" hidden></label>${b.fotoE ? `<img src="${b.fotoE}" alt="Foto del estante" style="height:56px;border-radius:8px">` : ''}</div>` : ''}</div>
    <div class="rvbox f16"><h4>Para imprimir y compartir</h4><div class="row" style="gap:6px;flex-wrap:wrap"><button class="chip" id="mp17" type="button">🔖 Marcapáginas</button><button class="chip" id="pdf17" type="button">📄 Cuadernillo de frases (PDF)</button></div></div>`;
}
const encoge = (file, max = 640) => new Promise(res => { const im = new Image(), u = URL.createObjectURL(file); im.onload = () => { const k = Math.min(1, max / Math.max(im.width, im.height)), c = document.createElement('canvas'); c.width = im.width * k; c.height = im.height * k; c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); URL.revokeObjectURL(u); res(c.toDataURL('image/jpeg', .72)); }; im.onerror = () => res(null); im.src = u; });
export function enlaza17(o, b) {
  $('#fij17', o)?.addEventListener('click', async e => { b.fijo = !b.fijo; if (!b.fijo) delete b.fijo; e.currentTarget.classList.toggle('on', !!b.fijo); e.currentTarget.textContent = b.fijo ? '📌 Fijado arriba' : '📌 Fijar arriba'; await saveBook(b); });
  $('#mue17', o)?.addEventListener('click', async () => { if (b.muestra) { delete b.muestra; await saveBook(b); toast('Ya no es una muestra'); } else { b.muestra = true; await saveBook(b); toast('Ábrelo: no contará como lectura hasta que lo confirmes'); } });
  $('#grat17', o)?.addEventListener('click', async () => { const m = await import('./catalogo.js'); closeSheet(); m.abrirCatalogo(b.t); });
  $$('[data-ab17]', o).forEach(x => x.onclick = async () => { const m = await import('./sheets.js'); closeSheet(); setTimeout(() => m.openCover(+x.dataset.ab17), 250); });
  $$('[data-hue17]', o).forEach(x => x.onclick = async () => {
    const t = `${b.serie}, tomo ${x.dataset.hue17}`; if (S.meta.wish.some(w => norm(w.t) === norm(t))) return toast('Ya está en tus deseos');
    S.meta.wish.push({ id: Math.random().toString(36).slice(2, 9), t, a: b.a, note: 'Falta en tu saga' }); await saveMeta(); x.classList.remove('sug'); toast('Agregado a tu lista de deseos');
  });
  $('#capg17', o)?.addEventListener('click', async () => { const t = $('#cap17', o).value.trim(); if (!t) return; const w = $('#capw17', o).value, d = new Date(); d.setFullYear(d.getFullYear() + 1); b.cap = { t, al: w === 'fin' ? 'fin' : iso(d), ya: today() }; await saveBook(b); toast('Cápsula guardada'); });
  $('#capok17', o)?.addEventListener('click', async () => { b.cap.ab = true; await saveBook(b); toast('Guardada en la ficha'); });
  $$('.apr17', o).forEach(x => x.addEventListener('change', async () => { b.apr = $$('.apr17', o).map(i => i.value.trim()); await saveBook(b); }));
  $('#pre17', o)?.addEventListener('change', async e => { const v = e.target.value.trim(); if (v) b.pres = { de: v, desde: b.pres?.desde || today() }; else delete b.pres; await saveBook(b); });
  $('#pub17', o)?.addEventListener('change', async e => { if (e.target.value) b.pub = e.target.value; else delete b.pub; await saveBook(b); });
  $('#ra17', o)?.addEventListener('change', async e => { const v = e.target.value.trim(); if (v) b.recA = v; else delete b.recA; await saveBook(b); });
  $('#fe17', o)?.addEventListener('change', async e => { const f = e.target.files[0]; if (!f) return; const d = await encoge(f); if (d) { b.fotoE = d; await saveBook(b); toast('Foto guardada: ahora sabrás dónde está'); } });
  $('#mp17', o)?.addEventListener('click', async () => { const m = await import('./tanda17c.js'); m.marcapaginas(b); });
  $('#pdf17', o)?.addEventListener('click', async () => { const m = await import('./tanda17c.js'); m.cuadernillo(b); });
  mundo(b, o);
}
// Nota de otros lectores (Open Library): se pide una vez y se guarda.
async function mundo(b, o) {
  const el = $('#mun17', o); if (!el || !b.rating) return;
  const pinta = m => { const d = b.rating - m.a; el.innerHTML = `Tú: <b>★ ${b.rating}</b> · otros lectores: <b>★ ${m.a.toFixed(1).replace('.', ',')}</b> (${nf(m.n)} votos). ${d >= 1 ? 'Te gustó más que a la mayoría.' : d <= -1 ? 'Te gustó menos que a la mayoría.' : 'Piensas parecido a la mayoría.'}`; };
  if (b.rm && Date.now() - b.rm.t < 60 * 864e5) return b.rm.n >= 20 ? pinta(b.rm) : null;
  try {
    const r = await fetch(`https://openlibrary.org/search.json?title=${encodeURIComponent(b.t)}&author=${encodeURIComponent(b.a)}&fields=ratings_average,ratings_count&limit=1`);
    const d = (await r.json()).docs?.[0]; b.rm = { a: d?.ratings_average || 0, n: d?.ratings_count || 0, t: Date.now() }; await saveBook(b); if (b.rm.n >= 20) pinta(b.rm);
  } catch { /* sin conexión: se intenta la próxima vez */ }
}

/* ---------- Hoy ---------- */
const HITOS_L = [10, 25, 50, 100, 150, 200, 300, 500], HITOS_P = [1000, 5000, 10000, 25000, 50000, 100000], HITOS_R = [7, 30, 100, 365];
function hitosAlcanzados() {
  const leidos = S.books.filter(b => b.s === 'leido'), pags = leidos.reduce((a, b) => a + (b.p || 0), 0), rc = streak(), out = [];
  for (const n of HITOS_L) if (leidos.length >= n) out.push([`l${n}`, `📚 ${n} libros leídos`, 'Un número redondo en tu biblioteca.']);
  for (const n of HITOS_P) if (pags >= n) out.push([`p${n}`, `${nf(n)} páginas`, 'Las que llevas leídas desde que empezaste.']);
  for (const n of HITOS_R) if (rc >= n) out.push([`r${n}`, `🔥 ${n} días seguidos`, 'Tu racha de lectura.']);
  return out;
}
function cHito() {
  const h = hitosAlcanzados(), vistos = S.meta.hitos;
  if (!vistos) { S.meta.hitos = h.map(x => x[0]); saveMeta(); return ''; }
  const nuevo = h.find(x => !vistos.includes(x[0])); if (!nuevo) return '';
  return `<div class="card hc card17"><h3>${nuevo[1]}</h3><div class="sub">${nuevo[2]}</div><div class="row" style="margin-top:8px"><button class="chip" data-c17="hito" data-k="${nuevo[0]}">Gracias</button></div></div>`;
}
function cDomingo() {
  const d = hoyD(), dia = d.getDay(), h = d.getHours(); if (!((dia === 0 && h >= 16) || (dia === 1 && h < 14))) return '';
  const k = iso(d) + (dia === 1 ? '' : ''); if (S.meta.domVisto === (dia === 1 ? iso(new Date(Date.now() - 864e5)) : iso(d))) return '';
  let pags = 0, dias = 0, por = new Map(); for (let i = dia === 1 ? 1 : 0; i < (dia === 1 ? 8 : 7); i++) { const f = iso(new Date(Date.now() - i * 864e5)), p = pagesOn(f); pags += p; if (p > 0) dias++; for (const l of S.log) if (l.date === f && l.pages > 0) por.set(l.bookId, (por.get(l.bookId) || 0) + l.pages); }
  if (!pags) return ''; const top = [...por.entries()].sort((a, b) => b[1] - a[1])[0], tb = top && byId(top[0]);
  return `<div class="card hc card17"><h3>Tu semana en libros</h3><div class="sub"><b>${nf(pags)} págs.</b> · leíste ${dias} de 7 días${tb ? ` · lo que más avanzó: <b>${esc(tb.t)}</b>` : ''}.</div><div class="row" style="margin-top:8px"><button class="chip" data-c17="dom" data-k="${dia === 1 ? iso(new Date(Date.now() - 864e5)) : iso(d)}">Cerrar</button></div></div>`;
}
function cEstancados() {
  const l = S.books.filter(b => b.s === 'leyendo' && visible(b) && !b.noEstanc && (daysSince(lastReadOf(b.id) || b.st) ?? 0) >= 21); if (!l.length) return '';
  const b = l[0], dd = daysSince(lastReadOf(b.id) || b.st);
  return `<div class="card hc card17"><h3>${esc(b.t)}</h3><div class="sub">Sin avanzar hace ${dd} días. Sin presión: ¿qué quieres hacer con él?</div><div class="row" style="margin-top:8px;gap:6px;flex-wrap:wrap"><button class="chip" data-c17="est-r" data-id="${b.id}">Retomar</button><button class="chip" data-c17="est-p" data-id="${b.id}">Pausar</button><button class="chip" data-c17="est-d" data-id="${b.id}">Dejarlo</button></div></div>`;
}
const TEMP = { 1: ['🌱 Enero de ensayos', /ensayo|filosof|historia/i], 2: ['💌 Febrero de romances', /romance|amor/i], 3: ['✍ Marzo de autoras', null], 4: ['📖 Abril de poesía', /poes|teatro/i], 5: ['🌿 Mayo de aventuras', /aventura/i], 6: ['☀ Verano de clásicos', /cl[aá]sic/i], 7: ['☀ Verano de clásicos', /cl[aá]sic/i], 8: ['🕵 Agosto de misterio', /misterio|polic|thriller|negra/i], 9: ['🍂 Septiembre de historia', /historia/i], 10: ['🎃 Octubre de miedo', /terror|miedo|g[oó]tic|horror/i], 11: ['🚀 Noviembre de ciencia ficción', /ciencia ficci|distop/i], 12: ['🎄 Diciembre de cuentos', /cuento|relatos/i] };
function cTemporada() {
  const t = TEMP[hoyD().getMonth() + 1]; if (!t || !t[1]) return '';
  const l = S.books.filter(b => b.s === 'porleer' && visible(b) && ((b.gen || []).some(g => t[1].test(g)) || t[1].test(b.t))).slice(0, 4); if (!l.length) return '';
  return `<div class="card hc card17"><h3>${t[0]}</h3><div class="sub">Una excusa para variar. Tienes ${l.length} en tu pila que calzan.</div><div class="row" style="gap:8px;margin-top:8px;overflow:auto">${l.map(b => `<button class="chip" data-c17="ver" data-id="${b.id}">${esc(b.t)}</button>`).join('')}</div></div>`;
}
function cCapsula() {
  const b = S.books.find(x => x.cap && !x.cap.ab && ((x.cap.al === 'fin' && x.s === 'leido') || (x.cap.al !== 'fin' && x.cap.al <= today()))); if (!b) return '';
  return `<div class="card hc card17"><h3>📬 Una cápsula del tiempo</h3><div class="sub">La escribiste sobre «${esc(b.t)}»: <i>«${esc(b.cap.t)}»</i></div><div class="row" style="margin-top:8px"><button class="chip" data-c17="cap" data-id="${b.id}">Guardar y cerrar</button><button class="chip" data-c17="ver" data-id="${b.id}">Ver el libro</button></div></div>`;
}
function cFijados() {
  const l = S.books.filter(b => b.fijo && visible(b)); if (!l.length) return '';
  return `<div class="card hc card17"><h3>📌 Fijados</h3><div class="row" style="gap:10px;overflow:auto;margin-top:6px">${l.map(b => { const u = coverUrl(b); return `<button data-c17="ver" data-id="${b.id}" style="flex:none;width:58px;border:0;background:none;padding:0;text-align:left" aria-label="${esc(b.t)}"><div style="width:58px;height:86px;border-radius:3px 6px 6px 3px;background:${b.c1 || 'var(--accent)'} ${u ? `url('${u}') center/cover` : ''}"></div></button>`; }).join('')}</div></div>`;
}
function cPublico() {
  const b = S.books.find(x => x.pub && x.s !== 'leido' && x.pub >= today() && (new Date(x.pub) - Date.now()) / 864e5 <= 5); if (!b) return '';
  const d = Math.max(0, Math.ceil((new Date(b.pub + 'T23:59:00') - Date.now()) / 864e5)), falta = (b.p || 250) - (b.r || 0);
  return `<div class="card hc card17"><h3>Préstamo de biblioteca por vencer</h3><div class="sub"><b>${esc(b.t)}</b> vence ${d <= 0 ? 'hoy' : d === 1 ? 'mañana' : `en ${d} días`}. Te faltan ${falta} págs.</div><div class="row" style="margin-top:8px"><button class="chip" data-c17="ver" data-id="${b.id}">Abrir</button></div></div>`;
}
export const hoy17 = () => [cHito(), cDomingo(), cCapsula(), cPublico(), cEstancados(), cTemporada(), cFijados()].join('');
export function bindHoy17(v, ctx, redibuja) {
  $$('.card17 [data-c17]', v).forEach(b => b.onclick = async () => {
    const a = b.dataset.c17, id = +b.dataset.id, bk = byId(id);
    if (a === 'hito') { (S.meta.hitos = S.meta.hitos || []).push(b.dataset.k); await saveMeta(); }
    else if (a === 'dom') { S.meta.domVisto = b.dataset.k; await saveMeta(); }
    else if (a === 'ver') ctx.openSheet(id);
    else if (a === 'cap' && bk) { bk.cap.ab = true; await saveBook(bk); }
    else if (a === 'est-r' && bk) { bk.noEstanc = true; await saveBook(bk); ctx.openReader ? ctx.openReader(id) : ctx.openSheet(id); }
    else if (a === 'est-p' && bk) { await setStatus(bk, 'porleer'); toast('Quedó en «Por leer», con su avance guardado'); }
    else if (a === 'est-d' && bk) { await setStatus(bk, 'abandonado'); toast('Lo dejaste: puedes elegir el motivo en su ficha'); }
  });
}

/* ---------- Cifras ---------- */
const anioDe = b => (b.en || b.addedAt || '').slice(0, 4);
function comprasLecturas() {
  const m = []; const d = hoyD(); for (let i = 5; i >= 0; i--) { const x = new Date(d.getFullYear(), d.getMonth() - i, 1); m.push([iso(x).slice(0, 7), MES[x.getMonth()]]); }
  const fil = m.map(([k, n]) => [n, S.books.filter(b => (b.addedAt || '').startsWith(k)).length, S.books.filter(b => b.s === 'leido' && (b.en || '').startsWith(k)).length]);
  const mx = Math.max(1, ...fil.flatMap(x => [x[1], x[2]])), sa = fil.reduce((a, x) => a + x[1], 0), sl = fil.reduce((a, x) => a + x[2], 0);
  if (!sa && !sl) return '';
  return `<div class="card"><h3>Compras contra lecturas</h3><div class="sub">Libros añadidos (dorado) y terminados (verde) en los últimos 6 meses</div><div style="display:flex;gap:12px;align-items:flex-end;height:78px;margin:10px 0 4px">${fil.map(([n, a, l]) => `<div style="flex:1;text-align:center"><div style="display:flex;gap:3px;align-items:flex-end;justify-content:center;height:60px"><i style="width:10px;height:${a / mx * 100}%;min-height:2px;background:#E0A23B;border-radius:3px"></i><i style="width:10px;height:${l / mx * 100}%;min-height:2px;background:var(--accent);border-radius:3px"></i></div><small>${n}</small></div>`).join('')}</div><div class="sub">${sa > sl + 2 ? `Tu pila crece más rápido de lo que la lees (${sa} añadidos, ${sl} terminados). ¿Un mes sin comprar?` : `Vas parejo: ${sa} añadidos y ${sl} terminados.`}</div></div>`;
}
const LANGN = { es: 'Español', en: 'Inglés', fr: 'Francés', de: 'Alemán', it: 'Italiano', pt: 'Portugués', ja: 'Japonés', ar: 'Árabe', ru: 'Ruso', ca: 'Catalán', la: 'Latín' };
function idiomas() {
  const m = new Map(); for (const b of S.books) if (b.lang) m.set(b.lang, (m.get(b.lang) || 0) + 1);
  if (!m.size) return ''; const tot = [...m.values()].reduce((a, x) => a + x, 0);
  return `<div class="card"><h3>Tus idiomas</h3>${[...m].sort((a, b) => b[1] - a[1]).map(([k, n]) => `<div style="margin-top:7px"><div class="row" style="justify-content:space-between"><span>${LANGN[k] || k.toUpperCase()}</span><span class="sub">${n} ${n === 1 ? 'libro' : 'libros'} · ${Math.round(n / tot * 100)} %</span></div><div class="pbar"><i style="width:${n / tot * 100}%"></i></div></div>`).join('')}<div class="sub" style="margin-top:6px">El idioma se toma de cada archivo; los libros de papel no lo tienen.</div></div>`;
}
function gusto() {
  const por = new Map(); for (const b of S.books.filter(x => x.s === 'leido' && (x.gen || []).length)) { const y = anioDe(b); if (!y) continue; if (!por.has(y)) por.set(y, new Map()); const g = b.gen[0]; por.get(y).set(g, (por.get(y).get(g) || 0) + 1); }
  const ys = [...por].filter(([, m]) => [...m.values()].reduce((a, x) => a + x, 0) >= 3).sort((a, b) => b[0].localeCompare(a[0])).slice(0, 4).reverse();
  if (ys.length < 2) return '';
  return `<div class="card"><h3>Tu gusto con los años</h3>${ys.map(([y, m]) => { const t = [...m.values()].reduce((a, x) => a + x, 0); return `<div style="margin-top:8px"><b>${y}</b> <span class="sub">${[...m].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([g, n]) => `${esc(g)} ${Math.round(n / t * 100)} %`).join(' · ')}</span></div>`; }).join('')}</div>`;
}
const tipo = () => {
  const leidos = S.books.filter(b => b.s === 'leido'); if (leidos.length < 4) return null;
  const h = hourHistogram(), tot = h.reduce((a, x) => a + x, 0) || 1, noche = (h.slice(21).reduce((a, x) => a + x, 0) + h.slice(0, 4).reduce((a, x) => a + x, 0)) / tot, mañ = h.slice(5, 10).reduce((a, x) => a + x, 0) / tot;
  const sag = leidos.filter(b => b.serie).length / leidos.length, au = new Map(); leidos.forEach(b => au.set(b.a, (au.get(b.a) || 0) + 1)); const topA = [...au.values()].sort((a, b) => b - a)[0];
  const gs = new Set(leidos.flatMap(b => (b.gen || []).slice(0, 1))), pm = leidos.reduce((a, b) => a + (b.p || 0), 0) / leidos.length;
  if (noche >= .55 && tot > 3600) return ['🌙', 'Lector nocturno', `El ${Math.round(noche * 100)} % de tu tiempo lees después de las 21:00.`];
  if (mañ >= .45 && tot > 3600) return ['🌅', 'Lector madrugador', `El ${Math.round(mañ * 100)} % de tu tiempo lees por la mañana.`];
  if (sag >= .4) return ['🐉', 'Devorador de sagas', `${Math.round(sag * 100)} % de lo que terminas es parte de una serie.`];
  if (topA >= 3 && topA / leidos.length >= .3) return ['💞', 'Fiel a un autor', 'Vuelves una y otra vez a los mismos autores.'];
  if (gs.size >= 6) return ['🧭', 'Explorador de géneros', `Has leído ${gs.size} géneros distintos.`];
  if (pm < 240) return ['⚡', 'Lector de libros cortos', `Tus libros tienen unas ${Math.round(pm)} páginas en promedio.`];
  return ['📚', 'Lector constante', 'Lees un poco de todo, sin apuro.'];
};
function perfil() {
  const t = tipo(); if (!t) return '';
  const leidos = S.books.filter(b => b.s === 'leido'), yr = new Map(); leidos.forEach(b => { const y = anioDe(b); if (y) yr.set(y, (yr.get(y) || 0) + 1); });
  const mejor = [...yr].sort((a, b) => b[1] - a[1])[0], largo = [...leidos].sort((a, b) => (b.p || 0) - (a.p || 0))[0], primero = [...S.books].filter(b => b.addedAt).sort((a, b) => a.addedAt.localeCompare(b.addedAt))[0], rel = [...S.books].sort((a, b) => (b.lec || []).length - (a.lec || []).length)[0];
  const hist = [primero && [primero.addedAt.slice(0, 4), `Tu primer libro en la app: ${esc(primero.t)}`], mejor && [mejor[0], `Tu mejor año: ${mejor[1]} libros`], largo && largo.p && [anioDe(largo), `Tu libro más largo: ${esc(largo.t)} (${nf(largo.p)} págs.)`], rel && (rel.lec || []).length && [(rel.en || '').slice(0, 4), `Lo releíste: ${esc(rel.t)}`]].filter(Boolean);
  return `<div class="card" style="text-align:center"><div style="font-size:30px">${t[0]}</div><h3>${t[1]}</h3><div class="sub">${t[2]} Va cambiando con el tiempo.</div></div>
    <div class="card"><h3>Mi historia lectora</h3>${hist.map(([a, x]) => `<div class="row" style="gap:10px;margin-top:7px;align-items:baseline"><b style="color:var(--accent);min-width:38px">${a}</b><span>${x}</span></div>`).join('')}</div>`;
}
function vocab() {
  const g = S.meta.gloss || []; if (!g.length) return '';
  return `<div class="card"><h3>Tu vocabulario</h3><div style="font:400 28px var(--f-display)">${g.length} ${g.length === 1 ? 'palabra' : 'palabras'}</div><div class="sub">Las que guardaste al definirlas: ${g.slice(-4).map(w => esc(w.w || w.p || w.t || '')).filter(Boolean).join(', ')}.</div></div>`;
}
function recomendados() {
  const m = new Map(); for (const b of S.books.filter(x => x.recA)) { const k = b.recA; if (!m.has(k)) m.set(k, []); m.get(k).push(b); }
  if (!m.size) return '';
  return `<div class="card"><h3>Lo que recomendaste</h3>${[...m].map(([k, l]) => `<div style="margin-top:7px"><b>${esc(k)}</b> <span class="sub">· ${l.map(b => esc(b.t)).join(', ')}</span></div>`).join('')}</div>`;
}
function lugares() {
  const l = S.meta.lugar || {}, t = Object.values(l).reduce((a, x) => a + x, 0); if (t < 20) return '';
  return `<div class="card"><h3>Dónde lees</h3>${Object.entries(l).sort((a, b) => b[1] - a[1]).map(([k, v]) => `<div style="margin-top:7px"><div class="row" style="justify-content:space-between"><span>${esc(k)}</span><span class="sub">${Math.round(v / t * 100)} %</span></div><div class="pbar"><i style="width:${v / t * 100}%"></i></div></div>`).join('')}</div>`;
}
function podio() {
  const ids = (S.meta.podio || []).filter(id => byId(id)), top = ids.slice(0, 3).map(byId);
  return `<div class="card"><h3>Mi podio</h3>${top.length ? `<div class="row" style="align-items:flex-end;justify-content:center;gap:8px;margin:8px 0">${[1, 0, 2].filter(i => top[i]).map(i => { const b = top[i], u = coverUrl(b); return `<div style="text-align:center;width:84px"><div style="height:${[84, 108, 70][i]}px;border-radius:4px;background:${b.c1 || 'var(--accent)'} ${u ? `url('${u}') center/cover` : ''}"></div><b style="font:400 16px var(--f-display)">${i + 1}</b><div class="sub" style="font-size:11px">${esc(b.t)}</div></div>`; }).join('')}</div>` : '<div class="sub">Elige hasta diez libros de tu vida. La app te propone los mejor valorados.</div>'}<button class="chip" id="pod17">${ids.length ? 'Editar mi podio' : 'Armar mi podio'}</button></div>`;
}
function editarPodio() {
  const base = (S.meta.podio || []).filter(id => byId(id)), cand = [...S.books].filter(b => b.s === 'leido').sort((a, b) => (b.rating || 0) - (a.rating || 0)).map(b => b.id);
  let lista = base.length ? [...base] : cand.filter(id => byId(id).rating >= 4).slice(0, 10);
  const o = openSheet(`<h3>Mi podio</h3><div class="sub">Los libros de tu vida, en orden. Toca ↑ ↓ para ordenar.</div><div id="pl17" style="display:grid;gap:6px;margin-top:10px"></div><div class="lbl" style="margin-top:12px">Agregar</div><select id="pa17" style="width:100%"></select><div class="row" style="margin-top:14px"><button class="btn" id="pg17">Guardar</button><button class="btn ghost" data-x>Cancelar</button></div>`);
  const pinta = () => {
    $('#pl17', o).innerHTML = lista.map((id, i) => `<div class="rowi" style="display:flex;gap:8px;align-items:center;justify-content:space-between"><b style="min-width:20px">${i + 1}</b><span style="flex:1">${esc(byId(id).t)}</span><button data-u="${i}" class="chip">↑</button><button data-d="${i}" class="chip">↓</button><button data-q="${i}" class="chip">✕</button></div>`).join('') || '<div class="sub">Vacío.</div>';
    $('#pa17', o).innerHTML = '<option value="">Elegir un libro…</option>' + S.books.filter(b => !lista.includes(b.id)).map(b => `<option value="${b.id}">${esc(b.t)}</option>`).join('');
    $$('[data-u]', o).forEach(x => x.onclick = () => { const i = +x.dataset.u; if (i > 0) { [lista[i - 1], lista[i]] = [lista[i], lista[i - 1]]; pinta(); } });
    $$('[data-d]', o).forEach(x => x.onclick = () => { const i = +x.dataset.d; if (i < lista.length - 1) { [lista[i + 1], lista[i]] = [lista[i], lista[i + 1]]; pinta(); } });
    $$('[data-q]', o).forEach(x => x.onclick = () => { lista.splice(+x.dataset.q, 1); pinta(); });
  };
  pinta(); $('#pa17', o).onchange = e => { if (e.target.value && lista.length < 10) lista.push(+e.target.value); pinta(); };
  $('#pg17', o).onclick = async () => { S.meta.podio = lista; await saveMeta(); closeSheet(); toast('Podio guardado'); };
}
export const html17 = () => `<div class="lbl" style="margin:18px 0 6px">Más de ti como lector</div>${perfil()}${podio()}${comprasLecturas()}${gusto()}${idiomas()}${lugares()}${vocab()}${recomendados()}<div class="card"><h3>Historias de tu año</h3><div class="sub">Tu año de lectura, una pantalla a la vez.</div><button class="chip" id="his17">▶ Ver mis historias</button></div>`;
export function bind17(v) {
  $('#pod17', v)?.addEventListener('click', editarPodio);
  $('#his17', v)?.addEventListener('click', historias);
}
function historias() {
  const y = hoyD().getFullYear(), st = yearStats(y), meses = Array(12).fill(0); S.log.filter(l => l.date.startsWith(String(y))).forEach(l => { meses[+l.date.slice(5, 7) - 1] += l.pages || 0; });
  const mm = meses.indexOf(Math.max(...meses)), best = [...st.list].sort((a, b) => (b.rating || 0) - (a.rating || 0))[0];
  const au = new Map(); st.list.forEach(b => au.set(b.a, (au.get(b.a) || 0) + 1)); const topA = [...au].sort((a, b) => b[1] - a[1])[0], t = tipo();
  const sl = [['#5B5FC7', `Tu ${y} en libros`, `${st.books} ${st.books === 1 ? 'libro' : 'libros'}`, `${nf(st.pages)} páginas${st.hours ? ` · ${st.hours} horas` : ''}`], best && ['#C0392B', 'Tu libro del año', best.t, best.rating ? '★'.repeat(best.rating) : best.a], meses[mm] > 0 && ['#2E8B7A', 'Tu mes más lector', ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'][mm], `${nf(meses[mm])} páginas`], topA && topA[1] > 1 && ['#E0A23B', 'Tu autor del año', topA[0], `${topA[1]} libros`], t && ['#8E5BB5', 'Tu tipo de lector', `${t[0]} ${t[1]}`, t[2]]].filter(Boolean);
  if (!st.books && !st.pages) return toast('Aún no hay suficiente lectura este año');
  let i = 0; const d = document.createElement('div');
  d.style.cssText = 'position:fixed;inset:0;z-index:99999;display:grid;place-items:center;color:#fff;cursor:pointer;transition:background .4s;font-family:var(--f-body)';
  const f = () => { const [c, a, b, e] = sl[i]; d.style.background = `linear-gradient(160deg,${c},#10181B)`; d.innerHTML = `<div style="position:absolute;top:18px;left:18px;right:18px;display:flex;gap:4px">${sl.map((_, k) => `<i style="flex:1;height:3px;border-radius:3px;background:${k <= i ? '#fff' : '#fff4'}"></i>`).join('')}</div><div style="padding:30px;max-width:420px;text-align:left"><div style="font:700 13px var(--f-body);letter-spacing:.12em;text-transform:uppercase;opacity:.85">${esc(a)}</div><div style="font:400 44px/1.1 var(--f-display);margin:12px 0">${esc(b)}</div><div style="font-size:17px;opacity:.9">${esc(e)}</div></div><div style="position:absolute;bottom:22px;left:0;right:0;text-align:center;font-size:12px;opacity:.7">Toca para avanzar · Mi Biblioteca Viva</div>`; };
  f(); d.onclick = () => { i++; if (i >= sl.length) d.remove(); else f(); }; document.body.appendChild(d);
}

/* ---------- Filtros: «tengo tiempo» ---------- */
export const TIEMPOS = [[30, '30 min'], [60, '1 hora'], [120, '2 horas'], [300, 'Un viaje (5 h)']];

/* ---------- Leer sin números ---------- */
export const aplicaSinNum = () => document.documentElement.classList.toggle('sinnum', !!P.sinNum);
