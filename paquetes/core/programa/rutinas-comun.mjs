// Lo que comparten el motor y el programa de rutinas: el formato de una rutina, cuándo le toca correr,
// qué está dentro de lo normal y qué tiene que aprobar gobernanza.
//
// Una rutina es un archivo `rutinas/<nombre>.json` en la carpeta del agente responsable:
//
//   { "formato": 1, "nombre": "repartir-reuniones", "para_que": "…una línea…", "estado": "activa",
//     "cuando": { "cada": "5m", "entre": ["08:00", "20:00"], "dias": ["lun", "mar"], "desde": "2026-12-05", "hasta": "2027-03-31" },
//     "revisor": { "programa": "programas/reuniones-nuevas.mjs", "argumentos": [], "conexion": { "herramienta": "fireflies", "variable": "FIREFLIES_TOKEN", "firma": "agente" } },
//     "despierta": { "instruccion": "…qué hace el agente…", "minutos": 30, "modelo": "opus", "permite": ["Bash(node programas/algo.mjs *)"] },
//     "luego": { "bandejas": true, "agentes": [] },
//     "tope_diario": 6 }
//
// `cuando` lleva `cada` (5m, 2h, 1d) o `a_las` (["09:30", "18:00"]), nunca los dos. También puede ser una
// lista de horarios, para que un día tenga otras horas:
//   "cuando": [ { "a_las": ["09:00", "18:00"], "dias": ["lun", "mar", "mie", "jue", "vie"] }, { "a_las": ["09:00", "12:00"], "dias": ["sab"] } ]
// El revisor es un programa del propio agente que no gasta: si no hay nada que hacer, su primera línea
// dice NADA. Sin revisor, la rutina despierta al agente cada vez que le toca.
//
// El revisor también puede ser uno de fábrica, que viene con una conexión: "programa": "slack:slack-canales.mjs".
// `revisor.minutos` le da más de los dos minutos de base. `luego.informe: "gerencia"` hace que el motor le
// entregue a gerencia, por donde van los avisos, lo que el agente respondió al terminar.
//
// Las rutinas se conectan entre sí solo con mensajes y avisos (decidido el 7-dic-2026):
//   "avisa": "tablero-limpio"   al terminar bien, la rutina avisa eso. Vale por el día, como «area-pmo/tablero-limpio».
//                               Un revisor también puede avisar algo escribiendo una línea «AVISA: nombre».
//   en un horario de «cuando»:  "espera": { "avisos": ["sistema-reuniones/dailies-listos"], "hasta": "09:45" }
//                               a esa hora no corre hasta que lleguen esos avisos; a la hora tope corre igual.
//   "recoge_bandeja": true       esta rutina es el turno del agente: recibe su bandeja antes de su trabajo, y lo que
//                               le llega «en su turno» ya no lo despierta aparte. Lo marcado «ahora» sí.
//   "revisor": [ {…}, {…} ]      varios revisores: corren uno tras otro y el agente recibe lo de todos.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { conexionDe } from './comun.mjs';

const AQUI = path.dirname(fileURLToPath(import.meta.url));
// Los revisores de fábrica vienen en las conexiones, no en la carpeta del agente: "programa": "slack:slack-canales.mjs".
// Cada conexión dice cuáles trae en su programa/revisores.json, y solo esos se pueden nombrar. Los dos que el
// núcleo traía hasta la 0.1.51 se nombraban «khala:…», y después «core:…»: una rutina escrita así sigue valiendo.
const DE_ANTES = { 'slack-canales.mjs': 'slack', 'whatsapp-grupos.mjs': 'whatsapp' };
const partesDeFabrica = (p) => { const m = /^([a-z0-9][a-z0-9-]*):([\w.-]+\.mjs)$/.exec(String(p || '')); return m ? { conexion: ['core', 'khala'].includes(m[1]) ? DE_ANTES[m[2]] || null : m[1], archivo: m[2] } : null; };
export const deFabrica = (p) => { const x = partesDeFabrica(p); return x ? x.archivo : null; };
export const conexionDeFabrica = (p) => { const x = partesDeFabrica(p); return x ? x.conexion : null; };
export const revisoresDeFabrica = (conexion) => { const dir = conexion && conexionDe(conexion); try { const l = dir && JSON.parse(fs.readFileSync(path.join(dir, 'revisores.json'), 'utf8')); return Array.isArray(l) ? l : null; } catch { return null; } };
// Dónde está de verdad el programa de un revisor: en su conexión si es de fábrica, o en la carpeta del agente.
export const programaDe = (rv, dirAgente) => { const x = partesDeFabrica(rv.programa); return x ? path.join((x.conexion && conexionDe(x.conexion)) || path.join(AQUI, 'conexion-no-instalada'), x.archivo) : path.join(dirAgente, rv.programa); };

