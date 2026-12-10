#!/usr/bin/env node
// El cartero de Khala.
//
// Reparte los mensajes que un agente dejó en su `brain/mensajes-salida/` porque la persona no tenía en su
// computadora al agente de destino. Corre en el servidor central, que sí tiene a todos los agentes,
// y pasa cada mensaje a la `brain/mensajes-entrada/` del destino. Un agente que no se ha mudado todavía las
// tiene como `brain/salida/` y `brain/bandeja/`: el nombre se mira en cada agente por separado, con
// `carpetasDeMensajes`, así que el origen puede estar con los nombres de antes y el destino con los de ahora,
// o al revés. Si en un agente ya mudado quedó algún mensaje en las carpetas de antes, lo recoge antes de repartir.
//
// Uso:   node cartero.mjs --agentes C:\<sistema>\agentes [--simular] [--cuidar] [--ocupados agente,agente]
// El motor de rutinas lo corre solo cada cierto tiempo, con --cuidar: viene encendido en toda instalación.
// Necesita Node 18 o superior y git. No usa ninguna librería.

import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { carpetasDeMensajes, MENSAJES, MENSAJES_DE_ANTES } from './comun.mjs';

const TIPOS = ['extracto', 'pedido', 'aviso', 'consulta', 'respuesta'];

// ---------- argumentos ----------

const args = process.argv.slice(2);
const op = { simular: args.includes('--simular'), cuidar: args.includes('--cuidar') };
const i = args.indexOf('--agentes');
op.agentes = i >= 0 ? args[i + 1] : process.env.KHALA_AGENTES;
if (!op.agentes || !fs.existsSync(op.agentes)) {
  console.error('cartero: falta --agentes con la carpeta donde están todos los agentes, por ejemplo C:\\<sistema>\\agentes.');
  process.exit(2);
}
const BASE = path.resolve(op.agentes);
// Con --cuidar, que es como lo corre el motor cada pocos minutos, no se toca a un agente que tiene trabajo
// sin guardar ni a los que --ocupados nombra: puede haber una persona o una corrida trabajando ahí. Lo
// suyo espera a la próxima pasada.
const io = args.indexOf('--ocupados');
const OCUPADOS = new Set(io >= 0 ? String(args[io + 1] || '').split(',').filter(Boolean) : []);

// ---------- encabezados (el mismo formato que usa el paquete brain) ----------

function limpio(s) {
  s = s.trim();
  if ((s.startsWith('"') && s.endsWith('"')) || (s.startsWith("'") && s.endsWith("'"))) s = s.slice(1, -1);
  return s;
}

function valor(v) {
  v = v.trim();
  if (v.startsWith('[')) {
    const fin = v.lastIndexOf(']');
    return v.slice(1, fin < 0 ? undefined : fin).split(',').map(limpio).filter((s) => s !== '');
  }
  if (!/^["']/.test(v)) v = v.replace(/\s+#.*$/, '');
  return limpio(v);
}

function partir(texto) {
  const t = texto.replace(/^\uFEFF/, '');
  const m = t.match(/^---\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)/);
  if (!m) return { datos: null, cuerpo: t };
  const datos = {};
  for (const linea of m[1].split(/\r?\n/)) {
    const k = linea.match(/^([A-Za-z_][\w-]*):\s*(.*)$/);
    if (k) datos[k[1]] = valor(k[2]);
  }
  return { datos, cuerpo: t.slice(m[0].length) };
}

function ponerCampo(texto, campo, val) {
  const m = texto.match(/^(\uFEFF?---\r?\n)([\s\S]*?)(\r?\n---[ \t]*(?:\r?\n|$))/);
  if (!m) return texto;
  const lineas = m[2].split(/\r?\n/).filter((l) => !l.startsWith(campo + ':'));
  lineas.push(`${campo}: ${val}`);
  return m[1] + lineas.join('\n') + m[3] + texto.slice(m[0].length);
}

const lista = (v) => (Array.isArray(v) ? v : v ? [v] : []);

function coincide(patron, nombre) {
  const exp = '^' + patron.split('*').map((p) => p.replace(/[.+?^${}()|[\]\\]/g, '\\$&')).join('.*') + '$';
  return new RegExp(exp).test(nombre);
}

// ---------- los agentes ----------

const esAgente = (nombre) => fs.existsSync(path.join(BASE, nombre, 'brain', 'CEREBRO.md'));

function agentes() {
  return fs.readdirSync(BASE, { withFileTypes: true }).filter((e) => e.isDirectory() && esAgente(e.name)).map((e) => e.name).sort();
}

function recibeDe(nombre) {
  const { datos } = partir(fs.readFileSync(path.join(BASE, nombre, 'brain', 'CEREBRO.md'), 'utf8'));
  return lista((datos || {}).recibe_de);
}

function mensajesEn(dir) {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir, { withFileTypes: true }).filter((e) => e.isFile() && e.name.endsWith('.md')).map((e) => e.name).sort();
}

