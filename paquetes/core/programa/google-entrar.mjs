#!/usr/bin/env node
// Inicio de sesión de la persona con su cuenta de Google de la empresa. Corre en la computadora de la persona.
//
//   node google-entrar.mjs                         o, con el arranque estable: node <instalación>\khala\arrancar.mjs google-entrar
//   KHALA_SIN_NAVEGADOR=1 node google-entrar.mjs   no abre el navegador: solo muestra el enlace
//
// Se corre parado en la carpeta de la instalación o en la de un agente. Abre el navegador de siempre de la
// computadora en la página de Google; si la cuenta de la empresa está en otro perfil del navegador, se copia el
// enlace y se abre ahí. El enlace vale diez minutos.
//
// La persona entra con su cuenta de la empresa y acepta. Google
// la devuelve a esta misma computadora y el programa guarda, cifrada, la sesión con la que después
// identidad.mjs comprueba que la cuenta sigue activa.
//
// La aplicación de Google es de la empresa y se crea como «interna»: Google solo deja entrar a cuentas de
// su dominio. Sus datos van en el khala.json: { "identidad": { "google": { "cliente": "…", "dominio": "empresa.com" } } }
// y su secreto llega a cada computadora como una llave más: google.<sistema>.aplicacion.llave
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawn } from 'node:child_process';
import { instalacion, personaDeGit, abrirLlave, guardarLlave } from './comun.mjs';

class Falla extends Error {}
const fallar = (t) => { throw new Falla(t); };
const AUTORIZAR = process.env.KHALA_GOOGLE_AUTORIZAR || 'https://accounts.google.com/o/oauth2/v2/auth';
const TOKEN = process.env.KHALA_GOOGLE_TOKEN || 'https://oauth2.googleapis.com/token';
const ANULAR = process.env.KHALA_GOOGLE_ANULAR || 'https://oauth2.googleapis.com/revoke';
const ESPERA = 10 * 60 * 1000;
const url64 = (b) => b.toString('base64url');

async function principal() {
  const inst = instalacion();
  if (!inst) fallar('esta carpeta no está dentro de una instalación de Khala: falta el archivo khala.json.');
  const conf = (inst.todo.identidad || {}).google;
  if (!conf || !conf.cliente || !conf.dominio) fallar('esta instalación no usa el inicio de sesión con Google: falta «identidad.google» en khala.json.');
  const { correo, persona } = personaDeGit();
  if (!persona) fallar('esta carpeta no tiene el correo de la persona en git. Córrelo desde la carpeta de uno de sus agentes.');
  if (!correo.endsWith('@' + conf.dominio)) fallar(`el correo de git (${correo}) no es de ${conf.dominio}.`);
  const secretoEn = path.join(inst.llaves, `google.${inst.sistema}.aplicacion.llave`);
  const secreto = fs.existsSync(secretoEn) ? abrirLlave(secretoEn) : '';
  if (!secreto) fallar('falta el secreto de la aplicación de Google en esta computadora: ' + secretoEn);

  const estado = url64(crypto.randomBytes(16)), verificador = url64(crypto.randomBytes(32));
  const reto = url64(crypto.createHash('sha256').update(verificador).digest());

  // Google devuelve a la persona a esta misma computadora, a un puerto que se abre solo para esto.
  const servidor = http.createServer();
  await new Promise((ok) => servidor.listen(0, '127.0.0.1', ok));
  const retorno = `http://127.0.0.1:${servidor.address().port}`;
  const llegada = new Promise((ok, mal) => {
    const reloj = setTimeout(() => mal(new Falla('nadie terminó el inicio de sesión en 10 minutos. Vuelve a correr esta misma orden: da un enlace nuevo.')), ESPERA);
    servidor.on('request', (req, res) => {
      const u = new URL(req.url, retorno);
      if (!u.searchParams.has('code') && !u.searchParams.has('error')) { res.statusCode = 404; return res.end(); }
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      res.end('<p style="font-family:sans-serif">Listo. Ya puedes cerrar esta pestaña y volver a Claude.</p>');
      clearTimeout(reloj);
      ok(u.searchParams);
    });
  });

  const q = new URLSearchParams({ client_id: conf.cliente, redirect_uri: retorno, response_type: 'code', scope: 'openid email', access_type: 'offline', prompt: 'consent', hd: conf.dominio, login_hint: correo, state: estado, code_challenge: reto, code_challenge_method: 'S256' });
  const enlace = `${AUTORIZAR}?${q}`;
  console.log(`Inicio de sesión de ${correo} con Google. Tienes 10 minutos. Se abre el navegador de siempre de esta computadora; si no se abre, o si tu cuenta de la empresa está en otro perfil del navegador, copia este enlace y ábrelo ahí:`);
  console.log(enlace);
  if (!process.env.KHALA_SIN_NAVEGADOR) spawn('cmd', ['/c', 'start', '""', enlace.replace(/&/g, '^&')], { detached: true, stdio: 'ignore', windowsHide: true }).unref();

  let vuelta;
  try { vuelta = await llegada; } finally { servidor.close(); }
  if (vuelta.get('error')) fallar('Google no dejó entrar: «' + vuelta.get('error') + '». Si la cuenta no es de la empresa, Google la rechaza.');
  if (vuelta.get('state') !== estado) fallar('la respuesta no corresponde a este inicio de sesión. No se guarda nada.');

  const r = await fetch(TOKEN, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ grant_type: 'authorization_code', code: vuelta.get('code'), client_id: conf.cliente, client_secret: secreto, redirect_uri: retorno, code_verifier: verificador }) });
  const j = await r.json();
  if (!r.ok) fallar('Google no aceptó el inicio de sesión: ' + (j.error_description || j.error || r.status));
  if (!j.refresh_token) fallar('Google no entregó una sesión que se pueda renovar. Hay que intentarlo de nuevo.');
  let datos = {};
  try { datos = JSON.parse(Buffer.from(String(j.id_token).split('.')[1], 'base64url').toString('utf8')); } catch { /* sin datos */ }
  const entro = String(datos.email || '').toLowerCase();
  const anular = () => fetch(ANULAR, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ token: j.refresh_token }) }).catch(() => {});
  // Una cuenta de la empresa: su correo es del dominio y Google lo da por verificado. El dato «hd» solo
  // viene cuando la empresa tiene el dominio verificado en Google; si viene, tiene que coincidir.
  const deLaEmpresa = entro.endsWith('@' + conf.dominio) && datos.email_verified === true && (datos.hd === undefined || datos.hd === conf.dominio);
  if (!deLaEmpresa) { await anular(); fallar(`entró ${entro || 'una cuenta'}, que no es una cuenta verificada de ${conf.dominio}. No se guardó nada.`); }
  if (entro !== correo) { await anular(); fallar(`entró ${entro}, y esta computadora es de ${correo}. No se guardó nada. Hay que entrar con la cuenta de esa persona.`); }

  guardarLlave(path.join(inst.llaves, `google.${inst.sistema}.${persona}.llave`), j.refresh_token);
  console.log(`Guardada la sesión de Google de ${entro}.`);
}
principal().catch((e) => { console.error('google: ' + (e instanceof Falla ? e.message : (e && e.message) || e)); process.exitCode = 1; });
