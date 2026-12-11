// Lo que muestra el panel de administración, leído de los archivos de la instalación.
//
// El panel es una ventana, no otra fuente: no guarda una copia de nada. Cada dato sale de donde ya vive:
//   - el nombre del sistema y quién puede entrar, de khala.json;
//   - las personas, los equipos y los accesos, del archivo de permisos de gobernanza;
//   - cada agente, de su propia carpeta: sus instrucciones, su cerebro, sus rutinas y su bandeja;
//   - el motor, de <instalación>/datos-motor/: el estado, la bitácora y el informe de cada corrida;
//   - las conexiones, de los nombres de las llaves. El contenido de una llave no se lee nunca.
// Lo único que no sale solo es lo que una persona da por bueno: eso se anota en
// `sistema-gobernanza/datos/avance.json`, con `panel.mjs marcar`.
import fs from 'node:fs';
import path from 'node:path';
import { datosDelMotor, carpetasDeMensajes } from './comun.mjs';
import { leerMetodo, leerRutinas, proxima, cuandoEnPalabras, dia, hora, revisores, deFabrica, conexionDeFabrica } from './rutinas-comun.mjs';

export const ESTADOS = ['listo', 'por revisar', 'falta'];
// Los cuatro puntos de cada agente. «Skills» son sus skills propias: lo que hace paso a paso, siempre igual. Primero se llamaron «Funciones»; se pidió llamarlas «skills», que todos entienden.
// Se agregó el 6-dic-2026; un agente que no necesita skills propias se marca listo con esa nota.
export const PUNTOS = { instrucciones: 'Instrucciones', conexiones: 'Conexiones', rutinas: 'Rutinas', skills: 'Skills' };

const texto = (f) => { try { return fs.readFileSync(f, 'utf8'); } catch { return ''; } };
const json = (f, si = null) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return si; } };
const carpeta = (d) => { try { return fs.readdirSync(d); } catch { return []; } };
const esCarpeta = (d) => { try { return fs.statSync(d).isDirectory(); } catch { return false; } };
const lista = (s) => (s || '').split(',').map((x) => x.trim().replace(/^"|"$/g, '')).filter(Boolean);
const vive = (pid) => { try { process.kill(pid, 0); return true; } catch { return false; } };
const cuantos = (d, fin = '.md') => carpeta(d).reduce((n, f) => { const p = path.join(d, f); return n + (esCarpeta(p) ? cuantos(p, fin) : f.endsWith(fin) ? 1 : 0); }, 0);
export const cuando = (ms, ahora) => (!ms ? 'nunca' : dia(new Date(ms)) === dia(ahora) ? 'hoy ' + hora(new Date(ms)) : dia(new Date(ms)) + ' ' + hora(new Date(ms)));

// ---- el archivo de permisos ----
export function leerPermisos(archivo) {
  const t = texto(archivo).replace(/\r\n/g, '\n');
  const personas = [...t.matchAll(/^  ([^\s"#:]+@[^\s:]+):[ \t]*\n((?:    .*\n?)+)/gm)].map(([, correo, cuerpo]) => ({
    correo, corta: correo.split('@')[0].toLowerCase(), github: (cuerpo.match(/github:[ \t]*(\S+)/) || [])[1] || '', equipos: lista((cuerpo.match(/equipos:[ \t]*\[(.*?)\]/) || [])[1]),
  }));
  const reglas = [...t.matchAll(/^[ \t]+"([^"]+)":[ \t]*\{(.*)\}[ \t]*$/gm)].map(([, patron, cuerpo]) => ({
    patron, expresion: new RegExp('^' + patron.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*') + '$'),
    derechos: Object.fromEntries([...cuerpo.matchAll(/(\w+):[ \t]*\[(.*?)\]/g)].map(([, d, e]) => [d, lista(e)])),
  }));
  return { existe: Boolean(t), equipos: lista((t.match(/^equipos:[ \t]*\[(.*?)\]/m) || [])[1]), personas, reglas };
}
// Qué equipos escriben, leen o administran un agente: la suma de todas las reglas que calzan con su nombre.
export function derechosDe(permisos, agente) {
  const d = { escribe: [], lee: [], administra: [] };
  for (const r of permisos.reglas.filter((x) => x.expresion.test(agente))) for (const [k, equipos] of Object.entries(r.derechos)) if (d[k]) for (const e of equipos) if (!d[k].includes(e)) d[k].push(e);
  return d;
}

// ---- las llaves: solo sus nombres ----
// <herramienta>.<sistema>.<de quién>.llave | .secreto. «sistema» es lo que corre solo; «aplicacion», la de la empresa.
export function leerLlaves(dir, sistema) {
  return carpeta(dir).map((f) => {
    const p = f.split('.');
    if (p.length < 4 || p[1] !== sistema || !['llave', 'secreto'].includes(p[p.length - 1])) return null;
    const de = p.slice(2, -1).join('.');
    let cambio = 0; try { cambio = fs.statSync(path.join(dir, f)).mtimeMs; } catch { /* sin fecha */ }
    return { herramienta: p[0], de, clase: de === 'sistema' ? 'sistema' : de === 'aplicacion' ? 'aplicacion' : 'persona', cambio };
  }).filter(Boolean);
}

