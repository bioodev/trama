# Trama

Organizadores gráficos y diagramas a partir de un archivo de texto. Nació para divulgar teoría social
y hoy también dibuja la arquitectura de un proyecto.

**Demo:** https://trama-diagramas.netlify.app

![Diagrama de arquitectura generado con Trama](docs/img/arquitectura.png)

## Qué dibuja

Mapa conceptual, mapa mental, cuadro sinóptico, cuadro comparativo, línea de tiempo, flujo, Venn,
espina de pescado y arquitectura. Exporta PNG, SVG, WebP y HTML.

## Usarlo

Necesitas Node 22 o superior y, para exportar imágenes, Chrome o Chromium. No tiene dependencias de npm.

```bash
# En el navegador
cd web && python3 -m http.server 8099    # abre http://localhost:8099/#arquitectura

# Desde un archivo .trama
node cli/trama-render.mjs --trama docs/ejemplos-trama/arquitectura.trama \
  --view arquitectura --aspect 16:9 --format png --out salida

# Pruebas
npm test
```

Para agentes de IA incluye un servidor MCP en `mcp/server.mjs`.
La sintaxis y el ciclo de trabajo están en [`docs/guia.md`](docs/guia.md).

## Estructura

- `web/`: el visor estático, lo que se publica. Dentro están `core/` (núcleo y temas), `views/` (vistas de cada tipo de diagrama), `editor/` (compartir), `data/` (mapas de ejemplo) y `vendor/` (dependencias incluidas).
- `mcp/`: servidor MCP para agentes (`server.mjs`).
- `cli/`: exportador de imágenes y HTML (`trama-render.mjs`).
- `tests/`: pruebas, con `npm test` desde la raíz.
- `docs/`: guía de sintaxis, ejemplos `.trama` e imágenes.

## Límites

- Es un proyecto personal en desarrollo, sin versiones publicadas.
- Los diagramas de arquitectura solo van de izquierda a derecha y solo se comprobaron en 16:9.
- No es un editor visual: se escribe el archivo y se genera la imagen.
- Todavía no hay diagramas de secuencia ni de modelo de datos.

## Autoría

Enrique Fernández Mora ([@bioodev](https://github.com/bioodev)), construido con agentes de IA.

Licencia MIT. Three.js y pako (en `web/vendor/`) conservan sus licencias; los íconos, las suyas en
`web/vendor/icons.LICENSE`. Los logotipos son marcas de sus dueños.
