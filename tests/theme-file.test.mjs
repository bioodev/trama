import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { loadThemeFile } from '../cli/theme-file.mjs';

const colors = { paper: '#F7F4EE', ink: '#272629', accent: '#C8253D' };
const woff2 = Buffer.from('wOF2-falso');
const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 100"></svg>';

function write(theme) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'trama-tema-'));
  fs.writeFileSync(path.join(dir, 'a.woff2'), woff2);
  fs.writeFileSync(path.join(dir, 'logo.svg'), svg);
  const file = path.join(dir, 'tema.json');
  fs.writeFileSync(file, JSON.stringify(theme));
  return file;
}

test('un tema solo con colores no trae fuentes ni logo', () => {
  const { theme, faces, files } = loadThemeFile(write(colors));
  assert.equal(theme.accent, '#C8253D');
  assert.equal(theme.logo, undefined);
  assert.deepEqual(faces, []);
  assert.equal(files.size, 0);
});

test('las fuentes se resuelven junto al tema y se sirven por una ruta propia', () => {
  const { faces, files } = loadThemeFile(write({ ...colors, fonts: { title: 'a.woff2', mono: [{ file: 'a.woff2', weight: 700 }] } }));
  assert.deepEqual(faces, [
    { family: 'Trama Serif', style: 'normal', weight: '200 800', file: '/theme-fonts/0.woff2' },
    { family: 'Trama Mono', style: 'normal', weight: '700', file: '/theme-fonts/1.woff2' }
  ]);
  assert.deepEqual(files.get('/theme-fonts/1.woff2'), woff2);
});

test('el logo se incrusta con sus proporciones', () => {
  const { theme } = loadThemeFile(write({ ...colors, logo: 'logo.svg' }));
  assert.equal(theme.logo.width, 300);
  assert.equal(theme.logo.height, 100);
  assert.match(theme.logo.href, /^data:image\/svg\+xml;base64,/);
});

test('rechaza fuentes y logos que no valen', () => {
  assert.throws(() => loadThemeFile(write({ ...colors, fonts: { titulo: 'a.woff2' } })), /titulo/);
  assert.throws(() => loadThemeFile(write({ ...colors, fonts: { body: 'logo.svg' } })), /woff2/);
  assert.throws(() => loadThemeFile(write({ ...colors, fonts: { body: 'falta.woff2' } })), /No existe/);
  assert.throws(() => loadThemeFile(write({ ...colors, logo: 'a.woff2' })), /SVG o PNG/);
});
