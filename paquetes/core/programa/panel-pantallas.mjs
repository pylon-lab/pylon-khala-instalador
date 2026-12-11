// Las pantallas del panel. Reciben la foto de panel-datos.mjs y devuelven la página ya escrita.
//
// La línea gráfica es la del sistema de diseño de Khala, aplicada el 6-dic-2026
// con su logo. Fondo gris claro, superficies blancas con borde fino y sombra suave, azul como único
// color de acción, y el verde, el naranja y el rojo reservados para el estado de las cosas. Los iconos, el logo
// y los avatares de agente son los del sistema, en panel-khala.mjs. No lleva ningún programa en la página.
import { leerDia, leerInforme, diasConBitacora, cuando, PUNTOS } from './panel-datos.mjs';
import { CSS_KHALA, FUENTES, FAVICON, logo, icono, cuadrito, avatarAgente, avatarPersona, fondoDe, TONOS, marcaHerramienta, colorHerramienta } from './panel-khala.mjs';

const e = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const corto = (t, n) => { const s = String(t || '').replace(/\s+/g, ' ').trim(); return s.length > n ? s.slice(0, n) + '…' : s; };
const tantas = (n, uno, varias) => `${n} ${n === 1 ? uno : varias}`;

// ---- estados, clases y avatares ----
// Los estados usan los colores de estado del sistema: verde Listo, naranja En curso, rojo Detenido.
const ESTADO = { listo: ['done', 'Listo', 'listo'], 'por revisar': ['working', 'Por revisar', 'en-curso'], falta: ['stuck', 'Falta', 'detenido'], gris: ['empty', 'Pausada', 'no-iniciado'] };
const BARRA = { listo: 'var(--status-done)', 'por revisar': 'var(--status-working)', falta: 'var(--status-stuck)', gris: 'var(--status-empty)' };
// Cada clase de agente con su color de texto (versión intensa, que se lee sobre blanco) y su tono de cuadrito.
const CLASES = { sistema: ['Sistema', 'Sistema', 'var(--accent-dark-purple)', 'purple'], area: ['Áreas', 'Área', 'var(--primary)', 'blue'], mentor: ['Mentores', 'Mentor', 'var(--accent-dark-blue)', 'teal'], marca: ['Marcas', 'Marca', 'var(--icon-orange)', 'orange'], negocio: ['Negocios', 'Negocio', 'var(--positive)', 'green'], frente: ['Frentes', 'Frente', 'var(--icon-orange)', 'orange'], asistente: ['Asistentes', 'Asistente', 'var(--icon-yellow)', 'yellow'] };
const clase = (k) => CLASES[k] || [k || 'Sin clase', k || 'Sin clase', 'var(--ink-secondary)', 'blue'];
// El personaje de cada agente, por su área. Las marcas comparten personaje y cambian de fondo.
const PERSONAJE = { 'area-empresa': 'empresa', 'area-gerencia': 'gerencia', 'area-administracion': 'administracion', 'area-finanzas': 'finanzas', 'area-comercial': 'comercial', 'area-legal': 'legal', 'area-rrhh': 'rrhh', 'area-pmo': 'pmo', 'sistema-gobernanza': 'operaciones', 'sistema-reuniones': 'datos', 'mentor-soporte': 'soporte', 'mentor-audiovisual': 'marketing', 'mentor-contenido': 'marketing', 'mentor-diseno': 'marketing', 'mentor-pauta': 'marketing' };
const personajeDe = (nombre) => PERSONAJE[nombre] || (nombre.startsWith('marca-') ? 'marketing' : nombre.startsWith('negocio-') ? 'ti' : nombre.startsWith('mentor-') ? 'marketing' : 'empresa');
const avatar = (nombre, tam = 48) => avatarAgente(personajeDe(nombre), tam, { nombre: 'Agente ' + nombre, fondo: nombre.startsWith('marca-') ? fondoDe(nombre) : '' });

// Un estado como etiqueta. Llena: lo marcó una persona. Solo con borde: es lo que se ve solo.
const bloque = (estado, marcado = true, rotulo) => { const [k, r, i] = ESTADO[estado] || ESTADO.gris; return `<span class="kh-status kh-status-${k}${marcado ? '' : ' auto'}" title="${marcado ? 'Lo dio por bueno una persona' : 'Es lo que se ve solo: nadie lo ha marcado'}">${icono(i, 16)}<span>${e(rotulo || r)}</span></span>`; };
// Las etiquetas van en color, nunca en gris: fondo suave del color y texto en su versión intensa, que se lee sobre blanco.
const ficha = (t, color = 'var(--primary)', icono_ = '') => `<span class="tg" style="--c:${color}">${icono_}<span>${e(t)}</span></span>`;
const INTENSO = { listo: 'var(--positive)', 'por revisar': 'var(--icon-orange)', falta: 'var(--negative)', gris: 'var(--accent-dark-blue)' };
// Cada equipo con su color propio, siempre el mismo.
const COLOR_EQUIPO = { gerencia: 'var(--accent-dark-purple)', marketing: 'var(--icon-orange)', administracion: 'var(--accent-dark-blue)', todos: 'var(--primary)', comercial: 'var(--positive)' };
const colorEquipo = (x) => COLOR_EQUIPO[x] || ['var(--primary)', 'var(--accent-royal)', 'var(--positive)', 'var(--accent-dark-purple)', 'var(--accent-dark-blue)'][[...String(x)].reduce((n, ch) => n + ch.charCodeAt(0), 0) % 5];
const equipo = (x) => ficha(x, colorEquipo(x));
// Una herramienta con su marca chica y su color.
const herramienta = (x, nombre) => ficha(nombre || x, colorHerramienta(x), marcaHerramienta(x, 14, nombre || x));
// La barra de resumen: cuántos hay en cada estado, de un vistazo.
const resumen = (estados) => { const n = (s) => estados.filter((x) => x === s).length; const k = ['listo', 'por revisar', 'falta']; return `<span class="su" title="${k.map((s) => `${n(s)} ${ESTADO[s][1].toLowerCase()}`).join(' · ')}">${k.filter(n).map((s) => `<i style="background:${BARRA[s]};flex:${n(s)}"></i>`).join('') || '<i style="background:var(--status-empty);flex:1"></i>'}</span>`; };
// El icono y el tono de cada punto de la lista: instrucciones, conexiones, rutinas y skills.
const ICONO_PUNTO = ['documento', 'integrar', 'reloj', 'automatizar'], TONO_PUNTO = ['blue', 'green', 'orange', 'purple'];
const general = (a) => (Object.keys(PUNTOS).some((p) => a.lista[p].estado === 'falta') ? 'falta' : Object.keys(PUNTOS).some((p) => a.lista[p].estado === 'por revisar') ? 'por revisar' : 'listo');
const equipos = (d) => [d.escribe.length ? 'escribe: ' + d.escribe.join(', ') : '', d.lee.length ? 'lee: ' + d.lee.join(', ') : ''].filter(Boolean).join(' · ') || 'nadie';

