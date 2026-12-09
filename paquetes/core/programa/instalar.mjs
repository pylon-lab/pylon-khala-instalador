#!/usr/bin/env node
// Instala a una persona en su computadora. Son tres órdenes, que corren entre dos computadoras:
//
//   En la computadora nueva   node instalar.mjs computadora --organizacion <org> --sistema <nombre>
//                                  [--raiz C:\<nombre>] [--correo <correo> --nombre "<Nombre Apellido>"] [--simular]
//                             Revisa los programas y la cuenta de GitHub, baja los agentes que le tocan a la
//                             persona, instala sus paquetes y deja hecho el pedido de llaves.
//   En el servidor            node instalar.mjs sobres <persona> --publica <texto del pedido>
//                             Arma un solo paquete con todas las llaves de esa persona, cada una en su sobre.
//   En la computadora nueva   node instalar.mjs recibir --paquete <texto>
//                             Guarda las llaves, cierra el pedido, las prueba y comprueba la identidad.
//
// Además, en el servidor:     node instalar.mjs estado <persona>     qué tiene lista esa persona y qué le falta.
//
// Ningún paso muestra una llave. No inicia sesión por nadie: si falta la cuenta de GitHub o la sesión de
// Google, lo dice y la persona lo hace. Solo Windows por ahora.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { instalacion, nombreLimpio, personaDeGit, abrirLlave, guardarLlave, moduloDe } from './comun.mjs';

class Falla extends Error {}
const fallar = (t) => { throw new Falla(t); };
const AQUI = path.dirname(fileURLToPath(import.meta.url));
const [orden, ...resto] = process.argv.slice(2);
const opcion = (n) => { const i = resto.indexOf('--' + n); return i >= 0 ? resto[i + 1] : undefined; };
const tiene = (n) => resto.includes('--' + n);
const suelto = resto.find((x, i) => !x.startsWith('--') && !(resto[i - 1] || '').startsWith('--'));
const OAEP = { padding: crypto.constants.RSA_PKCS1_OAEP_PADDING, oaepHash: 'sha256' };
const codigoDe = (der) => { const h = crypto.createHash('sha256').update(der).digest('hex').toUpperCase(); return h.slice(0, 4) + '-' + h.slice(4, 8); };

const informe = [];
const bien = (t) => { informe.push('  bien   ' + t); };
const falta = (t) => { informe.push('  FALTA  ' + t); };
const aviso = (t) => { informe.push('  aviso  ' + t); };
let faltas = 0;

// ---------- programas de la computadora ----------
const correr = (exe, args, opts = {}) => { const r = spawnSync(exe, args, { encoding: 'utf8', windowsHide: true, timeout: 180000, ...opts }); return { ok: r.status === 0, salida: (r.stdout || '').trim(), error: (r.stderr || '').trim() }; };
function buscar(nombre, otros = []) {
  const w = correr('where', [nombre]);
  if (w.ok && w.salida) { const l = w.salida.split(/\r?\n/); return l.find((x) => /\.(exe|cmd)$/i.test(x)) || l[0]; }
  return otros.find((p) => p && fs.existsSync(p)) || null;
}
const buscarGh = () => process.env.KHALA_GH || buscar('gh', [path.join(process.env.ProgramFiles || '', 'GitHub CLI', 'gh.exe'), path.join(process.env.LOCALAPPDATA || '', 'Programs', 'GitHub CLI', 'gh.exe')]);
function buscarClaude() {
  if (process.env.KHALA_CLAUDE) return process.env.KHALA_CLAUDE;
  const directo = buscar('claude', [path.join(os.homedir(), '.local', 'bin', 'claude.exe')]);
  if (directo) return directo;
  // La aplicación de escritorio trae su propio ejecutable y no lo pone a la vista.
  const r = correr('powershell', ['-NoProfile', '-NonInteractive', '-Command', "Get-ChildItem \"$env:LOCALAPPDATA\\Claude-Data\" -Recurse -Filter claude.exe -ErrorAction SilentlyContinue | Sort-Object LastWriteTime | Select-Object -Last 1 -ExpandProperty FullName"]);
  return r.ok && r.salida ? r.salida.split(/\r?\n/).pop() : null;
}

