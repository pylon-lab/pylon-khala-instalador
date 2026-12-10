#!/usr/bin/env node
// Anota las sesiones abiertas de un agente, para que el motor lo despierte ahí, a la vista. Ver sesiones.mjs.
// Lo llaman dos eventos de Claude, y gobernanza para mirar:
//   node sesion.mjs registrar    al abrir la sesión: anota su buzón. También se puede correr a mano dentro de una sesión
//   node sesion.mjs fin          al terminar cada respuesta: si era un pedido del motor, anota lo que respondió
//   node sesion.mjs principal    dentro de una sesión: la marca como la principal de ese agente
//   node sesion.mjs lista [--instalacion <carpeta>]   las sesiones anotadas de cada agente
//   node sesion.mjs por-abrir    en gobernanza: a qué agentes el motor necesita que se les abra la sesión
//
// Un evento nunca debe estorbar a la sesión: ante cualquier problema termina callado y sin error.
import fs from 'node:fs';
import path from 'node:path';
import { instalacion, esServidor, datosDelMotor } from './comun.mjs';
import { agenteDe, registrar, anotarFin, leerPedido, sesionesDe, marcarPrincipal, aperturasPendientes } from './sesiones.mjs';

const [orden, ...resto] = process.argv.slice(2);
const opcion = (n) => { const i = resto.indexOf('--' + n); return i >= 0 ? resto[i + 1] : undefined; };
// Lo que Claude le pasa a un evento llega por la entrada, como JSON. A mano no llega nada.
function entrada() {
  if (process.stdin.isTTY) return {};
  try { return JSON.parse(fs.readFileSync(0, 'utf8') || '{}'); } catch { return {}; }
}
function donde(e) {
  const dir = e.cwd || process.env.CLAUDE_PROJECT_DIR || process.cwd();
  const inst = instalacion(dir);
  if (!inst || !esServidor(inst)) return null;
  const agente = agenteDe(inst, dir);
  return agente ? { inst, agente } : null;
}

function alRegistrar() {
  const e = entrada(), d = donde(e);
  const sesion = e.session_id || process.env.CLAUDE_CODE_SESSION_ID, buzon = process.env.CLAUDE_CODE_MESSAGING_SOCKET, clave = process.env.CLAUDE_CODE_MESSAGING_TOKEN;
  if (!d || !sesion || !buzon || !clave) return false;
  return registrar(d.inst, { agente: d.agente, sesion, buzon, clave, origen: e.source || 'a mano', titulo: e.session_title || '', aplicacion: process.env.CLAUDE_CODE_HOST_SESSION_ID || '' }) ? d : false;
}
// Lo que gobernanza lee cuando el motor le toca el timbre: a qué agentes hay que abrirles la sesión.
const TEXTO_DE_APERTURA = 'El motor del servidor te va a dejar una rutina en un momento. No hagas nada todavía: responde solo «lista».';
function porAbrir() {
  const inst = instalacion(opcion('instalacion') || process.env.CLAUDE_PROJECT_DIR || process.cwd());
  if (!inst) { console.error('sesion: córrelo desde la instalación o con --instalacion.'); process.exit(1); }
  const lista = aperturasPendientes(inst.raiz);
  if (!lista.length) return console.log('No hay ninguna sesión por abrir.');
  console.log('El motor necesita abiertas estas sesiones. A cada una envíale, con tu herramienta para escribirle a otra sesión de la aplicación, este texto exacto:');
  console.log(`  ${TEXTO_DE_APERTURA}\n`);
  for (const p of lista) console.log(p.aplicacion ? `- ${p.agente} · sesión ${p.aplicacion}${p.titulo ? ` · «${p.titulo}»` : ''}` : `- ${p.agente} · no tiene sesión principal anotada en datos/sesiones.json: no se puede abrir. Anótala y avísale a gerencia.`);
}