// Un tablero: una tabla del sistema, con su título de grupo en color y, si se pide, su pie de resumen.
function tablero({ titulo, cuenta, color = 'var(--primary)', cabeza, filas, pie, abierto = true }) {
  const cuerpo = `<div class="kh-table-wrap gr-tabla" style="--c:${color}"><table class="kh-table"><thead><tr>${cabeza.map((c) => `<th>${e(c)}</th>`).join('')}</tr></thead><tbody>${filas.join('') || `<tr><td colspan="${cabeza.length}" class="kh-table-empty">Nada todavía.</td></tr>`}</tbody>${pie ? `<tfoot><tr>${pie.map((p) => `<td>${p || ''}</td>`).join('')}</tr></tfoot>` : ''}</table></div>`;
  return titulo ? `<details class="gr" style="--c:${color}"${abierto ? ' open' : ''}><summary><span class="fl">${icono('flecha-derecha', 16)}</span><span class="tit">${e(titulo)}</span>${cuenta !== undefined ? `<small>${e(cuenta)}</small>` : ''}</summary>${cuerpo}</details>` : `<div class="gr">${cuerpo}</div>`;
}
const pestanas = (opciones, aqui) => `<nav class="kh-tabs vi">${opciones.map(([u, t, i], n) => `<a class="kh-tab${t === aqui ? ' kh-tab-active' : ''}" href="${e(u)}"><span class="kh-tab-icon kh-ic-${['blue', 'purple', 'teal'][n % 3]}">${icono(i, 18)}</span>${e(t)}</a>`).join('')}</nav>`;
const pildoras = (opciones, aqui) => `<div class="kh-seg pis">${opciones.map(([u, t, k]) => `<a class="kh-seg-opt${k === aqui ? ' kh-seg-on' : ''}" href="${e(u)}">${e(t)}</a>`).join('')}</div>`;
const cifra = (i, tono, rotulo, n, pie) => `<article class="kh-stat"><div class="kh-stat-head"><span class="kh-stat-label">${rotulo}</span>${cuadrito(i, tono)}</div><p class="kh-stat-value">${n}</p>${pie ? `<p class="kh-stat-foot">${pie}</p>` : ''}</article>`;

