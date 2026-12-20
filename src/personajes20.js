// Personajes y lugares automáticos: la app lee el texto del libro (en el teléfono) y arma sola la lista,
// con una descripción corta y el punto del libro donde aparecen, para no adelantarte nada.
import * as db from './db.js';
import { S, saveMeta, saveBook, newId } from './state.js';
import { delLibro } from './personajes.js';

const FUNC = new Set(('el la los las un una unos unas y e o u pero sino que qué quién quiénes cuál cuáles cómo cuándo cuándo dónde donde cuando como si no sí ni ya yo tú él ella nosotros ellos ellas usted ustedes mi mis tu tus su sus este esta estos estas ese esa esos esas aquel aquella eso esto aquello aquí allí ahora entonces luego después antes ' +
  'aunque porque pues mientras sin con por para de del al en entre sobre bajo hasta desde hacia según tras cada todo todos toda todas nada nadie algo alguien otro otra otros otras mucho muchos poco pocos tan tanto tanta más menos muy bien mal así también tampoco además incluso solo sólo ' +
  'capítulo capitulo parte libro primera primero segunda segundo tercera tercero cuarta cuarto quinta quinto epílogo prólogo prologo índice indice fin ' +
  'lunes martes miércoles miercoles jueves viernes sábado sabado domingo enero febrero marzo abril mayo junio julio agosto septiembre octubre noviembre diciembre ' +
  'señor señora señores señorita usted vuestra vuestro dios mr mrs sir the and').split(/\s+/));
