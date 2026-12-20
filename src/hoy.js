import { iniciarTirar } from './tanda13.js';
import { anotarPaginas } from './tanda12.js';
import { forma } from './formas.js';
import { pl } from './plural.js';
import { S, ST, byId, coverUrl, addPages, addTime, saveBook, setStatus, today, MES } from './state.js';
import { P, setPref } from './prefs.js';
import { $, $$, esc, ic, toast, reduce, ilustVacia, openSheet, closeSheet, viajar } from './ui.js';
import { pagesToday, streak, weekDots, leftText, pace, minutesToday, fmtDur, lastReadOf, daysSince, usarGracia, graciasQuedan } from './metrics.js';
import { reminderDue } from './reminder.js';
import { sugerencias, FILTROS } from './sugerir.js';
import { visible } from './bloqueo.js';
import { planes, calculo } from './plan.js';
import { unAnioAtras } from './recuerdos.js';
import { abrirFoco, enCurso, sesiones } from './foco.js';
import { RETOS, retosActivos, cfgReto } from './retos.js';
import { acentoLibro } from './diseno.js';
import { extrasHoy } from './hoy16.js';
import { descansoAuto, mensajeDescanso, sugerenciaHora, enlazaHoy18 } from './hoy18.js';
import { hoy20, enlazaHoy20 } from './tanda20.js';
import { hoyBiblio, enlazaHoyBiblio } from './biblio22.js';
import { hoy22, enlazaHoy22 } from './hoy22.js';

// Sesión de lectura manual (para libros de papel o audiolibros; con EPUB el lector mide el tiempo solo)
const sess = { running: false, sec: 0, pages: 0, bookId: null, iv: null, show: false };
const fmt = s => String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0');

export function currentBook() {
  const ing = S.books.filter(b => b.s === 'leyendo' && visible(b)).sort((a, b) => (lastReadOf(b.id) || b.st || '').localeCompare(lastReadOf(a.id) || a.st || '')).reverse();
  return ing[0] || S.books.find(b => b.s === 'porleer' && visible(b)) || null;
}
const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];

