#!/usr/bin/env node
// Qué versión de Khala usa esta computadora: la que aprobó la empresa, y ninguna otra.
//
//   node actualizar.mjs ver                              qué versión está aprobada, cuáles están bajadas y cuál se usa
//   node actualizar.mjs aprobar <versión> [--simular]    gobernanza, con gerencia: anota la versión aprobada y la sube
//   node actualizar.mjs bajar [--simular]                esta computadora baja la versión aprobada y comprueba su huella
//   node actualizar.mjs usar [--simular]                 Claude pasa a cargar los paquetes desde la versión bajada
//   node actualizar.mjs al-dia [--simular]               bajar y usar, solo si la computadora no usa ya la aprobada.
//                                                        «usar» lo corre el programa de la versión recién bajada
//   node actualizar.mjs revisar                          lo corre el gancho al abrir una sesión: avisa si hay versión nueva
//
// Corre desde la carpeta de la instalación o desde la de un agente; también acepta --instalacion <carpeta>.
// Vale solo para una instalación con la forma decidida el 9-dic-2026:
//
//   <instalación>\khala\instalacion\     copia del repositorio «instalacion» de la empresa. Su khala.json dice la
//                                        versión aprobada: "khala": { "version": "0.3.0", "huella": "<commit>" }
//   <instalación>\khala\versiones\<v>\   cada versión bajada, tal como está en el instalador de Khala
//   <instalación>\khala\en-uso.json      cuál usa esta computadora y cuál usaba antes
//   <instalación>\.claude-plugin\        el índice que lee Claude. Lo escribe «usar»; no se edita a mano
//
// Cómo viaja una versión. Khala se publica en el instalador general, con una etiqueta por versión («v0.3.0»).
// «aprobar» busca esa etiqueta y anota, junto al número, la huella: el commit exacto al que apunta. «bajar» trae
// esa etiqueta y compara la huella: si alguien movió la etiqueta después de la aprobación, no instala nada. Así
// una computadora solo ejecuta el código que la empresa aprobó. Volver atrás es aprobar de nuevo la versión
// anterior: su carpeta se conserva, así que no hay que bajarla otra vez.
//
// Cómo la carga Claude. Claude acepta como origen de paquetes una carpeta del disco, y la lee en su sitio. El
// índice va en la raíz de la instalación porque Claude solo deja nombrar paquetes que estén dentro de la carpeta
// del índice, y ahí están los dos: el núcleo, en khala\versiones\<v>\paquetes\, y las conexiones de la empresa,
// en conexiones\. El origen lleva el nombre del sistema, el mismo que ya usan los agentes («core@<sistema>»): al
// registrarlo de nuevo con ese nombre, Claude cambia de dónde lee y los agentes conservan sus paquetes. Nunca se
// quita el origen anterior: quitarlo desinstala los paquetes y borra «enabledPlugins» de cada agente.
// Comprobado el 10-dic-2026 con Claude 2.1.341.
//
// Ninguna orden de aquí reinicia nada. Las sesiones abiertas siguen con la versión anterior hasta que se abren
// de nuevo. El motor y el panel del servidor se relevan solos desde la 0.3.2: cuando ven que la versión en uso
// cambió, encienden a su reemplazo y terminan, sin cortar ninguna rutina (relevo.mjs). Por eso se conserva la
// versión anterior: un programa encendido sigue leyendo de su carpeta hasta que se releva.
// Las pruebas ponen un Claude de mentira en KHALA_CLAUDE.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { instalacion, esServidor } from './comun.mjs';

class Falla extends Error {}
const fallar = (t) => { throw new Falla(t); };
const args = process.argv.slice(2), orden = args[0], simular = args.includes('--simular');
const opcion = (n) => { const i = args.indexOf('--' + n); return i >= 0 && args[i + 1] && !args[i + 1].startsWith('--') ? args[i + 1] : undefined; };
const suelto = args.slice(1).find((x, i, l) => !x.startsWith('--') && !(l[i - 1] || '').startsWith('--'));

