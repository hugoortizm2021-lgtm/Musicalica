// API y servidor web de Musicalica.
const express = require("express");
const crypto = require("node:crypto");
const path = require("node:path");
const { abrirBaseDeDatos, GENEROS } = require("./db");

const DIAS_SESION = 30;
const COOKIE = "musicalica_sesion";

// ---------- Utilidades ----------
const normalizar = s => String(s).toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
const generoValido = id => GENEROS.some(g => g.id === id);

function extraerIdYouTube(texto) {
  const t = String(texto || "").trim();
  if (/^[\w-]{11}$/.test(t)) return t;
  try {
    const url = new URL(t);
    const host = url.hostname.replace(/^(www|m|music)\./, "");
    let id = null;
    if (host === "youtu.be") id = url.pathname.slice(1, 12);
    else if (host === "youtube.com" || host === "youtube-nocookie.com") {
      id = url.searchParams.get("v") || url.pathname.match(/\/(?:embed|shorts|live|v)\/([\w-]{11})/)?.[1];
    }
    return id && /^[\w-]{11}$/.test(id) ? id : null;
  } catch {
    return null;
  }
}

function hashPassword(password, sal = crypto.randomBytes(16).toString("hex")) {
  const hash = crypto.scryptSync(password, sal, 64).toString("hex");
  return { hash, sal };
}
function passwordCorrecta(password, hash, sal) {
  const intento = crypto.scryptSync(password, sal, 64);
  return crypto.timingSafeEqual(intento, Buffer.from(hash, "hex"));
}

function leerCookie(req, nombre) {
  for (const parte of (req.headers.cookie || "").split(";")) {
    const [k, ...v] = parte.trim().split("=");
    if (k === nombre) return decodeURIComponent(v.join("="));
  }
  return null;
}

const texto = (v, max) => (typeof v === "string" ? v.trim() : "").slice(0, max);

// Límite simple de intentos fallidos de login por IP.
function limitadorIntentos({ max = 10, ventanaMs = 15 * 60 * 1000 } = {}) {
  const intentos = new Map();
  return {
    bloqueado(ip) {
      const r = intentos.get(ip);
      if (!r || Date.now() - r.inicio > ventanaMs) return false;
      return r.cuenta >= max;
    },
    fallo(ip) {
      const r = intentos.get(ip);
      if (!r || Date.now() - r.inicio > ventanaMs) intentos.set(ip, { cuenta: 1, inicio: Date.now() });
      else r.cuenta++;
    },
    exito(ip) { intentos.delete(ip); },
  };
}

