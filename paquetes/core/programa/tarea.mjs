#!/usr/bin/env node
// La tarea programada de Windows que enciende, en el servidor de la empresa, lo que tiene que quedar encendido.
//
//   node tarea.mjs crear [--simular] [--encender]   escribe khala\encender.vbs y crea (o actualiza) la tarea
//                                        programada. Con --encender, además la corre en el momento
//   node tarea.mjs ver                   dice si la tarea existe, qué corre y si coincide con lo que debería
//   node tarea.mjs quitar [--simular]    quita la tarea. No borra el .vbs ni apaga lo que está encendido
//
// Corre en el servidor, desde la carpeta de la instalación o con --instalacion <carpeta>; con el arranque
// estable: node <instalación>\khala\arrancar.mjs tarea crear --instalacion <instalación>. Vale solo para una
// instalación con la forma nueva y solo en la computadora que es el servidor. Solo Windows.
//
// Qué enciende. La tarea corre un archivo, <instalación>\khala\encender.vbs, que enciende sin abrir ninguna
// ventana:
//   - el motor de rutinas y el panel, con el arranque estable (khala\arrancar.mjs), que carga la versión de Khala
//     en uso. Lo que escriben queda en datos-motor\salida.log y datos-motor\panel.log: lo escribe cada programa,
//     con «--registro», y no la orden que lo enciende. Hasta la 0.3.4 lo escribía la orden, con «>> archivo», y
//     el archivo quedaba tomado mientras el programa viviera: su reemplazo no podía arrancar;
//   - lo que cada conexión de la empresa declare. Una conexión que necesita un programa siempre encendido, como
//     un lector, trae el archivo conexiones\<nombre>\servidor.json:
//       { "encender": [ { "programa": "programa/whatsapp.mjs", "argumentos": ["encender"], "errores": "conector-errores.log" } ] }
//     Por cada entrada se corre ese programa con Node, con sus argumentos y «--instalacion <instalación>» al
//     final, y sus errores van a datos-conexiones\<nombre>\<errores>. «programa» tiene que quedar dentro de la
//     carpeta de esa conexión y los argumentos son palabras simples; la entrada que no cumple no se incluye, y
//     el informe lo dice. «argumentos» y «errores» pueden faltar.
// Cada programa cuida de no quedar duplicado: el que arranca y encuentra a otro encendido se cierra solo. Por eso
// la tarea puede correr cada diez minutos: enciende solo lo que se haya caído.
//
// La tarea se llama «<Sistema> - Motor de rutinas». Corre al iniciar sesión el usuario y cada diez minutos, como
// ese usuario y dentro de su sesión, sin contraseña guardada y sin permisos de administrador. Se crea con
// «schtasks /Create /XML», a partir de una definición completa que dice que corre con la sesión abierta del
// usuario: así Windows no pide ninguna contraseña. Nunca se usa «schtasks /Change», que la pide siempre (visto
// el 10-dic-2026). Si la tarea ya existe y corre lo que debe, no se toca.
//
// encender.vbs lo escribe «crear» y no se edita a mano: cuando una conexión cambia lo que declara, se corre
// «crear» otra vez. Va en UTF-16, que es como Windows lee bien un .vbs con tildes en una ruta.
// Las pruebas ponen en KHALA_TAREAS un programador de tareas de mentira: un .mjs que recibe lo mismo que schtasks.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { instalacion, esServidor, datosDelMotor, datosDeConexion } from './comun.mjs';
import { formaNueva, ordenDeNode } from './relevo.mjs';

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
const mostrar = (texto) => { for (const l of texto.replace(/\r/g, '').replace(/\n$/, '').split('\n')) informe.push('         | ' + l); };
const ultima = (t) => String(t || '').trim().split(/\r?\n/).pop() || '';

// ---- la instalación ----
let inst, KHALA, VBS, NOMBRE;
function situar() {
  if (process.platform !== 'win32') fallar('la tarea programada solo está hecha para Windows.');
  inst = instalacion(opcion('instalacion') || undefined);
  if (!inst) fallar('córrelo desde la carpeta de la instalación, la que tiene khala\\instalacion, o con --instalacion.');
  if (!formaNueva(inst)) fallar(`esta instalación tiene la forma de antes: su configuración está suelta en ${inst.archivo}. La tarea programada se crea solo con la forma nueva. No se hizo nada.`);
  if (!esServidor(inst)) fallar('esta computadora no es el servidor de la empresa: aquí no queda nada encendido. No se hizo nada.');
  KHALA = path.join(inst.raiz, 'khala'); VBS = path.join(KHALA, 'encender.vbs');
  NOMBRE = `${inst.sistema.charAt(0).toUpperCase()}${inst.sistema.slice(1)} - Motor de rutinas`;
}