export const DIAS = ['dom', 'lun', 'mar', 'mie', 'jue', 'vie', 'sab'];
const NOMBRES_DIA = { dom: 'domingo', lun: 'lunes', mar: 'martes', mie: 'miércoles', jue: 'jueves', vie: 'viernes', sab: 'sábado' };
const HORA = /^([01]\d|2[0-3]):([0-5]\d)$/, FECHA = /^\d{4}-\d{2}-\d{2}$/, NOMBRE = /^[a-z0-9][a-z0-9-]*$/, AVISO = /^[a-z0-9][a-z0-9-]*\/[a-z0-9][a-z0-9-]*$/;
// Los revisores de una rutina, sea uno o una lista.
export const revisores = (r) => (!r || !r.revisor ? [] : Array.isArray(r.revisor) ? r.revisor : [r.revisor]);

// «5m», «2h», «1d» en milisegundos. Devuelve 0 si no se entiende.
export function duracion(texto) {
  const m = /^(\d+)\s*(m|h|d)$/.exec(String(texto || '').trim());
  return m ? Number(m[1]) * { m: 60000, h: 3600000, d: 86400000 }[m[2]] : 0;
}
const minutos = (hhmm) => { const m = HORA.exec(hhmm); return Number(m[1]) * 60 + Number(m[2]); };
export const dia = (f) => `${f.getFullYear()}-${String(f.getMonth() + 1).padStart(2, '0')}-${String(f.getDate()).padStart(2, '0')}`;
export const hora = (f) => `${String(f.getHours()).padStart(2, '0')}:${String(f.getMinutes()).padStart(2, '0')}`;

