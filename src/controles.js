// Controles al estilo Android sobre los que ya tiene la app: listas que suben desde abajo en vez del desplegable del navegador,
// píldora que se desliza en los selectores y una onda al tocar. No cambia cómo se usan: el <select> sigue emitiendo «change».
import { haptic } from './native.js';

const calma = () => matchMedia('(prefers-reduced-motion: reduce)').matches || document.documentElement.dataset.calma === 'si';
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

/* ---------- listas ---------- */
function abreLista(sel) {
  if (sel.disabled || document.querySelector('.lst')) return;
  const titulo = sel.getAttribute('aria-label') || [...(sel.closest('label')?.childNodes || [])].filter(n => n.nodeType === 3).map(n => n.textContent.trim()).join(' ').trim() || 'Elige una opción';
  const o = document.createElement('div'); o.className = 'lst';
  const host = sel.closest('#reader') || document.body;
  o.innerHTML = `<div class="lst-hoja" role="listbox" aria-label="${esc(titulo)}"><div class="lst-asa"></div><h3>${esc(titulo)}</h3><div class="lst-ops">${[...sel.options].map((op, i) => `<button role="option" aria-selected="${i === sel.selectedIndex}" data-i="${i}" ${op.disabled ? 'disabled' : ''}>${esc(op.textContent)}<i></i></button>`).join('')}</div></div>`;
  host.appendChild(o);
  const cierra = () => { o.classList.add('fuera'); setTimeout(() => o.remove(), calma() ? 0 : 180); removeEventListener('keydown', tecla, true); };
  const tecla = e => { if (e.key === 'Escape') { e.stopPropagation(); cierra(); } };
  addEventListener('keydown', tecla, true);
  o.addEventListener('click', e => {
    e.stopPropagation();
    if (e.target === o) return cierra();
    const b = e.target.closest('[data-i]'); if (!b) return;
    const i = +b.dataset.i; cierra(); haptic('tick');
    if (i !== sel.selectedIndex) { sel.selectedIndex = i; sel.dispatchEvent(new Event('input', { bubbles: true })); sel.dispatchEvent(new Event('change', { bubbles: true })); }
  });
  o.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'center' });
}
function mejoraSelect(s) {
  s.dataset.ctl = '1';
  if (s.multiple || s.size > 1) return;
  const caja = document.createElement('span'); caja.className = 'sel';
  const f = s.style.flex; if (f) caja.style.flex = f;
  s.parentNode.insertBefore(caja, s); caja.appendChild(s);
  caja.addEventListener('click', e => { e.preventDefault(); e.stopPropagation(); abreLista(s); });
  s.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); abreLista(s); } });
}

/* ---------- píldora que se desliza ---------- */
const ultimas = new Map();
function pildora(g) {
  g.dataset.pil = '1';
  const botones = () => [...g.querySelectorAll(':scope > button')];
  const clave = () => botones().map(b => b.textContent.trim()).join('|');
  const i = document.createElement('i'); i.className = 'pil'; i.setAttribute('aria-hidden', 'true'); g.prepend(i);
  const pon = (suave) => {
    const b = botones().find(x => x.getAttribute('aria-selected') === 'true' || x.getAttribute('aria-pressed') === 'true');
    if (!b || !b.offsetWidth) { i.style.opacity = 0; return; }
    const r = { x: b.offsetLeft, y: b.offsetTop, w: b.offsetWidth, h: b.offsetHeight };
    i.style.transition = suave ? '' : 'none'; i.style.opacity = 1; i.style.width = r.w + 'px'; i.style.height = r.h + 'px'; i.style.transform = `translate(${r.x}px,${r.y}px)`;
    ultimas.set(clave(), r);
  };
  const previa = ultimas.get(clave());
  if (previa) { i.style.transition = 'none'; i.style.opacity = 1; i.style.width = previa.w + 'px'; i.style.height = previa.h + 'px'; i.style.transform = `translate(${previa.x}px,${previa.y}px)`; void i.offsetWidth; setTimeout(() => pon(true), 16); }
  else setTimeout(() => pon(false), 0);
  new MutationObserver(() => pon(true)).observe(g, { attributes: true, subtree: true, attributeFilter: ['aria-selected', 'aria-pressed', 'hidden'] });
  if ('ResizeObserver' in window) new ResizeObserver(() => pon(false)).observe(g);
}

/* ---------- onda al tocar ---------- */
function onda(e) {
  const b = e.target.closest?.('.btn, .ml, .grpb, .hoymas, .lst-ops button, .opcion');
  if (!b || b.disabled || calma()) return;
  const r = b.getBoundingClientRect(), d = Math.max(r.width, r.height) * 2, o = document.createElement('span');
  o.className = 'onda'; o.style.cssText = `width:${d}px;height:${d}px;left:${e.clientX - r.left - d / 2}px;top:${e.clientY - r.top - d / 2}px`;
  b.appendChild(o); setTimeout(() => o.remove(), 600);
}

export function iniciarControles() {
  const busca = () => {
    document.querySelectorAll('select:not([data-ctl])').forEach(mejoraSelect);
    document.querySelectorAll('.ptabs:not([data-pil]), .seg:not([data-pil]), .seg2:not([data-pil])').forEach(pildora);
  };
  new MutationObserver(busca).observe(document.body, { childList: true, subtree: true });
  document.addEventListener('pointerdown', onda, { passive: true });
  busca();
}
