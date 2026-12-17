// Cifras (tanda 16): calendario con portadas, ritmo en palabras por minuto, gasto en libros y datos curiosos. Todo sale de tus sesiones.
import { S, MES, coverUrl, byId } from './state.js';
import { $, $$, esc } from './ui.js';
import { iso } from './metrics.js';
import { paisDe, CONTINENTES } from './vistas16.js';

const PAL_PAG = 275, QUIJOTE = 1100;
let mesVer = null;
const nf = n => Math.round(n).toLocaleString('es-CL');

function ritmo() {
  const ls = S.log.filter(l => l.secs > 60 && l.pages > 0), hoy = iso(new Date()), lim = new Date(); lim.setDate(lim.getDate() - 30);
  const calc = arr => { const p = arr.reduce((a, l) => a + l.pages, 0), s = arr.reduce((a, l) => a + l.secs, 0); return s ? Math.round(p * PAL_PAG / (s / 60)) : 0; };
  return { hoy: calc(ls.filter(l => l.date === hoy)), mes: calc(ls.filter(l => l.date >= iso(lim))) };
}
function calendario() {
  const hoy = new Date(); if (!mesVer) mesVer = new Date(hoy.getFullYear(), hoy.getMonth(), 1);
  const y = mesVer.getFullYear(), m = mesVer.getMonth(), dias = new Date(y, m + 1, 0).getDate(), ini = (new Date(y, m, 1).getDay() + 6) % 7;
  const porDia = new Map(); for (const l of S.log) { if (!l.date.startsWith(`${y}-${String(m + 1).padStart(2, '0')}`) || !(l.pages > 0 || l.secs > 0)) continue; const d = +l.date.slice(8), x = porDia.get(d) || new Map(); x.set(l.bookId, (x.get(l.bookId) || 0) + (l.pages || 1)); porDia.set(d, x); }
  const celda = d => {
    const x = porDia.get(d); if (!x) return `<i class="cc" data-d="${d}"><em>${d}</em></i>`;
    const id = [...x.entries()].sort((a, b) => b[1] - a[1])[0][0], b = byId(id), cu = b && coverUrl(b);
    return `<i class="cc on" data-d="${d}" style="background:${b?.c1 || 'var(--accent)'} ${cu ? `url('${cu}') center/cover` : ''}"><em>${d}</em></i>`;
  };
  return `<div class="card" id="cal16"><div style="display:flex;justify-content:space-between;align-items:center"><h3>Calendario con portadas</h3><div class="row" style="gap:4px"><button class="chip" data-n="-1" aria-label="Mes anterior">‹</button><button class="chip" data-n="1" aria-label="Mes siguiente" ${y === hoy.getFullYear() && m >= hoy.getMonth() ? 'disabled' : ''}>›</button></div></div>
    <div class="sub">${MES[m]} ${y} · cada día muestra el libro que más leíste</div>
    <div class="cal16">${['L', 'M', 'X', 'J', 'V', 'S', 'D'].map(x => `<b>${x}</b>`).join('')}${'<i></i>'.repeat(ini)}${Array.from({ length: dias }, (_, i) => celda(i + 1)).join('')}</div><div class="sub" id="cal16d" style="margin-top:8px">Toca un día</div></div>`;
}
function gasto() {
  const yr = new Date().getFullYear(), l = S.books.filter(b => b.precio && (b.addedAt || '').startsWith(String(yr)));
  if (!l.length) return '';
  const tot = l.reduce((a, b) => a + b.precio, 0), horas = S.log.filter(x => x.date.startsWith(String(yr))).reduce((a, x) => a + (x.secs || 0), 0) / 3600;
  return `<div class="card"><h3>Cuánto cuestan tus libros</h3><div class="sub">Con los precios que anotaste en ${yr}</div><div class="rpair" style="margin-top:10px"><div><b>$ ${nf(tot)}</b><span>este año</span></div><div><b>$ ${nf(tot / l.length)}</b><span>por libro</span></div>${horas > 1 ? `<div><b>$ ${nf(tot / horas)}</b><span>por hora leída</span></div>` : ''}</div></div>`;
}
function curiosidades() {
  const pagsLeidas = S.log.reduce((a, l) => a + (l.pages || 0), 0), horas = S.log.reduce((a, l) => a + (l.secs || 0), 0) / 3600;
  const metros = S.books.reduce((a, b) => a + (b.p || 0) * 0.075, 0) / 1000 * 1;   // mm de papel por página ≈ 0,075
  const pais = new Set(), cont = new Set(); for (const b of S.books) { const p = paisDe(b); if (p) { pais.add(p.pais); } }
  const L = [];
  if (S.books.length) L.push(['📏', `${(metros).toFixed(1).replace('.', ',')} m de estantería`, 'lo que ocuparían tus libros según sus páginas']);
  if (pagsLeidas > 100) L.push(['📖', `${(pagsLeidas / QUIJOTE).toFixed(1).replace('.', ',')} Quijotes`, `páginas leídas en total: ${nf(pagsLeidas)}`]);
  if (horas > 2) L.push(['⏱', `${nf(horas)} horas leyendo`, horas > 24 ? `más de ${Math.floor(horas / 24)} ${Math.floor(horas / 24) === 1 ? 'día entero' : 'días enteros'}` : 'de lectura registrada']);
  if (pagsLeidas > 100) L.push(['🔤', `${(pagsLeidas * PAL_PAG / 1e6).toFixed(2).replace('.', ',')} millones de palabras`, 'estimadas con 275 por página']);
  if (pais.size) L.push(['🌍', `${pais.size} ${pais.size === 1 ? 'país' : 'países'}`, 'de nacimiento de tus autores']);
  return L.length ? `<div class="card"><h3>Datos curiosos</h3>${L.map(([i, t, s]) => `<div class="resume" style="gap:12px;margin-top:10px;align-items:center"><span style="font-size:22px">${i}</span><div><b>${t}</b><div class="sub">${s}</div></div></div>`).join('')}</div>` : '';
}
export function html16() {
  const r = ritmo();
  return `<div class="grid2">${calendario()}${r.mes ? `<div class="card"><h3>Tu ritmo de lectura</h3><div class="rpair" style="margin-top:10px"><div><b>${r.hoy || '—'}</b><span>palabras/min hoy</span></div><div><b>${r.mes}</b><span>promedio de 30 días</span></div></div><div class="sub" style="margin-top:8px">Estimado con 275 palabras por página.</div></div>` : ''}${gasto()}${curiosidades()}</div>`;
}
export function bind16(v) {
  const c = $('#cal16', v); if (!c) return;
  const redibuja = () => { c.outerHTML = calendario(); bind16(v); };
  $$('[data-n]', c).forEach(b => b.onclick = () => { mesVer = new Date(mesVer.getFullYear(), mesVer.getMonth() + (+b.dataset.n), 1); redibuja(); });
  $$('.cc', c).forEach(x => x.onclick = () => {
    const d = +x.dataset.d, f = `${mesVer.getFullYear()}-${String(mesVer.getMonth() + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`, l = S.log.filter(z => z.date === f && (z.pages || z.secs));
    $('#cal16d', c).textContent = l.length ? `${d} ${MES[mesVer.getMonth()]}: ` + l.map(z => `${byId(z.bookId)?.t || 'Libro'} · ${z.pages || 0} págs.`).join(' · ') : `${d} ${MES[mesVer.getMonth()]}: sin lectura`;
  });
}
