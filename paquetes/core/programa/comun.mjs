// Lo que comparten los programas del paquete: dónde está la instalación, quién está delante y cómo se
// guarda y se abre una llave. Solo Windows por ahora: las llaves se cifran con la protección de datos de
// Windows, que ata el archivo al usuario y a la computadora.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

// Lo que enciende la tarea programada de Windows puede arrancar sin APPDATA, y sin ella GitHub CLI no encuentra la
// cuenta conectada: dice que nadie inició sesión (visto en el servidor de una empresa el 13-dic-2026). Se repone
// aquí, antes de que ningún programa del núcleo llame a GitHub, y lo heredan los programas que corren.
if (process.platform === 'win32' && !process.env.APPDATA) process.env.APPDATA = path.join(os.homedir(), 'AppData', 'Roaming');

// La carpeta desde la que se trabaja: la del agente abierto.
export const carpetaDeTrabajo = () => process.env.CLAUDE_PROJECT_DIR || process.cwd();

// La instalación es la carpeta que tiene la configuración de la empresa, el archivo khala.json. Se busca hacia
// arriba desde el agente.
//   { "sistema": "<sistema>", "organizacion": "<organización de GitHub>" }
// La configuración puede estar en dos lugares, y vale el primero que exista:
//   <instalación>/khala/instalacion/khala.json   la forma decidida el 9-dic-2026: una copia del repositorio
//                                                «instalacion» de la empresa, igual en todas sus computadoras
//   <instalación>/khala.json                     la de antes, suelta en la raíz
// En la forma nueva el archivo es de la empresa y no lleva nada que sea de una sola computadora. Lo que es solo
// de esta (si es el servidor, dónde guarda las llaves) va al lado, en <instalación>/khala/esta-computadora.json:
//   { "servidor": true, "llaves": "llaves" }
const leerJson = (f) => JSON.parse(fs.readFileSync(f, 'utf8'));
export function instalacion(desde = carpetaDeTrabajo()) {
  let d = path.resolve(desde);
  for (;;) {
    const nueva = path.join(d, 'khala', 'instalacion', 'khala.json');
    // La copia del repositorio «instalacion» trae su propio khala.json: parado dentro de ella, la instalación
    // no es esa carpeta sino la de dos niveles más arriba.
    const esLaCopia = path.basename(d) === 'instalacion' && path.basename(path.dirname(d)) === 'khala';
    const f = fs.existsSync(nueva) ? nueva : esLaCopia ? '' : path.join(d, 'khala.json');
    if (f && fs.existsSync(f)) {
      let j = leerJson(f);
      const propia = path.join(d, 'khala', 'esta-computadora.json');
      if (f === nueva && fs.existsSync(propia)) { const p = leerJson(propia); j = { ...j, ...(p.servidor !== undefined ? { servidor: p.servidor } : {}), ...(p.llaves ? { llaves: p.llaves } : {}) }; }
      if (!nombreLimpio(j.sistema || '')) throw new Error(`${f} no dice un «sistema» válido.`);
      return { raiz: d, archivo: f, sistema: j.sistema, llaves: path.resolve(d, j.llaves || 'llaves'), todo: j };
    }
    const arriba = path.dirname(d);
    if (arriba === d) return null;
    d = arriba;
  }
}

// Con más de una cuenta de GitHub guardada en la computadora, git pregunta cuál usar, y sin nadie delante falla.
// Cada carpeta que baja o crea Khala dice la suya. Es solo el nombre de la cuenta: no guarda ninguna llave.
const CUENTA = 'credential.https://github.com.username';
export const conCuenta = (cuenta) => (/^[A-Za-z0-9][A-Za-z0-9_-]*$/.test(cuenta || '') ? ['-c', `${CUENTA}=${cuenta}`] : []);
// Si la carpeta ya dice una cuenta, se respeta.
export function anotarCuenta(dir, cuenta, git = 'git') {
  const g = (...a) => spawnSync(git, ['config', '--local', ...a], { cwd: dir, encoding: 'utf8', windowsHide: true });
  if (conCuenta(cuenta).length && !(g('--get', CUENTA).stdout || '').trim()) g(CUENTA, cuenta);
}