// Lo que está mal escrito. Una rutina mal escrita no corre.
export function validar(r, agente) {
  const mal = [];
  if (!r || typeof r !== 'object') return ['no es un objeto JSON'];
  if (r.formato !== 1) mal.push('«formato» tiene que ser 1');
  if (!NOMBRE.test(r.nombre || '')) mal.push('«nombre» va en minúsculas, con guiones y sin tildes');
  if (!r.para_que || String(r.para_que).length < 8) mal.push('falta «para_que»: una línea que diga para qué sirve');
  if (r.responsable && r.responsable !== agente) mal.push(`el responsable es el agente dueño de la carpeta (${agente}), no ${r.responsable}`);
  if (r.estado && !['activa', 'pausada'].includes(r.estado)) mal.push('«estado» es activa o pausada');
  // «cuando» es un horario o una lista de horarios, para que un día tenga otras horas.
  if (Array.isArray(r.cuando) && !r.cuando.length) mal.push('falta «cuando»');
  for (const c of Array.isArray(r.cuando) ? r.cuando : [r.cuando]) if (!c || typeof c !== 'object' || Array.isArray(c)) mal.push('falta «cuando»');
  else {
    if (!!c.cada === !!c.a_las) mal.push('«cuando» lleva «cada» o «a_las», uno de los dos');
    if (c.cada && !duracion(c.cada)) mal.push('«cada» se escribe 5m, 2h o 1d');
    if (c.a_las && !(Array.isArray(c.a_las) && c.a_las.length && c.a_las.every((h) => HORA.test(h)))) mal.push('«a_las» es una lista de horas: ["09:30", "18:00"]');
    if (c.entre && !(Array.isArray(c.entre) && c.entre.length === 2 && c.entre.every((h) => HORA.test(h)))) mal.push('«entre» son dos horas: ["08:00", "20:00"]');
    if (c.dias && !(Array.isArray(c.dias) && c.dias.length && c.dias.every((d) => DIAS.includes(d)))) mal.push('«dias» usa lun, mar, mie, jue, vie, sab, dom');
    if (c.dias_del_mes && !(Array.isArray(c.dias_del_mes) && c.dias_del_mes.every((n) => Number.isInteger(n) && n >= 1 && n <= 31))) mal.push('«dias_del_mes» es una lista de números del 1 al 31');
    for (const k of ['desde', 'hasta']) if (c[k] && !FECHA.test(c[k])) mal.push(`«${k}» es una fecha: 2026-12-31`);
    if (c.desde && c.hasta && c.desde > c.hasta) mal.push('«desde» es posterior a «hasta»');
    if (c.espera !== undefined) {
      const e = c.espera;
      if (!c.a_las) mal.push('«espera» solo va en un horario con «a_las»');
      if (!e || typeof e !== 'object' || !Array.isArray(e.avisos) || !e.avisos.length || !e.avisos.every((a) => AVISO.test(a))) mal.push('«espera.avisos» es una lista como ["sistema-reuniones/dailies-listos"]');
      if (!e || !HORA.test(e.hasta || '')) mal.push('«espera.hasta» es la hora tope: "09:45"');
    }
  }
  if (Array.isArray(r.revisor) && !(r.revisor.length >= 1 && r.revisor.length <= 5)) mal.push('«revisor» es uno, o una lista de uno a cinco');
  for (const rv of revisores(r)) {
    if (!rv || typeof rv !== 'object') { mal.push('cada revisor es un objeto con su «programa»'); continue; }
    const p = rv.programa || '';
    if (deFabrica(p)) { const cual = conexionDeFabrica(p), trae = revisoresDeFabrica(cual); if (!cual) mal.push(`no existe el revisor de fábrica «${p}»`); else if (!trae) mal.push(`el revisor de fábrica «${p}» viene en la conexión «${cual}», que no está instalada junto al núcleo`); else if (!trae.includes(deFabrica(p))) mal.push(`no existe el revisor de fábrica «${p}». Los que trae la conexión «${cual}»: ${trae.map((x) => cual + ':' + x).join(', ')}`); }
    else if (!/^[\w./-]+\.(mjs|js)$/.test(p) || p.includes('..') || path.isAbsolute(p)) mal.push('el revisor es un programa .mjs de la carpeta del agente: programas/algo.mjs');
    if (rv.minutos !== undefined && !(Number.isInteger(rv.minutos) && rv.minutos >= 1 && rv.minutos <= 15)) mal.push('«revisor.minutos» es un número entero del 1 al 15');
    if (rv.argumentos && !(Array.isArray(rv.argumentos) && rv.argumentos.every((a) => typeof a === 'string'))) mal.push('«argumentos» es una lista de textos');
    const x = rv.conexion;
    if (x && !(NOMBRE.test(x.herramienta || '') && /^[A-Z][A-Z0-9_]*$/.test(x.variable || ''))) mal.push('la conexión dice la herramienta y la variable: { "herramienta": "notion", "variable": "NOTION_TOKEN" }');
    if (x && x.firma && !['agente', 'carpeta'].includes(x.firma)) mal.push('«firma» es agente o carpeta');
  }
  if (r.despierta) {
    if (!r.despierta.instruccion || String(r.despierta.instruccion).length < 20) mal.push('«despierta.instruccion» dice qué hace el agente al despertar');
    if (r.despierta.minutos && !(Number.isInteger(r.despierta.minutos) && r.despierta.minutos > 0)) mal.push('«despierta.minutos» es un número entero');
    if (r.despierta.donde !== undefined && !['sesion', 'aparte'].includes(r.despierta.donde)) mal.push('«despierta.donde» es sesion o aparte');
    if (r.despierta.modelo !== undefined && !/^[a-z0-9][a-z0-9.-]*$/.test(r.despierta.modelo)) mal.push('«despierta.modelo» es el nombre de un modelo: sonnet, opus…');
    if (r.despierta.permite !== undefined && !(Array.isArray(r.despierta.permite) && r.despierta.permite.every((p) => typeof p === 'string' && p.trim()))) mal.push('«despierta.permite» es una lista de permisos: ["Bash(node programas/algo.mjs *)"]');
  }
  if (!r.revisor && !r.despierta) mal.push('la rutina no hace nada: le falta «revisor», «despierta» o los dos');
  if (r.luego) {
    if (!r.despierta) mal.push('«luego» solo vale si la rutina despierta a su agente');
    if (r.luego.informe !== undefined && r.luego.informe !== 'gerencia') mal.push('«luego.informe» solo puede ser "gerencia"');
    if (r.luego.agentes && !(Array.isArray(r.luego.agentes) && r.luego.agentes.every((a) => NOMBRE.test(a)))) mal.push('«luego.agentes» es una lista de nombres de agente');
  }
  if (r.tope_diario !== undefined && !(Number.isInteger(r.tope_diario) && r.tope_diario > 0)) mal.push('«tope_diario» es un número entero');
  if (r.avisa !== undefined && !NOMBRE.test(r.avisa || '')) mal.push('«avisa» es un nombre en minúsculas y con guiones: "tablero-limpio"');
  if (r.recoge_bandeja !== undefined && r.recoge_bandeja !== true) mal.push('«recoge_bandeja» es true o no va');
  if (r.recoge_bandeja && !r.despierta) mal.push('«recoge_bandeja» solo vale si la rutina despierta a su agente');
  return mal;
}