// Lo propio del panel, por encima de los estilos del sistema y con sus tokens.
const ESTILO = `
*{box-sizing:border-box}html{scroll-behavior:smooth}
body{margin:0;background:var(--surface-grey);color:var(--ink);font:14px/20px var(--font-sans)}
h1,h2,h3,.tit{font-family:var(--font-display);font-weight:500;color:var(--ink)}
h1{font-size:24px;line-height:32px;margin:0 0 var(--space-xs)}h2{font-size:18px;line-height:24px;margin:var(--space-xl) 0 12px}h3{font-size:16px;line-height:22px;margin:0}
a{color:var(--link)}.m{color:var(--ink-secondary)}small{font-size:12px;line-height:16px}
.capa{display:flex;min-height:100vh}
.kh-sidebar{position:sticky;top:0;height:100vh;flex:none;width:232px}
.kh-sidebar-brand{padding:var(--space-xs) var(--space-small) var(--space-small)}
.kh-sidebar-pie{margin-top:auto;padding:var(--space-small);border-top:1px solid var(--border-layout);font-size:12px;line-height:16px;color:var(--ink-secondary)}
.kh-sidebar-item{text-decoration:none}
.cuerpo{flex:1;min-width:0;display:flex;flex-direction:column}
.barra{position:sticky;top:0;z-index:5;height:56px;display:flex;align-items:center;gap:12px;padding:0 var(--space-large);background:var(--surface-grey);border-bottom:1px solid var(--border-layout)}
.barra .sis{font:500 16px/22px var(--font-display)}.barra .hora{margin-left:auto;display:inline-flex;align-items:center;gap:6px;background:var(--surface);border:1px solid var(--border-layout);border-radius:var(--radius-big);padding:4px 12px;color:var(--ink-secondary);font-size:12px;box-shadow:var(--shadow-xs)}
.barra .hora .kh-icon{color:var(--primary)}
main{flex:1;padding:var(--space-large) var(--space-xl) var(--space-xxl);max-width:1360px;width:100%}
.g{display:grid;grid-template-columns:repeat(auto-fill,minmax(240px,1fr));gap:var(--space-medium)}
.hoja{background:var(--surface);border:1px solid var(--border-layout);border-radius:var(--radius-big);box-shadow:var(--shadow-raised);padding:var(--space-large)}
.cabeza{display:flex;gap:var(--space-medium);align-items:center}
.k{background:var(--surface);border:1px solid var(--border-layout);border-radius:var(--radius-medium);box-shadow:var(--shadow-raised);transition:box-shadow .15s ease,transform .15s ease}
a.k{display:block;color:inherit;text-decoration:none}a.k:hover{box-shadow:var(--shadow-raised-hover);transform:translateY(-2px)}
.cu{padding:var(--space-medium)}.cu p{margin:6px 0 10px;color:var(--ink-secondary);min-height:40px}
.ag{display:flex;gap:12px;align-items:center;margin-bottom:var(--space-small)}
.et{display:inline-flex;align-items:center;gap:4px;font-size:12px;line-height:16px;font-weight:600;color:var(--c)}
.tg{display:inline-flex;align-items:center;gap:5px;height:24px;padding:0 9px;margin:0 4px 4px 0;border-radius:12px;font-size:12px;line-height:16px;font-weight:600;white-space:nowrap;color:var(--c);background:color-mix(in srgb,var(--c) 11%,var(--surface));box-shadow:inset 0 0 0 1px color-mix(in srgb,var(--c) 22%,transparent)}.tg .kh-marca,.tg .kh-icon{flex:none}
.mk{display:inline-flex;align-items:center;justify-content:center;width:36px;height:36px;flex:none;border-radius:var(--radius-medium);background:color-mix(in srgb,var(--c) 10%,var(--surface));box-shadow:inset 0 0 0 1px color-mix(in srgb,var(--c) 20%,transparent)}
.kh-status{min-width:108px;justify-content:center;font-size:13px;white-space:nowrap}
.kh-status.auto{background:var(--surface);color:var(--ink);box-shadow:inset 0 0 0 1.5px var(--border-control)}
.kh-status-done.auto .kh-icon{color:var(--positive)}.kh-status-working.auto .kh-icon{color:var(--icon-orange)}.kh-status-stuck.auto .kh-icon{color:var(--negative)}
.su{display:flex;height:20px;min-width:90px;border-radius:var(--radius-small);overflow:hidden;background:var(--surface-ui)}.su i{display:block}
.gr{margin:0 0 var(--space-large)}.gr>summary{list-style:none;cursor:pointer;display:flex;flex-wrap:wrap;align-items:center;gap:6px;color:var(--c);font-size:18px;margin-bottom:var(--space-small);max-width:100%}
.gr>summary::-webkit-details-marker{display:none}.gr>summary small{color:var(--ink-secondary);font:400 12px/16px var(--font-sans);margin-left:6px}
.fl{display:inline-flex;transition:transform .15s}.gr[open]>summary .fl{transform:rotate(90deg)}
.gr-tabla{border-left:4px solid var(--c,var(--primary))}
.kh-table td{height:auto;padding:10px 12px}.kh-table td small{display:block;color:var(--ink-secondary)}
.kh-table th:not(:first-child),.kh-table td.ce{text-align:center}.kh-table td:first-child{min-width:240px}.kh-table tfoot td{border:0;padding:8px 12px;background:var(--surface-grey)}
.vi{margin:var(--space-medium) 0 var(--space-large)}.vi a{text-decoration:none}
.pis{margin:var(--space-small) 0 var(--space-medium);flex-wrap:wrap}.pis a{text-decoration:none}
.kh-board{background:transparent;padding:0;display:grid;grid-template-columns:repeat(3,minmax(220px,1fr))}
.kh-column{width:auto}.kh-column-body a.kh-card{color:inherit;text-decoration:none}.kh-card small{color:var(--ink-secondary)}
ul.s{list-style:none;padding:0;margin:10px 0 0}ul.s li{display:flex;gap:10px;align-items:flex-start;padding:8px 0;border-top:1px solid var(--border-layout)}
details.pa>summary{cursor:pointer;color:var(--link);margin-top:10px}
pre{white-space:pre-wrap;word-break:break-word;background:var(--surface);border:1px solid var(--border-layout);border-radius:var(--radius-medium);padding:var(--space-medium);font:13px/1.55 ui-monospace,Consolas,monospace}
.si{color:var(--positive);font-weight:600}.no{color:var(--negative);font-weight:600}
footer{color:var(--ink-secondary);font-size:12px;margin-top:var(--space-xl);display:flex;gap:18px;flex-wrap:wrap;align-items:center}
.kh-steps{margin:var(--space-large) 0 var(--space-xs)}.kh-step{text-decoration:none;color:inherit}.kh-step:hover .kh-step-label{color:var(--primary)}
.nu{display:inline-flex;align-items:center;justify-content:center;width:24px;height:24px;border-radius:50%;background:var(--c);color:var(--surface);font:600 12px/1 var(--font-sans)}
.kh-banner{margin:var(--space-medium) 0 var(--space-xs);box-shadow:var(--shadow-xs)}.kh-banner h3{margin:2px 0 4px}
@media(max-width:860px){.capa{flex-direction:column}.kh-sidebar{position:static;height:auto;width:100%;border-right:0;border-bottom:1px solid var(--border-layout)}.kh-sidebar-list{flex-direction:row;overflow-x:auto}.kh-sidebar-pie{display:none}main{padding:var(--space-medium)}.kh-board{grid-template-columns:1fr}.kh-steps{flex-wrap:wrap}.kh-step{flex:1 1 30%}}
@media(prefers-reduced-motion:reduce){*{animation:none!important;transition:none!important}}
`;
// La barra lateral: cada sección con su icono y su color, como pide el sistema.
const MENU = [['/', 'Inicio', 'tablero', 'blue'], ['/agentes', 'Agentes', 'agente', 'purple'], ['/personas', 'Personas', 'persona', 'teal'], ['/rutinas', 'Rutinas', 'reloj', 'orange'], ['/conexiones', 'Conexiones', 'integrar', 'green'], ['/actividad', 'Actividad', 'informe', 'yellow']];
const Nombre = (f) => f.sistema[0].toUpperCase() + f.sistema.slice(1);
export const pagina = (f, aqui, titulo, cuerpo) => `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${e(titulo)} · ${e(Nombre(f))}</title><link rel="icon" href="${FAVICON}"><link rel="stylesheet" href="${FUENTES}"><style>${CSS_KHALA}\n${ESTILO}</style></head><body>
<div class="capa"><nav class="kh-sidebar" aria-label="Principal"><div class="kh-sidebar-brand">${logo({ alto: 34 })}</div>
<div class="kh-sidebar-section"><p class="kh-sidebar-title">${e(Nombre(f))}</p><ul class="kh-sidebar-list">${MENU.map(([u, t, i, tono]) => `<li><a href="${u}" class="kh-sidebar-item${u === aqui ? ' kh-sidebar-active' : ''}"${u === aqui ? ' aria-current="page"' : ''}><span class="kh-sidebar-icon kh-ic-${tono}">${icono(i, 20)}</span><span class="kh-sidebar-label">${t}</span></a></li>`).join('')}</ul></div>
<div class="kh-sidebar-pie">Panel de administración<br>Solo lectura · en esta computadora</div></nav>
<div class="cuerpo"><div class="barra"><span class="sis">${e(Nombre(f))}</span><span class="m">· ${e(titulo)}</span><span class="hora">${icono('reloj', 16)}Datos de las ${e(f.hora)}</span></div>
<main>${cuerpo}<footer><span>${bloque('listo', true)} lo dio por bueno una persona</span><span>${bloque('listo', false)} es lo que se ve solo: nadie lo ha marcado</span><span>${logo({ alto: 18, variante: 'tinta', nombre: false })}</span><span>Panel de Khala · muestra lo que dicen los archivos de la instalación</span></footer></main></div></div></body></html>`;