export const nombreLimpio = (s) => (/^[a-z0-9][a-z0-9._-]*$/.test(s) ? s : null);

// La persona sale del correo de git de la carpeta: lo que va antes de la arroba, en minúsculas.
export function personaDeGit(desde = carpetaDeTrabajo()) {
  const g = spawnSync('git', ['config', 'user.email'], { encoding: 'utf8', cwd: desde });
  const correo = (g.stdout || '').trim().toLowerCase();
  if (!correo.includes('@')) return { correo: '', persona: null };
  return { correo, persona: nombreLimpio(correo.split('@')[0]) };
}

const soloWindows = () => { if (process.platform !== 'win32') throw new Error('El cifrado de llaves solo está hecho para Windows.'); };
const ps = (orden, entorno) => spawnSync('powershell', ['-NoProfile', '-NonInteractive', '-Command', orden], { encoding: 'utf8', env: { ...process.env, ...entorno }, windowsHide: true });

// Devuelve el valor guardado, o '' si no se pudo abrir. Nunca lo muestra.
export function abrirLlave(archivo) {
  soloWindows();
  const r = ps("$k = (Get-Content -LiteralPath $env:KHALA_ARCHIVO -Raw).Trim() | ConvertTo-SecureString; [Console]::Out.Write([Net.NetworkCredential]::new('', $k).Password)", { KHALA_ARCHIVO: archivo });
  return r.status === 0 ? (r.stdout || '').trim() : '';
}

export function guardarLlave(archivo, valor) {
  soloWindows();
  fs.mkdirSync(path.dirname(archivo), { recursive: true });
  const r = ps('ConvertTo-SecureString $env:KHALA_VALOR -AsPlainText -Force | ConvertFrom-SecureString | Set-Content -LiteralPath $env:KHALA_ARCHIVO', { KHALA_ARCHIVO: archivo, KHALA_VALOR: valor });
  if (r.status !== 0 || !fs.existsSync(archivo)) throw new Error('No se pudo guardar ' + archivo);
}

// El servidor central guarda las llaves de todos: nunca se limpia. Se reconoce porque su khala.json lo dice
// ("servidor": true) o porque tiene la llave de reserva, que no sale de él.
export function esServidor(inst) {
  if (inst.todo.servidor) return true;
  return fs.existsSync(inst.llaves) && fs.readdirSync(inst.llaves).some((f) => f.endsWith(`.${inst.sistema}.sistema.llave`));
}

// Borra de esta computadora lo que da acceso y lo que se bajó: las llaves y las carpetas de los agentes.
// Devuelve cuántas llaves borró, qué agentes borró y cuáles no pudo terminar de borrar.
export function limpiar(inst) {
  if (esServidor(inst)) throw new Error('esta computadora es el servidor central: no se limpia.');
  if (path.parse(inst.raiz).root === inst.raiz) throw new Error('la carpeta de la instalación no puede ser la raíz del disco.');
  const borrar = (p) => { try { fs.rmSync(p, { recursive: true, force: true, maxRetries: 2 }); } catch { /* en uso */ } return !fs.existsSync(p); };
  const hecho = { llaves: 0, agentes: [], quedaron: [] };
  if (fs.existsSync(inst.llaves)) for (const f of fs.readdirSync(inst.llaves)) if (borrar(path.join(inst.llaves, f))) hecho.llaves++;
  const agentes = path.join(inst.raiz, 'agentes');
  if (fs.existsSync(agentes)) for (const a of fs.readdirSync(agentes)) {
    const dir = path.join(agentes, a);
    if (!fs.statSync(dir).isDirectory()) continue;
    if (borrar(dir)) { hecho.agentes.push(a); continue; }
    // La carpeta está en uso por la sesión abierta: se vacía por dentro.
    for (const f of fs.readdirSync(dir)) borrar(path.join(dir, f));
    (fs.readdirSync(dir).length ? hecho.quedaron : hecho.agentes).push(a);
  }
  return hecho;
}

