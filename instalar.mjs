#!/usr/bin/env node
// Instala Khala en una computadora nueva, con una sola orden. Este archivo viaja en la raíz del instalador
// público de Khala; la persona lo baja y lo corre así, en PowerShell:
//
//   git clone --depth 1 https://github.com/pylon-lab/pylon-khala-instalador.git "$env:TEMP\khala-instalador"; node "$env:TEMP\khala-instalador\instalar.mjs" --organizacion <organización> --sistema <sistema> --correo <correo> --nombre "<Nombre Apellido>"
//
// No instala «la última versión»: instala la que aprobó la empresa. Lo que hace:
//   1. Lee la configuración de la empresa en su repositorio de instalación (<organización>/instalacion o, si no
//      existe, <organización>/<sistema>-instalacion). Ahí gobernanza anotó la versión aprobada y su huella.
//   2. Baja esa versión del instalador de Khala y compara la huella, que es el commit exacto que se aprobó. Si
//      no coincide, no corre nada.
//   3. Corre el instalador de esa versión (paquetes\core\programa\instalar.mjs computadora) con lo que recibió.
//
// El servidor de una empresa nueva se instala con la misma orden y la palabra --servidor:
//
//   … node "$env:TEMP\khala-instalador\instalar.mjs" --servidor --organizacion <organización> --sistema <sistema> --correo <correo> --nombre "<Nombre Apellido>"
//
// Una empresa nueva todavía no aprobó ninguna versión: no hay nada que bajar ni que comprobar, y corre el
// instalador que viene aquí mismo (paquetes\core\programa\instalar.mjs servidor), que es el de la última versión
// publicada. Él anota esa versión como la aprobada por la empresa, con su huella. La corre una persona de
// gerencia, dueña de la organización de GitHub, que ya tiene que existir. Si la empresa ya aprobó una versión,
// --servidor baja esa y corre su instalador, que no toca una empresa ya instalada salvo en su propio servidor.
//
// Todo lo demás (--raiz, --simular) se le pasa tal cual. Hace falta Node 18 o superior, git, y que la persona
// ya haya conectado su cuenta de GitHub en esta computadora: gh auth login, y después gh auth setup-git.
// Este archivo solo baja y comprueba; no cambia nada en la computadora. Las pruebas ponen los repositorios de
// mentira en KHALA_GITHUB.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const fallar = (t) => { console.error('instalar: ' + t); process.exit(1); };
const servidor = process.argv.includes('--servidor'), args = process.argv.slice(2).filter((x) => x !== '--servidor');
const opcion = (n) => { const i = args.indexOf('--' + n); return i >= 0 && args[i + 1] && !args[i + 1].startsWith('--') ? args[i + 1] : undefined; };
const organizacion = opcion('organizacion'), sistema = opcion('sistema');
if (!/^[A-Za-z0-9][A-Za-z0-9-]*$/.test(organizacion || '') || !/^[a-z0-9][a-z0-9._-]*$/.test(sistema || '')) fallar('uso: instalar.mjs [--servidor] --organizacion <organización de GitHub> --sistema <nombre> [--correo <correo> --nombre "<Nombre Apellido>"] [--raiz <carpeta>] [--simular]');
if (Number(process.versions.node.split('.')[0]) < 18) fallar(`hace falta Node 18 o superior (hay ${process.versions.node}).`);

const ORIGEN = 'https://github.com/pylon-lab/pylon-khala-instalador.git';
const GITHUB = (process.env.KHALA_GITHUB || 'https://github.com').replace(/[\\/]+$/, '');
const git = (a, cwd) => { const r = spawnSync('git', a, { cwd, encoding: 'utf8', windowsHide: true, timeout: 300000, env: { ...process.env, GIT_TERMINAL_PROMPT: '0', GCM_INTERACTIVE: 'never' } }); return { ok: r.status === 0, salida: (r.stdout || '').trim(), error: (r.stderr || '').trim(), falta: Boolean(r.error) }; };
const ultima = (t) => String(t || '').trim().split(/\r?\n/).pop();
if (git(['--version']).falta) fallar('falta git. Instalar: winget install --id Git.Git -e --source winget');

const paso = fs.mkdtempSync(path.join(os.tmpdir(), 'khala-instalar-'));
const limpiar = () => { try { fs.rmSync(paso, { recursive: true, force: true, maxRetries: 3 }); } catch { /* queda en la carpeta temporal */ } };
const salir = (t) => { limpiar(); fallar(t); };

// El instalador que viene con este archivo: el de la última versión publicada. Solo lo usa una empresa nueva.
const AQUI = path.dirname(fileURLToPath(import.meta.url));
const propio = [path.join(AQUI, 'paquetes'), path.join(AQUI, '..', 'paquetes')].map((p) => path.join(p, 'core', 'programa', 'instalar.mjs')).find((p) => fs.existsSync(p));
function empresaNueva(porque) {
  if (!propio) salir('este instalador no trae sus paquetes: bájalo de nuevo.');
  console.log(`${porque} Sigue el instalador del servidor, con la última versión publicada de Khala:\n`);
  const r = spawnSync(process.execPath, [propio, 'servidor', ...args], { stdio: 'inherit', windowsHide: true });
  limpiar();
  process.exit(r.status === null ? 1 : r.status);
}