// ---- un agente ----
function cabecera(t) {
  const m = t.replace(/\r\n/g, '\n').match(/^---\n([\s\S]*?)\n---/);
  const c = {};
  for (const l of m ? m[1].split('\n') : []) { const k = l.match(/^([a-z_]+):[ \t]*(.*)$/); if (k) c[k[1]] = /^\[.*\]$/.test(k[2]) ? lista(k[2].slice(1, -1)) : k[2]; }
  return c;
}
function ultimoCambio(dir) {
  const l = texto(path.join(dir, '.git', 'logs', 'HEAD')).trim().split('\n').filter((x) => /\tcommit/.test(x)).pop();
  const m = l && l.match(/> (\d{9,}) [+-]\d{4}\t/);
  return m ? Number(m[1]) * 1000 : 0;
}
const SECCIONES = ['Quién eres', 'Para quién trabajas', 'Cómo trabajas', 'Qué no haces'];

// Un punto de la lista de comprobación. Lo que una persona marcó manda; si nadie marcó, vale lo que se ve solo.
function punto(marca, solo, evidencia) {
  const marcado = marca && ESTADOS.includes(marca.estado);
  return { estado: marcado ? marca.estado : solo, marcado: Boolean(marcado), nota: (marca && marca.nota) || '', fecha: (marca && marca.fecha) || '', quien: (marca && marca.quien) || '', evidencia };
}

