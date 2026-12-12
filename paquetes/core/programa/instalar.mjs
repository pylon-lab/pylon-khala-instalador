#!/usr/bin/env node
// Instala el servidor de una empresa nueva, con una orden, y a cada persona en su computadora, con tres.
//
// El servidor de una empresa que todavía no tiene Khala:
//
//   En el servidor            node instalar.mjs servidor --organizacion <org> --sistema <nombre>
//                                  [--raiz C:\<nombre>] [--correo <correo> --nombre "<Nombre Apellido>"] [--simular]
//                             La corre una persona de gerencia, dueña de la organización de GitHub, que ya
//                             existe. Deja el permiso base de la organización en «ninguno»; crea los dos
//                             repositorios de la empresa, «instalacion» y «conexiones»; anota como aprobada la
//                             versión de Khala de este instalador, la baja y la pone en uso; crea los dos agentes
//                             que toda empresa tiene, sistema-gobernanza y area-empresa; anota a esa persona en
//                             gerencia; escribe el método de las rutinas; y crea la tarea programada, que
//                             enciende el motor y el panel. Si la empresa ya está instalada, no hace nada.
//
// Una persona en su computadora. Son tres órdenes, que corren entre dos computadoras:
//
//   En la computadora nueva   node instalar.mjs computadora --organizacion <org> --sistema <nombre>
//                                  [--raiz C:\<nombre>] [--correo <correo> --nombre "<Nombre Apellido>"] [--simular]
//                             Revisa los programas y la cuenta de GitHub, baja los agentes que le tocan a la
//                             persona, instala sus paquetes y deja hecho el pedido de llaves. Si la empresa
//                             ya aprobó una versión de Khala en su repositorio de instalación, arma la forma
//                             nueva: khala\instalacion, conexiones\ y la versión aprobada en khala\versiones.
//   En el servidor            node instalar.mjs sobres <persona> --publica <texto del pedido>
//                             Arma un solo paquete con todas las llaves de esa persona, cada una en su sobre.
//                             Si el archivo de permisos anota qué equipos reciben la llave de una conexión
//                             (sección «llaves»), la que no es para ninguno de sus equipos no viaja.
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
import { instalacion, nombreLimpio, personaDeGit, abrirLlave, guardarLlave, conexionDe, equiposConLlave, leemeDe } from './comun.mjs';
import { leerPermisos, derechosDe } from './panel-datos.mjs';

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
// Las pruebas ponen programas de mentira (GitHub CLI, Claude) escritos en .mjs: esos se corren con Node.
const correr = (exe, args, opts = {}) => { const [e, a] = /\.mjs$/i.test(exe) ? [process.execPath, [exe, ...args]] : [exe, args]; const r = spawnSync(e, a, { encoding: 'utf8', windowsHide: true, timeout: 180000, ...opts }); return { ok: r.status === 0, salida: (r.stdout || '').trim(), error: (r.stderr || '').trim() }; };
// Dónde están los repositorios: en GitHub, salvo en las pruebas, que ponen aquí una carpeta con repositorios de mentira.
const GITHUB = (process.env.KHALA_GITHUB || 'https://github.com').replace(/[\\/]+$/, '');
const enGitHub = (organizacion, repo) => `${GITHUB}/${organizacion}/${repo}.git`;
const SIN_PREGUNTAR = { ...process.env, GIT_TERMINAL_PROMPT: '0', GCM_INTERACTIVE: 'never' };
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
  const r = correr('powershell', ['-NoProfile', '-NonInteractive', '-Command', "Get-ChildItem \"$env:LOCALAPPDATA\\Claude-Data\",\"$env:APPDATA\\Claude\\claude-code\" -Recurse -Filter claude.exe -ErrorAction SilentlyContinue | Sort-Object LastWriteTime | Select-Object -Last 1 -ExpandProperty FullName"]);
  return r.ok && r.salida ? r.salida.split(/\r?\n/).pop() : null;
}

// Las líneas del informe de otra orden, para sumarlas a este. La primera llega sin su sangría, porque la salida
// se recorta: se le devuelve.
const lineasDe = (salida) => salida.split(/\r?\n/).filter((l) => /^ {0,2}(bien|aviso|FALTA|haría) {2,}/.test(l)).map((l) => '  ' + l.trimStart());

// Los programas que hacen falta en cualquier computadora. Devuelve dónde están, o null si falta alguno.
function programas() {
  const git = buscar('git'), gh = buscarGh(), claude = buscarClaude();
  const nodo = Number(process.versions.node.split('.')[0]);
  nodo >= 18 ? bien(`Node ${process.versions.node}`) : (falta(`Node 18 o superior (hay ${process.versions.node})`), faltas++);
  git ? bien('git') : (falta('git. Instalar: winget install --id Git.Git -e --source winget'), faltas++);
  gh ? bien('GitHub CLI') : (falta('GitHub CLI. Instalar: winget install --id GitHub.cli -e --source winget'), faltas++);
  claude ? bien('Claude, en ' + claude) : (falta('no encuentro el ejecutable de Claude'), faltas++);
  return git && gh && claude ? { git, gh, claude } : null;
}
// Con qué correo firma git en esta computadora: de ahí sale quién es la persona. Devuelve el correo que queda.
function firmaDeGit(git, haria) {
  const correo = (opcion('correo') || '').toLowerCase(), nombre = opcion('nombre');
  const actual = correr(git, ['config', '--global', 'user.email']).salida.toLowerCase();
  if (correo && correo !== actual) {
    if (haria(`poner en git el correo ${correo}` + (actual ? ` (hoy dice ${actual})` : ''))) { correr(git, ['config', '--global', 'user.email', correo]); if (nombre) correr(git, ['config', '--global', 'user.name', nombre]); bien(`git firma como ${correo}`); }
    return correo;
  }
  if (actual) bien(`git firma como ${actual}`);
  else { falta('git no sabe quién es la persona. Repetir con --correo y --nombre'); faltas++; }
  return actual;
}

