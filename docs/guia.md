# Guía de autoría y render

Cómo escribir, validar y exportar un diagrama, a mano o con un agente de IA.

## Tipos

Mapa conceptual (con vista en 3D), mapa mental, cuadro sinóptico, cuadro comparativo, línea de tiempo,
diagrama de flujo, diagrama de Venn, espina de pescado y diagrama de arquitectura.

## Ciclo de trabajo

1. **Escribir** un `.trama` (autoría humana) o un JSON con `details` cuando el tipo lo necesite.
2. **Convertir y validar** con MCP: `trama_to_json` y `trama_validate`; corregir errores.
3. **Guardar** con `trama_save` en `web/data/<slug>.json`.
4. **Renderizar** un borrador local con `cli/trama-render.mjs --slug <slug> ...`.
5. **Revisar** el archivo y el manifiesto: `ok`, errores, dimensiones, cantidad de ítems.
6. **Entregar** el borrador con sus rutas, para que una persona lo revise antes de publicarlo.

## MCP

Servidor `trama` (stdio, 8 tools, sin dependencias). Lo arranca el cliente con:

```bash
node mcp/server.mjs
```

Herramientas: `trama_to_json`, `trama_from_json`, `trama_validate`, `trama_save`, `trama_list`,
`trama_get`, `trama_types`, `trama_outline_to_json` (legado).

## Ver un mapa guardado sin MCP

El visor acepta `?slug=<slug>` localmente:

```text
http://127.0.0.1:8099/index.html?slug=mi-mapa#mapa
```

El slug se valida como `[a-z0-9-]` y carga `web/data/<slug>.json`. Si la URL lleva `d=` (enlace
compartido), ese payload tiene prioridad sobre `slug`.

## Render con Chromium existente

No instala nada. Requiere Node >=22 (usa `WebSocket` global) y un Chromium/Chrome ya presente. Busca
en `--chromium`, `TRAMA_CHROMIUM`, `CHROMIUM_BIN`, `CHROME_BIN` y rutas estándar del sistema.
Playwright es opcional: si ya está instalado puede aceptarse como alternativa, pero este CLI usa
CDP nativo y no lo instala.

```bash
# desde la raíz del repositorio
node cli/trama-render.mjs --slug colonialidad --view mapa --format png --aspect 16:9 --theme dracula --out /tmp/renders
```

Opciones:

- `--trama`: archivo `.trama` de origen; `--json`, un JSON ya armado.
- `--slug`: mapa en `web/data/<slug>.json`; si se omite, se infiere de la vista.
- `--view`: `mapa`, `mental`, `tiempo`, `comparar`, `tresd`, `sinoptico`, `flujo`, `venn`, `espina`,
  `arquitectura`. Si se omite, se infiere de `data.type`.
- `--format`: `png`, `svg`, `webp`, `html`; en `tresd` no se permite `svg`.
- `--aspect`: `16:9`, `4:3`, `3:2`, `1:1`, `9:16`.
- `--theme`: `papel`, `archivo`, `pizarra`, `dracula`, `noche`, `carbon`, `vino`, `plano`,
  `terracota`, `bosque`, `dracula-claro`, `p1`, `p2`, `p3`, `p4`.
- `--theme-file`: JSON con un tema propio, en vez de `--theme`. Obligatorios `paper`, `ink` y `accent`
  (`#RRGGBB`); opcionales `grey`, `line`, `side`, `routes` y `zones` (tres colores), `dark` y `label`.
  Para la marca: `fonts` con `title`, `body` y `mono` (un woff2, o una lista de `{file, weight}`), y
  `logo` y `mark` (SVG o PNG, hasta 1 MB). Las rutas son relativas al JSON. En arquitectura, `mark` (o
  `logo`) ocupa el lugar del ícono de cabecera, así que necesita `icono`; en las vistas con pie, `logo`
  reemplaza la firma «Trama» salvo que el archivo declare `pie`. Los enlaces compartidos no llevan el
  tema propio. Con él, el flujo colorea por tipo: inicio y fin sólidos y decisiones en el acento.
- `--style`: `compacta`, `normal`, `amplia`.
- `--out`: directorio de salida; por defecto `./renders`.
- `--chromium`: ruta al binario si el sistema no lo encuentra.
- `--timeout`: ms por espera; por defecto 30000.

Ejemplos:

```bash
# Mapa mental con definiciones, HTML
node cli/trama-render.mjs --slug mental --format html --theme papel --out /tmp/renders

# Mapa 3D con captura PNG embebida en HTML
node cli/trama-render.mjs --slug colonialidad --view tresd --format html --theme pizarra --out /tmp/renders

# Cuadro comparativo en SVG
node cli/trama-render.mjs --slug comparativo --format svg --out /tmp/renders
```

