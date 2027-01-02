# Progreso — 2027-01-02

## Objetivo
Mejorar el diagrama de flujo, la tipografía de todos los diagramas y la interfaz del visor.

## Hecho
En `main` y en Gitea (rama `flujo-layout` integrada). La demo seguía con la versión anterior tras el push:
- README con logo en tarjeta y ejemplo renderizado; capturas al día.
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

## Verificación
- `npm test`: 170 pruebas pasan.
- `gitleaks` sobre los cambios antes de cada commit: sin hallazgos (historial revisado el 2027-01-01).
- Exportación por línea de comandos: las diez vistas en 16:9 dieron `ok` tras el cambio de barra.

## Pendiente
1. En celular (390 px) el diagrama abre en una zona vacía y no se puede alejar bajo 100 %.
2. 9:16 con diseño vertical, color por tipo de nodo en los temas de serie y funciones nuevas (dirección horizontal,
   más formas, carriles).
3. En 1:1 la letra de espina y de las palabras de enlace del mapa queda chica.
4. En flujos con retornos y atajos las flechas todavía pueden cruzarse entre sí.
5. El tema propio no llega al visor web ni a los enlaces compartidos; la arquitectura no tiene 1:1.
6. En el flujo, la caja final puede salir con letra más chica que las demás (visto en
   `docs/img/ejemplo-flujo.png`).

## Callejones sin salida
- Probar cambios de JavaScript en un puerto ya usado: el navegador entrega la versión en caché.
- Detener el servidor con el PID del subshell: queda vivo el proceso de Python. Confirmar con `ss -ltnp`.

## Restricciones
- El exportador maneja la página por sus ids (`#export-format`, `#export-aspect`, `#export-button`):
  no renombrarlos.
- Sin dependencias npm; las dependencias van en `web/vendor/`.
- Las pruebas de geometría no detectan todo: revisar las imágenes exportadas.

## Siguiente acción
Publicar la demo cuando la cuenta de Netlify dueña del sitio tenga créditos (producción pausada). El
sitio no está conectado al repo, así que un push no lo actualiza: `netlify deploy --prod --dir=web` con
esa cuenta, y comprobar que sirve `logo.svg`.