// ---------- computadora ----------
function computadora() {
  const organizacion = opcion('organizacion'), sistema = opcion('sistema');
  if (!/^[A-Za-z0-9][A-Za-z0-9-]*$/.test(organizacion || '') || !nombreLimpio(sistema || '')) fallar('uso: instalar.mjs computadora --organizacion <organización de GitHub> --sistema <nombre> [--raiz <carpeta>] [--correo <correo> --nombre "<Nombre Apellido>"] [--simular]');
  const raiz = path.resolve(opcion('raiz') || path.join(path.parse(process.cwd()).root, sistema));
  const simular = tiene('simular');
  const haria = (t) => { if (simular) informe.push('  haría  ' + t); return !simular; };
  const agentes = path.join(raiz, 'agentes');

  // 1. Programas
  const tiene_ = programas();
  if (!tiene_) return;
  const { git, gh, claude } = tiene_;

  // 2. Cuenta de GitHub. El inicio de sesión lo hace la persona.
  const yo = correr(gh, ['api', 'user', '--jq', '.login']);
  if (!yo.ok) { falta('esta computadora no tiene una cuenta de GitHub conectada. La persona corre: gh auth login --hostname github.com --git-protocol https --web   y después: gh auth setup-git'); faltas++; return; }
  bien(`cuenta de GitHub activa: ${yo.salida}`);
  // El repositorio de instalación de la empresa se llama «instalacion»; el de antes, «<sistema>-instalacion».
  const lee = (repo) => correr(git, ['ls-remote', '--exit-code', enGitHub(organizacion, repo), 'HEAD'], { env: SIN_PREGUNTAR, timeout: 30000 }).ok;
  const repoInstalacion = ['instalacion', `${sistema}-instalacion`].find(lee);
  if (!repoInstalacion) { falta(`la cuenta ${yo.salida} no puede leer ${organizacion}/instalacion ni ${organizacion}/${sistema}-instalacion. O no aceptó la invitación a la organización, o gerencia no la puso en un equipo, o falta: gh auth setup-git`); faltas++; return; }
  bien(`lee ${organizacion}/${repoInstalacion}`);

  // 3. Quién es la persona
  firmaDeGit(git, haria);

  // 4. La configuración de la empresa y de dónde salen los paquetes. Hay dos formas, y la decide la empresa:
  //    si su repositorio de instalación dice una versión aprobada de Khala («actualizar.mjs aprobar»), la
  //    computadora se arma con la forma nueva; si no, como hasta el 10-dic-2026.
  //    Forma nueva: la configuración es una copia de ese repositorio, en khala\instalacion; las conexiones de la
  //    empresa bajan a conexiones\; y la versión aprobada de Khala, a khala\versiones. Lo hace actualizar.mjs.
  const copia = path.join(raiz, 'khala', 'instalacion'), ultima = (t) => String(t || '').trim().split(/\r?\n/).pop();
  const subOrden = (o) => {
    // Una hora: «usar» le pone a cada agente sus paquetes, uno por uno. En la primera instalación de verdad, 34
    // agentes con cuatro paquetes tardaron seis minutos, y el límite de antes eran diez.
    const r = correr(process.execPath, [path.join(AQUI, 'actualizar.mjs'), o, '--instalacion', raiz], { env: { ...process.env, CLAUDE_PROJECT_DIR: '', KHALA_AGENTE: '' }, timeout: 3600000 });
    // «bajar» avisa que la versión todavía no se usa: aquí confunde, porque «usar» corre enseguida, en esta misma orden.
    for (const l of lineasDe(r.salida)) { if (/^ {2}aviso {2}todavía no se usa/.test(l)) continue; informe.push(l); }
    if (!r.ok) { if (r.error) falta(ultima(r.error).replace(/^actualizar: /, '')); faltas++; }
  };
  let nueva = fs.existsSync(path.join(copia, '.git'));
  if (nueva) {
    if (haria('traer la configuración de la empresa')) { const r = correr(git, ['pull', '--quiet', '--ff-only'], { cwd: copia, env: SIN_PREGUNTAR }); r.ok ? bien('configuración de la empresa al día') : aviso('no se pudo traer la configuración de la empresa; se sigue con la que hay: ' + ultima(r.error)); }
  } else {
    // Se baja aparte para mirarla antes de decidir: puesta en khala\instalacion, los programas ya la leerían de ahí.
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'khala-instalacion-'));
    let conf = null;
    if (correr(git, ['clone', '--quiet', enGitHub(organizacion, repoInstalacion), tmp], { env: SIN_PREGUNTAR }).ok) { try { conf = JSON.parse(fs.readFileSync(path.join(tmp, 'khala.json'), 'utf8')); } catch { /* sin configuración */ } }
    nueva = Boolean(conf && conf.khala && conf.khala.version);
    if (nueva && fs.existsSync(path.join(raiz, 'khala.json'))) {
      fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 3 });
      falta(`esta computadora ya está instalada con la forma de antes, y la empresa pasó a la nueva. Primero se muda su configuración: node "${path.join(AQUI, 'mudar.mjs')}" configuracion --instalacion "${raiz}"`); faltas++;
      return;
    }
    if (nueva && haria(`bajar la configuración de la empresa a ${copia}`)) {
      fs.mkdirSync(path.dirname(copia), { recursive: true });
      fs.cpSync(tmp, copia, { recursive: true });
      bien(`configuración de la empresa puesta en ${path.join(copia, 'khala.json')}`);
    }
    fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 3 });
  }
  if (nueva) {
    const dirConexiones = path.join(raiz, 'conexiones');
    if (fs.existsSync(path.join(dirConexiones, '.git'))) {
      if (haria('traer los cambios de las conexiones de la empresa')) { const r = correr(git, ['pull', '--quiet', '--ff-only'], { cwd: dirConexiones, env: SIN_PREGUNTAR }); r.ok ? bien('conexiones de la empresa al día') : aviso('no se pudieron traer los cambios de las conexiones: ' + ultima(r.error)); }
    } else if (lee('conexiones')) {
      if (haria(`bajar las conexiones de la empresa a ${dirConexiones}`)) { const r = correr(git, ['clone', '--quiet', enGitHub(organizacion, 'conexiones'), dirConexiones], { env: SIN_PREGUNTAR }); r.ok ? bien('conexiones de la empresa bajadas') : (falta('no se pudieron bajar las conexiones de la empresa: ' + ultima(r.error)), faltas++); }
    } else aviso(`la cuenta no ve un repositorio «conexiones» en ${organizacion}: esta computadora queda sin conexiones a las herramientas`);
    if (!simular) { fs.mkdirSync(agentes, { recursive: true }); fs.rmSync(path.join(raiz, 'retiro.json'), { force: true }); }
    if (haria('bajar la versión de Khala que aprobó la empresa y comprobar su huella')) subOrden('bajar');
    if (faltas) return;
  }
  const origenes = nueva ? '' : correr(claude, ['plugin', 'marketplace', 'list']).salida;
  if (nueva) { /* el origen de paquetes lo registra «actualizar.mjs usar», después de bajar los agentes */ }
  else if (origenes.includes(`${repoInstalacion}.git`) || new RegExp(`^\\s*[>❯]?\\s*${sistema}\\s*$`, 'm').test(origenes)) { correr(claude, ['plugin', 'marketplace', 'update', sistema]); bien(`origen de paquetes «${sistema}» al día`); }
  else if (haria(`registrar el origen de paquetes ${enGitHub(organizacion, repoInstalacion)}`)) {
    const r = correr(claude, ['plugin', 'marketplace', 'add', enGitHub(organizacion, repoInstalacion)]);
    r.ok ? bien(`origen de paquetes «${sistema}» registrado`) : (falta('no se pudo registrar el origen de paquetes: ' + (r.error || r.salida).split('\n').pop()), faltas++);
  }
  const plantilla = path.join(os.homedir(), '.claude', 'plugins', 'marketplaces', sistema, 'khala.json');
  if (!nueva && haria(`crear ${raiz} y copiar ahí khala.json`)) {
    fs.mkdirSync(agentes, { recursive: true });
    if (fs.existsSync(plantilla)) {
      // Lo que la empresa publica manda; lo que solo tiene esta computadora, como la marca de servidor, se conserva.
      let propio = {};
      try { propio = JSON.parse(fs.readFileSync(path.join(raiz, 'khala.json'), 'utf8')); } catch { /* instalación nueva */ }
      const junta = { ...propio, ...JSON.parse(fs.readFileSync(plantilla, 'utf8')) };
      if (junta.conexiones) delete junta.modulos; // «modulos» es el nombre anterior de «conexiones»: no quedan las dos
      fs.writeFileSync(path.join(raiz, 'khala.json'), JSON.stringify(junta, null, 2) + '\n');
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
      if (haria(`bajar el agente ${a}`)) { const r = correr(git, ['clone', '--quiet', enGitHub(organizacion, a), dir]); r.ok ? bien(`agente ${a} bajado`) : (falta(`no se pudo bajar ${a}: ${r.error.split('\n').pop()}`), faltas++); }
    } else if (haria(`traer los cambios de ${a}`)) {
      // El instalador reescribe .claude/settings.json con otros finales de línea y git lo ve como cambiado.
      const cambios = correr(git, ['status', '--porcelain'], { cwd: dir }).salida.split(/\r?\n/).filter(Boolean);
      if (cambios.length === 1 && /\.claude\/settings\.json$/.test(cambios[0]) && correr(git, ['diff', '--quiet', '--ignore-cr-at-eol', '--', '.claude/settings.json'], { cwd: dir }).ok) correr(git, ['checkout', '--', '.claude/settings.json'], { cwd: dir });
      const r = correr(git, ['pull', '--quiet', '--ff-only'], { cwd: dir });
      r.ok ? bien(`agente ${a} al día`) : aviso(`no se pudieron traer los cambios de ${a}: ${r.error.split('\n').pop()}`);
    }
    // 6. Sus paquetes: los que el propio agente declara. En la forma nueva los pone «usar», más abajo.
    if (nueva) continue;
    let pide = [];
    try { pide = Object.entries(JSON.parse(fs.readFileSync(path.join(dir, '.claude', 'settings.json'), 'utf8')).enabledPlugins || {}).filter(([, v]) => v).map(([k]) => k); } catch { /* sin paquetes */ }
    for (const p of pide) if (haria(`instalar ${p} en ${a}`)) {
      const r = correr(claude, ['plugin', 'install', p, '--scope', 'project'], { cwd: dir });
      if (r.ok) correr(claude, ['plugin', 'update', p, '--scope', 'project'], { cwd: dir });
      r.ok ? bien(`${a}: ${p}`) : (falta(`${a}: no se pudo instalar ${p}: ${(r.error || r.salida).split('\n').pop()}`), faltas++);
    }
  }
  // 6, en la forma nueva: Claude pasa a cargar los paquetes desde la versión bajada, en cada agente.
  if (nueva && haria('hacer que Claude cargue los paquetes de cada agente desde la versión bajada')) subOrden('usar');

  // Si la empresa exige la cuenta de Google, el último paso lo hace la persona en el navegador: se le avisa desde
  // ahora, para que no la sorprenda después de recibir las llaves.
  try { if ((JSON.parse(fs.readFileSync(path.join(nueva ? copia : raiz, 'khala.json'), 'utf8')).identidad || {}).google) aviso('después de recibir las llaves queda un paso que hace la persona, en el navegador: entrar con su cuenta de Google de la empresa. Conviene tenerla a mano'); } catch { /* sin configuración a la vista: no se avisa */ }

  // 7. El pedido de llaves
  if (faltas || simular) return;
  const par = crypto.generateKeyPairSync('rsa', { modulusLength: 3072 });
  guardarLlave(path.join(raiz, 'llaves', 'pedido.privada'), par.privateKey.export({ type: 'pkcs8', format: 'pem' }));
  const der = par.publicKey.export({ type: 'spki', format: 'der' });
  const quien = correr(git, ['config', '--global', 'user.email']).salida.toLowerCase();
  return ['', 'PEDIDO DE LLAVES', 'computadora: ' + os.hostname(), 'persona: ' + (nombreLimpio(quien.split('@')[0]) || '(sin correo)'), 'codigo: ' + codigoDe(der), 'publica: ' + der.toString('base64')].join('\n');
}

