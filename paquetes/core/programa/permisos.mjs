#!/usr/bin/env node
// Lleva el archivo de permisos de la empresa a GitHub.
//
//   node permisos.mjs github [--simular]
//
// Corre en el servidor, desde la carpeta de la instalación o desde la de un agente. Compara lo que dice el
// archivo de permisos (sistema-gobernanza/datos/permisos.yaml; formato en la especificación, sección 10) con lo
// que cada equipo tiene en GitHub, y lo iguala: da el permiso que falta, cambia el que es distinto y quita el
// que sobra. Hasta la 0.3.1 eso solo pasaba al crear un agente («agente.mjs crear»): si gobernanza le quitaba
// después un agente a un equipo, había que quitarlo a mano en GitHub.
//
// Qué toca y qué no:
//   - Repositorios: solo los que son agentes (tienen brain/CEREBRO.md) y los que el archivo nombra con su nombre
//     exacto, sin asterisco. Cualquier otro repositorio de la organización, como «instalacion» o «conexiones»,
//     no se toca aunque la línea "*" del archivo lo alcance: solo se menciona. Tampoco los archivados, porque
//     GitHub no deja cambiarles los permisos.
//   - Equipos: solo los que el archivo lista en «equipos» y que existen en GitHub. El que no existe en GitHub se
//     salta con un aviso; el de GitHub que el archivo no lista no se toca. Nunca toca a una persona suelta
//     (colaboradores) ni a las dueñas de la organización.
//   - Gerencia: su equipo no se toca, igual que en «agente.mjs crear»: gerencia administra todo como dueña de la
//     organización.
//   - Personas: no se tocan. Si la sección «personas» no coincide con quién está en cada equipo de GitHub, avisa
//     con una línea por diferencia.
//
// Vale lo guardado. Se aplica el archivo tal como gobernanza lo guardó en git (HEAD), no lo que esté a medias
// en el disco: si hay un cambio sin guardar, lo avisa y aplica lo guardado.
//
// --simular no cambia nada y dice qué haría. Termina con código 1 si algo falló. Las pruebas ponen un programa
// de GitHub de mentira en KHALA_GH.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { instalacion } from './comun.mjs';
import { leerPermisos, derechosDe } from './panel-datos.mjs';

class Falla extends Error {}
const fallar = (t) => { throw new Falla(t); };
const args = process.argv.slice(2), orden = args[0], simular = args.includes('--simular');

const informe = [];
let faltas = 0;
const bien = (t) => { informe.push('  bien   ' + t); };
const falta = (t) => { faltas++; informe.push('  FALTA  ' + t); };
const aviso = (t) => { informe.push('  aviso  ' + t); };
const haria = (t) => { if (simular) informe.push('  haría  ' + t); return !simular; };

// Las pruebas ponen un programa de GitHub de mentira escrito en .mjs: ese se corre con Node.
const correr = (exe, a, opts = {}) => { const [e, aa] = /\.mjs$/i.test(exe) ? [process.execPath, [exe, ...a]] : [exe, a]; const r = spawnSync(e, aa, { encoding: 'utf8', windowsHide: true, timeout: 180000, ...opts }); return { ok: r.status === 0, salida: (r.stdout || '').trim(), error: (r.stderr || '').trim() }; };
function buscar(nombre, otros = []) {
  const w = correr('where', [nombre]);
  if (w.ok && w.salida) { const l = w.salida.split(/\r?\n/); return l.find((x) => /\.(exe|cmd)$/i.test(x)) || l[0]; }
  return otros.find((p) => p && fs.existsSync(p)) || null;
}
// El mismo lugar donde lo busca instalar.mjs.
const buscarGh = () => process.env.KHALA_GH || buscar('gh', [path.join(process.env.ProgramFiles || '', 'GitHub CLI', 'gh.exe'), path.join(process.env.LOCALAPPDATA || '', 'Programs', 'GitHub CLI', 'gh.exe')]);
const ultima = (t) => String(t || '').trim().split(/\r?\n/).pop();
const lineas = (t) => String(t || '').split(/\r?\n/).map((x) => x.trim()).filter(Boolean);

