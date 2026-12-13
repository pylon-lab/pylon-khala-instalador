#!/usr/bin/env node
// Los archivos de trabajo de un agente: lo que pesa y no va a GitHub (videos, imágenes, PDF, hojas de cálculo).
//
// Cada agente tiene una carpeta con tres partes, siempre las mismas:
//   archivos-entrada      lo que una persona le deja para trabajar
//   archivos originales   lo que ya procesó: los crudos, ordenados por tipo y con la fecha en el nombre
//   archivos-salida       lo que produce
//
// Dónde está esa carpeta lo decide la empresa: el Drive del equipo del agente (decidido el 9-dic-2026). Lo ve la
// misma gente que puede abrir al agente, y nadie más. Tres piezas lo arman:
//   1. Gobernanza anota qué Drive usa cada equipo, en su archivo de permisos (sección «drive»).
//   2. «repartir», en el servidor, le escribe a cada agente cuál es su Drive, en datos/archivos.json de su propio
//      repositorio: así lo sabe cualquier computadora que tenga al agente, sin tener a gobernanza.
//   3. Cada computadora anota dónde tiene a la vista el Drive de cada equipo («conectar»): la letra cambia de una
//      computadora a otra. Queda en khala\esta-computadora.json, que no sube a ningún lado.
// La carpeta del agente es <Drive del equipo>\<sistema>\agentes\<agente>.
//
// Mientras la empresa no anote un Drive, o esta computadora no lo tenga conectado, los archivos van a
// <instalación>\archivos\<agente>: fuera del repositorio del agente, para que nada pesado llegue a GitHub por
// descuido, y solo en esta computadora. Un Drive conectado que ahora no está a la vista no se reemplaza por esa
// carpeta: se avisa, para que los archivos no queden repartidos en dos lugares.
//
// El cerebro nunca guarda la ruta completa: apunta con la ruta desde la carpeta del agente
// («archivos originales/videos/2026-12-01-entrevista.mp4»), que es igual en toda computadora.
//
//   node archivos.mjs ver                              dónde están los archivos del agente de esta carpeta; fuera de
//                                                      un agente, qué Drive pide cada equipo y cuáles están conectados
//   node archivos.mjs buscar                           qué carpetas de Drive hay en esta computadora
//   node archivos.mjs conectar <equipo> --ruta <carpeta>   anota dónde está, aquí, el Drive de ese equipo
//   node archivos.mjs desconectar <equipo>
//   node archivos.mjs preparar                         crea las tres carpetas de cada agente de esta computadora
//   node archivos.mjs repartir [--simular]             en el servidor: le escribe a cada agente cuál es su Drive
//   node archivos.mjs gancho                           lo corre el evento de abrir sesión: le dice al agente dónde
//                                                      están sus archivos y cómo apuntar a ellos
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { instalacion, carpetaDeTrabajo, nombreLimpio } from './comun.mjs';
import { leerPermisos, derechosDe } from './panel-datos.mjs';

export const PARTES = ['archivos-entrada', 'archivos originales', 'archivos-salida'];
const leerJson = (f) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return null; } };
const esAgente = (dir) => fs.existsSync(path.join(dir, 'brain', 'CEREBRO.md'));
const agentesDe = (inst) => { const d = path.join(inst.raiz, 'agentes'); return fs.existsSync(d) ? fs.readdirSync(d).filter((a) => esAgente(path.join(d, a))).sort() : []; };

// Lo que el agente trae anotado en su repositorio: el equipo cuyo Drive usa, y cómo se llama ese Drive.
export function driveDelAgente(dirAgente) {
  const j = leerJson(path.join(dirAgente, 'datos', 'archivos.json'));
  return j && nombreLimpio(String(j.equipo || '')) ? { equipo: j.equipo, drive: String(j.drive || j.equipo) } : null;
}
// Dónde tiene esta computadora el Drive de cada equipo.
const propia = (inst) => path.join(inst.raiz, 'khala', 'esta-computadora.json');
export const conectados = (inst) => ((leerJson(propia(inst)) || {}).archivos || {});
function anotar(inst, cambio) {
  const j = leerJson(propia(inst)) || {}, archivos = { ...(j.archivos || {}) };
  cambio(archivos);
  fs.mkdirSync(path.dirname(propia(inst)), { recursive: true });
  fs.writeFileSync(propia(inst), JSON.stringify({ ...j, archivos }, null, 2) + '\n');
}

