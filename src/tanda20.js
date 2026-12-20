// Tanda 20: ayudas que se arman solas con tus datos (primeros pasos, lo que sigue, préstamos, desafíos del mes),
// libros relacionados, duplicados, modo fácil, modo discreto, historial de cambios y ayuda de cada pantalla.
import { S, byId, today, saveMeta, saveBook, setStatus, onChange, emit } from './state.js';
import { P, setPref } from './prefs.js';
import { $, $$, esc, ic, toast, openSheet, closeSheet } from './ui.js';
import { visible } from './bloqueo.js';
import { pasosPrimeros } from './tanda5.js';
import { readDays, lastReadOf, daysSince, iso } from './metrics.js';

/* ---------- Tarjetas de Hoy (todas se arman solas) ---------- */
const hoyIso = () => iso(new Date()), mes = () => hoyIso().slice(0, 7);

const primeros = () => {
  if (S.meta.ppOff) return '';
  const p = pasosPrimeros().filter(x => x.k !== 'sync' && x.k !== 'col'), n = p.filter(x => x.hecho).length;
  if (n === p.length) { if (S.meta.ppOff === undefined) { S.meta.ppOff = 1; saveMeta(); } return ''; }
  return `<div class="card hc pp20"><div class="rw sp" style="display:flex;justify-content:space-between;align-items:center"><h3>Primeros pasos</h3><span class="small">${n} de ${p.length}</span></div><div class="pbar" style="margin:6px 0 8px"><i style="width:${Math.round(n / p.length * 100)}%"></i></div>
    ${p.map(x => `<div class="pp20r ${x.hecho ? 'ok' : ''}"><span aria-hidden="true">${x.hecho ? '✓' : ''}</span>${esc(x.t)}</div>`).join('')}<div class="row" style="margin-top:8px"><button class="chip" data-c20="ppoff">Ocultar</button></div></div>`;
};

/* Lo que sigue: tu cola si la armaste; si no, la app propone según la serie, el autor y lo que llevas esperando. */
export const cola = () => (S.meta.cola = (S.meta.cola || []).filter(id => { const b = byId(id); return b && b.s === 'porleer'; }));
export function siguientes(n = 3) {
  const out = cola().map(byId);
  if (out.length < n) {
    const leidos = S.books.filter(b => b.s === 'leido' && b.en).sort((a, z) => z.en.localeCompare(a.en)), pend = S.books.filter(b => b.s === 'porleer' && visible(b) && !out.includes(b));
    const sig = [];
    for (const l of leidos.slice(0, 6)) { if (l.series) { const x = pend.find(b => b.series === l.series); if (x && !sig.includes(x)) sig.push(x); } }
    for (const l of leidos.slice(0, 6)) { const x = pend.find(b => b.a && b.a === l.a && !sig.includes(b)); if (x) sig.push(x); }
    for (const x of pend.slice().sort((a, z) => (a.addedAt || '').localeCompare(z.addedAt || ''))) if (!sig.includes(x)) sig.push(x);
    for (const x of sig) { if (out.length >= n) break; if (!out.includes(x)) out.push(x); }
  }
  return out.slice(0, n);
}
const lista = () => {
  const l = siguientes(3); if (!l.length) return '';
  const propia = cola().length > 0;
  return `<div class="card hc cola20"><h3>Lo que sigue</h3><div class="sub">${propia ? 'Tu lista, en este orden.' : 'Te lo propongo según lo que ya leíste.'}</div>
   ${l.map((b, i) => `<div class="c20row"><div style="min-width:0;flex:1"><b>${esc(b.t)}</b><span class="small" style="display:block">${esc(b.a)}${b.p ? ` · ${b.p} págs.` : ''}</span></div>${propia && i > 0 ? `<button class="chip" data-c20="arriba" data-id="${b.id}" aria-label="Subir">▲</button>` : ''}<button class="chip" data-c20="ver" data-id="${b.id}">Ver</button></div>`).join('')}</div>`;
};

const prestamos = () => {
  const l = S.books.filter(b => b.loan && visible(b)).slice(0, 2); if (!l.length) return '';
  return `<div class="card hc pre20"><h3>Prestados</h3>${l.map(b => { const d = daysSince(b.loan.since) ?? 0; const vence = b.loan.due && b.loan.due < hoyIso(); return `<div class="c20row"><div style="min-width:0;flex:1"><b>${esc(b.t)} está con ${esc(b.loan.to)}</b><span class="small" style="display:block;${vence ? 'color:var(--bad,#e58a74)' : ''}">${vence ? 'Ya pasó la fecha de devolución' : `Hace ${d} ${d === 1 ? 'día' : 'días'}`}</span></div><button class="btn" data-c20="volvio" data-id="${b.id}">Ya volvió</button></div>`; }).join('')}</div>`;
};

