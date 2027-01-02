# Plan: motor de layout del diagrama de flujo

> **Para el agente que implemente:** usar la skill `superpowers:executing-plans`, tarea por tarea.

**Objetivo:** que el diagrama de flujo respete el orden del proceso, no atraviese cajas, no esconda
etiquetas y quepa en el lienzo.

**Arquitectura:** `web/core/flujo-layout.js` calcula todas las posiciones como función pura, sin DOM.
`renderFlow` (`web/views/types.js`) solo pinta. El patrón es el de `web/core/arquitectura-layout.js`,
con una diferencia: el de flujo **nunca lanza errores por falta de espacio**, devuelve avisos, porque
el editor redibuja mientras se escribe.

**Tecnología:** JavaScript ES modules, `node:test`, sin dependencias npm.

## Alcance

Entra: niveles, ruteo de flechas, etiquetas, flujos largos (se reducen para caber) y texto dentro de
cada forma.

No entra: celular, 9:16 vertical, colores por tipo de nodo, formas nuevas, carriles ni dirección
horizontal. El formato `.trama` no cambia.

## Contrato

```js
export function estimate(text, size) {}          // text.length * size * 0.57
export function layoutFlow(data, options) {}
// options: { width, height, measure = estimate, style = { font: 1, space: 1 } }
//   width/height: área disponible para el flujo (sin título ni pie)
//   measure(text, size, weight): ancho en px
// devuelve:
// {
//   scale,                 // <= 1
//   offsetX, offsetY,      // posición del dibujo reducido dentro del área
//   natural: { width, height },
//   nodes: [{ id, kind, x, y, w, h, lines, size, lineH }],
//   edges: [{ id, from, to, back, points: [[x, y], ...], label: null | { text, x, y, w, h, size } }],
//   warnings: [string]
// }
```

`x, y` de nodos y etiquetas son la esquina superior izquierda. Nodos, puntos y etiquetas van en
coordenadas naturales; en pantalla se aplica `translate(offsetX, offsetY) scale(scale)`.

## Reglas del algoritmo

1. **Retornos:** recorrido en profundidad desde el inicio, en el orden de las aristas. Una arista
   hacia un nodo que sigue en la pila (o hacia sí mismo) es `back`. Los nodos no alcanzados se
   recorren después, con la misma regla.
2. **Niveles:** camino **más largo** sobre las aristas que no son `back`. Los nodos no alcanzados desde
   el inicio van debajo del resto.
3. **Carriles:** una arista que salta niveles crea un punto ficticio de 24 px en cada nivel
   intermedio, que ocupa sitio como un nodo.
4. **Orden en cada nivel:** baricentro de los vecinos, cuatro pasadas alternando arriba y abajo,
   estable ante empates.
5. **Tamaños (antes de `style.font`):** proceso e inicio 28 px, decisión y fin 24 px, etiqueta 21 px.
   El texto se parte midiendo contra el ancho útil de la forma; una palabra sin espacios se corta.
   - Rectángulo: ancho útil `w - 44`. Óvalo: `w - 48`.
   - Rombo: para una línea a distancia `dy` del centro, `w * (1 - (|dy| + size / 2) / (h / 2))`.
     Crecen `w` y `h` hasta que todas las líneas caben.
6. **Posición:** cada nivel es una banda del alto de su nodo mayor, con los nodos centrados. En
   horizontal se centra el nivel y se acerca cada nodo al promedio de sus vecinos sin solapar
   (separación 72 px).
7. **Flechas:** solo tramos horizontales y verticales.
   - Los tramos horizontales van **solo en los huecos entre bandas**, cada arista en su propia pista;
     el hueco mide `56 + 18 * pistas`.
   - Los tramos verticales van solo en la columna del propio nodo, en un punto ficticio o en el canal
     lateral. Por construcción ninguna flecha cruza una caja.
   - Decisión: la primera salida baja por el vértice inferior; las demás salen por un vértice lateral
     si no hay otro nodo entre medio y, si lo hay, también por abajo con pista propia.
   - Retorno: baja al hueco de su nivel, va a un canal a la derecha de todo (`+40 + 28 * i`), sube al
     hueco sobre el destino y entra por arriba, desplazado del centro.
8. **Etiquetas:** se prueban posiciones sobre los tramos de la propia arista, empezando por el más
   cercano al origen, y se toma la primera que no pise nodos ni otras etiquetas. Si ninguna sirve, se
   deja la última y se agrega un aviso.
