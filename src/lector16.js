// Ayudas del lector (tanda 16): resumen sugerido de un capítulo, colores de la portada para el tema propio y ampliar imágenes.
const PARADAS = new Set('de la que el en y a los se del las un por con no una su para es al lo como más pero sus le ya o fue este sí porque esta entre cuando muy sin sobre también me hasta hay donde quien desde todo nos durante todos uno les ni contra otros ese eso ante ellos e esto mí antes algunos qué unos yo otro otras otra él tanto esa estos mucho quienes nada muchos cual poco ella estar estas algunas algo nosotros mi mis tú te ti tu tus ellas nosotras vosotros vosotras os mío mía míos mías tuyo tuya suyo suya había era eran estaba ser son fue han haber'.split(' '));

/** Elige 1 o 2 frases del texto con las palabras más repetidas: un resumen sencillo, calculado en el teléfono. */
export function resumenSugerido(texto) {
  const fr = (texto || '').replace(/\s+/g, ' ').match(/[^.!?…]{50,260}[.!?…]/g) || [];
  if (fr.length < 3) return '';
  const frec = new Map(); for (const f of fr) for (const w of f.toLowerCase().match(/\p{L}{5,}/gu) || []) if (!PARADAS.has(w)) frec.set(w, (frec.get(w) || 0) + 1);
  const pt = fr.map((f, i) => { const ws = [...new Set(f.toLowerCase().match(/\p{L}{5,}/gu) || [])].filter(w => !PARADAS.has(w)); return { i, f: f.trim(), s: ws.reduce((a, w) => a + (frec.get(w) || 0), 0) / Math.sqrt(ws.length + 3) - (/^\s*[—«"“-]/.test(f) ? 2 : 0) }; });
  const top = pt.sort((a, b) => b.s - a.s).slice(0, 2).sort((a, b) => a.i - b.i).map(x => x.f);
  const t = top.join(' '); return t.length > 260 ? top[0].slice(0, 260) : t;
}
const aRGB = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
const aHex = c => '#' + c.map(x => Math.max(0, Math.min(255, Math.round(x))).toString(16).padStart(2, '0')).join('');
export const mezcla = (h1, h2, t) => { const a = aRGB(h1), b = aRGB(h2); return aHex(a.map((x, i) => x + (b[i] - x) * t)); };
export const luz = h => { const [r, g, b] = aRGB(h); return (r * .299 + g * .587 + b * .114) / 255; };
export const contraste = h => luz(h) > .55 ? '#1d1a14' : '#ece7da';

/** Pantalla completa para una imagen del libro (un mapa, una tabla): se acerca con los botones o con doble toque. */
export function ampliarImagen(root, src) {
  root.querySelector('.zoom16')?.remove();
  const z = document.createElement('div'); z.className = 'zoom16';
  z.innerHTML = `<div class="zs"><img src="${src}" alt="Imagen del libro"></div><div class="zb"><button data-z="-" aria-label="Alejar">−</button><button data-z="+" aria-label="Acercar">+</button><button data-z="x" aria-label="Cerrar">✕</button></div>`;
  root.appendChild(z);
  const im = z.querySelector('img'); let k = 1;
  const poner = n => { k = Math.max(1, Math.min(5, n)); im.style.width = (k * 100) + '%'; im.style.maxWidth = 'none'; };
  z.querySelector('.zb').onclick = e => { const a = e.target.closest('[data-z]')?.dataset.z; if (a === '+') poner(k + .75); else if (a === '-') poner(k - .75); else if (a === 'x') z.remove(); };
  let ult = 0; im.addEventListener('click', () => { const t = Date.now(); if (t - ult < 320) poner(k > 1.2 ? 1 : 2.5); ult = t; });
  return z;
}