function idsEn(dir) {
  return new Set(mensajesEn(dir).map((n) => (partir(fs.readFileSync(path.join(dir, n), 'utf8')).datos || {}).id).filter(Boolean));
}

// ---------- git ----------

function git(dir, a, ms = 60000) {
  try {
    const out = execFileSync('git', a, {
      cwd: dir, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], timeout: ms, windowsHide: true,
      env: { ...process.env, GIT_TERMINAL_PROMPT: '0', GCM_INTERACTIVE: 'never' },
    });
    return { ok: true, out: out.trim(), err: '' };
  } catch (e) {
    return { ok: false, out: String(e.stdout || '').trim(), err: String(e.stderr || e.message || '').trim() };
  }
}

const norma = (p) => fs.realpathSync.native(p).replace(/\\/g, '/').replace(/\/+$/, '').toLowerCase();

function esRepoPropio(dir) {
  const r = git(dir, ['rev-parse', '--show-toplevel']);
  try { return r.ok && norma(r.out) === norma(dir); } catch { return false; }
}

const conRemoto = (dir) => !!git(dir, ['remote']).out;

// Si el servidor no tiene nombre y correo de git, el cartero firma como tal.
function identidad(dir) {
  return git(dir, ['config', 'user.email']).out ? [] : ['-c', 'user.name=Cartero de Khala', '-c', 'user.email=cartero@khala.local'];
}

function traer(dir) {
  if (!esRepoPropio(dir) || !conRemoto(dir)) return true;
  if (!git(dir, ['rev-parse', '--abbrev-ref', '@{u}']).ok) return true;
  const r = git(dir, ['pull', '--rebase', '--autostash', '--quiet']);
  if (r.ok) return true;
  git(dir, ['rebase', '--abort']);
  return false;
}

function guardar(dir, rutas, mensaje) {
  if (!esRepoPropio(dir)) return true;
  git(dir, ['add', '-A', '--', ...rutas]);
  if (git(dir, ['diff', '--cached', '--quiet', '--', ...rutas]).ok) return true; // nada que guardar
  return git(dir, [...identidad(dir), 'commit', '--quiet', '-m', mensaje, '--', ...rutas]).ok;
}

// Verdadero si el repositorio no tiene remoto o si todo lo local ya quedó subido.
function subir(dir) {
  if (!esRepoPropio(dir) || !conRemoto(dir)) return true;
  const rama = git(dir, ['rev-parse', '--abbrev-ref', 'HEAD']).out;
  const tieneRemota = git(dir, ['rev-parse', '--abbrev-ref', '@{u}']).ok;
  // Si no hay nada local por subir, no hace falta hablar con GitHub.
  if (tieneRemota) { const n = git(dir, ['rev-list', '--count', '@{u}..HEAD']); if (n.ok && n.out === '0') return true; }
  const remoto = git(dir, ['remote']).out.split(/\r?\n/).includes('origin') ? 'origin' : git(dir, ['remote']).out.split(/\r?\n/)[0];
  const empujar = () => (tieneRemota ? git(dir, ['push', '--quiet']) : git(dir, ['push', '--quiet', '-u', remoto, rama]));
  if (empujar().ok) return true;
  if (tieneRemota && traer(dir) && empujar().ok) return true;
  return false;
}

// ---------- el reparto ----------

