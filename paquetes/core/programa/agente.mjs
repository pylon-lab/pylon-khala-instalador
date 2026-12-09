#!/usr/bin/env node
// Crea un agente nuevo en el servidor central, a partir de su definición.
//
//   node agente.mjs crear <definición.json> [--simular]
//   node agente.mjs base [--simular]
//   node agente.mjs paquetes [--simular]
//
// «base» crea las dos piezas de Khala que toda empresa tiene desde el primer día, con su definición de fábrica
// (carpeta base/ del paquete): primero sistema-gobernanza, con el archivo de permisos inicial, y después
// area-empresa, el cerebro de toda la empresa, con el directorio de agentes. Salta la que ya existe.
//
// «paquetes» pone al día lo que cada agente declara que usa, después de publicar una versión. Hace dos cosas:
// cambia el nombre del paquete «khala», que desde la 0.2.0 se llama «core», y le agrega a cada agente los
// módulos que le tocan: los que la empresa publicó y cuya conexión ese agente tiene permiso de usar. Sube
// solo ese archivo e instala lo nuevo. Se corre en el servidor. No toca nada más de cada agente.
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
import { instalacion, permisosDeConexion, conexionRepartida } from './comun.mjs';

class Falla extends Error {}
const fallar = (t) => { throw new Falla(t); };
const [orden, archivo, ...resto] = process.argv.slice(2);
const simular = process.argv.slice(2).includes('--simular');
const BASE = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'base');
const EMPRESA = 'area-empresa';
const informe = [];
const bien = (t) => informe.push('  bien   ' + t);
const haria = (t) => { if (simular) informe.push('  haría  ' + t); return !simular; };

const correr = (exe, args, opts = {}) => { const r = spawnSync(exe, args, { encoding: 'utf8', windowsHide: true, timeout: 180000, ...opts }); return { ok: r.status === 0, salida: (r.stdout || '').trim(), error: (r.stderr || '').trim() }; };
function buscar(nombre, otros) { const w = correr('where', [nombre]); if (w.ok && w.salida) { const l = w.salida.split(/\r?\n/); return l.find((x) => /\.(exe|cmd)$/i.test(x)) || l[0]; } return otros.find((p) => p && fs.existsSync(p)) || null; }
const exigir = (r, que) => { if (!r.ok) fallar(`${que}: ${(r.error || r.salida).split('\n').pop()}`); return r; };

// Claude en esta computadora, para instalar paquetes.
const buscarClaude = () => process.env.KHALA_CLAUDE || buscar('claude', [path.join(os.homedir(), '.local', 'bin', 'claude.exe')]) || (() => { const r = correr('powershell', ['-NoProfile', '-NonInteractive', '-Command', 'Get-ChildItem "$env:LOCALAPPDATA\\Claude-Data" -Recurse -Filter claude.exe -ErrorAction SilentlyContinue | Sort-Object LastWriteTime | Select-Object -Last 1 -ExpandProperty FullName']); return r.salida.split(/\r?\n/).pop() || null; })();
const CLASES = { area: 'área', mentor: 'mentor', sistema: 'sistema', asistente: 'asistente' };
const lista = (a) => '[' + (a || []).map((x) => (/[*]/.test(x) ? `"${x}"` : x)).join(', ') + ']';

