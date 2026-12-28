#!/usr/bin/env node
// El motor de rutinas: corre en el servidor central y decide qué rutina toca, sin despertar a ningún agente
// mientras no haya nada que hacer.
//
//   node motor.mjs encender               se queda encendido: una pasada por minuto
//   node motor.mjs vuelta                 una sola pasada, y espera a que termine lo que despertó
//   node motor.mjs tabla                  qué rutinas hay, de quién, cuándo corren y qué pasó la última vez
//   node motor.mjs bitacora [--dia 2026-12-05]
//   node motor.mjs pausar | reanudar      el interruptor de todo el motor
//   node motor.mjs reactivar <agente>/<rutina>   vuelve a poner en marcha una rutina que el motor detuvo
//   node motor.mjs ahora <agente>/<rutina>       la corre una vez ya, a mano, aunque «despertar» esté apagado
//   node motor.mjs avisar-prueba                 manda un aviso de prueba a donde diga el método
//
// Corre desde la carpeta de la instalación, la que tiene khala.json, o con --instalacion <carpeta>.
// Las rutinas están en `rutinas/` de cada agente; el método y las aprobaciones, en
// `sistema-gobernanza/datos/rutinas.json`. Lo que el motor anota queda en `<instalación>/datos-motor/`, que
// no es un repositorio: el estado, la bitácora de cada día y el informe de cada corrida. Una instalación
// anterior al 9-dic-2026 lo tiene en `<instalación>/motor/` y lo sigue usando ahí hasta que se mude.
//
// El motor encendido se releva solo cuando el servidor pasa a otra versión de Khala: espera a no tener nada
// corriendo, enciende a su reemplazo con `khala\arrancar.mjs` y termina. Está más abajo, en «el relevo».
//
// En cada pasada, por cada rutina activa a la que le toca:
//   1. Si su agente está ocupado, espera a la siguiente pasada. Nunca corren dos a la vez en un agente.
//   2. Corre su revisor, que es un programa y no gasta. Si dice NADA, ahí termina.
//   3. Si hay algo, despierta al agente responsable con su instrucción. Con «despertar» apagado en el
//      método, solo anota que lo habría despertado.
//   4. Cuando el responsable termina, despierta a los agentes que la rutina nombra y a los que recibieron
//      un mensaje suyo en la bandeja, de a pocos.
// Desde el 7-dic-2026 las rutinas se conectan con mensajes y avisos (ver rutinas-comun.mjs):
//   - Una rutina puede esperar los avisos de otras a una hora, con hora tope; al terminar bien, puede avisar.
//   - Un agente con turno (una rutina con «recoge_bandeja») recibe su bandeja en ese turno. Lo que le llega
//     «en su turno» no lo despierta aparte; lo marcado «ahora», sí. Un mensaje que lleva más de
//     «bandejas.sin_turno» (4 horas) se recibe igual, para que nada quede olvidado.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { instalacion, abrirLlave, conexionDe, conexionesJunto, datosDelMotor, carpetasDeMensajes, seccionDeConexiones, PERMISOS_PUBLICADOS } from './comun.mjs';
import { leerMetodo, leerRutinas, ordenDelRevisor, revisores, tocaCual, proxima, cuandoEnPalabras, duracion, dia, hora } from './rutinas-comun.mjs';
import { sesionesDe, dejar, olvidar, anotarPedido, quitarPedido, leerFin, pedirApertura, quitarApertura, sesionConocida } from './sesiones.mjs';
import { relevoPendiente, versionPropia, encenderSuelto, registrarEn } from './relevo.mjs';

const AQUI = path.dirname(fileURLToPath(import.meta.url));
const [orden, ...resto] = process.argv.slice(2);
const opcion = (n) => { const i = resto.indexOf('--' + n); return i >= 0 ? resto[i + 1] : undefined; };
const fallar = (t) => { console.error('motor: ' + t); process.exit(1); };

let inst;
try { inst = instalacion(opcion('instalacion') || process.cwd()); } catch (e) { fallar(e.message); }
if (!inst) fallar('córrelo desde la carpeta de la instalación, la que tiene khala.json, o con --instalacion.');
const AGENTES = path.join(inst.raiz, 'agentes'), MOTOR = datosDelMotor(inst);
const en = (...p) => path.join(MOTOR, ...p);
fs.mkdirSync(en('candados'), { recursive: true });

// El reloj es el de la computadora. Las pruebas lo fijan con KHALA_AHORA.
const reloj = () => (process.env.KHALA_AHORA ? new Date(process.env.KHALA_AHORA) : new Date());
const leer = (f, si) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return si; } };
const escribir = (f, j) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f + '.tmp', JSON.stringify(j, null, 2) + '\n'); fs.renameSync(f + '.tmp', f); };
const vive = (pid) => { try { process.kill(pid, 0); return true; } catch { return false; } };
const corto = (t, n = 300) => { const s = String(t || '').replace(/\s+/g, ' ').trim(); return s.length > n ? s.slice(0, n) + '…' : s; };
const marca = (t) => crypto.createHash('sha256').update(String(t)).digest('hex').slice(0, 12);

const estado = leer(en('estado.json'), { rutinas: {} });
// Una corrida a mano no toca el estado: el motor encendido es el único que lo escribe.
const guardar = () => { if (orden !== 'ahora') escribir(en('estado.json'), estado); };
function anotar(clave, que, detalle = '') {
  const f = reloj(), linea = { hora: f.toTimeString().slice(0, 8), rutina: clave, que, detalle: corto(detalle, 600) };
  fs.mkdirSync(en('bitacora'), { recursive: true });
  fs.appendFileSync(en('bitacora', dia(f) + '.jsonl'), JSON.stringify(linea) + '\n');
  if (orden === 'encender') console.log(`${linea.hora} ${clave} · ${que}${detalle ? ' · ' + corto(detalle, 160) : ''}`);
}
// Anota una sola vez mientras la situación no cambie, para no llenar la bitácora de lo mismo. Dice si anotó.
function anotarSiCambia(e, clave, que, detalle) { const cambia = e.ultimo !== que; if (cambia) anotar(clave, que, detalle); e.ultimo = que; e.detalle = corto(detalle); return cambia; }

// ---- avisos entre rutinas: «lo mío ya está listo» ----
// Una rutina avisa algo al terminar bien («avisa» en la rutina) o cuando su revisor escribe «AVISA: nombre».
// Otra rutina puede esperar esos avisos a una hora fija, hasta su hora tope. Valen por el día y quedan en
// <instalación>/datos-motor/avisos/<día>.json, fuera de los repositorios. No son los avisos a personas de más abajo.
const avisosDeHoy = () => leer(en('avisos', dia(reloj()) + '.json'), {});
function publicar(agente, nombre, clave) {
  const f = en('avisos', dia(reloj()) + '.json'), hoy = leer(f, {}), k = `${agente}/${nombre}`;
  if (hoy[k]) return;
  hoy[k] = hora(reloj());
  escribir(f, hoy);
  anotar(clave, `avisó «${k}»`);
}
const avisosDelRevisor = (texto) => [...String(texto || '').matchAll(/^\s*AVISA:\s*([a-z0-9][a-z0-9-]*)\s*$/gim)].map((m) => m[1].toLowerCase());

// La bandeja de un agente es la carpeta de su cerebro con los mensajes que le dejaron: `mensajes-entrada`, o
// `bandeja` en el que no se ha mudado todavía. Se mira en cada agente, cada vez.
const dirBandeja = (agente) => path.join(AGENTES, agente, 'brain', carpetasDeMensajes(path.join(AGENTES, agente, 'brain')).entrada);

// ---- turnos: el agente que recibe su bandeja en una rutina suya ----
let turnos = new Map(); // agente → nombre de la rutina que es su turno
const calcularTurnos = (rutinas) => new Map(rutinas.filter((x) => x.situacion === 'activa' && x.rutina.recoge_bandeja && x.rutina.despierta).map((x) => [x.agente, x.rutina.nombre]));
// Un mensaje marcado «prioridad: ahora» en su cabecera no espera el turno de nadie.
function esAhora(agente, archivo) {
  try { const t = fs.readFileSync(path.join(dirBandeja(agente), archivo), 'utf8'), m = /^---\r?\n([\s\S]*?)\r?\n---/.exec(t); return !!m && /^prioridad:\s*ahora\s*$/m.test(m[1]); } catch { return false; }
}

// ---- avisos: lo que una persona tiene que saber sin venir a mirar ----
// El método de gobernanza dice a dónde y de qué se avisa:
//   "avisos": { "slack": { "conversacion": "C0123… o #canal", "firma": "sistema" }, "cuando": ["fallas", "topes", "aprobaciones", "corridas"] }
// La primera clave es el canal, que es el nombre de una conexión: «slack» es la conexión slack. El motor no conoce
// ningún canal por su nombre: el programa avisos.mjs de la conexión le da forma al aviso y lo envía.
// «fallas»: una corrida falló, el motor detuvo una rutina, un revisor da error, una bandeja quedó atascada o el
// trabajo de un agente no llega a GitHub.
// «topes»: un agente llegó a su tope del día. «aprobaciones»: una rutina espera aprobación o está mal escrita.
// «corridas»: una rutina terminó bien. El aviso dice qué pasó y por qué despertó, nunca lo que el agente respondió:
// eso queda en el informe de la corrida, que no sale del servidor.
let avisos = null;
const enviando = new Set();
const canalDe = (a) => { const n = a && Object.keys(a).find((k) => k !== 'cuando' && a[k] && a[k].conversacion); return n ? { clave: n, conf: a[n] } : null; };
const nombreCanal = (a) => { const c = canalDe(a); return c ? c.clave.charAt(0).toUpperCase() + c.clave.slice(1) : ''; };
const conexionesDeCanal = new Map();
async function abrirCanal(a) {
  const c = canalDe(a);
  if (!c) return null;
  if (!conexionesDeCanal.has(c.clave)) {
    const dir = conexionDe(c.clave);
    let m = null;
    if (dir && fs.existsSync(path.join(dir, 'avisos.mjs'))) try { m = await import(pathToFileURL(path.join(dir, 'avisos.mjs')).href); } catch { m = null; }
    conexionesDeCanal.set(c.clave, m);
  }
  const conexion = conexionesDeCanal.get(c.clave);
  return { ...c, conexion, nombre: (conexion && conexion.nombre) || nombreCanal(a), falta: conexion ? '' : `no está instalada la conexión «${c.clave}», que es por donde el método dice que se avisa` };
}
function avisar(tipo, titulo, detalle = '') {
  if (!canalDe(avisos) || !(avisos.cuando || []).includes(tipo)) return;
  const p = (async () => {
    const c = await abrirCanal(avisos);
    const mal = c.falta || (await c.conexion.enviar({ inst, conf: c.conf, mensaje: c.conexion.aviso({ tipo, titulo, detalle, sistema: inst.sistema, hora: hora(reloj()) }) })).mal;
    const m = (estado.motor = estado.motor || {});
    if (mal && m.aviso_mal !== mal) anotar('motor', `no se pudo avisar por ${c.nombre}`, mal);
    m.aviso_mal = mal || '';
  })().finally(() => enviando.delete(p));
  enviando.add(p);
}

