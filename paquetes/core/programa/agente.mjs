#!/usr/bin/env node
// Crea un agente nuevo en el servidor central, a partir de su definición.
//
//   node agente.mjs crear <definición.json> [--simular]
//   node agente.mjs base [--simular]
//   node agente.mjs paquetes [--simular]
//   node agente.mjs mudar-mensajes --agentes <carpeta> [--agente <nombre>] [--simular]
//   node agente.mjs publicar-permisos [--simular]
//
// «base» crea las dos piezas de Khala que toda empresa tiene desde el primer día, con su definición de fábrica
// (carpeta base/ del paquete): primero sistema-gobernanza, con el archivo de permisos inicial, y después
// area-empresa, el cerebro de toda la empresa, con el directorio de agentes. Salta la que ya existe.
//
// «paquetes» pone al día los ajustes de cada agente (.claude/settings.json), después de publicar una versión o de
// cambiar las conexiones de la empresa. Cambia el nombre del paquete «khala», que desde la 0.2.0 se llama «core»;
// le agrega a cada agente las conexiones que le tocan, las que la empresa tiene y ese agente puede usar; apaga la
// conexión automática al control remoto en el agente que no dice nada de eso; y, en la forma nueva, quita el
// origen de paquetes de antes. Sube solo ese archivo e instala lo nuevo. Además quita de lo que Claude tiene
// anotado en esta computadora el paquete de nombre anterior. Se corre en el servidor. No toca nada más del agente.
//
// «mudar-mensajes» les pone a los agentes que ya existen el nombre de ahora de sus dos carpetas de mensajes:
// `brain/bandeja` pasa a `brain/mensajes-entrada` y `brain/salida` a `brain/mensajes-salida`. Guarda el cambio
// en cada agente y no lo sube. No necesita khala.json: recibe la carpeta donde están los agentes.
//
// «publicar-permisos» copia la sección «conexiones» del archivo de permisos de gobernanza al cerebro de empresa,
// en datos/permisos-conexiones.yaml, y lo sube. Gobernanza solo baja al servidor y a las computadoras de
// gerencia; el cerebro de empresa lo lee toda la empresa y solo lo escribe gerencia. De esa copia leen las
// conexiones, en la computadora de una persona, qué agente puede usar cada una. Se corre en el servidor cada vez
// que cambia esa sección.
//
// La definición dice quién es el agente y quién lo puede usar; sale de la ficha de la empresa. El programa
// hace la parte mecánica, siempre igual: la carpeta con el formato de la especificación, el repositorio
// privado en GitHub, lo que cada equipo puede hacer con él, su línea en el archivo de permisos, su fila en
// el directorio de agentes y sus paquetes. Corre desde la carpeta de la instalación, la que tiene khala.json.
//
//   { "nombre": "area-pmo", "clase": "area", "encargo": "…una línea…",
//     "quien": "…", "paraQuien": "…", "como": ["…"], "noHace": ["…"],
//     "cerebro": { "titulo": "…", "guarda": "…", "noGuarda": ["…"], "puede_leer": [], "recibe_de": [] },
//     "escribe": ["marketing"], "lee": [], "paquetes": ["brain", "core"] }
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { instalacion, permisosDeConexion, conexionRepartida, seccionDeConexiones, PERMISOS_PUBLICADOS, MENSAJES, MENSAJES_DE_ANTES, anotarCuenta } from './comun.mjs';

class Falla extends Error {}
const fallar = (t) => { throw new Falla(t); };
const [orden, archivo, ...resto] = process.argv.slice(2);
const simular = process.argv.slice(2).includes('--simular');
const opcion = (n) => { const a = process.argv.slice(2), i = a.indexOf('--' + n); return i >= 0 && a[i + 1] && !a[i + 1].startsWith('--') ? a[i + 1] : undefined; };
const BASE = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'base');
const EMPRESA = 'area-empresa';
const informe = [];
const bien = (t) => informe.push('  bien   ' + t);
const haria = (t) => { if (simular) informe.push('  haría  ' + t); return !simular; };

// Las pruebas ponen un Claude de mentira escrito en .mjs: ese se corre con Node.
const correr = (exe, args, opts = {}) => { const [e, a] = /\.mjs$/i.test(exe) ? [process.execPath, [exe, ...args]] : [exe, args]; const r = spawnSync(e, a, { encoding: 'utf8', windowsHide: true, timeout: 180000, ...opts }); return { ok: r.status === 0, salida: (r.stdout || '').trim(), error: (r.stderr || '').trim() }; };
function buscar(nombre, otros) { const w = correr('where', [nombre]); if (w.ok && w.salida) { const l = w.salida.split(/\r?\n/); return l.find((x) => /\.(exe|cmd)$/i.test(x)) || l[0]; } return otros.find((p) => p && fs.existsSync(p)) || null; }
const exigir = (r, que) => { if (!r.ok) fallar(`${que}: ${(r.error || r.salida).split('\n').pop()}`); return r; };

// Claude en esta computadora, para instalar paquetes.
const buscarClaude = () => process.env.KHALA_CLAUDE || buscar('claude', [path.join(os.homedir(), '.local', 'bin', 'claude.exe')]) || (() => { const r = correr('powershell', ['-NoProfile', '-NonInteractive', '-Command', 'Get-ChildItem "$env:LOCALAPPDATA\\Claude-Data" -Recurse -Filter claude.exe -ErrorAction SilentlyContinue | Sort-Object LastWriteTime | Select-Object -Last 1 -ExpandProperty FullName']); return r.salida.split(/\r?\n/).pop() || null; })();
const CLASES = { area: 'área', mentor: 'mentor', sistema: 'sistema', asistente: 'asistente' };
const lista = (a) => '[' + (a || []).map((x) => (/[*]/.test(x) ? `"${x}"` : x)).join(', ') + ']';