// ---------- servidor (una empresa nueva) ----------
// Arma el servidor de una empresa que todavía no tiene Khala. Cada paso mira antes si ya está hecho, así que la
// orden se puede repetir después de resolver una falta. Lo que crea en GitHub es privado.
// Las pruebas ponen el instalador de Khala de mentira en KHALA_INSTALADOR.
function servidor() {
  const organizacion = opcion('organizacion'), sistema = opcion('sistema');
  if (!/^[A-Za-z0-9][A-Za-z0-9-]*$/.test(organizacion || '') || !nombreLimpio(sistema || '')) fallar('uso: instalar.mjs servidor --organizacion <organización de GitHub> --sistema <nombre> [--raiz <carpeta>] [--correo <correo> --nombre "<Nombre Apellido>"] [--simular]');
  const raiz = path.resolve(opcion('raiz') || path.join(path.parse(process.cwd()).root, sistema));
  const simular = tiene('simular');
  const haria = (t) => { if (simular) informe.push('  haría  ' + t); return !simular; };
  const ultima = (t) => String(t || '').trim().split(/\r?\n/).pop();
  const leer = (f) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return null; } };
  const poner = (f, texto) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, texto); };
  const KHALA = path.join(raiz, 'khala'), copia = path.join(KHALA, 'instalacion'), propia = path.join(KHALA, 'esta-computadora.json');
  const dirConexiones = path.join(raiz, 'conexiones'), agentes = path.join(raiz, 'agentes');

  // 1. Programas
  const hay = programas();
  if (!hay) return;
  const { git, gh } = hay;

  // 2. La cuenta de GitHub: tiene que ser dueña de la organización, que ya existe. Una organización no se crea
  //    con un programa: la crea una persona, en la página de GitHub.
  const yo = correr(gh, ['api', 'user', '--jq', '.login']);
  if (!yo.ok) { falta('esta computadora no tiene una cuenta de GitHub conectada. La persona corre: gh auth login --hostname github.com --git-protocol https --web   y después: gh auth setup-git'); faltas++; return; }
  bien(`cuenta de GitHub activa: ${yo.salida}`);
  const rol = correr(gh, ['api', `user/memberships/orgs/${organizacion}`, '--jq', '.role']);
  if (!rol.ok) { falta(`la cuenta ${yo.salida} no es de la organización ${organizacion} de GitHub, o esa organización no existe. La crea una persona de gerencia, en el plan gratuito, en https://github.com/account/organizations/new, y con esa misma cuenta se corre esta orden`); faltas++; return; }
  if (rol.salida !== 'admin') { falta(`la cuenta ${yo.salida} está en la organización ${organizacion}, pero no es su dueña. El servidor lo instala una persona de gerencia que sea dueña de la organización`); faltas++; return; }
  bien(`${yo.salida} es dueña de la organización ${organizacion}`);
  // El permiso base en «ninguno»: nadie ve un repositorio que no le hayan dado a su equipo.
  const base = correr(gh, ['api', `orgs/${organizacion}`, '--jq', '.default_repository_permission']);
  if (base.ok && base.salida === 'none') bien('en la organización nadie ve un repositorio que no le toque: su permiso base es «ninguno»');
  else if (haria(`poner en «ninguno» el permiso base de la organización${base.ok ? ` (hoy es «${base.salida}»)` : ''}: así nadie ve un repositorio que no le hayan dado a su equipo`)) {
    const r = correr(gh, ['api', '-X', 'PATCH', `orgs/${organizacion}`, '-f', 'default_repository_permission=none', '--silent']);
    r.ok ? bien('permiso base de la organización puesto en «ninguno»') : (falta('no se pudo poner en «ninguno» el permiso base de la organización: ' + ultima(r.error || r.salida) + '. Si GitHub dice que a la sesión le falta permiso, la persona lo amplía con: gh auth refresh --hostname github.com --scopes admin:org   y repite la orden. No se creó nada'), faltas++);
  }

  // 3. Quién es la persona: la primera de gerencia.
  const correo = firmaDeGit(git, haria);

  // 4. ¿La empresa ya está instalada? Esta orden es para la primera vez, o para repetirla en este mismo servidor.
  const lee = (repo) => correr(git, ['ls-remote', '--exit-code', enGitHub(organizacion, repo), 'HEAD'], { env: SIN_PREGUNTAR, timeout: 30000 }).ok;
  const yaServidor = (leer(propia) || {}).servidor === true;
  const existente = ['instalacion', `${sistema}-instalacion`].find(lee);
  if (existente && !yaServidor) { falta(`${organizacion} ya tiene su repositorio «${existente}»: la empresa ya está instalada, y esta computadora no es su servidor. Para la computadora de una persona se usa la misma orden sin --servidor. Reemplazar un servidor que se perdió todavía no lo hace el instalador`); faltas++; return; }
  if (fs.existsSync(path.join(raiz, 'khala.json'))) { falta(`${raiz} ya tiene una instalación con la forma de antes. Se muda con mudar.mjs; esta orden es para una empresa nueva`); faltas++; return; }
  if (faltas) return;

  // Guarda lo que hay en una carpeta y lo sube a un repositorio privado nuevo de la organización.
  const crearRepositorio = (nombre, dir, descripcion) => {
    const g = (...a) => correr(git, a, { cwd: dir, env: SIN_PREGUNTAR });
    if (!fs.existsSync(path.join(dir, '.git')) && !g('init', '--quiet', '-b', 'main').ok) return 'no se pudo preparar la carpeta con git';
    g('add', '-A');
    if (!g('rev-parse', '--verify', '--quiet', 'HEAD').ok) { const c = g('commit', '--quiet', '-m', descripcion); if (!c.ok) return ultima(c.error || c.salida); }
    const r = correr(gh, ['repo', 'create', `${organizacion}/${nombre}`, '--private', '--description', descripcion, '--source', dir, '--push']);
    return r.ok ? '' : ultima(r.error || r.salida);
  };

  // 5. Esta computadora es el servidor. Se anota antes de crear nada en GitHub: si la orden se corta, al
  //    repetirla se reconoce a sí misma.
  if (yaServidor) bien('esta computadora ya está anotada como el servidor');
  else if (haria(`crear ${raiz} y anotar que esta computadora es el servidor`)) {
    poner(propia, JSON.stringify({ servidor: true, llaves: 'llaves' }, null, 2) + '\n');
    for (const d of [agentes, path.join(raiz, 'llaves')]) fs.mkdirSync(d, { recursive: true });
    bien(`${raiz} creada; esta computadora queda anotada como el servidor`);
  }

  // 6. La configuración de la empresa: su repositorio «instalacion».
  if (existente) bien(`la configuración de la empresa ya está en ${organizacion}/${existente}`);
  else if (haria(`crear el repositorio privado ${organizacion}/instalacion, con la configuración de la empresa, y dejar su copia en ${copia}`)) {
    if (!fs.existsSync(path.join(copia, 'khala.json'))) {
      const origen = process.env.KHALA_INSTALADOR;
      poner(path.join(copia, 'khala.json'), JSON.stringify({ sistema, organizacion, ...(origen ? { khala: { origen } } : {}) }, null, 2) + '\n');
      poner(path.join(copia, 'README.md'), leemeDe(sistema, organizacion));
    }
    const mal = crearRepositorio('instalacion', copia, `Configuración de ${sistema} para Khala`);
    mal ? (falta(`no se pudo crear ${organizacion}/instalacion: ${mal}`), faltas++) : bien(`repositorio ${organizacion}/instalacion creado, privado; su copia está en ${copia}`);
  }

  // 7. Las conexiones a las herramientas: son de la empresa y nacen vacías.
  if (fs.existsSync(path.join(dirConexiones, '.git')) && lee('conexiones')) bien('las conexiones de la empresa ya tienen su repositorio');
  else if (!fs.existsSync(dirConexiones) && lee('conexiones')) {
    if (haria(`bajar las conexiones de la empresa a ${dirConexiones}`)) { const r = correr(git, ['clone', '--quiet', enGitHub(organizacion, 'conexiones'), dirConexiones], { env: SIN_PREGUNTAR }); r.ok ? bien('conexiones de la empresa bajadas') : (falta('no se pudieron bajar las conexiones de la empresa: ' + ultima(r.error)), faltas++); }
  } else if (haria(`crear el repositorio privado ${organizacion}/conexiones, todavía sin ninguna conexión, y dejar su copia en ${dirConexiones}`)) {
    if (!fs.existsSync(path.join(dirConexiones, 'README.md'))) poner(path.join(dirConexiones, 'README.md'), LEEME_CONEXIONES(sistema));
    const mal = crearRepositorio('conexiones', dirConexiones, `Conexiones de ${sistema} a sus herramientas`);
    mal ? (falta(`no se pudo crear ${organizacion}/conexiones: ${mal}`), faltas++) : bien(`repositorio ${organizacion}/conexiones creado, privado y todavía sin conexiones; su copia está en ${dirConexiones}`);
  }

  const version = (leer(path.join(AQUI, '..', '.claude-plugin', 'plugin.json')) || {}).version;
  const aprobada = ((leer(path.join(copia, 'khala.json')) || {}).khala || {}).version;
  if (simular) {
    for (const t of [
      aprobada ? `seguir con Khala ${aprobada}, la que la empresa ya aprobó` : `anotar Khala ${version} como la versión aprobada por la empresa`,
      'bajar esa versión, comprobar su huella y hacer que Claude cargue de ahí los paquetes',
      'crear los dos agentes que toda empresa tiene desde el primer día, cada uno con su repositorio privado: sistema-gobernanza y area-empresa',
      `anotar a ${correo || 'la persona que instala'} en el equipo gerencia del archivo de permisos, y escribir el método de las rutinas: encendido, sin despertar agentes todavía y con el modo instalación`,
      'crear la tarea programada de Windows y encender con ella el motor de rutinas y el panel',
    ]) informe.push('  haría  ' + t);
    return;
  }
  if (faltas) return;

  // Las órdenes que ya existen hacen el resto. Corren paradas en la instalación, sin heredar el agente desde el
  // que se haya lanzado esta orden.
  let programasDe = AQUI;
  const sub = (programa, args) => {
    const r = correr(process.execPath, [path.join(programasDe, programa + '.mjs'), ...args], { cwd: raiz, env: { ...process.env, CLAUDE_PROJECT_DIR: '', KHALA_AGENTE: '' }, timeout: 3600000 });
    // Dos avisos de las órdenes de versión no dicen nada en un servidor que recién nace: se callan.
    for (const l of lineasDe(r.salida)) { if (l.startsWith('  haría') || /^ {2}aviso {2}(todavía no se usa|el motor y el panel que estén encendidos)/.test(l)) continue; informe.push(l); if (r.ok && l.startsWith('  FALTA')) faltas++; }
    if (!r.ok) { if (r.error) falta(ultima(r.error).replace(/^[a-z]+: /, '')); faltas++; }
    return !faltas;
  };

  // 8. La versión de Khala. La primera la elige quien instala: es la de este instalador. Las siguientes las
  //    aprueba gobernanza, con gerencia.
  if (!aprobada) {
    if (!/^\d+\.\d+\.\d+$/.test(version || '')) { falta('este instalador no dice qué versión de Khala es'); faltas++; return; }
    if (!sub('actualizar', ['aprobar', version, '--instalacion', raiz])) return;
  }
  if (!sub('actualizar', ['bajar', '--instalacion', raiz]) || !sub('actualizar', ['usar', '--instalacion', raiz])) return;
  // Desde aquí corren los programas de la versión bajada, que es la aprobada y tiene la huella comprobada.
  programasDe = path.join(KHALA, 'versiones', (leer(path.join(KHALA, 'en-uso.json')) || {}).version || '', 'paquetes', 'core', 'programa');

  // 9. Los dos agentes que toda empresa tiene desde el primer día.
  if (!sub('agente', ['base'])) return;

  // 10. La primera persona de gerencia y el método de las rutinas, en gobernanza.
  const gobernanza = path.join(agentes, 'sistema-gobernanza'), archivoPermisos = path.join(gobernanza, 'datos', 'permisos.yaml'), archivoMetodo = path.join(gobernanza, 'datos', 'rutinas.json');
  const tocados = [];
  if (fs.existsSync(archivoPermisos) && correo.includes('@') && !leerPermisos(archivoPermisos).personas.length) {
    const t = fs.readFileSync(archivoPermisos, 'utf8'), salto = t.includes('\r\n') ? '\r\n' : '\n';
    if (/^personas:[ \t]*\r?$/m.test(t)) {
      fs.writeFileSync(archivoPermisos, t.replace(/^personas:[ \t]*\r?\n/m, (m) => m + [`  ${correo}:`, `    github: ${yo.salida}`, '    equipos: [gerencia]', ''].join(salto)));
      tocados.push('datos/permisos.yaml');
      bien(`${correo} anotada en el archivo de permisos, en el equipo gerencia, con su cuenta de GitHub ${yo.salida}`);
    } else aviso('el archivo de permisos no tiene la sección «personas» donde se la espera: la primera persona de gerencia se anota a mano');
  }
  if (!fs.existsSync(archivoMetodo) && fs.existsSync(gobernanza)) {
    const hoy = new Date(), dia = `${hoy.getFullYear()}-${String(hoy.getMonth() + 1).padStart(2, '0')}-${String(hoy.getDate()).padStart(2, '0')}`;
    poner(archivoMetodo, JSON.stringify({ encendido: true, despertar: false, instalacion: { encendido: true, desde: dia, por: nombreLimpio(correo.split('@')[0]) || yo.salida } }, null, 2) + '\n');
    tocados.push('datos/rutinas.json');
    bien('método de las rutinas escrito en gobernanza: el motor reparte los mensajes entre agentes y todavía no despierta a ninguno. Va con el modo instalación encendido: gerencia aprueba cada rutina en la sesión de su agente');
  }
  if (tocados.length) {
    const g = (...a) => correr(git, a, { cwd: gobernanza, env: SIN_PREGUNTAR });
    g('add', '--', ...tocados);
    const subido = g('commit', '--quiet', '-m', 'Instalación: la primera persona de gerencia y el método de las rutinas', '--', ...tocados).ok && g('pull', '--quiet', '--rebase', '--autostash').ok && g('push', '--quiet').ok;
    if (!subido) { falta(`lo anotado en gobernanza no se pudo guardar y subir: se revisa con git status en ${gobernanza}`); faltas++; }
  }

  // 11. Lo que queda encendido: la tarea programada, que se corre en el momento.
  if (!sub('tarea', ['crear', '--encender', '--instalacion', raiz])) return;

  // Lo que sigue lo hace una persona.
  return ['', `EL SERVIDOR DE ${sistema.toUpperCase()} QUEDÓ INSTALADO`, '', 'Lo que sigue lo hace una persona de gerencia:',
    '  1. En la aplicación de Claude de esta computadora, en los ajustes de Code, apagar «Connect new sessions to Remote Control»: así ninguna sesión del servidor se ve desde otra computadora.',
    `  2. Abrir una sesión en ${path.join(agentes, 'sistema-gobernanza')} y otra en ${path.join(agentes, 'area-empresa')}, para que aparezcan en la aplicación.`,
    '  3. Mirar el panel, que dice qué falta: http://localhost:4747',
    '  4. Con gobernanza, en su sesión: los equipos y las personas, los demás agentes y las conexiones a las herramientas.',
    `  5. La computadora de cada persona se instala con la misma orden, sin --servidor, con su correo y su nombre. Está en el README de ${organizacion}/instalacion.`].join('\n');
}

