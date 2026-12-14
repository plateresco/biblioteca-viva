// Escena 3D de la biblioteca: sacar el libro del estante, mostrar su portada, darle la vuelta y volver a guardarlo.
// Cada movimiento es una sola curva de principio a fin (sin paradas intermedias) y la portada tiene la forma de su imagen.
import { pl } from './plural.js';
import { S, ST, byId, coverUrl, spineGeom } from './state.js';
import { $, esc, ic, reduce } from './ui.js';
import { spineInner, spineStyle, spineStyleClass } from './spine.js';
import { forma } from './formas.js';
import { haptic } from './native.js';

let sc = null;                                         // estado de la escena abierta
export const sceneOpen = () => !!sc;

/* ---------- las curvas ---------- */
const entre = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const suave = t => t * t * t * (t * (t * 6 - 15) + 10);                       // arranca y frena sin tirones
const salida = t => 1 - Math.pow(1 - t, 3) * (1 + 3 * t * .35);              // sale con impulso y se asienta
const guardado = t => suave(t) * .6 + t * t * (3 - 2 * t) * .4;
// Dónde está el libro según «s» (0 = en el estante, 1 = en la mano) y «f» (vueltas: 0 portada, 1 contraportada).
function pose(p, s, f) {
  const sale = Math.sin(entre(s) * Math.PI / 2), giro = suave(entre((s - .08) / .92)), arco = Math.sin(Math.PI * entre(s));
  const medio = Math.sin(Math.PI * (f % 1));                                  // al darse vuelta se acerca un poco
  return `translate3d(${p.dx * suave(s)}px,${p.dy * s - 26 * arco}px,${p.z0 + (p.zf - p.z0) * (.45 * sale + .55 * suave(s)) + 34 * medio * suave(s)}px) rotateY(${-90 * giro - 180 * f}deg)`;
}

// Anima de (s, f) a (s, f) con muchos cuadros de una misma función; recuerda dónde va para poder interrumpir.
function anima(hasta, ms, curva, listo) {
  const s = sc, { el, pose: p } = s, de = { s: s.s, f: s.f };
  detener();
  const N = 48, punto = t => { const e = curva(t); return { s: de.s + (hasta.s - de.s) * e, f: de.f + (hasta.f - de.f) * e }; };
  if (reduce) { s.s = hasta.s; s.f = hasta.f; el.style.transform = pose(p, s.s, s.f); listo && listo(); return; }
  const cuadros = Array.from({ length: N + 1 }, (_, i) => { const x = punto(i / N); return { transform: pose(p, x.s, x.f), offset: i / N }; });
  el.style.transform = pose(p, hasta.s, hasta.f);
  const an = el.animate(cuadros, { duration: ms, easing: 'linear', fill: 'backwards' });
  let hecho = false;
  const fin = () => { if (hecho) return; hecho = true; s.an = null; s.s = hasta.s; s.f = hasta.f; listo && listo(); };
  s.an = { an, ms, punto, fin };
  an.onfinish = fin;
  s.an.t = setTimeout(fin, ms + 250);                  // por si la pantalla estaba en segundo plano
}
// Para la animación en curso dejando el libro exactamente donde va.
function detener() {
  if (!sc?.an) return;
  const { an, ms, punto, t } = sc.an, x = punto(entre((an.currentTime || 0) / ms));
  clearTimeout(t); an.onfinish = null; an.cancel(); sc.an = null;
  sc.s = x.s; sc.f = x.f; sc.el.style.transform = pose(sc.pose, x.s, x.f);
}
// Los vecinos se abren y se cierran junto con el libro.
function vecinos(abre, ms, espera) {
  const { sibs, mine } = sc;
  sibs.forEach((x, j) => {
    x.style.transition = reduce ? 'none' : `translate ${ms}ms cubic-bezier(.3,0,.2,1) ${espera}ms, opacity .35s`;
    x.style.setProperty('--sx', abre && j !== mine ? (j < mine ? '-18px' : '18px') : '0px');
  });
}