function principal() {
  const uso = 'uso: agente.mjs crear <definición.json> [--simular]  ·  agente.mjs base [--simular]  ·  agente.mjs paquetes [--simular]  ·  agente.mjs mudar-mensajes --agentes <carpeta> [--agente <nombre>] [--simular]  ·  agente.mjs publicar-permisos [--simular]';
  if (orden === 'mudar-mensajes') return mudarMensajes();
  if (orden === 'publicar-permisos') { const aqui = instalacion(); if (!aqui) fallar('córrelo desde la carpeta de la instalación, la que tiene khala.json.'); return publicarPermisos(aqui); }
  if (orden !== 'base' && orden !== 'paquetes' && (orden !== 'crear' || !archivo || archivo === '--simular')) fallar(uso);
  const inst = instalacion();
  if (!inst) fallar('córrelo desde la carpeta de la instalación, la que tiene khala.json.');
  if (!inst.todo.organizacion) fallar('el khala.json no dice la organización de GitHub.');
  if (orden === 'paquetes') return renombrados(inst);
  if (orden === 'crear') return crear(inst, JSON.parse(fs.readFileSync(archivo, 'utf8')));
  // Las piezas de Khala, en orden: gobernanza trae el archivo de permisos que usa el alta del cerebro de empresa.
  for (const nombre of ['sistema-gobernanza', EMPRESA]) {
    if (fs.existsSync(path.join(inst.raiz, 'agentes', nombre, 'brain', 'CEREBRO.md'))) { bien(`${nombre} ya existe: no se toca`); continue; }
    const d = JSON.parse(fs.readFileSync(path.join(BASE, nombre + '.json'), 'utf8'));
    const extra = Object.fromEntries(Object.entries(d.archivos || {}).map(([rel, de]) => [rel, fs.readFileSync(path.join(BASE, de), 'utf8')]));
    informe.push(`${nombre}, pieza de Khala:`);
    crear(inst, d, extra);
  }
}

// La forma nueva de una instalación, desde la 0.3.0: la configuración de la empresa está en khala\instalacion.
const formaNueva = (inst) => fs.existsSync(path.join(inst.raiz, 'khala', 'instalacion', 'khala.json'));