// La carpeta de archivos de un agente en esta computadora. «carpeta» viene vacía solo cuando su Drive está
// conectado y ahora no está a la vista.
export function carpetaDe(inst, agente) {
  const suyo = driveDelAgente(path.join(inst.raiz, 'agentes', agente)), local = path.join(inst.raiz, 'archivos', agente);
  if (!suyo) return { donde: 'local', carpeta: local, nota: 'La empresa todavía no anotó un Drive para este agente.' };
  const raiz = conectados(inst)[suyo.equipo];
  if (!raiz) return { donde: 'local', carpeta: local, ...suyo, nota: `Esta computadora no tiene conectado el Drive «${suyo.drive}», el del equipo ${suyo.equipo}.` };
  if (!fs.existsSync(raiz)) return { donde: 'ausente', carpeta: '', ...suyo, raiz, nota: `El Drive «${suyo.drive}» está anotado en ${raiz} y ahora no está a la vista.` };
  return { donde: 'drive', carpeta: path.join(raiz, inst.sistema, 'agentes', agente), ...suyo, raiz };
}
export function preparar(inst, agente) {
  const c = carpetaDe(inst, agente);
  if (c.carpeta) for (const p of PARTES) fs.mkdirSync(path.join(c.carpeta, p), { recursive: true });
  return c;
}