// ---- lo que declaran las conexiones: conexiones\<nombre>\servidor.json ----
const PALABRA = /^[A-Za-z0-9_.:=,@+-]+$/, ARCHIVO = /^[A-Za-z0-9_][A-Za-z0-9_.-]*$/;
function unaEntrada(nombre, dir, e) {
  if (!e || typeof e !== 'object' || Array.isArray(e)) return { mal: 'no es un objeto con «programa»' };
  if (typeof e.programa !== 'string' || !e.programa) return { mal: 'falta «programa»' };
  // Dentro de la carpeta de la conexión: una ruta relativa, sin «..», sin letra de disco y sin barra al inicio.
  const partes = e.programa.split(/[\\/]/);
  if (path.isAbsolute(e.programa) || partes.some((p) => !ARCHIVO.test(p))) return { mal: `«programa» tiene que ser una ruta dentro de la carpeta de la conexión, como programa/lector.mjs: «${e.programa}» no lo es` };
  if (!/\.[cm]?js$/i.test(e.programa)) return { mal: `«programa» tiene que ser un programa de Node (.mjs o .js): «${e.programa}» no lo es` };
  const programa = path.join(dir, ...partes);
  if (!fs.existsSync(programa) || !fs.statSync(programa).isFile()) return { mal: `no existe el programa ${programa}` };
  // Un enlace dentro de la carpeta puede apuntar afuera: vale adónde lleva de verdad.
  const fuera = path.relative(fs.realpathSync(dir), fs.realpathSync(programa));
  if (fuera.startsWith('..') || path.isAbsolute(fuera)) return { mal: `«programa» lleva fuera de la carpeta de la conexión: «${e.programa}»` };
  const argumentos = e.argumentos === undefined ? [] : e.argumentos;
  if (!Array.isArray(argumentos) || argumentos.some((a) => typeof a !== 'string' || !PALABRA.test(a))) return { mal: '«argumentos» tiene que ser una lista de palabras simples, sin espacios, comillas ni signos de la línea de órdenes' };
  if (argumentos.includes('--instalacion')) return { mal: '«argumentos» no lleva «--instalacion»: se agrega sola' };
  if (e.errores !== undefined && (typeof e.errores !== 'string' || !ARCHIVO.test(e.errores))) return { mal: '«errores» tiene que ser el nombre de un archivo, sin carpetas' };
  return { conexion: nombre, programa, argumentos, errores: e.errores ? path.join(datosDeConexion(inst, nombre), e.errores) : null, corto: `${nombre}: ${partes.join('/')}${argumentos.length ? ' ' + argumentos.join(' ') : ''}` };
}
// Devuelve lo que hay que encender y lo que no se pudo incluir, con su porqué.
function declarado() {
  const carpeta = path.join(inst.raiz, 'conexiones'), buenas = [], malas = [];
  for (const nombre of fs.existsSync(carpeta) ? fs.readdirSync(carpeta).sort() : []) {
    const dir = path.join(carpeta, nombre), archivo = path.join(dir, 'servidor.json');
    if (!fs.existsSync(archivo)) continue;
    if (!/^[a-z0-9][a-z0-9-]*$/.test(nombre)) { malas.push(`${archivo}: el nombre de la carpeta no es el de una conexión`); continue; }
    let j;
    try { j = JSON.parse(fs.readFileSync(archivo, 'utf8').replace(/^\ufeff/, '')); } catch (e) { malas.push(`${archivo}: no se puede leer (${e.message})`); continue; }
    if (!j || !Array.isArray(j.encender)) { malas.push(`${archivo}: falta la lista «encender»`); continue; }
    j.encender.forEach((e, i) => { const r = unaEntrada(nombre, dir, e); r.mal ? malas.push(`${archivo}, entrada ${i + 1}: ${r.mal}`) : buenas.push(r); });
  }
  return { buenas, malas };
}

