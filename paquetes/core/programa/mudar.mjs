#!/usr/bin/env node
// Muda una instalación que ya existe a la forma de ahora. Son tres órdenes:
//
//   node mudar.mjs carpetas [--simular]         las carpetas de datos pasan a llamarse como ahora
//   node mudar.mjs repositorio [--simular]      el servidor sube la configuración de la empresa a su repositorio
//   node mudar.mjs configuracion [--simular]    la configuración pasa a ser una copia de ese repositorio
//
// «carpetas» no depende de las otras dos. «repositorio» va antes que «configuracion»: se corre en el servidor,
// y después «configuracion» en el servidor y en cada computadora.
//
// Corren desde la carpeta de la instalación o desde la de un agente. También aceptan --instalacion <carpeta>.
// Con --simular no cambian nada y dicen qué harían. Se pueden correr las veces que haga falta: lo ya hecho no
// se repite. Terminan con código 1 si algo falta. Solo Windows por ahora.
//
// ---- carpetas ----
//
// El 9-dic-2026 dos carpetas cambiaron de nombre:
//
//   <instalación>\motor\      pasa a   <instalación>\datos-motor\                lo que anota el motor de rutinas
//   <instalación>\whatsapp\   pasa a   <instalación>\datos-conexiones\whatsapp\  lo que guarda la conexión de WhatsApp
//
// Los programas leen las dos formas (datosDelMotor y datosDeConexion, en comun.mjs): si la nueva existe, ella;
// si no existe y la de antes sí, la de antes. Por eso mudar es cambiarle el nombre a la carpeta, entera y de
// una vez. Nunca se copia, y nunca se borra una carpeta que tenga un archivo dentro.
//
// Por cada una de las dos:
//   - Si la de antes no existe, lo dice y sigue: ya estaba mudada, o nunca hubo nada que mudar.
//   - Si existen las dos y la nueva tiene algún archivo, no toca ninguna: juntarlas lo decide una persona.
//     La otra mudanza sigue su curso, porque no depende de esta.
//   - Si la nueva existe pero no tiene ningún archivo, la quita y muda. Una nueva vacía tapa a la de antes:
//     el motor arrancaría sin memoria y WhatsApp aparecería sin vincular.
//   - Si la de antes quedó sin ningún archivo y lo guardado ya está en la nueva, quita la de antes.
//
// Antes de mover nada comprueba que el motor y el lector de WhatsApp estén apagados: encendidos, vuelven a
// crear la carpeta de antes y lo guardado queda partido en dos. Si alguno corre, no mueve nada.
// Cómo lo sabe:
//   1. La lista de procesos de Node de la computadora. Cuenta como encendido todo el que nombre motor.mjs o
//      whatsapp.mjs en su orden, salvo que diga --instalacion con la carpeta de otra instalación. El motor
//      también se enciende con el arranque estable, «khala\arrancar.mjs motor …», que carga el programa de la
//      versión en uso dentro del mismo proceso: ahí la orden no nombra motor.mjs, y cuenta igual. Si Windows
//      no deja ver la orden de un proceso, cuenta si su número es el que el programa anotó de sí mismo en
//      motor.json o en el estado.json de WhatsApp.
//   2. El latido en el disco. El motor escribe su estado.json en cada pasada, una por minuto, y el lector de
//      WhatsApp escribe el suyo cada minuto. Si alguno se escribió hace menos de dos minutos, cuenta como
//      encendido aunque no se vea su proceso.
// Lo que cada uno anota de sí mismo no basta solo: motor.json no se borra cuando el motor se cae, y Windows
// puede darle ese mismo número a otro programa; «vuelta» y «ahora» no lo escriben; y el candado del lector de
// WhatsApp es un puerto de la computadora, que no dice de qué instalación es ni qué proceso lo tiene.
// Las pruebas ponen la lista de procesos en KHALA_PROCESOS, con el JSON que daría la consulta.
//
// Al final busca qué quedó apuntando a la carpeta de antes y lo dice como aviso, sin cambiarlo:
//   - Las tareas programadas de Windows que la nombran. Solo las lee, con «schtasks /query /fo csv /v».
//     Las pruebas ponen ese texto en KHALA_TAREAS.
//   - Los archivos de arranque (.vbs, .cmd, .bat, .ps1) que estén sueltos en la carpeta mudada o que una
//     tarea programada de esta instalación nombre. El motor no crea su encendedor: en la primera empresa se
//     escribió a mano dentro de su carpeta, con la ruta escrita. No hay una orden que lo vuelva a crear.
//   - Lo que esas tareas y esos archivos encienden: si es un motor.mjs o un whatsapp.mjs de una versión que
//     no conoce las carpetas nuevas, al encenderse después de mudar vuelve a crear la de antes, vacía. Lo que
//     se enciende con «khala\arrancar.mjs» no entra aquí: ese arranque carga siempre la versión en uso.
//
// ---- repositorio ----
//
// Para que una computadora tome la configuración del repositorio de la empresa, primero tiene que estar ahí.
// Esta orden la sube desde el servidor, que es quien la tiene:
//   1. Solo corre en el servidor. Lee su configuración: el khala.json suelto, o el de khala\instalacion.
//   2. Halla el repositorio como «configuracion»: «instalacion» y, si no se puede leer, «<sistema>-instalacion».
//      No crea repositorios: «instalacion» lo crea gobernanza, con gerencia, en GitHub.
//   3. Lo baja a una carpeta de paso fuera de la instalación, que se borra siempre al terminar, y arma el
//      khala.json que debe quedar: el de este servidor sin «servidor» ni «llaves», que son de una sola
//      computadora. El bloque «khala» (la versión aprobada y su huella) no lo escribe esta orden sino
//      «actualizar.mjs aprobar»: si el repositorio ya lo trae, se conserva el del repositorio.
//   4. Si ya estaba igual, lo dice y termina. Si cambia, dice por su nombre qué claves se agregan, cambian o
//      se quitan, nunca sus valores; lo guarda y lo sube. Si no se puede subir, lo dice y nada queda a medias.
//   5. Escribe un README.md que explica el repositorio y cómo se instala una computadora nueva. Solo si no hay
//      uno o si el que hay lo escribió esta orden, que lo reconoce por su primera línea. En un repositorio con
//      la carpeta paquetes\, la forma de antes, el README lo escribe publicar.mjs y aquí no se toca.
// No cambia nada en la instalación de esta computadora.
//
// ---- configuracion ----
//
// Antes la configuración estaba suelta en <instalación>\khala.json, y cada computadora tenía la suya. Ahora:
//
//   <instalación>\khala\instalacion\          copia del repositorio de instalación de la empresa. Su khala.json es
//                                             la configuración, igual en todas las computadoras
//   <instalación>\khala\esta-computadora.json lo que es de una sola: si es el servidor y dónde guarda las llaves
//
// Los programas leen las dos formas y prefieren la nueva («instalacion», en comun.mjs). La orden:
//   1. Si la instalación ya tiene la forma nueva, lo dice y termina.
//   2. Halla el repositorio de la empresa en GitHub, en la organización que dice el khala.json: primero
//      «instalacion» y, si no se puede leer, «<sistema>-instalacion», que es como se llamaba antes. Solo
//      pregunta si existe (git ls-remote), sin pedirle la contraseña a nadie. Las pruebas ponen en
//      KHALA_GITHUB una carpeta del disco con repositorios de mentira.
//   3. Lo baja a una carpeta de paso y mira su khala.json antes de ponerlo en su sitio: tiene que decir el
//      mismo «sistema» que el de antes. Si no, borra lo bajado y no cambia nada. Si khala\instalacion ya
//      existía: una copia de ese mismo repositorio trae sus cambios; otra cosa no se toca.
//   4. Anota en esta-computadora.json «servidor» y «llaves», si el de antes los decía, sin pisar las otras
//      claves que ese archivo tenga. Lo hace antes de poner la copia en su sitio: así la computadora nunca
//      queda, ni un instante, sin saber que es el servidor.
//   5. Pone la copia en su sitio y retira el khala.json de antes sin borrarlo: pasa a khala\khala-de-antes.json.
//   6. Comprueba que los programas leen lo mismo que antes: la misma carpeta, el mismo sistema, la misma carpeta
//      de llaves y la misma respuesta a «¿es el servidor?». Si algo no calza, deshace todo y lo dice.
// Las claves en que el khala.json de antes difiere del bajado se avisan por su nombre, nunca por su valor.
// No hace falta apagar nada: no mueve datos, y los programas encendidos ya leyeron su configuración.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { instalacion, esServidor, datosDelMotor, datosDeConexion } from './comun.mjs';