// ---- candados: un agente, una corrida a la vez ----
const corriendo = new Map(); // agente → clave de la rutina que lo tiene
const cola = [];
function ocupado(agente) {
  if (corriendo.has(agente) || cola.some((t) => t.agente === agente)) return true;
  const c = leer(en('candados', agente + '.json'));
  if (!c) return false;
  if (vive(c.pid) && Date.now() - c.desde < 2 * 3600000) return true;
  fs.rmSync(en('candados', agente + '.json'), { force: true }); // quedó de un motor que se cayó
  return false;
}
const tomar = (agente, clave) => { corriendo.set(agente, clave); escribir(en('candados', agente + '.json'), { pid: process.pid, desde: Date.now(), rutina: clave }); };
const soltar = (agente) => { corriendo.delete(agente); fs.rmSync(en('candados', agente + '.json'), { force: true }); };

// ---- correr un programa sin que se cuelgue ----
function correr(exe, args, { cwd, env, minutos }) {
  return new Promise((listo) => {
    let salida = '', error = '', fin = false;
    const acabar = (r) => { if (!fin) { fin = true; clearTimeout(reloj_); listo({ salida, error, ...r }); } };
    const hijo = spawn(exe, args, { cwd, env, windowsHide: true, shell: false });
    const reloj_ = setTimeout(() => { hijo.kill(); acabar({ codigo: 1, vencio: true }); }, minutos * 60000);
    hijo.stdout.on('data', (d) => { salida += d; });
    hijo.stderr.on('data', (d) => { error += d; });
    hijo.on('error', (e) => acabar({ codigo: 1, error: e.message }));
    hijo.on('close', (codigo) => acabar({ codigo: codigo ?? 1 }));
  });
}
// El hijo corre en la carpeta de su agente: no hereda la carpeta de quien encendió el motor.
const entorno = (extra) => ({ ...process.env, CLAUDE_PROJECT_DIR: '', ...extra });

// El revisor: un programa del agente, con o sin la llave de una herramienta. Nunca recibe la llave el motor.
// Una rutina puede tener varios revisores: corren uno tras otro y el agente recibe lo de todos. Solo si todos
// dicen NADA no se despierta a nadie. Las líneas «AVISA: nombre» no van al agente: son avisos para otras rutinas.
async function revisar(x) {
  const lista = revisores(x.rutina), partes = [], avisa = [];
  for (const rv of lista) {
    const { args, firma } = ordenDelRevisor(rv, x.agente, AQUI), cual = lista.length > 1 ? rv.programa + ': ' : '';
    const r = await correr(process.execPath, args, { cwd: x.dirAgente, env: entorno({ KHALA_AGENTE: firma, KHALA_RUTINA: x.clave }), minutos: rv.minutos || 2 });
    if (r.vencio) return { error: `${cual}el revisor tardó más de ${rv.minutos || 2} minutos` };
    if (r.codigo !== 0) return { error: cual + corto(r.error.trim().split(/\r?\n/).filter((l) => !/^conexion: \w+ como /.test(l)).pop() || 'terminó con error') };
    avisa.push(...avisosDelRevisor(r.salida));
    const texto = r.salida.split(/\r?\n/).filter((l) => !/^\s*AVISA:/i.test(l)).join('\n').trim(), primera = texto.split(/\r?\n/)[0] || '';
    partes.push({ programa: rv.programa, nada: /^nada\b/i.test(primera) || !texto, texto: texto.slice(0, 4000) });
  }
  if (partes.every((p) => p.nada)) return { nada: true, avisa };
  return { salida: partes.length === 1 ? partes[0].texto : partes.map((p) => `— ${p.programa}:\n${p.nada ? 'Sin novedades.' : p.texto}`).join('\n\n'), avisa };
}

