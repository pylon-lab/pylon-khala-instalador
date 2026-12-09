#!/usr/bin/env node
// Las rutinas de un agente: lo que hace solo, cada cierto tiempo. Se corre desde la carpeta del agente.
//
//   node rutina.mjs revisar [nombre]     dice si la rutina está bien escrita y si corre o espera aprobación
//   node rutina.mjs ver                  las rutinas de este agente
//   node rutina.mjs probar <nombre>      corre el revisor una vez, ahora, y muestra qué dice. No despierta a nadie
//   node rutina.mjs pausar <nombre>      deja de correr hasta «reanudar»
//   node rutina.mjs reanudar <nombre>
//   node rutina.mjs aprobar <agente>/<rutina> --motivo "…"     desde sistema-gobernanza
//   node rutina.mjs aprobar <rutina> --motivo "…"              desde el propio agente, solo en modo instalación
//   node rutina.mjs instalacion [encender|apagar]             el modo instalación; desde sistema-gobernanza
//
// La rutina es un archivo `rutinas/<nombre>.json` que escribe el propio agente; el formato está en
// rutinas-comun.mjs. Dentro de lo normal, la rutina queda activa y el motor la toma sola. Fuera de lo
// normal, espera a que gobernanza la apruebe.
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { carpetaDeTrabajo, instalacion, personaDeGit } from './comun.mjs';
import { leerMetodo, situar, ordenDelRevisor, revisores, proxima, cuandoEnPalabras, dia, hora } from './rutinas-comun.mjs';
import { leerPermisos } from './panel-datos.mjs';
import { sesionesDe, leerPedido } from './sesiones.mjs';

const AQUI = path.dirname(fileURLToPath(import.meta.url));
const [orden, ...resto] = process.argv.slice(2);
const fallar = (t) => { console.error('rutina: ' + t); process.exit(1); };
const opcion = (n) => { const i = resto.indexOf('--' + n); return i >= 0 ? resto[i + 1] : undefined; };

const dir = carpetaDeTrabajo();
let inst;
try { inst = instalacion(dir); } catch (e) { fallar(e.message); }
if (!inst) fallar('esta carpeta no está dentro de una instalación de Khala: falta el archivo khala.json.');
const AGENTES = path.join(inst.raiz, 'agentes'), agente = path.basename(dir);
if (path.resolve(path.dirname(dir)) !== path.resolve(AGENTES)) fallar('se corre desde la carpeta de un agente.');
const metodo = leerMetodo(AGENTES);
const archivoDe = (n) => path.join(dir, 'rutinas', n + '.json');
const propias = () => (fs.existsSync(path.join(dir, 'rutinas')) ? fs.readdirSync(path.join(dir, 'rutinas')).filter((f) => f.endsWith('.json')).sort().map((f) => situar(agente, dir, path.join(dir, 'rutinas', f), metodo)) : []);
const una = (n) => { if (!n) fallar('falta el nombre de la rutina.'); if (!fs.existsSync(archivoDe(n))) fallar(`no existe rutinas/${n}.json en ${agente}.`); return situar(agente, dir, archivoDe(n), metodo); };

// Quién está delante, si es de gerencia. Una rutina no aprueba ni cambia el modo: ni corriendo aparte, ni mientras el motor
// tiene un pedido suyo en la sesión abierta de este agente.
function gerenciaDelante() {
  if (process.env.KHALA_AGENTE) fallar('esto lo decide una persona de gerencia, no una rutina.');
  if (sesionesDe(inst.raiz, agente).some((s) => leerPedido(inst.raiz, agente, s.sesion))) fallar('el motor tiene una rutina corriendo en la sesión de este agente: espera a que termine.');
  const { persona } = personaDeGit(dir);
  if (!persona) fallar('esta carpeta no tiene un correo de git: no se sabe quién está delante.');
  const permisos = leerPermisos(path.join(AGENTES, 'sistema-gobernanza', 'datos', 'permisos.yaml'));
  if (!permisos.personas.some((p) => p.corta === persona && p.equipos.includes('gerencia'))) fallar(persona + ' no es de gerencia: esto lo decide gerencia.');
  return persona;
}
function contar(x) {
  const n = path.basename(x.archivo, '.json');
  if (x.situacion === 'mal escrita') return `${n}: MAL ESCRITA. No corre.\n` + x.motivos.map((m) => '  - ' + m).join('\n');
  const cuando = cuandoEnPalabras(x.rutina.cuando);
  if (x.situacion === 'por aprobar') return `${n}: ${metodo.instalacion ? 'ESPERA LA APROBACIÓN DE GERENCIA' : 'ESPERA LA APROBACIÓN DE GOBERNANZA'}. No corre todavía.\n  Corre ${cuando}.\n  Se sale de lo normal porque:\n` + x.motivos.map((m) => '  - ' + m).join('\n')
    + (metodo.instalacion ? `\n  La empresa está en modo instalación: la aprueba una persona de gerencia aquí mismo, en tu sesión. Dile por qué se sale de lo normal y, si está de acuerdo, corre: rutina.mjs aprobar ${n} --motivo "lo que dijo". Gobernanza queda avisada sola.`
      : `\n  Pídeselo a gobernanza con un mensaje de tipo «pedido» que diga la rutina (${x.clave}), para qué sirve y por qué hace falta. La aprueba gerencia desde sistema-gobernanza.`);
  if (x.situacion === 'pausada') return `${n}: PAUSADA. Corre ${cuando} cuando se reanude.`;
  const sig = proxima(x.rutina, undefined, new Date());
  return `${n}: ACTIVA. Corre ${cuando}.${sig ? ` La próxima vez sería el ${dia(sig)} a las ${hora(sig)}.` : ''}\n  ${metodo.falta ? 'Ojo: gobernanza todavía no tiene el método de rutinas, así que el motor no corre nada.' : !metodo.encendido ? 'Ojo: el motor está apagado en el método de gobernanza.' : !metodo.despertar ? 'Ojo: el motor está en modo «solo anota»: revisa, pero todavía no despierta a ningún agente.' : 'El motor la toma en su próxima pasada.'}\n  Avísale a gobernanza con un mensaje de tipo «aviso», para que sepa que existe.`;
}

