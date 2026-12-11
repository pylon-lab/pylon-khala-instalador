// El relevo: lo que comparten el motor, el panel y la orden que crea la tarea programada para saber con qué
// versión de Khala corre un programa del servidor y para encender a su reemplazo sin abrir ninguna ventana.
//
// Un programa que queda encendido (motor.mjs encender, panel.mjs encender) corre con la versión con que arrancó.
// Cuando el servidor pasa a usar otra versión (khala\en-uso.json), cada uno se releva solo: enciende a su
// reemplazo con el arranque estable, khala\arrancar.mjs, que carga la versión en uso, y termina. Cómo evita cada
// uno quedar duplicado o cortar un trabajo está escrito en su programa; aquí está solo lo común: cómo sabe un
// programa con qué versión corre, cómo escribe su registro sin dejarlo tomado y cómo enciende a su reemplazo.
//
// Vale solo en una instalación con la forma nueva y solo para un proceso que corre desde
// <instalación>\khala\versiones\<versión>\paquetes\core\programa\. Uno que corre desde el taller, desde la copia
// de Claude o en una instalación con la forma de antes no se releva nunca.
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';

const VERSION = /^\d+\.\d+\.\d+$/;
const igual = (a, b) => path.resolve(a).toLowerCase() === path.resolve(b).toLowerCase();
const leer = (f) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return null; } };

// ¿La instalación tiene la forma nueva? Su configuración es la copia del repositorio «instalacion» de la empresa.
export const formaNueva = (inst) => igual(inst.archivo, path.join(inst.raiz, 'khala', 'instalacion', 'khala.json'));

// La versión de Khala desde la que corre un programa, por su propia carpeta; null si no corre desde una versión
// bajada de esta misma instalación.
export function versionPropia(aqui, inst) {
  if (!formaNueva(inst)) return null;
  const v = path.basename(path.resolve(aqui, '..', '..', '..'));
  return VERSION.test(v) && igual(aqui, path.join(inst.raiz, 'khala', 'versiones', v, 'paquetes', 'core', 'programa')) ? v : null;
}

// ¿Le toca relevarse a este proceso? Devuelve { de, a }, la versión con que corre y la que usa ahora la
// computadora, o null si son la misma, si en-uso.json no se puede leer en este momento o si el proceso no es de
// los que se relevan.
export function relevoPendiente(aqui, inst) {
  const de = versionPropia(aqui, inst);
  if (!de) return null;
  const a = (leer(path.join(inst.raiz, 'khala', 'en-uso.json')) || {}).version;
  return VERSION.test(a || '') && a !== de ? { de, a } : null;
}

// ---- el registro de un programa que queda encendido ----
// Un programa encendido con «--registro» escribe su registro él mismo: abre el archivo, agrega el renglón y lo
// cierra. Hasta la 0.3.4 lo escribía «cmd», con «>> archivo» en la orden que encendía al programa, y Windows
// dejaba ese archivo tomado para escritura mientras el programa viviera. Su reemplazo se lanzaba con la misma
// orden, no podía abrir el archivo y no llegaba a arrancar: así falló el primer relevo de verdad, el 11-dic-2026.
// Ahora la orden descarta la salida y nadie deja el archivo tomado.
// Si el archivo no se puede abrir en este momento, porque lo tiene tomado un programa encendido con la orden de
// antes, los renglones esperan en memoria y se intenta de nuevo cada segundo: salen en cuanto ese programa termina.
export function registrarEn(archivo) {
  let espera = [], reintento = null;
  const volcar = () => {
    reintento = null;
    if (!espera.length) return;
    try { fs.mkdirSync(path.dirname(archivo), { recursive: true }); fs.appendFileSync(archivo, espera.join('')); espera = []; }
    catch { if (espera.length > 500) espera = espera.slice(-500); reintento = setTimeout(volcar, 1000); reintento.unref(); }
  };
  const escribir = (texto) => { espera.push(texto); if (!reintento) volcar(); };
  const renglon = (a) => a.map((x) => (typeof x === 'string' ? x : x instanceof Error ? x.stack || x.message : JSON.stringify(x))).join(' ') + '\n';
  console.log = (...a) => escribir(renglon(a));
  console.error = (...a) => escribir(renglon(a));
  // Un error que nadie atendió tumba al programa: que al menos quede dicho por qué. Quien lo enciende otra vez es
  // la tarea programada.
  const caer = (e) => { espera.push(`${new Date().toISOString()} error sin atender: ${(e && e.stack) || e}\n`); try { fs.appendFileSync(archivo, espera.join('')); } catch { /* sin dónde decirlo */ } process.exit(1); };
  process.on('uncaughtException', caer);
  process.on('unhandledRejection', caer);
}

