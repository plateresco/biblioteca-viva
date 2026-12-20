// Tanda 18 (sistema): errores amables, aviso de conexión, insignias en las pestañas y estado de la copia.
import { S } from './state.js';
import { P } from './prefs.js';
import { $, $$, toast, toastAccion } from './ui.js';
import { reminderDue } from './reminder.js';
import { copiasLocales } from './tanda17c.js';
import { onChange } from './state.js';

let ultimoError = 0;
const amable = () => { if (Date.now() - ultimoError < 20000) return; ultimoError = Date.now(); toastAccion('Algo no salió bien. Tus libros y notas están a salvo.', 'Reintentar', () => location.reload()); };
export function iniciarAjustes18() {
  addEventListener('error', e => { if (e.message && /ResizeObserver|Script error/i.test(e.message)) return; amable(); });
  addEventListener('unhandledrejection', e => { const m = String(e.reason?.message || e.reason || ''); if (/AbortError|NetworkError|Failed to fetch|Load failed/i.test(m)) return; amable(); });
  addEventListener('offline', () => toast('Sin conexión: tus lecturas se guardan igual y se suben después'));
  addEventListener('online', () => toast('Volvió la conexión'));
  document.addEventListener('click', e => { if (e.target.closest('.tab')) setTimeout(pintaInsignias, 300); });
  const p = () => requestAnimationFrame(pintaInsignias); onChange(p); p(); setInterval(pintaInsignias, 60000);
}

/* Punto o número en las pestañas: lo nuevo desde la última visita. */
export function pintaInsignias() {
  const tab = k => $(`.tab[data-t="${k}"]`); if (!tab('hoy')) return;
  const pon = (k, txt) => { const t = tab(k); if (!t) return; t.querySelector('.bd18')?.remove(); if (!txt) return; const i = document.createElement('i'); i.className = 'bd18' + (txt === '•' ? ' dt' : ''); i.textContent = txt === '•' ? '' : txt; i.setAttribute('aria-hidden', 'true'); t.appendChild(i); };
  let vistas = +(localStorage.getItem('bv-fr-vistas') || -1), n = S.notes.length;
  if (vistas < 0) { localStorage.setItem('bv-fr-vistas', String(n)); vistas = n; }
  if (S.ui.tab === 'fr') { localStorage.setItem('bv-fr-vistas', String(n)); vistas = n; }
  pon('fr', n > vistas ? String(Math.min(99, n - vistas)) : '');
  pon('hoy', reminderDue() ? '•' : '');
  const hoy = new Date().toISOString().slice(0, 10);
  pon('lib', S.books.some(b => b.loan && b.loan.due && b.loan.due < hoy) ? '•' : '');
}

export async function estadoCopia18(b) {
  const l = await copiasLocales(), u = l[0]?.at;
  const dias = u ? Math.floor((Date.now() - u) / 864e5) : null;
  const txt = (dias === null ? 'Aún no hay copia en este teléfono.' : dias === 0 ? 'Última copia: hoy.' : `Última copia: hace ${dias} ${dias === 1 ? 'día' : 'días'}.`) + (l[0]?.ok ? ' Verificada: se pudo abrir completa.' : '');
  const bien = dias !== null && dias <= 10;
  b.insertAdjacentHTML('afterbegin', `<div class="sc ${bien ? 'okk' : 'warnn'}"><div class="ico">${bien ? '✓' : '!'}</div><div><b>${bien ? 'Todo está respaldado' : 'Conviene hacer una copia'}</b><span>${txt} ${S.books.length} libros · ${S.notes.length} frases.</span></div></div>`);
}
