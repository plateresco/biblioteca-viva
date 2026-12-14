// Dos ayudas para moverse: el título grande se vuelve una barra al bajar, y una manija permite saltar por el estante.
import { byId } from './state.js';
import { P } from './prefs.js';

export function iniciarNavegar() {
  const pantalla = () => document.querySelector('.screen');
  let mini = null, riel = null, burbuja = null, tOculta = 0, arrastra = false;
  const vistaActiva = () => document.querySelector('.view:not([hidden])');

  function monta() {
    const s = pantalla(); if (!s || (mini && s.contains(mini))) return !!s;
    mini = document.createElement('div'); mini.className = 'mini'; mini.setAttribute('aria-hidden', 'true');
    riel = document.createElement('div'); riel.className = 'riel'; riel.innerHTML = '<i></i>'; riel.setAttribute('aria-hidden', 'true');
    burbuja = document.createElement('div'); burbuja.className = 'burbuja';
    s.append(mini, riel, burbuja);
    riel.addEventListener('pointerdown', e => { arrastra = true; try { riel.setPointerCapture(e.pointerId); } catch { } riel.classList.add('on', 'drag'); burbuja.classList.add('on'); mueve(e); e.preventDefault(); });
    riel.addEventListener('pointermove', e => { if (arrastra) mueve(e); });
    ['pointerup', 'pointercancel'].forEach(t => riel.addEventListener(t, () => { arrastra = false; riel.classList.remove('drag'); burbuja.classList.remove('on'); escondeLuego(); }));
    return true;
  }
  const escondeLuego = () => { clearTimeout(tOculta); tOculta = setTimeout(() => { if (!arrastra) riel?.classList.remove('on'); }, 1500); };

  function mueve(e) {
    const v = vistaActiva(); if (!v) return;
    const r = riel.getBoundingClientRect(), p = Math.max(0, Math.min(1, (e.clientY - r.top) / r.height));
    v.scrollTop = p * (v.scrollHeight - v.clientHeight); pinta(v);
  }
  // el primer libro que se ve a un tercio de la pantalla (búsqueda binaria: los libros van de arriba abajo)
  function libroVisible(v) {
    const l = v.querySelectorAll('.spine, .btile, .lrow'); if (!l.length) return null;
    const meta = v.getBoundingClientRect().top + v.clientHeight * .3; let a = 0, b = l.length - 1;
    while (a < b) { const m = (a + b) >> 1; if (l[m].getBoundingClientRect().bottom < meta) a = m + 1; else b = m; }
    return byId(+l[a].dataset.id);
  }
  function pinta(v) {
    const max = v.scrollHeight - v.clientHeight, p = max > 0 ? v.scrollTop / max : 0, i = riel.firstChild, h = riel.clientHeight - i.offsetHeight;
    i.style.transform = `translateY(${p * h}px)`;
    if (!arrastra) return;
    const b = libroVisible(v); if (!b) return;
    const texto = P.sort === 'autor' ? (b.a || '') : (b.t || '');
    burbuja.textContent = texto.length > 22 ? texto.slice(0, 21) + '…' : texto;
    burbuja.style.top = (riel.offsetTop + p * h) + 'px';
  }
  function actualiza(v) {
    if (!monta() || !v) return;
    const h = v.querySelector('.apphead h2'), baja = !!h && v.scrollTop > 76;
    mini.classList.toggle('on', baja); if (baja && mini.textContent !== h.textContent) mini.textContent = h.textContent;
    const largo = v.id === 'v-lib' && v.scrollHeight > v.clientHeight * 3;
    riel.hidden = !largo;
    if (largo) { pinta(v); if (v.scrollTop > 40) { riel.classList.add('on'); escondeLuego(); } }
  }
  document.addEventListener('scroll', e => { const v = e.target; if (v.classList && v.classList.contains('view')) actualiza(v); }, { capture: true, passive: true });
  // al cambiar de pestaña o entrar a una página, la barra se revisa de nuevo
  document.addEventListener('click', () => setTimeout(() => actualiza(vistaActiva()), 450), true);
}