export function inicio(f, raiz) {
  const hoy = leerDia(raiz, f.dia), esperan = f.agentes.filter((a) => a.bandeja.length);
  const TONO = ['var(--primary)', 'var(--accent-dark-purple)', 'var(--accent-dark-blue)', 'var(--icon-orange)', 'var(--positive)', 'var(--accent-royal)'];
  const actual = f.etapas.find((x) => x.actual), sigue = actual && actual.pasos.find((p) => p.estado !== 'listo');
  // El recorrido: los seis pasos con el Stepper del sistema. Verde si está completo, azul si es donde va la instalación.
  const paso = (x) => { const s = x.completa ? 'done' : x.actual ? 'current' : 'next'; return `<li style="flex:1;display:flex"><a href="#paso-${x.clave}" class="kh-step kh-step-${s}"${s === 'current' ? ' aria-current="step"' : ''}><span class="kh-step-mark">${x.completa ? icono('check', 14) : x.numero}</span><span class="kh-step-text"><span class="kh-step-label">${e(x.titulo)}</span><span class="kh-step-desc">${x.listos} de ${x.pasos.length}</span></span></a></li>`; };
  const fila = (p) => `<tr><td><b>${p.enlace ? `<a href="${e(p.enlace)}">${e(p.nombre)}</a>` : e(p.nombre)}</b><small>${e(p.para_que)}</small></td><td class="ce">${bloque(p.estado, p.marcado)}</td><td>${e(p.detalle)}${p.estado !== 'listo' ? `<small><b>Cómo se completa:</b> ${e(p.como)}</small>` : ''}</td></tr>`;
  // Una sección de pasos. Las de la base llevan su número; las de después, un «+» y van cerradas.
  const seccion = (x, i, abierta = !x.completa) => { const tono = TONO[i % TONO.length]; return `<details class="gr" id="paso-${x.clave}" style="--c:${tono}"${abierta ? ' open' : ''}><summary><span class="fl">${icono('flecha-derecha', 16)}</span><span class="nu">${x.numero || '+'}</span><span class="tit">${e(x.titulo)}</span><small>${e(x.pregunta)} · ${x.listos} de ${x.pasos.length} listos</small></summary>
<div class="kh-table-wrap gr-tabla" style="--c:${tono}"><table class="kh-table"><thead><tr><th>Paso</th><th>Estado</th><th>Cómo está</th></tr></thead><tbody>${x.pasos.map(fila).join('') || '<tr><td colspan="3" class="kh-table-empty">Todavía no hay nada que revisar aquí.</td></tr>'}</tbody><tfoot><tr><td></td><td>${resumen(x.pasos.map((p) => p.estado))}</td><td></td></tr></tfoot></table></div></details>`; };
  const motor = f.motor.en_pausa ? 'En pausa' : f.motor.encendido ? 'Encendido' : 'Apagado', bien = f.motor.encendido && !f.motor.en_pausa;
  const pendientes = (x) => x.pasos.length - x.listos;
  return pagina(f, '/', 'Inicio', `<div class="hoja"><div class="cabeza">${logo({ alto: 48, nombre: false })}<div><h1>En qué etapa está ${e(Nombre(f))}</h1>
<div>${actual ? `Instalación base: vas en el paso <b>${actual.numero} de ${f.etapas.length}</b>, ${e(actual.titulo)}.` : '<b>La instalación base está completa.</b> Lo que sigue se hace de a poco.'}</div>
<div class="m">La instalación base son cinco pasos y se termina. Los pasos 1 a 4 preparan el servidor; el 5 deja listos a gobernanza y al cerebro de empresa. Pulir cada agente y la computadora de cada persona vienen después, sin apuro.</div></div></div>
<ol class="kh-steps">${f.etapas.map(paso).join('')}</ol></div>
${sigue ? `<div class="kh-banner kh-banner-info"><span class="kh-banner-icon">${icono('flecha-derecha', 20)}</span><div class="kh-banner-body"><div class="m">Lo que sigue · paso ${actual.numero}, ${e(actual.titulo)}</div><h3>${e(sigue.nombre)}</h3><p class="kh-banner-text">${e(sigue.para_que)}.</p><p class="kh-banner-text m"><b>Cómo está:</b> ${e(sigue.detalle)}</p><p class="kh-banner-text m"><b>Cómo se completa:</b> ${e(sigue.como)}.</p></div><div class="kh-banner-action">${bloque(sigue.estado, sigue.marcado)}</div></div>` : ''}
<h2>La instalación base</h2>${f.etapas.map((x, i) => seccion(x, i)).join('')}
<h2>Después de la base</h2><div class="m" style="margin-bottom:var(--space-medium)">No es obligatorio para terminar la instalación. Está aquí para ver qué le falta a cada agente y a cada persona, y avanzar cuando le toque${f.despues.length ? ': ' + f.despues.map((x) => `${e(x.titulo.toLowerCase())}, ${pendientes(x)} por hacer`).join(' · ') : ''}.</div>
${f.despues.map((x, i) => seccion(x, i + f.etapas.length, false)).join('')}
<h2>Hoy</h2><div class="g">
${cifra('reloj', bien ? 'green' : 'red', 'Motor de rutinas', motor, 'Última pasada: ' + e(f.motor.ultima_pasada))}
${cifra('agente', 'purple', 'Agentes', f.agentes.length, '<a href="/agentes">Ver su lista de comprobación</a>')}
${cifra('automatizar', 'orange', 'Rutinas', f.motor.filas.length, `${f.motor.filas.filter((r) => r.situacion === 'por aprobar').length} por aprobar · <a href="/rutinas">ver</a>`)}
${cifra('notificacion', 'blue', 'Mensajes esperando en bandejas', esperan.reduce((n, a) => n + a.bandeja.length, 0), esperan.map((a) => `<a href="/agentes/${e(a.nombre)}">${e(a.nombre)}</a>`).join(', ') || 'Ninguno')}</div>
<h2>Lo último que anotó el motor</h2>${tablero({ cabeza: ['Qué pasó', 'Rutina', 'Hora'], filas: hoy.lineas.slice(-8).reverse().map((l) => `<tr><td>${e(l.que)}${l.detalle ? `<small>${e(corto(l.detalle, 220))}</small>` : ''}</td><td class="ce">${e(l.rutina)}</td><td class="ce">${e(l.hora)}</td></tr>`) })}
<p class="m"><a href="/actividad">Ver toda la actividad</a></p>`);
}

