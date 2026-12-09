// Las piezas del sistema de diseño de Khala, escritas como HTML para el panel.
// Se aplicó al panel el 6-dic-2026, con su logo. El panel no lleva programas en la página: estas
// piezas son el mismo dibujo y los mismos estilos que los componentes del sistema, sin React.
// Los datos salen de panel-khala-datos.mjs, que se saca del propio sistema de diseño.
import { TOKENS, ICONOS, LOGO, AVATARES, ESTILOS } from './panel-khala-datos.mjs';
import { LOGOS } from './panel-logos.mjs';

const e = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// Los tokens como variables de la página, y los estilos de los componentes.
export const CSS_KHALA = `:root{${Object.entries(TOKENS).map(([k, v]) => `--${k}:${v}`).join(';')}}\n${ESTILOS}`;
// Las fuentes del sistema: Figtree y Poppins, de Google Fonts. Si no hay red, quedan las del sistema.
export const FUENTES = 'https://fonts.googleapis.com/css2?family=Figtree:wght@400;600&family=Poppins:wght@500&display=swap';

// ---- el logo ----
const COLORES_LOGO = {
  color: ['var(--primary)', 'var(--status-working)', 'var(--ink)', 'var(--ink-secondary)'],
  oscuro: ['var(--accent-blue)', 'var(--status-working)', 'var(--surface)', 'var(--surface-ui)'],
  blanco: ['var(--surface)', 'var(--surface)', 'var(--surface)', 'var(--surface)'],
  tinta: ['var(--ink)', 'var(--ink)', 'var(--ink)', 'var(--ink)'],
};
export function logo({ variante = 'color', alto = 40, nombre = true } = {}) {
  const c = COLORES_LOGO[variante] || COLORES_LOGO.color, ancho = nombre ? LOGO.W : 64;
  return `<svg class="kh-logo" height="${alto}" width="${Math.round((alto * ancho) / 64)}" viewBox="0 0 ${ancho} 64" role="img" aria-label="Framework Khala">`
    + LOGO.ring.map((d) => `<path d="${d}" fill="none" stroke-width="8" stroke-linejoin="round" style="stroke:${c[0]}"/>`).join('')
    + `<path d="${LOGO.core}" stroke-width="3" stroke-linejoin="round" style="fill:${c[1]};stroke:${c[1]}"/>`
    + (nombre ? `<path d="${LOGO.sub}" style="fill:${c[3]}"/><path d="${LOGO.word}" style="fill:${c[2]}"/>` : '') + '</svg>';
}
// El isotipo como icono de la pestaña del navegador.
export const FAVICON = 'data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">${LOGO.ring.map((d) => `<path d="${d}" fill="none" stroke="#0073ea" stroke-width="8" stroke-linejoin="round"/>`).join('')}<path d="${LOGO.core}" fill="#fdab3d" stroke="#fdab3d" stroke-width="3" stroke-linejoin="round"/></svg>`);

// ---- los iconos ----
export const NOMBRES_DE_ICONOS = Object.keys(ICONOS);
export const icono = (nombre, tam = 20, titulo = '') => `<svg class="kh-icon" width="${tam}" height="${tam}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"${titulo ? ' role="img"' : ' aria-hidden="true"'}>${titulo ? `<title>${e(titulo)}</title>` : ''}${(ICONOS[nombre] || []).map((d) => `<path d="${d}"/>`).join('')}</svg>`;
// El cuadrito de color con un icono. Tonos: blue, orange, green, purple, teal, yellow, red.
export const TONOS = ['blue', 'orange', 'green', 'purple', 'teal', 'yellow', 'red'];
export const cuadrito = (nombre, tono = 'blue', tam = 'medium') => `<span class="kh-tile kh-tile-${tam} kh-tone-${tono}" aria-hidden="true">${icono(nombre, tam === 'small' ? 14 : tam === 'large' ? 22 : 16)}</span>`;