// El método de la empresa: lo lleva gobernanza en `sistema-gobernanza/datos/rutinas.json`.
// Sin ese archivo, nada corre.
export const LIMITES = { cada_minimo: '5m', despertadas_por_dia: 6, minutos_maximo: 30, a_la_vez: 2, despertados_por_corrida: 25, fallas_seguidas: 2, dolares_por_corrida: 3 };
// Lo que puede hacer un agente despertado sin nadie delante, si gobernanza no dice otra cosa: leer, escribir
// solo dentro de su carpeta, correr el programa instalado de su cerebro y guardar y subir sus cambios.
// «{brain}» y «{core}» se cambian por la ruta del paquete instalado en ese agente; «{khala}», el nombre
// anterior de «{core}», sigue valiendo. No se permite «node» a
// secas ni un programa por su nombre: el agente podría escribir el suyo y correrlo.
export const PERMISOS = { modo: 'acceptEdits', permite: ['Bash(node {brain} *)', 'Bash(git status *)', 'Bash(git add *)', 'Bash(git commit *)', 'Bash(git pull *)', 'Bash(git push *)', 'Bash(git log *)', 'Bash(git diff *)'], niega: ['WebFetch', 'WebSearch', 'PowerShell'] };
export const MODELO = 'sonnet';
// El trabajo automático viene encendido en toda instalación: Decidido el 5-dic-2026, porque toda
// empresa lo necesita. Gobernanza lo puede apagar o afinar en su método.
// Las bandejas: el motor despierta a quien tiene un mensaje esperando.
export const BANDEJAS = { encendido: true, cada: '15m', espera: '10m', por_dia: 3, sin_turno: '4h' };
// El reparto: el motor corre el cartero, que lleva el mensaje que un agente le dejó a otro.
export const REPARTO = { encendido: true, cada: '15m' };
// Dónde despierta un agente: «sesion» es su sesión abierta en la aplicación, a la vista de gerencia; si no tiene
// ninguna abierta, corre aparte. «aparte» es siempre la corrida sin ventana. El 6-dic-2026 se decidió que se trabaja a la vista.
export const DONDE = 'sesion';
// El modo instalación. Mientras una empresa se está configurando, pasar por gobernanza cada aprobación frena todo: gerencia
// está sentada con cada agente, uno por uno. Con el modo encendido en el método, una persona de gerencia aprueba la rutina
// en la sesión del propio agente, y gobernanza queda avisada. Al terminar la instalación base, gerencia lo apaga y las
// aprobaciones vuelven a pasar por gobernanza. Se decidió el 6-dic-2026.
//   "instalacion": { "encendido": true, "desde": "2026-12-06", "por": "ana.perez" }
export function leerMetodo(agentes) {
  const archivo = path.join(agentes, 'sistema-gobernanza', 'datos', 'rutinas.json');
  if (!fs.existsSync(archivo)) return { archivo, falta: true, encendido: false, despertar: false, donde: DONDE, instalacion: null, limites: { ...LIMITES }, permisos: { ...PERMISOS }, modelo: MODELO, bandejas: { ...BANDEJAS }, reparto: { ...REPARTO }, avisos: null, aprobadas: {} };
  const j = JSON.parse(fs.readFileSync(archivo, 'utf8'));
  return { archivo, encendido: j.encendido === true, despertar: j.despertar === true, donde: j.donde === 'aparte' ? 'aparte' : DONDE, instalacion: j.instalacion && j.instalacion.encendido === true ? j.instalacion : null, limites: { ...LIMITES, ...(j.limites || {}) }, permisos: { ...PERMISOS, ...(j.permisos || {}) }, modelo: j.modelo || MODELO, bandejas: { ...BANDEJAS, ...(j.bandejas || {}) }, reparto: { ...REPARTO, ...(j.reparto || {}) }, avisos: j.avisos || null, aprobadas: j.aprobadas || {} };
}

