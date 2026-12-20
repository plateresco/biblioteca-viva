// Notas al margen: una marca pequeña junto a cada pasaje con nota o pregunta, visible sin abrir ningún menú.
import { S, onChange } from './state.js';
import { esc } from './ui.js';

export function iniciarMargen({ root, rendition, book, b }) {
  const wr = () => root.querySelector('.vwrap'); let run = 0, capa = null;
  const prefs = () => { try { return JSON.parse(localStorage.getItem('bv-rprefs') || '{}'); } catch { return {}; } };
  const limpia = () => { capa?.remove(); capa = null; root.querySelector('.mg20pop')?.remove(); };
  async function pinta() {
    const my = ++run; const w = wr(); if (!w) return;
    if (prefs().margen === false) return limpia();
    const notas = S.notes.filter(n => n.bookId === b.id && n.cfi && n.comment);
    if (!notas.length) return limpia();
    const box = w.getBoundingClientRect(), marcas = [];
    for (const n of notas.slice(0, 60)) {
      try {
        let r = null, fe = null;
        for (const c of rendition.getContents()) { try { const rr = c.range(n.cfi); if (rr && rr.startContainer) { r = rr; fe = c.window.frameElement; break; } } catch { } }
        if (!r || !fe) continue;
        const rc = (r.getClientRects()[0] || r.getBoundingClientRect()), f = fe.getBoundingClientRect();
        const x = f.left + rc.left, y = f.top + rc.top + rc.height / 2;
        if (x < box.left - 2 || x > box.right + 2 || y < box.top || y > box.bottom) continue;      // no está en la página que ves
        marcas.push({ n, y: y - box.top });
      } catch (e) { }
    }
    if (my !== run) return; limpia(); if (!marcas.length) return;
    capa = document.createElement('div'); capa.className = 'mg20'; capa.setAttribute('aria-hidden', 'false');
    // evita que dos marcas se encimen
    marcas.sort((a, z) => a.y - z.y); let ult = -99; for (const m of marcas) { if (m.y - ult < 26) m.y = ult + 26; ult = m.y; }
    capa.innerHTML = marcas.map((m, i) => `<button class="mg20b" data-i="${i}" style="top:${Math.round(m.y - 11)}px" aria-label="Ver la nota de este pasaje">${String(m.n.comment || '').startsWith('❓') ? '?' : '✎'}</button>`).join('');
    capa.onclick = e => {
      const bt = e.target.closest('[data-i]'); if (!bt) return; e.stopPropagation();
      const m = marcas[+bt.dataset.i], ya = root.querySelector('.mg20pop'); ya?.remove(); if (ya && ya.dataset.i === bt.dataset.i) return;
      const p = document.createElement('div'); p.className = 'mg20pop'; p.dataset.i = bt.dataset.i; p.style.top = Math.max(8, m.y - 30) + 'px';
      p.innerHTML = `<div class="small" style="opacity:.7;font-style:italic">«${esc((m.n.text || '').slice(0, 90))}${(m.n.text || '').length > 90 ? '…' : ''}»</div><div>${esc(m.n.comment)}</div>`;
      p.onclick = ev => { ev.stopPropagation(); p.remove(); };
      w.appendChild(p);
    };
    w.appendChild(capa);
  }
  const tarde = () => { clearTimeout(tarde.t); tarde.t = setTimeout(pinta, 350); };
  rendition.on('relocated', tarde); rendition.on('rendered', tarde); onChange(tarde);
  addEventListener('resize', tarde); tarde();
}
