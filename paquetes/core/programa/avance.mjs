#!/usr/bin/env node
// Lo que cada agente anota de su propia configuración, en su propia carpeta: qué puntos dio por buenos gerencia
// y qué se fue aprendiendo al configurarlo. Lo usa el agente, con una persona delante.
//
//   node avance.mjs marcar <instrucciones|conexiones|rutinas|skills> <listo|"por revisar"|falta> --nota "lo que dijo gerencia"
//   node avance.mjs apunte "qué se configuró, qué decidió gerencia o con qué se tropezó"
//   node avance.mjs ver
//
// Todo queda en `datos/avance.json` del agente, que se guarda y se sube como cualquier cambio suyo.
// En gobernanza va en `datos/avance-agente.json`: su `datos/avance.json` es el avance de toda la instalación.
//   - Los puntos los lee el panel de la empresa: así la página se actualiza cuando gerencia le dice al propio
//     agente que algo quedó bien, sin pasar por gobernanza. El panel solo da por «listo» lo que marcó una
//     persona de gerencia; lo que marque otra persona se ve como «por revisar».
//   - Los apuntes los recoge el taller de Khala para escribir el guion de una instalación limpia: en qué orden
//     se hizo, qué hubo que decidir y qué falló. Uno por línea, corto, sin datos de clientes ni llaves.
// Una rutina no marca ni apunta: hace falta una persona delante.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { carpetaDeTrabajo, personaDeGit } from './comun.mjs';

export const PUNTOS = ['instrucciones', 'conexiones', 'rutinas', 'skills'], ESTADOS = ['listo', 'por revisar', 'falta'];
// En gobernanza, `datos/avance.json` es el avance de toda la instalación, que lee el panel: el de su propia
// configuración va aparte. Así se evitó que un apunte de gobernanza borrara el avance de la instalación (6-dic-2026).
export const archivoDe = (dir) => path.join(dir, 'datos', path.basename(path.resolve(dir)) === 'sistema-gobernanza' ? 'avance-agente.json' : 'avance.json');
// Un archivo con otra forma no es de este programa: no se lee como propio ni se pisa.
const esDeLaInstalacion = (j) => j && typeof j === 'object' && ('instalacion' in j || 'agentes' in j || 'conexiones' in j || 'personas' in j);
export function leerAvance(dir) {
  let j = {};
  try { j = JSON.parse(fs.readFileSync(archivoDe(dir), 'utf8')); } catch (e) { if (e.code !== 'ENOENT' && fs.existsSync(archivoDe(dir))) throw new Error(`${archivoDe(dir)} no se puede leer: no se toca.`); }
  if (esDeLaInstalacion(j)) throw new Error(`${archivoDe(dir)} es el avance de la instalación, no el de este agente: no se toca.`);
  return { ...j, formato: 1, puntos: j.puntos || {}, apuntes: Array.isArray(j.apuntes) ? j.apuntes : [] };
}
const guardar = (dir, a) => { fs.mkdirSync(path.dirname(archivoDe(dir)), { recursive: true }); const t = archivoDe(dir) + '.tmp'; fs.writeFileSync(t, JSON.stringify(a, null, 2) + '\n'); fs.renameSync(t, archivoDe(dir)); };
const hoy = () => { const f = process.env.KHALA_AHORA ? new Date(process.env.KHALA_AHORA) : new Date(); return `${f.getFullYear()}-${String(f.getMonth() + 1).padStart(2, '0')}-${String(f.getDate()).padStart(2, '0')}`; };

function principal() {
  const [orden, ...resto] = process.argv.slice(2);
  const opcion = (n) => { const i = resto.indexOf('--' + n); return i >= 0 ? resto[i + 1] : undefined; };
  const fallar = (t) => { console.error('avance: ' + t); process.exit(1); };
  const dir = carpetaDeTrabajo();
  if (!fs.existsSync(path.join(dir, 'AGENTS.md'))) fallar('córrelo desde la carpeta de un agente.');
  let a;
  try { a = leerAvance(dir); } catch (e) { fallar(e.message); }
  if (orden === 'ver') {
    for (const p of PUNTOS) { const m = a.puntos[p]; console.log(`${p}: ${m ? `${m.estado} · ${m.fecha} · ${m.quien}${m.nota ? ' · ' + m.nota : ''}` : 'sin marcar'}`); }
    console.log(`Apuntes de configuración: ${a.apuntes.length}.`);
    for (const x of a.apuntes.slice(-10)) console.log(`- ${x.fecha} · ${x.quien} · ${x.texto}`);
    return;
  }
  if (process.env.KHALA_AGENTE) fallar('esto lo anota el agente con una persona delante, no una rutina.');
  const { persona } = personaDeGit(dir);
  if (!persona) fallar('esta carpeta no tiene un correo de git: no se sabe quién está delante.');
  if (orden === 'marcar') {
    let [punto, estado] = resto.filter((x, i) => !x.startsWith('--') && !(resto[i - 1] || '').startsWith('--'));
    if (punto === 'funciones') punto = 'skills'; // el nombre anterior del punto
    if (!PUNTOS.includes(punto) || !ESTADOS.includes(estado)) fallar(`uso: avance.mjs marcar <${PUNTOS.join('|')}> <${ESTADOS.join('|')}> --nota "lo que dijo gerencia"`);
    const nota = String(opcion('nota') || '').trim();
    if (estado === 'listo' && nota.length < 8) fallar('para marcar «listo» hace falta --nota con lo que dijo gerencia, en pocas palabras.');
    a.puntos[punto] = { estado, ...(nota ? { nota: nota.slice(0, 300) } : {}), fecha: hoy(), quien: persona };
    guardar(dir, a);
    return console.log(`Marcado: ${punto} · ${estado}, por ${persona}. Quedó en datos/avance.json: guarda y sube para que se vea en el panel.`);
  }
  if (orden === 'apunte') {
    const texto = resto.filter((x, i) => !x.startsWith('--') && !(resto[i - 1] || '').startsWith('--')).join(' ').replace(/\s+/g, ' ').trim();
    if (texto.length < 12) fallar('uso: avance.mjs apunte "qué se configuró, qué decidió gerencia o con qué se tropezó"');
    a.apuntes.push({ fecha: hoy(), quien: persona, texto: texto.slice(0, 600) });
    guardar(dir, a);
    return console.log(`Apunte guardado (${a.apuntes.length} en total). Guarda y sube.`);
  }
  fallar('uso: avance.mjs marcar … | apunte "…" | ver');
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) principal();
