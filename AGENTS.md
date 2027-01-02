# AGENTS.md

Trama dibuja diagramas desde archivos `.trama`. JavaScript sin dependencias npm.
Al empezar, lee `PROGRESS.md` y confirma con la persona en qué tarea seguir antes de tocar código.

## Comandos
- Pruebas: `npm test` (un archivo de prueba nuevo se agrega al script en `package.json`).
- Visor: `cd web && python3 -m http.server 8099 --bind 127.0.0.1`.
- Exportar: `node cli/trama-render.mjs --help`.

## Reglas
- La geometría va en funciones puras bajo `web/core/`; las vistas solo pintan.
- Los tamaños de letra salen de `web/core/type.js` y las fuentes de `web/core/fonts.js`.
- Tras un cambio visual, exporta y mira las imágenes, en 16:9 y 1:1.
- No renombres los ids que usa el exportador (ver `PROGRESS.md`, Restricciones).

## Documentación
Índice en `docs/README.md`.
