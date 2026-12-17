// Tarjetas extra de «Hoy» (tanda 16): se calculan con tu historial y solo aparecen cuando tienen algo que decir.
import { S, addBook, setStatus, today, byId, saveMeta } from './state.js';
import { P, setPref } from './prefs.js';
import { $, $$, esc, toast, openSheet, closeSheet } from './ui.js';
import { novedades } from './autodatos.js';
import { lastReadOf, daysSince, pagesOn, iso } from './metrics.js';
import { visible } from './bloqueo.js';
import { hoy17, bindHoy17 } from './tanda17.js';

const dia = n => { const d = new Date(); d.setDate(d.getDate() - n); return iso(d); };
const paginasEnDias = (desde, hasta) => { let t = 0; for (let i = desde; i < hasta; i++) t += pagesOn(dia(i)); return t; };
export const ritmoDiario = () => { const t = paginasEnDias(0, 30) / 30; return t >= .5 ? t : 0; };
const mesesTxt = d => d < 45 ? `${Math.max(1, Math.round(d))} días` : d < 500 ? `${(d / 30).toFixed(d / 30 < 10 ? 1 : 0).replace('.', ',').replace(',0', '')} meses` : `${(d / 365).toFixed(1).replace('.', ',')} años`;
const tarjeta = (cls, h, cuerpo) => `<div class="card hc card16 ${cls}"><h3>${h}</h3>${cuerpo}</div>`;