const informe = { recogidos: [], entregados: [], yaEstaban: [], noEntregados: [], esperan: [], fallas: [], sinTocar: [] };
const decir = (s) => console.log(s);

function repartirDe(origen) {
  const salida = carpetasDeMensajes(path.join(BASE, origen, 'brain')).salida;
  const dirSalida = path.join(BASE, origen, 'brain', salida);
  for (const nombre of mensajesEn(dirSalida)) {
    const arch = path.join(dirSalida, nombre);
    const texto = fs.readFileSync(arch, 'utf8');
    const d = partir(texto).datos;
    const rel = `${origen}/brain/${salida}/${nombre}`;

    // 1. ¿Está bien hecho y es de quien dice ser?
    let motivo = null;
    if (!d || !d.de || !d.para || !d.id) motivo = 'no tiene el encabezado completo (id, de, para)';
    else if (!TIPOS.includes(d.tipo)) motivo = `tipo no válido (${d.tipo || 'vacío'})`;
    else if (d.de !== origen) motivo = `dice venir de ${d.de}, pero está en la salida de ${origen}`;
    else if (d.para === origen) motivo = 'el destino es el mismo agente';

    // 1b. ¿Lo pidió quien dice? (8-dic-2026) La persona del encabezado tiene que ser la cuenta que lo subió a
    // GitHub. «sistema» es una rutina del servidor: lo tiene que haber subido el servidor. Un mensaje de antes,
    // sin persona, se entrega como «desconocida», y quien lo recibe lo trata como si esa persona no pudiera nada.
    let verificada = 'no';
    if (!motivo && d.persona) {
      const persona = String(d.persona).toLowerCase();
      // Con --follow: si el mensaje cambió de carpeta en la mudanza, cuenta quién lo subió primero, no quien lo mudó.
      const autor = (git(path.join(BASE, origen), ['log', '--follow', '--diff-filter=A', '-1', '--format=%ae', '--', `brain/${salida}/${nombre}`]).out || '').toLowerCase();
      const servidor = (git(path.join(BASE, origen), ['config', 'user.email']).out || '').toLowerCase();
      if (!autor) motivo = 'todavía no está guardado en git, así que no se sabe quién lo subió';
      else if (persona === 'sistema' ? autor !== servidor : autor !== persona) motivo = `dice que lo pidió ${d.persona}, pero lo subió ${autor}`;
      else verificada = 'si';
    }

    // 2. ¿Existe el destino en este servidor?
    if (!motivo && !esAgente(d.para)) {
      informe.esperan.push(`${rel}: ${d.para} no está en este servidor. Se queda en la salida.`);
      continue;
    }

    // 2b. ¿Hay alguien trabajando en el destino? Se entrega en la próxima pasada.
    if (!motivo && sinTocar.has(d.para)) { informe.esperan.push(`${rel}: ${d.para} tiene trabajo en curso. Se entrega en la próxima pasada.`); continue; }

    // 3. ¿El destino recibe mensajes de este agente?
    if (!motivo && !recibeDe(d.para).some((p) => coincide(p, origen))) motivo = `${d.para} no recibe mensajes de ${origen}: no está en su lista recibe_de`;

    if (motivo) {
      informe.noEntregados.push(`${rel}: ${motivo}.`);
      if (op.simular) continue;
      const dirNo = path.join(dirSalida, 'no-entregados');
      fs.mkdirSync(dirNo, { recursive: true });
      fs.writeFileSync(path.join(dirNo, nombre), ponerCampo(texto, 'no_entregado', motivo));
      fs.unlinkSync(arch);
      if (!guardar(path.join(BASE, origen), ['brain/' + salida], `brain(${origen}): no entregado a ${d && d.para ? d.para : 'nadie'} (cartero)`)) informe.fallas.push(`${origen}: no se pudo guardar en git.`);
      continue;
    }

    // 4. ¿Ya estaba entregado? Pasa si el cartero se cortó entre un agente y el otro.
    const dirDestino = path.join(BASE, d.para);
    const entrada = carpetasDeMensajes(path.join(dirDestino, 'brain')).entrada;
    const dirBandeja = path.join(dirDestino, 'brain', entrada);
    const dirRecibidos = path.join(dirDestino, 'brain', 'fuentes', 'recibidos');
    const yaEsta = fs.existsSync(path.join(dirBandeja, nombre)) || fs.existsSync(path.join(dirRecibidos, nombre)) || idsEn(dirBandeja).has(d.id) || idsEn(dirRecibidos).has(d.id);

    if (op.simular) {
      (yaEsta ? informe.yaEstaban : informe.entregados).push(`${rel} → ${d.para} (${d.tipo})`);
      continue;
    }

    // 5. Entregar: primero queda seguro en el destino, y solo después sale del origen.
    if (!yaEsta) {
      fs.mkdirSync(dirBandeja, { recursive: true });
      // Lo que comprobó el cartero viaja en el mensaje. El commit «(cartero)» le dice a quien recibe que confíe en él.
      const conPersona = ponerCampo(d.persona ? texto : ponerCampo(texto, 'persona', 'desconocida'), 'persona_verificada', verificada);
      fs.writeFileSync(path.join(dirBandeja, nombre), conPersona);
      if (!guardar(dirDestino, [`brain/${entrada}/${nombre}`], `mensajes: ${d.tipo} de ${origen} (cartero)`)) {
        informe.fallas.push(`${rel}: no se pudo guardar en el git de ${d.para}. Se queda en la salida.`);
        continue;
      }
    }
    if (!subir(dirDestino)) {
      informe.fallas.push(`${rel}: quedó en la bandeja de ${d.para} en este servidor, pero no se pudo subir a GitHub. Se queda en la salida hasta que suba.`);
      continue;
    }
    fs.unlinkSync(arch);
    if (!guardar(path.join(BASE, origen), ['brain/' + salida], `brain(${origen}): repartido a ${d.para} (cartero)`)) informe.fallas.push(`${origen}: el mensaje ${nombre} se entregó, pero no se pudo guardar su salida en git.`);
    (yaEsta ? informe.yaEstaban : informe.entregados).push(`${rel} → ${d.para} (${d.tipo})`);
  }
}