9. **Ajuste:** `scale = min(1, width / natural.width, height / natural.height)`, centrado en
   horizontal y arriba en vertical.
10. **Aviso de tamaño:** si la menor letra de nodo por `scale` queda bajo 16 px:
    `Flujo muy largo: la letra queda pequeña; considera dividirlo.`
11. Una arista hacia un id inexistente se omite (la validación ya lo reporta).

---

## Tarea 1: niveles y retornos

**Archivos:** crear `web/core/flujo-layout.js` y `tests/flujo-layout.test.mjs`; modificar `package.json`.

**Paso 1. Pruebas.** Crear `tests/flujo-layout.test.mjs`:

```js
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { layoutFlow, estimate } from '../web/core/flujo-layout.js';

const AREA = { width: 1728, height: 710 };
const ejemplo = () => JSON.parse(fs.readFileSync(new URL('../web/data/flujo.json', import.meta.url), 'utf8'));

// nodes: 'id:kind:texto'; edges: 'a>b:etiqueta'
const flow = (nodes, edges) => ({
  type: 'flow',
  nodes: nodes.map((n) => { const [id, kind, label] = n.split(':'); return { id, kind, label: label || id }; }),
  edges: edges.map((e, i) => {
    const [pair, label] = e.split(':');
    const [from, to] = pair.split('>');
    return { id: `e${i + 1}`, from, to, ...(label ? { label } : {}) };
  })
});

const pedido = () => flow([
  'a:start:Recibir pedido', 'b:process:Revisar datos del cliente',
  'c:decision:¿Datos completos y verificados correctamente?', 'd:process:Pedir corrección',
  'e:decision:¿Hay stock?', 'f:process:Reponer inventario desde la bodega central',
  'g:process:Cobrar', 'h:process:Despachar', 'i:end:Entregado', 'j:end:Cancelado'
], ['a>b', 'b>c', 'c>d:no', 'c>e:sí', 'd>b:reintentar', 'd>j:abandona', 'e>f:no', 'e>g:sí',
  'f>g', 'g>h', 'h>i', 'a>h:urgente']);

const cadena = (n) => flow(
  Array.from({ length: n }, (_, i) => `n${i}:${i === 0 ? 'start' : i === n - 1 ? 'end' : 'process'}:Paso ${i}`),
  Array.from({ length: n - 1 }, (_, i) => `n${i}>n${i + 1}`));

const byId = (out) => new Map(out.nodes.map((n) => [n.id, n]));

test('cada flecha de avance baja de nivel', () => {
  for (const data of [ejemplo(), pedido(), cadena(10)]) {
    const out = layoutFlow(data, AREA);
    const nodes = byId(out);
    for (const edge of out.edges.filter((e) => !e.back)) {
      assert.ok(nodes.get(edge.to).y > nodes.get(edge.from).y, `${edge.from}>${edge.to}`);
    }
  }
});

test('un atajo no adelanta el destino y el reintento es un retorno', () => {
  const out = layoutFlow(pedido(), AREA);
  const nodes = byId(out);
  assert.ok(nodes.get('h').y > nodes.get('g').y);
  assert.deepEqual(out.edges.filter((e) => e.back).map((e) => `${e.from}>${e.to}`), ['d>b']);
});
```

**Paso 2.** Agregar `tests/flujo-layout.test.mjs` al script `test` de `package.json`.

**Paso 3.** Correr `node --test tests/flujo-layout.test.mjs`. Se espera FAIL (`Cannot find module`).

**Paso 4.** Implementar las reglas 1, 2 y 11 y devolver el contrato con `y = nivel * 150`.

**Paso 5.** Correr de nuevo: PASS. Commit:
`git add web/core/flujo-layout.js tests/flujo-layout.test.mjs package.json && git commit -m "feat: niveles y retornos del diagrama de flujo"`

## Tarea 2: texto dentro de cada forma

**Paso 1. Pruebas** (agregar al mismo archivo):

```js
const usable = (node, i) => {
  if (node.kind !== 'decision') return node.w - (node.kind === 'process' ? 44 : 48);
  const dy = (i - (node.lines.length - 1) / 2) * node.lineH;
  return node.w * (1 - (Math.abs(dy) + node.size / 2) / (node.h / 2));
};

test('el texto cabe en su forma, también en un área angosta', () => {
  const data = pedido();
  data.nodes[1].label = `Revisar ${'x'.repeat(90)}`;
  for (const area of [AREA, { width: 888, height: 630 }]) {
    for (const node of layoutFlow(data, area).nodes) {
      node.lines.forEach((line, i) => assert.ok(estimate(line, node.size) <= usable(node, i) + 0.5, line));
      assert.ok(node.lines.length * node.lineH <= node.h, node.id);
    }
  }
});
```

