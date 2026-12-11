#!/usr/bin/env node
// El arranque estable de los programas del núcleo: siempre la misma ruta, sea cual sea la versión de Khala.
//
//   node <instalación>\khala\arrancar.mjs motor encender --instalacion <instalación>
//   node <instalación>\khala\arrancar.mjs panel --instalacion <instalación>
//
// Cada versión de Khala vive en su carpeta, <instalación>\khala\versiones\<versión>\, así que la ruta de
// motor.mjs cambia con cada versión. Lo que enciende a un programa solo (una tarea programada de Windows, un
// acceso directo) no puede cambiar cada vez: apunta a este archivo, que mira en khala\en-uso.json qué versión usa
// la computadora y carga de ahí el programa pedido, dentro de este mismo proceso.
//
// Este archivo no se corre desde la carpeta de una versión: «actualizar.mjs usar» lo copia a
// <instalación>\khala\arrancar.mjs cada vez que la computadora pasa a usar una versión. Un programa ya encendido
// sigue con la versión con que arrancó hasta que se enciende de nuevo. El motor y el panel lo hacen solos: cuando
// ven que la versión en uso cambió, encienden a su reemplazo con este mismo archivo y terminan (relevo.mjs).
// Lo que enciende a todos al iniciar sesión es la tarea programada que crea «tarea.mjs crear».
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const AQUI = path.dirname(fileURLToPath(import.meta.url));
const fallar = (t) => { console.error('arrancar: ' + t); process.exit(1); };
const programa = process.argv[2];
if (!/^[a-z][a-z-]*$/.test(programa || '') || programa === 'arrancar') fallar('uso: arrancar.mjs <programa> [lo que ese programa reciba]. Ejemplo: arrancar.mjs motor encender --instalacion C:\\<sistema>');

let uso;
try { uso = JSON.parse(fs.readFileSync(path.join(AQUI, 'en-uso.json'), 'utf8')); } catch { fallar(`no encuentro ${path.join(AQUI, 'en-uso.json')}: este archivo va en la carpeta khala de la instalación, y lo pone ahí «actualizar.mjs usar».`); }
if (!/^\d+\.\d+\.\d+$/.test(uso.version || '')) fallar(`${path.join(AQUI, 'en-uso.json')} no dice qué versión usa esta computadora.`);
const destino = path.join(AQUI, 'versiones', uso.version, 'paquetes', 'core', 'programa', programa + '.mjs');
if (!fs.existsSync(destino)) fallar(`Khala ${uso.version} no trae el programa «${programa}» (${destino}).`);

// El programa se carga aquí mismo, y recibe lo que venía después de su nombre como si lo hubieran llamado a él.
process.argv.splice(1, 2, destino);
try { await import(pathToFileURL(destino).href); }
catch (e) {
  // Lo que enciende a un programa solo descarta su salida: si no llega a cargar, que quede dicho en algún lado.
  try { const d = path.join(AQUI, '..', 'datos-motor'); fs.mkdirSync(d, { recursive: true }); fs.appendFileSync(path.join(d, 'arranque-errores.log'), `${new Date().toISOString()} ${programa}: ${(e && e.stack) || e}\n`); } catch { /* sin dónde anotarlo */ }
  throw e;
}