// Dónde está el programa de una conexión instalada junto al núcleo, o null. La conexión a una herramienta es un
// paquete aparte, que no usa toda empresa. Vale en las tres formas en que el núcleo puede estar: publicado
// en el repositorio de instalación, instalado por Claude, o en el taller.
// Desde el 10-dic-2026 hay una cuarta, que va primero: la carpeta conexiones\ de la empresa, en la instalación
// con la forma nueva. Ahí la conexión es de la empresa y esa carpeta es la que vale.
const carpetasDeLaEmpresa = (aqui) => {
  const raices = [];
  // El núcleo cargado desde su versión: <instalación>/khala/versiones/<v>/paquetes/core/programa.
  const sube = path.resolve(aqui, '..', '..', '..', '..', '..', '..');
  if (path.basename(path.resolve(aqui, '..', '..', '..', '..')) === 'versiones' && path.basename(path.resolve(aqui, '..', '..', '..', '..', '..')) === 'khala') raices.push(sube);
  // El núcleo cargado desde la copia de Claude: la instalación es la del agente abierto.
  try { const inst = instalacion(); if (inst) raices.push(inst.raiz); } catch { /* configuración mal escrita: lo dirá quien la necesite */ }
  return [...new Set(raices)].map((r) => path.join(r, 'conexiones'));
};
export function conexionDe(nombre, aqui = path.dirname(fileURLToPath(import.meta.url))) {
  if (!/^[a-z0-9][a-z0-9-]*$/.test(String(nombre || '')) || nombre === 'core' || nombre === 'brain') return null;
  const version = path.basename(path.dirname(aqui)), origen = path.join(aqui, '..', '..', '..');
  const lista = [...carpetasDeLaEmpresa(aqui).map((c) => path.join(c, nombre, 'programa')), path.join(aqui, '..', '..', nombre, 'programa'), path.join(origen, nombre, version, 'programa')];
  const numeros = (v) => String(v).split('.').map((n) => Number(n) || 0), masNueva = (a, b) => { const x = numeros(a), y = numeros(b); for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (y[i] || 0) - (x[i] || 0); return 0; };
  try { for (const v of fs.readdirSync(path.join(origen, nombre)).sort(masNueva)) lista.push(path.join(origen, nombre, v, 'programa')); } catch { /* no está instalado así */ }
  lista.push(path.join(origen, 'conexiones', nombre, 'programa'));
  const dir = lista.find((p) => fs.existsSync(path.join(p, 'core.mjs')));
  return dir ? path.resolve(dir) : null;
}

// Las conexiones que están instaladas junto al núcleo, por su nombre. Sirve para lo que el núcleo hace con todas
// sin conocer a ninguna, como pedirle a cada una lo que vigila.
export function conexionesJunto(aqui = path.dirname(fileURLToPath(import.meta.url))) {
  const origen = path.join(aqui, '..', '..', '..');
  const carpetas = [...carpetasDeLaEmpresa(aqui), path.join(aqui, '..', '..'), origen, path.join(origen, 'conexiones')];
  const nombres = new Set();
  for (const d of carpetas) { try { for (const n of fs.readdirSync(d)) if (conexionDe(n, aqui)) nombres.add(n); } catch { /* no existe */ } }
  return [...nombres].sort();
}

// Dónde queda lo que los programas guardan solo en la computadora, sin subirlo a GitHub. Las dos carpetas
// cambiaron de lugar el 9-dic-2026 y la regla de paso es la misma: si la nueva existe, ella; si no existe pero
// la de antes sí, la de antes; si no hay ninguna, la nueva. Así una instalación que ya anda sigue igual hasta
// que alguien mude la carpeta, y una nueva nace con los nombres de ahora. Reciben la instalación o su raíz.
const raizDe = (inst) => (typeof inst === 'string' ? inst : inst.raiz);
const oLaDeAntes = (nueva, antes) => (!fs.existsSync(nueva) && antes && fs.existsSync(antes) ? antes : nueva);

