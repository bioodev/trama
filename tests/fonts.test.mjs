import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { FACES, facesFor, useFonts } from '../web/core/fonts.js';

test('cada fuente declarada está en el repo, también en la hoja de estilos', () => {
  const css = fs.readFileSync(new URL('../web/styles.css', import.meta.url), 'utf8');
  for (const { file } of FACES) {
    assert.ok(fs.existsSync(new URL(`../web/vendor/fonts/${file}`, import.meta.url)), file);
    assert.ok(css.includes(file), `${file} falta en styles.css`);
  }
});

test('una exportación lleva solo las fuentes que usa', () => {
  const names = (markup) => facesFor(markup).map((face) => face.file.split('-latin')[0]);
  assert.deepEqual(names('<text font-family="\'Trama Sans\'">a</text>'), ['source-sans-3']);
  assert.equal(names('<text font-family="\'Trama Sans\'" font-style="italic">a</text>').length, 2);
  assert.deepEqual(names('<text font-family="serif">a</text>'), []);
});

test('un tema puede sustituir una familia por sus propias caras', () => {
  useFonts([
    { family: 'Trama Mono', style: 'normal', weight: '400', file: '/theme-fonts/0.woff2' },
    { family: 'Trama Mono', style: 'normal', weight: '700', file: '/theme-fonts/1.woff2' }
  ]);
  const mono = FACES.filter((face) => face.family === 'Trama Mono');
  assert.deepEqual(mono.map((face) => face.file), ['/theme-fonts/0.woff2', '/theme-fonts/1.woff2']);
  assert.ok(FACES.some((face) => face.family === 'Trama Sans'));
});

test('no admite caras que salgan de las rutas del tema', () => {
  const face = { family: 'Trama Mono', style: 'normal', weight: '400', file: '/theme-fonts/0.woff2' };
  assert.throws(() => useFonts([{ ...face, file: 'https://example.com/a.woff2' }]));
  assert.throws(() => useFonts([{ ...face, weight: '400}body{' }]));
  assert.throws(() => useFonts([{ ...face, family: 'Otra' }]));
});
