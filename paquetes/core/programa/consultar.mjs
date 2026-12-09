#!/usr/bin/env node
// La consulta en el momento: un agente le pregunta algo a otro y espera su respuesta en la misma conversación.
//
//   node consultar.mjs --a mentor-pauta --pregunta "¿Cómo se arma una campaña de prospección?"
//   (o la pregunta por la entrada)   [--minutos 5]
//
// Decidido el 8-dic-2026: solo con una persona delante, nunca desde una rutina. El otro agente se abre
// en su propia carpeta, con su cerebro, solo para leer y responder: no anota, no cambia su cerebro, no le
// escribe a nadie y no consulta a un tercero. Quien preguntó anota la consulta en su diario.
//
// Las reglas que se comprueban:
//   - Quien pregunta no está corriendo una rutina: ni una corrida aparte del motor (KHALA_RUTINA) ni un pedido
//     del motor en su sesión abierta. Tampoco es él mismo una consulta (KHALA_CONSULTA): nadie la pasa a un tercero.
//   - El otro agente está en la lista `puede_consultar` de quien pregunta (si falta, vale `puede_leer`).
//   - El otro agente está en esta computadora, en la carpeta de al lado. Si no, se le deja un mensaje.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { instalacion } from './comun.mjs';
import { leerPedido } from './sesiones.mjs';

const args = process.argv.slice(2);
const opcion = (n) => { const i = args.indexOf('--' + n); return i >= 0 ? args[i + 1] : undefined; };
const fallar = (t) => { console.error('consultar: ' + t); process.exit(1); };

// ---------- quién pregunta ----------