// ---- encender.vbs ----
// Una línea del .vbs: la orden va por «cmd /c» con la ventana oculta (el 0) y sin esperar a que termine (False).
// Dentro de un texto de VBScript las comillas se escriben dobles.
const lineaVbs = (ordenDeCmd) => `s.Run "${`cmd /d /s /c "${ordenDeCmd}"`.replace(/"/g, '""')}", 0, False`;
function textoDelVbs(buenas) {
  const arranque = path.join(KHALA, 'arrancar.mjs'), motor = datosDelMotor(inst);
  const l = [
    `' Enciende, sin abrir ninguna ventana, lo que queda encendido en el servidor de ${inst.sistema}: el motor de`,
    "' rutinas de Khala, el panel y lo que cada conexión de la empresa declara en su servidor.json.",
    `' Lo llama la tarea programada de Windows "${NOMBRE}" al iniciar sesión y cada diez minutos.`,
    "' Si un programa ya está encendido, el que arranca de nuevo se cierra solo.",
    "'",
    "' Este archivo lo escribe «tarea.mjs crear»: no se edita a mano. Si una conexión cambia lo que declara, se",
    "' corre «crear» otra vez.",
    'Set s = CreateObject("WScript.Shell")',
    `s.CurrentDirectory = "${inst.raiz}"`,
    "' El motor de rutinas y el panel, con el arranque estable: carga la versión de Khala en uso (khala\\en-uso.json).",
    lineaVbs(ordenDeNode(arranque, ['motor', 'encender', '--instalacion', inst.raiz, '--registro'])),
    lineaVbs(ordenDeNode(arranque, ['panel', 'encender', '--instalacion', inst.raiz, '--registro'])),
  ];
  for (const b of buenas) l.push(`' La conexión ${b.conexion}, por su servidor.json.`, lineaVbs(ordenDeNode(b.programa, [...b.argumentos, '--instalacion', inst.raiz], b.errores ? { errores: b.errores } : {})));
  return l.join('\r\n') + '\r\n';
}
const leerVbs = (f) => { const b = fs.readFileSync(f); return b[0] === 0xff && b[1] === 0xfe ? b.subarray(2).toString('utf16le') : b.toString('latin1'); };
// Qué enciende un .vbs, escrito por «crear» o a mano: de cada línea que corre algo, el programa y sus primeras
// palabras. Sirve para comparar el que hay con el que se escribiría, sin depender de cómo esté escrito.
function loQueEnciende(texto) {
  const lista = [];
  for (const linea of texto.split(/\r?\n/)) {
    if (/^\s*'/.test(linea) || !/\.Run\b/i.test(linea)) continue;
    const m = /(?:"([^"]+\.[cm]?js)"|([^\s"]+\.[cm]?js))(?=[\s"]|$)([^>]*)/i.exec(linea.replace(/""/g, '"'));
    if (!m) continue;
    const programa = m[1] || m[2], palabras = m[3].replace(/--instalacion\s+("[^"]*"|\S+)/, '').replace(/(^|\s)--registro(?=\s|$)/, ' ').replace(/"/g, '').trim().split(/\s+/).filter(Boolean).join(' ');
    lista.push({ clave: `${path.resolve(programa).toLowerCase()} ${palabras}`.trim(), corto: `${path.relative(inst.raiz, programa) || programa} ${palabras}`.trim() });
  }
  return lista;
}