export function agentes(f, q) {
  const vista = ['tabla', 'kanban'].includes(q.get('vista')) ? q.get('vista') : 'tarjetas', de = q.get('clase') || '', por = PUNTOS[q.get('por')] ? q.get('por') : 'general';
  const ahora = new Date(f.ahora), orden = Object.keys(CLASES);
  const claves = [...new Set(f.agentes.map((a) => a.clase || 'sin clase'))].sort((x, y) => (orden.indexOf(x) < 0 ? 99 : orden.indexOf(x)) - (orden.indexOf(y) < 0 ? 99 : orden.indexOf(y)));
  const visibles = f.agentes.filter((a) => !de || (a.clase || 'sin clase') === de), cuenta = (p) => f.agentes.filter((a) => a.lista[p].estado === 'listo').length;
  const enlace = (v, c = de, p = por) => '/agentes?' + [['vista', v === 'tarjetas' ? '' : v], ['clase', c], ['por', v === 'kanban' && p !== 'general' ? p : '']].filter(([, x]) => x).map(([k, x]) => `${k}=${encodeURIComponent(x)}`).join('&');
  const puntos = (a) => Object.entries(PUNTOS).map(([p, n]) => ficha(n, INTENSO[a.lista[p].estado])).join('');
  let cuerpo;
  if (vista === 'tarjetas') cuerpo = `<div class="g">${visibles.map((a) => { const [, uno, color] = clase(a.clase); return `<a class="k" href="/agentes/${e(a.nombre)}"><div class="cu"><div class="ag">${avatar(a.nombre, 48)}<div><span class="et" style="--c:${color}">${e(uno)}</span><h3>${e(a.nombre)}</h3></div></div><p>${e(corto(a.encargo, 110))}</p><div>${puntos(a)}</div><small class="m">${a.bandeja.length ? tantas(a.bandeja.length, 'mensaje esperando', 'mensajes esperando') + ' · ' : ''}Último cambio: ${e(cuando(a.ultimo_cambio, ahora))}</small></div></a>`; }).join('')}</div>`;
  else if (vista === 'tabla') cuerpo = claves.filter((k) => !de || k === de).map((k) => { const suyos = f.agentes.filter((a) => (a.clase || 'sin clase') === k), [varios, , color] = clase(k); return tablero({ titulo: varios, cuenta: tantas(suyos.length, 'agente', 'agentes'), color, cabeza: ['Agente', 'Quién lo abre', ...Object.values(PUNTOS), 'Bandeja', 'Último cambio'],
    filas: suyos.map((a) => `<tr><td><div class="ag" style="margin:0">${avatar(a.nombre, 32)}<div><a href="/agentes/${e(a.nombre)}"><b>${e(a.nombre)}</b></a><small>${e(corto(a.encargo, 110))}</small></div></div></td><td class="ce">${e(equipos(a.derechos))}</td>${Object.keys(PUNTOS).map((p) => `<td class="ce">${bloque(a.lista[p].estado, a.lista[p].marcado)}</td>`).join('')}<td class="ce">${a.bandeja.length ? `<span class="kh-count">${a.bandeja.length}</span>` : ''}</td><td class="ce m">${e(cuando(a.ultimo_cambio, ahora))}</td></tr>`),
    pie: ['', '', ...Object.keys(PUNTOS).map((p) => resumen(suyos.map((a) => a.lista[p].estado))), '', ''] }); }).join('');
  else {
    // El Kanban del sistema: de lo que falta a lo listo, con la cabecera de cada columna en su color de estado.
    const estadoDe = (a) => (por === 'general' ? general(a) : a.lista[por].estado);
    cuerpo = `<div class="m">Agrupar por</div>${pildoras([['general', 'General'], ...Object.entries(PUNTOS)].map(([k, n]) => [enlace('kanban', de, k), n, k]), por)}<div class="kh-board">${['falta', 'por revisar', 'listo'].map((s) => { const suyos = visibles.filter((a) => estadoDe(a) === s); return `<section class="kh-column" data-estado="${s}"><header class="kh-column-head kh-column-${ESTADO[s][0]}">${icono(ESTADO[s][2], 18)}${ESTADO[s][1]}<span class="kh-column-count">${suyos.length}</span></header><div class="kh-column-body">${suyos.map((a) => `<a class="kh-card" href="/agentes/${e(a.nombre)}"><div class="kh-card-head">${avatar(a.nombre, 24)}<p class="kh-card-title">${e(a.nombre)}</p></div><div class="kh-card-meta">${ficha(clase(a.clase)[1], clase(a.clase)[2])}${por === 'general' ? puntos(a) : ''}</div>${a.lista[por] && a.lista[por].nota ? `<small>${e(corto(a.lista[por].nota, 90))}</small>` : ''}</a>`).join('') || '<div class="m" style="padding:6px">Ninguno</div>'}</div></section>`; }).join('')}</div>`;
  }
  return pagina(f, '/agentes', 'Agentes', `<h1>Agentes</h1><div class="m">${f.agentes.length} agentes. Cada uno necesita cuatro cosas: instrucciones bien definidas, conexiones configuradas, sus rutinas y sus skills. Si no necesita rutinas o skills propias, se dice expresamente.</div>
<div class="g" style="margin-top:var(--space-medium)">${Object.entries(PUNTOS).map(([p, n], i) => `<article class="kh-stat"><div class="kh-stat-head"><span class="kh-stat-label">${e(n)} listas</span>${cuadrito(ICONO_PUNTO[i], TONO_PUNTO[i])}</div><p class="kh-stat-value">${cuenta(p)} <span class="m" style="font:400 14px var(--font-sans)">de ${f.agentes.length}</span></p><div>${resumen(f.agentes.map((a) => a.lista[p].estado))}</div></article>`).join('')}</div>
${pestanas([[enlace('tarjetas'), 'Tarjetas', 'tarjeta'], [enlace('tabla'), 'Tabla', 'tablero'], [enlace('kanban'), 'Kanban', 'subelementos']], vista === 'tabla' ? 'Tabla' : vista === 'kanban' ? 'Kanban' : 'Tarjetas')}
${pildoras([[enlace(vista, ''), `Todos · ${f.agentes.length}`, ''], ...claves.map((k) => [enlace(vista, k), `${clase(k)[0]} · ${f.agentes.filter((a) => (a.clase || 'sin clase') === k).length}`, k])], de)}${cuerpo}`);
}

