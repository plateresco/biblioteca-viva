// Tres formas más de mirar la biblioteca: Tabla, Mundo y Descubrir. Son los mismos libros con otra forma.
import { S, ST, coverUrl } from './state.js';
import { esc } from './ui.js';
import { autorPrincipal, claveAutor, bandera } from './autodatos.js';
import { lastReadOf, daysSince } from './metrics.js';
import { series as seriesMapa } from './orden.js';

export const VISTAS16 = [['tabla', 'Tabla'], ['mundo', 'Mundo'], ['desc', 'Descubrir']];
export const esVista16 = v => VISTAS16.some(x => x[0] === v);

const CONT = { Europa: 'AD AL AT BA BE BG BY CH CY CZ DE DK EE ES FI FR GB GR HR HU IE IS IT LI LT LU LV MC MD ME MK MT NL NO PL PT RO RS RU SE SI SK SM UA VA XK', 'América': 'AG AR BB BO BR BS BZ CA CL CO CR CU DM DO EC GD GT GY HN HT JM KN LC MX NI PA PE PR PY SR SV TT US UY VC VE', Asia: 'AE AF AM AZ BD BH BN BT CN GE ID IL IN IQ IR JO JP KG KH KP KR KW KZ LA LB LK MM MN MV MY NP OM PH PK QA SA SG SY TH TJ TL TM TR TW UZ VN YE', 'África': 'AO BF BI BJ BW CD CF CG CI CM CV DJ DZ EG ER ET GA GH GM GN GQ GW KE KM LR LS LY MA MG ML MR MU MW MZ NA NE NG RW SC SD SL SN SO SS ST SZ TD TG TN TZ UG ZA ZM ZW', 'Oceanía': 'AU FJ KI MH FM NR NZ PG PW SB TO TV VU WS' };
const contDe = iso => Object.entries(CONT).find(([, l]) => l.split(' ').includes((iso || '').toUpperCase()))?.[0] || '';
export const CONTINENTES = Object.keys(CONT);
export const paisDe = b => { const a = b.au && !b.au.nada ? b.au : S.books.find(x => x.au && !x.au.nada && claveAutor(x) === claveAutor(b))?.au; return a?.pais ? { pais: a.pais, iso: a.iso || '' } : null; };

const nota = b => (b.rating ? '★'.repeat(b.rating) : '');
function tabla(lista, u) {
  const ts = u.ts || { k: 't', d: 1 }, cmp = {
    t: (a, b) => a.t.localeCompare(b.t), a: (a, b) => autorPrincipal(a).localeCompare(autorPrincipal(b)), p: (a, b) => (a.p || 0) - (b.p || 0), r: (a, b) => (a.rating || 0) - (b.rating || 0), s: (a, b) => a.s.localeCompare(b.s), e: (a, b) => (a.en || '').localeCompare(b.en || ''),
  }[ts.k];
  const L = [...lista].sort((a, b) => cmp(a, b) * ts.d), cab = (k, n) => `<th data-ts="${k}">${n}${ts.k === k ? (ts.d > 0 ? ' ▲' : ' ▼') : ''}</th>`;
  return `<div class="vpad"><table class="vtabla"><thead><tr>${cab('t', 'Título')}${cab('a', 'Autor')}${cab('p', 'Págs.')}${cab('r', 'Nota')}${cab('s', 'Estado')}${cab('e', 'Fin')}</tr></thead><tbody>${L.map(b => `<tr class="v16" data-id="${b.id}"><td><b>${esc(b.t)}</b></td><td>${esc(autorPrincipal(b) || '—')}</td><td>${b.p || ''}</td><td style="color:var(--warn)">${nota(b)}</td><td><i class="est" style="--sc:${ST[b.s]?.c}"></i>${ST[b.s]?.n || ''}</td><td>${b.en && b.s === 'leido' ? b.en.slice(0, 10) : ''}</td></tr>`).join('')}</tbody></table></div>`;
}
const fila = b => { const cu = coverUrl(b); return `<button class="v16" data-id="${b.id}"><span class="tp" style="--c1:${b.c1 || '#555'};${cu ? `background-image:url('${cu}')` : ''}"></span>${esc(b.t)}</button>`; };
function mundo(lista, u) {
  const por = new Map(), sin = [];
  for (const b of lista) { const p = paisDe(b); if (!p) { sin.push(b); continue; } const k = p.pais; if (!por.has(k)) por.set(k, { iso: p.iso, l: [] }); por.get(k).l.push(b); }
  const ord = [...por].sort((a, b) => b[1].l.length - a[1].l.length), sel = u.pais && por.has(u.pais) ? u.pais : '';
  const tengo = new Set(ord.map(([, v]) => contDe(v.iso)).filter(Boolean)), falta = CONTINENTES.filter(c => !tengo.has(c));
  const lis = sel ? por.get(sel).l : lista;
  return `<div class="vpad"><div class="small">País de cada autor, tomado de Wikidata. ${ord.length} ${ord.length === 1 ? 'país' : 'países'} · ${tengo.size} de ${CONTINENTES.length} continentes${falta.length && tengo.size ? ` · te faltan ${falta.join(', ')}` : ''}.</div>
    <div class="mundo"><button class="pais ${sel ? '' : 'on'}" data-pais="">Todos</button>${ord.map(([p, v]) => `<button class="pais ${sel === p ? 'on' : ''}" data-pais="${esc(p)}">${bandera(v.iso)} ${esc(p)} <b>${v.l.length}</b></button>`).join('')}</div>
    ${sin.length && !sel ? `<div class="small" style="margin-bottom:10px">${sin.length} ${sin.length === 1 ? 'libro' : 'libros'} sin país todavía: se completa solo cuando hay conexión.</div>` : ''}
    <div class="vcar"><div class="fila" style="flex-wrap:wrap;overflow:visible">${lis.map(fila).join('') || '<div class="vacio16">Aún no hay datos de países.</div>'}</div></div></div>`;
}
function descubrir(lista) {
  const ya = new Set(), sec = [];
  const add = (t, ls) => { ls = ls.filter(b => !ya.has(b.id)).slice(0, 12); if (ls.length) { ls.forEach(b => ya.add(b.id)); sec.push([t, ls]); } };
  const mapa = seriesMapa(), conSerie = lista.filter(b => b.s === 'porleer' && mapa.get(b.id)?.serie && lista.some(x => x.id !== b.id && (x.s === 'leido' || x.s === 'leyendo') && mapa.get(x.id)?.serie === mapa.get(b.id).serie));
  add('Sigue la saga', conSerie);
  add('Cortos para esta semana', lista.filter(b => b.s === 'porleer' && (b.p || 999) <= 220).sort((a, b) => a.p - b.p));
  add('Hace tiempo que no los abres', lista.filter(b => b.s === 'leyendo' && (daysSince(lastReadOf(b.id)) ?? 99) >= 14));
  add('Tus mejor valorados', lista.filter(b => (b.rating || 0) >= 5));
  add('Dale otra oportunidad', lista.filter(b => b.s === 'abandonado' && b.en && daysSince(b.en) >= 180));
  add('Por leer', lista.filter(b => b.s === 'porleer'));
  return `<div class="vpad">${sec.map(([t, ls]) => `<div class="vcar"><h4>${t}</h4><div class="fila">${ls.map(fila).join('')}</div></div>`).join('') || '<div class="vacio16">Agrega libros y aquí aparecerán sugerencias armadas con tu historial.</div>'}</div>`;
}
export const cuerpo16 = (view, lista, u) => view === 'tabla' ? tabla(lista, u) : view === 'mundo' ? mundo(lista, u) : descubrir(lista);