// ---- la tarea programada ----
const SCHTASKS = path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'schtasks.exe');
const WSCRIPT = path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'wscript.exe');
function programador(a) {
  const falso = process.env.KHALA_TAREAS;
  // Sin entrada: si Windows quisiera preguntar algo, la orden falla en vez de quedarse esperando.
  const r = spawnSync(falso ? process.execPath : SCHTASKS, falso ? [falso, ...a] : a, { windowsHide: true, timeout: 60000, stdio: ['ignore', 'pipe', 'pipe'] });
  // schtasks escribe en la página de códigos de la consola: se lee byte a byte. Lo que se compara es ASCII.
  const texto = (b) => (b && b[0] === 0xff && b[1] === 0xfe ? b.subarray(2).toString('utf16le') : (b || Buffer.alloc(0)).toString('latin1'));
  return { ok: r.status === 0, salida: texto(r.stdout).trim(), error: texto(r.stderr).trim() || (r.error ? r.error.message : '') };
}
function usuario() {
  const w = spawnSync('whoami', [], { encoding: 'utf8', windowsHide: true });
  const u = w.status === 0 ? (w.stdout || '').trim() : '';
  return u || [process.env.USERDOMAIN, process.env.USERNAME || os.userInfo().username].filter(Boolean).join('\\');
}
const xml = (t) => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const deXml = (t) => String(t).replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&');
// La definición completa de la tarea. «InteractiveToken» es lo que hace que corra con la sesión abierta del
// usuario y que Windows no guarde ni pida contraseña; «LeastPrivilege», que no pida permisos de administrador.
// La hora de inicio es fija y ya pasó: la repetición de cada diez minutos cuenta desde ahí, sin fin.
function definicion(quien) {
  return `<?xml version="1.0" encoding="UTF-16"?>
<Task version="1.2" xmlns="http://schemas.microsoft.com/windows/2004/02/mit/task">
  <RegistrationInfo>
    <Description>${xml(`Enciende lo que queda encendido en el servidor de ${inst.sistema}: el motor de rutinas de Khala, el panel y lo que declaran las conexiones. La crea «tarea.mjs crear». El motor se pausa con: motor.mjs pausar`)}</Description>
  </RegistrationInfo>
  <Triggers>
    <LogonTrigger>
      <UserId>${xml(quien)}</UserId>
    </LogonTrigger>
    <TimeTrigger>
      <StartBoundary>2026-01-01T00:00:00</StartBoundary>
      <Repetition>
        <Interval>PT10M</Interval>
        <StopAtDurationEnd>false</StopAtDurationEnd>
      </Repetition>
    </TimeTrigger>
  </Triggers>
  <Principals>
    <Principal id="Author">
      <UserId>${xml(quien)}</UserId>
      <LogonType>InteractiveToken</LogonType>
      <RunLevel>LeastPrivilege</RunLevel>
    </Principal>
  </Principals>
  <Settings>
    <MultipleInstancesPolicy>IgnoreNew</MultipleInstancesPolicy>
    <DisallowStartIfOnBatteries>false</DisallowStartIfOnBatteries>
    <StopIfGoingOnBatteries>false</StopIfGoingOnBatteries>
    <StartWhenAvailable>true</StartWhenAvailable>
    <Enabled>true</Enabled>
    <ExecutionTimeLimit>PT5M</ExecutionTimeLimit>
  </Settings>
  <Actions Context="Author">
    <Exec>
      <Command>${xml(WSCRIPT)}</Command>
      <Arguments>${xml(`"${VBS}"`)}</Arguments>
    </Exec>
  </Actions>
</Task>
`.replace(/\r?\n/g, '\r\n');
}
// La tarea que hay en Windows, o null. De su definición se lee solo lo que importa para saber si corre lo que debe.
function tareaQueHay() {
  const r = programador(['/Query', '/TN', NOMBRE, '/XML']);
  if (!r.ok || !/<Task[\s>]/.test(r.salida)) return null;
  const t = r.salida, uno = (re, donde = t) => { const m = re.exec(donde); return m ? deXml(m[1].trim()) : ''; };
  const ajustes = uno(/<Settings>([\s\S]*?)<\/Settings>/), principal = uno(/<Principal[\s>]([\s\S]*?)<\/Principal>/);
  return {
    comando: uno(/<Command>([\s\S]*?)<\/Command>/), argumentos: uno(/<Arguments>([\s\S]*?)<\/Arguments>/),
    alIniciarSesion: /<LogonTrigger[\s>]/.test(t), cada: uno(/<Repetition>[\s\S]*?<Interval>([\s\S]*?)<\/Interval>/),
    sesion: uno(/<LogonType>([\s\S]*?)<\/LogonType>/, principal), habilitada: !/<Enabled>\s*false\s*<\/Enabled>/i.test(ajustes),
  };
}
// En qué no coincide la tarea que hay con la que debería haber. Una ruta con tildes llega de schtasks en la página
// de códigos de la consola: se compara sin las letras que no son ASCII.
function diferencias(t) {
  const d = [], ascii = (s) => s.replace(/[^\x20-\x7e]/g, '?').toLowerCase();
  if (path.basename(t.comando).toLowerCase() !== 'wscript.exe' || ascii(t.argumentos.replace(/^"|"$/g, '')) !== ascii(VBS)) d.push(`corre «${t.comando} ${t.argumentos}» y no wscript.exe con ${VBS}`);
  if (!t.alIniciarSesion) d.push('no corre al iniciar sesión');
  if (t.cada !== 'PT10M') d.push(t.cada ? `se repite cada ${t.cada} y no cada diez minutos (PT10M)` : 'no se repite cada diez minutos');
  if (t.sesion !== 'InteractiveToken') d.push(`no corre con la sesión abierta del usuario (${t.sesion || 'sin dato'}): así puede pedir contraseña o correr sin escritorio`);
  return d;
}
const enPalabras = (quien) => `«${NOMBRE}»: al iniciar sesión ${quien} y cada diez minutos, como ese usuario y en su sesión, sin contraseña ni permisos de administrador. Corre ${WSCRIPT} "${VBS}"`;