function pila() {
  const l = S.books.filter(b => b.s === 'porleer' && visible(b)); if (l.length < 4) return '';
  const rd = ritmoDiario(); if (!rd) return '';
  const pags = l.reduce((a, b) => a + (b.p || 250), 0), dias = pags / rd;
  return tarjeta('pila16', 'Tu pila de pendientes', `<div class="sub"><b style="font:400 22px var(--f-display);color:var(--ink)">${mesesTxt(dias)}</b> para terminar tus ${l.length} libros por leer, con tu ritmo de los últimos 30 días.</div>`);
}
function variedad() {
  const ult = S.books.filter(b => b.s === 'leyendo' || b.s === 'leido').sort((a, b) => (b.en || b.st || '').localeCompare(a.en || a.st || '')).slice(0, 5);
  if (ult.length < 4) return '';
  const g = ult.map(b => (b.gen || [])[0]).filter(Boolean); if (g.length < 4) return '';
  const top = g.filter(x => x === g[0]).length >= 4 ? g[0] : ''; if (!top) return '';
  const alt = S.books.find(b => b.s === 'porleer' && visible(b) && !(b.gen || []).includes(top));
  return alt ? tarjeta('var16', 'Un poco de variedad', `<div class="sub">Llevas ${g.filter(x => x === top).length} libros seguidos de «${esc(top.toLowerCase())}». <b>${esc(alt.t)}</b> espera en tu pila.</div><div class="row" style="margin-top:8px"><button class="btn ghost" data-a="ver" data-id="${alt.id}">Ver el libro</button></div>`) : '';
}
function nuevos() {
  const n = novedades().slice(0, 2); if (!n.length) return '';
  return tarjeta('nov16', 'Libros nuevos de tus autores', n.map((x, i) => `<div style="margin-top:8px"><b>${esc(x.t)}</b><div class="sub">${esc(x.a)} · ${x.y || ''}</div><div class="row" style="margin-top:6px"><button class="btn" data-a="nadd" data-i="${i}">Añadir a «Por leer»</button><button class="btn ghost" data-a="nno" data-i="${i}">No me interesa</button></div></div>`).join(''));
}
function otraOportunidad() {
  const b = S.books.filter(b => b.s === 'abandonado' && b.en && daysSince(b.en) >= 180 && !b.noRetomar).sort((a, b) => a.en.localeCompare(b.en))[0]; if (!b) return '';
  return tarjeta('opo16', 'Una segunda oportunidad', `<div class="sub">Dejaste «${esc(b.t)}» hace ${mesesTxt(daysSince(b.en))}${b.mot ? ` (${esc(b.mot.toLowerCase())})` : ''}. ¿Lo retomas?</div><div class="row" style="margin-top:8px"><button class="btn" data-a="ret" data-id="${b.id}">Retomarlo</button><button class="btn ghost" data-a="noret" data-id="${b.id}">No, gracias</button></div>`);
}
function regalos() {
  const l = S.books.filter(b => b.regalo?.fecha && daysSince(b.regalo.fecha) != null).map(b => ({ b, d: -daysSince(b.regalo.fecha) })).filter(x => x.d >= 0 && x.d <= 14).sort((a, c) => a.d - c.d); if (!l.length) return '';
  return tarjeta('reg16', 'Para regalar', l.map(({ b, d }) => `<div class="sub" style="margin-top:6px">🎁 ${d === 0 ? 'Hoy es' : `Faltan ${d} ${d === 1 ? 'día' : 'días'} para`} el de <b>${esc(b.regalo.para)}</b>: «${esc(b.t)}»</div>`).join(''));
}
function metaAprende() {
  if (P.goalUnit === 'min') return '';
  if (S.meta.metaAj && daysSince(S.meta.metaAj) < 14) return '';
  const meta = P.goalDay || 20, sem = [0, 1, 2].map(i => paginasEnDias(i * 7, i * 7 + 7) / 7);
  if (sem.every(x => x >= meta * 1.2)) { const n = Math.max(meta + 5, Math.round(Math.min(...sem) / 5) * 5); return tarjeta('meta16', 'Tu meta diaria', `<div class="sub">Superaste ${meta} páginas al día tres semanas seguidas. ¿Subimos a <b>${n}</b>?</div><div class="row" style="margin-top:8px"><button class="btn" data-a="meta" data-n="${n}">Sí, subir</button><button class="btn ghost" data-a="metano">Dejarla</button></div>`); }
  if (sem.every(x => x < meta * .5) && paginasEnDias(0, 21) > 0) { const n = Math.max(5, Math.round(Math.max(...sem) * 1.2 / 5) * 5); if (n < meta) return tarjeta('meta16', 'Tu meta diaria', `<div class="sub">Estas semanas costó llegar a ${meta} páginas. Sin culpa: ¿la bajamos a <b>${n}</b> para volver a ganar el día?</div><div class="row" style="margin-top:8px"><button class="btn" data-a="meta" data-n="${n}">Sí, bajar</button><button class="btn ghost" data-a="metano">Dejarla</button></div>`); }
  return '';
}
function maleta() {
  const l = S.books.filter(b => (b.s === 'porleer' || b.s === 'leyendo') && visible(b)); if (l.length < 2) return '';
  return tarjeta('mal16', 'Maleta de lectura', `<div class="sub">¿Viajas? Dime cuántos días y te calculo cuántos libros llevar.</div><div class="row" style="margin-top:8px;gap:6px">${[3, 7, 14].map(d => `<button class="chip" data-a="mal" data-d="${d}">${d} días</button>`).join('')}</div><div id="mal16o" class="sub" style="margin-top:8px"></div>`);
}
function adivina() {
  const n = S.notes.filter(x => x.text && x.text.length > 30 && byId(x.bookId)); if (n.length < 6 || S.books.length < 4) return '';
  return tarjeta('adi16', 'Adivina de qué libro es', `<div class="sub">Un juego corto con tus propias frases.</div><div class="row" style="margin-top:8px"><button class="btn ghost" data-a="adi">Jugar</button></div>`);
}

