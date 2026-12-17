// Ficha del libro (tanda 16): autor completado solo, momentos sugeridos, recomendado por, dónde está, precio, motivo de abandono,
// reseña por aspectos, relecturas, regalo, emociones y resumen por capítulo.
import { S, saveBook, saveMeta, setStatus, today, fd } from './state.js';
import { $, $$, esc, toast } from './ui.js';
import { imgTarjeta, shareImage } from './share.js';
import { mezcla } from './lector16.js';
import { autorPrincipal, abrirAutor, bandera } from './autodatos.js';

export const MOMENTOS = ['✈ Viaje', '🌙 Antes de dormir', '😢 Para llorar', '🧠 Para aprender', '☕ Ligero'];
const MOTIVOS = ['Muy lento', 'No era el momento', 'No me gustó', 'Otro'];
const ASPECTOS = [['trama', 'Trama'], ['pers', 'Personajes'], ['prosa', 'Prosa'], ['ritmo', 'Ritmo']];
export const EMO = ['😢', '😂', '😮', '❤️', '🤔'];

export function sugerirMomentos(b) {
  const g = (b.gen || []).join(' ').toLowerCase(), s = [];
  if ((b.p || 300) <= 220 || /infantil|c[oó]mic|cuento/.test(g)) s.push('✈ Viaje');
  if ((b.p || 300) <= 200 || /poes|cuento|teatro/.test(g)) s.push('🌙 Antes de dormir');
  if (/romance|drama/.test(g)) s.push('😢 Para llorar');
  if (/ensayo|histor|filosof|ciencia|psicolog|econom|biograf/.test(g)) s.push('🧠 Para aprender');
  if (/infantil|aventura|c[oó]mic/.test(g) || (b.p || 300) <= 180) s.push('☕ Ligero');
  return [...new Set(s)].filter(x => !(b.mom || []).includes(x)).slice(0, 2);
}
const iniciales = n => n.split(/\s+/).map(x => x[0]).slice(0, 2).join('').toUpperCase();

export function fichaAutor(b) {
  const nom = autorPrincipal(b); if (!nom) return '';
  const a = b.au && !b.au.nada ? b.au : S.books.find(x => x.au && !x.au.nada && autorPrincipal(x).toLowerCase() === nom.toLowerCase())?.au;
  const sub = a ? [a.nac || a.mue ? `${a.nac ?? '?'}–${a.mue ?? ''}` : '', a.pais ? `${bandera(a.iso)} ${a.pais}`.trim() : ''].filter(Boolean).join(' · ') || a.d || 'Ver datos del autor' : 'Datos del autor (se completan solos)';
  return `<button class="auch" id="auchip" type="button"><span class="fs">${a?.f ? `<img src="${a.f}" alt="">` : esc(iniciales(nom))}</span><span style="min-width:0;text-align:left"><b>${esc(nom)}</b><small>${esc(sub)}</small></span><span class="mas">›</span></button>`;
}

const reseñaSug = b => b.rating ? Object.fromEntries(ASPECTOS.map(([k]) => [k, Math.max(20, Math.min(100, b.rating * 20))])) : null;
const emociones = b => { const m = {}; for (const n of S.notes.filter(n => n.bookId === b.id && n.emo)) m[n.emo] = (m[n.emo] || 0) + 1; return m; };