const informe = [];
let faltas = 0;
const bien = (t) => { informe.push('  bien   ' + t); };
const falta = (t) => { faltas++; informe.push('  FALTA  ' + t); };
const aviso = (t) => { informe.push('  aviso  ' + t); };
const haria = (t) => { if (simular) informe.push('  haría  ' + t); return !simular; };

const ORIGEN = 'https://github.com/pylon-lab/pylon-khala-instalador.git';
const VERSION = /^\d+\.\d+\.\d+$/, HUELLA = /^[0-9a-f]{40}$/;
const leer = (f) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return null; } };
const escribir = (f, j) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, JSON.stringify(j, null, 2) + '\n'); };
const ultima = (t) => String(t || '').trim().split(/\r?\n/).pop();
const correr = (exe, a, opts = {}) => { const r = spawnSync(exe, a, { encoding: 'utf8', windowsHide: true, timeout: 300000, ...opts, env: { ...process.env, GIT_TERMINAL_PROMPT: '0', GCM_INTERACTIVE: 'never', ...(opts.env || {}) } }); return { ok: r.status === 0, salida: (r.stdout || '').trim(), error: (r.stderr || '').trim() }; };
const git = (a, cwd) => correr('git', a, cwd ? { cwd } : {});
const borrar = (p) => { try { fs.rmSync(p, { recursive: true, force: true, maxRetries: 3 }); } catch { /* en uso */ } return !fs.existsSync(p); };
const mismaCarpeta = (a, b) => path.resolve(a).toLowerCase() === path.resolve(b).toLowerCase();

// ---- la instalación y sus carpetas ----
let inst, KHALA, COPIA, VERSIONES, EN_USO;
function situar() {
  inst = instalacion(opcion('instalacion') || undefined);
  if (!inst) fallar('córrelo desde la carpeta de la instalación o desde la de un agente, o con --instalacion.');
  KHALA = path.join(inst.raiz, 'khala'); COPIA = path.join(KHALA, 'instalacion'); VERSIONES = path.join(KHALA, 'versiones'); EN_USO = path.join(KHALA, 'en-uso.json');
  if (!mismaCarpeta(inst.archivo, path.join(COPIA, 'khala.json'))) fallar(`esta instalación tiene la forma de antes: su configuración está suelta en ${inst.archivo}. Las versiones se bajan solo con la forma nueva, donde la configuración es una copia del repositorio «instalacion» de la empresa, en ${COPIA}. Se pasa a ella con «mudar.mjs configuracion».`);
}
// La configuración de la empresa, tal como está en su repositorio: sin lo que es solo de esta computadora.
const configuracion = () => leer(path.join(COPIA, 'khala.json')) || fallar(`no se puede leer ${path.join(COPIA, 'khala.json')}.`);
const marca = (v) => leer(path.join(VERSIONES, v, 'khala-bajada.json'));
const bajadas = () => (fs.existsSync(VERSIONES) ? fs.readdirSync(VERSIONES).filter((v) => VERSION.test(v) && marca(v)) : []);
function aprobada() {
  const k = configuracion().khala;
  if (!k || !k.version) fallar('la empresa todavía no aprobó ninguna versión de Khala. La aprueba gobernanza, con gerencia: actualizar.mjs aprobar <versión>.');
  if (!VERSION.test(k.version) || !HUELLA.test(k.huella || '')) fallar(`la versión aprobada está mal anotada en ${path.join(COPIA, 'khala.json')}: hace falta «version» con tres números y «huella» con el commit entero. Se anota con «aprobar», no a mano.`);
  return { version: k.version, huella: k.huella, origen: k.origen || ORIGEN };
}