// ---------- computadora ----------
function computadora() {
  const organizacion = opcion('organizacion'), sistema = opcion('sistema');
  if (!/^[A-Za-z0-9][A-Za-z0-9-]*$/.test(organizacion || '') || !nombreLimpio(sistema || '')) fallar('uso: instalar.mjs computadora --organizacion <organización de GitHub> --sistema <nombre> [--raiz <carpeta>] [--correo <correo> --nombre "<Nombre Apellido>"] [--simular]');
  const raiz = path.resolve(opcion('raiz') || path.join(path.parse(process.cwd()).root, sistema));
  const simular = tiene('simular');
  const haria = (t) => { if (simular) informe.push('  haría  ' + t); return !simular; };
  const agentes = path.join(raiz, 'agentes'), repoInstalacion = `${sistema}-instalacion`;

  // 1. Programas
  const git = buscar('git'), gh = buscarGh(), claude = buscarClaude();
  const nodo = Number(process.versions.node.split('.')[0]);
  nodo >= 18 ? bien(`Node ${process.versions.node}`) : (falta(`Node 18 o superior (hay ${process.versions.node})`), faltas++);
  git ? bien('git') : (falta('git. Instalar: winget install --id Git.Git -e --source winget'), faltas++);
  gh ? bien('GitHub CLI') : (falta('GitHub CLI. Instalar: winget install --id GitHub.cli -e --source winget'), faltas++);
  claude ? bien('Claude, en ' + claude) : (falta('no encuentro el ejecutable de Claude'), faltas++);
  if (!git || !gh || !claude) return;

  // 2. Cuenta de GitHub. El inicio de sesión lo hace la persona.
  const yo = correr(gh, ['api', 'user', '--jq', '.login']);
  if (!yo.ok) { falta('esta computadora no tiene una cuenta de GitHub conectada. La persona corre: gh auth login --hostname github.com --git-protocol https --web   y después: gh auth setup-git'); faltas++; return; }
  bien(`cuenta de GitHub activa: ${yo.salida}`);
  const lee = correr(git, ['ls-remote', '--exit-code', `https://github.com/${organizacion}/${repoInstalacion}.git`, 'HEAD'], { env: { ...process.env, GIT_TERMINAL_PROMPT: '0', GCM_INTERACTIVE: 'never' }, timeout: 30000 });
  if (!lee.ok) { falta(`la cuenta ${yo.salida} no puede leer ${organizacion}/${repoInstalacion}. O no aceptó la invitación a la organización, o gerencia no la puso en un equipo, o falta: gh auth setup-git`); faltas++; return; }
  bien(`lee ${organizacion}/${repoInstalacion}`);

  // 3. Quién es la persona
  const correo = (opcion('correo') || '').toLowerCase(), nombre = opcion('nombre');
  const actual = correr(git, ['config', '--global', 'user.email']).salida.toLowerCase();
  if (correo && correo !== actual) {
    if (haria(`poner en git el correo ${correo}` + (actual ? ` (hoy dice ${actual})` : ''))) { correr(git, ['config', '--global', 'user.email', correo]); if (nombre) correr(git, ['config', '--global', 'user.name', nombre]); bien(`git firma como ${correo}`); }
  } else if (actual) bien(`git firma como ${actual}`);
  else { falta('git no sabe quién es la persona. Repetir con --correo y --nombre'); faltas++; }

  // 4. El origen de los paquetes y la configuración de la instalación
  const origenes = correr(claude, ['plugin', 'marketplace', 'list']).salida;
  if (origenes.includes(`${repoInstalacion}.git`) || new RegExp(`^\\s*[>❯]?\\s*${sistema}\\s*$`, 'm').test(origenes)) { correr(claude, ['plugin', 'marketplace', 'update', sistema]); bien(`origen de paquetes «${sistema}» al día`); }
  else if (haria(`registrar el origen de paquetes https://github.com/${organizacion}/${repoInstalacion}.git`)) {
    const r = correr(claude, ['plugin', 'marketplace', 'add', `https://github.com/${organizacion}/${repoInstalacion}.git`]);
    r.ok ? bien(`origen de paquetes «${sistema}» registrado`) : (falta('no se pudo registrar el origen de paquetes: ' + (r.error || r.salida).split('\n').pop()), faltas++);
  }
  const plantilla = path.join(os.homedir(), '.claude', 'plugins', 'marketplaces', sistema, 'khala.json');
  if (haria(`crear ${raiz} y copiar ahí khala.json`)) {
    fs.mkdirSync(agentes, { recursive: true });
    if (fs.existsSync(plantilla)) {
      // Lo que la empresa publica manda; lo que solo tiene esta computadora, como la marca de servidor, se conserva.
      let propio = {};
      try { propio = JSON.parse(fs.readFileSync(path.join(raiz, 'khala.json'), 'utf8')); } catch { /* instalación nueva */ }
      fs.writeFileSync(path.join(raiz, 'khala.json'), JSON.stringify({ ...propio, ...JSON.parse(fs.readFileSync(plantilla, 'utf8')) }, null, 2) + '\n');
      fs.rmSync(path.join(raiz, 'retiro.json'), { force: true }); // una instalación nueva empieza sin plazos pendientes
      bien(`configuración puesta en ${path.join(raiz, 'khala.json')}`);
    }
    else { falta(`no encuentro la plantilla ${plantilla}`); faltas++; }
  }

  // 5. Los agentes que le tocan: los repositorios de la organización que la cuenta ve y que tienen cerebro.
  const lista = correr(gh, ['repo', 'list', organizacion, '--json', 'name', '--limit', '300']);
  const repos = lista.ok ? JSON.parse(lista.salida).map((r) => r.name).filter((n) => n !== repoInstalacion).sort() : [];
  const suyos = repos.filter((n) => correr(gh, ['api', `repos/${organizacion}/${n}/contents/brain/CEREBRO.md`, '--silent']).ok);
  if (!suyos.length) aviso('la cuenta no ve ningún agente todavía');
  for (const a of suyos) {
    const dir = path.join(agentes, a);
    if (!fs.existsSync(path.join(dir, '.git'))) {
      if (haria(`bajar el agente ${a}`)) { const r = correr(git, ['clone', '--quiet', `https://github.com/${organizacion}/${a}.git`, dir]); r.ok ? bien(`agente ${a} bajado`) : (falta(`no se pudo bajar ${a}: ${r.error.split('\n').pop()}`), faltas++); }
    } else if (haria(`traer los cambios de ${a}`)) {
      // El instalador reescribe .claude/settings.json con otros finales de línea y git lo ve como cambiado.
      const cambios = correr(git, ['status', '--porcelain'], { cwd: dir }).salida.split(/\r?\n/).filter(Boolean);
      if (cambios.length === 1 && /\.claude\/settings\.json$/.test(cambios[0]) && correr(git, ['diff', '--quiet', '--ignore-cr-at-eol', '--', '.claude/settings.json'], { cwd: dir }).ok) correr(git, ['checkout', '--', '.claude/settings.json'], { cwd: dir });
      const r = correr(git, ['pull', '--quiet', '--ff-only'], { cwd: dir });
      r.ok ? bien(`agente ${a} al día`) : aviso(`no se pudieron traer los cambios de ${a}: ${r.error.split('\n').pop()}`);
    }
    // 6. Sus paquetes: los que el propio agente declara.
    let pide = [];
    try { pide = Object.entries(JSON.parse(fs.readFileSync(path.join(dir, '.claude', 'settings.json'), 'utf8')).enabledPlugins || {}).filter(([, v]) => v).map(([k]) => k); } catch { /* sin paquetes */ }
    for (const p of pide) if (haria(`instalar ${p} en ${a}`)) {
      const r = correr(claude, ['plugin', 'install', p, '--scope', 'project'], { cwd: dir });
      if (r.ok) correr(claude, ['plugin', 'update', p, '--scope', 'project'], { cwd: dir });
      r.ok ? bien(`${a}: ${p}`) : (falta(`${a}: no se pudo instalar ${p}: ${(r.error || r.salida).split('\n').pop()}`), faltas++);
    }
  }

  // 7. El pedido de llaves
  if (faltas || simular) return;
  const par = crypto.generateKeyPairSync('rsa', { modulusLength: 3072 });
  guardarLlave(path.join(raiz, 'llaves', 'pedido.privada'), par.privateKey.export({ type: 'pkcs8', format: 'pem' }));
  const der = par.publicKey.export({ type: 'spki', format: 'der' });
  const quien = correr(git, ['config', '--global', 'user.email']).salida.toLowerCase();
  return ['', 'PEDIDO DE LLAVES', 'computadora: ' + os.hostname(), 'persona: ' + (nombreLimpio(quien.split('@')[0]) || '(sin correo)'), 'codigo: ' + codigoDe(der), 'publica: ' + der.toString('base64')].join('\n');
}