export const HOY_CARDS = [['cont', 'Seguir leyendo'], ['qlh', '¿Qué leo hoy?'], ['meta', 'Meta de hoy'], ['semana', 'Esta semana'], ['sesion', 'Sesión de lectura'], ['ritmo', 'Ritmo para terminar'], ['plan', 'Plan de lectura'], ['foco', 'Sesión de foco'], ['ago', 'Un año atrás'], ['retos', 'Retos'], ['sig', 'Siguiente lectura'], ['retomar', 'Retomar'], ['frase', 'Frase de tus libros']];
const CLAVES = { 'Seguir leyendo': 'cont', '¿Qué leo hoy?': 'qlh', 'Meta de hoy': 'meta', 'Esta semana': 'semana', 'Sesión de lectura': 'sesion', 'Ritmo para terminar': 'ritmo', 'Plan de lectura': 'plan', 'Sesión de foco': 'foco', 'Un año atrás': 'ago', 'Retos': 'retos', 'Siguiente lectura': 'sig', 'Retomar': 'retomar', 'Frase de tus libros': 'frase' };
// Orden y tarjetas escondidas elegidos en Apariencia.
function ordenarHoy(v) {
  const cards = [...v.querySelectorAll(':scope .card.hc')]; if (!cards.length) return;
  const clave = c => { const t = c.querySelector('h3')?.textContent.trim() || ''; return Object.entries(CLAVES).find(([k]) => t.startsWith(k))?.[1]; };
  const orden = P.hoyOrder || [], hide = P.hoyHide || [], padre = cards[0].parentNode, ancla = cards[cards.length - 1].nextSibling;
  cards.forEach(c => { const k = clave(c); c.hidden = !!k && hide.includes(k); });
  [...cards].sort((a, b) => { const ia = orden.indexOf(clave(a)), ib = orden.indexOf(clave(b)); return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib); }).forEach(c => padre.insertBefore(c, ancla));
}
// Deja a la vista el libro, la meta y la semana; las demás tarjetas quedan bajo «Más de hoy» (se recuerda si lo dejaste abierto).
function plegarHoy(v) {
  const cont = v.querySelector('.hoy'); if (!cont) return;
  const resto = [...cont.children].filter(c => c.classList.contains('card') && !c.hidden && !c.matches('.cont, .metac, .semc, .sessc, .nov16, .meta16, .reg16, .desc18, .pp20, .pre20'));
  if (resto.length < 2) return;
  let abierto = false; try { abierto = localStorage.getItem('bv-hoymas') === '1'; } catch { }
  const nombres = resto.map(c => c.querySelector('h3')?.textContent.trim().replace(/^Ritmo para terminar.*/, 'Ritmo')).filter(Boolean).slice(0, 3).join(' · ');
  const bt = document.createElement('button'), caja = document.createElement('div');
  bt.className = 'hoymas'; bt.innerHTML = `<span><b>Más de hoy</b><small>${esc(nombres)}</small></span>${ic('chevron')}`;
  caja.className = 'hoyresto'; resto.forEach(c => caja.appendChild(c));
  const pon = () => { bt.setAttribute('aria-expanded', String(abierto)); caja.hidden = !abierto; };
  bt.onclick = () => { abierto = !abierto; try { localStorage.setItem('bv-hoymas', abierto ? '1' : '0'); } catch { } pon(); };
  cont.append(bt, caja); pon();
}
export function drawHoy(ctx) {
  const v = $('#v-hoy'), now = new Date(), cur = currentBook(), mins = P.goalUnit === 'min', done = mins ? minutesToday() : pagesToday(), goal = mins ? (P.goalMin || 20) : (P.goalDay || 20), unidad = mins ? 'min' : 'págs.', R = 40, C = 2 * Math.PI * R;
  const retomar = S.books.filter(b => b !== cur && (b.s === 'abandonado' || (b.s === 'leyendo' && (daysSince(lastReadOf(b.id)) ?? 99) >= 7))).slice(0, 3);
  const q = S.notes.length ? S.notes[S.ui.qi % S.notes.length] : null;
  const dots = weekDots(), st = streak();
  const sugs = sugerencias();
  const retosAct = RETOS.filter(r => retosActivos().includes(r.id));
  const planesAct = planes().filter(b => visible(b)).map(b => ({ b, c: calculo(b) })), atras = unAnioAtras();
  if (!sess.bookId || !byId(sess.bookId)) sess.bookId = cur?.id ?? null;
  const cu = cur && coverUrl(cur);
  const sessBooks = S.books.filter(b => b.s === 'leyendo' || b.s === 'porleer');

  const hr = now.getHours(), saludo = hr < 6 ? 'Buenas noches' : hr < 13 ? 'Buenos días' : hr < 20 ? 'Buenas tardes' : 'Buenas noches';
  v.innerHTML = `<div class="apphead"><div><h2>${saludo}</h2><div class="sub">${DIAS[now.getDay()]} ${now.getDate()} de ${['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'][now.getMonth()]}</div></div>
    <div class="row" style="gap:8px;align-items:center">${st > 0 ? `<span class="streak" title="Racha de lectura">${ic('flame')}${st} ${st === 1 ? 'día' : 'días'}</span>` : ''}<button class="iconbtn" id="hsr" aria-label="Buscar">${ic('search')}</button></div></div><div class="pad">
  ${reminderDue() ? `<div class="banner">${ic('bell')}<span>Aún no leíste hoy. ¿Un ratito con ${esc(cur?.t || 'tu libro')}?</span></div>` : ''}
  ${!S.books.length ? `<div class="card onb">${ilustVacia()}<h3>Empecemos tu biblioteca</h3><div class="sub">Tres formas de agregar libros:</div>
    <div class="steps3"><button class="stp" data-a="add"><b>1 · EPUB</b><span>La app toma el título, el autor y la portada.</span></button><button class="stp" data-a="isbn"><b>2 · Libro de papel</b><span>Escanea el ISBN o escríbelo.</span></button><button class="stp" data-a="csv"><b>3 · Lista de otra app</b><span>Importa un archivo CSV de Goodreads.</span></button></div></div>` : `
  <div class="hoy">
   <div class="card hc cont herob">${cur ? `<div class="hero3"><div class="cv3"><span class="rcov big" style="--c1:${cur.c1 || '#555'};--forma:${forma(cur)};${cu ? `--art:url('${cu}')` : ''}">${cu ? '' : `<i>${esc(cur.t)}</i>`}</span></div>
     <div class="hinfo"><h3>Sigue donde ibas</h3><b class="ht">${esc(cur.t)}</b><span class="hsub">${esc(cur.a)}</span>
     <div class="pbar"><i style="width:${Math.round((cur.r || 0) / cur.p * 100)}%"></i></div><span class="hsub">${cur.r ? `Pág. ${cur.r} de ${cur.p} · ` : ''}${esc(leftText(cur))}</span>
     <button class="go" id="goCur">${cur.hasFile ? '▶ Leer ahora' : (sess.running ? 'Sesión en curso' : '▶ Empezar sesión')}</button>${!cur.hasFile ? '<button class="linkb" id="anota">Anotar páginas</button>' : ''}${cur.hasFile ? '<button class="linkb" id="sman">Anotar lectura de papel</button>' : ''}</div></div>` : `<h3>Seguir leyendo</h3><div class="sub">No tienes un libro en curso. Elige uno de tu estantería.</div>`}</div>
   ${S.books.filter(b => (b.s === 'porleer' || b.s === 'leyendo') && visible(b)).length >= 3 ? `<div class="card hc qlhc"><div style="min-width:0;flex:1"><h3>¿Qué leo hoy?</h3><div class="sub">Dos preguntas y te propongo un libro.</div></div><button class="btn" id="qlh">Elegir</button></div>` : ''}
   <div class="card hc metac"><button class="ring5" id="gdb" style="--p:${Math.min(100, Math.round(done / goal * 100))}" aria-label="Meta de hoy: ${done} de ${pl(goal, 'página', 'páginas')}. Tocar para cambiar la meta"><i>${done}</i></button>
     <div style="min-width:0;flex:1"><h3>Meta de hoy</h3><div class="sub">${done} de ${goal} ${unidad}</div><div class="sub" style="margin-top:2px">${done >= goal ? '¡Meta cumplida hoy!' : `Faltan ${goal - done}.`}${!mins && minutesToday() ? ` Hoy: ${fmtDur(minutesToday())}.` : ''}</div></div></div>
   <div class="card hc semc"><div style="min-width:0;flex:1"><h3>Esta semana</h3><div class="sub">${dots.filter(d => d.on || d.gr).length} de ${pl(P.metaSemana || 5, 'día', 'días')} · racha de ${st} ${st === 1 ? 'día' : 'días'}</div>${dots.some(d => d.miss) && graciasQuedan() > 0 ? '<div class="sub" style="margin-top:2px">Toca un día vacío para usar una gracia.</div>' : ''}</div><div class="wdots">${dots.map(d => `<span class="${d.on ? 'on' : ''} ${d.gr ? 'gr' : ''} ${d.miss ? 'miss' : ''} ${d.today ? 'today' : ''}" ${d.miss && graciasQuedan() > 0 ? `data-gr="${d.f}" role="button" tabindex="0" aria-label="Usar un día de gracia"` : ''}><i></i>${d.l}</span>`).join('')}</div></div>
   <div class="card hc sessc" ${(cur && cur.hasFile && !sess.running && !sess.sec && !sess.pages && !sess.show) ? 'hidden' : ''}><h3>Sesión de lectura</h3>
     <select id="sbk" aria-label="Libro de la sesión">${sessBooks.map(b => `<option value="${b.id}" ${b.id === sess.bookId ? 'selected' : ''}>${esc(b.t)}</option>`).join('') || '<option value="">Sin libros</option>'}</select>
     <div class="timer" id="tm">${fmt(sess.sec)}</div>
     <div class="row2"><button class="btn" id="tmGo">${sess.running ? 'Pausar' : (sess.sec ? 'Seguir' : 'Empezar')}</button><button class="btn ghost" id="tmEnd" ${sess.sec || sess.pages ? '' : 'disabled'}>Terminar</button></div>
     <div class="row2" style="margin-top:10px"><span class="sub">Páginas leídas</span><div class="stepper"><button id="pgm" aria-label="Menos">−</button><output id="pgo">${sess.pages}</output><button id="pgp" aria-label="Más">+</button></div></div></div>
   ${cur ? `<div class="card hc"><h3>Ritmo para terminar ${esc(cur.t)}</h3><div class="sub">Te quedan ${Math.max(0, cur.p - (cur.r || 0))} de ${pl(cur.p, 'página', 'páginas')}.</div>
     <div class="ctl2"><span>Quiero terminarlo en</span><input id="rdays" type="range" min="3" max="60" value="21" aria-label="Días"><output id="rdo">21 días</output></div><div id="rout"></div></div>` : ''}
   ${planesAct.length ? `<div class="card hc"><h3>Plan de lectura</h3>${planesAct.map(({ b, c }) => `<div style="margin-top:10px"><div style="display:flex;justify-content:space-between;gap:8px;font-size:13px"><b style="min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(b.t)}</b><span class="sub">${c.tarde ? 'Pasó la fecha' : `${c.ppd} págs. por día`}</span></div><div class="pbar" style="margin-top:5px"><i style="width:${Math.min(100, Math.round(c.hoy / Math.max(1, c.ppd) * 100))}%"></i></div><div class="sub" style="margin-top:3px">${c.hoy >= c.ppd ? 'Cumpliste lo de hoy.' : `Hoy ${c.hoy} de ${c.ppd} · quedan ${c.dias} ${c.dias === 1 ? 'día' : 'días'}`}</div></div>`).join('')}</div>` : ''}
   <div class="card hc"><h3>Sesión de foco</h3><div class="sub">${enCurso() ? 'Hay una sesión en curso.' : (() => { const hoyS = sesiones().filter(x => x.d === today()); return hoyS.length ? `Hoy: ${hoyS.length} ${hoyS.length === 1 ? 'sesión' : 'sesiones'} · ${hoyS.reduce((a, x) => a + x.min, 0)} min` : 'Un tiempo fijo para leer sin distracciones.'; })()}</div><button class="go" id="fo" style="margin-top:10px">${enCurso() ? 'Ver sesión' : 'Empezar una sesión'}</button></div>
   ${atras ? `<div class="card hc"><h3>Un año atrás</h3><div class="resume" style="margin-top:6px"><span class="rcov" style="--c1:${atras.b.c1 || '#555'};--forma:${forma(atras.b)};${coverUrl(atras.b) ? `--art:url('${coverUrl(atras.b)}')` : ''}"></span><div style="min-width:0;flex:1"><b>${atras.tipo === 'fin' ? `Terminabas «${esc(atras.b.t)}»` : `Empezabas «${esc(atras.b.t)}»`}</b><span>${atras.b.rating ? `${atras.b.rating} estrellas · ` : ''}${atras.notas} ${atras.notas === 1 ? 'frase guardada' : 'frases guardadas'}</span></div></div></div>` : ''}
   ${retosAct.length ? `<div class="card hc"><h3>Retos</h3>${retosAct.map(r => { const c = r.cfg ? (cfgReto(r.id) ?? r.def) : null, x = r.calc(c); return `<div style="margin-top:10px"><div style="display:flex;justify-content:space-between;font-size:13px"><b>${r.n}</b><span class="sub">${x.txt}</span></div><div class="pbar" style="margin-top:5px"><i style="width:${Math.min(100, Math.round(x.a / Math.max(1, x.t) * 100))}%"></i></div></div>`; }).join('')}</div>` : ''}
   ${sugs.length ? `<div class="card hc sigc"><h3>Siguiente lectura</h3><div class="sub">Calculado en tu teléfono con lo que ya sabes de tus libros.</div><div class="sgch" id="sgch"></div><div id="sgl"></div></div>` : ''}
   ${retomar.length ? `<div class="card hc"><h3>Retomar</h3>${retomar.map(b => `<div class="resume" data-id="${b.id}"><span class="rcov" style="--c1:${b.c1 || '#555'};--forma:${forma(b)};${coverUrl(b) ? `--art:url('${coverUrl(b)}')` : ''}"></span><div style="min-width:0;flex:1"><b>${esc(b.t)}</b><span>${ST[b.s].n}${lastReadOf(b.id) ? ` · hace ${pl(daysSince(lastReadOf(b.id)), 'día', 'días')}` : ''}</span></div><button class="go" data-r="${b.id}">Abrir</button></div>`).join('')}</div>` : ''}
   ${q ? `<div class="card hc quotec"><h3>Frase de tus libros</h3><q>“${esc(q.text)}”</q><div class="sub">${esc(q.title)}</div></div>` : ''}
  </div>`}</div>`;

  acentoLibro(v, cur);
  $('#hsr', v).onclick = () => import('./palette.js').then(m => m.openPalette());
  $$('.stp', v).forEach(b => b.onclick = () => { const a = b.dataset.a; if (a === 'add') ctx.add(); else if (a === 'isbn') ctx.add('isbn'); else import('./more.js').then(m => { m.openMore('importar'); ctx.go('more'); }); });
  $('#fo', v)?.addEventListener('click', abrirFoco);
  pintarSig(v, ctx, sugs);
  extrasHoy(v, ctx, () => drawHoy(ctx));
  { const cont = v.querySelector('.hoy'), semc = cont?.querySelector('.semc'); if (cont && semc) { const t = document.createElement('div'); t.innerHTML = mensajeDescanso() + sugerenciaHora() + hoy20() + hoyBiblio() + hoy22(); [...t.children].forEach(c => cont.insertBefore(c, semc.nextSibling)); enlazaHoy18(v, () => drawHoy(ctx)); enlazaHoy20(v, () => drawHoy(ctx)); enlazaHoyBiblio(v, () => drawHoy(ctx)); enlazaHoy22(v, () => drawHoy(ctx)); } }
  descansoAuto().then(f => { if (f) { toast('Ayer fue tu día de descanso: la racha sigue'); drawHoy(ctx); } });
  ordenarHoy(v); iniciarTirar(v);
  plegarHoy(v);
  const alSesion = () => setTimeout(() => $('.sessc', $('#v-hoy'))?.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'center' }), 80);
  $('#goCur', v)?.addEventListener('click', () => {
    if (cur.hasFile) return ctx.openReader(cur.id);
    sess.bookId = cur.id;
    if (!sess.running) { sess.running = true; clearInterval(sess.iv); sess.iv = setInterval(() => { sess.sec++; const el = $('#tm'); if (el) el.textContent = fmt(sess.sec); }, 1000); }
    drawHoy(ctx); alSesion();
  });
  $('.cv3', v)?.addEventListener('click', () => viajar($('.cv3 .rcov', v), () => ctx.openSheet(cur.id)));
  $('#anota', v)?.addEventListener('click', () => anotarPaginas(cur, () => drawHoy(ctx)));
  $('#sman', v)?.addEventListener('click', () => { sess.show = true; drawHoy(ctx); alSesion(); });
  $$('[data-r]', v).forEach(b => b.onclick = () => { const x = byId(+b.dataset.r); x.hasFile ? ctx.openReader(x.id) : ctx.openSheet(x.id); });
  $('#qlh', v)?.addEventListener('click', () => import('./tanda7.js').then(m => m.queLeoHoy(ctx)));
  $$('[data-gr]', v).forEach(x => x.onclick = async () => { if (await usarGracia(x.dataset.gr)) { toast('Usaste un día de gracia: tu racha sigue'); drawHoy(ctx); } });
  $('#gdb', v)?.addEventListener('click', () => {
    const o = openSheet(`<h3>Meta diaria</h3><div class="sub">¿Cuánto quieres leer cada día?</div><div class="row" id="gdu" style="gap:6px;margin-top:10px"><button class="chip" data-u="pag" aria-pressed="${!mins}">Páginas</button><button class="chip" data-u="min" aria-pressed="${mins}">Minutos</button></div><label style="display:grid;gap:4px;margin-top:12px;font-size:13px">${mins ? 'Minutos' : 'Páginas'} por día<input id="gdi" type="number" min="1" value="${goal}" inputmode="numeric"></label><div class="row" style="margin-top:16px"><button class="btn" id="gdg">Guardar</button><button class="btn ghost" data-x>Cancelar</button></div>`);
    $$('#gdu [data-u]', o).forEach(x => x.onclick = () => { setPref('goalUnit', x.dataset.u); closeSheet(); drawHoy(ctx); $('#gdb', $('#v-hoy'))?.click(); });
    $('#gdg', o).onclick = () => { setPref(mins ? 'goalMin' : 'goalDay', Math.max(1, +$('#gdi', o).value || 20)); closeSheet(); drawHoy(ctx); };
  });
  const fg = $('#rfg', v); if (fg) requestAnimationFrame(() => requestAnimationFrame(() => { fg.style.strokeDashoffset = C * (1 - Math.min(1, done / goal)); }));

  // sesión
  const tm = () => { const el = $('#tm'); if (el) el.textContent = fmt(sess.sec); };
  $('#sbk', v)?.addEventListener('change', e => { sess.bookId = +e.target.value; });
  $('#tmGo', v)?.addEventListener('click', e => {
    sess.running = !sess.running; clearInterval(sess.iv);
    if (sess.running) sess.iv = setInterval(() => { sess.sec++; tm(); }, 1000);
    e.target.textContent = sess.running ? 'Pausar' : 'Seguir'; $('#tmEnd', v).disabled = false;
  });
  $('#pgp', v)?.addEventListener('click', () => { sess.pages++; $('#pgo').textContent = sess.pages; $('#tmEnd').disabled = false; });
  $('#pgm', v)?.addEventListener('click', () => { sess.pages = Math.max(0, sess.pages - 1); $('#pgo').textContent = sess.pages; });
  $('#tmEnd', v)?.addEventListener('click', async () => {
    clearInterval(sess.iv); const { sec, pages } = sess, b = byId(sess.bookId);
    sess.running = false; sess.sec = 0; sess.pages = 0;
    if (b && (sec > 0 || pages > 0)) {
      if (pages) { await addPages(b.id, pages); b.r = Math.min(b.p, (b.r || 0) + pages); b.progress = b.r / b.p; }
      if (sec) await addTime(b.id, sec);
      if (b.s === 'porleer') { b.s = 'leyendo'; b.st = today(); }
      if (b.r >= b.p && b.s !== 'leido') await setStatus(b, 'leido'); else await saveBook(b);
      toast(`Sesión guardada: ${Math.max(1, Math.round(sec / 60))} min y ${pages} págs.`);
    } else drawHoy(ctx);
  });
  // ritmo
  const rd = () => {
    const el = $('#rdays', v); if (!el || !cur) return;
    const d = +el.value, left = Math.max(0, cur.p - (cur.r || 0)), ppd = Math.ceil(left / d), mpd = Math.ceil(ppd / pace() * 60), end = new Date(); end.setDate(end.getDate() + d);
    $('#rdo', v).textContent = d + ' días';
    $('#rout', v).innerHTML = `<div class="rpair"><div><b>${ppd}</b><span>págs. por día</span></div><div><b>${mpd}</b><span>min por día</span></div></div><div class="sub" style="margin-top:8px">Lo terminarías el <b>${end.getDate()} de ${MES[end.getMonth()]}</b>. ${ppd > 40 ? 'Es un ritmo exigente.' : ppd > 20 ? 'Es un ritmo cómodo.' : 'Es un ritmo muy tranquilo.'}</div>`;
  };
  $('#rdays', v)?.addEventListener('input', rd); rd();
}