class Falla extends Error {}
const fallar = (t) => { throw new Falla(t); };
const args = process.argv.slice(2), orden = args[0], simular = args.includes('--simular');
const opcion = (n) => { const i = args.indexOf('--' + n); return i >= 0 && args[i + 1] && !args[i + 1].startsWith('--') ? args[i + 1] : undefined; };

const informe = [];
let faltas = 0;
const bien = (t) => { informe.push('  bien   ' + t); };
const falta = (t) => { faltas++; informe.push('  FALTA  ' + t); };
const aviso = (t) => { informe.push('  aviso  ' + t); };
const haria = (t) => { if (simular) informe.push('  haría  ' + t); return !simular; };

const leer = (f) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return null; } };
const corto = (t, n = 160) => { const s = String(t || '').replace(/\s+/g, ' ').trim(); return s.length > n ? s.slice(0, n) + '…' : s; };
const juntar = (l) => (l.length > 1 ? l.slice(0, -1).join(', ') + ' y ' + l[l.length - 1] : l.join(''));

// Las dos mudanzas. Cada una sabe qué programa escribe en su carpeta: cómo se llama en la orden de un proceso,
// en qué archivo anota su número de proceso y cuál escribe cada minuto mientras está encendido.
const mudanzas = (raiz) => [
  { que: 'lo que anota el motor de rutinas', antes: path.join(raiz, 'motor'), ahora: path.join(raiz, 'datos-motor'), leida: () => datosDelMotor(raiz),
    // El motor se enciende con su propio programa o con el arranque estable: «arrancar.mjs motor encender».
    programa: { cual: 'el motor de rutinas', guiones: [/(^|[\\/"'\s])motor\.mjs(?=["'\s]|$)/i, /(^|[\\/"'\s])arrancar\.mjs["']?\s+["']?motor(?=["'\s]|$)/i], anota: 'motor.json', latido: 'estado.json', seApago: () => false } },
  { que: 'lo que guarda la conexión de WhatsApp', antes: path.join(raiz, 'whatsapp'), ahora: path.join(raiz, 'datos-conexiones', 'whatsapp'), leida: () => datosDeConexion(raiz, 'whatsapp'),
    // El lector deja escrito «apagado» cuando se apaga por las buenas: ahí su último latido no cuenta.
    programa: { cual: 'el lector de WhatsApp', guiones: [/(^|[\\/"'\s])whatsapp\.mjs(?=["'\s]|$)/i], anota: 'estado.json', latido: 'estado.json', seApago: (j) => !!j && j.estado === 'apagado' } },
];

// ---------- las carpetas ----------
const hay = (p) => { try { fs.lstatSync(p); return true; } catch { return false; } };
// Una carpeta de verdad: un enlace a otra carpeta no cuenta, porque cambiarle el nombre no muda lo que guarda.
const esCarpeta = (p) => { try { return fs.lstatSync(p).isDirectory(); } catch { return false; } };
// ¿No tiene ningún archivo? Puede tener carpetas vacías dentro: el motor crea «candados» nada más arrancar.
function sinArchivos(dir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) if (!e.isDirectory() || !sinArchivos(path.join(dir, e.name))) return false;
  return true;
}
// Quita una carpeta sin archivos, de adentro hacia afuera. Si entretanto apareció un archivo, falla y no lo borra.
function quitarVacia(dir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) { if (!e.isDirectory()) throw new Error('apareció un archivo en ' + dir); quitarVacia(path.join(dir, e.name)); }
  fs.rmdirSync(dir);
}
function situacion(m) {
  if (!hay(m.antes)) return hay(m.ahora) ? 'mudada' : 'nada';
  if (!esCarpeta(m.antes)) return 'rara';
  if (!hay(m.ahora)) return 'mudar';
  if (esCarpeta(m.ahora) && sinArchivos(m.ahora)) return 'reemplazar';
  return sinArchivos(m.antes) ? 'cascara' : 'choque';
}

// ---------- rutas dentro de un texto ----------
const igual = (a, b) => path.resolve(a).toLowerCase() === path.resolve(b).toLowerCase();
const dentroDe = (hija, madre) => { const rel = path.relative(path.resolve(madre), path.resolve(hija)); return !rel || (!rel.startsWith('..') && !path.isAbsolute(rel)); };
// Una ruta se escribe con barras hacia los dos lados, con mayúsculas o sin ellas, y con la barra doble en un programa.
const llano = (t) => String(t).replace(/\\\\/g, '\\').replace(/\//g, '\\').toLowerCase();
// ¿El texto nombra esa carpeta? «C:\x\motor\encender.vbs» sí; «C:\x\motor-viejo» y «C:\x\motor.log» no.
function nombra(texto, ruta) {
  const t = llano(texto), r = llano(ruta);
  for (let i = t.indexOf(r); i >= 0; i = t.indexOf(r, i + 1)) if (!/[a-z0-9_.-]/.test(t[i + r.length] || '')) return true;
  return false;
}
const conLaNueva = (texto, m) => String(texto).replace(new RegExp(m.antes.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(?![A-Za-z0-9_.-])', 'gi'), () => m.ahora);

// ---------- lo que se le pregunta a Windows, solo para leer ----------
// PowerShell devuelve el texto en base64: así los acentos llegan bien y no se le cambia nada a la consola.
function preguntar(orden) {
  const r = spawnSync('powershell', ['-NoProfile', '-NonInteractive', '-Command', orden], { encoding: 'utf8', windowsHide: true, timeout: 120000, maxBuffer: 64 * 1024 * 1024 });
  if (r.status !== 0 || !(r.stdout || '').trim()) return null;
  try { return Buffer.from(r.stdout.trim(), 'base64').toString('utf8'); } catch { return null; }
}
const EN_BASE64 = '[Console]::Out.Write([Convert]::ToBase64String([Text.Encoding]::UTF8.GetBytes($t)))';

// Los procesos de Node de la computadora: [{ pid, orden }]. «orden» es null si Windows no la deja ver, que es
// lo que pasa con los procesos de otro usuario. Devuelve null si no se pudo consultar.
function procesosDeNode() {
  let texto = process.env.KHALA_PROCESOS;
  if (texto === undefined) texto = preguntar("$p = @(Get-CimInstance Win32_Process | Where-Object { $_.Name -eq 'node.exe' } | Select-Object ProcessId, CommandLine); $t = ConvertTo-Json -InputObject $p -Compress; " + EN_BASE64);
  if (texto === null) return null;
  try {
    const j = JSON.parse(texto.trim() || '[]');
    return (Array.isArray(j) ? j : [j]).filter((p) => p && p.ProcessId).map((p) => ({ pid: Number(p.ProcessId), orden: p.CommandLine === null || p.CommandLine === undefined ? null : String(p.CommandLine) }));
  } catch { return null; }
}

// Un texto separado por comas, con campos entre comillas que pueden traer comas y saltos de línea.
function leerCsv(texto) {
  const filas = [];
  let fila = [], campo = '', comillas = false;
  const cerrar = () => { fila.push(campo); campo = ''; if (fila.length > 1) filas.push(fila); fila = []; };
  for (let i = 0; i < texto.length; i++) {
    const c = texto[i];
    if (comillas) { if (c !== '"') campo += c; else if (texto[i + 1] === '"') { campo += '"'; i++; } else comillas = false; }
    else if (c === '"') comillas = true;
    else if (c === ',') { fila.push(campo); campo = ''; }
    else if (c === '\n') cerrar();
    else if (c !== '\r') campo += c;
  }
  if (campo || fila.length) cerrar();
  return filas;
}
// Las tareas programadas de Windows: [{ nombre, campos }]. Devuelve null si no se pudieron leer. Los títulos
// de las columnas salen en el idioma de Windows, pero el orden es fijo: la segunda es el nombre de la tarea.
// Una tarea sale una vez por cada momento en que se dispara, y los títulos se repiten: aquí queda una sola.
function tareasProgramadas() {
  let texto = process.env.KHALA_TAREAS;
  if (texto === undefined) texto = preguntar('$t = (schtasks /query /fo csv /v) -join [char]10; ' + EN_BASE64);
  if (texto === null) return null;
  const filas = leerCsv(texto);
  if (!filas.length) return null;
  const porNombre = new Map();
  for (const f of filas) { if (f[1] === filas[0][1]) continue; const t = porNombre.get(f[1]) || { nombre: f[1], campos: [] }; for (const c of f) if (!t.campos.includes(c)) t.campos.push(c); porNombre.set(f[1], t); }
  return [...porNombre.values()];
}

// ---------- ¿están encendidos el motor y el lector de WhatsApp? ----------
// Devuelve lo que encontró encendido, o null si no se pudo consultar la lista de procesos.
function encendidos(inst, lista) {
  const procesos = procesosDeNode();
  if (!procesos) return null;
  // Un proceso que dice --instalacion con una carpeta fuera de esta instalación es de otra.
  const deOtra = (texto) => { const m = /--instalacion[=\s]+(?:"([^"]+)"|'([^']+)'|(\S+))/.exec(texto), d = m && (m[1] || m[2] || m[3]); return !!d && path.isAbsolute(d) && !dentroDe(d, inst.raiz); };
  const salen = [];
  for (const m of lista) {
    const p = m.programa, carpetas = [m.antes, m.ahora].filter(esCarpeta);
    const anotados = carpetas.map((d) => Number((leer(path.join(d, p.anota)) || {}).pid)).filter(Boolean);
    const vistos = procesos.filter((x) => x.pid !== process.pid && (x.orden === null ? anotados.includes(x.pid) : p.guiones.some((g) => g.test(x.orden)) && !deOtra(x.orden)));
    for (const x of vistos) salen.push({ ...p, pid: x.pid, detalle: x.orden === null ? `proceso ${x.pid}, el número que él mismo anotó en ${p.anota}; Windows no deja ver su orden` : `proceso ${x.pid}: ${corto(x.orden, 260)}` });
    if (vistos.length) continue;
    // Sin proceso a la vista, el latido: si escribió hace menos de dos minutos, algo lo tiene encendido.
    for (const d of carpetas) {
      const f = path.join(d, p.latido);
      let hace; try { hace = Date.now() - fs.statSync(f).mtimeMs; } catch { continue; }
      if (hace < 120000 && !p.seApago(leer(f))) { salen.push({ ...p, latido: true, detalle: `escribió ${f} hace ${Math.max(1, Math.round(hace / 1000))} segundos y no veo su proceso` }); break; }
    }
  }
  return salen;
}

// ---------- lo que queda apuntando a la carpeta de antes ----------
const ARRANQUE = /\.(vbs|cmd|bat|ps1)$/i;
// Las rutas completas que hay en un texto y terminan de esa forma. En la acción de una tarea la ruta puede venir
// detrás de otro programa, y con espacios: se prueba desde cada letra de disco y se queda con lo más corto.
function rutasQueAcabanEn(texto, final) {
  const salen = [];
  for (const x of String(texto).matchAll(/[a-z]:[\\/]/gi)) {
    const resto = /^[^"<>|*?\r\n]*/.exec(String(texto).slice(x.index))[0];
    for (let i = 1; i <= resto.length; i++) if (!/[\w.-]/.test(resto[i] || '') && final.test(resto.slice(0, i))) { salen.push(resto.slice(0, i)); break; }
  }
  return salen;
}
// Un archivo de arranque puede estar guardado con dos bytes por letra: es lo que escribe el Bloc de notas con «Unicode».
function textoDe(archivo) {
  try { if (fs.statSync(archivo).size > 512 * 1024) return null; const b = fs.readFileSync(archivo); return b[0] === 0xff && b[1] === 0xfe ? b.toString('utf16le') : b.toString('utf8'); } catch { return null; }
}
function avisarDeLoQueApunta(inst, lista, tareas) {
  const vale = lista.filter((m) => !['rara', 'choque'].includes(m.caso));
  if (!vale.length) return;
  const cuando = (m) => (hay(m.antes) ? 'que deja de existir al mudar' : 'que ya no existe');
  if (!tareas) aviso(`no se pudieron leer las tareas programadas de Windows. Mira a mano, en el Programador de tareas, si alguna nombra ${juntar(vale.map((m) => m.antes))}`);
  for (const m of vale) for (const t of tareas || []) {
    const campo = t.campos.find((c) => nombra(c, m.antes));
    if (!campo) continue;
    const nueva = conLaNueva(campo, m);
    aviso(`la tarea programada «${t.nombre}» nombra ${m.antes}, ${cuando(m)}: ${corto(campo, 240)}. Hay que corregirla a mano en el Programador de tareas${nueva !== campo ? `; quedaría así: ${corto(nueva, 240)}` : `, cambiando esa ruta por ${m.ahora}`}. No hay una orden que la vuelva a crear`);
  }
  // Los archivos de arranque: los que están sueltos en las carpetas de datos y los que nombra una tarea de esta instalación.
  const archivos = new Map();
  const sumar = (f, dentro) => { if (fs.existsSync(f) && !archivos.has(f.toLowerCase())) archivos.set(f.toLowerCase(), { archivo: f, dentro }); };
  for (const m of vale) { const d = [m.ahora, m.antes].find(esCarpeta); if (d) for (const e of fs.readdirSync(d, { withFileTypes: true })) if (e.isFile() && ARRANQUE.test(e.name)) sumar(path.join(d, e.name), m); }
  const deAqui = (tareas || []).filter((t) => t.campos.some((c) => nombra(c, inst.raiz)));
  for (const t of deAqui) for (const c of t.campos) for (const f of rutasQueAcabanEn(c, ARRANQUE)) if (dentroDe(f, inst.raiz)) sumar(path.normalize(f), null);
  // Lo que cada tarea y cada archivo de arranque enciende. Un motor.mjs o un whatsapp.mjs anterior al 9-dic-2026
  // solo conoce la carpeta de antes: si se enciende después de mudar, la vuelve a crear vacía y trabaja ahí.
  const deAntes = (texto) => [...new Set(rutasQueAcabanEn(texto, /[\\/](?:motor|whatsapp)\.mjs$/i).map((f) => path.normalize(f)))].filter((f) => {
    const [vecino, marca] = /motor\.mjs$/i.test(f) ? ['comun.mjs', 'datos-motor'] : ['whatsapp-comun.mjs', 'datosDeConexion'];
    try { return !fs.readFileSync(path.join(path.dirname(f), vecino), 'utf8').includes(marca); } catch { return false; }
  });
  const avisarDeAntes = (quien, texto) => { for (const f of deAntes(texto)) aviso(`${quien} enciende ${f}, que es de una versión anterior y no conoce las carpetas nuevas: si se enciende así después de mudar, vuelve a crear la carpeta de antes, vacía, y trabaja ahí sin lo guardado. Antes de volver a encender, hay que corregirlo a mano para que encienda la versión de ahora`); };
  for (const t of deAqui) avisarDeAntes(`la tarea programada «${t.nombre}»`, t.campos.join('\n'));
  for (const { archivo, dentro } of archivos.values()) {
    const texto = textoDe(archivo) || '', lineas = texto.split(/\r?\n/), partes = [];
    avisarDeAntes(archivo, texto);
    if (dentro) partes.push(`está dentro de la carpeta ${hay(dentro.antes) ? 'que se muda' : 'mudada'}: lo que lo llame por ${path.join(dentro.antes, path.basename(archivo))}, sea una tarea programada o un acceso directo, ${hay(dentro.antes) ? 'dejará de encontrarlo' : 'ya no lo encuentra'}`);
    for (const m of vale) {
      const donde = lineas.map((l, i) => (nombra(l, m.antes) ? i + 1 : 0)).filter(Boolean);
      if (donde.length) partes.push(`nombra ${m.antes}, ${cuando(m)}, en ${donde.length === 1 ? 'la línea ' + donde[0] : 'las líneas ' + juntar(donde.slice(0, 12).map(String))}: hay que cambiarla a mano por ${m.ahora}`);
    }
    if (partes.length) aviso(`${archivo} es un archivo de arranque. ${partes.map((p) => p[0].toUpperCase() + p.slice(1)).join('. ')}. No hay una orden que lo vuelva a crear: se escribió a mano`);
  }
}

// ---------- la orden ----------
function carpetas() {
  const inst = instalacion(opcion('instalacion'));
  if (!inst) fallar('córrelo desde la carpeta de la instalación, la que tiene khala.json, o desde la de un agente.');
  const lista = mudanzas(inst.raiz);
  for (const m of lista) m.caso = situacion(m);
  const porHacer = lista.filter((m) => ['mudar', 'reemplazar', 'cascara'].includes(m.caso));
  const tareas = tareasProgramadas();
  informe.push(`Instalación: ${inst.raiz}${simular ? ' · simulación: no se cambia nada' : ''}`);

  // Antes de mover nada: que nadie esté escribiendo en esas carpetas.
  let quieto = true;
  if (porHacer.length) {
    const corren = encendidos(inst, lista);
    if (!corren) { quieto = false; falta('no se pudo consultar la lista de procesos de Windows, y sin ella no se sabe si el motor o el lector de WhatsApp están encendidos. No se movió nada'); }
    else if (corren.length) {
      quieto = false;
      // Las tareas programadas que nombran esta instalación: alguna es la que los vuelve a encender sola.
      const deAqui = (tareas || []).filter((t) => t.campos.some((c) => nombra(c, inst.raiz))).map((t) => t.nombre);
      const antesDeApagar = deAqui.length ? `primero deshabilita la tarea programada que lo vuelve a encender sola (${juntar(deAqui.map((n) => `schtasks /change /tn "${n}" /disable`))}) y después ` : '';
      const siHayTarea = deAqui.length ? '' : ' Si una tarea programada lo enciende sola, deshabilítala antes';
      for (const p of new Set(corren.map((c) => c.cual))) {
        const suyos = corren.filter((c) => c.cual === p), pids = suyos.filter((c) => c.pid).map((c) => c.pid);
        const como = pids.length ? `Para apagarlo, en PowerShell: ${antesDeApagar}Stop-Process -Id ${pids.join(', ')}.${siHayTarea}` : 'Si lo acabas de apagar, espera dos minutos y vuelve a correr esta orden. Si no, algo lo tiene encendido: puede ser otro usuario de Windows';
        falta(`${p} está encendido (${suyos.map((c) => c.detalle).join('; ')}). Encendido, vuelve a crear la carpeta de antes y lo guardado queda partido en dos. ${como}`);
      }
      // Apagar el motor a media corrida corta el trabajo de un agente: mejor esperar a que termine.
      const motor = lista[0];
      const candados = [motor.antes, motor.ahora].flatMap((d) => { try { return fs.readdirSync(path.join(d, 'candados')).filter((f) => f.endsWith('.json')).map((f) => f.slice(0, -5)); } catch { return []; } });
      if (candados.length && corren.some((c) => c.cual === motor.programa.cual && c.pid)) aviso(`el motor tiene ${candados.length === 1 ? 'una corrida' : candados.length + ' corridas'} en marcha (${juntar(candados)}). Conviene esperar a que termine${candados.length === 1 ? '' : 'n'} antes de apagarlo`);
    }
  }

  process.chdir(inst.raiz); // desde dentro de una carpeta, Windows no deja cambiarle el nombre
  for (const m of lista) {
    if (m.caso === 'nada') { bien(`${m.que}: no hay nada que mudar. No existe ${m.antes} ni ${m.ahora}: nace con el nombre nuevo`); continue; }
    if (m.caso === 'mudada') { bien(`${m.que}: ya estaba mudado, en ${m.ahora}`); continue; }
    if (m.caso === 'rara') { falta(`${m.que}: ${m.antes} no es una carpeta corriente, es un archivo o un enlace. No se toca: que lo vea una persona`); continue; }
    if (m.caso === 'choque') { falta(`${m.que}: existen las dos carpetas y las dos tienen archivos, ${m.antes} y ${m.ahora}. No se mezclan ni se mueve nada de ninguna. Los programas usan la nueva. Una persona tiene que ver qué vale de cada una y juntarlo a mano; cuando quede una sola, se corre esta orden otra vez`); continue; }
    const paso = m.caso === 'cascara' ? `quitar ${m.antes}, que quedó sin ningún archivo: lo guardado ya está en ${m.ahora}` : m.caso === 'reemplazar' ? `quitar ${m.ahora}, que no tiene ningún archivo, y cambiarle el nombre a ${m.antes}: pasa a ser ${m.ahora}` : `cambiarle el nombre a ${m.antes}: pasa a ser ${m.ahora}`;
    if (!quieto) { aviso(`${m.que}: no se movió. Queda por hacer: ${paso}`); continue; }
    if (!haria(paso)) continue;
    const madre = path.dirname(m.ahora), creoMadre = !hay(madre);
    try {
      if (m.caso === 'cascara') { quitarVacia(m.antes); bien(`${m.que}: ya estaba mudado, en ${m.ahora}. Se quitó ${m.antes}, que había quedado sin ningún archivo`); continue; }
      if (m.caso === 'reemplazar') quitarVacia(m.ahora);
      fs.mkdirSync(madre, { recursive: true });
      fs.renameSync(m.antes, m.ahora);
      if (hay(m.antes) || !igual(m.leida(), m.ahora)) throw new Error('el nombre cambió, pero los programas no la leen en la carpeta nueva');
      bien(`${m.que}: ${m.antes} pasó a ser ${m.ahora}${m.caso === 'reemplazar' ? ', en lugar de la que estaba vacía' : ''}. Los programas ya lo leen ahí`);
      m.hecha = true;
    } catch (e) {
      if (creoMadre && !hay(m.ahora)) { try { fs.rmdirSync(madre); } catch { /* tiene algo: se queda */ } }
      falta(`${m.que}: no se pudo ${m.caso === 'cascara' ? 'quitar' : 'cambiar el nombre de'} ${m.antes} (${e.code || e.message}). Suele ser que un programa o una ventana la tiene abierta. ${esCarpeta(m.antes) ? 'Quedó donde estaba, entera' : 'Revísala a mano'}`);
    }
  }

  avisarDeLoQueApunta(inst, lista, tareas);

  const hechas = lista.filter((m) => m.hecha).length;
  if (simular) informe.push('', 'Simulación: no se cambió nada.');
  else if (hechas) informe.push('', `${hechas === 1 ? 'Se mudó 1 carpeta' : 'Se mudaron ' + hechas + ' carpetas'}. Falta, a mano: corregir lo que dicen los avisos y volver a encender el motor y el lector de WhatsApp con su tarea programada, no desde una sesión.`);
}

// ---------- la orden «configuracion» ----------
// Git nunca le pide la contraseña a nadie: si no puede leer con la sesión que ya hay, falla y se dice.
const git = (a, cwd) => { const r = spawnSync('git', a, { cwd, encoding: 'utf8', windowsHide: true, timeout: 300000, env: { ...process.env, GIT_TERMINAL_PROMPT: '0', GCM_INTERACTIVE: 'never' } }); return { ok: r.status === 0, salida: (r.stdout || '').trim(), error: (r.stderr || '').trim() }; };
const ultima = (t) => String(t || '').trim().split(/\r?\n/).pop();
const borrar = (p) => { try { fs.rmSync(p, { recursive: true, force: true, maxRetries: 3 }); } catch { /* en uso */ } return !hay(p); };
// Dos direcciones del mismo repositorio se escriben con o sin «.git», y con barras hacia los dos lados.
const direccionLlana = (u) => String(u).trim().replace(/\\/g, '/').replace(/\/+$/, '').replace(/\.git$/i, '').toLowerCase();
// Para comparar dos valores sin que importe el orden en que vienen sus claves.
const ordenado = (v) => (Array.isArray(v) ? v.map(ordenado) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, ordenado(v[k])])) : v);
const igualValor = (a, b) => JSON.stringify(ordenado(a)) === JSON.stringify(ordenado(b));
const esObjeto = (j) => !!j && typeof j === 'object' && !Array.isArray(j);
// Lo que es de una sola computadora y no va en la configuración de la empresa.
const PROPIAS = ['servidor', 'llaves'];
const entreComillas = (l) => juntar(l.map((k) => '«' + k + '»'));

// El repositorio de instalación de la empresa en GitHub: «instalacion» y, antes, «<sistema>-instalacion». Las
// pruebas ponen en KHALA_GITHUB una carpeta del disco con repositorios de mentira.
const esOrganizacion = (org) => typeof org === 'string' && /^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(org);
const direccionesDe = (sistema, org) => { const base = (process.env.KHALA_GITHUB || 'https://github.com').replace(/[\\/]+$/, ''); return ['instalacion', `${sistema}-instalacion`].map((repo) => `${base}/${org}/${repo}.git`); };
// El primero de esos que se puede leer, o '' con el porqué de cada uno. Solo pregunta: no baja nada.
function elQueSeLee(candidatos) {
  const fallos = [];
  for (const c of candidatos) { const r = git(['ls-remote', '--quiet', c, 'HEAD']); if (r.ok) return { direccion: c, fallos }; fallos.push(`${c} (${ultima(r.error) || 'sin respuesta'})`); }
  return { direccion: '', fallos };
}

// ---------- la orden «repositorio» ----------
// La primera línea del README que escribe esta orden. Por ella lo reconoce la próxima vez: uno que no la
// tenga lo escribió otra persona u otro programa, y no se toca.
const MARCA_LEEME = '<!-- Escrito por «mudar.mjs repositorio» de Khala. No se edita a mano: la orden lo vuelve a escribir. -->';
const leemeDe = (sistema, org) => [
  MARCA_LEEME,
  `# Configuración de ${sistema}`,
  '',
  `Este repositorio guarda la configuración de ${sistema} para Khala, el sistema de agentes de la empresa. Es la`,
  'misma en todas las computadoras: cada una tiene una copia en su carpeta `khala\\instalacion`.',
  '',
  '## Qué hay',
  '',
  'El archivo `khala.json` dice:',
  '',
  `- el nombre del sistema: \`${sistema}\`;`,
  `- la organización de GitHub de la empresa: \`${org}\`;`,
  '- la versión de Khala que la empresa aprobó, con su huella, en el bloque `khala`;',
  '- lo demás que vale para toda la empresa.',
  '',
  'No guarda nada que sea de una sola computadora, ni ninguna llave.',
  '',
  '## No se edita a mano',
  '',
  '- La configuración se sube desde el servidor, con `node mudar.mjs repositorio`.',
  '- La versión de Khala la aprueba gobernanza, con gerencia: `node actualizar.mjs aprobar <versión>`.',
  '',
  '## Cómo se instala una computadora nueva',
  '',
  'En PowerShell, en una sola línea. Antes, cambia `<correo>` y `<Nombre Apellido>` por los de la persona:',
  '',
  '```powershell',
  `git clone --depth 1 https://github.com/pylon-lab/pylon-khala-instalador.git "$env:TEMP\\khala-instalador"; node "$env:TEMP\\khala-instalador\\instalar.mjs" --organizacion ${org} --sistema ${sistema} --correo <correo> --nombre "<Nombre Apellido>"`,
  '```',
  '',
].join('\n');
// De lo que git dice al rechazar una subida, la línea que explica por qué.
const motivoDe = (error) => { const l = String(error || '').split(/\r?\n/).map((x) => x.trim()).filter(Boolean); return l.find((x) => /^remote:|rejected|denied|permission|403/i.test(x)) || l.pop() || 'sin respuesta'; };

function repositorio() {
  const inst = instalacion(opcion('instalacion'));
  if (!inst) fallar('córrelo desde la carpeta de la instalación o desde la de un agente, o con --instalacion.');
  informe.push(`Instalación: ${inst.raiz}${simular ? ' · simulación: no se sube nada' : ''}`);

  // 1. Solo el servidor, y su configuración tal como está escrita: sin lo de esta-computadora.json.
  if (!esServidor(inst)) return falta('esta orden se corre en el servidor, que es quien tiene la configuración de la empresa. Esta computadora no es el servidor: no se hizo nada');
  const aqui = leer(inst.archivo);
  if (!esObjeto(aqui)) fallar(`no se puede leer ${inst.archivo}.`);

  // 2. El repositorio de la empresa.
  const org = aqui.organizacion;
  if (!esOrganizacion(org)) return falta(`${inst.archivo} no dice «organizacion», la organización de GitHub de la empresa${org ? ': lo que dice no es el nombre de una organización' : ''}. Sin ella no se sabe a dónde subir la configuración. Anótala y corre esta orden otra vez. No se hizo nada`);
  const { direccion, fallos } = elQueSeLee(direccionesDe(inst.sistema, org));
  if (!direccion) return falta(`no se pudo leer el repositorio de instalación de la empresa. Se probó ${fallos.join(' y ')}. El repositorio «instalacion» lo crea gobernanza, con gerencia, en GitHub: privado, que lo lea toda la empresa y lo escriba solo gerencia. Este programa no crea repositorios. Si ya existe, revisa que «organizacion» esté bien escrita en ${inst.archivo} y que esta computadora tenga abierta la sesión de GitHub (gh auth status). No se hizo nada`);
  bien(`el repositorio de instalación de la empresa es ${direccion}`);

  // 3. Una copia de paso, fuera de la instalación. Se borra siempre, pase lo que pase.
  const paso = fs.mkdtempSync(path.join(os.tmpdir(), 'khala-repositorio-'));
  try { subirConfiguracion(inst, aqui, org, direccion, path.join(paso, 'instalacion')); }
  finally { if (!borrar(paso)) aviso(`no se pudo borrar la carpeta de paso ${paso}: bórrala a mano`); }
}

function subirConfiguracion(inst, aqui, org, direccion, copia) {
  const bajada = git(['clone', '--quiet', '--depth', '1', direccion, copia]);
  if (!bajada.ok) return falta(`no se pudo bajar ${direccion}: ${ultima(bajada.error)}. No se hizo nada`);
  const archivo = path.join(copia, 'khala.json'), tenia = hay(archivo), delRepo = tenia ? leer(archivo) : {};
  if (!esObjeto(delRepo)) return falta(`el khala.json de ${direccion} no se puede leer. No se pisa: revísalo a mano. No se subió nada`);
  if (delRepo.sistema !== undefined && delRepo.sistema !== inst.sistema) return falta(`el khala.json de ${direccion} dice el sistema «${String(delRepo.sistema)}» y este servidor es «${inst.sistema}»: no es el repositorio de esta empresa, o está mal escrito. No se subió nada`);

  // El khala.json que debe quedar: el de este servidor sin lo que es de una sola computadora. El bloque «khala»
  // lo escribe «actualizar.mjs aprobar»: si el repositorio lo trae, vale el del repositorio.
  const nuevo = Object.fromEntries(Object.entries(aqui).filter(([k]) => !PROPIAS.includes(k)));
  if (delRepo.khala !== undefined) {
    if (nuevo.khala === undefined) bien('se conserva la versión de Khala aprobada que ya trae el repositorio, en «khala»: esa parte la escribe actualizar.mjs aprobar');
    else if (!igualValor(nuevo.khala, delRepo.khala)) aviso('«khala», la versión aprobada, dice una cosa en el repositorio y otra en esta computadora. Se conserva la del repositorio: esa parte la escribe actualizar.mjs aprobar, y esta computadora la recibe con actualizar.mjs bajar');
    nuevo.khala = delRepo.khala;
  }
  const agrega = Object.keys(nuevo).filter((k) => !(k in delRepo)), cambia = Object.keys(nuevo).filter((k) => k in delRepo && !igualValor(nuevo[k], delRepo[k])), quita = Object.keys(delRepo).filter((k) => !(k in nuevo));
  const cambiaConfig = agrega.length + cambia.length + quita.length > 0;

  // El README: solo si no hay uno o si el que hay lo escribió esta orden. Con paquetes\ dentro, no se toca.
  const conPaquetes = esCarpeta(path.join(copia, 'paquetes')), nombreLeeme = fs.readdirSync(copia).find((f) => f.toLowerCase() === 'readme.md');
  const leemeDeAntes = nombreLeeme ? fs.readFileSync(path.join(copia, nombreLeeme), 'utf8') : null, leeme = leemeDe(inst.sistema, org);
  const propio = leemeDeAntes !== null && leemeDeAntes.replace(/^﻿/, '').startsWith(MARCA_LEEME), sinRetornos = (t) => t.replace(/^﻿/, '').replace(/\r/g, '');
  const cambiaLeeme = !conPaquetes && (leemeDeAntes === null || (propio && sinRetornos(leemeDeAntes) !== sinRetornos(leeme)));
  if (conPaquetes) aviso(`${direccion} trae la carpeta paquetes\\, la forma de antes: su README.md lo escribe publicar.mjs y aquí no se toca`);
  else if (leemeDeAntes !== null && !propio) aviso(`${direccion} ya tiene un README.md que no escribió esta orden: no se toca`);

  // Lo que sigue, en cualquier caso. En una computadora que ya tiene la forma nueva, la copia se pone al día sola.
  const loQueSigue = () => aviso(`el paso siguiente es mudar.mjs configuracion, en el servidor y en cada computadora${igual(inst.archivo, path.join(inst.raiz, 'khala', 'instalacion', 'khala.json')) ? '. Esta ya tiene la forma nueva: su copia recibe lo subido con actualizar.mjs bajar' : ''}`);

  // 4. ¿Ya estaba?
  if (!cambiaConfig && !cambiaLeeme) { bien('el repositorio ya tenía esta configuración: no hay nada que subir'); return loQueSigue(); }
  const partes = [];
  if (cambiaConfig) partes.push(tenia
    ? 'khala.json: ' + [agrega.length ? `${agrega.length === 1 ? 'se agrega' : 'se agregan'} ${entreComillas(agrega)}` : '', cambia.length ? `${cambia.length === 1 ? 'cambia' : 'cambian'} ${entreComillas(cambia)}` : '', quita.length ? `${quita.length === 1 ? 'se quita' : 'se quitan'} ${entreComillas(quita)}` : ''].filter(Boolean).join('; ')
    : `khala.json, que el repositorio no tenía, con ${entreComillas(Object.keys(nuevo))}`);
  if (cambiaLeeme) partes.push(leemeDeAntes === null ? 'README.md, que no había' : 'README.md, que escribió esta misma orden y quedó atrasado');
  const que = partes.join('. Y ');
  if (!haria(`subir a ${direccion} ${que}`)) return loQueSigue();

  if (cambiaConfig) fs.writeFileSync(archivo, JSON.stringify(nuevo, null, 2) + '\n');
  if (cambiaLeeme) fs.writeFileSync(path.join(copia, nombreLeeme || 'README.md'), leeme);
  // Firma como firman los agentes del servidor, si git no tiene una firma para todo el usuario.
  const agentes = path.join(inst.raiz, 'agentes'), vecino = (esCarpeta(agentes) ? fs.readdirSync(agentes) : []).map((a) => path.join(agentes, a)).find((d) => hay(path.join(d, '.git')));
  const firma = ['user.name', 'user.email'].flatMap((k) => { const v = git(['config', k], copia).salida || (vecino ? git(['config', k], vecino).salida : ''); return v ? ['-c', `${k}=${v}`] : []; });
  const tocados = [cambiaConfig ? 'khala.json' : '', cambiaLeeme ? nombreLeeme || 'README.md' : ''].filter(Boolean);
  let guardado = git(['add', '--', ...tocados], copia);
  if (guardado.ok) guardado = git([...firma, 'commit', '--quiet', '-m', `Configuración de ${inst.sistema}, desde el servidor`], copia);
  if (!guardado.ok) return falta(`no se pudo guardar el cambio antes de subirlo: ${ultima(guardado.error || guardado.salida)}. No se subió nada, y en esta computadora no quedó nada a medias`);
  const subida = git(['push', '--quiet', 'origin', 'HEAD'], copia);
  if (!subida.ok) return falta(`no se pudo subir a ${direccion}: ${motivoDe(subida.error)}. Suele ser que esta computadora no tiene permiso de escribir en ese repositorio, que escribe solo gerencia. No se subió nada, y en esta computadora no quedó nada a medias`);
  bien(`subido a ${direccion} ${que}`);
  loQueSigue();
}

function configuracion() {
  const inst = instalacion(opcion('instalacion'));
  if (!inst) fallar('córrelo desde la carpeta de la instalación o desde la de un agente, o con --instalacion.');
  const raiz = inst.raiz, KHALA = path.join(raiz, 'khala'), COPIA = path.join(KHALA, 'instalacion'), NUEVO = path.join(COPIA, 'khala.json');
  const PROPIA = path.join(KHALA, 'esta-computadora.json'), SUELTO = path.join(raiz, 'khala.json'), PASO = path.join(KHALA, '.bajando-instalacion');
  informe.push(`Instalación: ${raiz}${simular ? ' · simulación: no se cambia nada' : ''}`);

  // 1. ¿Ya tiene la forma nueva?
  if (igual(inst.archivo, NUEVO)) {
    bien(`la configuración ya tiene la forma nueva: es ${NUEVO}`);
    if (hay(SUELTO)) aviso(`quedó además un ${SUELTO} suelto. Ningún programa lo lee ya: vale el de la carpeta khala`);
    return;
  }
  const antes = leer(inst.archivo), eraServidor = esServidor(inst);
  if (!esObjeto(antes)) fallar(`no se puede leer ${inst.archivo}.`);

  // 2. El repositorio de la empresa.
  const org = antes.organizacion;
  if (!esOrganizacion(org)) return falta(`${inst.archivo} no dice «organizacion», la organización de GitHub de la empresa${org ? ': lo que dice no es el nombre de una organización' : ''}. Sin ella no se sabe de dónde bajar la configuración. Anótala y corre esta orden otra vez. No se cambió nada`);
  let candidatos = direccionesDe(inst.sistema, org);
  // Si khala\instalacion ya existe, solo vale que sea una copia de uno de esos dos, o una carpeta vacía.
  let yaEsCopia = false;
  if (hay(COPIA) && !(esCarpeta(COPIA) && !fs.readdirSync(COPIA).length)) {
    const origen = hay(path.join(COPIA, '.git')) ? git(['config', '--get', 'remote.origin.url'], COPIA).salida : '';
    const suyo = origen && candidatos.find((c) => direccionLlana(c) === direccionLlana(origen));
    if (!suyo) return falta(`${COPIA} ya existe y no es una copia del repositorio de instalación de la empresa${origen ? `: es una copia de ${origen}` : ''}. No se toca. Revísala, quítala a mano si no hace falta y corre esta orden otra vez. No se cambió nada`);
    candidatos = [suyo]; yaEsCopia = true;
  }
  const { direccion, fallos } = elQueSeLee(candidatos);
  if (!direccion) return falta(`no se pudo leer el repositorio de instalación de la empresa. Se probó ${fallos.join(' y ')}. Revisa que «organizacion» esté bien escrita en ${inst.archivo}, que el repositorio exista y que esta computadora tenga abierta la sesión de GitHub con permiso de leerlo (gh auth status). No se cambió nada`);
  bien(`el repositorio de instalación de la empresa es ${direccion}`);

  // Lo que ya haya en esta-computadora.json se conserva: si no se puede leer, mejor no seguir.
  const propiaDeAntes = hay(PROPIA) ? fs.readFileSync(PROPIA, 'utf8') : null;
  let propia = {};
  if (propiaDeAntes !== null) { try { propia = JSON.parse(propiaDeAntes); } catch { propia = null; } if (!esObjeto(propia)) return falta(`${PROPIA} ya existe y no se puede leer. Revísalo a mano y corre esta orden otra vez. No se cambió nada`); }

  // Los avisos del final valen igual al simular: no cambian nada.
  const avisosDelFinal = (aprobada) => {
    if (eraServidor) aviso('los programas que estén encendidos (motor, panel, lectores) leyeron la configuración al arrancar: siguen bien, y la toman del lugar nuevo cuando se reinicien');
    aviso(`Claude sigue cargando los paquetes de donde los cargaba. Para que los cargue desde la carpeta khala falta ${aprobada ? `bajar y usar Khala ${aprobada}, que la empresa ya aprobó: actualizar.mjs bajar y actualizar.mjs usar` : 'que gobernanza apruebe una versión (actualizar.mjs aprobar <versión>) y correr después actualizar.mjs bajar y actualizar.mjs usar'}`);
    if (esCarpeta(path.join(raiz, 'instalacion'))) aviso(`${path.join(raiz, 'instalacion')}, la copia de antes con los paquetes dentro, se queda donde está: de ahí pueden estar arrancando el motor y los lectores`);
  };

  if (simular) {
    haria(yaEsCopia ? `traer los cambios de ${direccion} a ${COPIA}, que ya es una copia suya` : `bajar ${direccion} a ${COPIA}`);
    haria(`comprobar que su khala.json dice el sistema «${inst.sistema}», como el de antes; si no, deshacer lo bajado`);
    const suyas = PROPIAS.filter((k) => (k === 'servidor' ? antes.servidor !== undefined : !!antes.llaves));
    if (suyas.length) haria(`anotar en ${PROPIA} lo propio de esta computadora: ${juntar(suyas.map((k) => '«' + k + '»'))}`);
    haria(`retirar ${SUELTO} sin borrarlo: pasa a ${path.join(KHALA, 'khala-de-antes.json')}`);
    haria('avisar, por su nombre, de cada clave en que el khala.json de antes diga otra cosa que el del repositorio');
    avisosDelFinal(null);
    informe.push('', 'Simulación: no se cambió nada.');
    return;
  }

  // Cada paso deja anotado cómo se deshace. Si algo falla, se deshacen de atrás hacia adelante.
  const deshacer = [], hechos = [];
  const volver = () => { let todo = true; for (const paso of deshacer.reverse()) { try { if (paso() === false) todo = false; } catch { todo = false; } } return todo ? 'Se dejó todo como estaba' : `No se pudo dejar todo como estaba: revisa ${KHALA} a mano`; };

  // 3. Bajar, sin ponerlo todavía en su sitio, y mirar su khala.json.
  let bajado = null, ponerEnSuSitio;
  if (yaEsCopia) {
    const f = git(['fetch', '--quiet', 'origin'], COPIA);
    if (!f.ok) return falta(`no se pudieron traer los cambios de ${direccion}: ${ultima(f.error)}. No se cambió nada`);
    const t = git(['show', 'FETCH_HEAD:khala.json'], COPIA), cabeza = git(['rev-parse', '--verify', '--quiet', 'HEAD'], COPIA).salida;
    if (t.ok) { try { bajado = JSON.parse(t.salida); } catch { /* se dice abajo */ } }
    ponerEnSuSitio = () => {
      const m = git(['merge', '--quiet', '--ff-only', 'FETCH_HEAD'], COPIA);
      if (!m.ok) throw new Error(`${COPIA} tiene cambios propios y no se le pueden sumar los del repositorio: ${ultima(m.error)}`);
      deshacer.push(() => !!cabeza && git(['reset', '--quiet', '--keep', cabeza], COPIA).ok);
      hechos.push(`la copia que ya había en ${COPIA} quedó al día con ${direccion}`);
    };
  } else {
    if (!borrar(PASO)) return falta(`no se pudo limpiar ${PASO}, que quedó de una corrida anterior. No se cambió nada`);
    if (!hay(KHALA)) { fs.mkdirSync(KHALA); deshacer.push(() => fs.rmdirSync(KHALA)); }
    deshacer.push(() => borrar(PASO));
    const r = git(['clone', '--quiet', direccion, PASO]);
    if (!r.ok) return falta(`no se pudo bajar ${direccion}: ${ultima(r.error)}. ${volver()}`);
    bajado = leer(path.join(PASO, 'khala.json'));
    ponerEnSuSitio = () => {
      if (hay(COPIA)) fs.rmdirSync(COPIA); // estaba vacía
      fs.renameSync(PASO, COPIA);
      deshacer.push(() => borrar(COPIA));
      hechos.push(`${direccion} quedó bajado en ${COPIA}`);
    };
  }
  if (!esObjeto(bajado)) return falta(`${direccion} no trae un khala.json que se pueda leer. Gobernanza tiene que subirlo ahí primero: la configuración de la empresa, sin lo que es de una sola computadora («servidor», «llaves»). ${volver()}`);
  if (bajado.sistema !== antes.sistema) return falta(`el khala.json de ${direccion} dice el sistema «${String(bajado.sistema)}» y esta instalación es «${antes.sistema}»: no es el repositorio de esta empresa, o está mal escrito. ${volver()}`);

  // 4. Lo propio de esta computadora, antes de que la copia entre en uso. Si el del repositorio trae por error
  //    «servidor» o «llaves», aquí queda escrito lo que valía en esta computadora, para que nada cambie.
  const suyas = {};
  if (antes.servidor !== undefined || bajado.servidor !== undefined) suyas.servidor = antes.servidor !== undefined ? antes.servidor : false;
  if (antes.llaves || bajado.llaves) suyas.llaves = antes.llaves || 'llaves';
  const deMas = PROPIAS.filter((k) => bajado[k] !== undefined);
  try {
    if (Object.keys(suyas).some((k) => !igualValor(propia[k], suyas[k]))) {
      fs.writeFileSync(PROPIA, JSON.stringify({ ...propia, ...suyas }, null, 2) + '\n');
      deshacer.push(() => (propiaDeAntes === null ? fs.rmSync(PROPIA, { force: true }) : fs.writeFileSync(PROPIA, propiaDeAntes)));
      hechos.push(`lo propio de esta computadora quedó anotado en ${PROPIA}: ${juntar(Object.keys(suyas).map((k) => '«' + k + '»'))}`);
    }
    // 5. La copia entra en uso, y el de antes se retira sin borrarlo.
    ponerEnSuSitio();
    let guardado = path.join(KHALA, 'khala-de-antes.json');
    for (let n = 2; hay(guardado); n++) guardado = path.join(KHALA, `khala-de-antes-${n}.json`);
    fs.renameSync(SUELTO, guardado);
    deshacer.push(() => fs.renameSync(guardado, SUELTO));
    hechos.push(`el khala.json de antes se retiró sin borrarlo: está en ${guardado}`);
  } catch (e) { return falta(`no se pudo terminar la mudanza: ${e.message}. ${volver()}`); }

  // 6. ¿Los programas leen lo mismo que antes?
  let mal = '';
  try {
    const ahora = instalacion(raiz);
    mal = !ahora || !igual(ahora.raiz, raiz) ? 'la instalación ya no se encuentra en la misma carpeta'
      : !igual(ahora.archivo, NUEVO) ? `la configuración se sigue leyendo de ${ahora.archivo}`
      : ahora.sistema !== inst.sistema ? `el sistema pasó de «${inst.sistema}» a «${ahora.sistema}»`
      : esServidor(ahora) !== eraServidor ? (eraServidor ? 'esta computadora dejó de contar como el servidor' : 'esta computadora pasó a contar como el servidor')
      : !igual(ahora.llaves, inst.llaves) ? 'la carpeta de las llaves ya no es la misma' : '';
  } catch (e) { mal = e.message; }
  if (mal) return falta(`la comprobación del final no calzó: ${mal}. ${volver()}`);

  for (const h of hechos) bien(h);
  bien(`comprobado: los programas leen la configuración en ${NUEVO}. El sistema, la carpeta de las llaves y que esta computadora ${eraServidor ? 'es' : 'no es'} el servidor siguen igual`);
  // Lo que cambia para esta computadora, clave por clave. Solo el nombre: los valores pueden ser datos de la empresa.
  for (const k of Object.keys(antes).filter((x) => !PROPIAS.includes(x)).sort()) {
    if (!(k in bajado)) aviso(`«${k}»: estaba en el khala.json de esta computadora y el del repositorio no la trae. Desde ahora no vale; si hace falta, gobernanza la agrega en el repositorio`);
    else if (!igualValor(antes[k], bajado[k])) aviso(`«${k}»: en esta computadora decía otra cosa; desde ahora vale lo del repositorio`);
  }
  if (deMas.length) aviso(`el khala.json del repositorio trae ${juntar(deMas.map((k) => '«' + k + '»'))}, que es de una sola computadora. Aquí sigue valiendo lo de esta, anotado en ${PROPIA}; conviene que gobernanza lo quite del repositorio`);
  avisosDelFinal(esObjeto(bajado.khala) && bajado.khala.version ? String(bajado.khala.version) : null);
}

try {
  const ordenes = { carpetas, repositorio, configuracion };
  if (!Object.hasOwn(ordenes, orden || '')) fallar('uso: mudar.mjs carpetas [--simular]  ·  mudar.mjs repositorio [--simular]  ·  mudar.mjs configuracion [--simular]   Las tres aceptan --instalacion <carpeta>.');
  ordenes[orden]();
  if (faltas) informe.push('', `${faltas === 1 ? 'Falta 1 cosa. Se resuelve' : 'Faltan ' + faltas + ' cosas. Se resuelven'} y se vuelve a correr la misma orden: lo ya hecho no se repite.`);
  console.log(informe.join('\n'));
  if (faltas) process.exitCode = 1;
} catch (e) {
  if (informe.length) console.log(informe.join('\n'));
  console.error('mudar: ' + (e instanceof Falla ? e.message : (e && e.message) || e));
  process.exitCode = 1;
}
