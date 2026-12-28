# CodeMirror 6 (vendor)

`codemirror.js` es un único archivo ESM minificado que usa el editor en vivo de Trama.
Se carga con `import()` solo al abrir el editor. No requiere paso de compilación.

## Versiones exactas

| Paquete | Versión |
|---|---|
| codemirror | 6.0.2 |
| @codemirror/view | 6.44.5 |
| @codemirror/lint | 6.9.8 |
| esbuild (solo para empaquetar) | 0.28.2 |

Exporta: `EditorView`, `basicSetup`, `keymap`, `setDiagnostics`, `lintGutter`.

Licencia: `codemirror.LICENSE` (MIT).

## Cómo regenerarlo

Se hace en un directorio temporal, fuera del repositorio. No se crea `package-lock.json` ni `node_modules` dentro del repo.

```bash
DIR=$(mktemp -d)
cd "$DIR"
npm init -y
npm install codemirror@6.0.2 @codemirror/view@6.44.5 @codemirror/lint@6.9.8 esbuild@0.28.2

cat > entry.js <<'EOF'
export { EditorView, basicSetup } from 'codemirror';
export { keymap } from '@codemirror/view';
export { setDiagnostics, lintGutter } from '@codemirror/lint';
EOF

./node_modules/.bin/esbuild entry.js --bundle --format=esm --minify \
  --outfile=/ruta/al/repo/web/vendor/codemirror.js
```

Si se actualiza la versión, cambia también la tabla de arriba y `codemirror.LICENSE`.

El archivo incluye además las dependencias de esos paquetes (`@codemirror/*`, `@lezer/*`, `style-mod`,
`w3c-keyname`, `crelt`), todas con licencia MIT.