// ---------- sobres (servidor) ----------
function sobres(inst) {
  const persona = nombreLimpio(suelto || ''), publica = opcion('publica');
  if (!persona || !publica) fallar('uso: instalar.mjs sobres <persona> --publica <texto del pedido>');
  if (persona === 'sistema') fallar('la llave de reserva no sale del servidor.');
  let der, clave;
  try { der = Buffer.from(publica, 'base64'); clave = crypto.createPublicKey({ key: der, type: 'spki', format: 'der' }); } catch { fallar('la llave pública no se entiende: cópiala entera.'); }
  // Las llaves de la persona, más el secreto de la aplicación de Google si la instalación exige esa cuenta.
  const nombres = fs.readdirSync(inst.llaves).filter((f) => f.endsWith(`.${inst.sistema}.${persona}.llave`)).map((f) => f.replace(/\.llave$/, '')).sort();
  if ((inst.todo.identidad || {}).google) { const app = `google.${inst.sistema}.aplicacion`; if (fs.existsSync(path.join(inst.llaves, app + '.llave'))) nombres.push(app); else aviso('la instalación exige Google y falta el secreto de su aplicación en el servidor'); }
  if (!nombres.length) fallar(`no hay ninguna llave de ${persona} en ${inst.llaves}. Primero gerencia crea sus conexiones.`);
  const dentro = {};
  for (const nombre of nombres) {
    const llave = abrirLlave(path.join(inst.llaves, nombre + '.llave'));
    if (!llave) fallar('no se pudo abrir ' + nombre);
    dentro[nombre] = crypto.publicEncrypt({ key: clave, ...OAEP }, Buffer.from(JSON.stringify({ nombre, llave }), 'utf8')).toString('base64');
  }
  return ['PAQUETE DE LLAVES', 'persona: ' + persona, 'codigo: ' + codigoDe(der), 'trae: ' + nombres.join(', '), 'paquete: ' + Buffer.from(JSON.stringify(dentro), 'utf8').toString('base64')].join('\n');
}

