#!/usr/bin/env node
// El panel de administración: una página web, solo en el servidor central, para ver cómo va la instalación.
//
//   node panel.mjs encender [--puerto 4747]     se queda encendido en http://localhost:4747
//   node panel.mjs foto                         lo mismo que muestra, como JSON, para un agente o una prueba
//   node panel.mjs marcar agente <agente> <instrucciones|conexiones|rutinas|skills> <estado> [--nota "…"]
//   node panel.mjs marcar instalacion <paso> <estado> [--nota "…"]
//   node panel.mjs marcar conexion <herramienta> <estado> [--nombre "…"] [--nota "…"] [--base si|no]
//   node panel.mjs marcar persona <correo> <estado> [--nota "…"]
//
// El estado es «listo», «por revisar» o «falta». Corre desde la carpeta de la instalación, la que tiene
// khala.json, o con --instalacion <carpeta>.
//
// Es una ventana, no otra fuente: lee los archivos que ya existen y no guarda copia de nada. No tiene base
// de datos. Solo mira: no acepta más que pedidos de lectura, y los cambios siguen pasando por gobernanza.
// Lo único que se anota es lo que una persona da por bueno, con «marcar», en
// `sistema-gobernanza/datos/avance.json`.
//
// Escucha solo en esta computadora (127.0.0.1): desde otra no se puede abrir. Por eso todavía no pide
// identificarse. Nunca muestra el contenido de una llave: de las llaves solo lee el nombre del archivo.
// Los datos salen de panel-datos.mjs y las pantallas, de panel-pantallas.mjs.
import http from 'node:http';
import path from 'node:path';
import { instalacion, personaDeGit } from './comun.mjs';
import { foto, marcar, ESTADOS, PUNTOS } from './panel-datos.mjs';
import { inicio, agentes, agente, personas, rutinas, conexiones, actividad, informe, noExiste } from './panel-pantallas.mjs';

const [orden, ...resto] = process.argv.slice(2);
const opcion = (n) => { const i = resto.indexOf('--' + n); return i >= 0 ? resto[i + 1] : undefined; };
const fallar = (t) => { console.error('panel: ' + t); process.exit(1); };
let inst;
try { inst = instalacion(opcion('instalacion') || process.cwd()); } catch (e) { fallar(e.message); }
if (!inst) fallar('córrelo desde la carpeta de la instalación, la que tiene khala.json, o con --instalacion.');

// La foto sin el texto de las instrucciones ni la lista de llaves: lo que un agente necesita para decir cómo va todo.
const sinTextos = (f) => ({ ...f, agentes: f.agentes.map(({ instrucciones, ...a }) => a), llaves: undefined });

function atender(pedido, respuesta) {
  const decir = (codigo, tipo, cuerpo) => { respuesta.writeHead(codigo, { 'Content-Type': tipo + '; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src data:" }); respuesta.end(pedido.method === 'HEAD' ? '' : cuerpo); };
  // Solo se atiende a quien pide por el nombre de esta computadora: evita que otra página web lea el panel.
  if (!/^(localhost|127\.0\.0\.1)(:\d+)?$/.test(pedido.headers.host || '')) return decir(403, 'text/plain', 'El panel solo se abre desde esta computadora.');
  if (!['GET', 'HEAD'].includes(pedido.method)) return decir(405, 'text/plain', 'El panel solo se mira: no acepta cambios.');
  try {
    const u = new URL(pedido.url, 'http://localhost'), ruta = decodeURIComponent(u.pathname).replace(/\/+$/, '') || '/', q = u.searchParams, f = foto(inst);
    if (ruta === '/foto.json') return decir(200, 'application/json', JSON.stringify(sinTextos(f), null, 1));
    const html = ruta === '/' ? inicio(f, inst.raiz) : ruta === '/agentes' ? agentes(f, q) : ruta.startsWith('/agentes/') ? agente(f, ruta.slice(9)) : ruta === '/personas' ? personas(f) : ruta === '/rutinas' ? rutinas(f)
      : ruta === '/conexiones' ? conexiones(f) : ruta === '/actividad' ? actividad(f, inst.raiz, q.get('dia')) : ruta === '/actividad/informe' ? informe(f, inst.raiz, q.get('dia'), q.get('archivo')) : null;
    return html ? decir(200, 'text/html', html) : decir(404, 'text/html', noExiste(f));
  } catch (x) { return decir(500, 'text/plain', 'El panel no pudo leer la instalación: ' + x.message); }
}

if (orden === 'foto') console.log(JSON.stringify(sinTextos(foto(inst)), null, 1));
else if (orden === 'marcar') {
  const [que, cual, a, b] = resto.filter((x, i) => !x.startsWith('--') && !(resto[i - 1] || '').startsWith('--'));
  const [p, estado] = que === 'agente' ? [a, b] : [undefined, a];
  if (!que || !cual || !estado) fallar(`uso: panel.mjs marcar agente <agente> <${Object.keys(PUNTOS).join('|')}> <estado> | marcar instalacion|conexion|persona <cuál> <estado>. El estado: ${ESTADOS.join(', ')}.`);
  try {
    const archivo = marcar(inst, { que, cual, punto: p, estado, nota: opcion('nota'), nombre: opcion('nombre'), base: opcion('base') === undefined ? undefined : opcion('base') === 'si', quien: opcion('quien') || personaDeGit(path.join(inst.raiz, 'agentes', 'sistema-gobernanza')) || '' });
    console.log(`Marcado: ${que} ${cual}${p ? ' · ' + p : ''} · ${estado}. Quedó en ${archivo}; falta guardarlo y subirlo.`);
  } catch (x) { fallar(x.message); }
} else if (orden === 'encender') {
  const puerto = Number(opcion('puerto') || process.env.KHALA_PANEL_PUERTO || 4747);
  const servidor = http.createServer(atender);
  servidor.on('error', (x) => { if (x.code === 'EADDRINUSE') { console.log(`panel: ya hay algo encendido en el puerto ${puerto}. No arranco otro.`); process.exit(0); } fallar(x.message); });
  servidor.listen(puerto, '127.0.0.1', () => console.log(`panel: encendido en http://localhost:${servidor.address().port} · ${inst.sistema} · ${new Date().toISOString()}`));
} else fallar('uso: panel.mjs encender [--puerto 4747] | foto | marcar …');
