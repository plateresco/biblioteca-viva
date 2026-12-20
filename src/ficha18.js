// Tanda 18 (ficha): pestañas dentro de la ficha y cierre tranquilo al terminar un libro.
import { S, saveBook } from './state.js';
import { bloqueRelacionados } from './tanda20.js';
import { $, esc, openSheet, closeSheet, toast } from './ui.js';
import { bloqueFicha22, enlazaFicha22 } from './frases22.js';
import { borradorResena } from './hoy22.js';

/* La ficha se reparte en tres pestañas sin cambiar lo que ya tiene. */
export function pestanas(o) {
  const raiz = o.querySelector('.stagebook')?.parentElement; if (!raiz) return;
  const hijos = [...raiz.children], iAcc = hijos.findIndex(c => c.querySelector?.('#op, #ed')); if (iAcc < 0) return;
  const resto = hijos.slice(iAcc + 1); if (resto.length < 3) return;
  const rv = resto.filter(c => c.classList.contains('rvbox')).slice(0, 2);
  const datos = new Set(rv), mas = new Set(resto.filter(c => !datos.has(c)));
  const marca = (c, t) => { c.dataset.t18 = t; };
  resto.forEach(c => marca(c, datos.has(c) ? 'datos' : 'mas'));
  const bar = document.createElement('div'); bar.className = 'tabs18'; bar.setAttribute('role', 'tablist');
  bar.innerHTML = [['res', 'Resumen'], ['datos', 'Mis datos'], ['mas', 'Notas y más']].map(([k, n], i) => `<button role="tab" data-t="${k}" aria-selected="${i === 0}">${n}</button>`).join('');
  hijos[iAcc].after(bar);
  const rel = document.createElement('div'); rel.innerHTML = bloqueRelacionados(S.books.find(x => x.id === o._bid) || {}); const relEl = rel.firstElementChild; if (relEl) { bar.after(relEl); relEl.dataset.t18 = 'res'; relEl.onclick = e => { const x = e.target.closest('[data-rel]'); if (x) { closeSheet(); setTimeout(() => import('./sheets.js').then(m => m.openCover(+x.dataset.rel, { openReader: () => { } })), 260); } }; }
  const bf = document.createElement('div'); bf.innerHTML = bloqueFicha22(S.books.find(x => x.id === o._bid) || {}); const f22 = bf.firstElementChild; (relEl || bar).after(f22); f22.dataset.t18 = 'res'; enlazaFicha22(f22, S.books.find(x => x.id === o._bid));
  const ver = k => { f22.hidden = k !== 'res'; if (relEl) relEl.hidden = k !== 'res'; bar.querySelectorAll('button').forEach(b => b.setAttribute('aria-selected', b.dataset.t === k)); resto.forEach(c => { c.hidden = k === 'res' ? true : c.dataset.t18 !== k; }); };
  bar.onclick = e => { const b = e.target.closest('[data-t]'); if (b) ver(b.dataset.t); };
  ver('res');
}

/* Al marcar un libro como leído: estrellas y una frase, sin formularios. */
export function cierreLibro(b) {
  if (b.rating && b.rev) return;
  let n = b.rating || 0;
  const estr = () => [1, 2, 3, 4, 5].map(i => `<button type="button" class="${i <= n ? 'on' : ''}" data-s="${i}" aria-label="${i} ${i === 1 ? 'estrella' : 'estrellas'}">★</button>`).join('');
  const o = openSheet(`<div class="cierre18"><div class="ic18">🎉</div><h3>Terminaste «${esc(b.t)}»</h3><div class="sub">¿Cómo te dejó?</div><div class="starsb" id="c18s">${estr()}</div>
    <textarea id="c18r" rows="4" maxlength="500" placeholder="Una frase para recordarlo (opcional)" aria-label="Tu reseña" style="width:100%;margin-top:8px">${esc(b.rev || borradorResena(b))}</textarea>${!b.rev && borradorResena(b) ? '<div class="small" style="opacity:.7">Es un borrador armado con tus datos; cámbialo como quieras.</div>' : ''}
    <div class="row" style="gap:8px;justify-content:center;margin-top:12px"><button class="btn" id="c18g">Guardar</button><button class="btn ghost" id="c18l">Luego</button></div></div>`);
  $('#c18s', o).onclick = e => { const s = e.target.closest('[data-s]'); if (!s) return; n = +s.dataset.s === n ? 0 : +s.dataset.s; $('#c18s', o).innerHTML = estr(); };
  $('#c18l', o).onclick = () => closeSheet();
  $('#c18g', o).onclick = async () => { b.rating = n; const t = $('#c18r', o).value.trim(); if (t) b.rev = t; await saveBook(b); closeSheet(); toast('Guardado en tu reseña'); };
}