function buscarRaiz(desde) {
  let d = path.resolve(desde);
  for (;;) {
    if (fs.existsSync(path.join(d, 'brain', 'CEREBRO.md'))) return d;
    const padre = path.dirname(d);
    if (padre === d) return null;
    d = padre;
  }
}
// El encabezado de un CEREBRO.md: solo las listas que hacen falta aquí.
function listas(raiz) {
  const t = fs.readFileSync(path.join(raiz, 'brain', 'CEREBRO.md'), 'utf8').replace(/^﻿/, '');
  const m = t.match(/^---\r?\n([\s\S]*?)\r?\n---/);
  const d = {};
  for (const l of (m ? m[1] : '').split(/\r?\n/)) {
    const k = l.match(/^([A-Za-z_][\w-]*):\s*(.*)$/);
    if (!k) continue;
    const v = k[2].trim();
    d[k[1]] = v.startsWith('[') ? v.replace(/^\[|\].*$/g, '').split(',').map((x) => x.trim().replace(/^["']|["']$/g, '')).filter(Boolean) : v.replace(/^["']|["']$/g, '');
  }
  return { nombre: d.cerebro || path.basename(raiz), consultar: d.puede_consultar !== undefined ? [].concat(d.puede_consultar) : [].concat(d.puede_leer || []) };
}
const coincide = (patron, nombre) => new RegExp('^' + patron.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*') + '$').test(nombre);

// ---------- el programa de Claude, como lo busca el motor ----------

function buscarClaude() {
  if (process.env.KHALA_CLAUDE) return process.env.KHALA_CLAUDE;
  const w = spawnSync('where', ['claude'], { encoding: 'utf8', windowsHide: true });
  const lineas = w.status === 0 ? w.stdout.split(/\r?\n/).filter(Boolean) : [];
  const fijo = path.join(os.homedir(), '.local', 'bin', 'claude.exe');
  const hallado = lineas.find((l) => /\.exe$/i.test(l)) || (fs.existsSync(fijo) ? fijo : null);
  if (hallado) return hallado;
  const r = spawnSync('powershell', ['-NoProfile', '-NonInteractive', '-Command', 'Get-ChildItem "$env:LOCALAPPDATA\\Claude-Data" -Recurse -Filter claude.exe -ErrorAction SilentlyContinue | Sort-Object LastWriteTime | Select-Object -Last 1 -ExpandProperty FullName'], { encoding: 'utf8', windowsHide: true });
  return (r.stdout || '').trim().split(/\r?\n/).pop() || null;
}

// ---------- principal ----------

const para = opcion('a');
if (!para) fallar('falta --a con el nombre del agente al que le preguntas, por ejemplo --a mentor-pauta.');
let pregunta = opcion('pregunta');
if (pregunta === undefined && !process.stdin.isTTY) pregunta = fs.readFileSync(0, 'utf8');
pregunta = String(pregunta || '').trim();
if (!pregunta) fallar('falta la pregunta: --pregunta "…" o por la entrada.');
const minutos = Math.min(Math.max(Number(opcion('minutos')) || 5, 1), 15);

if (process.env.KHALA_CONSULTA) fallar(`esta sesión es una consulta de ${process.env.KHALA_CONSULTA}: no se le pasa a un tercero. Responde con lo que sabes y di qué le faltaría preguntar a quién.`);
if (process.env.KHALA_RUTINA) fallar(`estás corriendo la rutina ${process.env.KHALA_RUTINA}, sin una persona delante: la consulta en el momento es solo con una persona. Déjale un mensaje con brain:entregar.`);

const raiz = buscarRaiz(process.cwd());
if (!raiz) fallar('esta carpeta no es un agente: no encuentro brain/CEREBRO.md.');
const yo = listas(raiz);
const inst = instalacion(raiz);
const sesion = process.env.CLAUDE_CODE_SESSION_ID;
if (inst && sesion && leerPedido(inst.raiz, yo.nombre, sesion)) fallar('esta sesión está trabajando un pedido del motor, sin una persona delante: la consulta en el momento es solo con una persona. Déjale un mensaje con brain:entregar.');

if (para === yo.nombre) fallar('no te puedes consultar a ti mismo.');
if (!yo.consultar.some((p) => coincide(p, para))) fallar(`${para} no está en tu lista puede_consultar (${yo.consultar.join(', ') || 'vacía'}). Si hace falta, gobernanza la cambia con gerencia. Mientras, déjale un mensaje con brain:entregar.`);
const destino = path.join(path.dirname(raiz), para);
if (!fs.existsSync(path.join(destino, 'brain', 'CEREBRO.md'))) fallar(`${para} no está en esta computadora: tu persona no puede leerlo, o todavía no lo bajó. Déjale un mensaje con brain:entregar.`);

const claude = buscarClaude();
if (!claude) fallar('no encuentro el programa de Claude en esta computadora.');

const instruccion = `[Consulta de ${yo.nombre}, con una persona delante. Te abrió el programa de consultas de Khala.]

${yo.nombre} te pregunta lo de abajo y está esperando tu respuesta para seguir con lo que su persona le pidió.

- Responde desde tu cerebro y tus skills: lee lo que haga falta de tu carpeta.
- En esta consulta solo lees y respondes. No anotes nada, no cambies tu cerebro, no le escribas a nadie y no le preguntes a otro agente.
- Si no lo sabes o tu cerebro no lo dice, dilo así. Si hace falta que decida una persona, dilo.
- Responde en español claro, completo pero sin rodeos, y di de qué página de tu cerebro sale cada cosa importante.

Pregunta de ${yo.nombre}:

${pregunta}`;

// Solo leer. Las sesiones de la aplicación no se heredan: si no, esta consulta se anotaría como la sesión abierta del otro.
const argumentos = ['-p', instruccion, '--output-format', 'json', '--permission-mode', 'default', '--setting-sources', 'project,local',
  '--allowedTools', 'Read', 'Glob', 'Grep', '--disallowedTools', 'Write', 'Edit', 'NotebookEdit', 'Bash', 'PowerShell', 'WebFetch', 'WebSearch', 'Task', 'Agent'];
const entorno = { ...process.env, KHALA_CONSULTA: yo.nombre, CLAUDE_PROJECT_DIR: '', CLAUDE_CODE_SESSION_ID: '', CLAUDE_CODE_MESSAGING_SOCKET: '', CLAUDE_CODE_MESSAGING_TOKEN: '', CLAUDE_CODE_HOST_SESSION_ID: '' };
const guion = /\.m?js$/i.test(claude);
const inicio = Date.now();
console.error(`Consultando a ${para}. Puede tardar un par de minutos…`);
const hijo = spawn(guion ? process.execPath : claude, guion ? [claude, ...argumentos] : argumentos, { cwd: destino, env: entorno, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
let salida = '', error = '';
hijo.stdout.on('data', (d) => { salida += d; });
hijo.stderr.on('data', (d) => { error += d; });
const reloj = setTimeout(() => { hijo.kill(); }, minutos * 60000);
hijo.on('close', (codigo) => {
  clearTimeout(reloj);
  const segundos = Math.round((Date.now() - inicio) / 1000);
  let r = null;
  try { r = JSON.parse(salida.trim().split(/\r?\n/).filter(Boolean).pop()); } catch { r = null; }
  if (!r || codigo !== 0 && !r.result) {
    const por = segundos >= minutos * 60 ? `pasaron ${minutos} minutos sin respuesta` : (error || salida).trim().split(/\r?\n/).pop() || `terminó con código ${codigo}`;
    fallar(`${para} no respondió: ${por}. Si no puede esperar, déjale un mensaje con brain:entregar.`);
  }
  if (r.is_error) fallar(`${para} no pudo responder: ${String(r.result || 'error sin detalle').slice(0, 400)}`);
  const costo = typeof r.total_cost_usd === 'number' ? ` · costó US$ ${r.total_cost_usd.toFixed(2)}` : '';
  const negado = (r.permission_denials || []).length ? `\n\n(${para} intentó hacer algo que en una consulta no se permite, y se le negó: solo lee y responde.)` : '';
  console.log(`Respuesta de ${para} (tardó ${segundos} s${costo}):\n\n${String(r.result || '').trim()}${negado}\n\nAnota esta consulta en tu diario con brain:anotar --tipo consulta, con la pregunta y lo que respondió ${para}.`);
});