function leerAgente(nombre, c) {
  const dir = path.join(c.agentes, nombre), instrucciones = texto(path.join(dir, 'AGENTS.md')).replace(/\r\n/g, '\n');
  const cerebro = cabecera(texto(path.join(dir, 'brain', 'CEREBRO.md')));
  const definicion = json(path.join(c.gobernanza, 'datos', 'agentes', nombre + '.json'));
  const secciones = SECCIONES.filter((s) => new RegExp('^## ' + s + '[ \\t]*$', 'm').test(instrucciones));
  const quien = (instrucciones.match(/^## Quién eres[ \t]*\n+([\s\S]*?)(?=\n## |$)/m) || [])[1] || '';
  const paginas = cuantos(path.join(dir, 'brain', 'paginas')), guias = cuantos(path.join(dir, 'brain', 'paginas', 'guias'));
  const paquetes = Object.entries((json(path.join(dir, '.claude', 'settings.json')) || {}).enabledPlugins || {}).filter(([, v]) => v).map(([k]) => k.split('@')[0]);
  // Su bandeja: los mensajes que le dejaron. La carpeta es `mensajes-entrada`, o `bandeja` si no se ha mudado.
  const dirBandeja = path.join(dir, 'brain', carpetasDeMensajes(path.join(dir, 'brain')).entrada);
  const bandeja = carpeta(dirBandeja).filter((f) => f.endsWith('.md'));
  // Los mensajes que quien los envió pidió atender en el momento: «prioridad: ahora» en su cabecera.
  const ahora_ = bandeja.filter((f) => { const m = /^---\r?\n([\s\S]*?)\r?\n---/.exec(texto(path.join(dirBandeja, f))); return !!m && /^prioridad:\s*ahora\s*$/m.test(m[1]); });
  const rutinas = c.rutinas.filter((r) => r.agente === nombre), activas = rutinas.filter((r) => r.situacion === 'activa').length;
  // Sus skills: cada skill propia es una carpeta en .claude/skills con su SKILL.md. Las de fábrica vienen con los paquetes.
  const skills = carpeta(path.join(dir, '.claude', 'skills')).filter((f) => fs.existsSync(path.join(dir, '.claude', 'skills', f, 'SKILL.md'))).sort();
  // Un punto lo puede marcar gobernanza, o el propio agente cuando gerencia se lo dice en su sesión. Vale lo más
  // reciente. Lo que el agente anota como «listo» solo cuenta si quien estaba delante es de gerencia; si no, se ve
  // como «por revisar», con el nombre de quien lo marcó.
  const deGobernanza = { ...((c.avance.agentes || {})[nombre] || {}) }, propias = (json(path.join(dir, 'datos', nombre === 'sistema-gobernanza' ? 'avance-agente.json' : 'avance.json')) || {}).puntos || {};
  if (propias.funciones && !propias.skills) propias.skills = propias.funciones; // el nombre anterior del punto
  if (deGobernanza.funciones && !deGobernanza.skills) deGobernanza.skills = deGobernanza.funciones;
  const esGerencia = (quien) => c.permisos.personas.some((p) => p.corta === String(quien || '').toLowerCase() && p.equipos.includes('gerencia'));
  const marcas = {};
  for (const p of Object.keys(PUNTOS)) {
    let suya = propias[p] && ESTADOS.includes(propias[p].estado) ? { ...propias[p], quien: `${propias[p].quien || 'alguien'}, en la sesión del agente` } : null;
    if (suya && suya.estado === 'listo' && !esGerencia(propias[p].quien)) suya = { ...suya, estado: 'por revisar', nota: `Lo dio por listo ${propias[p].quien || 'alguien'}, que no es de gerencia. ${suya.nota || ''}`.trim() };
    const g = deGobernanza[p];
    marcas[p] = suya && (!g || String(suya.fecha || '') >= String(g.fecha || '')) ? suya : g;
  }
  const tantas = (n, uno, varias) => `${n} ${n === 1 ? uno : varias}`;
  const lista = {
    instrucciones: punto(marcas.instrucciones, secciones.length === SECCIONES.length ? 'por revisar' : 'falta',
      `${secciones.length} de ${SECCIONES.length} secciones en sus instrucciones · ${tantas(paginas, 'página', 'páginas')} en su cerebro, ${tantas(guias, 'guía', 'guías')}`),
    conexiones: punto(marcas.conexiones, 'por revisar',
      `Paquetes: ${paquetes.join(', ') || 'ninguno'}` + ((cerebro.recibe_de || []).length ? ` · recibe de ${cerebro.recibe_de.join(', ')}` : '')),
    rutinas: punto(marcas.rutinas, activas ? 'por revisar' : 'falta',
      rutinas.length ? rutinas.map((r) => `${path.basename(r.archivo, '.json')} (${r.situacion})`).join(', ') : 'No tiene rutinas, y nadie ha dicho que no las necesite'),
    skills: punto(marcas.skills, skills.length ? 'por revisar' : 'falta',
      (skills.length ? 'Propias: ' + skills.join(', ') : 'No tiene skills propias, y nadie ha dicho que no las necesite') + ' · de fábrica, las de sus paquetes: ' + (paquetes.join(', ') || 'ninguno')),
  };
  return {
    nombre, carpeta: dir, clase: cerebro.clase || (definicion && definicion.clase) || '', encargo: (definicion && definicion.encargo) || quien.replace(/\s+/g, ' ').trim(),
    definicion: Boolean(definicion), derechos: derechosDe(c.permisos, nombre), recibe_de: cerebro.recibe_de || [], puede_leer: cerebro.puede_leer || [],
    paquetes, paginas, guias, secciones, bandeja, bandeja_ahora: ahora_, skills, rutinas: rutinas.map((r) => r.clave), ultimo_cambio: ultimoCambio(dir), lista, instrucciones,
  };
}

// ---- el motor ----
function leerMotor(c, ahora) {
  const en = (...p) => path.join(datosDelMotor(c.raiz), ...p);
  const estado = json(en('estado.json'), {}) || {}, m = estado.motor || {}, er = estado.reparto || {}, otro = json(en('motor.json'));
  const tantas = (n, uno, varias) => `${n} ${n === 1 ? uno : varias}`;
  const filas = c.rutinas.map((x) => {
    const e = (estado.rutinas || {})[x.clave] || {}, r = x.rutina || {}, corre = x.situacion === 'activa' && !e.detenida;
    const sig = corre && r.cuando ? proxima(r, e.ultima_revision, ahora) : null;
    return {
      clave: x.clave, agente: x.agente, rutina: path.basename(x.archivo, '.json'), para_que: r.para_que || '',
      cuando: r.cuando && x.situacion !== 'mal escrita' ? cuandoEnPalabras(r.cuando) : '',
      situacion: e.detenida ? 'detenida por el motor' : x.situacion, motivos: e.detenida ? [e.detenida.motivo] : x.motivos,
      ultima_revision: cuando(e.ultima_revision, ahora), ultimo: e.ultimo || '', detalle: e.detalle || '',
      hoy: e.dia === dia(ahora) ? `${tantas(e.revisiones_hoy || 0, 'revisión', 'revisiones')}, ${tantas(e.despertadas_hoy || 0, 'despertada', 'despertadas')}` : 'nada',
      proxima: sig ? cuando(sig.getTime(), ahora).replace('hoy ', '') : corre ? 'no le toca por ahora' : '—',
      ...conexion(x, e, ahora),
    };
  });
  // Los avisos entre rutinas: los que alguna rutina da o espera, y si hoy ya llegaron.
  const dados = json(en('avisos', dia(ahora) + '.json'), {}) || {}, avisos = new Map();
  const aviso = (k) => { if (!avisos.has(k)) avisos.set(k, { aviso: k, hora: dados[k] || '', dan: [], esperan: [] }); return avisos.get(k); };
  for (const f of filas) { if (f.avisa) aviso(f.avisa).dan.push(f.clave); for (const x of f.espera) for (const a of x.avisos) aviso(a).esperan.push(`${f.clave} (hasta las ${x.hasta})`); }
  for (const k of Object.keys(dados)) aviso(k);
  // Un aviso que no da ninguna rutina lo da el revisor de alguna rutina de ese agente, con una línea «AVISA:».
  for (const x of avisos.values()) if (!x.dan.length) { const de = x.aviso.split('/')[0], con = filas.filter((f) => f.agente === de && f.revisa.length); x.dan.push(con.length === 1 ? `el revisor de ${con[0].clave}` : `un revisor de ${de}`); }
  const turnos = c.rutinas.filter((x) => x.situacion === 'activa' && x.rutina.recoge_bandeja && x.rutina.despierta).map((x) => ({ agente: x.agente, rutina: x.rutina.nombre }));
  return {
    encendido: Boolean(otro && vive(otro.pid) && m.ultima_pasada && ahora - m.ultima_pasada < 5 * 60000), en_pausa: fs.existsSync(en('pausa')),
    ultima_pasada: cuando(m.ultima_pasada, ahora), quieto: m.quieto || '', aviso_mal: m.aviso_mal || '', metodo: c.metodo, filas,
    avisos: [...avisos.values()].sort((a, b) => a.aviso.localeCompare(b.aviso)), turnos,
    reparto: { ultima_ms: er.ultima || 0, ultima: cuando(er.ultima, ahora), ultimo: er.ultimo || '', falla: er.falla || '', hoy: er.dia === dia(ahora) ? er.hoy || 0 : 0 },
  };
}
// Cómo se conecta una rutina con lo demás: qué revisa, qué avisa, qué espera, si recoge la bandeja y qué hace después.
function conexion(x, e, ahora) {
  const r = x.rutina || {}, horarios = Array.isArray(r.cuando) ? r.cuando : r.cuando ? [r.cuando] : [], luego = r.luego || {};
  const revisa = revisores(r).map((rv) => { const p = String(rv.programa || ''); return deFabrica(p) ? deFabrica(p).replace(/\.mjs$/, '') + (conexionDeFabrica(p) ? ` (de la conexión ${conexionDeFabrica(p)})` : ' (de una conexión)') : path.basename(p).replace(/\.mjs$/, ''); });
  const hoy = String(e.esperando || '').split(' ');
  return {
    revisa, avisa: r.avisa ? `${x.agente}/${r.avisa}` : '', turno: r.recoge_bandeja === true,
    espera: horarios.filter((h) => h && h.espera && Array.isArray(h.espera.avisos)).map((h) => ({ a_las: h.a_las || [], avisos: h.espera.avisos, hasta: h.espera.hasta })),
    esperando: hoy[0] === dia(ahora) ? hoy.slice(1).filter(Boolean) : [],
    luego: [luego.bandejas ? 'despierta a quien le dejó mensajes' : '', (luego.agentes || []).length ? 'despierta a ' + luego.agentes.join(', ') : '', luego.informe === 'gerencia' ? 'le entrega su respuesta a gerencia' : ''].filter(Boolean),
  };
}
export function leerDia(raiz, d) {
  const f = path.join(datosDelMotor(raiz), 'bitacora', d + '.jsonl');
  const lineas = texto(f).split('\n').filter(Boolean).map((l) => { try { return JSON.parse(l); } catch { return null; } }).filter(Boolean);
  return { dia: d, lineas, informes: carpeta(path.join(datosDelMotor(raiz), 'corridas', d)).filter((x) => x.endsWith('.md')).sort() };
}
export const diasConBitacora = (raiz) => carpeta(path.join(datosDelMotor(raiz), 'bitacora')).filter((f) => /^\d{4}-\d{2}-\d{2}\.jsonl$/.test(f)).map((f) => f.slice(0, 10)).sort().reverse();
// El informe de una corrida. El nombre se comprueba: nada de salir de la carpeta de corridas.
export function leerInforme(raiz, d, archivo) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d) || !/^[A-Za-z0-9._-]+\.md$/.test(archivo) || archivo.includes('..')) return null;
  const f = path.join(datosDelMotor(raiz), 'corridas', d, archivo);
  return fs.existsSync(f) ? texto(f) : null;
}