// ---------- lo que quedó en las carpetas de antes ----------

// Un agente ya mudado puede tener todavía mensajes en `brain/salida/` o en `brain/bandeja/`: los deja una
// computadora con la versión anterior del paquete, o un cambio que se cruzó con la mudanza. En un agente mudado
// mandan las carpetas de ahora, así que ahí no los vería nadie. Antes de repartir, el cartero los pasa a la
// carpeta de ahora que les toca, con su mismo nombre y su subcarpeta, y lo guarda en un commit. No pisa: si ya
// hay un archivo con ese nombre, deja el de antes donde está y lo dice. En un repositorio solo recoge lo que ya
// está guardado en git, para que se siga sabiendo quién subió cada mensaje.
function mdBajo(dir, bajo = '') {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? mdBajo(path.join(dir, e.name), bajo + e.name + '/') : e.isFile() && e.name.endsWith('.md') ? [bajo + e.name] : [])).sort();
}

// Borra una carpeta si quedó vacía, empezando por las que tiene dentro.
function podar(dir) {
  if (!fs.existsSync(dir)) return;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) if (e.isDirectory()) podar(path.join(dir, e.name));
  if (!fs.readdirSync(dir).length) fs.rmdirSync(dir);
}

function recogerDeAntes(agente) {
  const dir = path.join(BASE, agente), cerebro = path.join(dir, 'brain');
  // Solo en el que ya tiene alguna carpeta de ahora. El que no se mudó sigue usando las de antes.
  if (!Object.values(MENSAJES).some((n) => fs.existsSync(path.join(cerebro, n)))) return;
  const repo = esRepoPropio(dir), movidos = [];
  for (const k of Object.keys(MENSAJES)) {
    const antes = MENSAJES_DE_ANTES[k], ahora = MENSAJES[k], quedaron = mdBajo(path.join(cerebro, antes));
    if (!quedaron.length) continue;
    const enGit = repo ? new Set(git(dir, ['-c', 'core.quotepath=false', 'ls-tree', '-r', '--name-only', 'HEAD', '--', `brain/${antes}`]).out.split(/\r?\n/)) : null;
    let n = 0;
    for (const rel of quedaron) {
      const de = `brain/${antes}/${rel}`, hacia = `brain/${ahora}/${rel}`;
      if (fs.existsSync(path.join(dir, hacia))) { informe.fallas.push(`${agente}/${de}: quedó en la carpeta de antes y ya hay un mensaje con ese nombre en brain/${ahora}. No se pisa: se queda donde está, y lo tiene que ver una persona.`); continue; }
      if (repo && !enGit.has(de)) { informe.esperan.push(`${agente}/${de}: quedó en la carpeta de antes y todavía no está guardado en git. Se recoge cuando lo esté.`); continue; }
      if (!op.simular) {
        fs.mkdirSync(path.dirname(path.join(dir, hacia)), { recursive: true });
        if (!repo) fs.renameSync(path.join(dir, de), path.join(dir, hacia));
        else if (git(dir, ['mv', de, hacia]).ok) movidos.push(de, hacia);
        else { informe.fallas.push(`${agente}/${de}: quedó en la carpeta de antes y no se pudo pasar a brain/${ahora}.`); continue; }
      }
      n++;
    }
    if (n) informe.recogidos.push(`${agente}: ${n === 1 ? 'un mensaje' : n + ' mensajes'}, de brain/${antes} a brain/${ahora}.`);
    if (!op.simular) podar(path.join(cerebro, antes));
  }
  if (movidos.length && !git(dir, [...identidad(dir), 'commit', '--quiet', '-m', 'mensajes: recogidos de la carpeta de antes', '--', ...movidos]).ok) informe.fallas.push(`${agente}: se recogieron mensajes de la carpeta de antes, pero no se pudo guardar en git.`);
}

