<div align="center">

<h1>
  <img src="docs/img/logo-card.svg" alt="Trama" width="340">
</h1>

<p><b>Escribe tus apuntes y conviértelos en mapas y diagramas.</b></p>

<p>Diagramas a partir de un archivo de texto,<br>para divulgar ideas o dibujar la arquitectura de un proyecto.</p>

<p>
  <a href="LICENSE"><img src="https://img.shields.io/badge/licencia-MIT-blue" alt="Licencia MIT"></a>
  <img src="https://img.shields.io/badge/node-%3E%3D%2022-339933" alt="Node 22 o superior">
  <img src="https://img.shields.io/badge/dependencias%20npm-ninguna-informational" alt="Sin dependencias npm">
</p>

<p>
  <a href="https://trama-diagramas.netlify.app">Demo</a> ·
  <a href="#uso-rápido">Uso</a> ·
  <a href="#servidor-mcp">MCP</a> ·
  <a href="docs/guia.md">Guía</a>
</p>

</div>

## Destacados

<table>
<tr>
<td width="50%"><b>🗺️ Nueve tipos</b><br>Mapas, cuadros, línea de tiempo, flujo, Venn, espina y arquitectura.</td>
<td width="50%"><b>✏️ Editor en vivo</b><br>Escribes el texto y el diagrama se actualiza al lado.</td>
</tr>
<tr>
<td width="50%"><b>🔗 Compartir sin servidor</b><br>El mapa viaja comprimido en la URL, con código QR.</td>
<td width="50%"><b>🖼️ Exportación</b><br>PNG, SVG, WebP o HTML, desde el visor o la terminal.</td>
</tr>
<tr>
<td width="50%"><b>🤖 Servidor MCP</b><br>Ocho herramientas para que un agente cree y valide mapas.</td>
<td width="50%"><b>📦 Sin dependencias npm</b><br>No hay nada que instalar con npm.</td>
</tr>
</table>

## Uso rápido

Un archivo `.trama` declara el tipo, el título, los nodos y sus conexiones:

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

<p align="center">
  <img src="docs/img/ejemplo-flujo.png" alt="Diagrama de flujo «Publicar un cambio» generado desde el ejemplo" width="400">
</p>

El editor muestra el texto junto al diagrama y guarda el borrador en el navegador. **Compartir** genera
el enlace y su código QR.

<p align="center">
  <img src="docs/img/editor-y-diagrama.png" alt="Editor del texto .trama junto al diagrama de arquitectura" width="880">
</p>

La sintaxis de cada tipo está en la [guía](docs/guia.md), con [ejemplos](docs/ejemplos-trama/).

## Instalación

Necesitas Node 22 o superior y, para exportar desde la terminal, Chrome o Chromium. Con el repositorio
clonado, sirve la carpeta `web/`:

```bash
cd web && python3 -m http.server 8099    # abre http://localhost:8099/#arquitectura
```

Las pruebas se corren desde la raíz con `npm test`.

## Exportar por línea de comandos

```bash
node cli/trama-render.mjs --trama docs/ejemplos-trama/publicar-cambio.trama \
  --view flujo --aspect 16:9 --format png --out salida
```

Deja la imagen y un manifiesto JSON. `--help` lista las opciones, incluido `--theme-file` para usar
tus colores, fuentes y logo.

## Servidor MCP

`node mcp/server.mjs` arranca un servidor por stdio, sin dependencias, que convierte, valida, guarda y
lee mapas. Las herramientas y el flujo para agentes están en la [guía](docs/guia.md#mcp).

## Arquitectura

<p align="center">
  <img src="docs/img/arquitectura.png" alt="Diagrama de arquitectura de Trama generado desde un archivo .trama" width="880">
</p>

`web/` es el visor estático que se publica, `mcp/` el servidor para agentes, `cli/` el exportador y
`tests/` las pruebas.

## Límites

- Es un proyecto personal en desarrollo, sin versiones publicadas.
- Los diagramas de arquitectura solo van de izquierda a derecha y solo se comprobaron en 16:9.
- No es un editor visual: se escribe el archivo y se genera la imagen.
- Todavía no hay diagramas de secuencia ni de modelo de datos.

## Documentación

- [Guía de autoría y render](docs/guia.md)
- [Índice de la documentación](docs/README.md)

## Autoría y licencia

Enrique Fernández Mora ([@bioodev](https://github.com/bioodev)). Construido con agentes de IA.

MIT. Las dependencias incluidas en `web/vendor/` conservan sus licencias: Three.js (MIT, cabecera del
propio archivo), pako, CodeMirror y qrcode-generator (MIT, con sus archivos `.LICENSE` o `.README.md`),
las fuentes Source Serif 4, Source Sans 3 y JetBrains Mono (SIL Open Font License, en
`web/vendor/fonts/`), y los íconos, que son Material Design Icons con licencia Apache 2.0 (`web/vendor/icons.LICENSE`). Los
logotipos son marcas de sus dueños.