function jugarAdivina() {
  const n = S.notes.filter(x => x.text && x.text.length > 30 && byId(x.bookId)); if (n.length < 6) return;
  const nota = n[Math.floor(Math.random() * n.length)], bien = byId(nota.bookId);
  const otros = S.books.filter(b => b.id !== bien.id && visible(b)).sort(() => Math.random() - .5).slice(0, 3), ops = [bien, ...otros].sort(() => Math.random() - .5);
  const o = openSheet(`<h3>¿De qué libro es?</h3><div class="rquote" style="font-style:italic">«${esc(nota.text.slice(0, 220))}»</div><div class="mlist" style="margin-top:12px">${ops.map(b => `<button class="ml" data-id="${b.id}"><span class="mt"><b>${esc(b.t)}</b></span></button>`).join('')}</div><div id="adr" class="sub" style="margin-top:10px"></div><div class="row" style="margin-top:10px"><button class="btn ghost" id="adn" hidden>Otra frase</button></div>`);
  $$('.ml', o).forEach(b => b.onclick = () => { const ok = +b.dataset.id === bien.id; $('#adr', o).textContent = ok ? '¡Correcto!' : `Era «${bien.t}».`; $$('.ml', o).forEach(x => { x.disabled = true; x.style.opacity = +x.dataset.id === bien.id ? 1 : .5; }); $('#adn', o).hidden = false; });
  $('#adn', o).onclick = () => { closeSheet(); jugarAdivina(); };
}

export function extrasHoy(v, ctx, redibuja) {
  const cont = v.querySelector('.hoy'); if (!cont) return;
  const html = [hoy17(), nuevos(), regalos(), otraOportunidad(), metaAprende(), pila(), variedad(), maleta(), adivina()].join(''); if (!html) return;
  const caja = document.createElement('div'); caja.innerHTML = html;
  const ancla = cont.querySelector('.quotec') || null;
  [...caja.children].forEach(c => cont.insertBefore(c, ancla));
  cont.onclick = cont.onclick || null;
  bindHoy17(v, ctx, redibuja);
  $$('.card16 [data-a]', v).forEach(b => b.onclick = async () => {
    const a = b.dataset.a;
    if (a === 'ver') ctx.openSheet(+b.dataset.id);
    else if (a === 'nadd') { const x = novedades()[+b.dataset.i]; if (!x) return; await addBook({ t: x.t, a: x.a, p: 300, f: 'Papel', hasFile: false, c1: '#4A5D66' }); x.no = true; await saveMeta(); toast('Añadido a «Por leer»'); }
    else if (a === 'nno') { const x = novedades()[+b.dataset.i]; if (x) { x.no = true; await saveMeta(); redibuja(); } }
    else if (a === 'ret') { const bk = byId(+b.dataset.id); await setStatus(bk, 'leyendo'); toast('Lo retomas desde donde quedó'); }
    else if (a === 'noret') { const bk = byId(+b.dataset.id); bk.noRetomar = true; const { saveBook } = await import('./state.js'); await saveBook(bk); }
    else if (a === 'meta') { setPref('goalDay', +b.dataset.n); S.meta.metaAj = today(); await saveMeta(); toast(`Meta diaria: ${b.dataset.n} páginas`); }
    else if (a === 'metano') { S.meta.metaAj = today(); await saveMeta(); }
    else if (a === 'adi') jugarAdivina();
    else if (a === 'mal') {
      const d = +b.dataset.d, rd = ritmoDiario() || (P.goalDay || 20), pags = d * rd, l = S.books.filter(x => (x.s === 'leyendo' || x.s === 'porleer') && visible(x)).sort((x, y) => (y.s === 'leyendo') - (x.s === 'leyendo') || (x.hasFile ? 0 : 1) - (y.hasFile ? 0 : 1));
      let acc = 0; const lista = []; for (const x of l) { const falta = Math.max(0, (x.p || 250) - (x.r || 0)); if (acc >= pags && lista.length) break; lista.push(x); acc += falta; }
      $('#mal16o', v).innerHTML = `Para ${d} días llevarías unas <b>${Math.round(pags)} páginas</b>: ${lista.length} ${lista.length === 1 ? 'libro' : 'libros'} — ${lista.map(x => esc(x.t) + (x.hasFile ? '' : ' (papel)')).join(', ')}.`;
    }
  });
}