// La cuenta de GitHub conectada. Con más de una guardada en la computadora, git pregunta cuál usar y sin nadie delante
// falla; con el nombre dicho, no pregunta. Si no se puede saber, se sigue sin decirlo.
function cuentaDeGithub() {
  const programas = process.env.KHALA_GH ? [process.env.KHALA_GH] : ['gh', path.join(process.env.ProgramFiles || '', 'GitHub CLI', 'gh.exe'), path.join(process.env.LOCALAPPDATA || '', 'Programs', 'GitHub CLI', 'gh.exe')];
  for (const p of programas) {
    const [exe, a] = /\.mjs$/i.test(p) ? [process.execPath, [p]] : [p, []];
    const r = spawnSync(exe, [...a, 'api', 'user', '--jq', '.login'], { encoding: 'utf8', windowsHide: true, timeout: 30000 });
    if (!r.error) return r.status === 0 && /^[A-Za-z0-9][A-Za-z0-9_-]*$/.test((r.stdout || '').trim()) ? r.stdout.trim() : '';
  }
  return '';
}
const cuenta = cuentaDeGithub(), conCuenta = cuenta ? ['-c', `credential.https://github.com.username=${cuenta}`] : [];

// 1. La configuración de la empresa.
const repo = ['instalacion', `${sistema}-instalacion`].find((r) => git([...conCuenta, 'clone', '--quiet', '--depth', '1', `${GITHUB}/${organizacion}/${r}.git`, path.join(paso, 'empresa')]).ok);
if (!repo && servidor) empresaNueva(`${organizacion} todavía no tiene su repositorio de instalación: es una empresa nueva.`);
if (!repo) salir(`esta computadora no puede leer ${organizacion}/instalacion ni ${organizacion}/${sistema}-instalacion. O la persona no conectó su cuenta de GitHub (gh auth login, y después gh auth setup-git), o no aceptó la invitación a la organización, o quien administra el sistema todavía no le dio acceso.`);
let conf;
try { conf = JSON.parse(fs.readFileSync(path.join(paso, 'empresa', 'khala.json'), 'utf8')); } catch { salir(`${organizacion}/${repo} no trae un khala.json que se pueda leer.`); }
if (conf.sistema !== sistema) salir(`${organizacion}/${repo} es del sistema «${conf.sistema}», no de «${sistema}».`);
const k = conf.khala || {};
if (!k.version && servidor) empresaNueva(`${organizacion} tiene su repositorio de instalación y todavía no aprobó una versión de Khala: la instalación de su servidor quedó a medias.`);
if (!k.version) salir(`${sistema} todavía no aprobó una versión de Khala en ${organizacion}/${repo}: se instala con la forma anterior, que explica el README de ese repositorio. La versión la aprueba gobernanza, con gerencia: actualizar.mjs aprobar <versión>.`);
if (!/^\d+\.\d+\.\d+$/.test(k.version) || !/^[0-9a-f]{40}$/.test(k.huella || '')) salir(`la versión aprobada está mal anotada en ${organizacion}/${repo}: se anota con «actualizar.mjs aprobar», no a mano.`);

// 2. Esa versión del instalador, con su huella comprobada.
const origen = k.origen || ORIGEN, version = path.join(paso, 'khala');
const bajada = git(['-c', 'advice.detachedHead=false', 'clone', '--quiet', '--depth', '1', '--branch', 'v' + k.version, origen, version]);
if (!bajada.ok) salir(`no se pudo bajar Khala ${k.version} de ${origen}: ${ultima(bajada.error)}`);
const huella = git(['rev-parse', 'HEAD'], version).salida;
if (huella !== k.huella) salir(`la huella no coincide: ${sistema} aprobó ${k.huella.slice(0, 10)} y la etiqueta v${k.version} trae ${huella.slice(0, 10)}. Alguien la movió después de la aprobación. No se corrió nada: avisa a quien administra el sistema.`);
const programa = path.join(version, 'paquetes', 'core', 'programa', 'instalar.mjs');
if (!fs.existsSync(programa)) salir(`Khala ${k.version} no trae su instalador (${programa}).`);
console.log(`Khala ${k.version}, la versión que aprobó ${sistema}, bajada y con la huella comprobada. Sigue su instalador:\n`);

// 3. El instalador de esa versión hace el resto.
const r = spawnSync(process.execPath, [programa, servidor ? 'servidor' : 'computadora', ...args], { stdio: 'inherit', windowsHide: true });
limpiar();
process.exit(r.status === null ? 1 : r.status);