// Del archivo a GitHub. Es la traducción de «agente.mjs crear»: «lee» es pull y «escribe» es push. Si cambia
// allá, cambia aquí. «crear» no traduce «administra», porque su definición solo trae «escribe» y «lee» y a
// gerencia la salta: aquí es admin, el nivel de GitHub que incluye a los otros dos, como pide la especificación
// («cada nivel incluye al anterior»). De menor a mayor: si un equipo aparece en varios, vale el mayor.
const NIVELES = ['lee', 'escribe', 'administra'];
const EN_GITHUB = { lee: 'pull', escribe: 'push', administra: 'admin' };
// GitHub tiene dos niveles más, que el archivo no usa: se nombran por si un equipo los tiene puestos a mano.
const PUEDE = { pull: 'leer', triage: 'clasificar (triage)', push: 'escribir', maintain: 'mantener (maintain)', admin: 'administrar' };
// Gerencia administra todo como dueña de la organización: su equipo no recibe ni pierde nada. Es la misma
// excepción de «agente.mjs crear».
const DUENA = 'gerencia';
// «todos» no es un equipo de GitHub: son todos los equipos de la lista «equipos».
const TODOS = 'todos';

// El archivo de permisos tal como gobernanza lo guardó en git. Lo que esté a medias en el disco no se aplica.
function permisosGuardados(inst) {
  const dirG = path.join(inst.raiz, 'agentes', 'sistema-gobernanza'), rel = 'datos/permisos.yaml';
  if (!fs.existsSync(path.join(dirG, 'datos', 'permisos.yaml'))) fallar('no encuentro el archivo de permisos de gobernanza: esto se corre en el servidor.');
  const guardado = correr('git', ['show', 'HEAD:./' + rel], { cwd: dirG });
  if (!guardado.ok) fallar('el archivo de permisos no está guardado en git, en sistema-gobernanza: no hay nada que aplicar. Se aplica solo lo que gobernanza guardó.');
  const aMedias = correr('git', ['status', '--porcelain', '--', rel], { cwd: dirG });
  if (aMedias.ok && aMedias.salida) aviso('el archivo de permisos tiene un cambio sin guardar en git: se aplica lo guardado, no lo que está a medias. Cuando gobernanza lo guarde, se corre de nuevo');
  // Lo lee el mismo lector del panel y del instalador, que recibe un archivo: lo guardado pasa por uno temporal.
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'khala-permisos-'));
  try { const copia = path.join(tmp, 'permisos.yaml'); fs.writeFileSync(copia, guardado.salida + '\n'); return leerPermisos(copia); }
  finally { fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 3 }); }
}