if (orden === 'revisar') {
  const lista = resto[0] && !resto[0].startsWith('--') ? [una(resto[0])] : propias();
  console.log(lista.length ? lista.map(contar).join('\n\n') : `${agente} no tiene rutinas.`);
  if (lista.some((x) => x.situacion === 'mal escrita')) process.exitCode = 1;
} else if (orden === 'ver') {
  const lista = propias();
  if (!lista.length) console.log(`${agente} no tiene rutinas.`);
  else { console.log('| Rutina | Para qué | Cuándo | Situación |\n| --- | --- | --- | --- |'); for (const x of lista) console.log(`| ${path.basename(x.archivo, '.json')} | ${(x.rutina && x.rutina.para_que) || ''} | ${x.situacion === 'mal escrita' ? '' : cuandoEnPalabras(x.rutina.cuando)} | ${x.situacion}${x.motivos.length ? ': ' + x.motivos.join('; ') : ''} |`); }
} else if (orden === 'probar') {
  const x = una(resto[0]);
  if (x.situacion === 'mal escrita') fallar('está mal escrita:\n' + x.motivos.map((m) => '  - ' + m).join('\n'));
  const lista = revisores(x.rutina);
  if (!lista.length) fallar('esta rutina no tiene revisor: despierta al agente cada vez que le toca.');
  for (const rv of lista) {
    const { args, firma } = ordenDelRevisor(rv, agente, AQUI);
    const r = spawnSync(process.execPath, args, { cwd: dir, encoding: 'utf8', windowsHide: true, timeout: (rv.minutos || 2) * 60000, env: { ...process.env, CLAUDE_PROJECT_DIR: '', KHALA_AGENTE: firma, KHALA_RUTINA: x.clave } });
    const texto = (r.stdout || '').trim(), quien = lista.length > 1 ? `El revisor ${rv.programa} ` : 'El revisor ';
    if (r.status !== 0) { console.log(quien + 'terminó con error:\n' + ((r.stderr || '').trim() || '(sin mensaje)')); process.exitCode = 1; }
    else console.log(quien + (/^nada\b/i.test(texto.split(/\r?\n/)[0] || '') || !texto ? 'dice que no hay nada que hacer: el motor no despertaría a nadie.' : 'encontró algo: el motor despertaría al agente con esto.') + '\n\n' + (texto || '(no escribió nada)') + (lista.length > 1 ? '\n' : ''));
  }
} else if (orden === 'pausar' || orden === 'reanudar') {
  const x = una(resto[0]);
  if (x.situacion === 'mal escrita') fallar('está mal escrita: corrígela primero.');
  fs.writeFileSync(x.archivo, JSON.stringify({ ...x.rutina, estado: orden === 'pausar' ? 'pausada' : 'activa' }, null, 2) + '\n');
  console.log(orden === 'pausar' ? `${resto[0]} queda pausada. Guarda y sube para que el motor lo vea.` : `${resto[0]} vuelve a estar activa. Guarda y sube para que el motor lo vea.`);
} else if (orden === 'instalacion') {
  // El interruptor del modo instalación: lo mueve gerencia, desde gobernanza.
  if (agente !== 'sistema-gobernanza') fallar('el modo instalación se enciende y se apaga desde sistema-gobernanza.');
  if (metodo.falta) fallar('falta el método: ' + metodo.archivo);
  if (!['encender', 'apagar'].includes(resto[0])) { console.log(metodo.instalacion ? `Modo instalación: encendido desde el ${metodo.instalacion.desde || '?'}, por ${metodo.instalacion.por || '?'}.` : 'Modo instalación: apagado.'); process.exit(0); }
  const quien = gerenciaDelante();
  const j = JSON.parse(fs.readFileSync(metodo.archivo, 'utf8'));
  j.instalacion = resto[0] === 'encender' ? { encendido: true, desde: dia(new Date()), por: quien } : { encendido: false, hasta: dia(new Date()), por: quien };
  fs.writeFileSync(metodo.archivo, JSON.stringify(j, null, 2) + '\n');
  console.log(resto[0] === 'encender' ? 'Modo instalación encendido: una persona de gerencia aprueba las rutinas en la sesión de cada agente, y aquí queda el aviso. Guarda y sube.' : 'Modo instalación apagado: las rutinas que se salen de lo normal vuelven a aprobarse desde gobernanza. Guarda y sube.');
} else if (orden === 'aprobar') {
  if (metodo.falta) fallar('falta el método: ' + metodo.archivo);
  const enModo = agente !== 'sistema-gobernanza';
  if (enModo) {
    // Desde la carpeta del propio agente solo se aprueba en modo instalación, con una persona de gerencia delante.
    if (!metodo.instalacion) fallar('las rutinas se aprueban desde sistema-gobernanza. El modo instalación está apagado.');
    gerenciaDelante();
  }
  const pedido = resto[0] && !resto[0].startsWith('--') ? resto[0] : '';
  const [deQuien, nombre] = pedido.includes('/') ? pedido.split('/') : enModo ? [agente, pedido] : ['', ''], motivo = opcion('motivo');
  if (!deQuien || !nombre || !motivo) fallar(enModo ? 'uso: rutina.mjs aprobar <rutina> --motivo "lo que dijo gerencia"' : 'uso: rutina.mjs aprobar <agente>/<rutina> --motivo "por qué se aprueba"');
  if (enModo && deQuien !== agente) fallar('desde aquí solo se aprueban las rutinas de este agente.');
  const archivo = path.join(AGENTES, deQuien, 'rutinas', nombre + '.json');
  if (!fs.existsSync(archivo)) fallar('no existe ' + archivo);
  const x = situar(deQuien, path.join(AGENTES, deQuien), archivo, metodo);
  if (x.situacion === 'mal escrita') fallar('está mal escrita:\n' + x.motivos.map((m) => '  - ' + m).join('\n'));
  if (x.situacion !== 'por aprobar') { console.log(`${x.clave} no necesita aprobación: está ${x.situacion}.`); process.exit(0); }
  const { persona } = personaDeGit(dir);
  if (!persona) fallar('esta carpeta no tiene un correo de git: no se sabe quién aprueba.');
  const j = JSON.parse(fs.readFileSync(metodo.archivo, 'utf8'));
  const porQue = x.motivos.filter((m) => m !== 'cambió después de aprobarse');
  j.aprobadas = { ...(j.aprobadas || {}), [x.clave]: { huella: x.huella, por: persona, el: dia(new Date()), motivo, se_sale_por: porQue, ...(enModo ? { en: 'modo instalación, en la sesión del agente' } : {}) } };
  fs.writeFileSync(metodo.archivo, JSON.stringify(j, null, 2) + '\n');
  if (!enModo) { console.log(`Aprobada ${x.clave}, por ${persona}. Vale mientras no cambien la rutina ni su programa. Guarda y sube.`); process.exit(0); }
  // En modo instalación la aprobación se anota igual en gobernanza, que es la única lista, y gobernanza queda
  // avisada: un renglón en su registro, guardado y subido aquí mismo, para que no tenga que hacer nada.
  const gob = path.dirname(path.dirname(metodo.archivo)), registro = path.join(gob, 'datos', 'modo-instalacion.md');
  if (!fs.existsSync(registro)) fs.writeFileSync(registro, '# Lo aprobado en modo instalación\n\nMientras el modo instalación está encendido, una persona de gerencia aprueba las rutinas en la sesión de cada agente.\nAquí queda el aviso de cada una, para revisarlas todas juntas al terminar la instalación.\n\n');
  fs.appendFileSync(registro, `- ${dia(new Date())} · ${x.clave} · la aprobó ${persona} en la sesión de ${agente}. Motivo: ${motivo.replace(/\s+/g, ' ')}. Se sale de lo normal porque: ${porQue.join('; ')}.\n`);
  const git = (...a) => spawnSync('git', a, { cwd: gob, encoding: 'utf8', windowsHide: true });
  git('add', 'datos/rutinas.json', 'datos/modo-instalacion.md');
  const guardo = git('commit', '-q', '-m', `Modo instalación: ${persona} aprobó ${x.clave} en la sesión de ${agente}`).status === 0, subio = guardo && git('push', '-q').status === 0;
  console.log(`Aprobada ${x.clave}, por ${persona}, en modo instalación. Vale mientras no cambien la rutina ni su programa.\nGobernanza quedó avisada: ${subio ? 'la aprobación está guardada y subida en su repositorio.' : guardo ? 'la aprobación quedó guardada en su repositorio, pero no se pudo subir: avísale.' : 'la aprobación quedó escrita en su carpeta, pero no se pudo guardar: avísale.'}`);
} else fallar('uso: rutina.mjs revisar [nombre] | ver | probar <nombre> | pausar <nombre> | reanudar <nombre> | instalacion [encender|apagar] | aprobar <agente>/<rutina> --motivo "…"');