const NOMBRE = /\p{Lu}[\p{L}'’-]{1,}/gu;
const norm = s => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

async function textos(b) {
  let r = await db.get('idx', b.id);
  if (!r || !r.items?.length) { try { const m = await import('./indice.js'); await m.indexar(b); r = await db.get('idx', b.id); } catch { } }
  return (r?.items || []).map(i => (i.x || '').replace(/(\d)(\p{Lu}\p{Ll})/gu, '$1. $2')).filter(Boolean);
}

export function analizar(caps) {
  const total = caps.reduce((a, c) => a + c.length, 0) || 1; let acum = 0;
  const cuenta = new Map(), primera = new Map(), baja = new Map(), prep = new Map(), pares = [];
  const sumaB = w => { const k = norm(w); baja.set(k, (baja.get(k) || 0) + 1); };
  for (const cap of caps) {
    // conteo en minúscula (para descartar sustantivos comunes como «capitán»)
    for (const m of cap.matchAll(/(?<![\p{L}])\p{Ll}[\p{L}'’-]{2,}/gu)) sumaB(m[0]);
    const frases = cap.split(/(?<=[.!?…»"”])\s+/);
    let off = acum;
    for (const f of frases) {
      const hallados = [];
      const re = /\p{Lu}[\p{L}'’-]+(?:\s+(?:(?:de|del|de la|de los|von|van)\s+)?\p{Lu}[\p{L}'’-]+){0,2}/gu;
      for (const m of f.matchAll(re)) {
        let nom = m[0].trim(); const ini = m.index === 0 || /^[\s«"“¿¡—-]*$/.test(f.slice(0, m.index));
        let toks = nom.split(/\s+/);
        while (toks.length && FUNC.has(norm(toks[0]))) { toks.shift(); }
        while (toks.length && FUNC.has(norm(toks[toks.length - 1]))) toks.pop();
        if (!toks.length || (toks.length === 1 && /^(don|doña|sir|lady|lord|miss)$/i.test(toks[0]))) continue; nom = toks.join(' ');
        if (toks.length === 1 && (ini && !cuenta.has(nom) && true)) { /* palabra al inicio de frase: solo cuenta si ya la vimos a mitad de frase */ if (!(cuenta.get(nom) > 0)) { pendiente(nom); continue; } }
        if (FUNC.has(norm(nom))) continue;
        cuenta.set(nom, (cuenta.get(nom) || 0) + 1);
        if (!primera.has(nom)) primera.set(nom, (off + m.index) / total);
        const antes = f.slice(Math.max(0, m.index - 12), m.index).toLowerCase();
        if (/\b(en|desde|hacia|hasta|por)\s+(el\s+|la\s+)?$/.test(antes)) prep.set(nom, (prep.get(nom) || 0) + 1);
        hallados.push(nom);
      }
      if (hallados.length > 1) pares.push([...new Set(hallados)]);
      off += f.length + 1;
    }
    acum += cap.length;
  }
  function pendiente() { }
  // unir apodos: «Paul» dentro de «Paul Atreides»
  const nombres = [...cuenta.keys()];
  const alias = new Map();
  for (const n of nombres) {
    if (n.includes(' ')) continue;
    const largos = nombres.filter(x => x !== n && x.includes(' ') && (x.startsWith(n + ' ') || (x.endsWith(' ' + n) && !/\s(de|del|von|van)\s/.test(x))));
    if (largos.length) { largos.sort((a, c) => cuenta.get(c) - cuenta.get(a)); alias.set(n, largos[0]); }
  }
  const final = new Map();
  for (const [n, c] of cuenta) { const k = alias.get(n) || n; final.set(k, (final.get(k) || 0) + c); if (alias.has(n)) primera.set(k, Math.min(primera.get(k) ?? 1, primera.get(n))); }
  const umbral = total < 60000 ? 3 : 5;
  const lista = [...final].filter(([n, c]) => {
    if (c < umbral) return false;
    const b = baja.get(norm(n)) || 0; if (!n.includes(' ') && b > c * 1.5) return false;   // se usa más en minúscula: no es un nombre
    return n.length > 2;
  }).sort((a, c) => c[1] - a[1]).slice(0, 26);
  const idxDe = n => { const s = new Set([n, ...[...alias].filter(([, v]) => v === n).map(([k]) => k)]); return s; };
  return {
    lista: lista.map(([n, c]) => ({ n, c, pct: Math.min(100, Math.floor((primera.get(n) ?? 0) * 100)), lugar: (prep.get(n) || 0) >= Math.max(2, c * .5), al: idxDe(n) })),
    pares, total,
    describe: n => descripcion(caps, n, idxDe(n)),
  };
}

function descripcion(caps, nom, als) {
  const a = [...als].map(x => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|');
  const ap = new RegExp(`(?:${a}),\\s+((?:el|la|un|una|su|hijo|hija|hermano|hermana|padre|madre|rey|reina|joven|viejo|vieja)\\s[^,.;:()]{4,70})[,.;]`, 'u');
  const frase = new RegExp(`[^.!?…]*\\b(?:${a})\\b[^.!?…]*[.!?…]`, 'u');
  for (const c of caps) { const m = c.match(ap); if (m) return m[1].charAt(0).toUpperCase() + m[1].slice(1); }
  for (const c of caps) { const m = c.match(frase); if (m) { let s = m[0].trim(); if (s.length > 130) s = s.slice(0, 127).replace(/\s\S*$/, '') + '…'; return s; } }
  return '';
}

/** Devuelve cuántos personajes agregó. Respeta lo que ya escribiste a mano. */
export async function detectar(b) {
  b.pjAuto = Date.now();
  const caps = await textos(b); if (!caps.length) return 0;
  const r = analizar(caps), lista = delLibro(b), ya = new Set(lista.map(p => norm(p.n)));
  const nuevos = [];
  for (const x of r.lista) {
    if (ya.has(norm(x.n))) continue;
    const d = r.describe(x.n);
    nuevos.push({ id: newId(), n: x.n, d: (x.lugar ? 'Lugar. ' : '') + d, pct: x.pct, rel: [], notas: [], auto: true, veces: x.c });
  }
  const todos = lista.concat(nuevos);
  // relaciones: quienes aparecen juntos en la misma frase varias veces
  const cnt = new Map(), idDe = n => todos.find(p => norm(p.n) === norm(n))?.id;
  for (const par of r.pares) { const ids = [...new Set(par.map(idDe).filter(Boolean))]; for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++) { const k = ids[i] < ids[j] ? ids[i] + '|' + ids[j] : ids[j] + '|' + ids[i]; cnt.set(k, (cnt.get(k) || 0) + 1); } }
  for (const [k, c] of [...cnt].sort((a, z) => z[1] - a[1]).slice(0, 24)) { if (c < 3) continue; const [x, y] = k.split('|'), px = todos.find(p => p.id === x), py = todos.find(p => p.id === y); if (!px || !py || !(px.auto || py.auto)) continue; px.rel = [...new Set([...(px.rel || []), y])]; py.rel = [...new Set([...(py.rel || []), x])]; }
  for (const p of nuevos) lista.push(p);
  await saveMeta(); try { await saveBook(b); } catch { }
  return nuevos.length;
}