/* Desafíos del mes: se revisan solos con lo que lees. */
export function desafios() {
  const m = mes(), ley = S.books.filter(b => b.s === 'leido' && b.en && b.en.startsWith(m)), dias = [...readDays()].filter(d => d.startsWith(m)).length;
  const emp = S.books.filter(b => b.st && b.st.startsWith(m)).length;
  return [
    ['Terminar un libro este mes', ley.length >= 1, `${Math.min(1, ley.length)} de 1`],
    ['Leer un libro corto (menos de 200 páginas)', ley.some(b => (b.p || 0) < 200), ley.some(b => (b.p || 0) < 200) ? '1 de 1' : '0 de 1'],
    ['Leer en 10 días distintos', dias >= 10, `${Math.min(10, dias)} de 10`],
    ['Empezar un libro nuevo', emp >= 1, `${Math.min(1, emp)} de 1`],
  ];
}
const retoMes = () => {
  const d = desafios(), n = d.filter(x => x[1]).length; if (!S.books.length) return '';
  const MES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
  return `<div class="card hc des20"><div style="display:flex;justify-content:space-between;align-items:center"><h3>Desafíos de ${MES[new Date().getMonth()]}</h3><span class="small">${n} de ${d.length}</span></div>
   ${d.map(x => `<div class="pp20r ${x[1] ? 'ok' : ''}"><span aria-hidden="true">${x[1] ? '✓' : ''}</span><div style="flex:1">${x[0]}</div><span class="small">${x[2]}</span></div>`).join('')}${n === d.length ? '<div class="small" style="margin-top:6px">¡Mes completo! 🎉</div>' : '<div class="small" style="margin-top:6px">Se marcan solos mientras lees; sin presión.</div>'}</div>`;
};

export const hoy20 = () => primeros() + lista() + prestamos() + retoMes();

export function enlazaHoy20(v, redibuja) {
  v.querySelectorAll('[data-c20]').forEach(b => b.onclick = async () => {
    const a = b.dataset.c20, id = +b.dataset.id;
    if (a === 'ppoff') { S.meta.ppOff = 1; await saveMeta(); redibuja(); }
    else if (a === 'volvio') { const k = byId(id); const antes = k.loan; k.loan = null; await saveBook(k); anota(`«${k.t}» volvió a casa`, async () => { k.loan = antes; await saveBook(k); }); }
    else if (a === 'ver') import('./sheets.js').then(m => m.openCover(id, { openReader: i => document.querySelector('#goCur')?.click() }));
    else if (a === 'arriba') { const c = cola(), i = c.indexOf(id); if (i > 0) { [c[i - 1], c[i]] = [c[i], c[i - 1]]; S.meta.cola = c; await saveMeta(); redibuja(); } }
  });
}

/* ---------- Libros relacionados (dentro de tu propia biblioteca) ---------- */
export function relacionados(b, max = 4) {
  const puntos = x => (x.a && x.a === b.a ? 3 : 0) + (x.series && x.series === b.series ? 4 : 0) + (b.gen || []).filter(g => (x.gen || []).includes(g)).length * 1.5 + ((b.anio && x.anio && Math.abs(b.anio - x.anio) < 40) ? .5 : 0);
  return S.books.filter(x => x.id !== b.id && visible(x)).map(x => [x, puntos(x)]).filter(p => p[1] >= 1.5).sort((a, z) => z[1] - a[1]).slice(0, max).map(p => p[0]);
}
export function bloqueRelacionados(b) {
  const l = relacionados(b); if (!l.length) return '';
  const razon = x => x.series && x.series === b.series ? 'Misma saga' : x.a === b.a ? 'Mismo autor' : (b.gen || []).find(g => (x.gen || []).includes(g)) || 'Parecido';
  return `<div class="rel20"><div class="lbl" style="font-size:11px;letter-spacing:.08em;text-transform:uppercase;opacity:.7;margin:4px 0 6px">Si te gustó, ya tienes…</div><div class="row" style="gap:8px;overflow-x:auto;flex-wrap:nowrap">${l.map(x => `<button class="rel20b" data-rel="${x.id}"><span class="mini" style="--c1:${x.c1 || '#555'}">${esc((x.t || '?')[0])}</span><b>${esc(x.t)}</b><small>${esc(razon(x))}</small></button>`).join('')}</div></div>`;
}