export function openScene(id, spineEl, ctx) {
  const b = byId(id);
  if (!b || sc) return;
  S.ui.lastOut = null;
  const g = spineGeom(b), app = $('#app').getBoundingClientRect(), W = app.width, H = innerHeight;
  // el ancho de la portada sale de la imagen: mismo alto que el lomo
  const D = Math.round(entre(g.h * forma(b), 56, 200));
  // posición de reposo del lomo (sin el levantado del cursor)
  const prevT = spineEl.style.transition, prevTf = spineEl.style.transform;
  spineEl.style.transition = 'none'; spineEl.style.transform = 'none';
  const r = spineEl.getBoundingClientRect();
  spineEl.style.transform = prevTf; spineEl.style.transition = prevT;

  const root = document.createElement('div');
  root.id = 'scene';
  Object.assign(root.style, { left: app.left + 'px', top: '0px', width: W + 'px', height: H + 'px' });
  const u = coverUrl(b), syn = b.syn || 'Este libro aún no tiene sinopsis. Puedes escribirla desde «Ficha».';
  const rcx = r.left + r.width / 2 - app.left, rcy = r.top + r.height / 2;
  root.innerHTML = `<div class="glow3"></div><div class="cast"></div>
    <div class="bk" style="left:${r.left - app.left}px;top:${r.top}px;--w:${g.w}px;--h:${g.h}px;--d:${D}px;--c1:${b.c1 || '#555'}" aria-hidden="true">
      <div class="face f-sp"><div class="spine ${spineStyleClass(b)}" style="${spineStyle(b)}">${spineInner(b)}</div></div>
      <div class="face f-cv">${u ? `<img src="${u}" alt="">` : `<span class="ca">${esc(b.f)}</span><span class="cl">${esc(b.t)}</span><span class="ca">${esc(b.a)}</span>`}</div>
      <div class="face f-lf"><span class="ca">Sinopsis</span><p class="syn">${esc(syn)}</p><span class="ca">${pl(b.p, 'página', 'páginas')}</span></div>
      <div class="face f-bk"></div><div class="face f-tp"></div><div class="face f-bt"></div></div>
    <div class="info"></div>`;
  document.body.appendChild(root);
  spineEl.style.visibility = 'hidden';
  const el = $('.bk', root), info = $('.info', root), cast = $('.cast', root);
  const row = spineEl.parentElement, sibs = [...row.querySelectorAll('.spine')], mine = sibs.indexOf(spineEl);

  // La perspectiva ensancha lo que se acerca y lo corre del punto de fuga: se compensa para que la portada caiga donde queremos.
  const narrow = W < 620, P = 1000, ox = W * .5, oy = H * .38, z0 = -D / 2;
  // en el teléfono la portada se acerca hasta ocupar buena parte de la pantalla, sin salirse por los lados ni por arriba
  const kMax = entre(Math.min((W * .6) / D, (H * .42) / g.h), 1.1, 2);
  const zf = narrow ? P - P / kMax - g.w / 2 : z0 + 190, k = P / (P - (zf + g.w / 2));
  const targetX = narrow ? W * .5 : 128, targetCy = narrow ? H * .33 : H * .5;
  const dx = ox + (targetX - ox) / k - rcx, dy = oy + (targetCy - oy) / k - rcy;
  sc = { id, el, root, info, spineEl, sibs, mine, pose: { dx, dy, zf, z0 }, s: 0, f: 0, flipped: false, closing: false, an: null };
  root.style.setProperty('--gx', (targetX / W * 100) + '%');
  cast.style.width = Math.round(D * k * 1.15) + 'px';
  cast.style.left = (targetX - D * k * .575) + 'px'; cast.style.top = (targetCy + (g.h * k) / 2 - 8) + 'px';
  if (narrow) info.classList.add('hoja');
  else Object.assign(info.style, { left: (targetX + (D * k) / 2 + 44) + 'px', right: '24px', top: (H * .5 - 100) + 'px' });
  const st = ST[b.s], pct = Math.round((b.r || 0) / b.p * 100);
  info.innerHTML = `<h3>${esc(b.t)}</h3><div class="au">${esc(b.a)}</div>
    <div class="st" style="--c:${st.c}"><i></i>${st.n} · ${esc(b.f)}</div>
    <div><div class="pb"><i style="width:${pct}%"></i></div><div class="pg">${b.r || 0} de ${pl(b.p, 'página', 'páginas')}</div></div>
    <div class="row">${b.hasFile ? `<button class="bt" data-a="read">${ic('book')}${b.progress > 0 && b.s !== 'leido' ? 'Continuar' : 'Abrir en el lector'}</button>` : `<button class="bt" data-a="sheet">Ficha y avance</button>`}
      <button class="bt g" data-a="flip">Ver contraportada</button>${b.hasFile ? '<button class="bt g" data-a="sheet">Ficha</button>' : ''}<button class="bt g" data-a="close">Cerrar</button></div>`;
  info.addEventListener('click', e => {
    const a = e.target.closest('[data-a]')?.dataset.a; if (!a) return;
    if (a === 'close') closeScene();
    else if (a === 'flip') flip();
    else if (a === 'read') { closeScene(true); ctx.openReader(id); }
    else if (a === 'sheet') { closeScene(true); ctx.openSheet(id); }
  });
  arrastre(el, info);
  root.addEventListener('click', e => {
    if (e.target.closest('.info')) return;
    if (e.target.closest('.bk')) { if (!sc?.arrastrado) flip(); return; }
    closeScene();
  });

  requestAnimationFrame(() => root.classList.add('on'));
  el.style.transform = pose(sc.pose, 0, 0);
  vecinos(true, 380, 0);
  anima({ s: 1, f: 0 }, 620, salida);
}