// ¿Ya le llegó a la sesión el pedido del motor? Tiene que aparecer la marca de la corrida en algo que no sea
// «en espera». Se lee la conversación de atrás hacia adelante, de a trozos, hasta encontrarla. Antes se miraban
// solo los últimos 4 MB, y una corrida que mira un video los pasa: el 7-dic-2026 una de reuniones terminó bien y
// el motor la dio por caída a los 45 minutos, sin avisar a los agentes que esperaban su entrega.
function llego(transcripcion, marca) {
  const TROZO = 4 * 1024 * 1024, buena = (l) => l.includes(marca) && !l.includes('"operation":"enqueue"');
  let f;
  try {
    f = fs.openSync(transcripcion, 'r');
    let fin = fs.fstatSync(f).size, resto = Buffer.alloc(0);
    while (fin > 0) {
      const n = Math.min(TROZO, fin), b = Buffer.alloc(n);
      fs.readSync(f, b, 0, n, fin - n); fin -= n;
      const todo = Buffer.concat([b, resto]);
      // Lo que va antes del primer salto puede ser una línea cortada: se guarda para el trozo siguiente.
      const corte = fin > 0 ? todo.indexOf(10) : -1;
      if (fin > 0 && corte < 0) { resto = todo; continue; }
      const enteras = corte >= 0 ? todo.subarray(corte + 1) : todo;
      resto = corte >= 0 ? todo.subarray(0, corte + 1) : Buffer.alloc(0);
      if (enteras.toString('utf8').split('\n').some(buena)) return true;
    }
    return false;
  } catch { return false; } finally { if (f !== undefined) try { fs.closeSync(f); } catch { /* ya cerrado */ } }
}
function alTerminar() {
  const e = entrada(), d = donde(e), sesion = e.session_id || process.env.CLAUDE_CODE_SESSION_ID;
  if (!d || !sesion) return;
  const pedido = leerPedido(d.inst.raiz, d.agente, sesion);
  if (!pedido || !pedido.marca || !e.transcript_path || !llego(e.transcript_path, pedido.marca)) return;
  anotarFin(d.inst.raiz, d.agente, sesion, { marca: pedido.marca, cuando: new Date().toISOString(), texto: String(e.last_assistant_message || '') });
}

if (orden === 'registrar') { try { const d = alRegistrar(); if (process.stdin.isTTY || resto.includes('--decir')) console.log(d ? `Sesión anotada para ${d.agente}.` : 'No se anotó: no es la carpeta de un agente en el servidor, o esta sesión no tiene buzón.'); } catch { /* callado */ } }
else if (orden === 'fin') { try { alTerminar(); } catch { /* callado */ } }
else if (orden === 'principal') {
  const d = alRegistrar();
  if (!d) { console.error('sesion: no se pudo anotar esta sesión.'); process.exit(1); }
  marcarPrincipal(d.inst.raiz, d.agente, process.env.CLAUDE_CODE_SESSION_ID);
  console.log(`Esta sesión queda como la principal de ${d.agente}: ahí lo despierta el motor.`);
} else if (orden === 'por-abrir') porAbrir();
else if (orden === 'lista') {
  const inst = instalacion(opcion('instalacion') || process.cwd());
  if (!inst) { console.error('sesion: córrelo desde la instalación o con --instalacion.'); process.exit(1); }
  const base = path.join(datosDelMotor(inst), 'sesiones');
  const agentes = fs.existsSync(base) ? fs.readdirSync(base).filter((a) => fs.statSync(path.join(base, a)).isDirectory()).sort() : [];
  if (!agentes.length) console.log('Ningún agente tiene una sesión anotada.');
  for (const a of agentes) for (const s of sesionesDe(inst.raiz, a)) console.log(`${a} · ${s.titulo || '(sin título)'} · ${s.sesion}${s.principal ? ' · principal' : ''} · anotada ${s.cuando.slice(0, 16).replace('T', ' ')}`);
} else { console.error('uso: sesion.mjs registrar | fin | principal | lista | por-abrir'); process.exit(1); }