// ---- aprobar: gobernanza anota la versión y su huella ----
function aprobar() {
  const v = suelto;
  if (!VERSION.test(v || '')) fallar('uso: actualizar.mjs aprobar <versión> [--simular]. La versión son tres números, como 0.3.0.');
  const c = configuracion(), origen = (c.khala || {}).origen || ORIGEN, etiqueta = `refs/tags/v${v}`;
  const r = git(['ls-remote', origen, etiqueta, etiqueta + '^{}']);
  if (!r.ok) fallar(`no se pudo consultar el instalador de Khala (${origen}): ${ultima(r.error)}`);
  // Una etiqueta con nota apunta a un objeto propio; la línea «^{}» trae el commit. Una sin nota, directo.
  const refs = Object.fromEntries(r.salida.split(/\r?\n/).filter(Boolean).map((l) => l.split(/\s+/).reverse()));
  const huella = refs[etiqueta + '^{}'] || refs[etiqueta];
  if (!huella) fallar(`Khala ${v} no existe en el instalador (${origen}): no hay una etiqueta v${v}.`);
  const antes = c.khala || {};
  const esRepo = fs.existsSync(path.join(COPIA, '.git')), ya = antes.version === v && antes.huella === huella;
  // Ya aprobada no quiere decir subida: si la vez anterior no se pudo guardar o subir, repetir la orden lo termina.
  // Se mira la versión del último commit, no si el archivo cambió: otro cambio a mano no es la aprobación.
  const sinGuardar = () => { let k = {}; try { k = JSON.parse(git(['show', 'HEAD:khala.json'], COPIA).salida).khala || {}; } catch { /* todavía no está guardado */ } return k.version !== v || k.huella !== huella; };
  const pendiente = ya && esRepo && (sinGuardar() || Number(git(['rev-list', '--count', '@{u}..HEAD'], COPIA).salida) > 0);
  if (ya && !pendiente) return bien(`Khala ${v} ya estaba aprobada, con la misma huella`);
  if (antes.version === v && !ya) aviso(`la etiqueta v${v} ya no apunta al commit que se aprobó antes (${antes.huella.slice(0, 10)}): alguien la movió en el instalador. Se anota el de ahora`);
  if (ya) {
    if (!haria(`terminar de subir la aprobación de Khala ${v}, que quedó solo en esta computadora`)) return;
  } else {
    if (!haria(`anotar Khala ${v} (huella ${huella.slice(0, 10)}) como la versión aprobada${antes.version ? `, en lugar de la ${antes.version}` : ''}, guardarlo y subirlo`)) return;
    escribir(path.join(COPIA, 'khala.json'), { ...c, khala: { ...antes, version: v, huella } });
    bien(`Khala ${v} anotada como la versión aprobada (huella ${huella.slice(0, 10)})`);
  }
  if (!esRepo) return aviso(`${COPIA} no es una copia de un repositorio: la aprobación quedó solo en esta computadora`);
  // Firma con lo que git tenga para esta computadora; si no tiene nada, como el servidor de una empresa, con la
  // firma del agente desde el que se corre la orden o, a falta de ese, de gobernanza o de cualquier otro agente.
  const agentes = path.join(inst.raiz, 'agentes'), deAgentes = fs.existsSync(agentes) ? fs.readdirSync(agentes).sort() : [];
  const vecinos = [process.cwd(), ...['sistema-gobernanza', ...deAgentes].map((a) => path.join(agentes, a))].filter((d) => fs.existsSync(path.join(d, '.git')));
  const firma = ['user.name', 'user.email'].flatMap((k) => { const valor = [COPIA, ...vecinos].map((d) => git(['config', k], d).salida).find(Boolean); return valor ? ['-c', `${k}=${valor}`] : []; });
  if (sinGuardar()) {
    let guardado = git(['add', '--', 'khala.json'], COPIA);
    if (guardado.ok) guardado = git([...firma, 'commit', '--quiet', '-m', `Khala ${v} aprobada`, '--', 'khala.json'], COPIA);
    if (!guardado.ok) return falta(`no se pudo guardar la aprobación en el repositorio de instalación: ${ultima(guardado.error || guardado.salida)}`);
  }
  let subida = git([...firma, 'pull', '--quiet', '--rebase', '--autostash'], COPIA);
  if (subida.ok) subida = git(['push', '--quiet'], COPIA);
  subida.ok ? bien('subida al repositorio de instalación de la empresa: cada computadora la recibe con «bajar»') : falta(`quedó guardada en esta computadora y no se pudo subir: ${ultima(subida.error || subida.salida)}. Cuando esté resuelto, corre otra vez la misma orden y termina de subirla (${COPIA})`);
}

