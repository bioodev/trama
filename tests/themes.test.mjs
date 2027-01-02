import test from 'node:test';
import assert from 'node:assert/strict';
import { THEMES, customTheme } from '../web/core/themes.js';
import { ICONS } from '../web/core/icons.js';

test('todo tema tiene tres colores de ruta y tres de zona', () => {
  for (const [name, theme] of Object.entries(THEMES)) {
    assert.equal(theme.routes?.length, 3, name);
    assert.equal(theme.zones?.length, 3, name);
  }
});

test('p3 conserva sus colores exactos', () => {
  assert.deepEqual([THEMES.p3.paper, THEMES.p3.ink, THEMES.p3.routes],
    ['#fefffb', '#374455', ['#4fa29e', '#de642b', '#374455']]);
  assert.deepEqual(THEMES.p3.zones, ['#4fa29e', '#374455', '#de642b']);
});

test('los íconos no traen contenido activo', () => {
  for (const icon of Object.values(ICONS)) assert.doesNotMatch(icon.body, /<script|foreignObject|\son\w+=|href=/i);
});

const base = { paper: '#F7F4EE', ink: '#272629', accent: '#C8253D' };

test('un tema propio con tres colores completa el resto', () => {
  const theme = customTheme(base);
  assert.equal(theme.paper, '#F7F4EE');
  assert.equal(theme.grey, '#272629');
  assert.equal(theme.line, '#272629');
  assert.equal(theme.side, '#F7F4EE');
  assert.equal(theme.dark, false);
  assert.deepEqual(theme.routes, ['#C8253D', '#272629', '#272629']);
  assert.deepEqual(theme.zones, ['#272629', '#C8253D', '#272629']);
});

test('un tema propio respeta lo que se declara', () => {
  const theme = customTheme({ ...base, label: 'Marca', grey: '#381C18', dark: true, routes: ['#111111', '#222222', '#333333'] });
  assert.equal(theme.label, 'Marca');
  assert.equal(theme.grey, '#381C18');
  assert.equal(theme.dark, true);
  assert.deepEqual(theme.routes, ['#111111', '#222222', '#333333']);
});

test('un tema propio rechaza datos inválidos', () => {
  assert.throws(() => customTheme(null), /objeto/);
  assert.throws(() => customTheme({ paper: '#F7F4EE', ink: '#272629' }), /accent/);
  assert.throws(() => customTheme({ ...base, ink: 'red' }), /ink/);
  assert.throws(() => customTheme({ ...base, accent: '#fff;background:url(x)' }), /accent/);
  assert.throws(() => customTheme({ ...base, routes: ['#111111'] }), /routes/);
  assert.throws(() => customTheme({ ...base, fuente: 'x' }), /fuente/);
});
