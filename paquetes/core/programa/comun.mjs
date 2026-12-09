// Lo que comparten los programas del paquete: dónde está la instalación, quién está delante y cómo se
// guarda y se abre una llave. Solo Windows por ahora: las llaves se cifran con la protección de datos de
// Windows, que ata el archivo al usuario y a la computadora.
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

// La carpeta desde la que se trabaja: la del agente abierto.
export const carpetaDeTrabajo = () => process.env.CLAUDE_PROJECT_DIR || process.cwd();

// La instalación es la carpeta que tiene un archivo khala.json. Se busca hacia arriba desde el agente.
//   { "sistema": "<sistema>", "llaves": "llaves" }
export function instalacion(desde = carpetaDeTrabajo()) {
  let d = path.resolve(desde);
  for (;;) {
    const f = path.join(d, 'khala.json');
    if (fs.existsSync(f)) {
      const j = JSON.parse(fs.readFileSync(f, 'utf8'));
      if (!nombreLimpio(j.sistema || '')) throw new Error(`${f} no dice un «sistema» válido.`);
      return { raiz: d, archivo: f, sistema: j.sistema, llaves: path.resolve(d, j.llaves || 'llaves'), todo: j };
    }
    const arriba = path.dirname(d);
    if (arriba === d) return null;
    d = arriba;
  }
}

export const nombreLimpio = (s) => (/^[a-z0-9][a-z0-9._-]*$/.test(s) ? s : null);

// La persona sale del correo de git de la carpeta: lo que va antes de la arroba, en minúsculas.
export function personaDeGit(desde = carpetaDeTrabajo()) {
  const g = spawnSync('git', ['config', 'user.email'], { encoding: 'utf8', cwd: desde });
  const correo = (g.stdout || '').trim().toLowerCase();
  if (!correo.includes('@')) return { correo: '', persona: null };
  return { correo, persona: nombreLimpio(correo.split('@')[0]) };
}

const soloWindows = () => { if (process.platform !== 'win32') throw new Error('El cifrado de llaves solo está hecho para Windows.'); };
const ps = (orden, entorno) => spawnSync('powershell', ['-NoProfile', '-NonInteractive', '-Command', orden], { encoding: 'utf8', env: { ...process.env, ...entorno }, windowsHide: true });

// Devuelve el valor guardado, o '' si no se pudo abrir. Nunca lo muestra.
export function abrirLlave(archivo) {
  soloWindows();
  const r = ps("$k = (Get-Content -LiteralPath $env:KHALA_ARCHIVO -Raw).Trim() | ConvertTo-SecureString; [Console]::Out.Write([Net.NetworkCredential]::new('', $k).Password)", { KHALA_ARCHIVO: archivo });
  return r.status === 0 ? (r.stdout || '').trim() : '';
}

export function guardarLlave(archivo, valor) {
  soloWindows();
  fs.mkdirSync(path.dirname(archivo), { recursive: true });
  const r = ps('ConvertTo-SecureString $env:KHALA_VALOR -AsPlainText -Force | ConvertFrom-SecureString | Set-Content -LiteralPath $env:KHALA_ARCHIVO', { KHALA_ARCHIVO: archivo, KHALA_VALOR: valor });
  if (r.status !== 0 || !fs.existsSync(archivo)) throw new Error('No se pudo guardar ' + archivo);
}

// El servidor central guarda las llaves de todos: nunca se limpia. Se reconoce porque su khala.json lo dice
// ("servidor": true) o porque tiene la llave de reserva, que no sale de él.
export function esServidor(inst) {
  if (inst.todo.servidor) return true;
  return fs.existsSync(inst.llaves) && fs.readdirSync(inst.llaves).some((f) => f.endsWith(`.${inst.sistema}.sistema.llave`));
}

// Borra de esta computadora lo que da acceso y lo que se bajó: las llaves y las carpetas de los agentes.
// Devuelve cuántas llaves borró, qué agentes borró y cuáles no pudo terminar de borrar.
export function limpiar(inst) {
  if (esServidor(inst)) throw new Error('esta computadora es el servidor central: no se limpia.');
  if (path.parse(inst.raiz).root === inst.raiz) throw new Error('la carpeta de la instalación no puede ser la raíz del disco.');
  const borrar = (p) => { try { fs.rmSync(p, { recursive: true, force: true, maxRetries: 2 }); } catch { /* en uso */ } return !fs.existsSync(p); };
  const hecho = { llaves: 0, agentes: [], quedaron: [] };
  if (fs.existsSync(inst.llaves)) for (const f of fs.readdirSync(inst.llaves)) if (borrar(path.join(inst.llaves, f))) hecho.llaves++;
  const agentes = path.join(inst.raiz, 'agentes');
  if (fs.existsSync(agentes)) for (const a of fs.readdirSync(agentes)) {
    const dir = path.join(agentes, a);
    if (!fs.statSync(dir).isDirectory()) continue;
    if (borrar(dir)) { hecho.agentes.push(a); continue; }
    // La carpeta está en uso por la sesión abierta: se vacía por dentro.
    for (const f of fs.readdirSync(dir)) borrar(path.join(dir, f));
    (fs.readdirSync(dir).length ? hecho.quedaron : hecho.agentes).push(a);
  }
  return hecho;
}