function github(inst) {
  const org = inst.todo.organizacion || fallar('el khala.json no dice la organización de GitHub.');
  const permisos = permisosGuardados(inst);
  // Un archivo guardado sin equipos o sin reglas no se aplica: leído al pie de la letra, le quitaría todo a todos.
  const delArchivo = permisos.equipos.filter((e) => e !== TODOS);
  if (!delArchivo.length) fallar('el archivo de permisos guardado no lista ningún equipo en «equipos»: no se toca nada.');
  const reglas = permisos.reglas.filter((r) => NIVELES.some((n) => r.derechos[n]));
  if (!reglas.length) fallar('el archivo de permisos guardado no trae ninguna regla en «accesos»: no se toca nada.');

  const gh = buscarGh() || fallar('no encuentro GitHub CLI.');
  const api = (...a) => correr(gh, ['api', ...a]);

  // ---- los equipos: los del archivo que existen en GitHub ----
  const leidos = api('--paginate', `orgs/${org}/teams`, '--jq', '.[].slug');
  if (!leidos.ok) fallar(`no se pudieron leer los equipos de ${org} en GitHub: ${ultima(leidos.error || leidos.salida)}`);
  const enGitHub = lineas(leidos.salida), equipos = [];
  for (const e of delArchivo) {
    if (!enGitHub.includes(e)) aviso(`el equipo ${e} del archivo no existe en GitHub: se salta` + (e === DUENA ? '. Gerencia administra todo como dueña de la organización' : ''));
    else if (e === DUENA) aviso(`el equipo ${e} no se toca: gerencia administra todo como dueña de la organización, igual que al crear un agente`);
    else equipos.push(e);
  }
  const ajenos = enGitHub.filter((e) => !delArchivo.includes(e));
  if (ajenos.length) aviso(`equipos de GitHub que el archivo no lista en «equipos», no se tocan: ${ajenos.join(', ')}`);
  for (const e of new Set(reglas.flatMap((r) => NIVELES.flatMap((n) => r.derechos[n] || [])))) if (e !== TODOS && !permisos.equipos.includes(e)) aviso(`una regla de «accesos» nombra al equipo ${e}, que no está en la lista «equipos»: no se le da nada`);

  // ---- los repositorios: los agentes y los que el archivo nombra con su nombre exacto ----
  const lista = correr(gh, ['repo', 'list', org, '--json', 'name,isArchived', '--limit', '1000']);
  let repos;
  try { repos = lista.ok ? JSON.parse(lista.salida) : null; } catch { repos = null; }
  if (!Array.isArray(repos)) fallar(`no se pudieron leer los repositorios de ${org} en GitHub: ${ultima(lista.error || lista.salida)}`);
  const nombrados = new Set(reglas.filter((r) => !r.patron.includes('*')).map((r) => r.patron));
  const alcance = [], otros = [];
  for (const n of repos.filter((r) => !r.isArchived).map((r) => r.name).sort()) {
    if (nombrados.has(n)) { alcance.push(n); continue; }
    // Es un agente si tiene cerebro: lo mismo que mira «instalar.mjs computadora» para saber qué bajar.
    const r = api(`repos/${org}/${n}/contents/brain/CEREBRO.md`, '--silent');
    if (r.ok) alcance.push(n);
    else if (/404|not found/i.test(r.error + ' ' + r.salida)) otros.push(n);
    else falta(`no se pudo comprobar si ${n} es un agente, así que no se toca: ${ultima(r.error || r.salida) || 'GitHub no respondió'}`);
  }
  for (const n of [...nombrados].sort()) if (!repos.some((r) => r.name === n)) aviso(`el archivo nombra a ${n} y ese repositorio no existe en ${org}`);
  if (otros.length) bien(`no son agentes ni los nombra el archivo, no se tocan: ${otros.join(', ')}`);
  const archivados = repos.filter((r) => r.isArchived).map((r) => r.name).sort();
  if (archivados.length) bien(`archivados, no se tocan (GitHub no deja cambiar sus permisos): ${archivados.join(', ')}`);

  // ---- lo que cada equipo tiene hoy en GitHub ----
  const JQ = '.[] | [.name, (.permissions | if .admin then "admin" elif .maintain then "maintain" elif .push then "push" elif .triage then "triage" elif .pull then "pull" else "" end)] | @tsv';
  const tiene = new Map();
  for (const e of equipos) {
    const r = api('--paginate', `orgs/${org}/teams/${e}/repos`, '--jq', JQ);
    if (!r.ok) { falta(`no se pudo leer qué repositorios tiene el equipo ${e}, así que no se toca: ${ultima(r.error || r.salida)}`); continue; }
    tiene.set(e, new Map(lineas(r.salida).map((l) => l.split('\t')).filter(([, p]) => p)));
  }

  // ---- lo que el archivo le da a un equipo en un repositorio: el nivel mayor en que aparece, o nada ----
  const abrir = (l) => (l || []).flatMap((x) => (x === TODOS ? delArchivo : [x]));
  const debe = (repo, equipo) => { const d = derechosDe(permisos, repo); let p = ''; for (const n of NIVELES) if (abrir(d[n]).includes(equipo)) p = EN_GITHUB[n]; return p; };

  // ---- igualar: dar, cambiar y quitar ----
  const cuenta = { dar: 0, cambiar: 0, quitar: 0 }, iguales = [];
  for (const repo of alcance) {
    let distinto = false;
    for (const e of equipos) {
      if (!tiene.has(e)) { distinto = true; continue; }
      const quiere = debe(repo, e), hoy = tiene.get(e).get(repo) || '';
      if (quiere === hoy) continue;
      distinto = true;
      const ruta = `orgs/${org}/teams/${e}/repos/${org}/${repo}`, que = !quiere ? 'quitar' : hoy ? 'cambiar' : 'dar';
      const dice = { dar: `dar a ${e} permiso de ${PUEDE[quiere]} en ${repo}`, cambiar: `cambiar el permiso de ${e} en ${repo}: de ${PUEDE[hoy] || hoy} a ${PUEDE[quiere]}`, quitar: `quitar a ${e} de ${repo}: el archivo no le da nada y hoy puede ${PUEDE[hoy] || hoy}` }[que];
      if (!haria(dice)) { cuenta[que]++; continue; }
      const r = que === 'quitar' ? api('-X', 'DELETE', ruta, '--silent') : api('-X', 'PUT', ruta, '-f', `permission=${quiere}`, '--silent');
      if (!r.ok) { falta(`no se pudo ${dice}: ${ultima(r.error || r.salida)}`); continue; }
      cuenta[que]++;
      bien({ dar: `dado: ${e} puede ${PUEDE[quiere]} en ${repo}`, cambiar: `cambiado: ${e} pasa de ${PUEDE[hoy] || hoy} a ${PUEDE[quiere]} en ${repo}`, quitar: `quitado: ${e} ya no entra a ${repo} (podía ${PUEDE[hoy] || hoy})` }[que]);
    }
    if (!distinto) iguales.push(repo);
  }
  if (iguales.length) bien(`ya están como dice el archivo: ${iguales.join(', ')}`);

  // ---- las personas: solo se avisa ----
  const sinCuenta = new Set();
  for (const e of delArchivo.filter((x) => enGitHub.includes(x))) {
    const r = api('--paginate', `orgs/${org}/teams/${e}/members`, '--jq', '.[].login');
    if (!r.ok) { falta(`no se pudo leer quién está en el equipo ${e} de GitHub: ${ultima(r.error || r.salida)}`); continue; }
    const dentro = lineas(r.salida), suyas = permisos.personas.filter((p) => p.equipos.includes(e)), igual = (a, b) => a.toLowerCase() === b.toLowerCase();
    for (const p of suyas) {
      if (!p.github) sinCuenta.add(p.correo);
      else if (!dentro.some((l) => igual(l, p.github))) aviso(`personas: ${p.correo} (${p.github}) está en ${e} según el archivo y no en el equipo de GitHub. No se cambia: las personas se ponen a mano`);
    }
    for (const l of dentro) if (!suyas.some((p) => p.github && igual(l, p.github))) aviso(`personas: ${l} está en el equipo ${e} de GitHub y el archivo no lo pone ahí. No se cambia: las personas se quitan a mano`);
  }
  for (const c of sinCuenta) aviso(`personas: ${c} no tiene cuenta de GitHub anotada en el archivo: no se puede comparar`);

  // ---- el resumen ----
  const palabras = simular ? { dar: 'por dar', cambiar: 'por cambiar', quitar: 'por quitar' } : { dar: 'dado', cambiar: 'cambiado', quitar: 'quitado' };
  const partes = Object.keys(cuenta).filter((k) => cuenta[k]).map((k) => `${cuenta[k]} ${palabras[k]}${simular || cuenta[k] === 1 ? '' : 's'}`);
  if (!partes.length) return faltas ? '' : 'Nada que cambiar: GitHub ya dice lo mismo que el archivo de permisos.';
  return (simular ? 'Simulado, no se cambió nada. Permisos: ' : 'Hecho. Permisos: ') + partes.join(', ') + '.';
}

try {
  if (orden !== 'github') fallar('uso: permisos.mjs github [--simular]');
  const inst = instalacion();
  if (!inst) fallar('córrelo desde la carpeta de la instalación, la que tiene khala.json, o desde la de un agente.');
  const resumen = github(inst);
  if (informe.length) console.log(informe.join('\n'));
  if (resumen) console.log('\n' + resumen);
  if (faltas) { console.log(`\n${faltas === 1 ? 'Falta 1 cosa' : 'Faltan ' + faltas + ' cosas'}. Se resuelve y se corre la misma orden otra vez: lo ya hecho no se repite.`); process.exitCode = 1; }
} catch (e) {
  if (informe.length) console.log(informe.join('\n'));
  console.error('permisos: ' + (e instanceof Falla ? e.message : (e && e.message) || e));
  process.exitCode = 1;
}