// ---- bajar: la versión aprobada, con su huella comprobada ----
function traer() {
  if (fs.existsSync(path.join(COPIA, '.git'))) {
    if (haria('traer la configuración de la empresa')) { const r = git(['pull', '--quiet', '--ff-only'], COPIA); r.ok ? bien('configuración de la empresa al día') : aviso('no se pudo traer la configuración de la empresa; se sigue con la que hay: ' + ultima(r.error)); }
  } else aviso(`${COPIA} no es una copia de un repositorio: se usa la configuración que hay`);
}
function bajar(yaTraida = false) {
  if (!yaTraida) traer();
  const a = aprobada(), destino = path.join(VERSIONES, a.version), ya = marca(a.version);
  if (ya && ya.huella === a.huella) return bien(`Khala ${a.version} ya estaba bajada, con la huella aprobada`);
  if (fs.existsSync(destino)) fallar(`${destino} ya existe y no es lo que se aprobó${ya ? ` (su huella es ${String(ya.huella).slice(0, 10)}, la aprobada ${a.huella.slice(0, 10)})` : ''}. No se toca: revísala y bórrala a mano para bajarla de nuevo.`);
  if (!haria(`bajar Khala ${a.version} de ${a.origen} a ${destino} y comprobar su huella`)) return;
  const tmp = path.join(VERSIONES, '.bajando-' + a.version);
  if (!borrar(tmp)) fallar(`no se pudo limpiar ${tmp}.`);
  fs.mkdirSync(VERSIONES, { recursive: true });
  const r = git(['-c', 'advice.detachedHead=false', 'clone', '--quiet', '--depth', '1', '--branch', 'v' + a.version, a.origen, tmp]);
  if (!r.ok) { borrar(tmp); fallar(`no se pudo bajar Khala ${a.version} de ${a.origen}: ${ultima(r.error)}`); }
  const huella = git(['rev-parse', 'HEAD'], tmp).salida;
  if (huella !== a.huella) { borrar(tmp); fallar(`la huella no coincide: se aprobó ${a.huella.slice(0, 10)} y la etiqueta v${a.version} trae ${huella.slice(0, 10)}. Alguien la movió después de la aprobación. No se instaló nada: gobernanza decide si la aprueba de nuevo.`); }
  const paquetes = paquetesDe(tmp), otras = paquetes.filter((p) => p.version !== a.version);
  if (!paquetes.length || otras.length) { borrar(tmp); fallar(paquetes.length ? `lo bajado no es Khala ${a.version}: ${otras.map((p) => `${p.name} dice ${p.version}`).join(', ')}. No se instaló nada.` : 'lo bajado no trae ningún paquete. No se instaló nada.'); }
  if (!borrar(path.join(tmp, '.git'))) { borrar(tmp); fallar('no se pudo terminar de preparar la carpeta bajada.'); }
  escribir(path.join(tmp, 'khala-bajada.json'), { version: a.version, huella, origen: a.origen, bajada: new Date().toISOString() });
  fs.renameSync(tmp, destino);
  bien(`Khala ${a.version} bajada en ${destino}, con la huella aprobada (${paquetes.map((p) => p.name).join(', ')})`);
  aviso('todavía no se usa: falta «actualizar.mjs usar»');
}

// Los paquetes de una carpeta que tenga la forma del instalador: paquetes\<nombre>\.claude-plugin\plugin.json.
function paquetesDe(dir, sub = 'paquetes') {
  const carpeta = path.join(dir, sub);
  if (!fs.existsSync(carpeta)) return [];
  return fs.readdirSync(carpeta).sort().map((d) => ({ carpeta: d, ...(leer(path.join(carpeta, d, '.claude-plugin', 'plugin.json')) || {}) })).filter((p) => p.name);
}