const todos = agentes();
decir(`Cartero de Khala${op.simular ? ' (simulación: no cambia nada ni trae cambios de GitHub; mira solo lo que ya está en este disco)' : ''}. Agentes en ${BASE}: ${todos.length}.`);
const sinTraer = new Set();
const abierto = (dir) => esRepoPropio(dir) && !!git(dir, ['status', '--porcelain', '--untracked-files=no']).out;
const sinTocar = new Set(op.cuidar ? todos.filter((a) => OCUPADOS.has(a) || abierto(path.join(BASE, a))) : []);
for (const a of sinTocar) informe.sinTocar.push(`${a}: ${OCUPADOS.has(a) ? 'está corriendo' : 'tiene trabajo sin guardar'}. No se toca en esta pasada.`);
if (!op.simular) for (const a of todos) if (!sinTocar.has(a) && !traer(path.join(BASE, a))) { sinTraer.add(a); informe.fallas.push(`${a}: no se pudieron traer sus cambios de GitHub. No se reparte desde él en esta pasada.`); }
// Primero se recoge en todos, y después se reparte: así este mismo reparto ya ve lo recogido.
for (const a of todos) if (!sinTraer.has(a) && !sinTocar.has(a)) recogerDeAntes(a);
for (const a of todos) if (!sinTraer.has(a) && !sinTocar.has(a)) repartirDe(a);
if (!op.simular) for (const a of todos) if (!sinTocar.has(a) && !subir(path.join(BASE, a))) informe.fallas.push(`${a}: tiene cambios guardados que no se pudieron subir a GitHub.`);

const seccion = (titulo, l) => { if (l.length) { decir(`\n${titulo}: ${l.length}`); for (const x of l) decir('  ' + x); } };
seccion(op.simular ? 'Se recogerían de la carpeta de antes' : 'Recogidos de la carpeta de antes', informe.recogidos);
seccion(op.simular ? 'Se entregarían' : 'Entregados', informe.entregados);
seccion('Ya estaban entregados', informe.yaEstaban);
seccion('No entregados', informe.noEntregados);
seccion('Esperan', informe.esperan);
seccion('Sin tocar', informe.sinTocar);
seccion('Fallas', informe.fallas);
if (!informe.recogidos.length && !informe.entregados.length && !informe.yaEstaban.length && !informe.noEntregados.length && !informe.esperan.length && !informe.fallas.length) decir('No había nada que repartir.');
process.exit(informe.fallas.length ? 1 : 0);