// ---------- recibir (computadora nueva) ----------
async function recibir(inst) {
  const paquete = opcion('paquete');
  if (!paquete) fallar('uso: instalar.mjs recibir --paquete <texto>');
  const privadaEn = path.join(inst.llaves, 'pedido.privada');
  if (!fs.existsSync(privadaEn)) fallar('no hay un pedido abierto en esta computadora: corre primero «computadora».');
  const pem = abrirLlave(privadaEn);
  let dentro;
  try { dentro = JSON.parse(Buffer.from(paquete, 'base64').toString('utf8')); } catch { fallar('el paquete llegó incompleto: cópialo entero.'); }
  const abiertas = {};
  for (const [nombre, sobre] of Object.entries(dentro)) {
    let d;
    try { d = JSON.parse(crypto.privateDecrypt({ key: pem, ...OAEP }, Buffer.from(sobre, 'base64')).toString('utf8')); } catch { fallar('este paquete no es para esta computadora. No se guardó nada.'); }
    if (d.nombre !== nombre || !/^[a-z0-9]+\.[a-z0-9._-]+$/.test(nombre)) fallar(`el sobre «${nombre}» trae otra llave dentro. No se guardó nada.`);
    abiertas[nombre] = d.llave;
  }
  for (const [nombre, llave] of Object.entries(abiertas)) { guardarLlave(path.join(inst.llaves, nombre + '.llave'), llave); bien('llave guardada: ' + nombre); }
  fs.rmSync(privadaEn);
  bien('pedido cerrado');

  // Probar cada herramienta con la llave recién guardada.
  const { persona } = personaDeGit();
  const propia = (h) => abiertas[`${h}.${inst.sistema}.${persona}`];
  // Cada llave es de un módulo, que trae cómo se prueba la suya y dice él mismo cómo salió.
  for (const h of [...new Set(Object.keys(abiertas).filter((k) => k.endsWith(`.${inst.sistema}.${persona}`)).map((k) => k.split('.')[0]))]) {
    const dir = moduloDe(h);
    if (!dir || !fs.existsSync(path.join(dir, 'probar.mjs'))) continue;
    const sirve = await (await import(pathToFileURL(path.join(dir, 'probar.mjs')).href)).probar({ llave: propia(h), archivo: path.join(inst.llaves, `${h}.${inst.sistema}.${persona}.llave`) });
    if (!sirve) { falta(`${h} no aceptó la llave`); faltas++; }
  }

  // La identidad: lo que la instalación exige para usar los agentes.
  if (inst.todo.identidad) {
    const r = correr(process.execPath, [path.join(AQUI, 'identidad.mjs'), 'ver']);
    r.ok ? bien(r.salida.replace(/^Bien: /, 'identidad: ')) : (falta(r.salida + ((inst.todo.identidad.google && /Google/.test(r.salida)) ? `  →  La persona corre: node "${path.join(AQUI, 'google-entrar.mjs')}"` : '')), faltas++);
  }
}