function principal() {
  const uso = 'uso: agente.mjs crear <definición.json> [--simular]  ·  agente.mjs base [--simular]  ·  agente.mjs paquetes [--simular]';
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

// El paquete «khala» pasó a llamarse «core» en la versión 0.2.0. Cada agente declara sus paquetes en su
// .claude/settings.json: aquí se cambia ese nombre, se sube solo ese archivo y se instala el paquete nuevo.
function renombrados(inst) {
  const agentes = path.join(inst.raiz, 'agentes'), viejo = `khala@${inst.sistema}`, nuevo = `core@${inst.sistema}`;
  // Los módulos que la empresa tiene publicados: lo que hay en su carpeta de instalación además del cerebro y el núcleo.
  const publicados = path.join(inst.raiz, 'instalacion', 'paquetes');
  // Solo los que un agente usa por sí mismo: los que traen un servidor de herramientas. Un módulo que solo corre
  // en el servidor, como un lector que alimenta a un revisor, no se le instala a ningún agente.
  const modulos = fs.existsSync(publicados) ? fs.readdirSync(publicados).filter((m) => !['brain', 'core'].includes(m) && fs.existsSync(path.join(publicados, m, '.claude-plugin', 'plugin.json')) && fs.existsSync(path.join(publicados, m, '.mcp.json'))).sort() : [];
  // Si la empresa reparte esa conexión por agente, le toca solo a quien tiene permiso; si no la reparte, a todos.
  const leToca = (m, a) => (conexionRepartida(inst, m) ? !!permisosDeConexion(inst, m, a.toLowerCase()) : true);
  const claude = simular ? null : buscarClaude();
  let tocados = 0;
  for (const a of fs.readdirSync(agentes).sort()) {
    const dir = path.join(agentes, a), archivoAjustes = path.join(dir, '.claude', 'settings.json');
    let s; try { s = JSON.parse(fs.readFileSync(archivoAjustes, 'utf8')); } catch { continue; }
    const tiene = s.enabledPlugins || {}, renombra = viejo in tiene;
    // Un módulo le toca al agente que ya trae el núcleo y puede usar esa conexión.
    const faltan = renombra || nuevo in tiene ? modulos.filter((m) => !(`${m}@${inst.sistema}` in tiene) && leToca(m, a)).map((m) => `${m}@${inst.sistema}`) : [];
    if (!renombra && !faltan.length) continue;
    tocados++;
    const que = [renombra ? `cambiar ${viejo} por ${nuevo}` : '', faltan.length ? `agregar ${faltan.join(' y ')}` : ''].filter(Boolean).join(' y ');
    if (!haria(`${a}: ${que}, subirlo e instalar`)) continue;
    s.enabledPlugins = Object.fromEntries([...Object.entries(tiene).map(([k, v]) => [k === viejo ? nuevo : k, v]), ...faltan.map((p) => [p, true])]);
    fs.writeFileSync(archivoAjustes, JSON.stringify(s, null, 2) + '\n');
    // Solo ese archivo: lo demás que el agente tenga sin guardar no es de este cambio.
    const guardado = correr('git', ['commit', '--quiet', '-m', 'Paquetes de Khala: ' + que, '--', '.claude/settings.json'], { cwd: dir });
    const subido = guardado.ok && correr('git', ['pull', '--quiet', '--rebase', '--autostash'], { cwd: dir }).ok && correr('git', ['push', '--quiet'], { cwd: dir }).ok;
    const fallas = subido ? [] : ['no se pudo guardar y subir el cambio'];
    for (const p of [renombra ? nuevo : null, ...faltan].filter(Boolean)) {
      const r = claude ? correr(claude, ['plugin', 'install', p, '--scope', 'project'], { cwd: dir }) : { ok: false, error: 'no encuentro Claude' };
      if (!r.ok) fallas.push(`no se pudo instalar ${p}: ${(r.error || r.salida).split('\n').pop()}`);
    }
    correr('git', ['checkout', '--', '.claude/settings.json'], { cwd: dir });
    fallas.length ? informe.push(`  FALTA  ${a}: ` + fallas.join('; ')) : bien(`${a}: ${que}`);
  }
  if (!tocados) bien('ningún agente tiene nada que poner al día');
}

// Crea un agente a partir de su definición. «extra» son archivos de más para su carpeta, por ruta.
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
  const gh = buscar('gh', [path.join(process.env.ProgramFiles || '', 'GitHub CLI', 'gh.exe')]) || fallar('no encuentro GitHub CLI.');
  // GitHub responde también por el nombre anterior de un repositorio renombrado: solo cuenta si el nombre es este.
  const yaEsta = correr(gh, ['api', `repos/${org}/${d.nombre}`, '--jq', '.full_name']);
  if (yaEsta.ok && yaEsta.salida.toLowerCase() === `${org}/${d.nombre}`.toLowerCase()) fallar(`ya existe el repositorio ${org}/${d.nombre} en GitHub.`);
  // Una definición escrita antes de la versión 0.2.0 pide el paquete «khala»: es el que ahora se llama «core».
  const paquetes = (d.paquetes && d.paquetes.length ? d.paquetes : ['brain']).map((p) => (p === 'khala' ? 'core' : p));

  // 1. La carpeta, con el formato de la especificación.
  const archivos = {
    'AGENTS.md': `# ${d.nombre}\n\nResponde siempre en español.\n\n## Quién eres\n\n${d.quien}\n\n## Para quién trabajas\n\n${d.paraQuien}\n\n## Cómo trabajas\n\n${d.como.map((x) => '- ' + x).join('\n')}\n\n## Qué no haces\n\n${d.noHace.map((x) => '- ' + x).join('\n')}\n`,
    'CLAUDE.md': '@AGENTS.md\n',
    '.gitignore': '.claude/settings.local.json\nThumbs.db\ndesktop.ini\n.DS_Store\n',
    '.claude/settings.json': JSON.stringify({ enabledPlugins: Object.fromEntries(paquetes.map((p) => [`${p}@${sistema}`, true])), extraKnownMarketplaces: { [sistema]: { source: { source: 'git', url: `https://github.com/${org}/${sistema}-instalacion.git` } } } }, null, 2) + '\n',
    'brain/CEREBRO.md': `---\nformato: 1\ncerebro: ${d.nombre}\nclase: ${d.clase}\npuede_leer: ${lista(d.cerebro.puede_leer)}\n` + (d.cerebro.puede_consultar ? `puede_consultar: ${lista(d.cerebro.puede_consultar)}\n` : '') + `recibe_de: ${lista(d.cerebro.recibe_de)}\n---\n\n# ${d.cerebro.titulo}\n\n${d.cerebro.guarda}\n\nNo guarda:\n\n${(d.cerebro.noGuarda || []).map((x) => '- ' + x).join('\n')}\n`,
    'brain/index.md': `# Índice de ${d.nombre}\n\nGenerado por el paquete \`brain\`. No se edita a mano.\n`,
    'brain/pruebas/preguntas.md': `# Preguntas de control de ${d.nombre}\n\nUna pregunta por línea, con su respuesta esperada: \`- ¿Pregunta? → Respuesta.\`\n`,
  };
  Object.assign(archivos, extra);
  for (const v of ['.claude/skills', 'datos', 'brain/bandeja', 'brain/diario', 'brain/salida', 'brain/fuentes/recibidos', 'brain/paginas/decisiones', 'brain/paginas/directrices', 'brain/paginas/entidades', 'brain/paginas/fuentes', 'brain/paginas/guias', 'brain/paginas/temas']) archivos[v + '/.gitkeep'] = '';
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

try { principal(); console.log(informe.join('\n')); if (!simular && orden !== 'paquetes') console.log('\nFalta, a mano: abrir una sesión en su carpeta para que aparezca en la aplicación.'); }
catch (e) { if (informe.length) console.log(informe.join('\n')); console.error('agente: ' + (e instanceof Falla ? e.message : (e && e.message) || e)); process.exitCode = 1; }
