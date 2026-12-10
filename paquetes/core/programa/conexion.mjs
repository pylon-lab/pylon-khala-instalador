#!/usr/bin/env node
// Arranca el servidor de una herramienta (Notion, Slack) con la llave de quien está delante.
// El mismo agente, abierto por dos personas, entra con dos llaves distintas y ve cosas distintas.
//
// Uso, en la declaración de servidores del paquete o en el .mcp.json de un agente:
//   node conexion.mjs notion --variable NOTION_TOKEN -- npx -y @notionhq/notion-mcp-server
//
// El nombre del sistema y la carpeta de llaves salen del archivo khala.json de la instalación, que se
// busca hacia arriba desde la carpeta del agente. Se pueden dar a mano con --sistema y --llaves.
//
// Qué llave usa:
//   - Si hay una persona delante: la suya, `<herramienta>.<sistema>.<correo sin dominio>.llave`. La persona
//     sale del correo de git de la carpeta del agente. Si no tiene llave, NO entra: no hereda la de sistema.
//   - Si corre solo (la variable KHALA_AGENTE trae el nombre del agente): la del agente,
//     `<herramienta>.<sistema>.<agente>.llave`; y si ese agente todavía no tiene, la de reserva,
//     `<herramienta>.<sistema>.sistema.llave`.
//
//   - Con `--firma carpeta`, lo que corre solo usa la llave de la persona dueña de la carpeta, como si
//     esa persona estuviera delante. Es para un agente que todavía no tiene su propia llave de esa
//     herramienta; en una rutina, esa orden la aprueba gobernanza.
//
// La llave se descifra en memoria y se le pasa al servidor por una variable. Nunca se muestra. También
// recibe, en KHALA_LLAVE_ARCHIVO, dónde está guardada: la que se renueva sola, como la de alguna conexión, la vuelve a guardar.
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { instalacion, nombreLimpio, personaDeGit, abrirLlave } from './comun.mjs';

const fallar = (texto) => { process.stderr.write('conexion: ' + texto + '\n'); process.exit(1); };

const args = process.argv.slice(2);
const corte = args.indexOf('--');
if (corte < 1 || corte === args.length - 1) fallar('falta el comando del servidor después de «--».');
const [herramienta, ...opciones] = args.slice(0, corte);
const comando = args.slice(corte + 1);
const opcion = (nombre) => { const i = opciones.indexOf('--' + nombre); return i >= 0 ? opciones[i + 1] : undefined; };
const variable = opcion('variable');
if (!variable) fallar('falta --variable.');

let sistema = opcion('sistema'), carpeta = opcion('llaves');
if (!sistema || !carpeta) {
  let inst;
  try { inst = instalacion(); } catch (e) { fallar(e.message); }
  if (!inst) fallar('esta carpeta no está dentro de una instalación de Khala: falta el archivo khala.json.');
  sistema = sistema || inst.sistema;
  carpeta = carpeta || inst.llaves;
}
const archivoDe = (quien) => path.join(carpeta, `${herramienta}.${sistema}.${quien}.llave`);

// A quién le toca la llave.
let quien, archivo;
const agente = opcion('firma') === 'carpeta' ? '' : process.env.KHALA_AGENTE;
if (agente) {
  quien = nombreLimpio(agente.toLowerCase()) || fallar(`KHALA_AGENTE no es un nombre válido: «${agente}».`);
  archivo = archivoDe(quien);
  if (!fs.existsSync(archivo)) { quien = 'sistema'; archivo = archivoDe(quien); }
  if (!fs.existsSync(archivo)) fallar(`no hay llave de ${herramienta} para el agente ni la de reserva (${archivo}).`);
} else {
  const { correo, persona } = personaDeGit();
  if (!correo) fallar('esta carpeta no tiene un correo de git: no se sabe quién está delante.');
  quien = persona || fallar(`el correo de git no sirve para nombrar una conexión: «${correo}».`);
  if (quien === 'sistema') fallar('«sistema» es la conexión de reserva: una persona no entra con ella.');
  archivo = archivoDe(quien);
  if (!fs.existsSync(archivo)) fallar(`${correo} no tiene conexión a ${herramienta} en esta computadora (falta ${archivo}). Pídela a gerencia.`);
}

let llave;
try { llave = abrirLlave(archivo); } catch (e) { fallar(e.message); }
if (!llave) fallar(`no se pudo abrir ${archivo}. Ese archivo solo lo abre el usuario de Windows que lo guardó, en la computadora donde lo guardó.`);

process.stderr.write(`conexion: ${herramienta} como ${sistema}.${quien}\n`);
// En Windows, `npx` y compañía solo arrancan a través del intérprete. Se le pasa una sola línea, con
// comillas donde haya espacios. El comando viene de la declaración del servidor, no de lo que escribe una persona.
const linea = comando.map((p) => (/[\s"]/.test(p) ? '"' + p.replace(/"/g, '\\"') + '"' : p)).join(' ');
const hijo = spawn(linea, { stdio: 'inherit', env: { ...process.env, [variable]: llave, KHALA_LLAVE_ARCHIVO: archivo }, shell: true, windowsHide: true });
hijo.on('exit', (codigo) => process.exit(codigo ?? 1));
hijo.on('error', (e) => fallar('no arrancó el servidor: ' + e.message));
for (const s of ['SIGINT', 'SIGTERM']) process.on(s, () => hijo.kill());