// ---- los pasos de la instalación ----
// Pedido el 8-dic-2026: una instalación base, que se termina, y después el trabajo de a poco.
//
// La instalación base son cinco pasos, en el orden en que se hacen y con nombres que entienda quien no es
// técnico. Los cuatro primeros preparan el servidor; el quinto deja listas las dos piezas de Khala, gobernanza
// y el cerebro de empresa, con las directrices obligatorias. Cuando están los cinco, la base está completa.
//
// Después de la base, sin ser obligatorio: pulir cada agente (sus cuatro puntos y las herramientas de su
// oficio) y la computadora de cada persona. Queda a la vista para saber qué falta, pero no frena la base.
//
// Las conexiones base son de dos clases (8-dic-2026). La base del sistema la pide Khala y es igual en toda
// empresa: solo GitHub, donde se guardan los agentes. La base del negocio la elige cada empresa, porque su equipo
// trabaja ahí: por ejemplo Google, Notion y Slack. Gobernanza la marca con «base». Lo demás es de un solo agente.
// Ya no se deduce de quién tiene llave: una llave del sistema puede ser la herramienta de un solo agente.
// Slack no es de Khala: el canal por el que avisa el motor lo elige la empresa (el paso «avisos»).
const REQUISITOS = { github: 'Base del sistema, la pide Khala: ahí se guardan los agentes y se identifica a cada persona' };
const PIEZAS = ['sistema-gobernanza', 'area-empresa'];
const NOMBRES = { notion: 'Notion', slack: 'Slack', google: 'Google', fireflies: 'Fireflies', github: 'GitHub', drive: 'Google Drive' };
const PARA_QUE = { notion: 'Donde el equipo lleva sus tareas y documentos', slack: 'Por donde conversa el equipo y llegan los avisos', google: 'La cuenta con que cada persona se identifica', github: 'Donde se guardan los agentes, en privado', fireflies: 'Las grabaciones de las reuniones', drive: 'Los archivos de la empresa' };
const QUE_PUNTO = { instrucciones: 'Que cada agente sepa qué hace, para quién y qué no hace', conexiones: 'Que cada agente tenga de dónde sacar la información y dónde guardarla', rutinas: 'Que esté dicho qué hace solo cada agente, o que no hace nada solo', skills: 'Que cada agente tenga sus skills: escritas paso a paso las tareas que hace siempre igual, o dicho que no necesita' };
const paso = (clave, nombre, para_que, como, solo, detalle, avance) => {
  const m = (avance || {})[clave], marcado = Boolean(m && ESTADOS.includes(m.estado));
  return { clave, nombre, para_que, como, estado: marcado ? m.estado : solo, detalle: (marcado && m.nota) || detalle, marcado };
};
function etapas(c, f) {
  const t = c.inst.todo, id = t.identidad || {}, av = c.avance.instalacion || {}, me = c.metodo, si = (v) => (v ? 'listo' : 'falta');
  // Los programas de Khala. Con la forma de ahora son los de la versión en uso (khala\en-uso.json), en su carpeta
  // khala\versiones\<versión>\paquetes. Con la de antes, los que la empresa publicó en instalacion\paquetes. Hasta
  // la 0.3.3 se miraba siempre la carpeta de antes: en una empresa nueva este paso no quedaba listo nunca.
  const enUso = (json(path.join(c.raiz, 'khala', 'en-uso.json')) || {}).version, deLaVersion = enUso ? path.join(c.raiz, 'khala', 'versiones', enUso, 'paquetes') : '';
  const dondePaquetes = deLaVersion && carpeta(deLaVersion).length ? deLaVersion : path.join(c.raiz, 'instalacion', 'paquetes');
  const paquetes = carpeta(dondePaquetes).map((p) => json(path.join(dondePaquetes, p, '.claude-plugin', 'plugin.json'))).filter(Boolean);
  // Las conexiones de la empresa no son de Khala: se nombran aparte.
  const deLaEmpresa = dondePaquetes === deLaVersion ? carpeta(path.join(c.raiz, 'conexiones')).filter((p) => fs.existsSync(path.join(c.raiz, 'conexiones', p, '.claude-plugin', 'plugin.json'))) : [];
  // Khala lleva un solo número de versión. Una instalación anterior a la 0.2.0 trae uno por paquete: se muestran así.
  const unaSola = paquetes.length && new Set(paquetes.map((p) => p.version)).size === 1;
  const versiones = (unaSola ? `Khala ${paquetes[0].version} (${paquetes.map((p) => p.name).join(', ')})` : paquetes.map((p) => `${p.name} ${p.version}`).join(', ')) + (deLaEmpresa.length ? ` · conexiones de la empresa: ${deLaEmpresa.join(', ')}` : '');
  const aviso = me.avisos && me.avisos.slack && me.avisos.slack.conversacion ? me.avisos.slack : null;
  const llaveDeAvisos = aviso && f.llaves.some((l) => l.herramienta === 'slack' && l.de === (aviso.firma || 'sistema'));
  const entra = [id.github ? 'GitHub' : '', id.google ? `Google de la empresa (${id.google.dominio || 'cualquier cuenta'})` : ''].filter(Boolean);
  const hayFicha = fs.existsSync(path.join(c.gobernanza, 'datos', 'ficha.md'));
  const datos = [
    paso('sistema', 'Nombre del sistema', 'El nombre con que el equipo conoce a sus agentes', 'Se elige al instalar', 'listo', `Se llama «${c.inst.sistema}»`, av),
    paso('paquetes', 'Programas de Khala instalados', 'Lo que cada agente necesita para tener memoria y conectarse', 'El instalador baja la versión de Khala que aprobó la empresa y la pone en uso', paquetes.length ? 'listo' : 'por revisar', paquetes.length ? versiones : 'No encuentro en esta computadora una versión de Khala en uso', av),
    paso('ficha', 'Entrevista de la empresa', 'De ahí sale qué agentes hacen falta y quién usa cada uno', 'Gerencia responde la entrevista con el agente de gobernanza', si(hayFicha), hayFicha ? 'Respondida: está en la ficha de la empresa' : 'Todavía no se respondió', av),
  ];
  const accesos = [
    paso('organizacion', 'Lugar donde se guardan los agentes', 'Cada agente se guarda ahí, en privado y con su historia', 'Gerencia crea la organización de la empresa en GitHub', si(t.organizacion), t.organizacion ? `La organización «${t.organizacion}» en GitHub` : 'No está dicho dónde se guardan', av),
    paso('entrada', 'Cómo se identifica cada persona', 'Así se sabe quién está usando un agente', 'Se decide al instalar: GitHub siempre, y la cuenta de la empresa si la hay', si(entra.length), entra.length ? 'Con su cuenta de ' + entra.join(' y la de ') : 'No está dicho con qué se identifica una persona', av),
    paso('permisos', 'Equipos y permisos', 'Dice qué equipo puede abrir cada agente', 'Gobernanza anota a cada persona en su equipo, y gerencia aprueba cada cambio', si(c.permisos.existe), c.permisos.existe ? `${c.permisos.equipos.length} equipos, ${c.permisos.personas.length} personas y ${c.permisos.reglas.length} reglas de acceso` : 'No existe el archivo de permisos', av),
  ];
  const deConexion = (x) => ({ clave: x.clave, nombre: x.nombre, para_que: PARA_QUE[x.clave] || 'Una herramienta que usa la empresa', como: 'Gerencia autoriza la herramienta y guarda su llave en el servidor', estado: x.estado, detalle: x.nota || x.resumen, marcado: x.marcado, enlace: '/conexiones' });
  const base = [...f.conexiones.filter((x) => x.requisito), ...f.conexiones.filter((x) => x.base && !x.requisito)]
    .map((x) => ({ ...deConexion(x), para_que: REQUISITOS[x.clave] || `Base del negocio, la eligió la empresa: ${(PARA_QUE[x.clave] || 'una herramienta con la que trabaja el equipo').toLowerCase()}` })), trabajo = f.conexiones.filter((x) => !x.base);
  const rep = f.motor.reparto;
  const automatico = [
    paso('metodo', 'Reglas para lo que corre solo', 'Los límites que pone gerencia para que nada corra sin control', 'Gobernanza guarda los límites que gerencia decide', si(!me.falta), me.falta ? 'Gobernanza todavía no las tiene' : `Cada ${me.limites.cada_minimo} como mínimo, hasta ${me.limites.despertadas_por_dia} veces al día y ${me.limites.minutos_maximo} minutos por vez`, av),
    paso('motor', 'Motor encendido', 'El programa que revisa sin gastar y despierta a un agente solo cuando hay algo que hacer', 'Se enciende solo al iniciar el servidor', si(f.motor.encendido), f.motor.encendido ? `Encendido. Última pasada: ${f.motor.ultima_pasada}` : 'No está corriendo', av),
    paso('cartero', 'Reparto de mensajes entre agentes', 'Lleva el mensaje que un agente le deja a otro cuando no están en la misma computadora', 'Viene encendido con el motor; gobernanza lo puede apagar en las reglas', !me.reparto.encendido ? 'falta' : rep.falla ? 'por revisar' : rep.ultima_ms && f.motor.encendido ? 'listo' : 'por revisar',
      !me.reparto.encendido ? 'Apagado en las reglas' : rep.falla ? 'Con fallas: ' + rep.falla : rep.ultima_ms ? `El motor reparte cada ${me.reparto.cada}. Última vez: ${rep.ultima}${rep.hoy ? `. Hoy repartió ${rep.hoy}` : ''}` : 'Encendido; todavía no hizo su primera pasada', av),
    paso('bandejas', 'Los agentes atienden sus mensajes', 'Quien recibe un mensaje se despierta solo para procesarlo', 'Viene encendido con el motor; gobernanza lo puede apagar en las reglas', si(me.bandejas.encendido), me.bandejas.encendido ? `El motor mira las bandejas cada ${me.bandejas.cada}` : 'Apagado: un mensaje espera a que una persona abra al agente', av),
    paso('avisos', 'Avisos a gerencia', 'Gerencia se entera de una falla o de algo por aprobar sin venir a mirar', 'La empresa elige por dónde avisa el motor. Hoy Khala sabe avisar por Slack, con el robot de la empresa y su llave en el servidor. Si la empresa no quiere canal, las fallas se ven solo en el panel y gobernanza lo marca así', aviso ? (llaveDeAvisos ? 'listo' : 'por revisar') : 'falta', aviso ? (llaveDeAvisos ? 'Por Slack, con la llave del robot' : 'Configurados, pero falta la llave con la que se envían') : 'Todavía no está elegido por dónde avisa el motor: las fallas se ven solo en el panel', av),
  ];
  // 5. Las piezas de Khala: gobernanza y el cerebro de empresa, con sus cuatro puntos, y las directrices
  // obligatorias que todo agente carga al abrir.
  const estadoDe = (a) => (!a ? 'falta' : Object.keys(PUNTOS).some((p) => a.lista[p].estado === 'falta') ? 'falta' : Object.keys(PUNTOS).every((p) => a.lista[p].estado === 'listo') ? 'listo' : 'por revisar');
  const obligatorias = directricesObligatorias(path.join(c.agentes, 'area-empresa'));
  const nucleo = [
    ...[['sistema-gobernanza', 'Gobernanza', 'Cuida el sistema: qué agentes hay, quién entra a cada uno y qué corre solo'], ['area-empresa', 'El cerebro de empresa', 'Guarda lo que vale para toda la empresa. Todo agente carga sus directrices obligatorias al abrir']].map(([n, nombre, para_que]) => {
      const a = f.agentes.find((x) => x.nombre === n);
      return { clave: n, nombre, para_que, como: a ? 'Gerencia revisa sus cuatro puntos: instrucciones, conexiones, rutinas y skills' : 'Se crea con «agente.mjs base», desde la carpeta de la instalación', estado: estadoDe(a), detalle: a ? Object.entries(PUNTOS).map(([p, t]) => `${t}: ${a.lista[p].estado}`).join(' · ') : 'No existe todavía', marcado: false, enlace: a ? `/agentes/${n}` : '' };
    }),
    paso('directrices', 'Directrices obligatorias de la empresa', 'Las reglas que todo agente recibe al abrir y que se cumplen siempre', 'Gerencia las decide, y el cerebro de empresa las guarda marcadas como obligatorias', obligatorias.length ? 'listo' : 'por revisar', obligatorias.length ? obligatorias.join(' · ') : 'Todavía no hay ninguna', av),
  ];
  const lista = [
    { clave: 'datos', titulo: 'Datos iniciales', pregunta: '¿Cómo se llama el sistema y cómo es la empresa?', parte: 'El servidor', pasos: datos },
    { clave: 'accesos', titulo: 'Accesos', pregunta: '¿Quién puede entrar y a qué?', parte: 'El servidor', pasos: accesos },
    { clave: 'herramientas', titulo: 'Conexiones base', pregunta: '¿Tiene el sistema las herramientas que necesita para funcionar?', parte: 'El servidor', pasos: base },
    { clave: 'automatico', titulo: 'Trabajo automático', pregunta: '¿Qué hacen los agentes solos?', parte: 'El servidor', pasos: automatico },
    { clave: 'nucleo', titulo: 'Gobernanza y empresa', pregunta: '¿Están listas las dos piezas que toda empresa tiene desde el primer día?', parte: 'Las piezas de Khala', pasos: nucleo },
  ].map((x, i) => ({ ...x, numero: i + 1, listos: x.pasos.filter((p) => p.estado === 'listo').length, completa: x.pasos.length > 0 && x.pasos.every((p) => p.estado === 'listo') }));
  const actual = lista.find((x) => !x.completa);

  // Después de la base: de a poco y sin ser obligatorio. Los demás agentes, uno por uno, con las herramientas de
  // su oficio, y la computadora de cada persona.
  const resto = f.agentes.filter((a) => !PIEZAS.includes(a.nombre)), total = resto.length, cuenta = (p) => resto.filter((a) => a.lista[p].estado === 'listo').length;
  const pulir = [
    paso('sesiones', 'Cada agente a la vista en la aplicación', 'Para que quien lo necesite lo encuentre y lo abra', 'Gobernanza le abre una sesión a cada agente al crearlo', 'por revisar', 'Se comprueba a mano en la aplicación', av),
    ...Object.entries(PUNTOS).map(([p, nombre]) => ({ clave: p, nombre: `${nombre} de cada agente`, para_que: QUE_PUNTO[p], como: 'Se revisa agente por agente, cuando le toca, y gerencia da por bueno cada punto', estado: total && cuenta(p) === total ? 'listo' : cuenta(p) ? 'por revisar' : 'falta', detalle: `${cuenta(p)} de ${total} agentes`, marcado: false, enlace: `/agentes?vista=kanban&por=${p}` })),
    ...trabajo.map((x) => ({ ...deConexion(x), clave: 'herramienta-' + x.clave, para_que: PARA_QUE[x.clave] || 'Una herramienta que necesita un agente para su oficio', como: 'Gerencia la autoriza cuando el agente que la usa empieza a trabajar' })),
  ];
  const personas = f.personas.map((p) => ({ clave: p.correo, nombre: p.correo, para_que: 'Su computadora instalada, con sus accesos y sus llaves', como: 'Gobernanza se la instala a distancia', estado: p.computadora.estado, detalle: [p.github ? 'GitHub: ' + p.github : 'Sin cuenta de GitHub', p.llaves.length ? 'llaves: ' + p.llaves.join(', ') : 'sin llaves', p.computadora.nota].filter(Boolean).join(' · '), marcado: p.computadora.marcado, enlace: '/personas' }));
  const despues = [
    { clave: 'pulir', titulo: 'Pulir los agentes', pregunta: `Los ${total} agentes de la empresa, cada uno cuando le toque, con las herramientas de su oficio`, parte: 'Los agentes', pasos: pulir },
    { clave: 'personas', titulo: 'Computadoras de las personas', pregunta: '¿Tiene cada persona su computadora lista?', parte: 'Las personas', pasos: personas },
  ].map((x) => ({ ...x, listos: x.pasos.filter((p) => p.estado === 'listo').length, completa: x.pasos.length > 0 && x.pasos.every((p) => p.estado === 'listo') }));
  return { base: lista.map((x) => ({ ...x, actual: x === actual })), despues };
}