// Despertar a un agente: el Claude sin ventana, en su carpeta. Empieza de cero y lee sus instrucciones.
let claude;
function buscarClaude() {
  // La aplicación cambia de carpeta al actualizarse: si el programa que se había encontrado ya no está, se busca de nuevo.
  if (claude && !fs.existsSync(claude)) claude = undefined;
  if (claude !== undefined && claude !== null) return claude;
  const w = spawnSync('where', ['claude'], { encoding: 'utf8', windowsHide: true });
  const lineas = w.status === 0 ? w.stdout.split(/\r?\n/).filter(Boolean) : [];
  const fijo = path.join(os.homedir(), '.local', 'bin', 'claude.exe');
  claude = process.env.KHALA_CLAUDE || lineas.find((l) => /\.exe$/i.test(l)) || (fs.existsSync(fijo) ? fijo : null);
  if (!claude) {
    const r = spawnSync('powershell', ['-NoProfile', '-NonInteractive', '-Command', 'Get-ChildItem "$env:LOCALAPPDATA\\Claude-Data" -Recurse -Filter claude.exe -ErrorAction SilentlyContinue | Sort-Object LastWriteTime | Select-Object -Last 1 -ExpandProperty FullName'], { encoding: 'utf8', windowsHide: true });
    claude = (r.stdout || '').trim().split(/\r?\n/).pop() || null;
  }
  return claude;
}
// Dónde está instalado un paquete en ese agente. De ahí salen las rutas exactas de los permisos.
function paquete(nombre, dirAgente) {
  const lista = leer(process.env.KHALA_INSTALADOS || path.join(os.homedir(), '.claude', 'plugins', 'installed_plugins.json'), {});
  const igual = (a, b) => path.resolve(a).toLowerCase() === path.resolve(b).toLowerCase();
  const p = [].concat((lista.plugins || lista)[`${nombre}@${inst.sistema}`] || []).find((x) => x.projectPath && igual(x.projectPath, dirAgente));
  return p ? p.installPath : null;
}
// Los permisos de una corrida: los de base del método más los que la rutina tenga aprobados. Cada ruta se
// da con barras hacia los dos lados y con comillas y sin ellas, que son las formas en que el agente la escribe.
function permisos(t, metodo) {
  // El paquete «core» se llamó «khala» hasta la versión 0.1.51. Vale el nombre anterior en lo instalado y en la
  // marca: una rutina aprobada entonces dice «{khala}» y sigue corriendo sin que haya que aprobarla otra vez.
  const core = paquete('core', t.dirAgente) || paquete('khala', t.dirAgente);
  const rutas = { '{brain}': paquete('brain', t.dirAgente) && path.join(paquete('brain', t.dirAgente), 'programa', 'brain.mjs'), '{core}': core && path.join(core, 'programa') };
  rutas['{khala}'] = rutas['{core}'];
  const salen = [], faltan = [];
  // Las herramientas de un paquete llevan su nombre: las de «khala» eran «mcp__plugin_khala_notion__…» y ahora
  // son «mcp__plugin_core_notion__…». Una regla escrita con el nombre anterior vale también para el nuevo, al
  // permitir y al negar: así una rutina aprobada sigue corriendo y lo que estaba negado sigue negado.
  // Las conexiones que salieron del núcleo a un paquete aparte llevan ahora el nombre de ese paquete: «mcp__plugin_zoho_zoho__…».
  const nombreNuevo = (r) => String(r).replace(/mcp__plugin_khala_([a-z0-9]+)__/g, 'mcp__plugin_$1_$1__');
  const conNombreNuevo = (reglas) => (reglas || []).flatMap((r) => (String(r).includes('mcp__plugin_khala_') ? [r, nombreNuevo(r)] : [r]));
  for (const regla of conNombreNuevo([...metodo.permisos.permite, ...(t.permite || [])])) {
    const marca_ = Object.keys(rutas).find((m) => regla.includes(m));
    if (!marca_) { salen.push(regla); continue; }
    if (!rutas[marca_]) { faltan.push(regla); continue; }
    // La marca puede llevar pegado el resto de la ruta: «{core}/conexion.mjs».
    const [, antes, resto_, despues] = /^(.*?)\{(?:brain|core|khala)\}(\S*)(.*)$/.exec(regla);
    for (const barra of ['/', '\\']) {
      const r = (rutas[marca_] + resto_).replace(/[\\/]/g, barra);
      salen.push(`${antes}"${r}"${despues}`);
      if (!/\s/.test(r)) salen.push(antes + r + despues);
    }
  }
  return { permite: [...new Set(salen)], niega: conNombreNuevo(metodo.permisos.niega), faltan, rutas };
}
// Las rutas que el agente tiene que escribir tal cual para que sus órdenes calcen con los permisos.
const rutasDeLaCorrida = (rutas) => { const d = Object.entries(rutas).filter(([, v]) => v).map(([k, v]) => `${k.slice(1, -1).toUpperCase()} = "${v.replace(/\\/g, '/')}"`); return d.length ? `\n\nRutas de esta corrida. Escríbelas tal cual, entre comillas. Da una orden por vez, sin «&&» ni «;», y usa git sin «-C»: ya estás en tu carpeta. Al terminar, guarda y sube también lo que cambiaste fuera de tu cerebro:\n${d.join('\n')}` : ''; };
// Despertar al agente en su sesión abierta de la aplicación, a la vista: el motor le deja la instrucción en el
// buzón de esa sesión y espera a que termine de responder. Así gerencia ve el trabajo a la izquierda, en la
// conversación de ese agente, y puede seguir hablando con él ahí. Lo que cambia frente a la corrida aparte:
// la sesión trabaja con sus propios permisos y con las llaves de la persona dueña de la carpeta; el motor no
// puede ponerle tope de gasto ni cortarla, solo dejar de esperar; y la instrucción le llega como mensaje de otro
// agente, que no puede aprobar nada en nombre de la persona. Devuelve nada si el agente no tiene sesión abierta.
async function despertarEnSesion(t) {
  const r = await dejarEnSesion(t);
  if (r) return r;
  // No tiene sesión abierta. Si gobernanza logra abrírsela, se intenta de nuevo; si no, corre aparte.
  return (await abrirSesion(t)) ? dejarEnSesion(t) : null;
}
// Un programa no puede abrir una sesión de la aplicación; otra sesión abierta sí. El motor anota a quién necesita
// despierto y le toca el timbre a gobernanza, que mira esa lista con su propio programa y le escribe a la sesión
// principal de ese agente. Al abrirse, la sesión queda anotada sola y el motor sigue. Espera hasta cinco minutos:
// el 7-dic-2026 las sesiones tardaron unos dos minutos en abrirse, y con dos de espera el motor se rendía segundos antes.
const PORTERO = 'sistema-gobernanza', sinAbrir = new Map();
async function abrirSesion(t) {
  if (t.agente === PORTERO || !sesionConocida(inst.raiz, t.agente)) return false;
  // Si hace poco no se pudo, no se insiste con cada corrida: se vuelve a probar a la hora.
  if (Date.now() - (sinAbrir.get(t.agente) || 0) < 3600000) return false;
  const paso = Number(process.env.KHALA_SESION_PASO) || 2000, espera = Number(process.env.KHALA_SESION_ABRIR) || 300000;
  for (const s of sesionesDe(inst.raiz, PORTERO)) {
    const desde = Date.now();
    pedirApertura(inst.raiz, t.agente);
    const mal = await dejar(inst.raiz, s, `[Motor de Khala · abrir sesión] El motor tiene que despertar a un agente y su sesión de la aplicación está cerrada. Mira cuál con tu programa de sesiones (sesion.mjs por-abrir) y ábrela como dice tu AGENTS.md. No hagas nada más.`);
    if (mal) { if (mal === 'cerrada') olvidar(inst.raiz, PORTERO, s.sesion); continue; }
    anotar(t.clave, `le pidió a gobernanza abrir la sesión de ${t.agente}`);
    while (Date.now() - desde < espera) {
      if (sesionesDe(inst.raiz, t.agente).some((x) => new Date(x.cuando).getTime() >= desde - 1000)) return true;
      await new Promise((ok) => setTimeout(ok, paso));
    }
    break;
  }
  quitarApertura(inst.raiz, t.agente);
  sinAbrir.set(t.agente, Date.now());
  anotar(t.clave, `no se pudo abrir la sesión de ${t.agente}: corre aparte`, sesionesDe(inst.raiz, PORTERO).length ? 'gobernanza no la abrió a tiempo' : 'gobernanza tampoco tiene su sesión abierta');
  return false;
}
async function dejarEnSesion(t) {
  for (const s of sesionesDe(inst.raiz, t.agente)) {
    const marca = 'corrida ' + crypto.randomBytes(5).toString('hex');
    anotarPedido(inst.raiz, s, { marca, rutina: t.clave, cuando: new Date().toISOString() });
    const mal = await dejar(inst.raiz, s, `[Motor de Khala · ${marca}] Este mensaje te lo deja el motor del servidor en tu sesión abierta, para que gerencia vea tu trabajo en la aplicación. Es tu propia rutina, aprobada por gobernanza, o tu bandeja: el texto de la rutina está en la carpeta rutinas/ de tu repositorio y puedes comprobarlo. Trabaja igual que cuando corres solo: no hay nadie delante, lo dudoso se anota y no se hace, y no escribas en ninguna herramienta de fuera. Lo último que respondas es lo que el motor recoge.\n\n${t.instruccion}`);
    if (mal) {
      quitarPedido(inst.raiz, s);
      if (mal === 'cerrada') olvidar(inst.raiz, t.agente, s.sesion); else anotar(t.clave, 'no se pudo escribir en la sesión abierta de ' + t.agente, mal);
      continue;
    }
    anotar(t.clave, `le dejó el pedido a ${t.agente} en su sesión abierta`, s.titulo || s.sesion);
    const tope = Date.now() + t.minutos * 60000, paso = Number(process.env.KHALA_SESION_PASO) || 2000;
    for (;;) {
      const f = leerFin(inst.raiz, s);
      if (f && f.marca === marca) { quitarPedido(inst.raiz, s); return { ok: true, texto: f.texto, sesion: s.sesion, modelo: 'el de la sesión abierta', aLaVista: true, negado: [], faltan: [] }; }
      if (Date.now() > tope) { quitarPedido(inst.raiz, s); return { ok: false, texto: `pasaron ${t.minutos} minutos y la sesión abierta no terminó. El pedido quedó en esa sesión: hay que mirarla en la aplicación.`, sesion: s.sesion, aLaVista: true }; }
      await new Promise((ok) => setTimeout(ok, paso));
    }
  }
  return null;
}
async function despertar(t, metodo) {
  // Una rutina puede pedir correr aparte aunque la empresa trabaje a la vista: para algo muy seguido o que lee a gente de fuera.
  if (metodo.donde === 'sesion' && t.donde !== 'aparte') { const r = await despertarEnSesion(t); if (r) return r; }
  const exe = buscarClaude();
  if (!exe) return { ok: false, texto: 'no encuentro el programa de Claude en esta computadora' };
  const p = permisos(t, metodo), modelo = t.modelo || metodo.modelo;
  // Solo la configuración de la carpeta del agente: sus dos paquetes. Lo que la persona tenga instalado para sí no entra.
  const args = ['-p', t.instruccion + rutasDeLaCorrida(p.rutas), '--output-format', 'json', '--permission-mode', metodo.permisos.modo, '--model', modelo, '--setting-sources', 'project,local', '--max-budget-usd', String(metodo.limites.dolares_por_corrida)];
  if (p.permite.length) args.push('--allowedTools', ...p.permite);
  if (p.niega.length) args.push('--disallowedTools', ...p.niega);
  // Las reglas de empresa del agente, al día antes de abrirlo (13-dic-2026). El gancho del cerebro también lo hace
  // al abrir, antes de que se lea el CLAUDE.md (comprobado sin pantalla); esto queda de respaldo, por si el gancho
  // no corre.
  const brain = paquete('brain', t.dirAgente);
  if (brain) await correr(process.execPath, [path.join(brain, 'programa', 'brain.mjs'), 'reglas'], { cwd: t.dirAgente, env: entorno({}), minutos: 1 });
  const guion = /\.m?js$/i.test(exe);
  const r = await correr(guion ? process.execPath : exe, guion ? [exe, ...args] : args, { cwd: t.dirAgente, env: entorno({ KHALA_AGENTE: t.agente, KHALA_RUTINA: t.clave }), minutos: t.minutos });
  if (r.vencio) return { ok: false, texto: `pasaron ${t.minutos} minutos y no terminó: se cortó` };
  const j = (() => { try { return JSON.parse(r.salida); } catch { return null; } })();
  const texto = j ? String(j.result || '') : (r.salida || r.error).trim();
  const negado = ((j && j.permission_denials) || []).map((d) => `${d.tool_name}: ${corto(d.tool_input && (d.tool_input.command || d.tool_input.file_path || JSON.stringify(d.tool_input)), 200)}`);
  return { ok: r.codigo === 0 && !(j && j.is_error), texto, costo: j && j.total_cost_usd, sesion: j && j.session_id, modelo, negado, faltan: p.faltan };
}

const bandeja = (agente) => { const d = dirBandeja(agente); return fs.existsSync(d) ? fs.readdirSync(d).filter((f) => f.endsWith('.md')) : []; };
const fotoDeBandejas = () => Object.fromEntries(fs.readdirSync(AGENTES).map((a) => [a, bandeja(a)]));