// ---- las herramientas ----
// Una marca chica por herramienta, para reconocerla de un vistazo. Primero va el logotipo oficial, de Simple Icons
// (panel-logos.mjs), en el color de la marca. Si no lo hay, un dibujo propio en su estilo, como el de Fireflies.
// Una herramienta sin ninguno de los dos lleva su inicial en un color propio.
const MARCAS = {
  notion: '<rect x="3" y="3" width="18" height="18" rx="4" fill="#fff" stroke="#191919" stroke-width="1.8"/><path d="M8.5 16.5V7.5l7 9V7.5" fill="none" stroke="#191919" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>',
  slack: '<rect x="10" y="2.5" width="4" height="9" rx="2" fill="#36c5f0"/><rect x="12.5" y="10" width="9" height="4" rx="2" fill="#2eb67d"/><rect x="10" y="12.5" width="4" height="9" rx="2" fill="#ecb22e"/><rect x="2.5" y="10" width="9" height="4" rx="2" fill="#e01e5a"/>',
  google: '<path d="M20 12a8 8 0 0 1-13.7 5.6" fill="none" stroke="#34a853" stroke-width="3.2"/><path d="M6.3 17.6A8 8 0 0 1 5.4 7.6" fill="none" stroke="#fbbc05" stroke-width="3.2"/><path d="M5.4 7.6A8 8 0 0 1 18.3 6.6" fill="none" stroke="#ea4335" stroke-width="3.2"/><path d="M12.5 12H20" fill="none" stroke="#4285f4" stroke-width="3.2" stroke-linecap="round"/>',
  github: '<rect x="2.5" y="2.5" width="19" height="19" rx="5" fill="#24292f"/><circle cx="9" cy="7.5" r="1.8" fill="#fff"/><circle cx="9" cy="16.5" r="1.8" fill="#fff"/><circle cx="15.5" cy="10" r="1.8" fill="#fff"/><path d="M9 9.3v5.4M15.5 11.8c0 2.4-6.5 1.6-6.5 3" fill="none" stroke="#fff" stroke-width="1.6" stroke-linecap="round"/>',
  fireflies: '<rect x="2.5" y="2.5" width="19" height="19" rx="5" fill="#7b2ff7"/><path d="M8 7h8M8 12h6M8 7v10" fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="round"/><circle cx="16.5" cy="16" r="1.8" fill="#ffd166"/>',
  whatsapp: '<circle cx="12" cy="12" r="9.5" fill="#25d366"/><path d="M7.2 17.2l.8-2.6a5.6 5.6 0 1 1 2.1 2" fill="none" stroke="#fff" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/><path d="M10 9.6c.2 1.9 2.1 3.9 4.2 4.3" fill="none" stroke="#fff" stroke-width="1.6" stroke-linecap="round"/>',
  zoho: '<rect x="2.5" y="2.5" width="8.5" height="8.5" rx="2" fill="#e42527"/><rect x="13" y="2.5" width="8.5" height="8.5" rx="2" fill="#089949"/><rect x="2.5" y="13" width="8.5" height="8.5" rx="2" fill="#226db4"/><rect x="13" y="13" width="8.5" height="8.5" rx="2" fill="#f9b21d"/>',
  drive: '<path d="M8.6 3.5h6.8l6.1 10.6h-6.8z" fill="#f4b400"/><path d="M8.6 3.5 2.5 14.1l3.4 5.9 6.1-10.6z" fill="#0f9d58"/><path d="M5.9 20h12.2l3.4-5.9H9.3z" fill="#4285f4"/>',
  anuncios: '<rect x="2.5" y="2.5" width="19" height="19" rx="5" fill="#0866ff"/><path d="M6.5 10.5h2.5l6-3.5v10l-6-3.5H6.5zM9 14l1 3.5" fill="none" stroke="#fff" stroke-width="1.7" stroke-linejoin="round" stroke-linecap="round"/><path d="M17.5 10.5v3" stroke="#fff" stroke-width="1.7" stroke-linecap="round"/>',
};
// El color de la etiqueta de cada herramienta. Notion y GitHub son negras: se usa su color de acento, para no dar gris.
const COLOR_HERRAMIENTA = { notion: '#2383e2', slack: '#611f69', google: '#1a73e8', github: '#8250df', fireflies: '#7b2ff7', whatsapp: '#128c4b', zoho: '#c8202f', drive: '#0f8a4f', anuncios: '#0866ff', fasiacrm: '#0073ea', tiktok: '#e5174b' };
export const colorHerramienta = (clave) => COLOR_HERRAMIENTA[plataforma(String(clave || '').toLowerCase())] || ['#0073ea', '#784bd1', '#007eb5', '#d46b08', '#00854d'][[...String(clave)].reduce((n, c) => n + c.charCodeAt(0), 0) % 5];
// Una conexión con varias partes, como «pauta-google» o «pauta-meta», lleva el logotipo de la plataforma que nombra.
const plataforma = (k) => (LOGOS[k] || MARCAS[k] ? k : ['tiktok', 'whatsapp', 'google', 'meta', 'facebook', 'instagram', 'slack', 'notion', 'github', 'zoho', 'drive'].find((x) => k.includes(x)) || k).replace(/^(meta|facebook|instagram)$/, 'anuncios');
export function marcaHerramienta(clave, tam = 20, nombre = '') {
  const k = plataforma(String(clave || '').toLowerCase()), titulo = e(nombre || clave);
  if (LOGOS[k]) return `<svg class="kh-marca" width="${tam}" height="${tam}" viewBox="0 0 24 24" role="img" aria-label="${titulo}"><path d="${LOGOS[k].d}" fill="${LOGOS[k].color}"/></svg>`;
  if (MARCAS[k]) return `<svg class="kh-marca" width="${tam}" height="${tam}" viewBox="0 0 24 24" role="img" aria-label="${titulo}">${MARCAS[k]}</svg>`;
  return `<svg class="kh-marca" width="${tam}" height="${tam}" viewBox="0 0 24 24" role="img" aria-label="${titulo}"><rect x="2.5" y="2.5" width="19" height="19" rx="5" fill="${colorHerramienta(k)}"/><text x="12" y="16.3" text-anchor="middle" font-family="Figtree,Arial,sans-serif" font-size="11" font-weight="700" fill="#fff">${e((nombre || k || '?').slice(0, 1).toUpperCase())}</text></svg>`;
}