// Pone al día los ajustes de cada agente. Cada agente declara sus paquetes en su .claude/settings.json: aquí se
// cambia el nombre del paquete «khala», que pasó a llamarse «core» en la 0.2.0, se agregan las conexiones que le
// tocan, se apaga la conexión automática al control remoto y, en la forma nueva, se quita el origen de paquetes
// de antes. Se sube solo ese archivo y se instala lo nuevo.
function renombrados(inst) {
  const agentes = path.join(inst.raiz, 'agentes'), viejo = `khala@${inst.sistema}`, nuevo = `core@${inst.sistema}`, nueva = formaNueva(inst);
  // Las conexiones de la empresa: en la forma nueva, su carpeta conexiones\; en la de antes, lo que publicó en su
  // carpeta de instalación además del cerebro y el núcleo.
  const publicados = nueva ? path.join(inst.raiz, 'conexiones') : path.join(inst.raiz, 'instalacion', 'paquetes');
  // Solo las que un agente usa por sí mismo: las que traen un servidor de herramientas. Una conexión que solo corre
  // en el servidor, como un lector que alimenta a un revisor, no se le instala a ningún agente.
  const conexiones = fs.existsSync(publicados) ? fs.readdirSync(publicados).filter((m) => !['brain', 'core'].includes(m) && fs.existsSync(path.join(publicados, m, '.claude-plugin', 'plugin.json')) && fs.existsSync(path.join(publicados, m, '.mcp.json'))).sort() : [];
  // Si la empresa reparte esa conexión por agente, le toca solo a quien tiene permiso; si no la reparte, a todos.
  const leToca = (m, a) => (conexionRepartida(inst, m) ? !!permisosDeConexion(inst, m, a.toLowerCase()) : true);
  const claude = simular ? null : buscarClaude();
  let tocados = 0;
  for (const a of fs.readdirSync(agentes).sort()) {
    const dir = path.join(agentes, a), archivoAjustes = path.join(dir, '.claude', 'settings.json');
    let s; try { s = JSON.parse(fs.readFileSync(archivoAjustes, 'utf8')); } catch { continue; }
    const tiene = s.enabledPlugins || {}, renombra = viejo in tiene;
    // Una conexión le toca al agente que ya trae el núcleo y tiene permiso de usarla.
    const faltan = renombra || nuevo in tiene ? conexiones.filter((m) => !(`${m}@${inst.sistema}` in tiene) && leToca(m, a)).map((m) => `${m}@${inst.sistema}`) : [];
    // El control remoto: se apaga en el agente que no dice nada. Al que lo tiene encendido a propósito no se le cambia.
    const sinRemoto = s.remoteControlAtStartup === undefined;
    if (s.remoteControlAtStartup === true) informe.push(`  aviso  ${a}: sus sesiones se conectan solas al control remoto, porque su archivo de ajustes lo dice. No se cambia`);
    // El origen de paquetes de antes: el repositorio de instalación. En la forma nueva ya no se usa.
    const deAntes = ((((s.extraKnownMarketplaces || {})[inst.sistema] || {}).source || {}).url || ''), origenViejo = nueva && /-instalacion\.git$/.test(deAntes);
    if (!renombra && !faltan.length && !sinRemoto && !origenViejo) continue;
    tocados++;
    const que = [renombra ? `cambiar ${viejo} por ${nuevo}` : '', faltan.length ? `agregar ${faltan.join(' y ')}` : '', sinRemoto ? 'apagar la conexión automática al control remoto' : '', origenViejo ? 'quitar el origen de paquetes de antes' : ''].filter(Boolean).join(', ');
    if (!haria(`${a}: ${que}, y subirlo`)) continue;
    if (renombra || faltan.length) s.enabledPlugins = Object.fromEntries([...Object.entries(tiene).map(([k, v]) => [k === viejo ? nuevo : k, v]), ...faltan.map((p) => [p, true])]);
    if (sinRemoto) s.remoteControlAtStartup = false;
    if (origenViejo) { delete s.extraKnownMarketplaces[inst.sistema]; if (!Object.keys(s.extraKnownMarketplaces).length) delete s.extraKnownMarketplaces; }
    fs.writeFileSync(archivoAjustes, JSON.stringify(s, null, 2) + '\n');
    // Solo ese archivo: lo demás que el agente tenga sin guardar no es de este cambio.
    const guardado = correr('git', ['commit', '--quiet', '-m', 'Ajustes de Khala: ' + que, '--', '.claude/settings.json'], { cwd: dir });
    const subido = guardado.ok && correr('git', ['pull', '--quiet', '--rebase', '--autostash'], { cwd: dir }).ok && correr('git', ['push', '--quiet'], { cwd: dir }).ok;
    const fallas = subido ? [] : ['no se pudo guardar y subir el cambio'];
    for (const p of [renombra ? nuevo : null, ...faltan].filter(Boolean)) {
      const r = claude ? correr(claude, ['plugin', 'install', p, '--scope', 'project'], { cwd: dir }) : { ok: false, error: 'no encuentro Claude' };
      if (!r.ok) fallas.push(`no se pudo instalar ${p}: ${(r.error || r.salida).split('\n').pop()}`);
    }
    correr('git', ['checkout', '--', '.claude/settings.json'], { cwd: dir });
    fallas.length ? informe.push(`  FALTA  ${a}: ` + fallas.join('; ')) : bien(`${a}: ${que}`);
  }
  if (!tocados) bien('ningún agente tiene nada que poner al día en sus ajustes');

  // Lo que Claude tiene anotado en esta computadora del paquete de nombre anterior. Ningún agente lo pide ya, así
  // que no se carga, pero queda en la lista de cada agente. Se quita agente por agente: quitar el paquete de un
  // agente no toca los demás paquetes de ese agente ni sus ajustes (probado el 11-dic-2026 con Claude 2.1.345).
  const claudeParaVer = claude || (simular ? buscarClaude() : null);
  if (!claudeParaVer) return;
  const lista = correr(claudeParaVer, ['plugin', 'list', '--json']);
  let anotados = []; try { anotados = JSON.parse(lista.salida); } catch { /* un Claude que no da la lista: no se quita nada */ }
  const sobran = (Array.isArray(anotados) ? anotados : []).filter((p) => p.id === viejo && p.scope === 'project' && p.projectPath && fs.existsSync(path.join(p.projectPath, '.claude', 'settings.json')) && path.dirname(path.resolve(p.projectPath)).toLowerCase() === path.resolve(agentes).toLowerCase());
  for (const p of sobran) {
    const a = path.basename(p.projectPath);
    // Si el agente todavía lo pide en sus ajustes, no se toca: primero tiene que pasar a «core».
    let pide = false; try { pide = viejo in (JSON.parse(fs.readFileSync(path.join(p.projectPath, '.claude', 'settings.json'), 'utf8')).enabledPlugins || {}); } catch { /* sin ajustes */ }
    if (pide) continue;
    if (!haria(`${a}: quitar de Claude el paquete de nombre anterior, ${viejo} ${p.version || ''}`.trim())) continue;
    const r = correr(claudeParaVer, ['plugin', 'uninstall', viejo, '--scope', 'project'], { cwd: p.projectPath });
    r.ok ? bien(`${a}: quitado de Claude el paquete de nombre anterior, ${viejo}`) : informe.push(`  FALTA  ${a}: no se pudo quitar ${viejo}: ${(r.error || r.salida).split('\n').pop()}`);
    // Claude reescribe el archivo de ajustes con otro fin de línea: se deja como lo bajó git si no cambió nada más.
    if (correr('git', ['diff', '--quiet', '--ignore-cr-at-eol', '--', '.claude/settings.json'], { cwd: p.projectPath }).ok) correr('git', ['checkout', '--', '.claude/settings.json'], { cwd: p.projectPath });
  }
}

