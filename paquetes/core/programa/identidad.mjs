#!/usr/bin/env node
// Comprueba que quien abre el agente sigue siendo de la empresa. Lo llaman dos eventos de Claude:
//   node identidad.mjs inicio    al abrir la sesión: comprueba y deja anotado el resultado
//   node identidad.mjs puerta    antes de cada mensaje: si la comprobación falló, el mensaje no pasa
//
// Qué comprueba, según el khala.json de la instalación:
//   { "sistema": "<sistema>", "organizacion": "<organización>",
//     "identidad": { "github": true, "google": { "cliente": "…", "dominio": "empresa.com" } } }
//   - GitHub: que la cuenta de GitHub de esta computadora siga en la organización de la empresa.
//   - Google: que la persona haya iniciado sesión con su cuenta de la empresa (google-entrar.mjs) y que
//     esa cuenta siga activa. Google deja de renovar la sesión cuando la cuenta se suspende.
// Sin la sección «identidad», no comprueba nada.
//
// Es una barrera para el uso normal, no un candado: el corte de verdad se hace en cada fuente, quitando a
// la persona de GitHub, de Google, de Notion y de Slack. Si no hay red, no bloquea: sin red tampoco hay Claude.
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { instalacion, personaDeGit, abrirLlave, esServidor, limpiar } from './comun.mjs';

const GIT = process.env.KHALA_GIT || 'git';
const GOOGLE_TOKEN = process.env.KHALA_GOOGLE_TOKEN || 'https://oauth2.googleapis.com/token';
const VIGENCIA = 12 * 60 * 60 * 1000;  // cada cuánto se vuelve a comprobar aunque todo esté bien
const REINTENTO = 2 * 60 * 1000;       // si falló, cada cuánto se vuelve a mirar por si ya se arregló

// Cada comprobación devuelve { bien: true } · { bien: false, motivo } · { bien: null, aviso } si no se pudo saber.
//
// GitHub se comprueba con git, que es lo que usan los agentes: se le pregunta por el repositorio de
// instalación de la empresa, que lee toda la empresa y nadie más. Si esta computadora ya no puede leerlo,
// la persona ya no es de la organización.
function comprobarGithub(inst) {
  const organizacion = inst.todo.organizacion;
  if (!/^[A-Za-z0-9][A-Za-z0-9-]*$/.test(organizacion || '')) return { bien: false, motivo: 'el khala.json no dice la organización de GitHub de la empresa.' };
  const repo = `https://github.com/${organizacion}/${inst.sistema}-instalacion.git`;
  const r = spawnSync(`${GIT} ls-remote --exit-code ${repo} HEAD`, { shell: true, encoding: 'utf8', windowsHide: true, timeout: 25000, env: { ...process.env, GIT_TERMINAL_PROMPT: '0', GCM_INTERACTIVE: 'never' } });
  if (r.status === 0) return { bien: true, detalle: 'GitHub' };
  const error = r.stderr || '';
  if (/could not read Username|terminal prompts disabled|Authentication failed|Invalid username or (password|token)/i.test(error)) return { bien: false, motivo: 'esta computadora no tiene una cuenta de GitHub conectada, o su sesión venció.' };
  if (/Repository not found|returned error: 40[34]/i.test(error)) return { bien: false, codigo: 'fuera', motivo: `la cuenta de GitHub de esta computadora ya no es de la organización ${organizacion}.` };
  return { bien: null, aviso: 'no se pudo consultar a GitHub.' };
}

async function comprobarGoogle(conf, inst, persona) {
  const archivo = path.join(inst.llaves, `google.${inst.sistema}.${persona}.llave`);
  const secretoEn = path.join(inst.llaves, `google.${inst.sistema}.aplicacion.llave`);
  if (!fs.existsSync(archivo)) return { bien: false, motivo: 'falta iniciar sesión con la cuenta de Google de la empresa. Pide a gerencia que lo haga contigo.' };
  const renovacion = abrirLlave(archivo), secreto = fs.existsSync(secretoEn) ? abrirLlave(secretoEn) : '';
  if (!renovacion || !secreto) return { bien: false, motivo: 'no se pudo abrir la sesión de Google guardada en esta computadora.' };
  let r, j;
  try {
    r = await fetch(GOOGLE_TOKEN, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ grant_type: 'refresh_token', refresh_token: renovacion, client_id: conf.cliente, client_secret: secreto }) });
    j = await r.json();
  } catch { return { bien: null, aviso: 'no se pudo consultar a Google.' }; }
  if (j.error === 'invalid_grant') return { bien: false, codigo: 'suspendida', motivo: 'Google ya no renueva la sesión de esta persona: su cuenta fue suspendida o se le quitó el acceso.' };
  if (!r.ok) return { bien: null, aviso: 'Google respondió con un error: ' + (j.error || r.status) + '.' };
  let datos = {};
  try { datos = JSON.parse(Buffer.from(String(j.id_token).split('.')[1], 'base64url').toString('utf8')); } catch { /* sin datos */ }
  const correo = String(datos.email || '').toLowerCase();
  // El dato «hd» solo viene cuando la empresa tiene el dominio verificado en Google; si viene, tiene que coincidir.
  const deLaEmpresa = correo.endsWith('@' + conf.dominio) && datos.email_verified === true && (datos.hd === undefined || datos.hd === conf.dominio);
  if (!deLaEmpresa) return { bien: false, motivo: `la sesión de Google guardada no es de una cuenta verificada de ${conf.dominio}.` };
  if (correo.split('@')[0] !== persona) return { bien: false, motivo: `la sesión de Google guardada es de ${correo}, no de ${persona}.` };
  return { bien: true, detalle: `Google (${correo})` };
}