// El README con que nace el repositorio de conexiones de una empresa.
const LEEME_CONEXIONES = (sistema) => [
  `# Conexiones de ${sistema}`,
  '',
  `Las conexiones de ${sistema} a sus herramientas: una carpeta por herramienta. Son de la empresa: Khala no trae`,
  'ninguna. Cada computadora tiene una copia de este repositorio en su carpeta `conexiones`.',
  '',
  'Cómo se construye una conexión, con qué forma y con qué permisos, lo explican las guías que vienen con Khala,',
  'en la carpeta `khala\\versiones\\<versión>\\conexiones-modelo` de la instalación.',
  '',
  'Aquí nunca va una llave: las llaves viven en cada computadora, en su carpeta `llaves`.',
  '',
].join('\n');

// ---------- sobres (servidor) ----------
function sobres(inst) {
  const persona = nombreLimpio(suelto || ''), publica = opcion('publica');
  if (!persona || !publica) fallar('uso: instalar.mjs sobres <persona> --publica <texto del pedido>');
  if (persona === 'sistema') fallar('la llave de reserva no sale del servidor.');
  let der, clave;
  try { der = Buffer.from(publica, 'base64'); clave = crypto.createPublicKey({ key: der, type: 'spki', format: 'der' }); } catch { fallar('la llave pública no se entiende: cópiala entera.'); }
  // Las llaves de la persona, más el secreto de la aplicación de Google si la instalación exige esa cuenta.
  const todas = fs.readdirSync(inst.llaves).filter((f) => f.endsWith(`.${inst.sistema}.${persona}.llave`)).map((f) => f.replace(/\.llave$/, '')).sort();
  // Si la empresa anotó qué equipos reciben la llave de una conexión («llaves», en el archivo de permisos), la
  // que no es para ninguno de los equipos de la persona se queda en el servidor. «todos» incluye a cualquiera.
  // Una conexión sin anotar viaja como siempre.
  const suyos = ((leerPermisos(path.join(inst.raiz, 'agentes', 'sistema-gobernanza', 'datos', 'permisos.yaml')).personas.find((p) => p.corta === persona) || {}).equipos || []);
  const nombres = todas.filter((n) => {
    const conexion = n.split('.')[0], para = equiposConLlave(inst, conexion);
    if (!para || para.includes('todos') || para.some((e) => suyos.includes(e))) return true;
    aviso(`la llave de ${conexion} no viaja: es para ${para.join(', ') || 'ningún equipo'}, y ${persona} ${suyos.length ? 'está en ' + suyos.join(', ') : 'no tiene equipos en el archivo de permisos'}`);
    return false;
  });
  if ((inst.todo.identidad || {}).google) { const app = `google.${inst.sistema}.aplicacion`; if (fs.existsSync(path.join(inst.llaves, app + '.llave'))) nombres.push(app); else aviso('la instalación exige Google y falta el secreto de su aplicación en el servidor'); }
  if (!nombres.length) fallar(todas.length ? `ninguna de las llaves de ${persona} es para sus equipos, según «llaves» del archivo de permisos: no hay nada que llevar.` : `no hay ninguna llave de ${persona} en ${inst.llaves}. Primero gerencia crea sus conexiones.`);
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
  // Cada llave es de una conexión, que trae cómo se prueba la suya y dice ella misma cómo salió.
  for (const h of [...new Set(Object.keys(abiertas).filter((k) => k.endsWith(`.${inst.sistema}.${persona}`)).map((k) => k.split('.')[0]))]) {
    const dir = conexionDe(h);
    if (!dir || !fs.existsSync(path.join(dir, 'probar.mjs'))) continue;
    const sirve = await (await import(pathToFileURL(path.join(dir, 'probar.mjs')).href)).probar({ llave: propia(h), archivo: path.join(inst.llaves, `${h}.${inst.sistema}.${persona}.llave`) });
    if (!sirve) { falta(`${h} no aceptó la llave`); faltas++; }
  }

  // La identidad: lo que la instalación exige para usar los agentes.
  if (inst.todo.identidad) {
    const r = correr(process.execPath, [path.join(AQUI, 'identidad.mjs'), 'ver']);
    // La orden para entrar con Google va con el arranque estable, que no lleva el número de versión en la ruta.
    const estable = path.join(inst.raiz, 'khala', 'arrancar.mjs'), entrar = fs.existsSync(estable) ? `node "${estable}" google-entrar` : `node "${path.join(AQUI, 'google-entrar.mjs')}"`;
    const ver = fs.existsSync(estable) ? `node "${estable}" identidad ver` : `node "${path.join(AQUI, 'identidad.mjs')}" ver`;
    r.ok ? bien(r.salida.replace(/^Bien: /, 'identidad: ')) : (falta(r.salida + ((inst.todo.identidad.google && /Google/.test(r.salida)) ? `  →  Las llaves ya quedaron guardadas: este paso es aparte y lo hace la persona, en el navegador. Parada en ${inst.raiz}, corre: ${entrar}   Tiene 10 minutos desde que se abre el enlace. Si su cuenta de la empresa está en otro perfil de Chrome, copia el enlace y lo abre ahí. Al terminar se comprueba con: ${ver}` : '')), faltas++);
  }
}