// Arrastrar el libro hacia abajo lo guarda: sigue al dedo; si se suelta lejos vuelve al estante, si no regresa a la mano.
function arrastre(el, info) {
  let y0 = null;
  el.addEventListener('pointerdown', e => { if (!sc || sc.closing) return; y0 = e.clientY; sc.arrastrado = false; try { el.setPointerCapture(e.pointerId); } catch { } });
  el.addEventListener('pointermove', e => {
    if (y0 === null || !sc || sc.closing) return;
    const d = e.clientY - y0;
    if (!sc.arrastrado) { if (d < 8) return; sc.arrastrado = true; detener(); sc.f = Math.round(sc.f); }
    sc.s = entre(1 - Math.max(0, d) / 300, .25, 1); el.style.transform = pose(sc.pose, sc.s, sc.f); info.style.opacity = String(entre((sc.s - .5) * 2));
  });
  const suelta = () => {
    if (y0 === null) return; y0 = null;
    if (!sc || sc.closing || !sc.arrastrado) return;
    info.style.opacity = '';
    if (sc.s < .72) { haptic('tick'); closeScene(); } else anima({ s: 1, f: sc.f }, 320, salida);
  };
  el.addEventListener('pointerup', suelta); el.addEventListener('pointercancel', suelta);
}

// Dar vuelta: la portada pasa a la contraportada, que muestra la sinopsis.
function flip() {
  if (!sc || sc.closing) return;
  sc.flipped = !sc.flipped;
  const btn = $('[data-a="flip"]', sc.root); if (btn) btn.textContent = sc.flipped ? 'Ver portada' : 'Ver contraportada';
  anima({ s: 1, f: sc.flipped ? 1 : 0 }, 520, suave);
}

// Guardar: vuelve a su hueco en un solo movimiento. Se puede pedir en cualquier momento, incluso a mitad de la salida.
export function closeScene(instant = false) {
  if (!sc || sc.closing) return;
  detener();
  const s = sc; s.closing = true;
  const { root, spineEl, sibs, info } = s;
  root.classList.remove('on'); info.style.opacity = '';
  let done = false;
  const finish = () => {
    if (done) return; done = true;
    s.el.getAnimations().forEach(x => x.cancel());
    spineEl.style.visibility = ''; root.remove(); if (sc === s) sc = null;
    sibs.forEach(x => { x.style.transition = ''; });
  };
  if (reduce || instant) { vecinos(false, 0, 0); finish(); return; }
  // los vecinos se cierran cuando el libro ya viene llegando
  const ms = Math.round(260 + 260 * entre(s.s));
  vecinos(false, 340, Math.round(ms * .36));
  // si estaba dado vuelta, termina de girar en el mismo sentido
  anima({ s: 0, f: s.f > .5 ? 2 : 0 }, ms, guardado, finish);
}

document.addEventListener('keydown', e => { if (e.key === 'Escape') closeScene(); });