export function agente(f, nombre) {
  const a = f.agentes.find((x) => x.nombre === nombre);
  if (!a) return null;
  const [, uno, color] = clase(a.clase), suyas = f.motor.filas.filter((r) => r.agente === nombre), ahora = new Date(f.ahora);
  const quienes = (eq) => f.personas.filter((p) => p.equipos.some((x) => eq.includes(x)) || eq.includes('todos')).map((p) => p.correo);
  const punto = ([p, n], i) => { const x = a.lista[p]; return `<div class="k"><div class="cu"><div class="ag">${cuadrito(ICONO_PUNTO[i], TONO_PUNTO[i])}<h3>${e(n)}</h3></div><div style="margin:10px 0">${bloque(x.estado, x.marcado)}</div><div class="m">${e(x.evidencia)}</div>${x.nota ? `<div style="margin-top:8px">${e(x.nota)}</div>` : ''}<small class="m" style="display:block;margin-top:8px">${x.marcado ? `Marcado el ${e(x.fecha)}${x.quien ? ' por ' + e(x.quien) : ''}` : 'Nadie lo ha marcado todavía.'}</small></div></div>`; };
  const dato = (k, v) => `<tr><td class="m">${e(k)}</td><td>${e(v)}</td></tr>`;
  return pagina(f, '/agentes', nombre, `<p class="m"><a href="/agentes">← Agentes</a></p>
<div class="hoja cabeza">${avatar(a.nombre, 80)}<div><span class="et" style="--c:${color}">${e(uno)}</span><h1>${e(nombre)}</h1><div>${e(a.encargo)}</div></div></div>
<h2>Lista de comprobación</h2><div class="g">${Object.entries(PUNTOS).map(punto).join('')}</div>
<h2>Quién lo usa</h2>${tablero({ color, cabeza: ['Derecho', 'Equipos', 'Personas'], filas: ['escribe', 'lee', 'administra'].map((d) => `<tr><td>${d}</td><td class="ce">${a.derechos[d].map(equipo).join('') || '—'}</td><td>${quienes(a.derechos[d]).map((c) => `<div class="ag" style="margin:2px 0">${avatarPersona(c)}${e(c)}</div>`).join('') || '—'}</td></tr>`) })}
<h2>De dónde le llega información</h2>${tablero({ color, cabeza: ['Qué', 'Valor'], filas: [['Recibe mensajes de', a.recibe_de.join(', ') || 'nadie'], ['Puede leer el cerebro de', a.puede_leer.join(', ') || 'nadie'], ['Paquetes', a.paquetes.join(', ') || 'ninguno'], ['Sus skills propias', (a.skills || []).join(', ') || 'ninguna'], ['Su cerebro', `${tantas(a.paginas, 'página', 'páginas')}, ${tantas(a.guias, 'guía', 'guías')}`], ['Mensajes esperando en su bandeja', a.bandeja.length ? a.bandeja.map((x) => (a.bandeja_ahora.includes(x) ? x + ' (AHORA)' : x)).join(', ') : 'ninguno'], ['Definición guardada en gobernanza', a.definicion ? 'sí' : 'no'], ['Último cambio guardado', cuando(a.ultimo_cambio, ahora)], ['Carpeta', a.carpeta]].map(([k, v]) => dato(k, v)) })}
<h2>Rutinas</h2>${tablero({ color, cabeza: ['Rutina', 'Para qué', 'Cuándo', 'Cómo se conecta', 'Situación', 'Última revisión', 'Próxima'], filas: suyas.map((r) => `<tr><td><b>${e(r.rutina)}</b></td><td>${e(r.para_que)}</td><td>${e(r.cuando)}</td><td>${conecta(r)}</td><td class="ce">${situacion(r)}</td><td class="ce">${e(r.ultima_revision)}</td><td class="ce">${e(r.proxima)}</td></tr>`) })}
<h2>Sus instrucciones</h2><details class="pa"><summary>Ver el texto completo</summary><pre>${e(a.instrucciones || 'No tiene instrucciones.')}</pre></details>`);
}
const SITUACION = { activa: ['listo', 'Activa'], pausada: ['gris', 'Pausada'], 'por aprobar': ['por revisar', 'Por aprobar'] };
// Cómo se conecta una rutina: qué revisa, si recoge la bandeja, qué espera, qué avisa y qué hace después.
const conecta = (r) => {
  const l = [r.revisa.length ? `Revisa: ${r.revisa.join(', ')}` : 'Sin revisor: trabaja cada vez que le toca'];
  if (r.turno) l.push('Es su turno de bandeja: recibe sus mensajes primero');
  for (const x of r.espera) l.push(`A las ${x.a_las.join(', ')} espera ${x.avisos.map((a) => '«' + a + '»').join(' y ')}, hasta las ${x.hasta}`);
  if (r.esperando.length) l.push(`<b style="color:var(--icon-orange)">Ahora esperando ${e(r.esperando.map((a) => '«' + a + '»').join(' y '))}</b>`);
  if (r.avisa) l.push(`Al terminar avisa «${r.avisa}»`);
  if (r.luego.length) l.push('Después ' + r.luego.join('; '));
  return l.map((x, i) => (x.startsWith('<b') ? `<small>${x}</small>` : i ? `<small>${e(x)}</small>` : e(x))).join('');
};
const situacion = (r) => { const [s, t] = SITUACION[r.situacion] || ['falta', r.situacion[0].toUpperCase() + r.situacion.slice(1)]; return `<span title="${e(r.motivos.join('; '))}">${bloque(s, true, t)}</span>`; };

