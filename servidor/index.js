// Punto de entrada: `npm start`
const path = require("node:path");
const { crearApp } = require("./app");

const PUERTO = Number(process.env.PORT) || 3000;
const rutaDb = process.env.DB_PATH || path.join(__dirname, "..", "datos", "musicalica.db");

crearApp({ rutaDb }).listen(PUERTO, () => {
  console.log(`🇨🇴 Musicalica lista en http://localhost:${PUERTO}`);
  console.log(`   Base de datos: ${rutaDb}`);
});
