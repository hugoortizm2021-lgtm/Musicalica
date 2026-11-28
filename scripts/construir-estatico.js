// Genera la versión gratis (sin servidor) en la carpeta docs/ para publicarla en GitHub Pages.
// Uso: npm run estatico
const fs = require("node:fs");
const path = require("node:path");
const { GENEROS, VIDEOS_BASE } = require("../servidor/catalogo");

const raiz = path.join(__dirname, "..");
const salida = path.join(raiz, "docs");
fs.rmSync(salida, { recursive: true, force: true });
fs.mkdirSync(salida);

for (const archivo of ["styles.css", "app.js", "local.js"]) {
  fs.copyFileSync(path.join(raiz, "public", archivo), path.join(salida, archivo));
}
fs.writeFileSync(path.join(salida, "catalogo.js"),
  "// Generado por scripts/construir-estatico.js desde servidor/catalogo.js — no editar a mano.\n" +
  `window.CATALOGO = ${JSON.stringify({ GENEROS, VIDEOS_BASE }, null, 2)};\n`);

const html = fs.readFileSync(path.join(raiz, "public", "index.html"), "utf8")
  .replace('<script src="app.js"></script>',
    '<script src="catalogo.js"></script>\n  <script src="local.js"></script>\n  <script src="app.js"></script>');
if (!html.includes("local.js")) throw new Error("No se encontró la etiqueta de app.js en index.html");
fs.writeFileSync(path.join(salida, "index.html"), html);
fs.writeFileSync(path.join(salida, ".nojekyll"), "");

console.log(`Versión gratis lista en docs/ (${VIDEOS_BASE.length} videos).`);