export function personas(f) {
  const eq = f.equipos.filter((x) => x !== 'todos');
  return pagina(f, '/personas', 'Personas', `<h1>Personas</h1><div class="m">${tantas(f.personas.length, 'persona', 'personas')} en el archivo de permisos, en ${tantas(eq.length, 'equipo', 'equipos')}.</div>
<div class="pis" style="display:flex;gap:6px;flex-wrap:wrap">${eq.map((x) => ficha(`${x} · ${f.personas.filter((p) => p.equipos.includes(x)).length}`, colorEquipo(x))).join('')}</div>
${tablero({ titulo: 'El equipo', cuenta: tantas(f.personas.length, 'persona', 'personas'), color: 'var(--accent-dark-blue)', cabeza: ['Persona', 'GitHub', 'Equipos', 'Conexiones con llave', 'Agentes que abre', 'Su computadora'],
    filas: f.personas.map((p) => `<tr><td><div class="ag" style="margin:0">${avatarPersona(p.correo, true)}<b>${e(p.correo)}</b></div></td><td class="ce">${e(p.github || 'sin cuenta')}</td><td class="ce">${p.equipos.map(equipo).join('')}</td><td class="ce">${p.llaves.map((x) => herramienta(x, (f.conexiones.find((y) => y.clave === x) || {}).nombre)).join('') || '—'}</td><td class="ce">${p.escribe} para trabajar${p.solo_lee ? `<small>${p.solo_lee} solo para leer</small>` : ''}</td><td class="ce">${bloque(p.computadora.estado, p.computadora.marcado)}</td></tr>`),
    pie: ['', '', '', '', '', resumen(f.personas.map((p) => p.computadora.estado))] })}
<p class="m">Una persona aparece aquí cuando gobernanza la anota en el archivo de permisos, con su cuenta de GitHub.</p>`);
}

export function rutinas(f) {
  const m = f.motor, me = m.metodo, av = me.avisos && me.avisos.slack && me.avisos.slack.conversacion, bien = m.encendido && !m.en_pausa;
  const caja = (i, tono, rotulo, texto) => `<article class="kh-stat"><div class="kh-stat-head"><span class="kh-stat-label">${rotulo}</span>${cuadrito(i, tono)}</div><div>${texto}</div></article>`;
  return pagina(f, '/rutinas', 'Rutinas', `<h1>Rutinas</h1><div class="m">Lo que los agentes hacen solos. El motor revisa sin gastar y despierta a un agente solo si hay algo que hacer.</div>
<div class="g" style="margin-top:var(--space-medium)">
${caja('reloj', bien ? 'green' : 'red', 'Motor', `<b>${m.en_pausa ? 'En pausa' : m.encendido ? 'Encendido' : 'Apagado'}</b> · última pasada: ${e(m.ultima_pasada)}<small class="m" style="display:block">${me.despertar ? 'Despierta a los agentes' : 'Solo anota, no despierta a nadie'}</small>`)}
${caja('ajustes', 'purple', 'Límites de gobernanza', `Cada ${e(me.limites.cada_minimo)} como mínimo, ${e(me.limites.despertadas_por_dia)} despertadas al día por rutina, ${e(me.limites.minutos_maximo)} minutos por corrida y ${e(me.limites.a_la_vez)} agentes a la vez.`)}
${caja('notificacion', 'blue', 'Bandejas', me.bandejas.encendido ? `El motor las mira cada ${e(me.bandejas.cada)} y despierta a quien tenga un mensaje desde hace más de ${e(me.bandejas.espera)}, hasta ${e(me.bandejas.por_dia)} veces al día.<small class="m" style="display:block">Si el agente tiene un turno de bandeja, el mensaje espera ese turno. Lo marcado «ahora», o lo que lleva más de ${e(me.bandejas.sin_turno)}, lo despierta igual.</small>` : 'El motor no las mira.')}
${caja('red-khala', 'teal', 'Reparto de mensajes', me.reparto.encendido ? `El motor lleva cada ${e(me.reparto.cada)} el mensaje que un agente le dejó a otro. Última vez: ${e(m.reparto.ultima)}${m.reparto.ultimo ? ', ' + e(m.reparto.ultimo) : ''}.${m.reparto.falla ? ` <span class="no">${e(corto(m.reparto.falla, 160))}</span>` : ''}` : 'Apagado en las reglas.')}
${caja('alerta', 'yellow', 'Avisos', (av ? `Por Slack, de ${e((me.avisos.cuando || []).join(', ') || 'nada')}.` : 'El motor no avisa a nadie.') + (m.aviso_mal ? ` <span class="no">El último no salió: ${e(m.aviso_mal)}</span>` : ''))}
${caja('agente', me.instalacion ? 'orange' : 'blue', 'Modo instalación', me.instalacion ? `<b>Encendido</b> desde el ${e(me.instalacion.desde || '')}. Gerencia aprueba las rutinas en la sesión de cada agente, y gobernanza queda avisada. Se apaga al terminar la instalación base.` : 'Apagado: las rutinas que se salen de lo normal se aprueban desde gobernanza.')}</div>
<h2>Todas las rutinas</h2>${tablero({ titulo: 'Rutinas', cuenta: tantas(m.filas.length, 'rutina', 'rutinas'), color: 'var(--icon-orange)', cabeza: ['Rutina', 'Agente', 'Cuándo', 'Cómo se conecta', 'Situación', 'Última revisión', 'Qué pasó', 'Hoy', 'Próxima'],
    filas: m.filas.map((r) => `<tr><td><b>${e(r.rutina)}</b><small>${e(r.para_que)}</small></td><td class="ce"><div class="ag" style="margin:0;justify-content:center">${avatar(r.agente, 24)}<a href="/agentes/${e(r.agente)}">${e(r.agente)}</a></div></td><td>${e(r.cuando)}</td><td>${conecta(r)}</td><td class="ce">${situacion(r)}</td><td class="ce">${e(r.ultima_revision)}</td><td>${e(r.ultimo)}${r.detalle ? `<small>${e(corto(r.detalle, 140))}</small>` : ''}${r.motivos.length ? `<small>${e(r.motivos.join('; '))}</small>` : ''}</td><td class="ce">${e(r.hoy)}</td><td class="ce">${e(r.proxima)}</td></tr>`) })}
<h2>Cómo se conectan las rutinas</h2><div class="m">Una rutina no despierta a otra: deja un aviso, y la que lo espera corre cuando llega o a su hora tope. El turno de bandeja es la rutina en la que cada agente recibe sus mensajes.</div>
${tablero({ titulo: 'Avisos entre rutinas', cuenta: tantas(m.avisos.length, 'aviso', 'avisos'), color: 'var(--positive)', cabeza: ['Aviso', 'Lo da', 'Lo esperan', 'Hoy'],
    filas: m.avisos.map((a) => `<tr><td><b>${e(a.aviso)}</b></td><td>${e(a.dan.join(', '))}</td><td>${e(a.esperan.join(', ') || 'nadie')}</td><td class="ce">${a.hora ? bloque('listo', true, 'llegó ' + a.hora) : bloque('gris', true, 'todavía no')}</td></tr>`) })}
${tablero({ titulo: 'Turnos de bandeja', cuenta: tantas(m.turnos.length, 'agente', 'agentes'), color: 'var(--accent-dark-blue)', cabeza: ['Agente', 'Rutina que es su turno'],
    filas: m.turnos.map((t) => `<tr><td><div class="ag" style="margin:0">${avatar(t.agente, 24)}<a href="/agentes/${e(t.agente)}">${e(t.agente)}</a></div></td><td>${e(t.rutina)}</td></tr>`) })}
<p class="m">Una rutina fuera de lo normal queda «por aprobar» hasta que gobernanza la apruebe con el visto bueno de gerencia, o gerencia en la sesión del agente si está encendido el modo instalación.</p>`);
}