export function fichaExtra(b) {
  const sug = sugerirMomentos(b), mom = [...(b.mom || []), ...sug];
  const recs = [...new Set([...(S.meta.recPor || []), ...S.books.map(x => x.rec).filter(Boolean)])].slice(0, 6);
  const donde = [...new Set(S.books.map(x => x.donde).filter(Boolean))];
  const precios = S.books.map(x => x.precio).filter(Boolean), prom = precios.length ? Math.round(precios.reduce((a, c) => a + c, 0) / precios.length) : 0;
  const emo = emociones(b), asp = b.asp || reseñaSug(b), esSug = !b.asp && !!asp;
  const lecs = (b.lec || []);
  return `<div class="rvbox f16"><h4>Para qué momento</h4><div class="rchips" id="mom16">${mom.map(m => `<button type="button" data-m="${esc(m)}" aria-pressed="${(b.mom || []).includes(m)}" class="${(b.mom || []).includes(m) ? '' : 'sug'}">${esc(m)}</button>`).join('')}${MOMENTOS.filter(m => !mom.includes(m)).map(m => `<button type="button" data-m="${esc(m)}" aria-pressed="false">${esc(m)}</button>`).join('')}</div>${sug.length ? '<div class="small">Lo con ✨ lo propone la app según el género y las páginas; tócalo para confirmarlo.</div>' : ''}</div>
    ${b.s === 'abandonado' ? `<div class="rvbox f16"><h4>¿Por qué lo dejaste?</h4><div class="rchips" id="mot16">${MOTIVOS.map(m => `<button type="button" data-m="${m}" aria-pressed="${b.mot === m}">${m}</button>`).join('')}</div><div class="small">Te lo recuerdo a los seis meses por si quieres darle otra oportunidad.</div></div>` : ''}
    <div class="rvbox f16"><h4>Reseña por aspectos${esSug ? ' <span class="small">· ✨ propuesta según tu nota</span>' : ''}</h4>${asp ? ASPECTOS.map(([k, n]) => `<div class="asp16"><span>${n}</span><div class="barra ${esSug ? 'sug' : ''}" data-k="${k}" role="slider" aria-label="${n}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${asp[k] || 0}"><i style="width:${asp[k] || 0}%"></i></div></div>`).join('') + (esSug ? '<button class="btn ghost" id="aspok" type="button" style="margin-top:6px">Aceptar propuesta</button><div class="small">O toca cada barra para ajustarla.</div>' : '<div class="small">Toca una barra para ajustarla.</div>') : '<div class="small">Pon tus estrellas arriba y te propongo estas barras.</div>'}</div>
    <div class="rvbox f16"><h4>Datos tuyos <span class="small">(opcionales)</span></h4>
      <label class="inl2">Recomendado por<input id="rec16" value="${esc(b.rec || '')}" maxlength="30" list="recl16" placeholder="Nombre de quien te lo recomendó"><datalist id="recl16">${recs.map(r => `<option value="${esc(r)}">`).join('')}</datalist></label>
      ${b.f === 'Papel' || !b.hasFile ? `<label class="inl2">Dónde está<input id="don16" value="${esc(b.donde || '')}" maxlength="40" list="donl16" placeholder="Ej.: Sala · estante 2"><datalist id="donl16">${donde.map(r => `<option value="${esc(r)}">`).join('')}</datalist></label>` : ''}
      <label class="inl2">Precio<input id="pre16" type="number" min="0" inputmode="numeric" value="${b.precio || ''}" placeholder="${prom ? 'Promedio de tus libros: ' + prom : 'Sin precio'}"></label>
      <label class="inl2">Para regalar<span class="row" style="gap:6px;flex-wrap:nowrap"><input id="rgp16" value="${esc(b.regalo?.para || '')}" maxlength="30" placeholder="¿A quién?" style="flex:1;min-width:0"><input id="rgf16" type="date" value="${b.regalo?.fecha || ''}" style="flex:none"></span></label></div>
    ${Object.keys(emo).length ? `<div class="rvbox f16"><h4>Lo que sentiste</h4><div class="emo16">${Object.entries(emo).map(([e, n]) => `<span>${e} ${n}</span>`).join('')}</div></div>` : ''}
    ${(b.resu || []).length ? `<div class="rvbox f16"><h4>Resumen por capítulo <span class="small">(tuyo)</span></h4>${b.resu.map(r => `<div class="res16"><b>${esc(r.cap || '')}</b> ${esc(r.t)}</div>`).join('')}</div>` : ''}
    ${lecs.length || b.s === 'leido' ? `<div class="rvbox f16"><h4>${lecs.length ? `${lecs.length + 1} lecturas` : 'Relecturas'}</h4>${lecs.map(l => `<div class="lec16"><span>${l.en ? fd(l.en) : '—'}</span><span>${l.rating ? '★'.repeat(l.rating) : ''}</span></div>`).join('')}${lecs.length ? `<div class="lec16"><span>${b.en ? fd(b.en) : 'Ahora'}</span><span>${b.rating ? '★'.repeat(b.rating) : ''}</span></div>` : ''}${b.s === 'leido' ? '<button class="btn ghost" id="rel16" type="button" style="margin-top:6px">↻ Volver a leerlo</button>' : ''}</div>` : ''}
    <div class="rvbox f16"><h4>Compartir</h4><button class="btn ghost" id="tar16" type="button">Crear tarjeta para compartir</button><div class="small">Una imagen con el libro, tu nota y tu frase favorita.</div></div>`;
}