// Las dos carpetas de mensajes del cerebro cambiaron de nombre el 9-dic-2026. Un agente que ya existe sigue con
// las de antes hasta que se muda (carpetasDeMensajes, en comun.mjs, mira cuáles tiene cada uno). Aquí se mudan:
// las dos juntas y en un solo commit por agente, para que ninguna copia lo vea a medias. No sube nada: quien lo
// corre revisa y sube. Se salta al agente que tiene cambios sin guardar en brain/, porque puede haber alguien
// trabajando ahí. Al que tiene carpetas de antes junto a las de ahora (le pasa al agente mudado si una computadora
// con la versión anterior le dejó algo) le junta lo de antes en las de ahora, sin pisar ningún archivo.
function mudarMensajes() {
  const carpeta = opcion('agentes'), uno = opcion('agente');
  if (!carpeta || !fs.existsSync(carpeta)) fallar('falta --agentes con la carpeta donde están los agentes, por ejemplo C:\\<sistema>\\agentes.');
  const base = path.resolve(carpeta), esAgente = (a) => fs.existsSync(path.join(base, a, 'brain', 'CEREBRO.md'));
  if (uno && !esAgente(uno)) fallar(`no encuentro al agente ${uno} en ${base}.`);
  const git = (dir, ...a) => correr('git', a, { cwd: dir });
  const norma = (p) => fs.realpathSync.native(p).replace(/\\/g, '/').replace(/\/+$/, '').toLowerCase();
  const pares = Object.keys(MENSAJES).map((k) => [MENSAJES_DE_ANTES[k], MENSAJES[k]]);
  // Los mensajes (.md) que hay bajo una carpeta, con su subcarpeta: «no-entregados/x.md».
  const mdBajo = (d, bajo = '') => (fs.existsSync(d) ? fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? mdBajo(path.join(d, e.name), bajo + e.name + '/') : e.isFile() && e.name.endsWith('.md') ? [bajo + e.name] : [])).sort() : []);
  // Borra una carpeta si quedó vacía, empezando por las que tiene dentro.
  const podar = (d) => { if (!fs.existsSync(d)) return; for (const e of fs.readdirSync(d, { withFileTypes: true })) if (e.isDirectory()) podar(path.join(d, e.name)); if (!fs.readdirSync(d).length) fs.rmdirSync(d); };
  const mudados = [];
  for (const a of uno ? [uno] : fs.readdirSync(base).filter(esAgente).sort()) {
    const dir = path.join(base, a), en = (rel) => path.join(dir, ...rel.split('/')), hay = (n) => fs.existsSync(en('brain/' + n));
    const deAntes = pares.filter(([antes]) => hay(antes)), deAhora = pares.filter(([, ahora]) => hay(ahora));
    if (!deAntes.length) { bien(`${a}: ${deAhora.length ? 'ya tiene los nombres nuevos' : 'no tiene carpetas de mensajes: nacen con el nombre nuevo'}`); continue; }
    const arriba = git(dir, 'rev-parse', '--show-toplevel');
    if (!arriba.ok || norma(arriba.salida) !== norma(dir)) { informe.push(`  aviso  ${a}: no es un repositorio propio. No se toca`); continue; }
    if (git(dir, 'status', '--porcelain', '--', 'brain').salida) { informe.push(`  aviso  ${a}: tiene cambios sin guardar en brain/. No se toca: se muda cuando estén guardados`); continue; }
    // Qué le toca a cada carpeta: si la de ahora no existe, la de antes pasa entera; si existen las dos, se junta.
    const que = pares.map(([antes, ahora]) => (!hay(antes) ? (hay(ahora) ? '' : `se crea brain/${ahora}`) : !hay(ahora) ? `brain/${antes} pasa a brain/${ahora}` : `lo que quedó en brain/${antes} se junta en brain/${ahora}`)).filter(Boolean).join(' y ');
    if (!haria(`${a}: ${que}, y guardarlo sin subir`)) continue;
    const deshacer = [], sinPisar = [];
    const enGit = (rel) => !!git(dir, 'ls-files', '--', rel).salida;
    // Mueve un archivo o una carpeta. Lo que git sigue, con git mv; lo que no, en el disco.
    const mover = (de, hacia) => {
      fs.mkdirSync(path.dirname(en(hacia)), { recursive: true });
      if (enGit(de)) { exigir(git(dir, 'mv', de, hacia), 'no se pudo renombrar ' + de); deshacer.push(() => { fs.mkdirSync(path.dirname(en(de)), { recursive: true }); return git(dir, 'mv', hacia, de); }); }
      else { fs.renameSync(en(de), en(hacia)); deshacer.push(() => { fs.mkdirSync(path.dirname(en(de)), { recursive: true }); fs.renameSync(en(hacia), en(de)); }); }
    };
    try {
      for (const [antes, ahora] of pares) {
        const de = 'brain/' + antes, hacia = 'brain/' + ahora, guarda = hacia + '/.gitkeep';
        if (hay(antes) && !hay(ahora)) mover(de, hacia);
        else if (hay(antes)) {
          // Las dos existen: los mensajes de la de antes pasan a la de ahora, con su subcarpeta. Si ya hay uno
          // con ese nombre, no se pisa: se queda donde está.
          for (const rel of mdBajo(en(de))) { if (fs.existsSync(en(`${hacia}/${rel}`))) sinPisar.push(`${de}/${rel}`); else mover(`${de}/${rel}`, `${hacia}/${rel}`); }
          // El .gitkeep de la carpeta de antes ya no hace falta.
          if (fs.existsSync(en(de + '/.gitkeep'))) {
            if (enGit(de + '/.gitkeep')) { exigir(git(dir, 'rm', '--quiet', '--', de + '/.gitkeep'), 'no se pudo quitar ' + de + '/.gitkeep'); deshacer.push(() => { fs.mkdirSync(en(de), { recursive: true }); git(dir, 'reset', '--quiet', 'HEAD', '--', de + '/.gitkeep'); return git(dir, 'checkout', '--quiet', '--', de + '/.gitkeep'); }); }
            else { fs.rmSync(en(de + '/.gitkeep')); deshacer.push(() => { fs.mkdirSync(en(de), { recursive: true }); fs.writeFileSync(en(de + '/.gitkeep'), ''); }); }
          }
        } else if (!hay(ahora)) { fs.mkdirSync(en(hacia)); deshacer.push(() => fs.rmSync(en(hacia), { recursive: true, force: true })); }
        // Como en un agente nuevo, un .gitkeep la conserva en git aunque quede vacía: así toda copia del agente
        // ve que ya se mudó.
        if (!fs.existsSync(en(guarda))) { fs.writeFileSync(en(guarda), ''); deshacer.push(() => { git(dir, 'rm', '--quiet', '--cached', '--ignore-unmatch', '--', guarda); fs.rmSync(en(guarda), { force: true }); }); }
        exigir(git(dir, 'add', '--', guarda), 'no se pudo agregar ' + hacia);
      }
      // Puede no haber nada que guardar: la carpeta de antes estaba vacía y git no la seguía.
      const cambio = !git(dir, 'diff', '--cached', '--quiet', '--', 'brain').ok;
      if (cambio) exigir(git(dir, 'commit', '--quiet', '-m', 'mensajes: carpetas con el nombre nuevo', '--', 'brain'), 'no se pudo guardar en git');
      for (const [antes] of pares) podar(en('brain/' + antes));
      if (cambio) mudados.push(a);
      bien(`${a}: ${que}. ${cambio ? 'Guardado en git' : 'No hubo nada que guardar'}`);
      for (const p of sinPisar) informe.push(`  aviso  ${a}: ${p} se quedó donde estaba, porque ya hay un mensaje con ese nombre en la carpeta de ahora. Hay que verlo a mano`);
    } catch (e) {
      // Lo hecho hasta ahí se deshace, de atrás hacia adelante, para que el agente no quede a medias.
      let vuelto = true;
      for (const paso of deshacer.reverse()) { try { if ((paso() || {}).ok === false) vuelto = false; } catch { vuelto = false; } }
      informe.push(`  FALTA  ${a}: ${(e && e.message) || e}. ${vuelto ? 'Se dejó como estaba' : 'No se pudo dejar como estaba: revísalo con git status'}`);
    }
  }
  if (mudados.length) informe.push('', `Falta subir: ${mudados.join(', ')}. Este programa no sube: revisa cada uno y súbelo con git push.`);
}