// ---- los avatares ----
// De agente: un personaje por área, con el pin naranja de Khala. De persona: un círculo con iniciales.
export const PERSONAJES = Object.keys(AVATARES);
const FONDOS = ['#e6f1fd', '#dcf5e7', '#fff4cc', '#fbe3e7', '#a1e3f6', '#ffffff', '#f6f7fb'];
const suma = (t) => [...String(t)].reduce((n, c) => (n * 31 + c.charCodeAt(0)) % 9973, 7);
export function avatarAgente(personaje, tam = 48, { nombre = '', fondo = '' } = {}) {
  const p = AVATARES[personaje] ? personaje : 'empresa', bg = fondo || AVATARES[p].tint;
  return `<svg class="kh-agent-avatar" width="${tam}" height="${tam}" viewBox="0 0 64 64" role="img" aria-label="${e(nombre || 'Agente ' + AVATARES[p].name)}"><rect width="64" height="64" rx="16" style="fill:${bg}"/>${AVATARES[p].svg}</svg>`;
}
// Un fondo distinto por nombre, de los suaves del sistema: para que las marcas, que comparten personaje, no se vean iguales.
export const fondoDe = (nombre) => FONDOS[suma(nombre) % FONDOS.length];
const TONOS_PERSONA = ['blue', 'purple', 'teal', 'orange', 'green', 'red'];
export const tonoDe = (t) => TONOS_PERSONA[suma(t) % TONOS_PERSONA.length];
export function avatarPersona(nombre, grande = false) {
  const partes = String(nombre).split('@')[0].split(/[.\s_-]+/).filter(Boolean);
  const ini = ((partes[0] || '?')[0] + (partes[1] ? partes[1][0] : (partes[0] || '?')[1] || '')).toUpperCase();
  return `<span class="kh-avatar kh-tone-${tonoDe(nombre)}${grande ? ' kh-avatar-large' : ''}" title="${e(nombre)}" role="img" aria-label="${e(nombre)}">${e(ini)}</span>`;
}