// ---------- estado (servidor) ----------
function estado(inst) {
  const persona = nombreLimpio(suelto || '') || fallar('uso: instalar.mjs estado <persona>');
  const llaves = fs.readdirSync(inst.llaves).filter((f) => f.endsWith(`.${inst.sistema}.${persona}.llave`)).map((f) => f.split('.')[0]);
  // Se espera la llave de cada conexión que la empresa tiene encendida y que se usa con llave propia. La lista
  // está en «conexiones» del khala.json; quien se instaló antes del 9-dic-2026 la tiene como «modulos».
  const esperadas = (inst.todo.conexiones || inst.todo.modulos || []).filter((m) => { const d = conexionDe(m); return d && fs.existsSync(path.join(d, 'probar.mjs')); });
  // Qué dice el archivo de permisos de la empresa. Se lee con el mismo lector del panel, que entiende los
  // finales de línea de Windows: antes se leía aquí aparte y con ellos se perdían los equipos de la persona.
  const archivo = path.join(inst.raiz, 'agentes', 'sistema-gobernanza', 'datos', 'permisos.yaml');
  const permisos = leerPermisos(archivo), ella = permisos.personas.find((p) => p.corta === persona);
  const suyos = new Set([...((ella || {}).equipos || []), 'todos']);
  // La llave de una conexión solo se echa de menos si es para alguno de sus equipos («llaves», en el archivo de
  // permisos). Una conexión sin anotar se espera como siempre.
  const leToca = (h) => { const para = equiposConLlave(inst, h); return !para || para.some((e) => suyos.has(e)); };
  const paraQuien = (h) => (equiposConLlave(inst, h) || []).join(', ') || 'ningún equipo';
  for (const h of llaves.filter((x) => !esperadas.includes(x))) bien(`llave de ${h}`);
  for (const h of esperadas) {
    if (llaves.includes(h)) leToca(h) ? bien(`llave de ${h}`) : aviso(`tiene llave de ${h}, y esa llave es para ${paraQuien(h)}: no viaja a su computadora`);
    else if (leToca(h)) aviso(`no tiene llave de ${h}. Si la necesita, gerencia crea su conexión`);
    else bien(`sin llave de ${h}: no le toca, es para ${paraQuien(h)}`);
  }
  const que = inst.todo.identidad || {};
  if (que.google) fs.existsSync(path.join(inst.llaves, `google.${inst.sistema}.aplicacion.llave`)) ? bien('secreto de la aplicación de Google, para enviárselo') : (falta('el secreto de la aplicación de Google no está en el servidor'), faltas++);
  if (!permisos.existe) aviso('no encuentro el archivo de permisos en esta computadora');
  else if (!ella) { falta(`no está en el archivo de permisos (${archivo})`); faltas++; }
  else {
    bien(`en el archivo de permisos: ${ella.correo} · GitHub ${ella.github || '(sin cuenta)'} · equipos ${ella.equipos.join(', ') || '(ninguno)'}`);
    // Qué agentes le tocan: los del servidor cuyo nombre calza con una regla que nombra a uno de sus equipos.
    const carpeta = path.join(inst.raiz, 'agentes');
    const le = fs.readdirSync(carpeta).filter((a) => fs.existsSync(path.join(carpeta, a, 'brain', 'CEREBRO.md'))).sort().map((a) => {
      const d = derechosDe(permisos, a), puede = (que) => d[que].some((e) => suyos.has(e));
      return puede('administra') || puede('escribe') ? `${a} (escribe)` : puede('lee') ? `${a} (solo lee)` : null;
    }).filter(Boolean);
    le.length ? bien('agentes que le tocan, según el archivo de permisos: ' + le.join(', ')) : aviso('según el archivo de permisos, no le toca ningún agente');
  }
  if (que.google) aviso('revisar a mano que esté anotada en la aplicación de Google, si la aplicación está en modo de prueba');
}

