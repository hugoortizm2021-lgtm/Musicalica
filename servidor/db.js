// Base de datos SQLite (usa el módulo integrado de Node, sin dependencias nativas).
const { DatabaseSync } = require("node:sqlite");
const fs = require("node:fs");
const path = require("node:path");
const { GENEROS, VIDEOS_BASE } = require("./catalogo");

function abrirBaseDeDatos(ruta) {
  if (ruta !== ":memory:") fs.mkdirSync(path.dirname(ruta), { recursive: true });
  const db = new DatabaseSync(ruta);
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;

    CREATE TABLE IF NOT EXISTS usuarios (
      id      INTEGER PRIMARY KEY,
      nombre  TEXT NOT NULL UNIQUE COLLATE NOCASE,
      hash    TEXT NOT NULL,
      sal     TEXT NOT NULL,
      creado  TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS sesiones (
      token      TEXT PRIMARY KEY,
      usuario_id INTEGER NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
      expira     INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS videos (
      id         TEXT PRIMARY KEY,
      titulo     TEXT NOT NULL,
      artista    TEXT NOT NULL,
      genero     TEXT NOT NULL,
      anio       INTEGER,
      usuario_id INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
      vistas     INTEGER NOT NULL DEFAULT 0,
      creado     TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE INDEX IF NOT EXISTS idx_videos_genero ON videos(genero);

    CREATE TABLE IF NOT EXISTS favoritos (
      usuario_id INTEGER NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
      video_id   TEXT NOT NULL REFERENCES videos(id) ON DELETE CASCADE,
      creado     TEXT NOT NULL DEFAULT (datetime('now')),
      PRIMARY KEY (usuario_id, video_id)
    );

    CREATE TABLE IF NOT EXISTS comentarios (
      id         INTEGER PRIMARY KEY,
      video_id   TEXT NOT NULL REFERENCES videos(id) ON DELETE CASCADE,
      usuario_id INTEGER NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
      texto      TEXT NOT NULL,
      creado     TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE INDEX IF NOT EXISTS idx_comentarios_video ON comentarios(video_id);

    CREATE TABLE IF NOT EXISTS me_gusta (
      usuario_id INTEGER NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
      video_id   TEXT NOT NULL REFERENCES videos(id) ON DELETE CASCADE,
      creado     TEXT NOT NULL DEFAULT (datetime('now')),
      PRIMARY KEY (usuario_id, video_id)
    );

    CREATE TABLE IF NOT EXISTS listas (
      id         INTEGER PRIMARY KEY,
      usuario_id INTEGER NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
      nombre     TEXT NOT NULL,
      creado     TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE INDEX IF NOT EXISTS idx_listas_usuario ON listas(usuario_id);

    CREATE TABLE IF NOT EXISTS lista_videos (
      lista_id INTEGER NOT NULL REFERENCES listas(id) ON DELETE CASCADE,
      video_id TEXT NOT NULL REFERENCES videos(id) ON DELETE CASCADE,
      posicion INTEGER NOT NULL,
      PRIMARY KEY (lista_id, video_id)
    );
  `);

  // Carga el catálogo inicial (no duplica ni pisa videos existentes).
  const insertar = db.prepare(
    "INSERT OR IGNORE INTO videos (id, titulo, artista, genero, anio, creado) VALUES (?, ?, ?, ?, ?, '2000-01-01 00:00:00')"
  );
  for (const v of VIDEOS_BASE) insertar.run(v.id, v.titulo, v.artista, v.genero, v.anio ?? null);

  // Limpia sesiones vencidas.
  db.prepare("DELETE FROM sesiones WHERE expira < ?").run(Date.now());
  return db;
}

module.exports = { abrirBaseDeDatos, GENEROS };