async function comprobar(inst, persona) {
  const que = inst.todo.identidad || {};
  const partes = [];
  if (que.github) partes.push(comprobarGithub(inst));
  if (que.google) partes.push(await comprobarGoogle(que.google, inst, persona));
  return vigilar(inst, {
    cuando: Date.now(), persona,
    resultado: partes.some((p) => p.bien === false) ? 'mal' : 'bien',
    con: partes.filter((p) => p.bien === true).map((p) => p.detalle),
    motivos: partes.filter((p) => p.bien === false).map((p) => p.motivo),
    avisos: partes.filter((p) => p.bien === null).map((p) => p.aviso),
  }, partes.map((p) => p.codigo).filter(Boolean));
}

// La limpieza automática. Si la instalación la pide ({ "identidad": { "limpieza": { "horas": 24 } } }) y las
// DOS fuentes dicen a la vez que la persona ya no está —salió de la organización de GitHub y Google ya no
// renueva su sesión—, empieza un plazo. Si se arregla antes, el plazo se cancela. Si vence, esta computadora
// borra sus llaves y sus agentes. El plazo queda anotado en un archivo, así que reiniciar no lo reinicia.
// Una sola señal, o no poder consultar por falta de red, nunca cuenta. El servidor central nunca se limpia.
const fecha = (ms) => new Date(ms).toLocaleString('sv-SE').slice(0, 16);
function vigilar(inst, e, codigos) {
  const pide = (inst.todo.identidad || {}).limpieza;
  if (!pide || esServidor(inst)) return e;
  const marca = path.join(inst.raiz, 'retiro.json');
  let m = null;
  try { m = JSON.parse(fs.readFileSync(marca, 'utf8')); } catch { /* no hay plazo corriendo */ }
  if (m && m.retirada) { e.resultado = 'mal'; e.motivos.push(`Esta computadora fue retirada el ${fecha(m.retirada)}: sus llaves y sus agentes se borraron.`); return e; }
  if (!(codigos.includes('fuera') && codigos.includes('suspendida'))) { if (m) fs.rmSync(marca, { force: true }); return e; }
  if (!m) { m = { desde: Date.now() }; fs.writeFileSync(marca, JSON.stringify(m)); }
  const vence = m.desde + (Number(pide.horas) > 0 ? Number(pide.horas) : 24) * 3600000;
  if (Date.now() < vence) { e.motivos.push(`Si no se resuelve antes del ${fecha(vence)}, las llaves y los agentes de esta computadora se borran solos.`); return e; }
  const hecho = limpiar(inst);
  fs.writeFileSync(marca, JSON.stringify({ ...m, retirada: Date.now() }));
  e.motivos.push(`Pasó el plazo sin resolverse: se borraron de esta computadora ${hecho.llaves} llaves y ${hecho.agentes.length} agentes` + (hecho.quedaron.length ? `; no se pudo terminar de borrar: ${hecho.quedaron.join(', ')}` : '') + '.');
  return e;
}

async function principal() {
  const orden = process.argv[2];
  if (process.env.KHALA_AGENTE) return;            // corre solo: no hay persona que comprobar
  let inst;
  try { inst = instalacion(); } catch { return; }
  if (!inst || !inst.todo.identidad) return;        // esta instalación no exige nada
  const archivo = path.join(inst.llaves, 'identidad.json');
  const { correo, persona } = personaDeGit();
  const leer = () => { try { return JSON.parse(fs.readFileSync(archivo, 'utf8')); } catch { return null; } };
  const guardar = (e) => { fs.mkdirSync(inst.llaves, { recursive: true }); fs.writeFileSync(archivo, JSON.stringify(e)); return e; };
  const sinPersona = { cuando: Date.now(), persona: null, resultado: 'mal', con: [], motivos: ['esta carpeta no tiene el correo de la persona en git: no se sabe quién está delante.'], avisos: [] };
  const fresco = async () => guardar(persona ? await comprobar(inst, persona) : sinPersona);
  const texto = (e) => 'No se pudo comprobar que ' + (correo || 'quien usa esta computadora') + ' sigue en la empresa: ' + e.motivos.join(' ') + ' Avisa a gerencia.';

  if (orden === 'inicio') {
    const e = await fresco();
    if (e.resultado === 'mal') console.log('IDENTIDAD NO COMPROBADA. ' + texto(e) + ' Los mensajes de esta sesión quedan bloqueados hasta resolverlo.');
    else console.log(`Identidad de ${correo} comprobada` + (e.con.length ? ' con ' + e.con.join(' y ') : '') + '.' + (e.avisos.length ? ' Aviso: ' + e.avisos.join(' ') : ''));
  } else if (orden === 'puerta') {
    let e = leer();
    const edad = e ? Date.now() - e.cuando : Infinity;
    if (!e || e.persona !== persona || edad > VIGENCIA || (e.resultado === 'mal' && edad > REINTENTO)) e = await fresco();
    if (e.resultado === 'mal') { process.stderr.write(texto(e) + '\n'); process.exitCode = 2; }
  } else if (orden === 'ver') {
    const e = await fresco();
    console.log(e.resultado === 'mal' ? texto(e) : `Bien: ${correo}` + (e.con.length ? ', comprobada con ' + e.con.join(' y ') : '') + '.' + (e.avisos.length ? ' Aviso: ' + e.avisos.join(' ') : ''));
    if (e.resultado === 'mal') process.exitCode = 1;
  }
}
// Un error del propio programa no debe dejar a nadie sin poder trabajar: avisa y deja pasar.
principal().catch((e) => { process.stderr.write('identidad: falló la comprobación (' + ((e && e.message) || e) + '). Se deja pasar.\n'); });