// Lo que guarda una conexión va fuera de ella: <instalación>/datos-conexiones/<nombre>/. La carpeta de la
// conexión, en conexiones/, es un repositorio y lleva solo su programa: así lo guardado nunca se sube a GitHub
// por error ni se pierde si esa carpeta se borra y se vuelve a bajar. Antes cada una tenía su carpeta suelta en
// la raíz; solo WhatsApp llegó a tenerla.
const DATOS_DE_ANTES = { whatsapp: 'whatsapp' };
export function datosDeConexion(inst, nombre) {
  const raiz = raizDe(inst);
  return oLaDeAntes(path.join(raiz, 'datos-conexiones', nombre), Object.hasOwn(DATOS_DE_ANTES, nombre) && path.join(raiz, DATOS_DE_ANTES[nombre]));
}

// Lo que anota el motor (informes, bitácora, sesiones, candados, estado): <instalación>/datos-motor/. Antes
// se llamaba «motor».
export const datosDelMotor = (inst) => oLaDeAntes(path.join(raizDe(inst), 'datos-motor'), path.join(raizDe(inst), 'motor'));

// Cómo se llaman, en un agente, las dos carpetas de mensajes de su cerebro: la de los que le dejaron y la de
// los suyos por repartir. Hasta el 9-dic-2026 fueron `bandeja` y `salida`. Cada agente es un repositorio que
// vive en GitHub y en varias computadoras, y no todas reciben la versión nueva el mismo día: por eso el nombre
// se decide por agente, mirando su carpeta `brain/`. Si tiene alguna de las de ahora, usa las de ahora; si no,
// y tiene alguna de las de antes, todavía no se mudó y sigue con las de antes; si no tiene ninguna, es nuevo y
// nace con las de ahora. Las dos van siempre juntas. Un agente se muda con `agente.mjs mudar-mensajes`.
// Es la misma regla que `carpetasDeMensajes` en paquetes/brain/programa/brain.mjs: el cerebro no importa nada
// del núcleo, así que está escrita dos veces. Si cambia una, cambia la otra.
export const MENSAJES = { entrada: 'mensajes-entrada', salida: 'mensajes-salida' };
export const MENSAJES_DE_ANTES = { entrada: 'bandeja', salida: 'salida' };
export function carpetasDeMensajes(carpetaDelCerebro) {
  const tiene = (nombres) => Object.values(nombres).some((n) => fs.existsSync(path.join(carpetaDelCerebro, n)));
  return { ...(!tiene(MENSAJES) && tiene(MENSAJES_DE_ANTES) ? MENSAJES_DE_ANTES : MENSAJES) };
}

// El agente abierto: el que corre solo trae su nombre en KHALA_AGENTE; si no, es la carpeta de trabajo.
export const agenteActual = () => (process.env.KHALA_AGENTE || path.basename(carpetaDeTrabajo())).toLowerCase();

// Qué puede hacer un agente con una conexión, según la sección «conexiones» del archivo de permisos de la
// empresa (sistema-gobernanza/datos/permisos.yaml). Devuelve null si el agente no aparece: no la usa.
//   conexiones:
//     zoho:
//       area-comercial: [leer, cotizar]
//     fasiacrm:
//       area-comercial: { puede: [usar], sin_bandejas: [administracion] }
// Una lista suelta equivale a { puede: [...] }. El nombre del agente admite un comodín al final: «marca-*».
//
// Dónde está escrito. El archivo de permisos vive en gobernanza, que solo baja al servidor y a las computadoras
// de gerencia. Para las demás, gobernanza publica la sección «conexiones» en el cerebro de empresa, que lee toda
// la empresa y solo escribe gerencia (`agente.mjs publicar-permisos`). Aquí vale el de gobernanza si está en la
// computadora; si no, la copia publicada; si no hay ninguno, nada está repartido.
export const PERMISOS_PUBLICADOS = ['area-empresa', 'datos', 'permisos-conexiones.yaml'];
function permisosDeLasConexiones(inst) {
  const agentes = path.join(raizDe(inst), 'agentes');
  for (const archivo of [path.join(agentes, 'sistema-gobernanza', 'datos', 'permisos.yaml'), path.join(agentes, ...PERMISOS_PUBLICADOS)]) if (fs.existsSync(archivo)) return fs.readFileSync(archivo, 'utf8');
  return null;
}