// Dónde está el programa de un módulo instalado junto al núcleo, o null. Un módulo es un paquete aparte que
// agrega una conexión que no usa toda empresa. Vale en las tres formas en que el núcleo puede estar: publicado
// en el repositorio de instalación, instalado por Claude, o en el taller.
export function moduloDe(nombre, aqui = path.dirname(fileURLToPath(import.meta.url))) {
  if (!/^[a-z0-9][a-z0-9-]*$/.test(String(nombre || '')) || nombre === 'core' || nombre === 'brain') return null;
  const version = path.basename(path.dirname(aqui)), origen = path.join(aqui, '..', '..', '..');
  const lista = [path.join(aqui, '..', '..', nombre, 'programa'), path.join(origen, nombre, version, 'programa')];
  const numeros = (v) => String(v).split('.').map((n) => Number(n) || 0), masNueva = (a, b) => { const x = numeros(a), y = numeros(b); for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (y[i] || 0) - (x[i] || 0); return 0; };
  try { for (const v of fs.readdirSync(path.join(origen, nombre)).sort(masNueva)) lista.push(path.join(origen, nombre, v, 'programa')); } catch { /* no está instalado así */ }
  lista.push(path.join(origen, 'modulos', nombre, 'programa'));
  const dir = lista.find((p) => fs.existsSync(path.join(p, 'core.mjs')));
  return dir ? path.resolve(dir) : null;
}

// Los módulos que están instalados junto al núcleo, por su nombre. Sirve para lo que el núcleo hace con todos
// sin conocer a ninguno, como pedirle a cada uno lo que vigila.
export function modulosJunto(aqui = path.dirname(fileURLToPath(import.meta.url))) {
  const origen = path.join(aqui, '..', '..', '..');
  const carpetas = [path.join(aqui, '..', '..'), origen, path.join(origen, 'modulos')];
  const nombres = new Set();
  for (const d of carpetas) { try { for (const n of fs.readdirSync(d)) if (moduloDe(n, aqui)) nombres.add(n); } catch { /* no existe */ } }
  return [...nombres].sort();
}

// El agente abierto: el que corre solo trae su nombre en KHALA_AGENTE; si no, es la carpeta de trabajo.
export const agenteActual = () => (process.env.KHALA_AGENTE || path.basename(carpetaDeTrabajo())).toLowerCase();

// Qué puede hacer un agente con una conexión, según la sección «conexiones» del archivo de permisos de la
// empresa (sistema-gobernanza/datos/permisos.yaml). Devuelve null si el agente no aparece: no la usa.
//   conexiones:
//     zoho:
//       area-comercial: [leer, cotizar]
//     fasiacrm:
//       area-comercial: { puede: [usar], sin_bandejas: [administracion] }
// Una lista suelta equivale a { puede: [...] }. El nombre del agente admite un comodín al final: «marca-*».
// Si el archivo de permisos de la empresa reparte esa conexión por agente: si la nombra en «conexiones». Una
// conexión que no aparece ahí no está repartida: la usa cualquier agente, con la llave de quien está delante.
export function conexionRepartida(inst, herramienta, texto) {
  if (texto === undefined) {
    const archivo = path.join(inst.raiz, 'agentes', 'sistema-gobernanza', 'datos', 'permisos.yaml');
    if (!fs.existsSync(archivo)) return false;
    texto = fs.readFileSync(archivo, 'utf8');
  }
  let dentro = false;
  for (const bruta of texto.split(/\r?\n/)) {
    const linea = bruta.replace(/\s+#.*$/, '');
    if (!linea.trim() || /^\s*#/.test(linea)) continue;
    if (/^\S/.test(linea)) { dentro = /^conexiones:\s*$/.test(linea); continue; }
    const m = dentro && linea.match(/^ {2}([\w.-]+):\s*$/);
    if (m && m[1] === herramienta) return true;
  }
  return false;
}

export function permisosDeConexion(inst, herramienta, agente = agenteActual(), texto) {
  if (texto === undefined) {
    const archivo = path.join(inst.raiz, 'agentes', 'sistema-gobernanza', 'datos', 'permisos.yaml');
    if (!fs.existsSync(archivo)) return null;
    texto = fs.readFileSync(archivo, 'utf8');
  }
  const lista = (s) => s.split(',').map((x) => x.trim().replace(/^["']|["']$/g, '')).filter(Boolean);
  const reglas = new Map();
  let dentro = false, actual = null;
  for (const bruta of texto.split(/\r?\n/)) {
    const linea = bruta.replace(/\s+#.*$/, '');
    if (!linea.trim() || /^\s*#/.test(linea)) continue;
    if (/^\S/.test(linea)) { dentro = /^conexiones:\s*$/.test(linea); actual = null; continue; }
    if (!dentro) continue;
    let m = linea.match(/^ {2}([\w.-]+):\s*$/);
    if (m) { actual = m[1]; continue; }
    m = linea.match(/^ {4}["']?([\w.*-]+)["']?:\s*(.+)$/);
    if (!m || actual !== herramienta) continue;
    const valor = m[2].trim(), regla = {};
    if (valor.startsWith('[')) regla.puede = lista(valor.slice(1, valor.lastIndexOf(']')));
    else for (const [, k, v] of valor.matchAll(/([\w-]+):\s*\[([^\]]*)\]/g)) regla[k] = lista(v);
    reglas.set(m[1], regla);
  }
  if (reglas.has(agente)) return reglas.get(agente);
  for (const [patron, regla] of reglas) if (patron.endsWith('*') && agente.startsWith(patron.slice(0, -1))) return regla;
  return null;
}

// Pide un valor en la consola sin mostrarlo. La persona lo pega y pulsa Enter. Solo Windows.
export function preguntarOculto(texto) {
  soloWindows();
  const r = spawnSync('powershell', ['-NoProfile', '-Command', "$s = Read-Host $env:KHALA_PREGUNTA -AsSecureString; [Console]::Out.Write([Net.NetworkCredential]::new('', $s).Password)"],
    { encoding: 'utf8', stdio: ['inherit', 'pipe', 'inherit'], env: { ...process.env, KHALA_PREGUNTA: texto } });
  return r.status === 0 ? (r.stdout || '').trim() : '';
}