// ---- crear ----
function crear() {
  const { buenas, malas } = declarado();
  for (const m of malas) falta(`no se incluye en el encendido: ${m}`);
  const texto = textoDelVbs(buenas), habia = fs.existsSync(VBS) ? leerVbs(VBS) : null;
  const enciende = ['el motor', 'el panel', ...buenas.map((b) => b.corto)].join('; ');

  // 1. encender.vbs
  if (habia === texto) bien(`${VBS} ya estaba al día. Enciende: ${enciende}`);
  else {
    // Lo que el archivo anterior encendía y el nuevo no: casi siempre, una conexión que todavía no trae su servidor.json.
    if (habia !== null) { const nuevas = loQueEnciende(texto).map((x) => x.clave); for (const x of loQueEnciende(habia).filter((y) => !nuevas.includes(y.clave))) aviso(`el encender.vbs que había encendía además «${x.corto}», y el nuevo no. Si tiene que seguir encendiéndose, su conexión lo declara en servidor.json y se corre «crear» otra vez`); }
    if (haria(`${habia === null ? 'escribir' : 'reemplazar'} ${VBS}${habia === null ? '' : ', guardando el anterior como encender-anterior.vbs'}. Enciende: ${enciende}`)) {
      if (habia !== null) fs.copyFileSync(VBS, path.join(KHALA, 'encender-anterior.vbs'));
      fs.writeFileSync(VBS, '\ufeff' + texto, 'utf16le');
      bien(`${VBS} ${habia === null ? 'escrito' : 'reemplazado; el anterior quedó en encender-anterior.vbs'}. Enciende: ${enciende}`);
    } else mostrar(texto);
  }
  // Las carpetas donde cada programa deja su salida tienen que existir: si no, cmd no llega a encenderlo.
  if (!simular) for (const d of new Set([datosDelMotor(inst), ...buenas.filter((b) => b.errores).map((b) => path.dirname(b.errores))])) fs.mkdirSync(d, { recursive: true });
  if (!fs.existsSync(path.join(KHALA, 'arrancar.mjs'))) falta(`no está el arranque estable, ${path.join(KHALA, 'arrancar.mjs')}: lo pone «actualizar.mjs usar». Sin él, el motor y el panel no encienden`);

  // 2. La tarea
  const hay = tareaQueHay(), quien = usuario(), no = hay ? diferencias(hay) : [];
  if (hay && !no.length && hay.habilitada) bien(`la tarea programada «${NOMBRE}» ya existía y corre lo que debe: no se tocó`);
  else {
    for (const d of no) aviso(`la tarea «${NOMBRE}» que hay ${d}`);
    if (hay && !hay.habilitada) aviso(`la tarea «${NOMBRE}» está deshabilitada: al crearla de nuevo queda habilitada`);
    if (!quien) return falta('no se pudo saber qué usuario de Windows corre esta orden: la tarea no se creó');
    if (haria(`${hay ? 'actualizar' : 'crear'} la tarea programada ${enPalabras(quien)}`)) {
      const archivo = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'khala-tarea-')), 'tarea.xml');
      fs.writeFileSync(archivo, '\ufeff' + definicion(quien), 'utf16le');
      const r = programador(['/Create', '/TN', NOMBRE, '/XML', archivo, '/F']);
      fs.rmSync(path.dirname(archivo), { recursive: true, force: true });
      if (!r.ok) return falta(`Windows no aceptó la tarea programada: ${ultima(r.error || r.salida)}`);
      const quedo = tareaQueHay(), mal = quedo ? diferencias(quedo) : ['no aparece después de crearla'];
      mal.length ? falta(`la tarea «${NOMBRE}» se creó, pero ${mal.join('; ')}`) : bien(`tarea programada ${hay ? 'actualizada' : 'creada'}: ${enPalabras(quien)}`);
    }
  }
  if (simular || faltas) return;
  // Con --encender se corre la tarea ya: es lo que hace el instalador del servidor, para no esperar diez minutos.
  if (args.includes('--encender')) { const r = programador(['/Run', '/TN', NOMBRE]); return r.ok ? bien('la tarea se corrió ahora: enciende lo que no estaba encendido') : falta(`no se pudo correr la tarea ahora: ${ultima(r.error || r.salida)}. Corre sola al iniciar sesión y cada diez minutos`); }
  aviso(`lo que ya está encendido no se tocó. La tarea enciende lo que falte al iniciar sesión y cada diez minutos; para no esperar: schtasks /Run /TN "${NOMBRE}"`);
}