// ---------- Aplicación ----------
function crearApp({ rutaDb = ":memory:" } = {}) {
  const db = abrirBaseDeDatos(rutaDb);
  const app = express();
  const limitador = limitadorIntentos();

  app.set("trust proxy", 1);
  app.disable("x-powered-by");
  app.use(express.json({ limit: "20kb" }));

  // Cabeceras de seguridad básicas.
  app.use((req, res, next) => {
    res.set("X-Content-Type-Options", "nosniff");
    res.set("Referrer-Policy", "strict-origin-when-cross-origin");
    res.set("X-Frame-Options", "DENY");
    next();
  });

  // Las peticiones que cambian datos deben ser JSON (protege contra formularios de otros sitios).
  app.use("/api", (req, res, next) => {
    if (["POST", "PUT", "PATCH", "DELETE"].includes(req.method) && req.headers["content-length"] !== "0"
        && req.headers["content-type"] && !req.is("application/json")) {
      return res.status(415).json({ error: "Formato no permitido." });
    }
    next();
  });

  // Identifica al usuario a partir de la cookie de sesión.
  app.use((req, res, next) => {
    const token = leerCookie(req, COOKIE);
    if (token) {
      const fila = db.prepare(`
        SELECT u.id, u.nombre FROM sesiones s JOIN usuarios u ON u.id = s.usuario_id
        WHERE s.token = ? AND s.expira > ?`).get(token, Date.now());
      if (fila) req.usuario = { id: fila.id, nombre: fila.nombre };
    }
    next();
  });

  const requiereSesion = (req, res, next) =>
    req.usuario ? next() : res.status(401).json({ error: "Debes iniciar sesión." });

  function iniciarSesion(req, res, usuarioId) {
    const token = crypto.randomBytes(32).toString("hex");
    const expira = Date.now() + DIAS_SESION * 24 * 3600 * 1000;
    db.prepare("INSERT INTO sesiones (token, usuario_id, expira) VALUES (?, ?, ?)").run(token, usuarioId, expira);
    res.cookie(COOKIE, token, {
      httpOnly: true, sameSite: "lax", secure: req.secure, maxAge: DIAS_SESION * 24 * 3600 * 1000, path: "/",
    });
  }

  // ----- Cuentas -----
  app.post("/api/registro", (req, res) => {
    const nombre = texto(req.body?.nombre, 40);
    const password = typeof req.body?.password === "string" ? req.body.password : "";
    if (!/^[\p{L}\p{N}_.-]{3,30}$/u.test(nombre))
      return res.status(400).json({ error: "El nombre debe tener de 3 a 30 letras, números, punto, guion o guion bajo." });
    if (password.length < 6 || password.length > 200)
      return res.status(400).json({ error: "La contraseña debe tener al menos 6 caracteres." });
    if (db.prepare("SELECT 1 FROM usuarios WHERE nombre = ?").get(nombre))
      return res.status(409).json({ error: "Ese nombre de usuario ya existe." });

    const { hash, sal } = hashPassword(password);
    const { lastInsertRowid } = db.prepare("INSERT INTO usuarios (nombre, hash, sal) VALUES (?, ?, ?)").run(nombre, hash, sal);
    iniciarSesion(req, res, Number(lastInsertRowid));
    res.status(201).json({ usuario: { id: Number(lastInsertRowid), nombre } });
  });

  app.post("/api/login", (req, res) => {
    if (limitador.bloqueado(req.ip))
      return res.status(429).json({ error: "Demasiados intentos. Espera unos minutos." });
    const nombre = texto(req.body?.nombre, 40);
    const password = typeof req.body?.password === "string" ? req.body.password.slice(0, 200) : "";
    const u = db.prepare("SELECT id, nombre, hash, sal FROM usuarios WHERE nombre = ?").get(nombre);
    if (!u || !passwordCorrecta(password, u.hash, u.sal)) {
      limitador.fallo(req.ip);
      return res.status(401).json({ error: "Usuario o contraseña incorrectos." });
    }
    limitador.exito(req.ip);
    iniciarSesion(req, res, u.id);
    res.json({ usuario: { id: u.id, nombre: u.nombre } });
  });

  app.post("/api/logout", (req, res) => {
    const token = leerCookie(req, COOKIE);
    if (token) db.prepare("DELETE FROM sesiones WHERE token = ?").run(token);
    res.clearCookie(COOKIE, { path: "/" });
    res.json({ ok: true });
  });

  // Para que el servicio de hosting sepa que la app está viva.
  app.get("/api/salud", (req, res) => {
    db.prepare("SELECT 1").get();
    res.json({ ok: true });
  });

  app.get("/api/yo", (req, res) => res.json({ usuario: req.usuario ?? null }));

  // ----- Géneros y videos -----
  app.get("/api/generos", (req, res) => res.json({ generos: GENEROS }));

  const SELECT_VIDEO = `
    SELECT v.id, v.titulo, v.artista, v.genero, v.anio, v.vistas, v.creado, u.nombre AS subidoPor,
           (SELECT COUNT(*) FROM favoritos f WHERE f.video_id = v.id) AS favoritos,
           (SELECT COUNT(*) FROM me_gusta m WHERE m.video_id = v.id) AS meGusta
    FROM videos v LEFT JOIN usuarios u ON u.id = v.usuario_id`;

  app.get("/api/videos", (req, res) => {
    const where = [], params = [];
    if (req.query.genero) { where.push("v.genero = ?"); params.push(String(req.query.genero)); }
    if (req.query.usuario) { where.push("u.nombre = ?"); params.push(String(req.query.usuario)); }
    const orden = req.query.orden === "populares" ? "v.vistas DESC, v.creado DESC" : "v.creado DESC, v.rowid";
    let videos = db.prepare(`${SELECT_VIDEO} ${where.length ? "WHERE " + where.join(" AND ") : ""} ORDER BY ${orden}`).all(...params);

    const q = normalizar(texto(req.query.q, 100));
    if (q) {
      videos = videos.filter(v => {
        const g = GENEROS.find(x => x.id === v.genero);
        return normalizar(`${v.titulo} ${v.artista} ${g?.nombre ?? ""} ${g?.region ?? ""} ${v.subidoPor ?? ""}`).includes(q);
      });
    }
    const limite = Math.min(Math.max(parseInt(req.query.limite, 10) || 200, 1), 200);
    res.json({ videos: videos.slice(0, limite) });
  });

  app.get("/api/videos/:id", (req, res) => {
    const v = db.prepare(`${SELECT_VIDEO} WHERE v.id = ?`).get(req.params.id);
    if (!v) return res.status(404).json({ error: "Video no encontrado." });
    const esFavorito = req.usuario
      ? !!db.prepare("SELECT 1 FROM favoritos WHERE usuario_id = ? AND video_id = ?").get(req.usuario.id, v.id)
      : false;
    const leGusta = req.usuario
      ? !!db.prepare("SELECT 1 FROM me_gusta WHERE usuario_id = ? AND video_id = ?").get(req.usuario.id, v.id)
      : false;
    const esMio = !!req.usuario && v.subidoPor === req.usuario.nombre;
    res.json({ video: { ...v, esFavorito, leGusta, esMio } });
  });

  app.post("/api/videos", requiereSesion, (req, res) => {
    const id = extraerIdYouTube(req.body?.url);
    const titulo = texto(req.body?.titulo, 120);
    const artista = texto(req.body?.artista, 120);
    const genero = req.body?.genero;
    const anio = Number.isInteger(Number(req.body?.anio)) && req.body.anio >= 1900 && req.body.anio <= 2100
      ? Number(req.body.anio) : null;
    if (!id) return res.status(400).json({ error: "Ese enlace no parece un video de YouTube." });
    if (!titulo || !artista) return res.status(400).json({ error: "Escribe el título y el artista." });
    if (!generoValido(genero)) return res.status(400).json({ error: "Elige el ritmo colombiano del video." });
    if (db.prepare("SELECT 1 FROM videos WHERE id = ?").get(id))
      return res.status(409).json({ error: "Ese video ya está en Musicalica.", id });

    db.prepare("INSERT INTO videos (id, titulo, artista, genero, anio, usuario_id) VALUES (?, ?, ?, ?, ?, ?)")
      .run(id, titulo, artista, genero, anio, req.usuario.id);
    res.status(201).json({ video: db.prepare(`${SELECT_VIDEO} WHERE v.id = ?`).get(id) });
  });

  app.delete("/api/videos/:id", requiereSesion, (req, res) => {
    const v = db.prepare("SELECT usuario_id FROM videos WHERE id = ?").get(req.params.id);
    if (!v) return res.status(404).json({ error: "Video no encontrado." });
    if (v.usuario_id !== req.usuario.id) return res.status(403).json({ error: "Solo puedes quitar los videos que subiste." });
    db.prepare("DELETE FROM videos WHERE id = ?").run(req.params.id);
    res.json({ ok: true });
  });

  app.post("/api/videos/:id/vista", (req, res) => {
    const r = db.prepare("UPDATE videos SET vistas = vistas + 1 WHERE id = ?").run(req.params.id);
    if (!r.changes) return res.status(404).json({ error: "Video no encontrado." });
    res.json({ vistas: db.prepare("SELECT vistas FROM videos WHERE id = ?").get(req.params.id).vistas });
  });

  // ----- Favoritos -----
  app.get("/api/favoritos", requiereSesion, (req, res) => {
    const videos = db.prepare(`${SELECT_VIDEO} JOIN favoritos fav ON fav.video_id = v.id
      WHERE fav.usuario_id = ? ORDER BY fav.creado DESC`).all(req.usuario.id);
    res.json({ videos });
  });
  app.post("/api/videos/:id/favorito", requiereSesion, (req, res) => {
    if (!db.prepare("SELECT 1 FROM videos WHERE id = ?").get(req.params.id))
      return res.status(404).json({ error: "Video no encontrado." });
    db.prepare("INSERT OR IGNORE INTO favoritos (usuario_id, video_id) VALUES (?, ?)").run(req.usuario.id, req.params.id);
    res.json({ esFavorito: true });
  });
  app.delete("/api/videos/:id/favorito", requiereSesion, (req, res) => {
    db.prepare("DELETE FROM favoritos WHERE usuario_id = ? AND video_id = ?").run(req.usuario.id, req.params.id);
    res.json({ esFavorito: false });
  });

  // ----- Me gusta -----
  function contarMeGusta(id) {
    return db.prepare("SELECT COUNT(*) AS n FROM me_gusta WHERE video_id = ?").get(id).n;
  }
  app.post("/api/videos/:id/megusta", requiereSesion, (req, res) => {
    if (!db.prepare("SELECT 1 FROM videos WHERE id = ?").get(req.params.id))
      return res.status(404).json({ error: "Video no encontrado." });
    db.prepare("INSERT OR IGNORE INTO me_gusta (usuario_id, video_id) VALUES (?, ?)").run(req.usuario.id, req.params.id);
    res.json({ leGusta: true, meGusta: contarMeGusta(req.params.id) });
  });
  app.delete("/api/videos/:id/megusta", requiereSesion, (req, res) => {
    db.prepare("DELETE FROM me_gusta WHERE usuario_id = ? AND video_id = ?").run(req.usuario.id, req.params.id);
    res.json({ leGusta: false, meGusta: contarMeGusta(req.params.id) });
  });

  // ----- Listas de reproducción -----
  const SELECT_LISTA = `
    SELECT l.id, l.nombre, l.creado, u.nombre AS autor,
           (SELECT COUNT(*) FROM lista_videos lv WHERE lv.lista_id = l.id) AS total,
           (SELECT lv.video_id FROM lista_videos lv WHERE lv.lista_id = l.id ORDER BY lv.posicion LIMIT 1) AS portada
    FROM listas l JOIN usuarios u ON u.id = l.usuario_id`;

  function listaPropia(req, res) {
    const l = db.prepare("SELECT id, usuario_id FROM listas WHERE id = ?").get(Number(req.params.id) || 0);
    if (!l) { res.status(404).json({ error: "Lista no encontrada." }); return null; }
    if (l.usuario_id !== req.usuario.id) { res.status(403).json({ error: "Esta lista no es tuya." }); return null; }
    return l;
  }

  // Listas públicas (de un usuario o las más recientes con videos).
  app.get("/api/listas", (req, res) => {
    const listas = req.query.usuario
      ? db.prepare(`${SELECT_LISTA} WHERE u.nombre = ? ORDER BY l.creado DESC, l.id DESC`).all(String(req.query.usuario))
      : db.prepare(`${SELECT_LISTA} WHERE EXISTS (SELECT 1 FROM lista_videos lv WHERE lv.lista_id = l.id)
          ORDER BY l.creado DESC, l.id DESC LIMIT 24`).all();
    res.json({ listas });
  });

  // Mis listas; con ?video=ID indica si cada lista ya contiene ese video.
  app.get("/api/listas/mias", requiereSesion, (req, res) => {
    const video = String(req.query.video || "");
    const listas = db.prepare(`${SELECT_LISTA} WHERE l.usuario_id = ? ORDER BY l.creado DESC, l.id DESC`).all(req.usuario.id)
      .map(l => ({
        ...l,
        contiene: !!video && !!db.prepare("SELECT 1 FROM lista_videos WHERE lista_id = ? AND video_id = ?").get(l.id, video),
      }));
    res.json({ listas });
  });

  app.post("/api/listas", requiereSesion, (req, res) => {
    const nombre = texto(req.body?.nombre, 80);
    if (!nombre) return res.status(400).json({ error: "Ponle un nombre a la lista." });
    if (db.prepare("SELECT COUNT(*) AS n FROM listas WHERE usuario_id = ?").get(req.usuario.id).n >= 100)
      return res.status(400).json({ error: "Llegaste al máximo de 100 listas." });
    const { lastInsertRowid } = db.prepare("INSERT INTO listas (usuario_id, nombre) VALUES (?, ?)").run(req.usuario.id, nombre);
    res.status(201).json({ lista: db.prepare(`${SELECT_LISTA} WHERE l.id = ?`).get(lastInsertRowid) });
  });

  app.get("/api/listas/:id", (req, res) => {
    const lista = db.prepare(`${SELECT_LISTA} WHERE l.id = ?`).get(Number(req.params.id) || 0);
    if (!lista) return res.status(404).json({ error: "Lista no encontrada." });
    const videos = db.prepare(`${SELECT_VIDEO} JOIN lista_videos lv ON lv.video_id = v.id
      WHERE lv.lista_id = ? ORDER BY lv.posicion`).all(lista.id);
    res.json({ lista: { ...lista, esMia: !!req.usuario && lista.autor === req.usuario.nombre }, videos });
  });

  app.patch("/api/listas/:id", requiereSesion, (req, res) => {
    const l = listaPropia(req, res); if (!l) return;
    const nombre = texto(req.body?.nombre, 80);
    if (!nombre) return res.status(400).json({ error: "Ponle un nombre a la lista." });
    db.prepare("UPDATE listas SET nombre = ? WHERE id = ?").run(nombre, l.id);
    res.json({ ok: true });
  });

  app.delete("/api/listas/:id", requiereSesion, (req, res) => {
    const l = listaPropia(req, res); if (!l) return;
    db.prepare("DELETE FROM listas WHERE id = ?").run(l.id);
    res.json({ ok: true });
  });

  app.post("/api/listas/:id/videos", requiereSesion, (req, res) => {
    const l = listaPropia(req, res); if (!l) return;
    const videoId = String(req.body?.videoId || "");
    if (!db.prepare("SELECT 1 FROM videos WHERE id = ?").get(videoId))
      return res.status(404).json({ error: "Video no encontrado." });
    const { n } = db.prepare("SELECT COUNT(*) AS n FROM lista_videos WHERE lista_id = ?").get(l.id);
    if (n >= 500) return res.status(400).json({ error: "La lista ya tiene 500 videos." });
    const { pos } = db.prepare("SELECT COALESCE(MAX(posicion), 0) + 1 AS pos FROM lista_videos WHERE lista_id = ?").get(l.id);
    db.prepare("INSERT OR IGNORE INTO lista_videos (lista_id, video_id, posicion) VALUES (?, ?, ?)").run(l.id, videoId, pos);
    res.status(201).json({ ok: true });
  });

  app.delete("/api/listas/:id/videos/:videoId", requiereSesion, (req, res) => {
    const l = listaPropia(req, res); if (!l) return;
    db.prepare("DELETE FROM lista_videos WHERE lista_id = ? AND video_id = ?").run(l.id, req.params.videoId);
    res.json({ ok: true });
  });

  // ----- Comentarios -----
  app.get("/api/videos/:id/comentarios", (req, res) => {
    const comentarios = db.prepare(`
      SELECT c.id, c.texto, c.creado, u.nombre AS autor, (c.usuario_id = ?) AS esMio
      FROM comentarios c JOIN usuarios u ON u.id = c.usuario_id
      WHERE c.video_id = ? ORDER BY c.id DESC LIMIT 200`).all(req.usuario?.id ?? -1, req.params.id)
      .map(c => ({ ...c, esMio: !!c.esMio }));
    res.json({ comentarios });
  });
  app.post("/api/videos/:id/comentarios", requiereSesion, (req, res) => {
    const t = texto(req.body?.texto, 1000);
    if (!t) return res.status(400).json({ error: "Escribe un comentario." });
    if (!db.prepare("SELECT 1 FROM videos WHERE id = ?").get(req.params.id))
      return res.status(404).json({ error: "Video no encontrado." });
    const { lastInsertRowid } = db.prepare("INSERT INTO comentarios (video_id, usuario_id, texto) VALUES (?, ?, ?)")
      .run(req.params.id, req.usuario.id, t);
    res.status(201).json({ comentario: db.prepare(`
      SELECT c.id, c.texto, c.creado, u.nombre AS autor, 1 AS esMio
      FROM comentarios c JOIN usuarios u ON u.id = c.usuario_id WHERE c.id = ?`).get(lastInsertRowid) });
  });
  app.delete("/api/comentarios/:id", requiereSesion, (req, res) => {
    const r = db.prepare("DELETE FROM comentarios WHERE id = ? AND usuario_id = ?").run(req.params.id, req.usuario.id);
    if (!r.changes) return res.status(404).json({ error: "Comentario no encontrado." });
    res.json({ ok: true });
  });

  app.use("/api", (req, res) => res.status(404).json({ error: "Ruta no encontrada." }));

  // ----- Página web -----
  app.use(express.static(path.join(__dirname, "..", "public")));

  // Errores inesperados (incluye JSON mal formado).
  app.use((err, req, res, next) => {
    if (err.type === "entity.parse.failed") return res.status(400).json({ error: "Datos mal formados." });
    console.error(err);
    res.status(500).json({ error: "Ocurrió un error en el servidor." });
  });

  app.locals.db = db;
  return app;
}

module.exports = { crearApp, extraerIdYouTube };