// ---- Claude ----
function buscarClaude() {
  if (process.env.KHALA_CLAUDE) return process.env.KHALA_CLAUDE;
  const w = correr('where', ['claude']);
  if (w.ok && w.salida) { const l = w.salida.split(/\r?\n/); return l.find((x) => /\.(exe|cmd)$/i.test(x)) || l[0]; }
  const directo = path.join(os.homedir(), '.local', 'bin', 'claude.exe');
  if (fs.existsSync(directo)) return directo;
  // La aplicación de escritorio trae su propio ejecutable y no lo pone a la vista.
  const r = correr('powershell', ['-NoProfile', '-NonInteractive', '-Command', 'Get-ChildItem "$env:LOCALAPPDATA\\Claude-Data","$env:APPDATA\\Claude\\claude-code" -Recurse -Filter claude.exe -ErrorAction SilentlyContinue | Sort-Object LastWriteTime | Select-Object -Last 1 -ExpandProperty FullName']);
  return r.ok && r.salida ? ultima(r.salida) : null;
}
let claude;
// Cada orden de Claude responde con una línea de JSON al final. El Claude de mentira de las pruebas es un .mjs.
// Un Claude anterior no conoce la opción --json en todas sus órdenes (visto el 10-dic-2026 con Claude 2.1.231,
// que la acepta al listar los orígenes y la rechaza al registrar uno): esa orden se repite sin la opción, y
// las siguientes de la misma clase ya van sin ella. Sin JSON se sabe si salió bien, y no el detalle.
const sinJson = new Set();
function pedir(a, cwd) {
  const clase = a.slice(0, a[1] === 'marketplace' ? 3 : 2).join(' ');
  const una = (mas) => (claude.endsWith('.mjs') ? correr(process.execPath, [claude, ...a, ...mas], { cwd }) : correr(claude, [...a, ...mas], { cwd }));
  let r = sinJson.has(clase) ? una([]) : una(['--json']);
  if (!r.ok && !sinJson.has(clase) && /unknown option '?--json/i.test(r.error + '\n' + r.salida)) { sinJson.add(clase); r = una([]); }
  // La lista de orígenes viene como un JSON de varias líneas; lo demás, como una sola línea al final.
  let j = null;
  for (const texto of [r.salida, ultima(r.salida)]) { try { j = JSON.parse(texto); break; } catch { /* no es JSON */ } }
  return { ok: r.ok, j, mensaje: (j && !Array.isArray(j) && j.message) || ultima(r.error || r.salida) };
}
const origenes = () => { const r = pedir(['plugin', 'marketplace', 'list']); return Array.isArray(r.j) ? r.j : []; };

// ---- usar: Claude carga los paquetes desde la versión bajada ----
function usar() {
  const a = aprobada(), bajada = marca(a.version);
  if (!bajada || bajada.huella !== a.huella) fallar(`Khala ${a.version} todavía no está bajada en esta computadora: primero «actualizar.mjs bajar».`);
  claude = buscarClaude() || fallar('no encuentro el ejecutable de Claude.');

  // 1. El índice: el núcleo de la versión aprobada y las conexiones que la empresa tenga en esta computadora.
  const nucleo = paquetesDe(path.join(VERSIONES, a.version)).map((p) => ({ name: p.name, source: `./khala/versiones/${a.version}/paquetes/${p.carpeta}`, description: p.description || '' }));
  const deLaEmpresa = paquetesDe(inst.raiz, 'conexiones').filter((p) => !nucleo.some((n) => n.name === p.name)).map((p) => ({ name: p.name, source: `./conexiones/${p.carpeta}`, description: p.description || '' }));
  const indice = { name: inst.sistema, owner: { name: inst.sistema }, plugins: [...nucleo, ...deLaEmpresa] }, archivo = path.join(inst.raiz, '.claude-plugin', 'marketplace.json');
  const enUso = leer(EN_USO) || {}, nombres = indice.plugins.map((p) => p.name);
  if (haria(`escribir el índice de paquetes en ${archivo}: ${nombres.join(', ')}`)) { escribir(archivo, indice); bien(`índice de paquetes escrito: ${nombres.join(', ')}`); }

  // 2. El origen de paquetes de Claude, con el nombre del sistema. Si ya existía con otro origen, se registra
  //    de nuevo encima: Claude lo reemplaza y los agentes conservan lo instalado. Nunca se quita.
  const actual = origenes().find((o) => o.name === inst.sistema);
  const yaAqui = actual && actual.source === 'directory' && mismaCarpeta(actual.path || actual.installLocation || '', inst.raiz);
  if (yaAqui) { if (haria('pedirle a Claude que lea de nuevo el índice')) { const r = pedir(['plugin', 'marketplace', 'update', inst.sistema]); r.ok ? bien(`Claude leyó de nuevo el origen de paquetes «${inst.sistema}»`) : falta('Claude no pudo leer el índice: ' + r.mensaje); } }
  else if (haria(`registrar en Claude el origen de paquetes «${inst.sistema}» en ${inst.raiz}${actual ? `, en lugar de ${actual.url || actual.path || actual.repo || actual.source}` : ''}`)) {
    const r = pedir(['plugin', 'marketplace', 'add', inst.raiz]);
    r.ok ? bien(`origen de paquetes «${inst.sistema}» registrado en esta carpeta${actual ? `, en lugar de ${actual.url || actual.path || actual.repo || actual.source}` : ''}`) : falta('Claude no aceptó el origen de paquetes: ' + r.mensaje);
  }
  if (faltas) return;

  // 3. Cada agente: los paquetes que él mismo declara, puestos en la versión de ahora.
  const agentes = path.join(inst.raiz, 'agentes'), sufijo = '@' + inst.sistema;
  let cambiados = 0;
  for (const ag of fs.existsSync(agentes) ? fs.readdirSync(agentes).sort() : []) {
    const dir = path.join(agentes, ag), pide = Object.entries((leer(path.join(dir, '.claude', 'settings.json')) || {}).enabledPlugins || {}).filter(([k, v]) => v && k.endsWith(sufijo)).map(([k]) => k.slice(0, -sufijo.length));
    for (const p of pide) {
      if (!nombres.includes(p)) { aviso(`${ag} pide el paquete «${p}» y no está en esta computadora: ni en Khala ${a.version} ni en conexiones\\`); continue; }
      if (!haria(`poner ${p} de ${ag} en la versión de ahora`)) continue;
      // Primero «install», siempre: deja anotado el paquete para este agente, y si ya lo tenía no cambia nada y
      // dice qué versión tiene. Después «update», que lo lleva a la versión del índice, hacia adelante o hacia
      // atrás. El orden importa: en un agente que no lo tiene, «update» no falla, sino que actualiza el de otro
      // agente y este se queda sin el paquete (visto el 10-dic-2026 con Claude 2.1.341).
      const puesto = pedir(['plugin', 'install', p + sufijo, '--scope', 'project'], dir);
      if (!puesto.ok) { falta(`${ag}: no se pudo poner ${p}: ${puesto.mensaje}`); continue; }
      const nuevo = !(puesto.j && puesto.j.installedVersion), al = pedir(['plugin', 'update', p + sufijo, '--scope', 'project'], dir);
      if (!al.ok) { falta(`${ag}: no se pudo poner ${p} en la versión de ahora: ${al.mensaje}`); continue; }
      if (!puesto.j && !al.j) { cambiados++; bien(`${ag}: ${p} puesto en la versión de ahora`); }
      else if (nuevo) { cambiados++; bien(`${ag}: ${p} instalado`); }
      else if (al.j && al.j.updateOutcome === 'updated') { cambiados++; bien(`${ag}: ${p} pasó de ${al.j.oldVersion} a ${al.j.newVersion}`); }
      else bien(`${ag}: ${p} al día`);
    }
    // Al instalar, Claude reescribe .claude/settings.json del agente con otro fin de línea, y git lo da por
    // cambiado sin que haya cambiado nada: confunde a quien mira el agente y hace fallar un «git pull» hecho a
    // mano. Si la única diferencia es esa, se deja el archivo como lo bajó git.
    if (!simular && pide.length && fs.existsSync(path.join(dir, '.git')) && /\.claude\/settings\.json$/m.test(git(['status', '--porcelain', '--', '.claude/settings.json'], dir).salida) && git(['diff', '--quiet', '--ignore-cr-at-eol', '--', '.claude/settings.json'], dir).ok) git(['checkout', '--', '.claude/settings.json'], dir);
  }
  if (simular || faltas) return;

  // 4. Qué se usa y qué se usaba. Se conserva la anterior, para volver atrás; las más viejas se borran.
  const anterior = enUso.version && enUso.version !== a.version ? enUso.version : enUso.anterior;
  escribir(EN_USO, { version: a.version, huella: a.huella, ...(anterior ? { anterior } : {}), desde: enUso.version === a.version && enUso.desde ? enUso.desde : new Date().toISOString() });
  bien(`esta computadora usa Khala ${a.version}${anterior ? `; se conserva la ${anterior} para volver atrás` : ''}`);
  for (const v of fs.readdirSync(VERSIONES)) if (v !== a.version && v !== anterior) borrar(path.join(VERSIONES, v)) ? bien(`se borró ${VERSIONES}\\${v}, que ya no hace falta`) : aviso(`no se pudo borrar ${path.join(VERSIONES, v)}`);
  if (cambiados) aviso('las sesiones que estaban abiertas siguen con la versión anterior hasta que se abran de nuevo');
  // El arranque estable: una copia fuera de la carpeta de la versión, para que lo que enciende a los programas
  // del servidor apunte siempre a la misma ruta. Las versiones anteriores a la 0.3.0 no lo traen.
  const arranque = path.join(VERSIONES, a.version, 'paquetes', 'core', 'programa', 'arrancar.mjs');
  if (fs.existsSync(arranque)) fs.copyFileSync(arranque, path.join(KHALA, 'arrancar.mjs'));
  if (esServidor(inst)) aviso(`el motor y el panel que estén encendidos se relevan solos en cuanto terminen lo que están corriendo, si arrancaron con la 0.3.2 o una posterior. Los que arrancaron con una versión anterior siguen con ella hasta que se apaguen y se enciendan de nuevo: hazlo antes de la próxima versión, porque al cambiar otra vez se borra la carpeta de la que leen.${fs.existsSync(arranque) ? ` Se encienden siempre con la misma orden, sea cual sea la versión: node "${path.join(KHALA, 'arrancar.mjs')}" motor encender --instalacion "${inst.raiz}"` : ''}`);
}

// ---- al-dia: bajar y usar, solo si hace falta ----
// Es lo que corre el motor del servidor una vez al día, y lo que corre la computadora de una persona cuando ella
// dice que sí. Si la computadora ya usa la versión aprobada, no toca nada.
function alDia() {
  traer();
  const k = configuracion().khala;
  if (!k || !k.version) return bien('la empresa todavía no aprobó ninguna versión de Khala: no hay nada que poner al día');
  const a = aprobada(), enUso = leer(EN_USO) || {};
  if (enUso.version === a.version && enUso.huella === a.huella) return bien(`esta computadora ya usa Khala ${a.version}, la que aprobó la empresa`);
  bajar(true);
  if (faltas) return;
  if (simular) { informe.push(`  haría  hacer que Claude cargue Khala ${a.version} en cada agente`); return; }
  // «usar» corre con el programa de la versión recién bajada, no con este: así sus correcciones valen desde el
  // primer momento. En el primer cambio de versión de una empresa hubo que hacerlo a mano. Si la versión bajada no trae el programa,
  // o es esta misma, corre el de aquí.
  const nuevo = path.join(VERSIONES, a.version, 'paquetes', 'core', 'programa', 'actualizar.mjs');
  if (!fs.existsSync(nuevo) || mismaCarpeta(nuevo, fileURLToPath(import.meta.url))) return usar();
  const r = correr(process.execPath, [nuevo, 'usar', '--instalacion', inst.raiz], { timeout: 3600000 });
  for (const l of r.salida.split(/\r?\n/).filter((x) => /^ {0,2}(bien|aviso|FALTA) {2,}/.test(x))) { informe.push('  ' + l.trimStart()); if (/^ {0,2}FALTA/.test(l)) faltas++; }
  if (!r.ok && !faltas) falta(`el programa de Khala ${a.version} no pudo ponerla en uso: ${ultima(r.error || r.salida).replace(/^actualizar: /, '')}`);
}

// ---- revisar: lo corre el gancho al abrir una sesión, en la computadora de una persona ----
// Mira si la empresa aprobó una versión distinta de la que usa esta computadora. Si es así, se lo dice al agente
// para que le pregunte a la persona antes de bajar nada: una actualización es código que se ejecuta. No baja ni
// cambia nada, no falla nunca y calla si no hay novedad. En el servidor calla siempre: ahí revisa el motor.
// Consulta a GitHub como mucho una vez por hora.
function revisar() {
  let aqui;
  try { aqui = instalacion(opcion('instalacion') || undefined); } catch { return; }
  if (!aqui) return;
  const khala = path.join(aqui.raiz, 'khala'), copia = path.join(khala, 'instalacion');
  if (!mismaCarpeta(aqui.archivo, path.join(copia, 'khala.json')) || esServidor(aqui)) return;
  const anotado = path.join(khala, 'revisado.json');
  if (fs.existsSync(path.join(copia, '.git')) && Date.now() - ((leer(anotado) || {}).cuando || 0) > 3600000) {
    correr('git', ['pull', '--quiet', '--ff-only'], { cwd: copia, timeout: 12000 });
    try { escribir(anotado, { cuando: Date.now() }); } catch { /* sin permiso de escritura: se revisa de nuevo la próxima vez */ }
  }
  const k = (leer(path.join(copia, 'khala.json')) || {}).khala, uso = leer(path.join(khala, 'en-uso.json')) || {};
  if (!k || !VERSION.test(k.version || '') || (uso.version === k.version && uso.huella === k.huella)) return;
  const esta = fileURLToPath(import.meta.url);
  console.log(`[Khala] La empresa aprobó Khala ${k.version} y esta computadora ${uso.version ? 'usa la ' + uso.version : 'todavía no usa ninguna versión bajada'}. Antes de lo demás, díselo a la persona en una línea y pregúntale si la instala ahora; tarda unos minutos. Si dice que sí, corre: node "${esta}" al-dia --instalacion "${aqui.raiz}" y, cuando termine, pídele que cierre y vuelva a abrir sus sesiones para que tomen la versión nueva. Si dice que no, sigue con lo que pidió: se le preguntará otra vez en la próxima sesión.`);
}

// ---- ver ----
function ver() {
  const k = configuracion().khala, enUso = leer(EN_USO);
  console.log(`Instalación: ${inst.raiz}  ·  sistema «${inst.sistema}»`);
  console.log(`Aprobada por la empresa: ${k && k.version ? `Khala ${k.version} (huella ${String(k.huella || '').slice(0, 10)})` : 'ninguna todavía'}`);
  const hay = bajadas();
  console.log(`Bajadas en esta computadora: ${hay.length ? hay.join(', ') : 'ninguna'}`);
  console.log(`En uso: ${enUso ? `Khala ${enUso.version}${enUso.anterior ? `; antes, la ${enUso.anterior}` : ''}` : 'ninguna de las bajadas'}`);
  if (k && k.version && !hay.includes(k.version)) console.log('Falta: actualizar.mjs bajar');
  else if (k && k.version && (!enUso || enUso.version !== k.version)) console.log('Falta: actualizar.mjs usar');
}

try {
  if (orden === 'revisar') { try { revisar(); } catch { /* el gancho nunca estorba al abrir una sesión */ } process.exit(0); }
  if (!['ver', 'aprobar', 'bajar', 'usar', 'al-dia'].includes(orden)) fallar('uso: actualizar.mjs ver  ·  actualizar.mjs aprobar <versión> [--simular]  ·  actualizar.mjs bajar [--simular]  ·  actualizar.mjs usar [--simular]  ·  actualizar.mjs al-dia [--simular]');
  situar();
  ({ ver, aprobar, bajar: () => bajar(), usar, 'al-dia': alDia })[orden]();
  if (informe.length) console.log(informe.join('\n'));
  if (faltas) { console.log(`\n${faltas === 1 ? 'Falta 1 cosa' : 'Faltan ' + faltas + ' cosas'}. Se resuelve y se corre la misma orden otra vez.`); process.exitCode = 1; }
} catch (e) {
  if (informe.length) console.log(informe.join('\n'));
  console.error('actualizar: ' + (e instanceof Falla ? e.message : (e && e.message) || e));
  process.exitCode = 1;
}
