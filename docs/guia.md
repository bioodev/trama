# Guía para agentes: autoría y render en Trama

Fecha: 2026-12-17. Esta guía asume el contrato de `docs/23-definicion-critica.md`: el agente es
autor y asistente; Enrique es supervisor y decide publicación.

## Ciclo de trabajo

1. **Escribir** un `.trama` (autoría humana) o un JSON con `details` cuando el tipo lo necesite.
2. **Convertir y validar** con MCP: `trama_to_json` y `trama_validate`; corregir errores.
3. **Guardar** con `trama_save` en `poc/data/<slug>.json`.
4. **Renderizar** un borrador local con `scripts/trama-render.mjs --slug <slug> ...`.
5. **Revisar** el archivo y el manifiesto: `ok`, errores, dimensiones, cantidad de ítems.
6. **Devolver** el borrador a Enrique con las rutas; no publicar sin su OK.

## MCP

Servidor `trama` (stdio, 8 tools, sin dependencias):

```bash
hermes mcp test trama
cd mcp && npm test
```

Herramientas: `trama_to_json`, `trama_from_json`, `trama_validate`, `trama_save`, `trama_list`,
`trama_get`, `trama_types`, `trama_outline_to_json` (legado).

## Ver un mapa guardado sin MCP

El visor acepta `?slug=<slug>` localmente:

```text
http://127.0.0.1:8099/index.html?slug=mi-mapa#mapa
```

El slug se valida como `[a-z0-9-]` y carga `poc/data/<slug>.json`. Si la URL lleva `d=` (enlace
compartido), ese payload tiene prioridad sobre `slug`.

## Render con Chromium existente

No instala nada. Requiere Node >=22 (usa `WebSocket` global) y un Chromium/Chrome ya presente. Busca
en `--chromium`, `TRAMA_CHROMIUM`, `CHROMIUM_BIN`, `CHROME_BIN` y rutas estándar del sistema.
Playwright es opcional: si ya está instalado puede aceptarse como alternativa, pero este CLI usa
CDP nativo y no lo instala.

```bash
# desde la raíz del repositorio
node scripts/trama-render.mjs --slug colonialidad --view mapa --format png --aspect 16:9 --theme dracula --out /tmp/renders
```

Opciones:

- `--slug`: mapa en `poc/data/<slug>.json`; si se omite, se infiere de la vista.
- `--view`: `mapa`, `mental`, `tiempo`, `comparar`, `tresd`, `sinoptico`, `flujo`, `venn`, `espina`. Si
  se omite, se infiere de `data.type`.
- `--format`: `png`, `svg`, `webp`, `html`; en `tresd` no se permite `svg`.
- `--aspect`: `16:9`, `4:3`, `3:2`, `1:1`, `9:16`.
- `--theme`: `papel`, `archivo`, `pizarra`, `dracula`, `noche`, `carbon`, `vino`, `plano`,
  `terracota`, `bosque`.
- `--style`: `compacta`, `normal`, `amplia`.
- `--out`: directorio de salida; por defecto `./renders`.
- `--chromium`: ruta al binario si el sistema no lo encuentra.
- `--timeout`: ms por espera; por defecto 30000.

Ejemplos:

```bash
# Mapa mental con definiciones, HTML para wiki
node scripts/trama-render.mjs --slug mental --format html --theme papel --out /tmp/renders

# Mapa 3D con captura PNG embebida en HTML
node scripts/trama-render.mjs --slug colonialidad --view tresd --format html --theme pizarra --out /tmp/renders

# Cuadro comparativo en SVG
node scripts/trama-render.mjs --slug comparativo --format svg --out /tmp/renders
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

## Lightpanda

Lightpanda puede servir para lectura/extracción rápida de DOM o texto. Tiene una herramienta
`screenshot`, pero no es un render gráfico fiel (no reproduce imágenes, fuentes ni colores CSS; su
salida es de texto/layout). No sirve como capa de render de Trama: para verificar SVG, canvas,
WebGL, proporciones o exportar PNG/WebP se usa Chromium.

## Definiciones y citas

- Incluir definición y cita cuando la fuente las sostiene; si no, dejar la referencia general y
  no inventar.
- En `.trama` v1, `def:`, `cita:` y `frase:` se admiten en los contextos que documenta
  `docs/12-analisis-formato-trama.md`. Para ítems de tipos que no admiten esos campos, guardar
  `details` en el JSON con `trama_save { slug, data }`.
- `poc/details.js` solo aporta overlays para los datos demo; no es fuente para mapas nuevos.
- Revisar en el modal que el ítem muestre definición y cita; si no aparece, corregir el dato antes
  de entregar una pieza educativa.

## Reglas duras

- No publicar, compartir ni sobrescribir producción sin aprobación de Enrique.
- No inventar citas, páginas, definiciones ni fuentes.
- No instalar navegadores, dependencias ni servicios para renderizar.
- No usar Lightpanda para QA visual.
- No tocar los JSON canónicos de demo para agregar definiciones: usar `details.js` solo para demos o
  extender la gramática en una ronda explícita.
- Registrar en el manifiesto lo que se verificó y lo que no.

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

Render: `node scripts/trama-render.mjs --trama <archivo.trama> --view arquitectura --aspect 16:9` (añadir `--theme <tema>` para otro)

### Límites

- Las flechas van solo de izquierda a derecha, y no pueden atravesar otra caja.
- Solo 16:9 está comprobado.
- Máximo 5 cajas por columna, 3 rutas, 4 insignias, 4 entradas de leyenda, 3 cifras y 4 límites.
- El ancho del texto se estima sin medir la fuente; con otra tipografía conviene mirar el resultado.
- Los íconos son los de `poc/icons.js`; no se descargan otros.
- Los textos no pueden contener `|` en insignias, leyenda, cifras ni límites.
- Secuencia y modelo de datos no existen todavía.