// ---- encender un programa suelto y sin ventana ----
// La orden va por «cmd /c», igual que en encender.vbs, y no como un proceso suelto de Node (detached). Probado
// el 11-dic-2026: un proceso suelto de Node nace sin consola, y cualquier programa que él lance después sin
// pedir «sin ventana» abre una ventana negra a la vista. Por «cmd /c» con la ventana oculta, el programa hereda
// una consola sin ventana y nada de lo que lance abre una. En los dos casos sobrevive a quien lo lanzó.

// Un trozo de la orden: va entre comillas todo lo que no sea una palabra simple. Una barra al final se dobla,
// porque delante de la comilla de cierre se leería como parte de ella.
const trozo = (t) => (/^[A-Za-z0-9_.=-]+$/.test(t) ? t : '"' + String(t).replace(/(\\+)$/, '$1$1') + '"');
// Lo que no puede ir en una orden de cmd ni en un archivo .vbs sin cambiarle el sentido.
export const textoSeguro = (t) => typeof t === 'string' && t !== '' && !/["%\r\n\0]/.test(t);

// La orden que corre un programa con Node y manda su salida a un archivo. Con «salida», todo lo que escribe va
// ahí; con «errores», solo los errores, y lo demás se descarta; sin ninguno, se descarta todo.
export function ordenDeNode(programa, args, { salida, errores } = {}) {
  const piezas = [process.execPath, programa, ...args, salida, errores].filter((x) => x !== undefined && x !== null);
  const mala = piezas.find((p) => !textoSeguro(p));
  if (mala !== undefined) throw new Error(`no se puede escribir la orden: «${mala}» lleva comillas, un signo de porcentaje o un salto de línea`);
  const destino = salida ? `>> ${trozo(salida)} 2>&1` : errores ? `> nul 2>> ${trozo(errores)}` : '> nul 2>&1';
  return `${[process.execPath, programa, ...args].map(trozo).join(' ')} ${destino}`;
}

// Enciende un programa del núcleo con el arranque estable: «motor», «panel». Devuelve '' si lo lanzó, o por qué
// no. No espera a que arranque: quien releva comprueba después que su reemplazo tomó el lugar.
// Las pruebas ponen en KHALA_RELEVO un archivo: ahí se anota la orden que se lanzaría, y no se lanza nada.
export function encenderSuelto(inst, programa, args, donde = {}) {
  const arranque = path.join(inst.raiz, 'khala', 'arrancar.mjs');
  if (!fs.existsSync(arranque)) return `no está el arranque estable, ${arranque}: lo pone «actualizar.mjs usar»`;
  let orden;
  try {
    for (const f of [donde.salida, donde.errores]) if (f) fs.mkdirSync(path.dirname(f), { recursive: true });
    orden = ordenDeNode(arranque, [programa, ...args], donde);
    if (process.env.KHALA_RELEVO) { fs.appendFileSync(process.env.KHALA_RELEVO, JSON.stringify({ programa, orden, carpeta: inst.raiz }) + '\n'); return ''; }
    // «/s /c "…"»: cmd quita solo las comillas de fuera y corre el resto tal cual; por eso Node no debe tocarlas.
    const hijo = spawn(process.env.ComSpec || 'cmd.exe', ['/d', '/s', '/c', `"${orden}"`], { cwd: inst.raiz, windowsVerbatimArguments: true, windowsHide: true, stdio: 'ignore' });
    hijo.on('error', () => { /* si cmd no arranca, quien releva lo nota porque nadie toma su lugar */ });
    hijo.unref();
    return '';
  } catch (e) { return e.message; }
}