export function conexiones(f) {
  const ahora = new Date(f.ahora), sn = (v) => (v ? `<span class="si">${icono('check', 16)} sí</span>` : '<span class="m">no</span>');
  const grupo = (s, titulo) => { const suyas = f.conexiones.filter((x) => x.estado === s); return suyas.length ? tablero({ titulo, cuenta: tantas(suyas.length, 'herramienta', 'herramientas'), color: { listo: 'var(--positive)', 'por revisar': 'var(--icon-orange)', falta: 'var(--negative)' }[s], cabeza: ['Herramienta', 'Estado', 'Personas con llave', 'Para lo que corre solo', 'Aplicación de la empresa', 'Último cambio'],
    filas: suyas.map((x) => `<tr><td><div class="ag" style="margin:0"><span class="mk" style="--c:${colorHerramienta(x.clave)}">${marcaHerramienta(x.clave, 24, x.nombre)}</span><div><b>${e(x.nombre)}</b>${x.requisito ? ' ' + ficha('base del sistema', 'var(--accent-dark-purple)', icono('ajustes', 12)) : x.base ? ' ' + ficha('base del negocio', 'var(--primary)', icono('ajustes', 12)) : ' ' + ficha('para el oficio de un agente', 'var(--ink-secondary)')}${x.nota ? `<small>${e(x.nota)}</small>` : ''}</div></div></td><td class="ce">${bloque(x.estado, x.marcado)}</td><td>${x.personas.map((p) => `<div class="ag" style="margin:2px 0">${avatarPersona(p)}${e(p)}</div>`).join('') || '—'}${x.desconocidas.length ? `<small class="no">No están en el archivo de permisos: ${e(x.desconocidas.join(', '))}</small>` : ''}</td><td class="ce">${sn(x.solo)}</td><td class="ce">${sn(x.aplicacion)}</td><td class="ce m">${e(cuando(x.cambio, ahora))}</td></tr>`) }) : ''; };
  return pagina(f, '/conexiones', 'Conexiones', `<h1>Conexiones</h1><div class="m">Las herramientas a las que se conectan los agentes. Aquí se ve quién tiene llave, nunca la llave.</div>
<div style="max-width:420px;margin:var(--space-medium) 0 var(--space-large)">${resumen(f.conexiones.map((x) => x.estado))}<small class="m">${f.conexiones.filter((x) => x.estado === 'listo').length} de ${f.conexiones.length} listas</small></div>
${grupo('listo', 'Conectadas')}${grupo('por revisar', 'Por revisar')}${grupo('falta', 'Faltan')}
<p class="m">Hay dos bases. La <b>del sistema</b> la pide Khala y es igual en toda empresa: GitHub, donde se guardan los agentes. La <b>del negocio</b> la elige la empresa, porque su equipo trabaja ahí, y gobernanza la marca como base. Las dos entran en la instalación base. Las demás las necesita un solo agente para su oficio: se conectan cuando ese agente empieza a trabajar, sin frenar la base. La prueba es: si se desconecta, ¿se detiene el sistema, el trabajo del equipo o solo un agente? Si una persona le pide algo a un agente, se usa la llave de esa persona. Si el agente o el motor corren solos, se usa la llave del sistema.</p>`);
}

export function actividad(f, raiz, d) {
  const dias = diasConBitacora(raiz), elegido = dias.includes(d) ? d : dias[0] || f.dia, x = leerDia(raiz, elegido);
  return pagina(f, '/actividad', 'Actividad', `<h1>Actividad</h1><div class="m">Lo que el motor anotó cada día y el informe de cada corrida.</div>
${dias.length ? pildoras(dias.slice(0, 14).map((k) => [`/actividad?dia=${k}`, k, k]), elegido) : '<p class="m">El motor todavía no anotó nada.</p>'}
${tablero({ titulo: `Informes de corridas del ${elegido}`, cuenta: tantas(x.informes.length, 'informe', 'informes'), color: 'var(--accent-dark-purple)', cabeza: ['Informe', 'Hora'], filas: x.informes.map((i) => `<tr><td><span class="ag" style="margin:0">${cuadrito('documento', 'purple', 'small')}<a href="/actividad/informe?dia=${e(elegido)}&amp;archivo=${encodeURIComponent(i)}">${e(i.slice(5, -3))}</a></span></td><td class="ce">${e(i.slice(0, 2) + ':' + i.slice(2, 4))}</td></tr>`) })}
${tablero({ titulo: `Bitácora del ${elegido}`, cuenta: tantas(x.lineas.length, 'línea', 'líneas'), color: 'var(--primary)', cabeza: ['Qué pasó', 'Rutina', 'Hora'], filas: x.lineas.slice().reverse().map((l) => `<tr><td>${e(l.que)}${l.detalle ? `<small>${e(corto(l.detalle, 400))}</small>` : ''}</td><td class="ce">${e(l.rutina)}</td><td class="ce">${e(l.hora)}</td></tr>`) })}`);
}

export function informe(f, raiz, d, archivo) {
  const t = leerInforme(raiz, d || '', archivo || '');
  return t === null ? null : pagina(f, '/actividad', 'Informe', `<p class="m"><a href="/actividad?dia=${e(d)}">← Actividad del ${e(d)}</a></p><h1>${e(archivo.slice(5, -3))}</h1><div class="m">${e(d)} a las ${e(archivo.slice(0, 2) + ':' + archivo.slice(2, 4))}</div><pre>${e(t)}</pre>`);
}
export const noExiste = (f) => pagina(f, '', 'No existe', `<div class="hoja" style="text-align:center">${logo({ alto: 56, nombre: false })}<h1 style="margin-top:var(--space-medium)">Esa página no existe</h1><p><a href="/">Volver al inicio</a></p></div>`);
