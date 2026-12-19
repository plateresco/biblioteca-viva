// Tanda 18 (Hoy y Cifras): descanso automático, frase de Cifras y sugerencia de recordatorio.
import { S, today, saveMeta } from './state.js';
import { P, setPref } from './prefs.js';
import { $, toast } from './ui.js';
import { iso, readDays, graciasLista, graciasQuedan, hourHistogram, streak } from './metrics.js';
import { syncNativeReminder } from './reminder.js';
import { MES } from './state.js';

const lunes = d => { const x = new Date(d); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return iso(x); };

/* Si ayer no leíste y tu racha iba viva, se usa solo el día de descanso de la semana (una vez por semana, dentro de las gracias del mes). */
export async function descansoAuto() {
  const ayer = new Date(); ayer.setDate(ayer.getDate() - 1); const f = iso(ayer);
  const dias = readDays(); if (dias.has(f) || dias.has(today())) return null;
  const g = graciasLista(); if (g.includes(f)) return null;
  const antes = new Date(ayer); antes.setDate(antes.getDate() - 1); if (!dias.has(iso(antes)) && !g.includes(iso(antes))) return null;
  const sem = lunes(ayer); if (g.some(x => lunes(new Date(x + 'T00:00:00')) === sem)) return null;
  if (graciasQuedan(f) < 1) return null;
  g.push(f); (S.meta.descAuto = S.meta.descAuto || []).push(f); await saveMeta();
  return f;
}
export const mensajeDescanso = () => {
  const f = (S.meta.descAuto || []).slice(-1)[0], ayer = new Date(); ayer.setDate(ayer.getDate() - 1);
  if (f !== iso(ayer)) return '';
  return `<div class="card hc desc18"><span class="ic18">🌿</span><div style="min-width:0;flex:1"><h3>Día de descanso</h3><div class="sub">Ayer no leíste y está bien: tu racha de ${streak()} ${streak() === 1 ? 'día sigue' : 'días sigue'}.</div></div></div>`;
};

/* Frase de Cifras: compara este mes con el anterior. */
export function fraseCifras() {
  const ahora = new Date(), m = iso(ahora).slice(0, 7), ant = new Date(ahora.getFullYear(), ahora.getMonth() - 1, 1), ma = iso(ant).slice(0, 7);
  const sum = p => S.log.filter(l => l.date.startsWith(p)).reduce((a, l) => a + (l.secs || 0), 0);
  const pag = p => S.log.filter(l => l.date.startsWith(p)).reduce((a, l) => a + (l.pages || 0), 0);
  const a = sum(m), b = sum(ma), pa = pag(m), pb = pag(ma);
  const h = hourHistogram(), mx = Math.max(...h), best = mx ? h.indexOf(mx) : -1;
  let t;
  if (!a && !pa) t = 'Este mes todavía no has leído. Cuando lo hagas, aquí verás cómo vas.';
  else if (b && a) { const d = Math.round((a - b) / 60); t = Math.abs(d) < 5 ? 'Este mes llevas casi el mismo tiempo de lectura que el anterior.' : d > 0 ? `Este mes llevas <b>${d >= 60 ? Math.round(d / 6) / 10 + ' h' : d + ' min'} más</b> de lectura que el mes pasado.` : `Este mes llevas <b>${-d >= 60 ? Math.round(-d / 6) / 10 + ' h' : -d + ' min'} menos</b> que el mes pasado, y aún queda mes.`; }
  else if (pb && pa) { const d = pa - pb; t = d >= 0 ? `Este mes llevas <b>${d} páginas más</b> que el mes pasado.` : `Este mes llevas <b>${-d} páginas menos</b> que el mes pasado, y aún queda mes.`; }
  else t = `En ${MES[ahora.getMonth()]} llevas <b>${pa} páginas</b>.`;
  const cuando = best < 0 ? '' : `<div class="sub" style="margin-top:4px">Tu mejor momento: ${best >= 20 || best < 5 ? 'la noche' : best < 12 ? 'la mañana' : 'la tarde'}, hacia las ${String(best).padStart(2, '0')}:00.</div>`;
  return `<div class="card frase18"><div class="fr18">${t}</div>${cuando}</div>`;
}

/* Recordatorio a tu hora real. */
export function sugerenciaHora() {
  if (S.meta.sugHora && Date.now() - S.meta.sugHora < 30 * 864e5) return '';
  const h = hourHistogram(), tot = h.reduce((a, x) => a + x, 0); if (tot < 3 * 3600) return '';
  const mx = Math.max(...h), best = h.indexOf(mx), [ph, pm] = P.reminder.time.split(':').map(Number);
  if (P.reminder.on && Math.abs(ph * 60 + pm - (best * 60 + 15)) < 60) return '';
  const hh = String(best).padStart(2, '0'), antes = best * 60 + 5, t = `${String(Math.floor(antes / 60)).padStart(2, '0')}:${String(antes % 60).padStart(2, '0')}`;
  return `<div class="card hc sug18"><div style="min-width:0;flex:1"><h3>Sueles leer hacia las ${hh}:00</h3><div class="sub">¿Te aviso a las ${t}?</div></div><div class="row" style="gap:6px"><button class="btn" data-s18="si" data-t="${t}">Sí, avísame</button><button class="chip" data-s18="no">No</button></div></div>`;
}
export function enlazaHoy18(v, redibuja) {
  v.querySelectorAll('[data-s18]').forEach(b => b.onclick = async () => {
    if (b.dataset.s18 === 'si') { setPref('reminder', { ...P.reminder, on: true, time: b.dataset.t }); syncNativeReminder(); toast('Listo: te aviso a las ' + b.dataset.t); }
    S.meta.sugHora = Date.now(); await saveMeta(); redibuja();
  });
}