// ---------- estado (servidor) ----------
function estado(inst) {
  const persona = nombreLimpio(suelto || '') || fallar('uso: instalar.mjs estado <persona>');
  const llaves = fs.readdirSync(inst.llaves).filter((f) => f.endsWith(`.${inst.sistema}.${persona}.llave`)).map((f) => f.split('.')[0]);
  // Se espera la llave de cada módulo que la empresa tiene encendido y que se usa con llave propia.
  const esperadas = (inst.todo.modulos || []).filter((m) => { const d = moduloDe(m); return d && fs.existsSync(path.join(d, 'probar.mjs')); });
  for (const h of llaves.filter((x) => !esperadas.includes(x))) bien(`llave de ${h}`);
  for (const h of esperadas) llaves.includes(h) ? bien(`llave de ${h}`) : aviso(`no tiene llave de ${h}. Si la necesita, gerencia crea su conexión`);
  const que = inst.todo.identidad || {};
  if (que.google) fs.existsSync(path.join(inst.llaves, `google.${inst.sistema}.aplicacion.llave`)) ? bien('secreto de la aplicación de Google, para enviárselo') : (falta('el secreto de la aplicación de Google no está en el servidor'), faltas++);
  // Qué dice el archivo de permisos de la empresa.
  const permisos = path.join(inst.raiz, 'agentes', 'sistema-gobernanza', 'datos', 'permisos.yaml');
  if (fs.existsSync(permisos)) {
    const t = fs.readFileSync(permisos, 'utf8'), m = t.match(new RegExp(`^  (${persona.replace(/\./g, '\\.')}@\\S+):\\s*\\n((?:    .*\\n?)+)`, 'm'));
    if (m) {
      const cuenta = (m[2].match(/github:\s*(\S+)/) || [])[1], equipos = (m[2].match(/equipos:\s*\[(.*?)\]/) || [])[1];
      bien(`en el archivo de permisos: ${m[1]} · GitHub ${cuenta || '(sin cuenta)'} · equipos ${equipos || '(ninguno)'}`);
      // Qué agentes le tocan: los del servidor cuyo nombre calza con una regla que nombra a uno de sus equipos.
      const suyos = new Set([...(equipos || '').split(',').map((e) => e.trim()).filter(Boolean), 'todos']);
      const reglas = [...t.matchAll(/^\s+"([^"]+)":\s*\{(.*)\}\s*$/gm)].map(([, patron, cuerpo]) => ({ patron: new RegExp('^' + patron.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*') + '$'), derechos: Object.fromEntries([...cuerpo.matchAll(/(\w+):\s*\[([^\]]*)\]/g)].map(([, d, l]) => [d, l.split(',').map((e) => e.trim())])) }));
      const carpeta = path.join(inst.raiz, 'agentes');
      const le = fs.readdirSync(carpeta).filter((a) => fs.existsSync(path.join(carpeta, a, 'brain', 'CEREBRO.md'))).sort().map((a) => {
        const puede = new Set(reglas.filter((r) => r.patron.test(a)).flatMap((r) => Object.entries(r.derechos).filter(([, eq]) => eq.some((e) => suyos.has(e))).map(([d]) => d)));
        return puede.has('administra') || puede.has('escribe') ? `${a} (escribe)` : puede.has('lee') ? `${a} (solo lee)` : null;
      }).filter(Boolean);
      le.length ? bien('agentes que le tocan, según el archivo de permisos: ' + le.join(', ')) : aviso('según el archivo de permisos, no le toca ningún agente');
    } else { falta(`no está en el archivo de permisos (${permisos})`); faltas++; }
  } else aviso('no encuentro el archivo de permisos en esta computadora');
  if (que.google) aviso('revisar a mano que esté anotada en la aplicación de Google, si la aplicación está en modo de prueba');
}

async function principal() {
  let salida;
  if (orden === 'computadora') salida = computadora();
  else {
    const inst = instalacion();
    if (!inst) fallar('esta carpeta no está dentro de una instalación de Khala: falta el archivo khala.json. Córrelo desde la carpeta de la instalación o desde la de un agente.');
    if (orden === 'sobres') salida = sobres(inst);
    else if (orden === 'recibir') await recibir(inst);
    else if (orden === 'estado') estado(inst);
    else fallar('órdenes: computadora, sobres, recibir, estado.');
  }
  if (informe.length) console.log(informe.join('\n'));
  if (salida) console.log(salida);
  if (faltas) { console.log(`\n${faltas === 1 ? 'Falta 1 cosa' : 'Faltan ' + faltas + ' cosas'}. Se resuelven y se vuelve a correr la misma orden: lo ya hecho no se repite.`); process.exitCode = 1; }
}
principal().catch((e) => { if (informe.length) console.log(informe.join('\n')); console.error('instalar: ' + (e instanceof Falla ? e.message : (e && e.message) || e)); process.exitCode = 1; });
