// Tanda 22 (lector): quién es un nombre, resumen «hasta aquí», frases sugeridas al terminar un capítulo y
// «el lector aprende tu luz y tu letra». Todo se calcula en el dispositivo, sin inteligencia artificial.
import * as db from './db.js';
import { S, saveNote } from './state.js';
import { $, $$, esc, toast, openSheet, closeSheet } from './ui.js';
import { delLibro } from './personajes.js';

const norm = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
const limpia = t => String(t || '').replace(/(\d)(\p{Lu}\p{Ll})/gu, '$1. $2').replace(/\s+/g, ' ');
const frases = t => limpia(t).split(/(?<=[.!?…»"”])\s+/).map(s => s.trim()).filter(Boolean);

async function capitulos(b) {
  let r = await db.get('idx', b.id);
  if (!r || !r.items?.length) { try { const m = await import('./indice.js'); await m.indexar(b); r = await db.get('idx', b.id); } catch { } }
  let it = r?.items || [];
  if (b.f === 'PDF' && it.length > 12) { const g = []; for (let i = 0; i < it.length; i += 10) g.push({ x: it.slice(i, i + 10).map(z => z.x).join(' ') }); it = g; }
  return it;
}
const hasta = (caps, p) => {      // capítulos que ya leíste, según tu avance
  const tot = caps.reduce((a, c) => a + c.x.length, 0) || 1; let ac = 0; const out = [];
  caps.forEach((c, i) => { if (ac / tot <= p + .005) out.push({ i, x: c.x }); ac += c.x.length; });
  return out;
};

/* ---------- resumen hasta aquí ---------- */
function mejorFrase(txt, nombres) {
  let mejor = null, ms = -1; const fs = frases(txt);
  fs.forEach((f, k) => {
    if (f.length < 55 || f.length > 210 || !/^[\p{Lu}«"¿¡—]/u.test(f) || /^(cap[ií]tulo|parte|libro)\b/i.test(f)) return;
    let s = 0; const nf = norm(f);
    for (const n of nombres) if (nf.includes(n)) s += 2;
    if (/\b(decid|descubr|mat[óo]|muri|llegó|partió|acept|prometi|encontr|perdi|huy|ganó|supo)/i.test(f)) s += 2;
    if (k < fs.length * .5) s += 1; if (/[«“"—]/.test(f)) s -= 1;
    if (s > ms) { ms = s; mejor = f; }
  });
  return mejor;
}
export async function resumenHasta(b) {
  const caps = await capitulos(b);
  if (!caps.length) return toast('Para resumir, el libro debe estar indexado (Buscar en mis libros)');
  const p = b.progress || 0, leidos = hasta(caps, p);
  const nombres = delLibro(b).filter(x => !x.lugar && (x.pct ?? 0) <= p * 100 + 1).slice(0, 12).map(x => norm(x.n));
  const filas = leidos.map(c => ({ i: c.i, f: mejorFrase(c.x, nombres) })).filter(x => x.f);
  const o = openSheet(`<h3>Lo que ha pasado hasta ahora</h3><div class="sub">${esc(b.t)} · hasta el ${Math.round(p * 100)} %. Son frases del propio libro, sin spoilers.</div>
    <div id="rs22" style="display:grid;gap:8px;margin:12px 0;max-height:52vh;overflow:auto"></div>
    <div class="row">${filas.length > 3 ? '<button class="btn ghost" id="rt22">Ver por capítulo</button>' : ''}</div>`);
  let todo = false;
  const pinta = () => {
    const l = todo ? filas : filas.slice(-3);
    $('#rs22', o).innerHTML = l.length ? l.map(x => `<div style="font-size:14px;line-height:1.5">${todo ? `<span class="small" style="opacity:.7">Cap. ${x.i + 1} · </span>` : ''}${esc(x.f)}</div>`).join('') : '<div class="small">Aún no hay suficiente texto leído para resumir.</div>';
    const bt = $('#rt22', o); if (bt) bt.textContent = todo ? 'Ver solo lo último' : 'Ver por capítulo';
  };
  $('#rt22', o)?.addEventListener('click', () => { todo = !todo; pinta(); }); pinta();
}

/* ---------- quién es este nombre ---------- */
export function personajeDe(b, texto) {
  const t = norm(texto).replace(/[^\p{L}\s'-]/gu, '').trim(); if (!t || t.length < 3 || t.split(/\s+/).length > 3) return null;
  const pct = (b.progress || 0) * 100 + 1;
  return delLibro(b).find(p => (p.pct ?? 0) <= pct && (norm(p.n) === t || norm(p.n).split(/\s+/).includes(t) || t.split(/\s+/).includes(norm(p.n)))) || null;
}

/* ---------- frases sugeridas ---------- */
const TEMAS = /\b(nunca|siempre|todo|nada|vida|mundo|miedo|amor|verdad|tiempo|muerte|libertad|destino|alma|hombre|mujer|dolor|esperanza|memoria|silencio|poder)\b/i;
export function sugeridas(texto, ya) {
  const out = [];
  for (const f of frases(texto)) {
    if (f.length < 45 || f.length > 150 || !/^[\p{Lu}«"¿¡—]/u.test(f) || /\d{3,}/.test(f) || /^(cap[ií]tulo|parte|libro)\b/i.test(f)) continue;
    let s = 0; if (TEMAS.test(f)) s += 2; if (/\b(es|son|fue|era|será|está)\b/i.test(f)) s += 1; if (/[,;]/.test(f)) s += 1; if (f.length < 110) s += 1; if (/^[«"—]/.test(f)) s -= 1;
    if (s >= 4 && !ya.has(norm(f).slice(0, 80))) out.push([s, f]);
  }
  return out.sort((a, z) => z[0] - a[0]).slice(0, 3).map(x => x[1]);
}

/* ---------- el lector aprende tu luz y tu letra ---------- */
const KA = 'bv-aprende22', noche = () => { const h = new Date().getHours(); return h >= 20 || h < 6; };
const lee = () => { try { return JSON.parse(localStorage.getItem(KA)) || { d: [], n: [] }; } catch { return { d: [], n: [] }; } };
export function aprende(prefs, root) {
  if (prefs.aprende === false || prefs.perfAuto) return null;
  const m = lee()[noche() ? 'n' : 'd']; if (m.length < 4) return null;
  const cuenta = {}; m.forEach(x => cuenta[x.th] = (cuenta[x.th] || 0) + 1);
  const [th, c] = Object.entries(cuenta).sort((a, z) => z[1] - a[1])[0]; if (c / m.length < .6) return null;
  const mm = m.filter(x => x.th === th), fsz = mm.map(x => x.fsz).sort((a, z) => a - z)[Math.floor(mm.length / 2)], dim = mm.map(x => x.dim || 0).sort((a, z) => a - z)[Math.floor(mm.length / 2)];
  if (root.dataset.theme === th && Math.abs((prefs.fsz || 110) - fsz) < 6 && Math.abs((prefs.dim || 0) - dim) < .06) return null;
  const antes = { th: root.dataset.theme, fsz: prefs.fsz, dim: prefs.dim };
  root.dataset.theme = th; prefs.theme = th; prefs.fsz = fsz; prefs.dim = dim;
  return antes;
}
export function registra(prefs, root, fsz) {
  try { const d = lee(), k = noche() ? 'n' : 'd'; d[k].push({ th: root.dataset.theme, fsz, dim: prefs.dim || 0 }); d[k] = d[k].slice(-14); localStorage.setItem(KA, JSON.stringify(d)); } catch { }
}

export function iniciar22({ root, b, rendition, prefs, setPref, antes }) {
  const wr = () => $('.vwrap', root);
  let tarj = null; const quita = () => { tarj?.remove(); tarj = null; };
  // un nombre seleccionado → tarjeta con quién es
  rendition.on('selected', (_c, contents) => {
    try {
      const t = (contents.window.getSelection().toString() || '').trim(), p = personajeDe(b, t); if (!p) return;
      quita(); tarj = document.createElement('div'); tarj.className = 'q22';
      tarj.innerHTML = `<b>${esc(p.n)}</b><div>${esc(p.d || 'Sin descripción todavía.')}</div><small>Aparece desde el ${p.pct ?? 0} % del libro</small>`;
      tarj.onclick = () => quita(); wr().appendChild(tarj); setTimeout(quita, 7000);
    } catch { }
  });
  // al terminar un capítulo: frases para guardar
  let ult = null, orden = new Map(); const hechos = new Set(); let pill = null;
  const quitaPill = () => { pill?.remove(); pill = null; };
  rendition.on('relocated', async loc => {
    try {
      if (prefs.sugiere === false) return; const h = (loc?.start?.href || '').split('#')[0]; if (!h) return;
      if (ult && h !== ult && !hechos.has(ult)) {
        const prev = ult; hechos.add(prev); quitaPill();
        const caps = await db.get('idx', b.id), item = (caps?.items || []).find(i => i.h && (i.h === prev || i.h.endsWith(prev) || prev.endsWith(i.h)));
        const ya = new Set(S.notes.filter(n => n.bookId === b.id).map(n => norm(n.text).slice(0, 80)));
        const l = item ? sugeridas(item.x, ya) : [];
        if (l.length) {
          pill = document.createElement('button'); pill.className = 'sug22'; pill.textContent = `✦ ${l.length} ${l.length > 1 ? 'frases' : 'frase'} para guardar`;
          pill.onclick = () => { quitaPill(); abre(l); }; wr().appendChild(pill); setTimeout(quitaPill, 12000);
        }
      }
      ult = h;
    } catch { }
  });
  function abre(l) {
    const o = openSheet(`<h3>Del capítulo que acabas de terminar</h3><div class="sub">Frases que parecen memorables. Guarda las que quieras.</div><div id="sg22" style="display:grid;gap:10px;margin:12px 0"></div>`);
    $('#sg22', o).innerHTML = l.map((f, i) => `<div class="rw" style="display:flex;gap:10px;align-items:center"><div style="flex:1;font-style:italic;line-height:1.5">«${esc(f)}»</div><button class="btn ghost" data-i="${i}">Guardar</button></div>`).join('');
    $$('[data-i]', o).forEach(x => x.onclick = async () => {
      x.disabled = true; x.textContent = '✓ Guardada';
      await saveNote({ bookId: b.id, title: `${b.t} · ${b.a}`, text: l[+x.dataset.i].slice(0, 600), color: 'amarillo', createdAt: Date.now(), origen: 'sugerida' });
    });
  }
  if (antes) {
    const t = document.createElement('div'); t.className = 'q22 ap22'; t.innerHTML = `<div>Ajusté el lector como lo sueles dejar a esta hora.</div><button class="btn ghost" id="dh22">Deshacer</button>`;
    wr().appendChild(t); setTimeout(() => t.remove(), 6000);
    t.querySelector('#dh22').onclick = () => {
      t.remove(); prefs.theme = antes.th; prefs.fsz = antes.fsz; prefs.dim = antes.dim; root.dataset.theme = antes.th;
      setPref('theme', antes.th); setPref('fsz', antes.fsz); setPref('dim', antes.dim); setPref('aprende', false); prefs.aprende = false;
      toast('Listo. Dejé de aprender; lo reactivas en Comodidad.'); try { rendition.themes.select(antes.th); rendition.themes.fontSize((antes.fsz || 110) + '%'); } catch { }
    };
  }
  return { resumen: () => resumenHasta(b), destroy: () => { quita(); quitaPill(); } };
}

/* ---------- dónde aparece cada personaje ---------- */
export async function aparicionesSheet(b) {
  const caps = await capitulos(b), lista = delLibro(b).slice(0, 40);
  if (!caps.length || !lista.length) return toast('Aún no hay texto o personajes para mostrar');
  const N = 12, tot = caps.reduce((a, c) => a + c.x.length, 0), cortes = Array.from({ length: N }, () => ''), pr = (b.progress || 0) * 100 + 1;
  let ac = 0; caps.forEach(c => { const k = Math.min(N - 1, Math.floor(ac / tot * N)); cortes[k] += ' ' + c.x; ac += c.x.length; });
  const norms = cortes.map(c => norm(c));
  const filas = lista.filter(p => (p.pct ?? 0) <= pr).map(p => {
    const k = norm(p.n), ks = [k, ...(k.includes(' ') ? [k.split(' ')[0], k.split(' ').pop()].filter(x => x.length > 3) : [])];
    return { n: p.n, v: norms.map(t => ks.some(x => t.includes(x)) ? 1 : 0) };
  }).filter(f => f.v.some(Boolean)).sort((a, z) => z.v.reduce((s, x) => s + x, 0) - a.v.reduce((s, x) => s + x, 0)).slice(0, 8);
  const COLS = ['#8E2F3A', '#2F5D8E', '#3A7D5C', '#B07A2A', '#6B3E8E', '#2C3E50', '#A8472B', '#33505C'], aqui = Math.floor((b.progress || 0) * N);
  openSheet(`<h3>Dónde aparece cada uno</h3><div class="sub">${esc(b.t)} · el libro en 12 partes. Lo que aún no has leído no se muestra.</div>
    <div style="display:grid;gap:8px;margin:14px 0">${filas.map((f, i) => `<div style="display:flex;gap:8px;align-items:center"><span style="width:84px;font-size:12px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(f.n)}</span><div style="flex:1;display:grid;grid-template-columns:repeat(${N},1fr);gap:2px">${f.v.map((x, j) => `<i style="height:16px;border-radius:3px;background:${x && j <= aqui ? COLS[i % 8] : 'rgba(127,127,127,.22)'};${j === aqui ? 'outline:1.5px solid currentColor;outline-offset:1px' : ''}"></i>`).join('')}</div></div>`).join('') || '<div class="small">Todavía no hay personajes leídos.</div>'}</div>
    <div class="small" style="opacity:.7">El marco muestra dónde vas.</div>`);
}
