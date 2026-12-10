#!/usr/bin/env node
// Lleva una llave del servidor central a otra computadora sin que nadie la pueda leer en el camino.
// La llave viaja dentro de un «sobre»: cifrada con una llave pública que solo la computadora de destino
// puede abrir. El sobre puede pasar por una conversación o por GitHub: quien lo vea no lo abre.
//
//   En la computadora nueva:   node llave.mjs pedir
//   En el servidor:            node llave.mjs sobre <herramienta> <persona> --publica <texto>
//   En la computadora nueva:   node llave.mjs abrir --nombre <nombre> --sobre <texto>
//                              node llave.mjs probar <herramienta>
//                              node llave.mjs terminar
//
// Ningún paso muestra una llave. Solo Windows por ahora.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { instalacion, nombreLimpio, personaDeGit, abrirLlave, guardarLlave, conexionDe } from './comun.mjs';

const fallar = (texto) => { console.error('llave: ' + texto); process.exit(1); };
const [orden, ...resto] = process.argv.slice(2);
const opcion = (nombre) => { const i = resto.indexOf('--' + nombre); return i >= 0 ? resto[i + 1] : undefined; };
const sueltos = resto.filter((x, i) => !x.startsWith('--') && !(resto[i - 1] || '').startsWith('--'));

let inst;
try { inst = instalacion(); } catch (e) { fallar(e.message); }
if (!inst) fallar('esta carpeta no está dentro de una instalación de Khala: falta el archivo khala.json.');
const PRIVADA = path.join(inst.llaves, 'pedido.privada');
const OAEP = { padding: crypto.constants.RSA_PKCS1_OAEP_PADDING, oaepHash: 'sha256' };
// Un código corto para comparar a ojo en las dos pantallas: confirma que la llave pública es la de esa computadora.
const codigoDe = (der) => { const h = crypto.createHash('sha256').update(der).digest('hex').toUpperCase(); return h.slice(0, 4) + '-' + h.slice(4, 8); };

if (orden === 'pedir') {
  const par = crypto.generateKeyPairSync('rsa', { modulusLength: 3072 });
  guardarLlave(PRIVADA, par.privateKey.export({ type: 'pkcs8', format: 'pem' }));
  const der = par.publicKey.export({ type: 'spki', format: 'der' });
  console.log('PEDIDO DE LLAVES');
  console.log('computadora: ' + os.hostname());
  console.log('persona: ' + (personaDeGit().persona || '(esta carpeta no tiene correo de git)'));
  console.log('codigo: ' + codigoDe(der));
  console.log('publica: ' + der.toString('base64'));
} else if (orden === 'sobre') {
  const [herramienta, persona] = sueltos;
  const publica = opcion('publica');
  if (!nombreLimpio(herramienta || '') || !nombreLimpio(persona || '') || !publica) fallar('uso: llave.mjs sobre <herramienta> <persona> --publica <texto>');
  if (persona === 'sistema') fallar('la llave de reserva no sale del servidor.');
  const nombre = `${herramienta}.${inst.sistema}.${persona}`;
  const archivo = path.join(inst.llaves, nombre + '.llave');
  if (!fs.existsSync(archivo)) fallar('no existe ' + archivo);
  const llave = abrirLlave(archivo);
  if (!llave) fallar('no se pudo abrir ' + archivo);
  let der, clave;
  try { der = Buffer.from(publica, 'base64'); clave = crypto.createPublicKey({ key: der, type: 'spki', format: 'der' }); } catch { fallar('la llave pública no se entiende: cópiala entera.'); }
  const sobre = crypto.publicEncrypt({ key: clave, ...OAEP }, Buffer.from(JSON.stringify({ nombre, llave }), 'utf8'));
  console.log('SOBRE');
  console.log('nombre: ' + nombre);
  console.log('codigo: ' + codigoDe(der));
  console.log('sobre: ' + sobre.toString('base64'));
} else if (orden === 'abrir') {
  const nombre = opcion('nombre'), sobre = opcion('sobre');
  if (!nombre || !sobre) fallar('uso: llave.mjs abrir --nombre <nombre> --sobre <texto>');
  if (!fs.existsSync(PRIVADA)) fallar('no hay un pedido abierto en esta computadora: corre primero «pedir».');
  const pem = abrirLlave(PRIVADA);
  if (!pem) fallar('no se pudo abrir el pedido de esta computadora.');
  let dentro;
  try { dentro = JSON.parse(crypto.privateDecrypt({ key: pem, ...OAEP }, Buffer.from(sobre, 'base64')).toString('utf8')); } catch { fallar('este sobre no es para esta computadora, o llegó incompleto.'); }
  if (dentro.nombre !== nombre) fallar(`el sobre trae la llave «${dentro.nombre}», no «${nombre}».`);
  if (!/^[a-z0-9]+\.[a-z0-9._-]+$/.test(nombre)) fallar('ese nombre de llave no es válido.');
  guardarLlave(path.join(inst.llaves, nombre + '.llave'), dentro.llave);
  console.log('Guardada: ' + nombre + ' (en ' + inst.llaves + ')');
} else if (orden === 'terminar') {
  if (fs.existsSync(PRIVADA)) fs.rmSync(PRIVADA);
  console.log('Pedido cerrado: esta computadora ya no puede abrir más sobres hasta pedir de nuevo.');
} else if (orden === 'probar') {
  // Abre la llave de quien está delante y le pregunta a la herramienta quién es. No muestra la llave.
  const herramienta = sueltos[0];
  const { correo, persona } = personaDeGit();
  if (!persona) fallar('esta carpeta no tiene un correo de git: no se sabe quién está delante.');
  const archivo = path.join(inst.llaves, `${herramienta}.${inst.sistema}.${persona}.llave`);
  if (!fs.existsSync(archivo)) fallar(`${correo} no tiene llave de ${herramienta} en esta computadora.`);
  const llave = abrirLlave(archivo);
  if (!llave) fallar('no se pudo abrir ' + archivo + '. Solo lo abre el usuario de Windows que lo guardó, en esta computadora.');
  {
    // Cada herramienta viene en una conexión, que trae cómo se prueba su llave.
    const conexion = conexionDe(herramienta);
    if (!conexion || !fs.existsSync(path.join(conexion, 'probar.mjs'))) fallar(`sé probar las herramientas de una conexión instalada. No encuentro la conexión «${herramienta}».`);
    const { probar } = await import(pathToFileURL(path.join(conexion, 'probar.mjs')).href);
    process.exitCode = (await probar({ llave, archivo })) ? 0 : 1;
  }
} else {
  fallar('órdenes: pedir, sobre, abrir, probar, terminar.');
}