/* ---------- Historial de cambios (de esta sesión) ---------- */
const hist = [];
export const anota = (msg, deshacer) => { hist.unshift({ msg, deshacer, t: Date.now() }); hist.length = Math.min(hist.length, 12); import('./ui.js').then(u => u.toastAccion(msg, 'Deshacer', async () => { const i = hist.findIndex(h => h.deshacer === deshacer); if (i >= 0) hist.splice(i, 1); await deshacer(); })); };
export const registra = (msg, deshacer) => { hist.unshift({ msg, deshacer, t: Date.now() }); hist.length = Math.min(hist.length, 12); };
export function paginaHistorial(el, ctx, redibuja) {
  const hace = t => { const m = Math.round((Date.now() - t) / 60000); return m < 1 ? 'hace un momento' : m < 60 ? `hace ${m} min` : `hace ${Math.round(m / 60)} h`; };
  el.innerHTML = `<div class="card"><h3>Últimos cambios</h3><div class="sub">Mientras la app está abierta puedes deshacer lo último que hiciste. Al cerrarla se vacía la lista.</div>${hist.map((h, i) => `<div class="c20row"><div style="flex:1"><b>${esc(h.msg)}</b><span class="small" style="display:block">${hace(h.t)}</span></div><button class="chip" data-h="${i}">↺ Deshacer</button></div>`).join('') || '<div class="sub" style="margin-top:10px">Todo en orden: no hay nada que deshacer.</div>'}</div>`;
  $$('[data-h]', el).forEach(b => b.onclick = async () => { const h = hist.splice(+b.dataset.h, 1)[0]; await h.deshacer(); toast('Listo, deshecho'); redibuja(); });
}

/* ---------- Ayuda de cada pantalla ---------- */
const AYUDA = {
  hoy: ['Hoy', ['Toca la tarjeta del libro para seguir leyendo donde ibas.', 'El círculo muestra tu meta del día; tócalo para cambiarla.', 'Las tarjetas de «Más de hoy» se pueden esconder u ordenar en Apariencia.', 'Los días vacíos de la semana se pueden cubrir con un día de gracia.']],
  lib: ['Biblioteca', ['Mantén pulsado un libro: aparece un menú rápido.', 'En lista o portadas, desliza un libro a la derecha para marcarlo leído o a la izquierda para pasarlo a «Por leer».', 'Las etiquetas de arriba muestran los filtros que tienes puestos; toca la ✕ para quitarlos.', 'La lupa busca en todo: libros, frases y páginas de ajustes.']],
  fr: ['Frases', ['Selecciona un texto mientras lees y toca un color: queda aquí.', 'Los puntos de colores filtran por tipo de subrayado.', 'Escribe #etiquetas en una nota y se juntan sin importar el libro.']],
  stats: ['Cifras', ['La frase de arriba resume tu mes comparado con el anterior.', 'Toca un día del mapa de calor para ver qué leíste.', 'Los desafíos del mes se marcan solos.']],
  more: ['Más', ['El buscador de arriba encuentra cualquier página de ajustes.', 'Toca la estrella de una página para dejarla en favoritos.', 'Aquí está la copia de seguridad y el modo fácil.']],
};
export function pintaAyuda() {
  const t = S.ui.tab, a = AYUDA[t]; if (!a) return;
  const h = $('#v-' + t + ' .apphead'); if (!h || h.querySelector('.ay20')) return;
  const b = document.createElement('button'); b.className = 'iconbtn ay20'; b.textContent = '?'; b.setAttribute('aria-label', 'Ayuda de esta pantalla');
  b.onclick = () => { openSheet(`<h3>Trucos: ${a[0]}</h3><div style="display:grid;gap:8px;margin:12px 0">${a[1].map(x => `<div class="card" style="padding:10px 12px">${x}</div>`).join('')}</div><button class="btn" data-x>Entendido</button>`); };
  (h.querySelector('.row') || h).appendChild(b);
}

/* ---------- Modo fácil y modo discreto ---------- */
export const aplica20 = () => { const r = document.documentElement; r.dataset.facil = P.facil ? 'si' : 'no'; r.dataset.discreto = P.discreto ? 'si' : 'no'; };

/* ---------- Insignia sin conexión ---------- */
export function insigniaOffline() {
  const act = () => { let b = $('#off20'); if (navigator.onLine) { b?.remove(); return; } if (b) return; b = document.createElement('div'); b.id = 'off20'; b.setAttribute('role', 'status'); b.textContent = '✈ Sin conexión · leer y anotar siguen funcionando'; document.body.appendChild(b); };
  addEventListener('offline', act); addEventListener('online', act); act();
}