// El permiso de las conexiones, a la vista de toda la empresa. Lo que manda sigue siendo el archivo de gobernanza:
// la copia se escribe entera cada vez y nadie la edita a mano. Lleva solo la sección «conexiones»: ni los equipos,
// ni quién abre cada agente, ni qué equipo recibe cada llave.
const AVISO_DE_COPIA = `# Qué agente puede usar cada conexión, y para qué. Copia publicada por gobernanza.
# No se edita aquí: se cambia en sistema-gobernanza/datos/permisos.yaml, con gerencia, y se publica de nuevo con
# «agente.mjs publicar-permisos». La leen las conexiones en las computadoras que no tienen a gobernanza.
`;
function publicarPermisos(inst) {
  const agentes = path.join(inst.raiz, 'agentes'), origen = path.join(agentes, 'sistema-gobernanza', 'datos', 'permisos.yaml');
  if (!fs.existsSync(origen)) fallar('no encuentro el archivo de permisos de gobernanza: esto se corre en el servidor.');
  const empresa = path.join(agentes, EMPRESA);
  if (!fs.existsSync(path.join(empresa, 'brain', 'CEREBRO.md'))) fallar(`no encuentro a ${EMPRESA}: se crea con «agente.mjs base».`);
  const seccion = seccionDeConexiones(fs.readFileSync(origen, 'utf8'));
  const texto = AVISO_DE_COPIA + (seccion || '# La empresa no reparte ninguna conexión por agente: la usa cualquiera, con la llave de quien está delante.\n');
  const destino = path.join(agentes, ...PERMISOS_PUBLICADOS), rel = PERMISOS_PUBLICADOS.slice(1).join('/');
  const sinRetornos = (s) => s.split('\r').join('');
  const subir = () => correr('git', ['pull', '--quiet', '--rebase', '--autostash'], { cwd: empresa }).ok && correr('git', ['push', '--quiet'], { cwd: empresa }).ok;
  const sinSubir = `  FALTA  quedó guardado en ${EMPRESA} y no se pudo subir: súbelo con git push`;
  if (fs.existsSync(destino) && sinRetornos(fs.readFileSync(destino, 'utf8')) === sinRetornos(texto)) {
    // Igual que en gobernanza, pero puede haber quedado guardado sin subir la vez anterior: se sube ahora.
    const pendiente = correr('git', ['rev-list', '--count', '@{u}..HEAD', '--', rel], { cwd: empresa });
    if (pendiente.ok && Number(pendiente.salida) > 0 && !simular && !subir()) return informe.push(sinSubir);
    return bien(`el permiso de las conexiones ya estaba publicado en ${EMPRESA}, igual que en gobernanza`);
  }
  const cuantas = seccion.split('\n').filter((l) => /^ {2}[^ #]/.test(l)).length;
  if (!haria(`publicar en ${EMPRESA}/${rel} el permiso de ${cuantas} conexiones, guardarlo y subirlo`)) return;
  fs.mkdirSync(path.dirname(destino), { recursive: true });
  fs.writeFileSync(destino, texto);
  // Solo ese archivo: lo demás que el cerebro de empresa tenga sin guardar no es de este cambio.
  exigir(correr('git', ['add', '--', rel], { cwd: empresa }), 'git add');
  exigir(correr('git', ['commit', '--quiet', '-m', 'Permisos de las conexiones: publicados desde gobernanza', '--', rel], { cwd: empresa }), `no se pudo guardar en ${EMPRESA}`);
  subir() ? bien(`publicado en ${EMPRESA}/${rel}: el permiso de ${cuantas} conexiones`) : informe.push(sinSubir);
}

// Crea un agente a partir de su definición. «extra» son archivos de más para su carpeta, por ruta.
// Las reglas obligatorias llegan con su texto (13-dic-2026). Las arma el paquete `brain`:
// las de la empresa para cada clase en `area-empresa/brain/reglas/<clase>.md` y las del agente en
// `brain/reglas.md`. Claude y Gemini las cargan con `@` desde su propio archivo (CLAUDE.md, GEMINI.md), como el
// AGENTS.md: así vuelven a cargarse cuando una conversación larga se resume. Las de empresa se cargan desde
// `reglas-de-empresa.md`, una copia dentro del agente que pone al día el paquete `brain`: Claude Code no carga un
// archivo de fuera de la carpeta sin aprobarlo en cada computadora, y sin pantalla no lo carga nunca. Codex no
// entiende el `@`: el AGENTS.md le dice que las lea, y él sí puede leer el original.
const reglasDeEmpresa = (clase) => `../area-empresa/brain/reglas/${String(clase || '').toLowerCase()}.md`;

function cargaDeReglas(clase, nombre) {
  if (nombre === 'area-empresa') return `@AGENTS.md\n@brain/reglas/${String(clase || '').toLowerCase()}.md\n`;
  return '@AGENTS.md\n@reglas-de-empresa.md\n@brain/reglas.md\n';
}

function seccionReglas(clase) {
  return `## Reglas obligatorias

Tienes dos archivos de reglas que se cumplen siempre: las de la empresa para tu clase, en
\`${reglasDeEmpresa(clase)}\`, y las tuyas, en \`brain/reglas.md\`. Las de la empresa mandan sobre las tuyas.

- Si eres Claude, ya las cargó tu CLAUDE.md (las de la empresa, desde su copia \`reglas-de-empresa.md\`): están más arriba.
- Si eres Gemini, ya las cargó tu GEMINI.md.
- Si eres Codex u otro, o si no ves su texto, léelas ahora, enteras, antes de responder.
`;
}

function crear(inst, d, extra = {}) {
  for (const c of ['nombre', 'clase', 'encargo', 'quien', 'paraQuien', 'como', 'noHace', 'cerebro']) if (!d[c]) fallar(`a la definición le falta «${c}».`);
  if (!/^[a-z]+-[a-z0-9-]+$/.test(d.nombre)) fallar('el nombre va en minúsculas, con guiones y sin tildes: clase-función.');
  // La clase es la del modelo. Un frente lleva la palabra del negocio (marca, cliente, proyecto) como prefijo.
  // Todo agente acepta mensajes de gobernanza, que lo configura y le pasa lo que le toca. En la primera instalación hubo que
  // agregarlo a mano en todos antes de la primera alta de marca (6-dic-2026).
  if (d.nombre !== 'sistema-gobernanza') { d.cerebro.recibe_de = d.cerebro.recibe_de || []; if (!d.cerebro.recibe_de.includes('sistema-gobernanza')) d.cerebro.recibe_de.push('sistema-gobernanza'); }
  // Y todo agente puede leer el cerebro de empresa: es pieza de Khala y lo leen todos (8-dic-2026).
  if (d.nombre !== EMPRESA) { const pl = (d.cerebro.puede_leer = d.cerebro.puede_leer || []); if (!pl.includes(EMPRESA) && !pl.includes('*')) pl.unshift(EMPRESA); }
  const prefijo = d.nombre.split('-')[0];
  if (CLASES[d.clase] && prefijo !== d.clase) fallar(`un agente de clase ${d.clase} se llama ${d.clase}-…`);
  const org = inst.todo.organizacion, sistema = inst.sistema;
  const agentes = path.join(inst.raiz, 'agentes'), dir = path.join(agentes, d.nombre);
  // Una carpeta vacía con ese nombre sí sirve: queda así cuando un agente se renombra y su nombre anterior se
  // reutiliza, o cuando una sesión abierta no dejó borrar la carpeta.
  if (fs.existsSync(dir) && fs.readdirSync(dir).length) fallar(`ya existe ${dir}.`);
  // Las pruebas ponen un programa de GitHub de mentira en KHALA_GH.
  const gh = process.env.KHALA_GH || buscar('gh', [path.join(process.env.ProgramFiles || '', 'GitHub CLI', 'gh.exe')]) || fallar('no encuentro GitHub CLI.');
  // GitHub responde también por el nombre anterior de un repositorio renombrado: solo cuenta si el nombre es este.
  const yaEsta = correr(gh, ['api', `repos/${org}/${d.nombre}`, '--jq', '.full_name']);
  if (yaEsta.ok && yaEsta.salida.toLowerCase() === `${org}/${d.nombre}`.toLowerCase()) fallar(`ya existe el repositorio ${org}/${d.nombre} en GitHub.`);
  // Una definición escrita antes de la versión 0.2.0 pide el paquete «khala»: es el que ahora se llama «core».
  const paquetes = (d.paquetes && d.paquetes.length ? d.paquetes : ['brain']).map((p) => (p === 'khala' ? 'core' : p));

  // 1. La carpeta, con el formato de la especificación.
  const archivos = {
    'AGENTS.md': `# ${d.nombre}\n\nResponde siempre en español.\n\n## Quién eres\n\n${d.quien}\n\n## Para quién trabajas\n\n${d.paraQuien}\n\n${seccionReglas(d.clase)}\n## Cómo trabajas\n\n${d.como.map((x) => '- ' + x).join('\n')}\n\n## Qué no haces\n\n${d.noHace.map((x) => '- ' + x).join('\n')}\n`,
    'CLAUDE.md': cargaDeReglas(d.clase, d.nombre),
    'GEMINI.md': cargaDeReglas(d.clase, d.nombre),
    '.gitignore': '.claude/settings.local.json\nThumbs.db\ndesktop.ini\n.DS_Store\nreglas-de-empresa.md\n',
    // remoteControlAtStartup en false: las sesiones del agente no se conectan solas al control remoto de la
    // aplicación de Claude, así que no aparecen en otra computadora que use la misma cuenta de Claude. Quien
    // necesite manejar una desde otra computadora lo enciende en esa sesión. Decidido el 11-dic-2026.
    '.claude/settings.json': JSON.stringify({ remoteControlAtStartup: false, enabledPlugins: Object.fromEntries(paquetes.map((p) => [`${p}@${sistema}`, true])), ...(formaNueva(inst) ? {} : { extraKnownMarketplaces: { [sistema]: { source: { source: 'git', url: `https://github.com/${org}/${sistema}-instalacion.git` } } } }) }, null, 2) + '\n',
    'brain/CEREBRO.md': `---\nformato: 1\ncerebro: ${d.nombre}\nclase: ${d.clase}\npuede_leer: ${lista(d.cerebro.puede_leer)}\n` + (d.cerebro.puede_consultar ? `puede_consultar: ${lista(d.cerebro.puede_consultar)}\n` : '') + `recibe_de: ${lista(d.cerebro.recibe_de)}\n---\n\n# ${d.cerebro.titulo}\n\n${d.cerebro.guarda}\n\nNo guarda:\n\n${(d.cerebro.noGuarda || []).map((x) => '- ' + x).join('\n')}\n`,
    'brain/index.md': `# Índice de ${d.nombre}\n\nGenerado por el paquete \`brain\`. No se edita a mano.\n`,
    'brain/pruebas/preguntas.md': `# Preguntas de control de ${d.nombre}\n\nUna pregunta por línea, con su respuesta esperada: \`- ¿Pregunta? → Respuesta.\`\n`,
  };
  Object.assign(archivos, extra);
  for (const v of ['.claude/skills', 'datos', 'brain/' + MENSAJES.entrada, 'brain/diario', 'brain/' + MENSAJES.salida, 'brain/fuentes/recibidos', 'brain/paginas/decisiones', 'brain/paginas/directrices', 'brain/paginas/entidades', 'brain/paginas/fuentes', 'brain/paginas/guias', 'brain/paginas/temas']) archivos[v + '/.gitkeep'] = '';
  if (haria(`crear la carpeta ${dir} con ${Object.keys(archivos).length} archivos`)) {
    for (const [rel, texto] of Object.entries(archivos)) { fs.mkdirSync(path.dirname(path.join(dir, rel)), { recursive: true }); fs.writeFileSync(path.join(dir, rel), texto); }
    bien(`carpeta ${dir}`);
  }

  // 2. El repositorio, privado. Firma como los demás agentes del servidor.
  const vecino = fs.readdirSync(agentes).map((a) => path.join(agentes, a)).find((p) => p !== dir && fs.existsSync(path.join(p, '.git')));
  const firma = (c) => (vecino ? correr('git', ['config', c], { cwd: vecino }).salida : '') || correr('git', ['config', '--global', c]).salida;
  if (haria(`crear el repositorio privado ${org}/${d.nombre} y subir`)) {
    exigir(correr('git', ['init', '--quiet', '-b', 'main'], { cwd: dir }), 'git init');
    for (const c of ['user.name', 'user.email']) if (firma(c)) correr('git', ['config', c, firma(c)], { cwd: dir });
    const cuenta = correr(gh, ['api', 'user', '--jq', '.login']);
    if (cuenta.ok) anotarCuenta(dir, cuenta.salida);
    correr('git', ['add', '-A'], { cwd: dir });
    exigir(correr('git', ['commit', '--quiet', '-m', `${d.nombre}: agente nuevo, con el cerebro vacío`], { cwd: dir }), 'git commit');
    exigir(correr(gh, ['repo', 'create', `${org}/${d.nombre}`, '--private', '--description', d.encargo.slice(0, 300), '--source', dir, '--push']), 'no se pudo crear el repositorio');
    bien(`repositorio ${org}/${d.nombre}, privado`);
  }

  // 3. Lo que cada equipo puede hacer. «todos» son todos los equipos que existen en GitHub.
  const equipos = (() => { const r = correr(gh, ['api', `orgs/${org}/teams`, '--jq', '.[].slug']); return r.ok ? r.salida.split(/\r?\n/).filter(Boolean) : []; })();
  const dar = (lista_, permiso, verbo) => { for (const e of new Set((lista_ || []).flatMap((x) => (x === 'todos' ? equipos : [x])))) {
    if (e === 'gerencia') continue; // gerencia administra todo como dueña de la organización
    if (!equipos.includes(e)) { informe.push(`  aviso  el equipo ${e} no existe en GitHub: no se le dio nada`); continue; }
    if (haria(`dar a ${e} permiso de ${verbo}`)) { exigir(correr(gh, ['api', '-X', 'PUT', `orgs/${org}/teams/${e}/repos/${org}/${d.nombre}`, '-f', `permission=${permiso}`, '--silent']), `no se pudo dar permiso a ${e}`); bien(`${e}: ${verbo}`); }
  } };
  dar(d.lee, 'pull', 'leer');
  dar(d.escribe, 'push', 'escribir');

  // 4. El archivo de permisos y el directorio de agentes.
  const permisos = path.join(agentes, 'sistema-gobernanza', 'datos', 'permisos.yaml');
  const regla = `  "${d.nombre}": { ` + [d.escribe && d.escribe.length ? `escribe: [${d.escribe.join(', ')}]` : '', d.lee && d.lee.length ? `lee: [${d.lee.join(', ')}]` : ''].filter(Boolean).join(', ') + ' }';
  const subir = (repo, mensaje) => { correr('git', ['add', '-A'], { cwd: repo }); if (correr('git', ['commit', '--quiet', '-m', mensaje], { cwd: repo }).ok) { correr('git', ['pull', '--quiet', '--rebase', '--autostash'], { cwd: repo }); exigir(correr('git', ['push', '--quiet'], { cwd: repo }), 'no se pudo subir ' + path.basename(repo)); } };
  if (fs.existsSync(permisos)) {
    const t = fs.readFileSync(permisos, 'utf8');
    // Si una línea con asterisco ya le da exactamente lo mismo, no se repite: "marca-*" cubre a cada marca.
    const sinEspacios = (s) => s.replace(/\s+/g, '');
    const cubre = [...t.matchAll(/^  "([^"]*\*[^"]*)":\s*(\{.*\})\s*$/gm)]
      .filter((m) => m[1] !== '*' && new RegExp('^' + m[1].replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*') + '$').test(d.nombre))
      .sort((a, b) => b[1].length - a[1].length)[0];
    if (t.includes(`"${d.nombre}":`)) bien('ya estaba en el archivo de permisos');
    else if (cubre && sinEspacios(cubre[2]) === sinEspacios(regla.slice(regla.indexOf('{')))) bien(`el archivo de permisos ya lo cubre con la línea "${cubre[1]}"`);
    else if (haria(`agregar al archivo de permisos: ${regla.trim()}`)) {
      const comodin = t.match(/^  "\*":.*$/m);
      fs.writeFileSync(permisos, comodin ? t.replace(comodin[0], regla + '\n' + comodin[0]) : t.replace(/\s*$/, '\n' + regla + '\n'));
      subir(path.dirname(path.dirname(permisos)), `Permisos: ${d.nombre}`);
      bien('archivo de permisos');
    }
  } else informe.push('  aviso  no encuentro el archivo de permisos: no se anotó');
  const directorio = path.join(agentes, 'area-empresa', 'brain', 'paginas', 'guias', 'directorio-de-agentes.md');
  if (fs.existsSync(directorio)) {
    const t = fs.readFileSync(directorio, 'utf8'), filas = t.match(/^\| `[^`]+` \|.*$/gm);
    if (t.includes(`\`${d.nombre}\``)) bien('ya estaba en el directorio de agentes');
    else if (filas && haria('agregar una fila al directorio de agentes')) {
      const nueva = `| \`${d.nombre}\` | ${CLASES[d.clase] || d.clase} | ${d.encargo} |`;
      const todas = [...filas, nueva].sort();
      fs.writeFileSync(directorio, t.replace(filas.join('\n'), todas.join('\n')));
      subir(path.dirname(path.dirname(path.dirname(path.dirname(directorio)))), `Directorio de agentes: ${d.nombre}`);
      bien('directorio de agentes');
    }
  }

  // 5. Los paquetes, en el servidor.
  const claude = buscarClaude();
  for (const p of paquetes) if (haria(`instalar ${p}@${sistema}`)) { const r = claude ? correr(claude, ['plugin', 'install', `${p}@${sistema}`, '--scope', 'project'], { cwd: dir }) : { ok: false, error: 'no encuentro Claude' }; r.ok ? bien(`${p}@${sistema}`) : informe.push(`  FALTA  ${p}@${sistema}: ${(r.error || r.salida).split('\n').pop()}`); }
  if (!simular) correr('git', ['checkout', '--', '.claude/settings.json'], { cwd: dir });
}

try { principal(); console.log(informe.join('\n')); if (!simular && !['paquetes', 'mudar-mensajes', 'publicar-permisos'].includes(orden)) console.log('\nFalta, a mano: abrir una sesión en su carpeta para que aparezca en la aplicación.'); }
catch (e) { if (informe.length) console.log(informe.join('\n')); console.error('agente: ' + (e instanceof Falla ? e.message : (e && e.message) || e)); process.exitCode = 1; }
