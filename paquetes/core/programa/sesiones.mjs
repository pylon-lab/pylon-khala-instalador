// Las sesiones abiertas de cada agente en la aplicación, para que el motor lo despierte ahí, a la vista, y no
// en una corrida aparte que nadie ve. Decidido el 6-dic-2026.
//
// Cómo funciona. Cada sesión de Claude abierta tiene un buzón: un canal local por el que otro programa de la
// misma computadora le deja un mensaje, que la sesión procesa a la vista. El mensaje llega como texto de otro
// agente, no como si lo hubiera escrito la persona: no puede aprobar nada en su nombre.
//
//   1. Al abrir una sesión en la carpeta de un agente, el paquete la anota aquí: cuál es su buzón y su clave.
//   2. Cuando a una rutina le toca despertar, el motor deja su instrucción en el buzón de esa sesión.
//   3. Cuando la sesión termina de responder, el paquete anota aquí lo que respondió, y el motor lo recoge.
//
// Todo queda en <instalación>/datos-motor/sesiones/<agente>/, fuera de los repositorios. La clave del buzón se
// guarda cifrada, como las llaves. Solo corre en el servidor.
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { abrirLlave, guardarLlave, datosDelMotor } from './comun.mjs';

const leer = (f, si) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return si; } };
const escribir = (f, j) => { fs.mkdirSync(path.dirname(f), { recursive: true }); const t = f + '.' + process.pid + '.tmp'; fs.writeFileSync(t, JSON.stringify(j, null, 2) + '\n'); try { fs.renameSync(t, f); } catch { fs.writeFileSync(f, JSON.stringify(j, null, 2) + '\n'); fs.rmSync(t, { force: true }); } };
const ID = /^[0-9a-f-]{8,64}$/i;

export const carpeta = (raiz, agente) => path.join(datosDelMotor(raiz), 'sesiones', agente);
const de = (raiz, agente, sesion, que) => path.join(carpeta(raiz, agente), `${sesion}.${que}`);

// El agente de una carpeta: el nombre de la carpeta, si está dentro de <instalación>/agentes. Si no, nada.
export function agenteDe(inst, dir) {
  const rel = path.relative(path.join(inst.raiz, 'agentes'), path.resolve(dir));
  return rel && !rel.startsWith('..') && !path.isAbsolute(rel) ? rel.split(path.sep)[0] : null;
}

// Anota una sesión abierta. La clave del buzón queda cifrada en un archivo aparte.
export function registrar(inst, { agente, sesion, buzon, clave, origen, titulo, aplicacion }) {
  if (!ID.test(sesion || '') || !buzon || !clave) return false;
  guardarLlave(de(inst.raiz, agente, sesion, 'llave'), clave);
  escribir(de(inst.raiz, agente, sesion, 'json'), { sesion, agente, buzon, cuando: new Date().toISOString(), origen: origen || '', titulo: titulo || '', aplicacion: aplicacion || '' });
  fs.rmSync(path.join(porAbrir(inst.raiz), agente + '.json'), { force: true });
  return true;
}

// ---- cuando la sesión del agente está cerrada ----
// Un programa de fuera no puede abrir una sesión de la aplicación: solo la aplicación puede. Quien sí puede es
// otra sesión abierta, mandándole un mensaje. Por eso el motor deja anotado aquí a quién necesita despierto y le
// toca el timbre a gobernanza, que es quien abre sesiones. Gobernanza lee esta lista con su propio programa, y
// el identificador de la sesión lo saca de su propio archivo `datos/sesiones.json`, nunca del mensaje del motor.
const porAbrir = (raiz) => path.join(datosDelMotor(raiz), 'sesiones', 'por-abrir');
export const pedirApertura = (raiz, agente) => escribir(path.join(porAbrir(raiz), agente + '.json'), { agente, cuando: new Date().toISOString() });
export const quitarApertura = (raiz, agente) => fs.rmSync(path.join(porAbrir(raiz), agente + '.json'), { force: true });
// Los pedidos de los últimos diez minutos, con la sesión principal que gobernanza tiene anotada para cada agente.
export function aperturasPendientes(raiz, ahora = Date.now()) {
  const dir = porAbrir(raiz), conocidas = leer(path.join(raiz, 'agentes', 'sistema-gobernanza', 'datos', 'sesiones.json'), {}).agentes || {};
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir).filter((f) => f.endsWith('.json')).map((f) => leer(path.join(dir, f), null))
    .filter((p) => p && p.agente && ahora - new Date(p.cuando).getTime() < 600000)
    .map((p) => ({ agente: p.agente, cuando: p.cuando, ...(conocidas[p.agente] || {}) }));
}
export const sesionConocida = (raiz, agente) => (leer(path.join(raiz, 'agentes', 'sistema-gobernanza', 'datos', 'sesiones.json'), {}).agentes || {})[agente] || null;
export function olvidar(raiz, agente, sesion) { for (const q of ['json', 'llave', 'pedido.json', 'fin.json']) fs.rmSync(de(raiz, agente, sesion, q), { force: true }); }

