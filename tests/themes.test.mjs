import test from 'node:test';
import assert from 'node:assert/strict';
import { THEMES } from '../web/core/themes.js';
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