export function enlazaFicha(o, b) {
  $('#auchip', o)?.addEventListener('click', () => abrirAutor(b));
  $('#mom16', o)?.addEventListener('click', async e => {
    const t = e.target.closest('[data-m]'); if (!t) return; const m = t.dataset.m, on = !(b.mom || []).includes(m);
    b.mom = (b.mom || []).filter(x => x !== m); if (on) b.mom.push(m); t.setAttribute('aria-pressed', on); t.classList.remove('sug'); await saveBook(b);
  });
  $('#mot16', o)?.addEventListener('click', async e => { const t = e.target.closest('[data-m]'); if (!t) return; b.mot = b.mot === t.dataset.m ? '' : t.dataset.m; $$('#mot16 button', o).forEach(x => x.setAttribute('aria-pressed', x.dataset.m === b.mot)); await saveBook(b); });
  const guardaAsp = async () => { await saveBook(b); };
  $('#aspok', o)?.addEventListener('click', async () => { b.asp = reseñaSug(b); await guardaAsp(); toast('Reseña por aspectos guardada'); $('#aspok', o).remove(); $$('.barra.sug', o).forEach(x => x.classList.remove('sug')); });
  $$('.barra', o).forEach(el => el.addEventListener('click', async ev => {
    const r = el.getBoundingClientRect(), v = Math.max(0, Math.min(100, Math.round((ev.clientX - r.left) / r.width * 10) * 10));
    b.asp = { ...(b.asp || reseñaSug(b) || {}), [el.dataset.k]: v }; $('i', el).style.width = v + '%'; el.setAttribute('aria-valuenow', v); el.classList.remove('sug'); $('#aspok', o)?.remove(); await guardaAsp();
  }));
  $('#rec16', o)?.addEventListener('change', async e => { b.rec = e.target.value.trim(); if (b.rec) { S.meta.recPor = [...new Set([b.rec, ...(S.meta.recPor || [])])].slice(0, 12); await saveMeta(); } await saveBook(b); });
  $('#don16', o)?.addEventListener('change', async e => { b.donde = e.target.value.trim(); await saveBook(b); });
  $('#pre16', o)?.addEventListener('change', async e => { const v = Math.max(0, Math.round(+e.target.value || 0)); if (v) b.precio = v; else delete b.precio; await saveBook(b); });
  const rg = async () => { const para = $('#rgp16', o).value.trim(), fecha = $('#rgf16', o).value; if (para) b.regalo = { para, fecha }; else delete b.regalo; await saveBook(b); };
  $('#rgp16', o)?.addEventListener('change', rg); $('#rgf16', o)?.addEventListener('change', rg);
  $('#tar16', o)?.addEventListener('click', async () => {
    const hex = /^#[0-9a-f]{6}$/i.test(b.c1 || '') ? b.c1 : '#2b3a42';
    const frase = S.notes.filter(n => n.bookId === b.id && (n.text || '').length > 10).sort((x, y) => (y.comment ? 1 : 0) - (x.comment ? 1 : 0))[0];
    const partes = [b.a, b.rating ? '★'.repeat(b.rating) : '', (b.mom || [])[0]].filter(Boolean).join(' · ');
    const p = frase ? `${partes}\n«${frase.text.slice(0, 140)}»` : partes;
    toast('Creando la tarjeta…');
    const blob = await imgTarjeta({ k: b.s === 'leido' ? 'Lo leí' : 'Mi lectura', g: [mezcla(hex, '#000000', .55), hex], big: b.t.length > 22 ? b.t.slice(0, 21) + '…' : b.t, p: p.replace(/\n/g, '  ') });
    await shareImage(blob, `${b.t.slice(0, 30)}.png`, `${b.t} · ${b.a}`);
  });
  $('#rel16', o)?.addEventListener('click', async () => {
    (b.lec = b.lec || []).push({ st: b.st, en: b.en, rating: b.rating || 0 });
    b.st = null; b.en = null; b.r = 0; b.progress = 0; b.cfi = null; b.rating = 0; await setStatus(b, 'leyendo'); toast('Empezaste una nueva lectura; la anterior quedó guardada');
    const sl = $('#sheet #est'); if (sl) sl.value = 'leyendo';
  });
}
