// Tanda 17 (parte C): marcapáginas, cuadernillo de frases en PDF, copia semanal en el teléfono y reloj de mesa mientras se carga.
import * as db from './db.js';
import { S, byId, coverUrl, today } from './state.js';
import { P } from './prefs.js';
import { $, esc, toast, openSheet, closeSheet } from './ui.js';
import { shareImage } from './share.js';
import { A, blobToB64 } from './native.js';
import { construirCopia, importJSON } from './backup.js';

/* ---------- Marcapáginas ---------- */
const aBlob = c => new Promise(r => c.toBlob(r, 'image/png'));
const carga = u => new Promise(r => { const i = new Image(); i.onload = () => r(i); i.onerror = () => r(null); i.src = u; });
function lineas(x, t, w) { const out = []; let l = ''; for (const p of String(t).split(/\s+/)) { const k = l ? l + ' ' + p : p; if (x.measureText(k).width > w && l) { out.push(l); l = p; } else l = k; } if (l) out.push(l); return out; }
export async function marcapaginas(b) {
  await document.fonts?.ready;
  const W = 420, H = 1260, c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d');
  const base = /^#[0-9a-f]{6}$/i.test(b.c1 || '') ? b.c1 : '#2b3a42', g = x.createLinearGradient(0, 0, 0, H); g.addColorStop(0, base); g.addColorStop(1, '#10181B'); x.fillStyle = g; x.fillRect(0, 0, W, H);
  const u = coverUrl(b), im = u && await carga(u); if (im) { const w = 250, h = w * im.height / im.width; x.drawImage(im, (W - w) / 2, 70, w, Math.min(h, 380)); }
  x.fillStyle = '#fff'; x.textAlign = 'center'; x.font = '400 40px "Young Serif",Georgia,serif';
  let y = 540; for (const l of lineas(x, b.t, W - 80).slice(0, 4)) { x.fillText(l, W / 2, y); y += 50; }
  x.font = '400 24px system-ui,sans-serif'; x.fillStyle = 'rgba(255,255,255,.8)'; x.fillText(b.a || '', W / 2, y + 10);
  const f = S.notes.filter(n => n.bookId === b.id && (n.text || '').length > 15).sort((p, q) => (q.comment ? 1 : 0) - (p.comment ? 1 : 0))[0];
  if (f) { x.font = 'italic 27px Georgia,serif'; x.fillStyle = '#fff'; y += 80; for (const l of lineas(x, '«' + f.text.slice(0, 170) + '»', W - 90).slice(0, 9)) { x.fillText(l, W / 2, y); y += 38; } }
  x.fillStyle = 'rgba(255,255,255,.6)'; x.font = '400 20px system-ui,sans-serif'; x.fillText('Mi Biblioteca Viva', W / 2, H - 40);
  await shareImage(await aBlob(c), `marcapaginas-${b.t.slice(0, 20)}.png`, b.t);
}

