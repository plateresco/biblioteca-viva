// Barras al estilo Android: gruesas, sin círculo, y se arrastran desde cualquier punto (un toque corto salta a ese lugar).
// Mejora todos los <input type="range"> de la app sin cambiar cómo se usan: el input sigue ahí y emite «input» y «change».
// Datos opcionales en el input: data-n (nombre dentro de la barra), data-ic (ícono), data-u (unidad), data-div (divide el valor mostrado),
// data-thin (barra delgada, para la posición dentro de un libro o un audio).
import { haptic } from './native.js';

const IC = {
  size: '<path d="M3 18l5-12 5 12M5 14h6M15 18l3.5-8 3.5 8M16.2 15.5h4.6"/>',
  lh: '<path d="M10 6h10M10 12h10M10 18h10M5 5v14M3 7l2-2 2 2M3 17l2 2 2-2"/>',
  mar: '<path d="M4 4v16M20 4v16M9 8h6M9 12h6M9 16h6"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2.5M12 19.5V22M2 12h2.5M19.5 12H22M5 5l1.8 1.8M17.2 17.2L19 19M19 5l-1.8 1.8M6.8 17.2L5 19"/>',
  vol: '<path d="M9 18V6l10-2v12"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="16.5" cy="16" r="2.5"/>',
  dias: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7v5l3 2"/>',
  zoom: '<circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5M11 8.5v5M8.5 11h5"/>',
  spd: '<path d="M5 6l7 6-7 6zM12 6l7 6-7 6z"/>',
};
// Las que ya existían en la app, por si no traen datos propios.
const POR_ID = { ts: { ic: 'size' }, rdays: { ic: 'dias' }, lsl: {}, rvs: { ic: 'spd' }, rss: { ic: 'spd' }, 'o-z': { ic: 'zoom' }, ambv: { ic: 'vol' }, aSc: { thin: true }, rSlide: { thin: true }, cSlide: { thin: true }, pSlide: { thin: true } };
const desc = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value');

function mejorar(i) {
  i.dataset.asl = '1';
  const base = POR_ID[i.id] || {}, nombre = i.dataset.n || '', icono = IC[i.dataset.ic || base.ic], delgada = i.dataset.thin !== undefined || base.thin;
  const el = document.createElement('div');
  el.className = 'asl' + (delgada ? ' thin' : '');
  el.innerHTML = '<div class="asl-fill"></div>' + (delgada ? '' : `<div class="asl-in">${icono ? `<svg viewBox="0 0 24 24" aria-hidden="true">${icono}</svg>` : ''}<span></span><b></b></div>`);
  if (nombre) el.querySelector('span').textContent = nombre;
  i.parentNode.insertBefore(el, i); el.appendChild(i);
  if (!i.hasAttribute('aria-label') && nombre) i.setAttribute('aria-label', nombre);
  const min = () => +(i.min || 0), max = () => +(i.max || 100), paso = () => +i.step || 1;
  const pinta = () => {
    const v = +desc.get.call(i), r = max() - min();
    el.style.setProperty('--p', r > 0 ? Math.min(1, Math.max(0, (v - min()) / r)) : 0);
    el.classList.toggle('off', i.disabled);
    const b = el.querySelector('b'); if (b && nombre) b.textContent = (i.dataset.div ? (v / +i.dataset.div).toFixed(1).replace('.', ',') : String(v)) + (i.dataset.u || '');
  };
  // si el código cambia el valor por su cuenta (avance del libro o del audio), la barra se repinta
  Object.defineProperty(i, 'value', { configurable: true, get() { return desc.get.call(i); }, set(v) { desc.set.call(i, v); pinta(); } });
  new MutationObserver(pinta).observe(i, { attributes: true, attributeFilter: ['min', 'max', 'disabled', 'value'] });
  i.addEventListener('input', pinta);
  const pon = v => {
    const s = paso(), dec = (String(s).split('.')[1] || '').length;
    v = +(Math.round((Math.min(max(), Math.max(min(), v)) - min()) / s) * s + min()).toFixed(dec);
    if (v === +desc.get.call(i)) return;
    desc.set.call(i, v); i.dispatchEvent(new Event('input', { bubbles: true }));
    if (v === min() || v === max()) haptic('tick');
  };
  let x0 = null, y0 = 0, v0 = 0, mueve = false;
  const suelta = () => { x0 = null; el.classList.remove('drag'); };
  el.addEventListener('pointerdown', e => { if (i.disabled || (e.button && e.button !== 0)) return; x0 = e.clientX; y0 = e.clientY; v0 = +desc.get.call(i); mueve = false; try { el.setPointerCapture(e.pointerId); } catch { } });
  el.addEventListener('pointermove', e => {
    if (x0 === null) return; const dx = e.clientX - x0;
    if (!mueve) { if (Math.abs(dx) < 4) return; if (Math.abs(e.clientY - y0) > Math.abs(dx)) return suelta(); mueve = true; el.classList.add('drag'); }
    pon(v0 + dx / Math.max(1, el.clientWidth) * (max() - min()));
  });
  el.addEventListener('pointerup', e => {
    if (x0 === null) return;
    if (!mueve) { const r = el.getBoundingClientRect(); pon(min() + (e.clientX - r.left) / Math.max(1, r.width) * (max() - min())); }
    const cambio = +desc.get.call(i) !== v0; suelta(); if (cambio) i.dispatchEvent(new Event('change', { bubbles: true }));
  });
  el.addEventListener('pointercancel', suelta);
  el.addEventListener('click', e => e.preventDefault());     // dentro de un <label>, el toque no debe activar nada más
  // los gestos de la pantalla (pasar página, cerrar la hoja) no deben reaccionar mientras se usa la barra
  ['touchstart', 'touchend'].forEach(t => el.addEventListener(t, e => e.stopPropagation(), { passive: true }));
  pinta();
}
export function iniciarBarras() {
  const busca = () => document.querySelectorAll('input[type=range]:not([data-asl])').forEach(mejorar);
  new MutationObserver(busca).observe(document.body, { childList: true, subtree: true });
  busca();
}