El CLI levanta un servidor estático local, abre Chromium headless por CDP, aplica el tema en
`localStorage`, exporta usando la misma interfaz del visor y escribe:

- el archivo (`trama-<slug>-<vista>-<aspecto>.<formato>`);
- `<archivo>.manifest.json`;
- el manifiesto JSON por stdout.

El manifiesto incluye `ok`, hashes de entrada y salida, formato, aspecto, dimensiones, bytes, tema,
estilo, navegador, `checks.items`, errores de consola, excepciones de página, requests fallidos y el
nombre generado por la app. Un `ok: false` significa que el archivo se generó pero hubo errores que
hay que revisar; no es un render aprobado.

## Definiciones y citas

- Incluir definición y cita cuando la fuente las sostiene; si no, dejar la referencia general y
  no inventar.
- En `.trama` v1, `def:`, `cita:` y `frase:` se admiten solo en algunos tipos. Para los demás, guardar
  `details` en el JSON con `trama_save { slug, data }`.
- `web/views/details.js` solo aporta overlays para los datos demo; no es fuente para mapas nuevos.
- Revisar en el modal que el ítem muestre definición y cita; si no aparece, corregir el dato antes
  de entregar una pieza educativa.

## Buenas prácticas

- No inventar citas, páginas, definiciones ni fuentes.
- No editar los JSON de demostración para mapas propios: crear uno nuevo.
- Anotar qué se verificó y qué no.

## Tipografía

- Tamaños: la escala de `web/core/type.js` (título, idea central, nodo, detalle y fuente). Arquitectura
  es más densa y tiene los suyos.
- Fuentes: Source Serif 4 en títulos y Source Sans 3 en el resto. Están en `web/vendor/fonts/` (subconjunto latino) y van embebidas en SVG y HTML.
- Otros alfabetos usan la fuente del equipo.

## Arquitectura (`tipo: arquitectura`)

Ejemplo completo: `docs/ejemplos-trama/arquitectura.trama`. Las posiciones se calculan solas.

| Línea | Qué es |
|---|---|
| `icono`, `autor`, `fecha` | Encabezado y firma |
| `insignia: texto \| icono` | Insignia del encabezado |
| `zona id : título` | Zona; propiedades `icono`, `color` (1 a 3), `borde: punteado` |
| `nodo id [zona] título` | Caja; propiedades `detalle`, `icono`, `columna` |
| `a -> b : paso` | Flecha; propiedad `ruta` (1 a 3). Sin `ruta` es compartida |
| `leyenda: ruta \| texto` | Pie: cómo leerlo |
| `cifra: valor \| texto \| icono` | Pie: en cifras |
| `limite: texto \| icono` | Pie: límites conocidos |
| `tema` | Tema del diagrama; por defecto `p3`. `--theme` o el selector mandan sobre él |

Render: `node cli/trama-render.mjs --trama <archivo.trama> --view arquitectura --aspect 16:9` (añadir `--theme <tema>` para otro)

### Límites

- En los temas p1 a p4, el título va en dos colores solo si tiene espacio, guion o mayúscula interna
  (`mermaid-pele`, `OneDrop`); si no, va en uno.
- Las flechas van solo de izquierda a derecha, y no pueden atravesar otra caja.
- Solo 16:9 está comprobado.
- Máximo 5 cajas por columna, 3 rutas, 4 insignias, 4 entradas de leyenda, 3 cifras y 4 límites.
- El ancho del texto se estima sin medir la fuente; con otra tipografía conviene mirar el resultado.
- Los íconos son los de `web/core/icons.js`; no se descargan otros.
- Los textos no pueden contener `|` en insignias, leyenda, cifras ni límites.
- Secuencia y modelo de datos no existen todavía.


## Flujo (`tipo: flujo`)

Las posiciones se calculan solas, de arriba hacia abajo (`web/core/flujo-layout.js`).

- El nivel de cada paso sale del camino más largo desde el inicio: un atajo no adelanta su destino.
- Una flecha que vuelve a un paso anterior (un reintento) rodea el diagrama por la derecha.
- Si el flujo no cabe, se reduce entero. Nunca se agranda.
- Avisos: letra menor de 16 px tras reducir, o etiquetas que se superponen. Se ven en el editor y en
  `checks.warnings` del manifiesto. No impiden exportar ni cambian `ok`.

### Límites

- Solo de arriba hacia abajo.
- En flujos muy enredados las flechas pueden cruzarse entre sí, aunque no atraviesan cajas.
- En 9:16 se exporta el diagrama horizontal con bandas.