async function atender(t, metodo) {
  // Mientras esperaba en la fila, otro trabajo pudo recibir su bandeja: no se lo despierta para nada.
  if (t.bandeja && !bandeja(t.agente).length) { soltar(t.agente); anotar(t.clave, `no despierta a ${t.agente}: su bandeja ya está vacía`); return; }
  const e = estado.rutinas[t.clave], antes = t.principal && t.luego && t.luego.bandejas ? fotoDeBandejas() : null, inicio = reloj();
  anotar(t.clave, t.principal ? 'despierta a su agente' : 'despierta a ' + t.agente, t.motivo);
  const r = await despertar(t, metodo);
  soltar(t.agente);
  const subidas = ((estado.motor = estado.motor || {}).subidas = estado.motor.subidas || {});
  subidas[t.agente] = { ...subidas[t.agente], corrio: reloj().getTime() };
  const informe = en('corridas', dia(inicio), `${hora(inicio).replace(':', '')}-${t.agente}-${t.clave.split('/')[1]}.md`);
  fs.mkdirSync(path.dirname(informe), { recursive: true });
  fs.writeFileSync(informe, `# ${t.agente} · rutina ${t.clave}\n\n- Empezó: ${dia(inicio)} ${hora(inicio)}\n- Terminó: ${hora(reloj())}\n- Resultado: ${r.ok ? 'bien' : 'falló'}\n- Costo estimado: ${r.costo === undefined || r.costo === null ? 'sin dato' : '$' + Number(r.costo).toFixed(2)}\n- Modelo: ${r.modelo || 'sin dato'}\n- Conversación: ${r.sesion || 'sin dato'}\n- Dónde: ${r.aLaVista ? 'en la sesión abierta del agente, a la vista en la aplicación' : 'en una corrida aparte, sin ventana'}\n\n## Lo que se le negó\n\n${(r.negado || []).length ? r.negado.map((n) => '- ' + n).join('\n') : 'Nada.'}${(r.faltan || []).length ? '\n\nPermisos que no se pudieron dar, porque el paquete no está instalado en este agente:\n' + r.faltan.map((n) => '- ' + n).join('\n') : ''}\n\n## Por qué despertó\n\n${t.motivo}\n\n## Lo que se le pidió\n\n${t.instruccion}\n\n## Lo que respondió\n\n${r.texto || '(nada)'}\n`);
  anotar(t.clave, `${t.agente} ${r.ok ? 'terminó bien' : 'falló'}${(r.negado || []).length ? `, con ${r.negado.length} cosas negadas` : ''}`, r.texto);
  const rutina = t.clave.split('/')[1], datos = `${Math.max(1, Math.round((reloj() - inicio) / 60000))} min${r.costo ? `, $${Number(r.costo).toFixed(2)} estimados` : ''}`;
  // De una falla se avisa lo que el motor sabe, no lo que el agente respondió: el detalle queda en el informe.
  if (!r.ok) avisar('fallas', `Falló: ${t.agente}, ${rutina === 'bandeja' ? 'al procesar su bandeja' : `en la rutina «${rutina}»`} (${datos}).`, `Por qué despertó: ${t.motivo}\nEl informe está en el servidor: ${path.basename(informe)}`);
  if (!t.principal) return;
  e.ultima_despertada = inicio.getTime();
  if (r.ok) { e.ultimo = 'despertó bien'; e.fallas = 0; } else {
    e.ultimo = 'falló'; e.fallas = (e.fallas || 0) + 1;
    if (e.fallas >= metodo.limites.fallas_seguidas) { e.detenida = { motivo: `falló ${e.fallas} veces seguidas`, desde: dia(inicio) + ' ' + hora(inicio) }; anotar(t.clave, 'el motor la detuvo', e.detenida.motivo); avisar('fallas', `El motor detuvo la rutina «${rutina}» de ${t.agente}: ${e.detenida.motivo}.`, 'No vuelve a correr hasta que alguien la reactive desde gobernanza.'); }
  }
  e.detalle = corto(r.texto);
  if (!r.ok) return;
  if (t.avisa) publicar(t.agente, t.avisa, t.clave);
  // El informe a gerencia: la rutina lo pide con «luego.informe» y gobernanza lo aprobó. Es lo único que lleva
  // lo que el agente respondió, y va solo a donde van los avisos.
  if (t.luego && t.luego.informe === 'gerencia') {
    const cuerpo = String(r.texto || '').trim();
    // Si el agente miró y no hay nada que decir, su respuesta empieza con NADA: a gerencia no se le manda nada.
    if (/^NADA\b/.test(cuerpo)) { anotar(t.clave, 'sin nada que informar a gerencia'); return; }
    const c = await abrirCanal(avisos);
    let mal = '', como = '';
    if (!c) mal = 'el método no dice a dónde avisar';
    else if (!cuerpo) mal = 'el agente no respondió nada';
    else if (c.falta) mal = c.falta;
    else ({ mal, como } = await c.conexion.enviar({ inst, conf: c.conf, mensaje: c.conexion.informe({ texto: cuerpo, sistema: inst.sistema, agente: t.agente, rutina, datos, hora: hora(reloj()) }), plano: `${inst.sistema} · ${t.agente} · ${rutina}\n${cuerpo.length > 3800 ? cuerpo.slice(0, 3800) + '…\n(El informe completo está en el servidor.)' : cuerpo}` }));
    anotar(t.clave, mal ? 'no se pudo entregar el informe a gerencia' : 'entregó su informe a gerencia', mal || como);
  }
  // Los que siguen: los que la rutina nombra y los que recibieron un mensaje durante la corrida.
  const siguen = new Set((t.luego && t.luego.agentes) || []);
  if (antes) for (const a of Object.keys(fotoDeBandejas())) if (bandeja(a).some((f) => !(antes[a] || []).includes(f))) siguen.add(a);
  siguen.delete(t.agente);
  const despierta = [];
  for (const a of [...siguen].slice(0, metodo.limites.despertados_por_corrida)) {
    if (!fs.existsSync(path.join(AGENTES, a))) { anotar(t.clave, 'no despertó a ' + a, 'ese agente no está en este servidor'); continue; }
    if (cola.some((q) => q.agente === a && (q.bandeja || q.recoge))) { anotar(t.clave, `no despierta a ${a}: ya está en la fila para recibir su bandeja`); continue; }
    // Un agente con turno recibe en su turno. Solo lo marcado «ahora» lo despierta en el momento.
    const turno = turnos.get(a), nombrado = ((t.luego && t.luego.agentes) || []).includes(a);
    if (turno && !nombrado && !bandeja(a).filter((f) => !((antes && antes[a]) || []).includes(f)).some((f) => esAhora(a, f))) { anotar(t.clave, `no despierta a ${a}: lo que le dejó espera su turno, «${turno}»`); continue; }
    cola.push(porBandeja(t.clave, a, `${t.agente} terminó su rutina «${rutina}».`, `Te despierta la rutina «${rutina}» de ${t.agente}, que acaba de terminar.`, metodo));
    despierta.push(a);
  }
  // Si la rutina ya le entregó su informe a gerencia, no hace falta además el aviso de que terminó.
  if (t.luego && t.luego.informe) return;
  avisar('corridas', `${t.agente} terminó su rutina «${rutina}» (${datos}).${(r.negado || []).length ? ` Se le negaron ${r.negado.length} órdenes.` : ''}`, `Por qué despertó: ${corto(String(t.motivo).split(/\r?\n/)[0], 220)}${despierta.length ? '\nAhora despierta a: ' + despierta.join(', ') + '.' : ''}`);
}
// Despertar a un agente para que procese su bandeja: con los permisos de base y el modelo de base.
// Si el agente tiene turno, lo que reciba ahora lo deja anotado para ese turno, que no lo vuelve a leer.
const porBandeja = (clave, agente, motivo, quien, metodo) => { const turno = turnos.get(agente); return { clave, agente, dirAgente: path.join(AGENTES, agente), principal: false, bandeja: true, minutos: metodo.limites.minutos_maximo, motivo,
  instruccion: `[Motor de Khala. ${quien} No hay nadie delante.]\n\nRevisa tu bandeja y procesa lo que te llegó, como dice tu skill de recibir. Lo dudoso no lo guardes como cierto: déjalo anotado como pendiente para una persona. Al terminar, guarda y sube.${turno ? ` Tu rutina «${turno}» es tu turno: deja anotado lo que hiciste ahora para que entre en su próximo trabajo.` : ''}` }; };

// Las bandejas: cada cierto tiempo el motor mira qué agentes tienen un mensaje esperando y los despierta.
// Es contar archivos: no gasta mientras no haya nada. Lo enciende gobernanza en su método. Un mensaje recién
// llegado se deja reposar, porque quien lo dejó puede estar por despertar al agente él mismo.
function revisarBandejas(ahora, hoy, metodo) {
  const b = metodo.bandejas;
  if (!b.encendido) return;
  const eb = (estado.bandejas = estado.bandejas || { agentes: {} });
  if (eb.ultima && ahora.getTime() - eb.ultima < duracion(b.cada) - 5000) return;
  eb.ultima = ahora.getTime();
  for (const a of fs.readdirSync(AGENTES).sort()) {
    const todos = bandeja(a).sort(), e = (eb.agentes[a] = eb.agentes[a] || {}), turno = turnos.get(a);
    // Con turno, solo despierta por lo marcado «ahora» o por lo que ya lleva demasiado sin turno.
    const esperan = todos.filter((f) => { const edad = ahora.getTime() - fs.statSync(path.join(dirBandeja(a), f)).mtimeMs; return edad >= duracion(b.espera) && (!turno || edad >= duracion(b.sin_turno) || esAhora(a, f)); });
    if (!esperan.length) { if (!todos.length) Object.assign(e, { visto: '', aviso: '' }); continue; }
    if (e.dia !== hoy) Object.assign(e, { dia: hoy, hoy: 0 });
    const senal = marca(esperan.join('|')), clave = `${a}/bandeja`;
    const decir = (que, detalle) => { const nuevo = e.aviso !== que + senal; if (nuevo) anotar(clave, que, detalle); e.aviso = que + senal; return nuevo; };
    if (ocupado(a)) continue;
    // Si ya despertó con estos mismos mensajes y siguen ahí, no los pudo procesar solo: no se insiste.
    if (e.visto === senal) { if (decir('sigue con lo mismo en la bandeja: no se le despierta de nuevo', esperan.join(', '))) avisar('fallas', `${a} despertó y sus mensajes siguen en la bandeja: no los pudo procesar solo.`, `Mensajes: ${esperan.join(', ')}\nLo tiene que ver una persona.`); continue; }
    if (!metodo.despertar) { decir('habría despertado al agente por su bandeja', esperan.join(', ')); continue; }
    if ((e.hoy || 0) >= b.por_dia) { if (decir('llegó a su tope del día por la bandeja', `${b.por_dia} despertadas`)) avisar('topes', `${a} llegó a su tope del día por la bandeja: ${b.por_dia} despertadas.`, `Le quedan ${esperan.length} mensajes esperando hasta mañana.`); continue; }
    e.hoy = (e.hoy || 0) + 1; e.visto = senal;
    cola.push(porBandeja(clave, a, `Tiene ${esperan.length === 1 ? 'un mensaje' : esperan.length + ' mensajes'} en la bandeja desde hace más de ${b.espera}: ${esperan.join(', ')}`, 'Te despierta porque tienes mensajes esperando en tu bandeja.', metodo));
  }
}

const enMarcha = new Set();
function despachar(metodo) {
  if (repartiendo) return;
  for (let i = 0; i < cola.length && corriendo.size < metodo.limites.a_la_vez;) {
    if (corriendo.has(cola[i].agente) || leer(en('candados', cola[i].agente + '.json'))) { i++; continue; }
    const t = cola.splice(i, 1)[0];
    tomar(t.agente, t.clave);
    const p = atender(t, metodo).catch((err) => { soltar(t.agente); anotar(t.clave, 'error del motor', err.message); }).finally(() => { enMarcha.delete(p); guardar(); despachar(metodo); repartir(reloj(), metodo); });
    enMarcha.add(p);
  }
}

// ---- el reparto: los mensajes que un agente le dejó a otro ----
// Lo hace el cartero, que es un programa y no gasta. Viene encendido: toda empresa lo necesita para que un
// mensaje llegue aunque quien lo escribió no tenga en su computadora al agente de destino. Corre cuando ningún
// agente está corriendo, y mientras reparte el motor no despierta a nadie: los dos tocan las mismas carpetas.
// Solo anota cuando repartió algo o cuando algo cambió para mal.
let repartiendo = null;
function repartir(ahora, metodo) {
  const r = metodo.reparto, er = (estado.reparto = estado.reparto || {});
  if (!r.encendido || repartiendo || corriendo.size || cola.length || debeIrse()) return; // con el relevo pendiente no empieza a repartir
  if (er.ultima && ahora.getTime() - er.ultima < duracion(r.cada) - 5000) return;
  er.ultima = ahora.getTime();
  const otros = fs.readdirSync(en('candados')).map((f) => f.replace(/\.json$/, ''));
  const p = correr(process.execPath, [path.join(AQUI, 'cartero.mjs'), '--agentes', AGENTES, '--cuidar', ...(otros.length ? ['--ocupados', otros.join(',')] : [])], { cwd: inst.raiz, env: entorno({}), minutos: 15 })
    .then((res) => {
      const parte = (titulo) => { const m = res.salida.match(new RegExp('^' + titulo + ': (\\d+)\\r?\\n((?:  .*\\r?\\n?)*)', 'm')); return m ? { n: Number(m[1]), lineas: m[2].trim() } : { n: 0, lineas: '' }; };
      const entregados = parte('Entregados'), no = parte('No entregados'), fallas = parte('Fallas'), hoy = dia(reloj());
      if (er.dia !== hoy) Object.assign(er, { dia: hoy, hoy: 0 });
      er.hoy = (er.hoy || 0) + entregados.n;
      if (entregados.n) anotar('motor/reparto', `repartió ${entregados.n === 1 ? 'un mensaje' : entregados.n + ' mensajes'}`, entregados.lineas);
      if (no.n) { anotar('motor/reparto', no.n === 1 ? 'un mensaje no se pudo entregar' : `${no.n} mensajes no se pudieron entregar`, no.lineas); avisar('fallas', 'El reparto no pudo entregar un mensaje entre agentes.', no.lineas); }
      const mal = res.vencio ? 'el reparto tardó demasiado y se cortó' : fallas.n ? fallas.lineas : res.codigo ? corto(res.error || res.salida || 'el cartero terminó con error') : '';
      if (mal && er.falla !== mal) { anotar('motor/reparto', 'el reparto tuvo fallas', mal); avisar('fallas', 'El reparto de mensajes entre agentes tuvo fallas.', mal); }
      Object.assign(er, { falla: mal, ultimo: mal ? 'con fallas' : entregados.n ? `repartió ${entregados.n}` : 'nada que repartir' });
    })
    .finally(() => { repartiendo = null; enMarcha.delete(p); guardar(); despachar(metodo); });
  repartiendo = p; enMarcha.add(p);
}

