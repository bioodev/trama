<img src="web/logo.svg" alt="" width="72">

# Trama

**Escribe tus apuntes y conviértelos en mapas y diagramas.**

Trama dibuja organizadores gráficos y diagramas a partir de un archivo de texto. Nació para divulgar
teoría social y hoy también dibuja la arquitectura de un proyecto.

![Licencia MIT](https://img.shields.io/badge/licencia-MIT-blue)
![Node 22 o superior](https://img.shields.io/badge/node-%3E%3D%2022-339933)
![Sin dependencias npm](https://img.shields.io/badge/dependencias%20npm-ninguna-informational)

**Demo:** https://trama-diagramas.netlify.app

## Capturas

![Editor del texto .trama junto al diagrama de arquitectura](docs/img/editor-y-diagrama.png)

![Diálogo para compartir un mapa, con enlace y código QR](docs/img/compartir.png)

![Diagrama de arquitectura de Trama generado desde un archivo .trama](docs/img/arquitectura.png)

## Qué dibuja

Nueve tipos de organizador, cada uno con su vista en el visor:

- Mapa conceptual, y su versión en 3D.
- Mapa mental.
- Cuadro sinóptico.
- Cuadro comparativo.
- Línea de tiempo.
- Diagrama de flujo.
- Diagrama de Venn.
- Espina de pescado.
- Diagrama de arquitectura.

Se exporta como PNG, SVG, WebP o HTML.

## Editor en vivo

El editor muestra el texto `.trama` junto al diagrama y lo actualiza al escribir. Trae ejemplos para
los distintos tipos, y el texto se guarda como borrador en el navegador.

## Compartir con QR

El botón **Compartir** genera un enlace que lleva el mapa dentro de la propia URL, comprimido. No hay
servidor ni base de datos: quien abre el enlace ve el mismo diagrama. El diálogo muestra además un
código QR del enlace.

## Formato `.trama`

Un archivo `.trama` empieza con la versión, el tipo y el título, y después describe nodos y
conexiones. Este ejemplo de diagrama de flujo pasa la validación de `parseTrama` sin errores:

```text
trama 1
id: publicar-cambio
tipo: flujo
titulo: Publicar un cambio
fuente: Ejemplo de uso del README.

nodo inicio [inicio] Escribir el .trama
nodo paso [proceso] Validar con parseTrama
nodo fin [fin] Publicar
inicio -> paso
paso -> fin
```

La sintaxis completa de cada tipo está en [`docs/guia.md`](docs/guia.md), y hay ejemplos en
`docs/ejemplos-trama/`.

## Uso local

Necesitas Node 22 o superior. Para exportar imágenes, además, Chrome o Chromium instalado. El proyecto
no tiene dependencias de npm, así que no hay nada que instalar.

Para ver el visor en tu equipo, sirve la carpeta `web/`:

```bash
cd web && python3 -m http.server 8099    # abre http://localhost:8099/#arquitectura
```

Para correr las pruebas, desde la raíz del repositorio:

```bash
npm test
```

## Exportar por línea de comandos

`cli/trama-render.mjs` abre el visor en un Chromium headless ya instalado, exporta el diagrama y deja
un manifiesto JSON junto al archivo. Ejemplo con el diagrama de arquitectura de `docs/`:

```bash
node cli/trama-render.mjs --trama docs/ejemplos-trama/arquitectura.trama \
  --view arquitectura --aspect 16:9 --format png --out salida
```

Opciones principales: `--trama` (o `--slug`/`--json`), `--view`, `--format` (`png`, `svg`, `webp` o
`html`), `--aspect`, `--theme`, `--theme-file` (colores propios), `--out` y `--chromium` para indicar el binario. `--help` muestra la
lista completa.

## Servidor MCP para agentes

`mcp/server.mjs` es un servidor MCP por stdio, sin dependencias. Lo arranca el cliente con
`node mcp/server.mjs` y expone ocho herramientas:

- `trama_to_json`: convierte un `.trama` a JSON validado, sin guardarlo.
- `trama_from_json`: convierte un JSON de Trama a `.trama` editable.
- `trama_outline_to_json`: convierte un esquema con sangría a JSON (legado).
- `trama_validate`: valida un JSON de Trama o un mapa ya guardado.
- `trama_save`: guarda un mapa en `web/data/`.
- `trama_list`, `trama_get`: listan y leen los mapas guardados.
- `trama_types`: describe los tipos disponibles.

El flujo de trabajo para agentes está en [`docs/guia.md`](docs/guia.md).

## Estructura

- `web/`: el visor estático, lo que se publica. Dentro están `core/` (núcleo y temas), `views/` (vistas de
  cada tipo de diagrama), `editor/` (editor y compartir), `data/` (mapas de ejemplo) y `vendor/`
  (dependencias incluidas).
- `mcp/`: servidor MCP para agentes (`server.mjs`).
- `cli/`: exportador de imágenes y HTML (`trama-render.mjs`).
- `tests/`: pruebas, con `npm test` desde la raíz.
- `docs/`: guía de sintaxis y de render, ejemplos `.trama` e imágenes.

## Límites

- Es un proyecto personal en desarrollo, sin versiones publicadas.
- Los diagramas de arquitectura solo van de izquierda a derecha y solo se comprobaron en 16:9.
- No es un editor visual: se escribe el archivo y se genera la imagen.
- Todavía no hay diagramas de secuencia ni de modelo de datos.

## Autoría

Enrique Fernández Mora ([@bioodev](https://github.com/bioodev)). Construido con agentes de IA.

## Licencia

MIT. Las dependencias incluidas en `web/vendor/` conservan sus licencias: Three.js (MIT, cabecera del
propio archivo), pako, CodeMirror y qrcode-generator (MIT, con sus archivos `.LICENSE` o `.README.md`),
las fuentes Source Serif 4, Source Sans 3 y JetBrains Mono (SIL Open Font License, en
`web/vendor/fonts/`), y los íconos, que son Material Design Icons con licencia Apache 2.0 (`web/vendor/icons.LICENSE`). Los
logotipos son marcas de sus dueños.
