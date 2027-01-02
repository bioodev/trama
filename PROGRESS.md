# Progreso — 2027-01-01

## Objetivo
Mejorar el diagrama de flujo, la tipografía de todos los diagramas y la interfaz del visor.

## Hecho
En la rama `flujo-layout`, local (sin push ni merge a `main`):
- Flujo con motor propio (`web/core/flujo-layout.js`): orden por camino más largo, retornos, flechas que
  rodean las cajas, etiquetas visibles y reducción con avisos.
- Escala tipográfica común y fuentes incluidas, embebidas al exportar.
- Choques corregidos en comparativo, Venn y espina.
- Barra jerarquizada con menú, íconos, logo y eslogan.
- El título de arquitectura ya no parte palabras.
- Con tema propio, el flujo colorea los nodos por tipo.
- Etiquetas y firma de arquitectura se miden con la fuente real (se salían con una monoespaciada).
- Arquitectura usa las mismas fuentes que las demás vistas (título y texto, sin monoespaciada).
- `--theme-file` en el exportador: colores, fuentes woff2 y logo desde JSON (`cli/theme-file.mjs`).
  Sin commit.

## Verificación
- `npm test`: 160 pruebas pasan.
- `gitleaks` (historial y archivos): sin hallazgos.
- Exportación por línea de comandos: las diez vistas en 16:9 dieron `ok` tras el cambio de barra.

## Pendiente
1. En celular (390 px) el diagrama abre en una zona vacía y no se puede alejar bajo 100 %.
2. Decidir el merge de `flujo-layout` a `main`, que publica la demo.
3. 9:16 con diseño vertical, color por tipo de nodo en flujo y funciones nuevas (dirección horizontal,
   más formas, carriles).
4. En 1:1 la letra de espina y de las palabras de enlace del mapa queda chica.
5. En flujos con retornos y atajos las flechas todavía pueden cruzarse entre sí.

## Callejones sin salida
- Probar cambios de JavaScript en un puerto ya usado: el navegador entrega la versión en caché.
- Detener el servidor con el PID del subshell: queda vivo el proceso de Python. Confirmar con `ss -ltnp`.

## Restricciones
- El exportador maneja la página por sus ids (`#export-format`, `#export-aspect`, `#export-button`):
  no renombrarlos.
- Sin dependencias npm; las dependencias van en `web/vendor/`.
- Las pruebas de geometría no detectan todo: revisar las imágenes exportadas.

## Siguiente acción
Reproducir el celular con `cd web && python3 -m http.server 8099 --bind 127.0.0.1`, abrir
`http://127.0.0.1:8099/#flujo` a 390 px y diseñar «ajustar a pantalla».