// ---- lo que vigila cada conexión ----
// Una conexión puede traer un programa vigilar.mjs: el motor lo llama en cada pasada para que mire lo suyo y
// avise si hace falta, y le pide una línea para la tabla. El motor no sabe qué vigila cada una.
let vigias = null;
async function cargarVigias() {
  if (vigias) return vigias;
  vigias = [];
  for (const nombre of conexionesJunto()) {
    const archivo = path.join(conexionDe(nombre) || '', 'vigilar.mjs');
    if (!fs.existsSync(archivo)) continue;
    try { vigias.push({ nombre, ...(await import(pathToFileURL(archivo).href)) }); } catch (e) { anotar('motor', `no se pudo cargar lo que vigila la conexión ${nombre}`, e.message); }
  }
  return vigias;
}
async function vigilarConexiones(ahora) {
  for (const v of await cargarVigias()) {
    try { if (v.vigilar) v.vigilar({ inst, ahora, leer, anotar, avisar, guardado: (estado[v.nombre] = estado[v.nombre] || {}) }); } catch (e) { anotar(v.nombre, 'falló su vigilancia', e.message); }
  }
}

// El turno del agente recibe primero su bandeja, y usa lo recibido en su trabajo.
const tarea = (x, hallazgo, metodo) => { const n = x.rutina.recoge_bandeja ? bandeja(x.agente).length : 0; return { clave: x.clave, agente: x.agente, dirAgente: x.dirAgente, principal: true, recoge: !!x.rutina.recoge_bandeja, avisa: x.rutina.avisa, luego: x.rutina.luego, motivo: hallazgo, minutos: x.rutina.despierta.minutos || metodo.limites.minutos_maximo, modelo: x.rutina.despierta.modelo, donde: x.rutina.despierta.donde, permite: x.rutina.despierta.permite,
  instruccion: `[Motor de Khala. Te despierta tu rutina «${x.rutina.nombre}». No hay nadie delante: lo dudoso no se hace, se anota.]\n\n${n ? `Antes de lo demás: tienes ${n === 1 ? 'un mensaje' : n + ' mensajes'} en tu bandeja. Recíbelos como dice tu skill de recibir, y usa lo recibido en este trabajo. Usa también lo que dejaste anotado al recibir algo urgente desde tu último turno.\n\n` : ''}${x.rutina.despierta.instruccion}\n\nLo que encontró el revisor:\n${hallazgo}` }; };
// Si la rutina es el turno del agente y su bandeja tiene mensajes, despierta aunque sus revisores no vean nada.
const hayQueRecibir = (x) => x.rutina.recoge_bandeja && x.rutina.despierta && bandeja(x.agente).length > 0;

// Correr una rutina ya, a mano: para probarla o para no esperar su hora. No mira el horario ni el interruptor
// de despertar, pero sí que esté bien escrita, aprobada y con su agente libre.
async function ahora() {
  const metodo = leerMetodo(AGENTES), x = leerRutinas(AGENTES, metodo).find((r) => r.clave === resto[0]);
  avisos = metodo.avisos;
  if (metodo.falta) fallar('gobernanza todavía no tiene el método de rutinas.');
  if (!x) fallar('no existe esa rutina: ' + (resto[0] || '(falta el nombre)'));
  if (!['activa', 'pausada'].includes(x.situacion)) fallar(`no se puede correr: está ${x.situacion}${x.motivos.length ? ' (' + x.motivos.join('; ') + ')' : ''}.`);
  if (ocupado(x.agente)) fallar(`${x.agente} está ocupado con otra corrida.`);
  estado.rutinas[x.clave] = estado.rutinas[x.clave] || {};
  turnos = calcularTurnos(leerRutinas(AGENTES, metodo));
  let hallazgo = 'La corrió una persona a mano.';
  if (revisores(x.rutina).length) {
    const rv = await revisar(x);
    if (rv.error) fallar('el revisor dio error: ' + rv.error);
    for (const a of rv.avisa) publicar(x.agente, a, x.clave);
    if (rv.nada && !hayQueRecibir(x)) { anotar(x.clave, 'corrida a mano: nada nuevo'); if (x.rutina.avisa) publicar(x.agente, x.rutina.avisa, x.clave); return console.log('El revisor dice que no hay nada que hacer: no se despertó a nadie.'); }
    hallazgo = rv.nada ? `Tus revisores no encontraron nada nuevo, pero tienes mensajes en tu bandeja: ${bandeja(x.agente).join(', ')}` : rv.salida;
  }
  if (!x.rutina.despierta) { anotar(x.clave, 'corrida a mano: corrió su programa', hallazgo); if (x.rutina.avisa) publicar(x.agente, x.rutina.avisa, x.clave); return console.log(hallazgo); }
  anotar(x.clave, 'corrida a mano');
  cola.push(tarea(x, hallazgo, metodo));
  despachar(metodo);
  while (enMarcha.size) await Promise.race(enMarcha);
  await Promise.allSettled([...enviando]);
  console.log('Terminó. El informe está en ' + en('corridas', dia(reloj())));
}

// ---- el permiso de las conexiones, publicado solo ----
// Gobernanza decide qué agente usa cada conexión y lo escribe en su archivo de permisos, que solo llega al
// servidor y a gerencia. Las demás computadoras leen la copia publicada en el cerebro de empresa. El motor la
// mantiene al día: cuando esa sección cambia y gobernanza ya la guardó, corre «agente.mjs publicar-permisos».
// Si no puede, lo anota, avisa una vez y vuelve a intentar a los diez minutos. Con el motor quieto no publica:
// queda la orden a mano. Una empresa que nunca repartió una conexión no recibe ningún archivo.
function publicarPermisos(ahora) {
  const dirG = path.join(AGENTES, 'sistema-gobernanza'), archivo = path.join(dirG, 'datos', 'permisos.yaml'), copia = path.join(AGENTES, ...PERMISOS_PUBLICADOS);
  if (!fs.existsSync(archivo) || !fs.existsSync(path.join(AGENTES, PERMISOS_PUBLICADOS[0], 'brain', 'CEREBRO.md'))) return;
  const m = estado.motor, seccion = seccionDeConexiones(fs.readFileSync(archivo, 'utf8')), vista = marca(seccion);
  if (m.permisos === vista && fs.existsSync(copia)) return;
  if (!seccion && !fs.existsSync(copia)) { m.permisos = vista; return; }
  if (m.permisos_intentada === vista && ahora.getTime() - (m.permisos_intento || 0) < 10 * 60000) return;
  if (ocupado(PERMISOS_PUBLICADOS[0])) return;
  const sinGuardar = spawnSync('git', ['status', '--porcelain', '--', 'datos/permisos.yaml'], { cwd: dirG, encoding: 'utf8', windowsHide: true });
  if (sinGuardar.status === 0 && sinGuardar.stdout.trim()) {
    if (m.permisos_espera !== vista) anotar('motor', 'el permiso de las conexiones cambió y gobernanza no lo ha guardado: se publica cuando lo guarde');
    m.permisos_espera = vista;
    return;
  }
  Object.assign(m, { permisos_intento: ahora.getTime(), permisos_intentada: vista, permisos_espera: '' });
  const r = spawnSync(process.execPath, [path.join(AQUI, 'agente.mjs'), 'publicar-permisos'], { cwd: inst.raiz, encoding: 'utf8', windowsHide: true, timeout: 120000, env: { ...process.env, CLAUDE_PROJECT_DIR: '', KHALA_AGENTE: '' } });
  const salida = ((r.stdout || '') + '\n' + (r.stderr || '')).trim();
  if (r.status === 0 && !/FALTA/.test(salida)) {
    if (!/ya estaba publicado/.test(salida)) anotar('motor', 'publicó el permiso de las conexiones en el cerebro de empresa');
    Object.assign(m, { permisos: vista, permisos_fallo: '' });
    return;
  }
  anotar('motor', 'no pudo publicar el permiso de las conexiones', salida);
  if (m.permisos_fallo !== vista) avisar('fallas', 'El motor no pudo publicar el permiso de las conexiones en el cerebro de empresa.', salida + '\n\nMientras tanto, las computadoras de las personas siguen con el permiso anterior. El motor vuelve a intentar cada diez minutos.');
  m.permisos_fallo = vista;
}