// Qué equipo guarda los archivos de un agente, según el archivo de permisos. Si una regla que calza lo dice
// («drive: [marketing]»), manda la regla de nombre más exacto. Si ninguna lo dice, sale de quién lo abre: si lo
// abre toda la empresa, el común; si además de gerencia lo abre un solo equipo, ese; si solo gerencia, gerencia.
export function equipoDe(permisos, agente) {
  const dichas = permisos.reglas.filter((r) => r.expresion.test(agente) && (r.derechos.drive || []).length).sort((a, b) => b.patron.replace(/\*/g, '').length - a.patron.replace(/\*/g, '').length);
  if (dichas.length) return { equipo: dichas[0].derechos.drive[0] };
  const d = derechosDe(permisos, agente), abren = [...new Set([...d.administra, ...d.escribe, ...d.lee])];
  if (!abren.length) return { duda: 'ninguna regla del archivo de permisos lo nombra' };
  if (abren.includes('todos')) return { equipo: 'todos' };
  const otros = abren.filter((e) => e !== 'gerencia');
  if (otros.length > 1) return { duda: `lo abren varios equipos (${otros.join(', ')}): hay que decir cuál guarda sus archivos, con «drive: [equipo]» en su regla` };
  return { equipo: otros[0] || 'gerencia' };
}
// La sección «drive» del archivo de permisos: un renglón por equipo, con el nombre de su Drive.
export function drivesDe(archivoDePermisos) {
  let t = ''; try { t = fs.readFileSync(archivoDePermisos, 'utf8').replace(/\r\n/g, '\n'); } catch { return {}; }
  const cuerpo = (t.match(/^drive:[ \t]*\n((?:[ \t]+.*\n?|\n)*)/m) || [])[1] || '';
  return Object.fromEntries([...cuerpo.matchAll(/^[ \t]+([a-z0-9][a-z0-9._-]*):[ \t]*(.+?)[ \t]*$/gm)].map(([, e, n]) => [e, n.replace(/^["']|["']$/g, '')]));
}

// Las carpetas de Drive a la vista en esta computadora: «Mi unidad» y cada unidad compartida, en cualquier letra.
export function buscarDrives() {
  const hallados = [];
  for (const letra of 'DEFGHIJKLMNOPQRSTUVWXYZ') {
    const raiz = letra + ':\\';
    for (const propio of ['Mi unidad', 'My Drive']) if (fs.existsSync(raiz + propio)) hallados.push({ ruta: raiz + propio, clase: 'la unidad de una cuenta' });
    for (const compartidas of ['Unidades compartidas', 'Shared drives']) {
      let dentro = []; try { dentro = fs.readdirSync(raiz + compartidas); } catch { /* esa letra no tiene */ }
      for (const u of dentro) hallados.push({ ruta: path.join(raiz + compartidas, u), clase: 'unidad compartida' });
    }
  }
  return hallados;
}

// ---------- lo que se le dice al agente al abrir la sesión ----------
export function avisoDeSesion(inst, agente) {
  const c = preparar(inst, agente);
  const regla = 'En el cerebro nunca escribas la ruta completa de un archivo: apunta con la ruta desde esa carpeta, como «archivos originales/videos/2026-12-01-entrevista.mp4», que es igual en toda computadora.';
  if (!c.carpeta) return `[Khala] Archivos de trabajo: ${c.nota} No guardes archivos de trabajo en otra carpeta ni dentro del repositorio: dile a la persona que abra Google Drive en esta computadora y vuelva a abrir la sesión.`;
  let esperan = 0; try { esperan = fs.readdirSync(path.join(c.carpeta, PARTES[0])).filter((a) => !/^(desktop\.ini|thumbs\.db|\.ds_store)$/i.test(a)).length; } catch { /* sin carpeta */ }
  return [
    `[Khala] Archivos de trabajo de este agente (lo que pesa: videos, imágenes, PDF; nunca van a GitHub): ${c.carpeta}`,
    `  · ${PARTES[0]}: lo que una persona te deja para trabajar${esperan ? `. Ahora hay ${esperan} esperando` : ''}`,
    `  · ${PARTES[1]}: lo que ya procesaste, en una carpeta por tipo y con la fecha en el nombre`,
    `  · ${PARTES[2]}: lo que produces`,
    c.donde === 'drive' ? `Es el Drive «${c.drive}»: lo ve el mismo equipo que puede abrirte.` : `${c.nota} Por eso esa carpeta está solo en esta computadora: nadie más ve lo que guardes ahí.`,
    regla,
  ].join('\n');
}

// ---------- repartir (servidor) ----------
function repartir(inst, simular) {
  const informe = [], git = (dir, ...a) => { const r = spawnSync('git', a, { cwd: dir, encoding: 'utf8', windowsHide: true, timeout: 120000, env: { ...process.env, GIT_TERMINAL_PROMPT: '0', GCM_INTERACTIVE: 'never' } }); return { ok: r.status === 0, salida: (r.stdout || '').trim(), error: (r.stderr || '').trim() }; };
  const agentes = path.join(inst.raiz, 'agentes'), archivo = path.join(agentes, 'sistema-gobernanza', 'datos', 'permisos.yaml');
  if (!fs.existsSync(archivo)) throw new Error('no encuentro el archivo de permisos de gobernanza: esto se corre en el servidor.');
  const drives = drivesDe(archivo), permisos = leerPermisos(archivo);
  if (!Object.keys(drives).length) { informe.push('  aviso  la empresa todavía no anotó qué Drive usa cada equipo (sección «drive» del archivo de permisos): no hay nada que repartir. Mientras tanto, los archivos de cada agente van a la carpeta «archivos» de cada computadora'); return { informe, faltas: 0 }; }
  const firma = ['user.name', 'user.email'].flatMap((k) => { const v = git(path.join(agentes, 'sistema-gobernanza'), 'config', k).salida; return v ? ['-c', `${k}=${v}`] : []; });
  let faltas = 0, alDia = 0;
  for (const a of agentesDe(inst)) {
    const dir = path.join(agentes, a), e = equipoDe(permisos, a);
    if (e.duda) { informe.push(`  aviso  ${a}: ${e.duda}`); continue; }
    if (!drives[e.equipo]) { informe.push(`  aviso  ${a}: sus archivos van con el equipo ${e.equipo}, que no tiene Drive anotado`); continue; }
    const nuevo = { equipo: e.equipo, drive: drives[e.equipo] }, hoy = driveDelAgente(dir);
    if (hoy && hoy.equipo === nuevo.equipo && hoy.drive === nuevo.drive) { alDia++; continue; }
    if (simular) { informe.push(`  haría  ${a}: anotar que sus archivos van al Drive «${nuevo.drive}», el del equipo ${nuevo.equipo}`); continue; }
    fs.mkdirSync(path.join(dir, 'datos'), { recursive: true });
    fs.writeFileSync(path.join(dir, 'datos', 'archivos.json'), JSON.stringify(nuevo, null, 2) + '\n');
    const guardado = git(dir, 'add', '--', 'datos/archivos.json').ok && git(dir, ...firma, 'commit', '--quiet', '-m', `Archivos de trabajo: el Drive «${nuevo.drive}»`, '--', 'datos/archivos.json').ok;
    const subido = guardado && git(dir, ...firma, 'pull', '--quiet', '--rebase', '--autostash').ok && git(dir, 'push', '--quiet').ok;
    if (subido) informe.push(`  bien   ${a}: sus archivos van al Drive «${nuevo.drive}», el del equipo ${nuevo.equipo}`);
    else { informe.push(`  FALTA  ${a}: quedó anotado ${guardado ? 'y guardado, y no se pudo subir: súbelo con git push' : 'y no se pudo guardar en su repositorio'}`); faltas++; }
  }
  if (alDia) informe.push(`  bien   ${alDia} ${alDia === 1 ? 'agente ya lo tenía' : 'agentes ya lo tenían'} anotado`);
  return { informe, faltas };
}

// ---------- el programa ----------
function principal() {
  const [orden, ...resto] = process.argv.slice(2);
  const opcion = (n) => { const i = resto.indexOf('--' + n); return i >= 0 ? resto[i + 1] : undefined; };
  const suelto = resto.find((x, i) => !x.startsWith('--') && !(resto[i - 1] || '').startsWith('--'));
  const fallar = (t) => { console.error('archivos: ' + t); process.exit(1); };
  if (orden === 'gancho') {
    // El evento de abrir sesión nunca estorba: si algo falla, no dice nada.
    try { const inst = instalacion(), agente = path.basename(carpetaDeTrabajo()); if (inst && esAgente(path.join(inst.raiz, 'agentes', agente))) console.log(avisoDeSesion(inst, agente)); } catch { /* sin aviso */ }
    return;
  }
  if (orden === 'buscar') {
    const d = buscarDrives();
    console.log(d.length ? 'Carpetas de Drive a la vista en esta computadora:\n' + d.map((x) => `  ${x.ruta}   (${x.clase})`).join('\n') : 'No hay ninguna carpeta de Drive a la vista en esta computadora. Hace falta Google Drive para escritorio, con la cuenta del equipo conectada.');
    return;
  }
  let inst; try { inst = instalacion(opcion('instalacion') || carpetaDeTrabajo()); } catch (e) { fallar(e.message); }
  if (!inst) fallar('esta carpeta no está dentro de una instalación de Khala.');
  const linea = (a) => { const c = carpetaDe(inst, a); return `  ${a}: ${c.carpeta || '(sin carpeta)'}${c.donde === 'drive' ? `   · Drive «${c.drive}»` : '   · ' + c.nota}`; };
  if (orden === 'ver') {
    const aqui = path.basename(carpetaDeTrabajo());
    if (!opcion('instalacion') && esAgente(path.join(inst.raiz, 'agentes', aqui)) && path.resolve(carpetaDeTrabajo()) === path.join(inst.raiz, 'agentes', aqui)) { console.log(linea(aqui).trim()); return; }
    const piden = {}, sueltos = [];
    for (const a of agentesDe(inst)) { const s = driveDelAgente(path.join(inst.raiz, 'agentes', a)); s ? (piden[s.equipo] = piden[s.equipo] || { drive: s.drive, agentes: [] }).agentes.push(a) : sueltos.push(a); }
    const c = conectados(inst);
    console.log('Archivos de trabajo en esta computadora:');
    for (const [equipo, p] of Object.entries(piden)) console.log(`  ${c[equipo] ? (fs.existsSync(c[equipo]) ? 'bien  ' : 'FALTA ') : 'falta '} Drive «${p.drive}» (equipo ${equipo}), para ${p.agentes.length} ${p.agentes.length === 1 ? 'agente' : 'agentes'}: ${c[equipo] ? c[equipo] + (fs.existsSync(c[equipo]) ? '' : '  ← anotado, y ahora no está a la vista') : `sin conectar. Se conecta con: archivos.mjs conectar ${equipo} --ruta <carpeta de ese Drive>`}`);
    if (sueltos.length) console.log(`  ${sueltos.length} ${sueltos.length === 1 ? 'agente no tiene' : 'agentes no tienen'} un Drive anotado por la empresa: sus archivos van a ${path.join(inst.raiz, 'archivos')}, solo en esta computadora.`);
    if (!Object.keys(piden).length && !sueltos.length) console.log('  Esta computadora no tiene agentes.');
    return;
  }
  if (orden === 'conectar') {
    const equipo = nombreLimpio(suelto || ''), ruta = opcion('ruta');
    if (!equipo || !ruta) fallar('uso: archivos.mjs conectar <equipo> --ruta <carpeta del Drive de ese equipo en esta computadora>');
    const carpeta = path.resolve(ruta);
    if (!fs.existsSync(carpeta) || !fs.statSync(carpeta).isDirectory()) fallar(`no existe la carpeta ${carpeta}. «archivos.mjs buscar» dice qué carpetas de Drive hay en esta computadora.`);
    if (carpeta.toLowerCase().startsWith(path.join(inst.raiz, 'agentes').toLowerCase())) fallar('los archivos de trabajo no van dentro de la carpeta de los agentes: Drive y los repositorios se pisan.');
    anotar(inst, (a) => { a[equipo] = carpeta; });
    const suyos = agentesDe(inst).filter((a) => (driveDelAgente(path.join(inst.raiz, 'agentes', a)) || {}).equipo === equipo);
    for (const a of suyos) preparar(inst, a);
    console.log(`  bien   el Drive del equipo ${equipo} queda en ${carpeta}` + (suyos.length ? `\n  bien   carpetas listas para ${suyos.length} ${suyos.length === 1 ? 'agente' : 'agentes'}, en ${path.join(carpeta, inst.sistema, 'agentes')}` : `\n  aviso  ningún agente de esta computadora guarda sus archivos con el equipo ${equipo}`));
    return;
  }
  if (orden === 'desconectar') {
    const equipo = nombreLimpio(suelto || '');
    if (!equipo) fallar('uso: archivos.mjs desconectar <equipo>');
    anotar(inst, (a) => { delete a[equipo]; });
    console.log(`  bien   esta computadora ya no tiene anotado el Drive del equipo ${equipo}. No se borró ningún archivo.`);
    return;
  }
  if (orden === 'preparar') { for (const a of agentesDe(inst)) { preparar(inst, a); console.log(linea(a)); } return; }
  if (orden === 'repartir') {
    let r; try { r = repartir(inst, resto.includes('--simular')); } catch (e) { fallar(e.message); }
    console.log(r.informe.join('\n'));
    if (r.faltas) { console.log(`\n${r.faltas === 1 ? 'Falta 1 cosa' : 'Faltan ' + r.faltas + ' cosas'}. Se resuelve y se corre la misma orden otra vez: lo ya hecho no se repite.`); process.exitCode = 1; }
    return;
  }
  fallar('órdenes: ver, buscar, conectar, desconectar, preparar, repartir, gancho.');
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) principal();