// Por qué una rutina se sale de lo normal. Lo normal lo decide el agente con la persona; lo demás lo
// aprueba gobernanza. Un programa que el servidor ejecuta solo siempre se aprueba.
export function fueraDeLoNormal(r, metodo) {
  const m = [], limites = metodo.limites;
  if (r.despierta && (r.despierta.permite || []).length) m.push('pide permisos además de los de base');
  if (r.despierta && r.despierta.modelo && r.despierta.modelo !== metodo.modelo) m.push(`pide el modelo ${r.despierta.modelo} en lugar del de base, ${metodo.modelo}`);
  if (r.revisor) m.push('corre un programa en el servidor');
  if (horarios(r).some((c) => c && c.cada && duracion(c.cada) < duracion(limites.cada_minimo))) m.push(`corre más seguido que cada ${limites.cada_minimo}`);
  if (r.despierta && (r.despierta.minutos || 0) > limites.minutos_maximo) m.push(`pide más de ${limites.minutos_maximo} minutos por corrida`);
  if ((r.tope_diario || 0) > limites.despertadas_por_dia) m.push(`pide despertar más de ${limites.despertadas_por_dia} veces al día`);
  if (r.luego && (r.luego.agentes || []).length > limites.despertados_por_corrida) m.push('despierta a demasiados agentes');
  if (r.luego && r.luego.informe) m.push('le envía a gerencia lo que el agente responde al terminar');
  return m;
}

// La huella ata la aprobación a lo que se aprobó: si cambia la rutina o su programa, hay que aprobar de nuevo.
// No cubre lo que ese programa importe de otros archivos. Los finales de línea no cuentan: git los cambia solo.
export function huella(r, dirAgente) {
  const { estado, creada, ...fijo } = r;
  const h = crypto.createHash('sha256').update(JSON.stringify(ordenar(fijo)));
  // Un revisor de fábrica cambia con el paquete, no con el agente: cuenta su nombre, no su contenido.
  for (const rv of revisores(r)) if (!deFabrica(rv.programa)) { const f = path.join(dirAgente, rv.programa); h.update(fs.existsSync(f) ? fs.readFileSync(f, 'utf8').replace(/\r\n/g, '\n') : 'falta'); }
  return h.digest('hex').slice(0, 16);
}
const ordenar = (v) => (Array.isArray(v) ? v.map(ordenar) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, ordenar(v[k])])) : v);

// Todas las rutinas de la instalación, con su situación: activa, pausada, mal escrita o por aprobar.
export function leerRutinas(agentes, metodo) {
  const todas = [];
  for (const agente of fs.existsSync(agentes) ? fs.readdirSync(agentes).sort() : []) {
    const carpeta = path.join(agentes, agente, 'rutinas');
    if (!fs.existsSync(carpeta) || !fs.statSync(carpeta).isDirectory()) continue;
    for (const f of fs.readdirSync(carpeta).filter((x) => x.endsWith('.json')).sort()) todas.push(situar(agente, path.join(agentes, agente), path.join(carpeta, f), metodo));
  }
  return todas;
}
export function situar(agente, dirAgente, archivo, metodo) {
  const base = { agente, dirAgente, archivo, clave: `${agente}/${path.basename(archivo, '.json')}` };
  let r;
  try { r = JSON.parse(fs.readFileSync(archivo, 'utf8')); } catch (e) { return { ...base, situacion: 'mal escrita', motivos: ['no es JSON válido: ' + e.message] }; }
  const mal = validar(r, agente);
  if (!mal.length && r.nombre !== path.basename(archivo, '.json')) mal.push('el archivo se llama distinto que la rutina');
  if (!mal.length) for (const rv of revisores(r)) if (!fs.existsSync(programaDe(rv, dirAgente))) mal.push('no existe el programa del revisor: ' + rv.programa);
  if (mal.length) return { ...base, rutina: r, situacion: 'mal escrita', motivos: mal };
  const h = huella(r, dirAgente), motivos = fueraDeLoNormal(r, metodo), aprobada = metodo.aprobadas[base.clave];
  if (motivos.length && !(aprobada && aprobada.huella === h)) return { ...base, rutina: r, huella: h, situacion: 'por aprobar', motivos: aprobada ? ['cambió después de aprobarse', ...motivos] : motivos };
  return { ...base, rutina: r, huella: h, situacion: r.estado === 'pausada' ? 'pausada' : 'activa', motivos: [] };
}