// ---- lo que un agente guardó y no llegó a GitHub ----
// Una corrida puede terminar bien y su trabajo quedarse solo en el servidor: GitHub pide iniciar sesión y no hay
// nadie delante, o rechaza la subida. El agente lo dice en su informe, que nadie lee (pasó del 14 al 15-dic-2026).
// Por eso el motor lo mira él mismo: después de cada corrida cuenta los commits sin subir de ese agente. Espera
// diez minutos desde el commit, porque el cerebro termina de guardar y subir después de cerrada la sesión. Anota
// cada agente una vez y avisa como «fallas», a lo más una vez al día y con la lista entera: si GitHub deja de
// aceptar, falla en todos a la vez. Cuando sube, lo anota y se olvida. El motor no sube nada por su cuenta.
const ESPERA_SUBIDA = 10 * 60000;
const git = (dir, args, segundos) => spawnSync('git', args, { cwd: dir, encoding: 'utf8', windowsHide: true, timeout: segundos * 1000, env: { ...process.env, GIT_TERMINAL_PROMPT: '0', GCM_INTERACTIVE: 'never', LC_ALL: 'C' } });
// Las fechas de los commits que faltan subir. null si no se puede saber: no es un repositorio o no tiene a dónde subir.
function sinSubir(dir) {
  if (!fs.existsSync(path.join(dir, '.git'))) return null;
  const r = git(dir, ['log', '--format=%ct', '@{u}..HEAD'], 15);
  return r.status === 0 ? r.stdout.split(/\s+/).filter(Boolean).map((s) => Number(s) * 1000) : null;
}
// Por qué no sube, preguntándole a GitHub con un ensayo que no cambia nada.
function porQueNoSube(dir) {
  const r = git(dir, ['push', '--dry-run'], 30), dice = `${r.stderr || ''}\n${r.stdout || ''}`;
  if (r.status === 0) return 'GitHub ya la acepta: falta volver a subir';
  if (r.error && r.error.code === 'ETIMEDOUT') return 'GitHub no respondió a tiempo';
  if (/could not read (Username|Password)|Authentication failed|terminal prompts disabled|cancell?ed dialog|interactivity has been disabled/i.test(dice)) return 'GitHub pide iniciar sesión en el servidor';
  if (/\[rejected\]|non-fast-forward|fetch first/i.test(dice)) return 'en GitHub hay cambios que el servidor no tiene';
  if (/Could not resolve host|Failed to connect|unable to access/i.test(dice)) return 'el servidor no llega a GitHub';
  return corto(dice.replace(/\/\/[^\s/@]*@/g, '//'), 200) || 'no se sabe por qué';
}
const guardados = (n) => (n === 1 ? '1 cambio guardado' : `${n} cambios guardados`);
function revisarSubidas(ahora, hoy) {
  const m = estado.motor, pendientes = m.subidas || {};
  for (const [a, p] of Object.entries(pendientes)) {
    if (ocupado(a)) continue;
    const fechas = sinSubir(path.join(AGENTES, a));
    if (!fechas || !fechas.length) {
      if (p.motivo) anotar('motor/subidas', `${a} ya no tiene nada sin subir a GitHub`);
      if (p.motivo || !fechas || ahora - p.corrio >= ESPERA_SUBIDA) delete pendientes[a];
      continue;
    }
    p.cuantos = fechas.length;
    if (p.motivo || ahora - Math.min(...fechas) < ESPERA_SUBIDA) continue;
    p.motivo = porQueNoSube(path.join(AGENTES, a));
    anotar('motor/subidas', `${a} tiene trabajo sin subir a GitHub`, `${guardados(p.cuantos)}: ${p.motivo}`);
  }
  const lista = Object.entries(pendientes).filter(([, p]) => p.motivo);
  if (!lista.length || m.subidas_aviso === hoy) return;
  m.subidas_aviso = hoy;
  avisar('fallas', lista.length === 1 ? `El trabajo de ${lista[0][0]} no está llegando a GitHub.` : `El trabajo de ${lista.length} agentes no está llegando a GitHub.`,
    `${lista.slice(0, 5).map(([a, p]) => `${a}: ${guardados(p.cuantos)}. ${p.motivo.charAt(0).toUpperCase() + p.motivo.slice(1)}.`).join('\n')}${lista.length > 5 ? `\nY ${lista.length - 5} más: motor.mjs tabla los dice todos.` : ''}\n\nNo se perdió nada: está guardado en el servidor, pero las demás computadoras no lo ven. Si GitHub pide iniciar sesión, hay que entrar en el servidor y conectar la cuenta.`);
}

// ---- los pedidos de llaves, atendidos solos ----
// La computadora de una persona deja su pedido de llaves en el repositorio de instalación de la empresa. En cada
// pasada el motor corre «instalar.mjs atender», que arma el paquete de quien lo pidió y lo sube cifrado. Lo que
// entrega y lo que rechaza queda anotado aquí, y se avisa si el método tiene «llaves» entre sus avisos. Solo en
// el servidor de una instalación con la forma nueva; con el motor en pausa no atiende.
function atenderPedidos() {
  const m = estado.motor;
  if (!inst.todo.servidor || !fs.existsSync(path.join(inst.raiz, 'khala', 'instalacion', '.git'))) return;
  const r = spawnSync(process.execPath, [process.env.KHALA_INSTALAR || path.join(AQUI, 'instalar.mjs'), 'atender'], { cwd: inst.raiz, encoding: 'utf8', windowsHide: true, timeout: 5 * 60000, env: { ...process.env, CLAUDE_PROJECT_DIR: '', KHALA_AGENTE: '' } });
  const salida = ((r.stdout || '') + '\n' + (r.stderr || '')).trim();
  for (const l of salida.split(/\r?\n/)) {
    // El primer renglón llega sin su sangría, porque la salida se recorta.
    const entrega = l.match(/^ {0,2}bien {3}(llaves de .+)$/), rechazo = l.match(/^ {0,2}aviso {2}(pedido n\.º .+)$/);
    if (entrega) { anotar('motor', 'entregó llaves', entrega[1]); avisar('llaves', 'El servidor entregó llaves a una computadora.', entrega[1]); }
    if (rechazo) { anotar('motor', 'rechazó un pedido de llaves', rechazo[1]); avisar('llaves', 'El servidor rechazó un pedido de llaves.', rechazo[1]); }
  }
  if (r.status === 0) { m.pedidos_fallo = ''; return; }
  const falla = salida.split(/\r?\n/).filter((l) => /FALTA|^instalar: /.test(l)).join(' · ').slice(0, 600) || 'el programa terminó con error';
  if (m.pedidos_fallo !== falla) { anotar('motor', 'no pudo atender los pedidos de llaves', falla); avisar('fallas', 'El motor no pudo atender los pedidos de llaves.', falla + '\n\nVuelve a intentar en cada pasada. A mano: instalar.mjs atender'); }
  m.pedidos_fallo = falla;
}

// ---- la versión de Khala del servidor, al día sola ----
// Una vez al día el motor mira si la empresa aprobó una versión de Khala distinta de la que usa el servidor y,
// si es así, la baja y hace que Claude la use: «actualizar.mjs al-dia». Solo en una instalación con la forma
// nueva, donde la versión aprobada está escrita en khala\instalacion; en las demás no hace nada. Cuando el
// servidor cambia de versión lo anota y avisa, y dice qué pasa con el motor mismo: se releva solo (más abajo).
const ACTUALIZAR = process.env.KHALA_ACTUALIZAR || path.join(AQUI, 'actualizar.mjs');
function revisarVersion(ahora) {
  const m = estado.motor;
  if (path.basename(path.dirname(inst.archivo)) !== 'instalacion' || path.basename(path.dirname(path.dirname(inst.archivo))) !== 'khala') return;
  if (ahora.getTime() - (m.version_revisada || 0) < 24 * 3600000) return;
  m.version_revisada = ahora.getTime();
  const r = spawnSync(process.execPath, [ACTUALIZAR, 'al-dia', '--instalacion', inst.raiz], { encoding: 'utf8', windowsHide: true, timeout: 30 * 60000, env: { ...process.env, CLAUDE_PROJECT_DIR: '', KHALA_AGENTE: '' } });
  const salida = ((r.stdout || '') + '\n' + (r.stderr || '')).trim(), nueva = (salida.match(/esta computadora usa Khala (\d+\.\d+\.\d+)/) || [])[1];
  if (r.status !== 0) { anotar('motor', 'no pudo poner al día la versión de Khala', salida); if (m.version_fallo !== salida) avisar('fallas', 'El motor no pudo poner al día la versión de Khala del servidor.', salida + '\n\nVuelve a intentar mañana, o a mano: actualizar.mjs al-dia'); m.version_fallo = salida; return; }
  m.version_fallo = '';
  if (!nueva) return;
  const propia = versionPropia(AQUI, inst);
  const sigue = orden !== 'encender' ? 'El motor y el panel que estén encendidos desde khala\\versiones se relevan solos al ver el cambio.'
    : !propia ? 'Este motor no corre desde khala\\versiones y no se releva solo: para que tome la versión nueva hay que apagarlo y encenderlo con khala\\arrancar.mjs.'
      : propia === nueva ? 'Este motor ya corre con esa versión.'
        : `${enCalma() ? 'El motor se releva solo ahora, en esta misma pasada' : 'El motor se relevará solo en cuanto termine lo que está corriendo'}, y el panel dentro de un minuto: no hay que reiniciar nada.`;
  anotar('motor', `el servidor pasó a Khala ${nueva}`, sigue);
  avisar('fallas', `El servidor pasó a Khala ${nueva}, la versión que aprobó la empresa.`, 'Los agentes la toman al abrir su próxima sesión. ' + sigue);
}