**Paso 2.** Correr: FAIL. **Paso 3.** Implementar la regla 5. **Paso 4.** Correr: PASS.
**Paso 5.** Commit `feat: medir el texto según la forma`.

## Tarea 3: posiciones sin solapes

**Paso 1. Pruebas:**

```js
const overlap = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

test('los nodos no se superponen y dejan hueco para la flecha', () => {
  for (const data of [ejemplo(), pedido(), cadena(14)]) {
    const out = layoutFlow(data, AREA);
    for (const a of out.nodes) for (const b of out.nodes) {
      if (a === b) continue;
      assert.ok(!overlap(a, b), `${a.id}/${b.id}`);
      if (b.y >= a.y + a.h) assert.ok(b.y - (a.y + a.h) >= 40, `hueco ${a.id}/${b.id}`);
    }
  }
});
```

**Paso 2.** Correr: FAIL. **Paso 3.** Implementar las reglas 3, 4 y 6. **Paso 4.** Correr: PASS.
**Paso 5.** Commit `feat: ordenar y ubicar los nodos del flujo`.

## Tarea 4: flechas

**Paso 1. Pruebas:**

```js
const crosses = ([x1, y1], [x2, y2], box) => Math.min(x1, x2) < box.x + box.w && Math.max(x1, x2) > box.x
  && Math.min(y1, y2) < box.y + box.h && Math.max(y1, y2) > box.y;

test('flechas en ángulo recto que no cruzan cajas ajenas', () => {
  for (const data of [ejemplo(), pedido(), cadena(14)]) {
    const out = layoutFlow(data, AREA);
    assert.equal(out.edges.length, data.edges.length);
    for (const edge of out.edges) {
      edge.points.slice(1).forEach((point, i) => {
        const prev = edge.points[i];
        assert.ok(point[0] === prev[0] || point[1] === prev[1], `${edge.id} en diagonal`);
        for (const node of out.nodes) {
          if (node.id === edge.from || node.id === edge.to) continue;
          assert.ok(!crosses(prev, point, node), `${edge.from}>${edge.to} cruza ${node.id}`);
        }
      });
    }
  }
});

test('las salidas de una decisión no comparten el mismo trazado', () => {
  const out = layoutFlow(pedido(), AREA);
  const paths = out.edges.filter((e) => e.from === 'c').map((e) => JSON.stringify(e.points));
  assert.equal(new Set(paths).size, paths.length);
});
```

**Paso 2.** Correr: FAIL. **Paso 3.** Implementar la regla 7. **Paso 4.** Correr: PASS.
**Paso 5.** Commit `feat: rutear las flechas rodeando las cajas`.

## Tarea 5: etiquetas

**Paso 1. Pruebas:**

```js
test('cada etiqueta queda a la vista', () => {
  const out = layoutFlow(pedido(), AREA);
  const labels = out.edges.filter((e) => e.label).map((e) => e.label);
  assert.equal(labels.length, 7);
  for (const label of labels) {
    for (const node of out.nodes) assert.ok(!overlap(label, node), `${label.text} tapada por ${node.id}`);
    for (const other of labels) if (other !== label) assert.ok(!overlap(label, other), `${label.text}/${other.text}`);
  }
});
```

**Paso 2.** Correr: FAIL. **Paso 3.** Implementar la regla 8. **Paso 4.** Correr: PASS.
**Paso 5.** Commit `feat: ubicar etiquetas sin solapes`.

## Tarea 6: ajuste al área y avisos

**Paso 1. Pruebas:**