// Cómo se corre el revisor: con node, en la carpeta del agente, y a través de la conexión si usa una
// herramienta. Lo que corre solo firma como el agente; «carpeta» usa la llave de la persona dueña de la
// carpeta, mientras el agente no tenga la suya.
export function ordenDelRevisor(rv, agente, dirProgramas) {
  const propio = [deFabrica(rv.programa) ? programaDe(rv, '') : rv.programa, ...(rv.argumentos || [])];
  return {
    args: rv.conexion ? [path.join(dirProgramas, 'conexion.mjs'), rv.conexion.herramienta, '--variable', rv.conexion.variable, '--', 'node', ...propio] : propio,
    firma: rv.conexion && rv.conexion.firma === 'carpeta' ? '' : agente,
  };
}

// ¿Le toca correr ahora? `ultima` es la hora de su última revisión, en milisegundos, o nada.
// Con una lista de horarios, toca si toca en alguno: de lunes a viernes a unas horas y el sábado a otras.
const horarios = (r) => (Array.isArray(r.cuando) ? r.cuando : [r.cuando]);
export const toca = (r, ultima, ahora) => horarios(r).some((c) => tocaUno(c, ultima, ahora));
// El horario que hace que le toque ahora: de ahí sale si tiene que esperar algún aviso.
export const tocaCual = (r, ultima, ahora) => horarios(r).find((c) => tocaUno(c, ultima, ahora)) || null;
function tocaUno(c, ultima, ahora) {
  const hoy = dia(ahora), min = ahora.getHours() * 60 + ahora.getMinutes();
  if (c.desde && hoy < c.desde) return false;
  if (c.hasta && hoy > c.hasta) return false;
  if (c.dias && !c.dias.includes(DIAS[ahora.getDay()])) return false;
  if (c.dias_del_mes && !c.dias_del_mes.includes(ahora.getDate())) return false;
  if (c.entre) {
    const [a, b] = c.entre.map(minutos);
    // Una ventana que cruza la medianoche, como 22:00 a 05:00, vale de noche y de madrugada.
    if (a <= b ? !(min >= a && min <= b) : !(min >= a || min <= b)) return false;
  }
  if (c.cada) return !ultima || ahora.getTime() - ultima >= duracion(c.cada) - 5000;
  // A una hora fija: corre si ya pasó esa hora hoy, no ha corrido desde entonces y no pasaron más de dos horas.
  return c.a_las.some((h) => {
    const punto = new Date(ahora); punto.setHours(0, minutos(h), 0, 0);
    return punto <= ahora && ahora - punto <= 2 * 3600000 && (!ultima || ultima < punto.getTime());
  });
}

// La próxima vez que le toca, mirando minuto a minuto hasta ocho días adelante.
export function proxima(r, ultima, ahora) {
  const t = new Date(ahora); t.setSeconds(0, 0);
  for (let i = 0; i < 8 * 1440; i++) { if (toca(r, ultima, t)) return t; t.setMinutes(t.getMinutes() + 1); }
  return null;
}

export function cuandoEnPalabras(c) {
  if (Array.isArray(c)) return c.map(cuandoEnPalabras).join('; y ');
  const n = duracion(c.cada || ''), partes = [];
  if (c.cada) partes.push(n % 86400000 === 0 ? (n === 86400000 ? 'una vez al día' : `cada ${n / 86400000} días`) : n % 3600000 === 0 ? (n === 3600000 ? 'cada hora' : `cada ${n / 3600000} horas`) : `cada ${n / 60000} minutos`);
  else partes.push('a las ' + c.a_las.join(', '));
  if (c.entre) partes.push(`de ${c.entre[0]} a ${c.entre[1]}`);
  if (c.dias) partes.push(c.dias.length === 7 ? 'todos los días' : c.dias.map((d) => NOMBRES_DIA[d]).join(', '));
  if (c.dias_del_mes) partes.push('los días ' + c.dias_del_mes.join(', ') + ' del mes');
  if (c.desde) partes.push('desde el ' + c.desde);
  if (c.hasta) partes.push('hasta el ' + c.hasta);
  if (c.espera) partes.push(`esperando ${c.espera.avisos.map((a) => '«' + a + '»').join(' y ')} hasta las ${c.espera.hasta}`);
  return partes.join(', ');
}