// ---- el relevo: el motor se reemplaza solo cuando el servidor cambia de versión ----
// El motor encendido corre con la versión de Khala con que arrancó. Cuando khala\en-uso.json dice otra, porque
// él mismo corrió «al-dia» o porque alguien la cambió a mano, enciende a su reemplazo con el arranque estable y
// termina. Vale solo para el motor encendido desde khala\versiones\<versión>\ de una instalación con la forma
// nueva (relevo.mjs): el que corre desde el taller, una «vuelta» o una instalación con la forma de antes no se
// releva.
//
// Nunca corta un trabajo. Desde que ve el cambio no empieza nada nuevo: no revisa rutinas, no mira bandejas y
// no reparte; solo despacha lo que ya estaba en la fila. Se releva en la primera pasada en que está en calma:
// sin corridas en marcha, sin nada en la fila, sin candados suyos y sin el cartero repartiendo. Lo que quedó sin
// revisar lo revisa el motor nuevo al arrancar, con el mismo estado. Una rutina de hora fija tiene dos horas de
// margen, y una corrida dura como mucho lo que gobernanza permite (30 minutos, si no dice otra cosa): no se pierde ninguna.
//
// El cruce con «ya hay un motor encendido». El testigo es motor.json: dice qué proceso es el motor, y un motor
// que arranca y ve ahí a otro vivo se cierra. Para relevarse, el que se va escribe en motor.json una marca al
// azar y enciende al nuevo con «--releva <marca>». Solo quien trae esa marca le puede quitar el testigo a un
// motor vivo; cualquier otro que arranque en ese momento, como el de la tarea programada de cada diez minutos,
// ve un motor vivo y se cierra, igual que siempre. El que se va no termina hasta ver en motor.json a otro
// proceso vivo: así el testigo nunca queda en manos de un proceso muerto, que dejaría pasar a dos a la vez, y
// mientras espera ya no hace pasadas, así que nunca trabajan dos. Si en medio minuto nadie tomó el testigo, el
// que se iba borra la marca, lo anota, avisa y sigue trabajando con su versión; prueba otra vez a la hora. Y un
// motor que alguna vez ve el testigo en manos de otro motor vivo se cierra en su primer momento de calma.
//
// Las pruebas ponen KHALA_RELEVO (un archivo donde se anota la orden que se lanzaría, sin lanzarla),
// KHALA_RELEVO_ESPERA (cuánto espera al nuevo, en milisegundos) y KHALA_MOTOR_PASO (cada cuánto es una pasada).
const PASO = Number(process.env.KHALA_MOTOR_PASO) || 0, ESPERA_DEL_RELEVO = Number(process.env.KHALA_RELEVO_ESPERA) || 30000;
let cedido = false, esperaCalma = '';
const sinRelevo = { a: '', desde: 0 }; // el último relevo que no salió: a esa versión no se insiste hasta una hora después
const enCalma = () => !corriendo.size && !cola.length && !repartiendo && !enMarcha.size && !fs.readdirSync(en('candados')).some((f) => (leer(en('candados', f)) || {}).pid === process.pid);
// Por qué tiene que irse este motor, o null: { cedido } si el testigo lo tiene otro, { de, a } si cambió la versión.
function debeIrse() {
  if (orden !== 'encender') return null;
  if (cedido) return { cedido };
  const r = relevoPendiente(AQUI, inst);
  return r && !(sinRelevo.a === r.a && Date.now() - sinRelevo.desde < 3600000) ? r : null;
}
async function relevarse() {
  const visto = leer(en('motor.json')), otroVivo = (d) => !!d && d.pid !== process.pid && vive(d.pid);
  if (otroVivo(visto)) cedido = true;
  const r = debeIrse();
  if (!r) { esperaCalma = ''; return; }
  if (!enCalma()) {
    const que = r.cedido ? 'otro' : r.a;
    if (esperaCalma !== que) anotar('motor', r.cedido ? 'hay otro motor encendido: este se cierra en cuanto termine lo que está corriendo' : `se relevará para arrancar con Khala ${r.a} en cuanto termine lo que está corriendo`, 'mientras tanto no empieza nada nuevo');
    esperaCalma = que;
    return;
  }
  await Promise.allSettled([...enviando]); // los avisos que estaban saliendo
  if (r.cedido) { anotar('motor', 'se cierra: hay otro motor encendido', `el testigo, motor.json, lo tiene el proceso ${visto.pid}`); process.exit(0); }
  guardar();
  const marcaDelRelevo = crypto.randomBytes(8).toString('hex'), mio = { pid: process.pid, desde: (visto && visto.pid === process.pid && visto.desde) || new Date().toISOString() };
  escribir(en('motor.json'), { ...mio, relevo: { marca: marcaDelRelevo, de: r.de, a: r.a, desde: new Date().toISOString() } });
  anotar('motor', `se releva para arrancar con Khala ${r.a}`, `corría con la ${r.de}`);
  // El reemplazo escribe su registro él mismo («--registro»): la orden no abre ningún archivo, así que arranca
  // aunque este motor tenga tomado el suyo.
  let mal = encenderSuelto(inst, 'motor', ['encender', '--instalacion', inst.raiz, '--releva', marcaDelRelevo, '--registro']);
  for (const tope = Date.now() + ESPERA_DEL_RELEVO; !mal && Date.now() < tope;) {
    if (otroVivo(leer(en('motor.json')))) process.exit(0); // el nuevo tomó el testigo
    await new Promise((ok) => setTimeout(ok, 200));
  }
  if (otroVivo(leer(en('motor.json')))) process.exit(0);
  // Nadie tomó el testigo: se queda con él, sin la marca, y sigue trabajando.
  escribir(en('motor.json'), mio);
  Object.assign(sinRelevo, { a: r.a, desde: Date.now() });
  mal = mal || `el motor nuevo no tomó el lugar en ${Math.round(ESPERA_DEL_RELEVO / 1000)} segundos`;
  anotar('motor', `no pudo relevarse: sigue con Khala ${r.de}`, mal + '. Lo intenta otra vez en una hora');
  const m = (estado.motor = estado.motor || {});
  if (m.relevo_fallo !== r.a) avisar('fallas', `El motor no pudo relevarse para arrancar con Khala ${r.a}: sigue trabajando con la ${r.de}.`, mal + '\n\nLo intenta otra vez solo, en una hora. Para no esperar: apagarlo en un momento sin corridas y encenderlo con khala\\arrancar.mjs.');
  m.relevo_fallo = r.a;
  guardar();
}

async function pasada() {
  const ahora = reloj(), hoy = dia(ahora), metodo = leerMetodo(AGENTES);
  avisos = metodo.avisos;
  const motor = (estado.motor = estado.motor || {});
  motor.ultima_pasada = ahora.getTime();
  const quieto = fs.existsSync(en('pausa')) ? 'está en pausa' : metodo.falta ? 'gobernanza todavía no tiene el método de rutinas: nada corre' : !metodo.encendido ? 'el método de gobernanza lo tiene apagado' : '';
  if (motor.quieto !== quieto) anotar('motor', quieto || 'en marcha', metodo.despertar ? '' : quieto ? '' : 'solo anota: no despierta a nadie');
  motor.quieto = quieto; motor.despierta = metodo.despertar;
  // Con el relevo pendiente no se empieza nada nuevo: solo sale lo que ya estaba en la fila.
  if (debeIrse()) { if (!quieto) despachar(metodo); return guardar(); }
  await vigilarConexiones(ahora);
  if (!fs.existsSync(en('pausa'))) atenderPedidos(); // las llaves de una computadora nueva no esperan a que haya rutinas
  if (quieto) return guardar();
  publicarPermisos(ahora);
  revisarSubidas(ahora, hoy);
  revisarVersion(ahora);
  if (debeIrse()) return guardar(); // el servidor acaba de cambiar de versión: esta pasada ya no empieza nada
  if (repartiendo) return guardar(); // el cartero está repartiendo: esta pasada no revisa ni despierta a nadie

  const rutinas = leerRutinas(AGENTES, metodo);
  turnos = calcularTurnos(rutinas);
  for (const clave of Object.keys(estado.rutinas)) if (!rutinas.some((x) => x.clave === clave)) { anotar(clave, 'la rutina ya no existe'); delete estado.rutinas[clave]; }
  for (const x of rutinas) {
    const e = (estado.rutinas[x.clave] = estado.rutinas[x.clave] || {});
    const vista = x.situacion + ':' + (x.huella || '');
    if (e.vista !== vista) {
      anotar(x.clave, e.vista ? 'cambió: ' + x.situacion : 'rutina nueva: ' + x.situacion, x.motivos.join('; '));
      if (['por aprobar', 'mal escrita'].includes(x.situacion)) avisar('aprobaciones', `La rutina «${path.basename(x.archivo, '.json')}» de ${x.agente} ${x.situacion === 'por aprobar' ? 'espera la aprobación de gobernanza' : 'está mal escrita y no corre'}.`, x.motivos.join('; '));
    }
    e.vista = vista;
    if (e.dia !== hoy) Object.assign(e, { dia: hoy, revisiones_hoy: 0, despertadas_hoy: 0 });
    if (x.situacion !== 'activa' || e.detenida) continue;
    const horario = tocaCual(x.rutina, e.ultima_revision, ahora);
    if (!horario || ocupado(x.agente)) continue;
    // La espera: a esa hora no corre hasta que lleguen los avisos que necesita, o hasta su hora tope.
    let faltan = [];
    if (horario.espera) {
      const listos = avisosDeHoy(), [hh, mm] = horario.espera.hasta.split(':').map(Number), tope = new Date(ahora);
      tope.setHours(hh, mm, 0, 0);
      faltan = horario.espera.avisos.filter((a) => !listos[a]);
      if (faltan.length && ahora < tope) {
        const que = `${hoy} ${faltan.join(' ')}`;
        if (e.esperando !== que) anotar(x.clave, `espera ${faltan.map((a) => '«' + a + '»').join(' y ')}`, `hasta las ${horario.espera.hasta}`);
        e.esperando = que;
        continue;
      }
      if (faltan.length) anotar(x.clave, 'llegó su hora tope: corre sin esperar más', `faltó ${faltan.map((a) => '«' + a + '»').join(' y ')}`);
      e.esperando = '';
    }
    const nota = faltan.length ? `\n\nA tu hora tope, las ${horario.espera.hasta}, todavía faltaba ${faltan.map((a) => '«' + a + '»').join(' y ')}. Trabaja con lo que hay y dilo en tu respuesta.` : '';
    e.ultima_revision = ahora.getTime();
    e.revisiones_hoy++;
    let hallazgo = 'Le toca por horario.';
    if (revisores(x.rutina).length) {
      const rv = await revisar(x);
      if (rv.error) { if (anotarSiCambia(e, x.clave, 'error del revisor', rv.error)) avisar('fallas', `El revisor de la rutina «${x.rutina.nombre}» de ${x.agente} da error.`, rv.error); continue; }
      for (const a of rv.avisa) publicar(x.agente, a, x.clave);
      if (rv.nada && !hayQueRecibir(x)) { anotarSiCambia(e, x.clave, 'nada nuevo', ''); e.senal = ''; e.repetidas = 0; if (x.rutina.avisa) publicar(x.agente, x.rutina.avisa, x.clave); continue; }
      hallazgo = rv.nada ? `Tus revisores no encontraron nada nuevo, pero tienes mensajes en tu bandeja: ${bandeja(x.agente).join(', ')}` : rv.salida;
    }
    hallazgo += nota;
    if (!x.rutina.despierta) { anotarSiCambia(e, x.clave, 'corrió su programa', hallazgo); if (x.rutina.avisa) publicar(x.agente, x.rutina.avisa, x.clave); continue; }
    const tope = x.rutina.tope_diario || metodo.limites.despertadas_por_dia, senal = marca(hallazgo);
    if (!metodo.despertar) {
      // Solo anota. Cuenta lo que habría despertado, una vez por cada hallazgo distinto.
      if (e.senal !== senal || e.ultimo !== 'habría despertado') { anotar(x.clave, 'habría despertado a su agente', hallazgo); e.habria_hoy = (e.habria_dia === hoy ? e.habria_hoy || 0 : 0) + 1; e.habria_dia = hoy; }
      Object.assign(e, { senal, ultimo: 'habría despertado', detalle: corto(hallazgo) });
      continue;
    }
    if (e.despertadas_hoy >= tope) { if (anotarSiCambia(e, x.clave, 'llegó a su tope del día', `${tope} despertadas`)) avisar('topes', `La rutina «${x.rutina.nombre}» de ${x.agente} llegó a su tope del día: ${tope} despertadas.`, `Lo que encontró el revisor queda sin atender hasta mañana:\n${hallazgo}`); continue; }
    if (x.rutina.revisor && e.senal === senal && e.ultimo === 'despertó bien') {
      // El agente ya corrió con este mismo hallazgo y el revisor sigue viendo lo mismo: algo no cierra.
      e.repetidas = (e.repetidas || 0) + 1;
      if (e.repetidas >= 2) { e.detenida = { motivo: 'el agente corrió dos veces y el revisor sigue encontrando lo mismo', desde: hoy + ' ' + hora(ahora) }; anotar(x.clave, 'el motor la detuvo', e.detenida.motivo); avisar('fallas', `El motor detuvo la rutina «${x.rutina.nombre}» de ${x.agente}: ${e.detenida.motivo}.`, 'No vuelve a correr hasta que alguien la reactive desde gobernanza.'); continue; }
    } else e.repetidas = 0;
    e.senal = senal;
    e.despertadas_hoy++;
    cola.push(tarea(x, hallazgo, metodo));
  }
  revisarBandejas(ahora, hoy, metodo);
  despachar(metodo);
  repartir(ahora, metodo);
  guardar();
}