/* ---------- Cuadernillo de frases en PDF (escrito a mano: Helvetica, sin imágenes) ---------- */
const MAPA = { '—': '\x97', '–': '\x96', '“': '\x93', '”': '\x94', '‘': '\x91', '’': '\x92', '…': '\x85', '•': '\x95' };
const lat = s => String(s).replace(/[^\x00-\xff]/g, ch => MAPA[ch] || '?').replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g, ' ');
const esc2 = s => lat(s).replace(/([\\()])/g, '\\$1');
function armarPdf(paginas) {
  const objs = []; const add = s => objs.push(s) && objs.length;
  add('<< /Type /Catalog /Pages 2 0 R >>'); add(''); add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>'); add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Oblique /Encoding /WinAnsiEncoding >>'); add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>');
  const ids = [];
  for (const pg of paginas) {
    const cont = pg.map(t => `BT /${t.f} ${t.s} Tf ${t.x} ${t.y} Td (${esc2(t.t)}) Tj ET`).join('\n');
    const cid = add(`<< /Length ${cont.length} >>\nstream\n${cont}\nendstream`);
    ids.push(add(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 420 595] /Resources << /Font << /F1 3 0 R /F2 4 0 R /F3 5 0 R >> >> /Contents ${cid} 0 R >>`));
  }
  objs[1] = `<< /Type /Pages /Kids [${ids.map(i => i + ' 0 R').join(' ')}] /Count ${ids.length} >>`;
  let out = '%PDF-1.4\n', offs = []; objs.forEach((o, i) => { offs.push(out.length); out += `${i + 1} 0 obj\n${o}\nendobj\n`; });
  const xr = out.length; out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n${offs.map(o => String(o).padStart(10, '0') + ' 00000 n \n').join('')}trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xr}\n%%EOF`;
  return Uint8Array.from(out, ch => ch.charCodeAt(0) & 255);
}
const ancho = (t, s) => t.length * s * .5;
function parte(t, s, max) { const out = []; let l = ''; for (const p of lat(t).split(/\s+/)) { const k = l ? l + ' ' + p : p; if (ancho(k, s) > max && l) { out.push(l); l = p; } else l = k; } if (l) out.push(l); return out; }
export async function cuadernillo(b) {
  const fr = S.notes.filter(n => n.bookId === b.id).sort((a, c) => (a.createdAt || 0) - (c.createdAt || 0)); if (!fr.length) return toast('Este libro aún no tiene frases');
  const pags = [[{ f: 'F3', s: 26, x: 40, y: 430, t: b.t.slice(0, 40) }, { f: 'F1', s: 14, x: 40, y: 400, t: b.a || '' }, { f: 'F2', s: 11, x: 40, y: 60, t: `Mis frases · ${fr.length} · Mi Biblioteca Viva` }]];
  let cur = [], y = 540;
  for (const n of fr) {
    const bloque = parte('«' + n.text + '»', 12, 340), com = n.comment ? parte('Mi nota: ' + n.comment, 10, 340) : [], alto = bloque.length * 17 + com.length * 14 + 30;
    if (y - alto < 50) { pags.push(cur); cur = []; y = 540; }
    bloque.forEach(l => { cur.push({ f: 'F2', s: 12, x: 40, y, t: l }); y -= 17; });
    com.forEach(l => { cur.push({ f: 'F1', s: 10, x: 40, y, t: l }); y -= 14; }); y -= 16;
  }
  if (cur.length) pags.push(cur);
  const bytes = armarPdf(pags), nombre = `frases-${b.t.slice(0, 24).replace(/[^\w]+/g, '-')}.pdf`, blob = new Blob([bytes], { type: 'application/pdf' });
  if (A?.guardarArchivo) { A.guardarArchivo(nombre, 'application/pdf', await blobToB64(blob)); return; }
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = nombre; document.body.appendChild(a); a.click(); a.remove(); toast('PDF guardado en tus descargas');
}

/* ---------- Copia semanal en el teléfono ---------- */
export const copiasLocales = async () => (await db.get('meta', 'copias'))?.v || [];
export async function copiaSemanal() {
  if (P.copiaSem === false || !S.books.length) return;
  const l = await copiasLocales(); if (l[0] && Date.now() - l[0].at < 7 * 864e5) return;
  const json = JSON.stringify(construirCopia()); let ok = false; try { const r = JSON.parse(json); ok = r.app === 'biblioteca-viva' && r.books.length === S.books.length && r.notes.length === S.notes.length; } catch { }
  l.unshift({ at: Date.now(), n: S.books.length, nt: S.notes.length, ok, json }); await db.put('meta', { key: 'copias', v: l.slice(0, 4) });
}
export async function abrirCopias() {
  const l = await copiasLocales();
  const o = openSheet(`<h3>Copias en este teléfono</h3><div class="sub">Se guarda una por semana (las últimas cuatro). «Recuperar» trae de vuelta lo que falte o se haya perdido; no borra lo que tienes ahora.</div><div style="display:grid;gap:8px;margin-top:12px">${l.length ? l.map((c, i) => `<div class="rowi" style="display:flex;justify-content:space-between;align-items:center;gap:8px;background:var(--surface2,rgba(127,127,127,.12));border-radius:12px;padding:9px 12px"><span>${new Date(c.at).toLocaleDateString('es-CL', { day: 'numeric', month: 'long' })} · ${c.n} libros${c.ok ? ' · verificada ✓' : ''}</span><button class="btn ghost" data-r="${i}">Recuperar</button></div>`).join('') : '<div class="sub">Aún no hay copias: se hace la primera esta semana.</div>'}</div><div class="row" style="margin-top:14px"><button class="btn" data-x>Listo</button></div>`);
  o.querySelectorAll('[data-r]').forEach(b => b.onclick = async () => { try { const r = await importJSON(new File([l[+b.dataset.r].json], 'copia.json', { type: 'application/json' })); closeSheet(); toast(`Recuperé ${r.books} libros y ${r.notes} frases`); } catch { toast('No pude leer esa copia'); } });
}

/* ---------- Reloj de mesa mientras se carga ---------- */
let ultimo = Date.now(), reloj = null;
export function iniciarCarga() {
  ['pointerdown', 'keydown', 'touchstart'].forEach(e => addEventListener(e, () => { ultimo = Date.now(); if (reloj) cierra(); }, true));
  const frases = () => S.notes.filter(n => (n.text || '').length > 20);
  const cierra = () => { clearInterval(reloj._t); reloj.remove(); reloj = null; };
  setInterval(async () => {
    if (!P.carga || reloj || document.visibilityState !== 'visible' || Date.now() - ultimo < 120000 || document.getElementById('reader')) return;
    const h = new Date().getHours(); if (h > 6 && h < 20) return;
    let bt; try { bt = await navigator.getBattery?.(); } catch { } if (!bt || !bt.charging) return;
    const f = frases(), q = f.length ? f[Math.floor(Math.random() * f.length)] : null, cur = S.books.find(b => b.s === 'leyendo');
    reloj = document.createElement('div'); reloj.style.cssText = 'position:fixed;inset:0;z-index:99998;background:#05090a;color:#9fb0ac;display:grid;place-items:center;text-align:center;padding:30px;opacity:.92';
    const pinta = () => { const d = new Date(); reloj.innerHTML = `<div><div style="font:400 72px var(--f-display);color:#cfd9d6;letter-spacing:.04em">${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}</div>${q ? `<div style="font:italic 17px/1.5 Georgia,serif;margin:18px auto;max-width:420px">«${esc(q.text.slice(0, 200))}»</div>` : ''}<div style="font-size:12px;opacity:.6">🔋 Cargando${cur ? ' · leyendo ' + esc(cur.t) : ''} · toca para salir</div></div>`; };
    pinta(); reloj._t = setInterval(pinta, 20000); document.body.appendChild(reloj);
  }, 15000);
}
