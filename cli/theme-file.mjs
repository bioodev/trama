/** Lee un --theme-file: colores, fuentes (woff2) y logo. Las rutas son relativas al propio archivo. */
import fs from 'node:fs';
import path from 'node:path';
import { customTheme } from '../web/core/themes.js';

const FAMILIES = { title: 'Trama Serif', body: 'Trama Sans', mono: 'Trama Mono' };
const MAX_BYTES = 1024 * 1024;

function read(dir, name) {
  if (typeof name !== 'string' || !name) throw new Error('Tema: falta la ruta de un archivo.');
  const file = path.resolve(dir, name);
  if (!fs.existsSync(file) || !fs.statSync(file).isFile()) throw new Error(`No existe ${file}.`);
  if (fs.statSync(file).size > MAX_BYTES) throw new Error(`${file} pesa más de 1 MB.`);
  return fs.readFileSync(file);
}

function image(dir, name) {
  const buffer = read(dir, name);
  if (buffer.length > 24 && buffer.toString('ascii', 1, 4) === 'PNG') {
    return { href: `data:image/png;base64,${buffer.toString('base64')}`, width: buffer.readUInt32BE(16), height: buffer.readUInt32BE(20) };
  }
  const tag = buffer.toString('utf8').match(/<svg\b[^>]*>/)?.[0];
  if (!tag) throw new Error(`Tema: ${name} debe ser un SVG o PNG.`);
  const box = tag.match(/\sviewBox="([^"]+)"/)?.[1].trim().split(/[\s,]+/).map(Number);
  const width = box ? box[2] : Number.parseFloat(tag.match(/\swidth="([^"]+)"/)?.[1]);
  const height = box ? box[3] : Number.parseFloat(tag.match(/\sheight="([^"]+)"/)?.[1]);
  return { href: `data:image/svg+xml;base64,${buffer.toString('base64')}`, width, height };
}

function fontFaces(dir, fonts) {
  const faces = [];
  const files = new Map();
  for (const [key, value] of Object.entries(fonts)) {
    const family = Object.hasOwn(FAMILIES, key) ? FAMILIES[key] : null;
    if (!family) throw new Error(`Tema: fuente desconocida «${key}»; usa title, body o mono.`);
    for (const entry of Array.isArray(value) ? value : [value]) {
      const face = typeof entry === 'string' ? { file: entry } : entry;
      const buffer = read(dir, face?.file);
      if (buffer.toString('ascii', 0, 4) !== 'wOF2') throw new Error(`Tema: ${face.file} debe ser woff2.`);
      const url = `/theme-fonts/${files.size}.woff2`;
      files.set(url, buffer);
      faces.push({ family, style: face.style === 'italic' ? 'italic' : 'normal', weight: String(face.weight ?? '200 800'), file: url });
    }
  }
  return { faces, files };
}

export function loadThemeFile(themeFile) {
  const file = path.resolve(themeFile);
  if (!fs.existsSync(file)) throw new Error(`No existe ${file}.`);
  const dir = path.dirname(file);
  const { fonts, logo, mark, ...colors } = JSON.parse(fs.readFileSync(file, 'utf8'));
  const theme = customTheme({
    ...colors,
    ...(logo === undefined ? {} : { logo: image(dir, logo) }),
    ...(mark === undefined ? {} : { mark: image(dir, mark) })
  });
  return { theme, ...fontFaces(dir, fonts ?? {}) };
}
