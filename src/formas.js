// La forma de cada libro sale de su portada: ancho ÷ alto de la imagen. Se mide una vez por portada y se recuerda en este equipo.
import { S, onChange, emit } from './state.js';

const SIN = .66;                                   // libro normal (2 a 3) cuando no hay portada
const CLAVE = 'bv-formas';
let cache = {};
try { cache = JSON.parse(localStorage.getItem(CLAVE) || '{}'); } catch { cache = {}; }
const firma = b => (b.cover && b.cover.size) || 0;

export function forma(b) {
  const c = b && b.cover && cache[b.uid || b.id];
  return c && c[0] === firma(b) ? c[1] : SIN;
}
let midiendo = false, otraVez = false;
async function medir() {
  if (midiendo) { otraVez = true; return; }
  midiendo = true; let nuevas = 0;
  for (const b of S.books) {
    if (!b.cover || !b.cover.size) continue;
    const k = b.uid || b.id;
    if (cache[k] && cache[k][0] === firma(b)) continue;
    try { const m = await createImageBitmap(b.cover); if (m.width && m.height) { cache[k] = [firma(b), +Math.min(1.25, Math.max(.45, m.width / m.height)).toFixed(3)]; nuevas++; } m.close(); }
    catch { cache[k] = [firma(b), SIN]; }
  }
  midiendo = false;
  if (nuevas) { try { localStorage.setItem(CLAVE, JSON.stringify(cache)); } catch { } emit(); }
  if (otraVez) { otraVez = false; medir(); }
}
export function iniciarFormas() { onChange(() => medir()); medir(); }