// Las directrices obligatorias vigentes del cerebro de empresa: sus títulos.
function directricesObligatorias(dir) {
  const d = path.join(dir, 'brain', 'paginas', 'directrices');
  return carpeta(d).filter((x) => x.endsWith('.md')).map((x) => texto(path.join(d, x))).map((t) => ({ c: cabecera(t), t }))
    .filter(({ c }) => c.tipo === 'directriz' && c.obligatoria === 'true' && !['superada', 'retirada'].includes(c.estado))
    .map(({ t }) => ((t.match(/^#\s+(.+)$/m) || [])[1] || '').trim()).filter(Boolean);
}

// ---- todo junto ----
export function foto(inst, ahora = new Date()) {
  const raiz = inst.raiz, agentes = path.join(raiz, 'agentes'), gobernanza = path.join(agentes, 'sistema-gobernanza');
  const metodo = leerMetodo(agentes), permisos = leerPermisos(path.join(gobernanza, 'datos', 'permisos.yaml'));
  const avance = json(path.join(gobernanza, 'datos', 'avance.json'), {}) || {};
  const c = { inst, raiz, agentes, gobernanza, metodo, permisos, avance, rutinas: leerRutinas(agentes, metodo) };
  const f = { sistema: inst.sistema, organizacion: inst.todo.organizacion || '', ahora: ahora.getTime(), hora: hora(ahora), dia: dia(ahora) };
  f.llaves = leerLlaves(inst.llaves, inst.sistema);
  f.agentes = carpeta(agentes).filter((a) => fs.existsSync(path.join(agentes, a, 'AGENTS.md'))).sort().map((a) => leerAgente(a, c));
  f.equipos = permisos.equipos;
  f.personas = permisos.personas.map((p) => {
    const suyos = new Set([...p.equipos, 'todos']), puede = (a, d) => a.derechos[d].some((e) => suyos.has(e));
    const marca = ((avance.personas || {})[p.correo] || {}).computadora;
    return {
      ...p, llaves: [...new Set(f.llaves.filter((l) => l.clase === 'persona' && l.de === p.corta).map((l) => l.herramienta))].sort(),
      escribe: f.agentes.filter((a) => puede(a, 'escribe') || puede(a, 'administra')).length, solo_lee: f.agentes.filter((a) => !puede(a, 'escribe') && !puede(a, 'administra') && puede(a, 'lee')).length,
      computadora: punto(marca, 'por revisar', ''),
    };
  });
  // Las conexiones: las que tienen alguna llave, más las que gobernanza anotó como pendientes.
  const conocidas = new Set(permisos.personas.map((p) => p.corta)), anotadas = avance.conexiones || {};
  f.conexiones = [...new Set([...Object.keys(REQUISITOS), ...f.llaves.map((l) => l.herramienta), ...Object.keys(anotadas)])].sort().map((h) => {
    const suyas = f.llaves.filter((l) => l.herramienta === h), m = anotadas[h] || {};
    const personas = [...new Set(suyas.filter((l) => l.clase === 'persona').map((l) => l.de))].sort();
    const solo = suyas.some((l) => l.clase === 'sistema'), aplicacion = suyas.some((l) => l.clase === 'aplicacion');
    let resumen = suyas.length ? [personas.length ? `${personas.length} ${personas.length === 1 ? 'persona' : 'personas'} con llave` : '', solo ? 'llave para lo que corre solo' : '', aplicacion ? 'aplicación de la empresa' : ''].filter(Boolean).join(' · ') : 'Sin ninguna llave';
    // GitHub no usa llave guardada: se ve por la organización de la empresa.
    const porOrganizacion = h === 'github' && !suyas.length;
    if (porOrganizacion) resumen = inst.todo.organizacion ? `La organización «${inst.todo.organizacion}»` : 'No está dicha la organización';
    const p = punto(m, porOrganizacion ? (inst.todo.organizacion ? 'por revisar' : 'falta') : suyas.length ? 'por revisar' : 'falta', resumen);
    return { clave: h, nombre: m.nombre || NOMBRES[h] || h, base: Boolean(REQUISITOS[h]) || m.base === true, requisito: Boolean(REQUISITOS[h]), personas, desconocidas: personas.filter((x) => !conocidas.has(x)), solo, aplicacion, cambio: Math.max(0, ...suyas.map((l) => l.cambio)), estado: p.estado, marcado: p.marcado, nota: p.nota, resumen };
  });
  f.motor = leerMotor(c, ahora);
  const e = etapas(c, f);
  f.etapas = e.base;
  f.despues = e.despues;
  f.base_completa = e.base.every((x) => x.completa);
  return f;
}

// ---- lo que una persona da por bueno ----
// Se anota en gobernanza, con la fecha y quién lo dijo. Devuelve el archivo que cambió.
export function marcar(inst, { que, cual, punto: p, estado, nota, nombre, quien, base }, hoy = dia(new Date())) {
  if (!ESTADOS.includes(estado)) throw new Error(`el estado es uno de: ${ESTADOS.join(', ')}.`);
  const archivo = path.join(inst.raiz, 'agentes', 'sistema-gobernanza', 'datos', 'avance.json');
  const a = json(archivo, null) || { formato: 1, instalacion: {}, conexiones: {}, agentes: {}, personas: {} };
  const marca = { estado, ...(nota ? { nota } : {}), fecha: hoy, ...(quien ? { quien } : {}) };
  if (que === 'agente') {
    if (p === 'funciones') p = 'skills'; // el nombre anterior del punto
    if (!PUNTOS[p]) throw new Error(`el punto es uno de: ${Object.keys(PUNTOS).join(', ')}.`);
    if (!fs.existsSync(path.join(inst.raiz, 'agentes', cual, 'AGENTS.md'))) throw new Error(`no existe el agente ${cual}.`);
    ((a.agentes ||= {})[cual] ||= {})[p] = marca;
  } else if (que === 'instalacion') (a.instalacion ||= {})[cual] = marca;
  else if (que === 'conexion') (a.conexiones ||= {})[cual] = { ...((a.conexiones || {})[cual] || {}), ...marca, ...(nombre ? { nombre } : {}), ...(base === undefined ? {} : { base }) };
  else if (que === 'persona') ((a.personas ||= {})[cual] ||= {}).computadora = marca;
  else throw new Error('se marca un agente, la instalacion, una conexion o una persona.');
  fs.mkdirSync(path.dirname(archivo), { recursive: true });
  fs.writeFileSync(archivo, JSON.stringify(a, null, 2) + '\n');
  return archivo;
}
