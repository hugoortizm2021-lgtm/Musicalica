// Punto de entrada: `npm start`
const path = require("node:path");
const { crearApp } = require("./app");

const PUERTO = Number(process.env.PORT) || 3000;
const rutaDb = process.env.DB_PATH || path.join(__dirname, "..", "datos", "musicalica.db");

const app = crearApp({ rutaDb });
const servidor = app.listen(PUERTO, () => {
  console.log(`🇨🇴 Musicalica lista en http://localhost:${PUERTO}`);
  console.log(`   Base de datos: ${rutaDb}`);
});

// Apagado ordenado: termina las peticiones en curso y cierra la base de datos.
for (const senal of ["SIGTERM", "SIGINT"]) {
  process.on(senal, () => {
    console.log(`Recibido ${senal}, cerrando…`);
    servidor.close(() => {
      app.locals.db.close();
      process.exit(0);
    });
    setTimeout(() => process.exit(1), 10000).unref();
  });
}