async function principal() {
  let salida;
  if (orden === 'computadora') salida = computadora();
  else if (orden === 'servidor') salida = servidor();
  else {
    const inst = instalacion();
    if (!inst) fallar('esta carpeta no está dentro de una instalación de Khala: falta el archivo khala.json. Córrelo desde la carpeta de la instalación o desde la de un agente.');
    if (orden === 'sobres') salida = sobres(inst);
    else if (orden === 'recibir') await recibir(inst);
    else if (orden === 'estado') estado(inst);
    else fallar('órdenes: computadora, servidor, sobres, recibir, estado.');
  }
  if (informe.length) console.log(informe.join('\n'));
  if (salida) console.log(salida);
  // «recibir» no se repite: al guardar las llaves cierra el pedido, y con el pedido cerrado no abre otro paquete.
  const sigue = orden === 'recibir' ? 'Se resuelve como dice arriba. «recibir» no se repite: las llaves ya quedaron guardadas y el pedido, cerrado.' : 'Se resuelven y se vuelve a correr la misma orden: lo ya hecho no se repite.';
  if (faltas) { console.log(`\n${faltas === 1 ? 'Falta 1 cosa' : 'Faltan ' + faltas + ' cosas'}. ${sigue}`); process.exitCode = 1; }
}
principal().catch((e) => { if (informe.length) console.log(informe.join('\n')); console.error('instalar: ' + (e instanceof Falla ? e.message : (e && e.message) || e)); process.exitCode = 1; });