```js
const inside = (out, area) => {
  const points = [
    ...out.nodes.flatMap((n) => [[n.x, n.y], [n.x + n.w, n.y + n.h]]),
    ...out.edges.flatMap((e) => e.points),
    ...out.edges.filter((e) => e.label).flatMap(({ label: l }) => [[l.x, l.y], [l.x + l.w, l.y + l.h]])
  ];
  for (const [x, y] of points) {
    const px = out.offsetX + x * out.scale;
    const py = out.offsetY + y * out.scale;
    assert.ok(px >= -0.5 && px <= area.width + 0.5 && py >= -0.5 && py <= area.height + 0.5, `${px},${py}`);
  }
};

test('todo queda dentro del área, sin agrandar', () => {
  for (const area of [AREA, { width: 888, height: 630 }]) {
    for (const data of [ejemplo(), pedido(), cadena(14)]) {
      const out = layoutFlow(data, area);
      assert.ok(out.scale <= 1);
      inside(out, area);
    }
  }
});

test('avisa solo cuando la letra queda pequeña', () => {
  assert.deepEqual(layoutFlow(cadena(5), AREA).warnings, []);
  assert.match(layoutFlow(cadena(14), AREA).warnings.join(' '), /muy largo/);
});

test('dibuja igual flujos raros', () => {
  const data = flow(['a:start', 'b:process', 'suelto:process', 'z:end'], ['a>b', 'b>b', 'b>z', 'b>nada']);
  const out = layoutFlow(data, AREA);
  assert.equal(out.nodes.length, 4);
  assert.equal(out.edges.length, 3);
});
```

**Paso 2.** Correr: FAIL. **Paso 3.** Implementar las reglas 9 y 10. **Paso 4.** Correr `npm test`: todo PASS.
**Paso 5.** Commit `feat: ajustar el flujo al lienzo y avisar`.

## Tarea 7: pintar con el layout nuevo

**Archivos:** `web/views/types.js` (`renderFlow`), `web/app.js` (`createBaseSvg`,
`createSquareBaseSvg`, `renderSquareFlow`).

1. Ambas funciones base asignan `svg.contentTop` (final del título o subtítulo, más `sp(36)`) y
   `svg.contentBottom` (inicio de la cita, menos `sp(24)`). La cita de 1:1 puede ocupar varias líneas.
2. `renderFlow` llama a `layoutFlow` con `width = WIDTH - 2 * margin`,
   `height = contentBottom - contentTop`, `measure = ctx.measure` y `style = ctx.activeStyle`.
3. Pinta dentro de
   `<g transform="translate(margin + offsetX, contentTop + offsetY) scale(scale)">`: primero flechas,
   después nodos y al final etiquetas. Se conservan formas, colores, `marker` y `ctx.detailAttrs`.
4. Guarda los avisos con `svg.setAttribute('data-avisos', JSON.stringify(warnings))`.
5. Eliminar de `types.js` el cálculo de niveles anterior, y `flowTop`/`flowBottom` de `app.js`.
6. Correr `npm test`. Commit `feat: usar el nuevo layout en la vista de flujo`.

## Tarea 8: mostrar los avisos

**Archivos:** `web/editor/editor.js`, `web/app.js`, `cli/trama-render.mjs`.

1. En `editor.js`, guardar los avisos del parser de la última actualización y exponer en la sesión
   `setRenderWarnings(list)`, que llama a `renderMessages([], [...avisosDelParser, ...list])` y
   actualiza el conteo de la línea de estado. Con errores de sintaxis no hace nada.
2. En `app.js`, tras dibujar en `renderRoute`, leer `data-avisos` de `#stage > svg` y pasarlo a
   `editorSession?.setRenderWarnings(...)` (lista vacía si no hay).
3. En `cli/trama-render.mjs`, leer el mismo atributo con `evaluate` y agregarlo como
   `checks.warnings`. `ok` no cambia.
4. Correr `npm test`. Commit `feat: mostrar avisos del flujo en editor y manifiesto`.

## Tarea 9: revisión visual y documentación

1. Exportar el ejemplo, el caso `pedido` y una cadena de 14 pasos en 16:9 y 1:1, en un directorio
   temporal: `node cli/trama-render.mjs --trama <archivo> --view flujo --aspect <a> --format png --out <dir>`.
2. **Mirar cada PNG.** Las pruebas no detectan cruces entre flechas ni trazados confusos. Probar también
   el editor, el modal de detalle y la exportación SVG.
3. `docs/guia.md`: agregar una sección "Flujo" con los retornos, la reducción y los avisos.
4. Comprobar que el `README.md` siga siendo cierto. Commit `docs: documentar el layout del flujo`.

## Riesgos

- En flujos muy enredados pueden quedar cruces entre flechas (no a través de cajas).
- Varios retornos ensanchan el canal derecho y reducen la escala.
- El dibujo de mapas ya compartidos cambia de aspecto, no de contenido.
