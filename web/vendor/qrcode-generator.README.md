# qrcode-generator (vendor)

`qrcode-generator.mjs` genera el código QR de los enlaces compartidos de Trama.
Se carga con `import()` solo al pulsar Compartir. No requiere paso de compilación.

## Versión exacta

| Paquete | Versión | Licencia |
|---|---|---|
| qrcode-generator | 1.5.2 | MIT (`qrcode-generator.LICENSE`) |

Autor: Kazuhiko Arase.

## Cambio respecto al paquete

El paquete publica `qrcode.js` como script clásico. Para cargarlo con `import()` se
agregó una última línea: `export default qrcode;`. El resto del archivo no cambia.

## Cómo regenerarlo

Se hace en un directorio temporal, fuera del repositorio. No se crea `package-lock.json` ni `node_modules` dentro del repo.

```bash
DIR=$(mktemp -d)
cd "$DIR"
npm pack qrcode-generator@1.5.2
mkdir pkg && tar -xzf qrcode-generator-1.5.2.tgz -C pkg
cp pkg/package/qrcode.js /ruta/al/repo/web/vendor/qrcode-generator.mjs
printf '\nexport default qrcode;\n' >> /ruta/al/repo/web/vendor/qrcode-generator.mjs
```

Uso: `const qr = qrcode(0, 'M'); qr.addData(texto); qr.make(); qr.getModuleCount(); qr.isDark(fila, columna);`