// ---- ver ----
function ver() {
  const hay = tareaQueHay();
  if (!hay) falta(`la tarea programada «${NOMBRE}» no existe: se crea con «tarea.mjs crear»`);
  else {
    const no = diferencias(hay);
    bien(`la tarea programada «${NOMBRE}» existe${hay.habilitada ? '' : ', deshabilitada'}. Corre: ${hay.comando} ${hay.argumentos}${hay.alIniciarSesion ? ' · al iniciar sesión' : ''}${hay.cada ? ` · cada ${hay.cada}` : ''}${hay.sesion ? ` · ${hay.sesion}` : ''}`);
    if (!hay.habilitada) falta('está deshabilitada: no enciende nada. Se habilita con «tarea.mjs crear»');
    no.length ? no.forEach((d) => falta(`no coincide con lo que debería: ${d}. Se corrige con «tarea.mjs crear»`)) : bien('corre lo que debe: wscript.exe con encender.vbs, al iniciar sesión y cada diez minutos, en la sesión del usuario');
  }
  const { buenas, malas } = declarado(), texto = textoDelVbs(buenas);
  for (const m of malas) falta(`una conexión declara algo que no se puede encender: ${m}`);
  if (!fs.existsSync(VBS)) return falta(`no existe ${VBS}: lo escribe «tarea.mjs crear»`);
  const habia = leerVbs(VBS);
  if (habia === texto) return bien(`${VBS} está al día. Enciende: ${['el motor', 'el panel', ...buenas.map((b) => b.corto)].join('; ')}`);
  const ahora = loQueEnciende(habia), debe = loQueEnciende(texto);
  falta(`${VBS} no es el que escribiría «crear»${/tarea\.mjs crear/.test(habia) ? '' : ' (parece escrito a mano)'}. Enciende: ${ahora.map((x) => x.corto).join('; ') || 'nada'}. Debería encender: ${debe.map((x) => x.corto).join('; ')}`);
  for (const x of ahora.filter((y) => !debe.some((z) => z.clave === y.clave))) aviso(`hoy enciende «${x.corto}», que ninguna conexión declara en su servidor.json: con «crear» dejaría de encenderse`);
}

// ---- quitar ----
function quitar() {
  if (!tareaQueHay()) return bien(`la tarea programada «${NOMBRE}» no existe: no hay nada que quitar`);
  if (!haria(`quitar la tarea programada «${NOMBRE}». ${VBS} queda donde está`)) return;
  const r = programador(['/Delete', '/TN', NOMBRE, '/F']);
  if (!r.ok) return falta(`Windows no quitó la tarea programada: ${ultima(r.error || r.salida)}`);
  bien(`tarea programada «${NOMBRE}» quitada`);
  aviso(`${VBS} no se borró, y lo que está encendido sigue encendido hasta que se apague o se reinicie la computadora. Ya nada lo vuelve a encender solo`);
}

try {
  if (!['crear', 'ver', 'quitar'].includes(orden)) fallar('uso: tarea.mjs crear [--simular] [--encender]  ·  tarea.mjs ver  ·  tarea.mjs quitar [--simular]');
  situar();
  ({ crear, ver, quitar })[orden]();
  if (informe.length) console.log(informe.join('\n'));
  if (faltas) { console.log(`\n${faltas === 1 ? 'Falta 1 cosa' : 'Faltan ' + faltas + ' cosas'}.${orden === 'ver' ? '' : ' Se resuelve y se corre la misma orden otra vez.'}`); process.exitCode = 1; }
} catch (e) {
  if (informe.length) console.log(informe.join('\n'));
  console.error('tarea: ' + (e instanceof Falla ? e.message : (e && e.message) || e));
  process.exitCode = 1;
}