let sgf = 'todo';
function pintarSig(v, ctx, sugs) {
  const ch = $('#sgch', v), lst = $('#sgl', v); if (!ch || !lst) return;
  const tiene = k => sugs.some(s => k === 'todo' || s.k.includes(k));
  ch.innerHTML = FILTROS.filter(([k]) => tiene(k)).map(([k, n]) => `<button class="chip" data-k="${k}" aria-pressed="${sgf === k}">${n}</button>`).join('');
  const l = sugs.filter(s => sgf === 'todo' || s.k.includes(sgf)).slice(0, 4);
  lst.innerHTML = l.map(s => { const cu = coverUrl(s.b); return `<div class="resume sug" data-id="${s.b.id}"><span class="rcov" style="--c1:${s.b.c1 || '#555'};--forma:${forma(s.b)};${cu ? `--art:url('${cu}')` : ''}"></span><div style="min-width:0;flex:1"><b>${esc(s.b.t)}</b><span>${esc(s.b.a)} · ${s.b.p} págs.</span><em class="why">${esc(s.why)}</em></div><button class="go" data-s="${s.b.id}">Ficha</button></div>`; }).join('');
  $$('.chip', ch).forEach(c => c.onclick = () => { sgf = c.dataset.k; pintarSig(v, ctx, sugs); });
  $$('[data-s]', lst).forEach(b => b.onclick = () => ctx.openSheet(+b.dataset.s));
}