// Las sesiones anotadas de un agente: primero la que gerencia marcó como principal, luego de la más nueva a la más vieja.
export function sesionesDe(raiz, agente) {
  const dir = carpeta(raiz, agente);
  if (!fs.existsSync(dir)) return [];
  const principal = (() => { try { return fs.readFileSync(path.join(dir, 'principal'), 'utf8').trim(); } catch { return ''; } })();
  return fs.readdirSync(dir).filter((f) => /^[0-9a-f-]+\.json$/i.test(f)).map((f) => leer(path.join(dir, f), null)).filter((s) => s && s.buzon)
    .map((s) => ({ ...s, principal: s.sesion === principal }))
    .sort((a, b) => Number(b.principal) - Number(a.principal) || String(b.cuando).localeCompare(String(a.cuando)));
}
export function marcarPrincipal(raiz, agente, sesion) { fs.mkdirSync(carpeta(raiz, agente), { recursive: true }); fs.writeFileSync(path.join(carpeta(raiz, agente), 'principal'), sesion + '\n'); }

// Deja un mensaje en el buzón de una sesión. Devuelve '' si lo dejó, o por qué no. Si el buzón ya no existe,
// la sesión se cerró.
export function dejar(raiz, s, texto, espera = 8000) {
  return new Promise((ok) => {
    let clave = '';
    try { clave = abrirLlave(de(raiz, s.agente, s.sesion, 'llave')); } catch { /* se informa abajo */ }
    if (!clave) return ok('no se pudo abrir la clave del buzón');
    let listo = false;
    const fin = (r) => { if (listo) return; listo = true; clearTimeout(t); try { c.destroy(); } catch { /* ya cerrado */ } ok(r); };
    const c = net.connect(s.buzon);
    const t = setTimeout(() => fin('el buzón no respondió'), espera);
    c.once('error', (e) => fin(e.code === 'ENOENT' ? 'cerrada' : 'no se pudo entrar al buzón: ' + (e.code || e.message)));
    c.once('connect', () => {
      // Dos líneas: la clave y el mensaje. Es el formato que usa el propio Claude para su buzón.
      c.write(JSON.stringify({ type: 'auth', token: clave }) + '\n' + JSON.stringify({ type: 'user', message: { role: 'user', content: texto } }) + '\n', () => setTimeout(() => fin(''), 400));
    });
  });
}

// El pedido que el motor deja anotado antes de escribir en el buzón, y la respuesta que deja el paquete al terminar.
export const anotarPedido = (raiz, s, pedido) => { fs.rmSync(de(raiz, s.agente, s.sesion, 'fin.json'), { force: true }); escribir(de(raiz, s.agente, s.sesion, 'pedido.json'), pedido); };
export const leerPedido = (raiz, agente, sesion) => leer(de(raiz, agente, sesion, 'pedido.json'), null);
export const quitarPedido = (raiz, s) => { for (const q of ['pedido.json', 'fin.json']) fs.rmSync(de(raiz, s.agente, s.sesion, q), { force: true }); };
export const anotarFin = (raiz, agente, sesion, fin) => escribir(de(raiz, agente, sesion, 'fin.json'), fin);
export const leerFin = (raiz, s) => leer(de(raiz, s.agente, s.sesion, 'fin.json'), null);
