import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { FACES, facesFor } from '../web/core/fonts.js';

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