// La sección «conexiones» de un archivo de permisos, tal como está escrita, con sus comentarios: es lo que se
// publica. Devuelve '' si el archivo no la trae.
export function seccionDeConexiones(texto) {
  const lineas = [];
  let dentro = false;
  for (const bruta of texto.split(/\r?\n/)) {
    if (/^\S/.test(bruta) && !/^#/.test(bruta)) dentro = /^conexiones:\s*(#.*)?$/.test(bruta);
    if (dentro) lineas.push(bruta.replace(/\s+$/, ''));
  }
  while (lineas.length && (!lineas[lineas.length - 1] || /^#/.test(lineas[lineas.length - 1]))) lineas.pop();
  return lineas.length ? lineas.join('\n') + '\n' : '';
}

// Si el archivo de permisos de la empresa reparte esa conexión por agente: si la nombra en «conexiones». Una
// conexión que no aparece ahí no está repartida: la usa cualquier agente, con la llave de quien está delante.
export function conexionRepartida(inst, herramienta, texto) {
  if (texto === undefined) {
    texto = permisosDeLasConexiones(inst);
    if (texto === null) return false;
  }
  let dentro = false;
  for (const bruta of texto.split(/\r?\n/)) {
    const linea = bruta.replace(/\s+#.*$/, '');
    if (!linea.trim() || /^\s*#/.test(linea)) continue;
    if (/^\S/.test(linea)) { dentro = /^conexiones:\s*$/.test(linea); continue; }
    const m = dentro && linea.match(/^ {2}([\w.-]+):\s*$/);
    if (m && m[1] === herramienta) return true;
  }
  return false;
}

export function permisosDeConexion(inst, herramienta, agente = agenteActual(), texto) {
  if (texto === undefined) {
    texto = permisosDeLasConexiones(inst);
    if (texto === null) return null;
  }
  const lista = (s) => s.split(',').map((x) => x.trim().replace(/^["']|["']$/g, '')).filter(Boolean);
  const reglas = new Map();
  let dentro = false, actual = null;
  for (const bruta of texto.split(/\r?\n/)) {
    const linea = bruta.replace(/\s+#.*$/, '');
    if (!linea.trim() || /^\s*#/.test(linea)) continue;
    if (/^\S/.test(linea)) { dentro = /^conexiones:\s*$/.test(linea); actual = null; continue; }
    if (!dentro) continue;
    let m = linea.match(/^ {2}([\w.-]+):\s*$/);
    if (m) { actual = m[1]; continue; }
    m = linea.match(/^ {4}["']?([\w.*-]+)["']?:\s*(.+)$/);
    if (!m || actual !== herramienta) continue;
    const valor = m[2].trim(), regla = {};
    if (valor.startsWith('[')) regla.puede = lista(valor.slice(1, valor.lastIndexOf(']')));
    else for (const [, k, v] of valor.matchAll(/([\w-]+):\s*\[([^\]]*)\]/g)) regla[k] = lista(v);
    reglas.set(m[1], regla);
  }
  if (reglas.has(agente)) return reglas.get(agente);
  for (const [patron, regla] of reglas) if (patron.endsWith('*') && agente.startsWith(patron.slice(0, -1))) return regla;
  return null;
}

// Las dos preguntas juntas, para la conexión que solo necesita saber qué deja pasar: null si la conexión no
// está repartida (el agente la usa entera); si lo está, las palabras que le tocan al agente, o ninguna si no
// aparece.
export function palabrasDeConexion(inst, herramienta, agente = agenteActual(), texto) {
  if (!conexionRepartida(inst, herramienta, texto)) return null;
  return (permisosDeConexion(inst, herramienta, agente, texto) || {}).puede || [];
}

// Qué equipos reciben la llave de una conexión, según la sección «llaves» del mismo archivo de permisos:
//   llaves:
//     slack: [todos]
//     zoho: [gerencia, administracion]
// No es un candado más: le dice al instalador qué llaves llevar a la computadora de cada persona. Devuelve la
// lista de equipos, o null si el archivo no trae la sección o no nombra esa conexión: ahí todo sigue como antes.
export function equiposConLlave(inst, conexion, texto) {
  if (texto === undefined) {
    const archivo = path.join(inst.raiz, 'agentes', 'sistema-gobernanza', 'datos', 'permisos.yaml');
    if (!fs.existsSync(archivo)) return null;
    texto = fs.readFileSync(archivo, 'utf8');
  }
  let dentro = false;
  for (const bruta of texto.split(/\r?\n/)) {
    const linea = bruta.replace(/\s+#.*$/, '');
    if (!linea.trim() || /^\s*#/.test(linea)) continue;
    if (/^\S/.test(linea)) { dentro = /^llaves:\s*$/.test(linea); continue; }
    const m = dentro && linea.match(/^ {2}["']?([\w.-]+)["']?:\s*\[([^\]]*)\]\s*$/);
    if (m && m[1] === conexion) return m[2].split(',').map((x) => x.trim().replace(/^["']|["']$/g, '')).filter(Boolean);
  }
  return null;
}

// Pide un valor en la consola sin mostrarlo. La persona lo pega y pulsa Enter. Solo Windows.
export function preguntarOculto(texto) {
  soloWindows();
  const r = spawnSync('powershell', ['-NoProfile', '-Command', "$s = Read-Host $env:KHALA_PREGUNTA -AsSecureString; [Console]::Out.Write([Net.NetworkCredential]::new('', $s).Password)"],
    { encoding: 'utf8', stdio: ['inherit', 'pipe', 'inherit'], env: { ...process.env, KHALA_PREGUNTA: texto } });
  return r.status === 0 ? (r.stdout || '').trim() : '';
}

// El README del repositorio «instalacion» de una empresa. Lo escriben «mudar.mjs repositorio», en una empresa que
// ya existía, e «instalar.mjs servidor», en una empresa nueva. Por su primera línea se reconoce la próxima vez:
// uno que no la tenga lo escribió otra persona u otro programa, y no se toca.
export const MARCA_LEEME = '<!-- Escrito por «mudar.mjs repositorio» de Khala. No se edita a mano: la orden lo vuelve a escribir. -->';
export const leemeDe = (sistema, org) => [
  MARCA_LEEME,
  `# Configuración de ${sistema}`,
  '',
  `Este repositorio guarda la configuración de ${sistema} para Khala, el sistema de agentes de la empresa. Es la`,
  'misma en todas las computadoras: cada una tiene una copia en su carpeta `khala\\instalacion`.',
  '',
  '## Qué hay',
  '',
  'El archivo `khala.json` dice:',
  '',
  `- el nombre del sistema: \`${sistema}\`;`,
  `- la organización de GitHub de la empresa: \`${org}\`;`,
  '- la versión de Khala que la empresa aprobó, con su huella, en el bloque `khala`;',
  '- lo demás que vale para toda la empresa.',
  '',
  'No guarda nada que sea de una sola computadora, ni ninguna llave.',
  '',
  '## No se edita a mano',
  '',
  '- La configuración se sube desde el servidor, con `node mudar.mjs repositorio`.',
  '- La versión de Khala la aprueba gobernanza, con gerencia: `node actualizar.mjs aprobar <versión>`.',
  '',
  '## Cómo se instala una computadora nueva',
  '',
  'En PowerShell, en una sola línea. Antes, cambia `<correo>` y `<Nombre Apellido>` por los de la persona:',
  '',
  '```powershell',
  `git clone --depth 1 https://github.com/pylon-lab/pylon-khala-instalador.git "$env:TEMP\\khala-instalador"; node "$env:TEMP\\khala-instalador\\instalar.mjs" --organizacion ${org} --sistema ${sistema} --correo <correo> --nombre "<Nombre Apellido>"`,
  '```',
  '',
].join('\n');