// ---- lo que se ve ----
const cuandoFue = (ms, ahora) => (!ms ? 'nunca' : dia(new Date(ms)) === dia(ahora) ? 'hoy ' + hora(new Date(ms)) : dia(new Date(ms)) + ' ' + hora(new Date(ms)));
async function tabla() {
  const ahora = reloj(), metodo = leerMetodo(AGENTES), rutinas = leerRutinas(AGENTES, metodo), m = estado.motor || {}, otro = leer(en('motor.json'));
  const encendido = otro && vive(otro.pid) && m.ultima_pasada && ahora - m.ultima_pasada < 5 * 60000;
  console.log(`Motor: ${encendido ? 'encendido' : 'apagado'} · última pasada: ${cuandoFue(m.ultima_pasada, ahora)}${m.quieto ? ' · ' + m.quieto : ''} · ${metodo.despertar ? 'despierta a los agentes' : 'solo anota, no despierta a nadie'}`);
  console.log(`Límites de gobernanza: no más seguido que cada ${metodo.limites.cada_minimo}, hasta ${metodo.limites.despertadas_por_dia} despertadas al día por rutina, ${metodo.limites.minutos_maximo} minutos por corrida, ${metodo.limites.a_la_vez} agentes a la vez.`);
  const esperan = fs.readdirSync(AGENTES).filter((a) => bandeja(a).length).map((a) => `${a} (${bandeja(a).length})`);
  console.log(`Avisos: ${canalDe(metodo.avisos) ? `por ${nombreCanal(metodo.avisos)}, de ${(metodo.avisos.cuando || []).join(', ') || 'nada'}` : 'el motor no avisa a nadie'}.${m.aviso_mal ? ' El último no salió: ' + m.aviso_mal + '.' : ''}`);
  console.log(`Bandejas: ${metodo.bandejas.encendido ? `el motor las mira cada ${metodo.bandejas.cada} y despierta a quien tenga un mensaje desde hace más de ${metodo.bandejas.espera}, hasta ${metodo.bandejas.por_dia} veces al día por agente` : 'el motor no las mira'}. Con mensajes ahora: ${esperan.join(', ') || 'ninguno'}.\n`);
  const conTurno = [...calcularTurnos(rutinas)].map(([a, r]) => `${a} («${r}»)`), dados = Object.entries(avisosDeHoy()).map(([a, h]) => `${a} a las ${h}`);
  console.log(`Turnos de bandeja: ${conTurno.length ? `${conTurno.join(', ')}. Lo que les llega «en su turno» espera esa rutina; lo «ahora», no; lo que lleva más de ${metodo.bandejas.sin_turno} se recibe igual` : 'ningún agente tiene turno: las bandejas se reciben como llegan'}.`);
  console.log(`Avisos entre rutinas hoy: ${dados.join(', ') || 'ninguno todavía'}.\n`);
  const faltan = Object.entries(m.subidas || {}).filter(([, p]) => p.motivo);
  if (faltan.length) console.log(`Sin subir a GitHub: ${faltan.map(([a, p]) => `${a} (${guardados(p.cuantos)}: ${p.motivo})`).join(', ')}.\n`);
  const er = estado.reparto || {};
  console.log(`Reparto de mensajes entre agentes: ${metodo.reparto.encendido ? `cada ${metodo.reparto.cada}. Última vez: ${cuandoFue(er.ultima, ahora)}${er.ultimo ? ', ' + er.ultimo : ''}${er.dia === dia(ahora) && er.hoy ? `. Hoy repartió ${er.hoy}` : ''}` : 'apagado'}.${er.falla ? ' Falla: ' + corto(er.falla, 200) : ''}\n`);
  const abiertas = metodo.donde === 'sesion' ? fs.readdirSync(AGENTES).filter((a) => sesionesDe(inst.raiz, a).length) : [];
  console.log(`Dónde despiertan: ${metodo.donde === 'sesion' ? `en la sesión abierta de cada agente, a la vista; el que no tiene ninguna, en una corrida aparte. Con sesión anotada: ${abiertas.join(', ') || 'ninguno'}` : 'en una corrida aparte, sin ventana'}.\n`);
  if (metodo.instalacion) console.log(`Modo instalación: encendido desde el ${metodo.instalacion.desde || '?'}. Gerencia aprueba las rutinas en la sesión de cada agente, y gobernanza queda avisada.\n`);
  for (const v of await cargarVigias()) { const linea = v.resumen ? v.resumen({ inst, ahora, leer, cuandoFue }) : ''; if (linea) console.log(linea + '\n'); }
  if (!rutinas.length) return console.log('No hay ninguna rutina.');
  console.log('| Agente | Rutina | Para qué | Cuándo | Situación | Última revisión | Qué pasó | Hoy | Próxima |\n| --- | --- | --- | --- | --- | --- | --- | --- | --- |');
  for (const x of rutinas) {
    const e = estado.rutinas[x.clave] || {}, r = x.rutina || {}, corre = x.situacion === 'activa' && !e.detenida;
    const situacion = e.detenida ? `detenida por el motor: ${e.detenida.motivo}` : x.situacion + (x.motivos.length ? ': ' + x.motivos.join('; ') : '');
    const sig = corre ? proxima(r, e.ultima_revision, ahora) : null;
    const tantas = (n, uno, varias) => `${n} ${n === 1 ? uno : varias}`;
    const hoy = e.dia === dia(ahora) ? `${tantas(e.revisiones_hoy || 0, 'revisión', 'revisiones')}, ${metodo.despertar ? tantas(e.despertadas_hoy || 0, 'despertada', 'despertadas') : 'habría despertado ' + tantas(e.habria_dia === dia(ahora) ? e.habria_hoy || 0 : 0, 'vez', 'veces')}` : 'nada';
    console.log(`| ${x.agente} | ${path.basename(x.archivo, '.json')} | ${r.para_que || ''} | ${r.cuando && !x.motivos.some((t) => /cuando|cada|a_las/.test(t)) ? cuandoEnPalabras(r.cuando) : ''} | ${situacion} | ${cuandoFue(e.ultima_revision, ahora)} | ${e.ultimo || ''}${e.detalle ? ': ' + corto(e.detalle, 120).replace(/\|/g, '/') : ''} | ${hoy} | ${sig ? cuandoFue(sig.getTime(), ahora).replace('hoy ', '') : corre ? 'en más de ocho días' : 'no corre'} |`);
  }
}
function bitacora() {
  const d = opcion('dia') || dia(reloj()), f = en('bitacora', d + '.jsonl');
  if (!fs.existsSync(f)) return console.log(`El ${d} el motor no anotó nada.`);
  for (const l of fs.readFileSync(f, 'utf8').split('\n').filter(Boolean)) { const j = JSON.parse(l); console.log(`${j.hora}  ${j.rutina} · ${j.que}${j.detalle ? ' · ' + j.detalle : ''}`); }
}

if (orden === 'tabla') await tabla();
else if (orden === 'bitacora') bitacora();
else if (orden === 'pausar') { fs.writeFileSync(en('pausa'), 'en pausa desde ' + new Date().toISOString() + '\n'); console.log('El motor queda en pausa: no revisa ni despierta a nadie hasta «reanudar».'); }
else if (orden === 'reanudar') { fs.rmSync(en('pausa'), { force: true }); console.log('El motor sale de la pausa en su próxima pasada.'); }
else if (orden === 'reactivar') {
  const e = estado.rutinas[resto[0]];
  if (!e || !e.detenida) fallar('esa rutina no está detenida: ' + (resto[0] || '(falta el nombre)'));
  Object.assign(e, { detenida: undefined, fallas: 0, repetidas: 0, senal: '' }); guardar(); anotar(resto[0], 'reactivada a mano'); console.log('Reactivada.');
} else if (orden === 'ahora') await ahora();
else if (orden === 'vuelta') { await pasada(); while (enMarcha.size) await Promise.race(enMarcha); await Promise.allSettled([...enviando]); guardar(); }
else if (orden === 'avisar-prueba') {
  const metodo = leerMetodo(AGENTES);
  const c = await abrirCanal(metodo.avisos);
  if (!c) fallar('el método de gobernanza no dice a dónde avisar: falta «avisos».');
  if (c.falta) fallar(c.falta + '.');
  const { mal } = await c.conexion.enviar({ inst, conf: c.conf, mensaje: c.conexion.aviso({ tipo: 'prueba', titulo: 'Prueba de avisos', detalle: 'Si lees esto, los avisos del motor llegan aquí.\nAsí se ve un aviso: qué pasó arriba, el detalle debajo y este pie.', sistema: inst.sistema, hora: hora(reloj()) }) });
  if (mal) fallar('no salió el aviso: ' + mal);
  console.log('El aviso de prueba salió.');
}
else if (orden === 'encender') {
  // Si ya hay un motor vivo, este se cierra; salvo que venga a relevarlo, con la marca que ese motor dejó.
  const otro = leer(en('motor.json')), releva = opcion('releva'), propia = versionPropia(AQUI, inst);
  const loReleva = !!(otro && otro.relevo && releva && otro.relevo.marca === releva);
  if (otro && otro.pid !== process.pid && vive(otro.pid) && !loReleva) { console.log('Ya hay un motor encendido en esta computadora.'); process.exit(0); }
  // Encendido por la tarea programada o por un relevo, escribe su registro él mismo, en datos-motor\salida.log.
  // Va después de mirar si ya hay otro: el que arranca cada diez minutos y se cierra no deja ningún renglón.
  if (process.argv.includes('--registro')) registrarEn(en('salida.log'));
  escribir(en('motor.json'), { pid: process.pid, desde: new Date().toISOString() });
  anotar('motor', 'se encendió', [propia ? `con Khala ${propia}` : '', loReleva ? `tomó el relevo del motor que corría con la ${otro.relevo.de}` : ''].filter(Boolean).join(': '));
  for (;;) {
    try { await pasada(); } catch (err) { anotar('motor', 'error del motor', err.message); }
    try { await relevarse(); } catch (err) { anotar('motor', 'error del motor al relevarse', err.message); }
    await new Promise((r) => setTimeout(r, PASO || 60000 - (Date.now() % 60000)));
  }
} else fallar('uso: motor.mjs encender | vuelta | tabla | bitacora [--dia] | pausar | reanudar | reactivar <agente>/<rutina> | ahora <agente>/<rutina> | avisar-prueba');
