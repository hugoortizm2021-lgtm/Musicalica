// Musicalica — interfaz web. Habla con la API del servidor (/api/...).

const $app = document.getElementById("app");
const $sidebar = document.getElementById("sidebar");
const $topnav = document.getElementById("topnav");

let GENEROS = [];
let usuario = null;

// ---------- API ----------
async function api(ruta, { method = "GET", body } = {}) {
  const res = await fetch(`/api${ruta}`, {
    method,
    headers: body ? { "Content-Type": "application/json" } : {},
    body: body ? JSON.stringify(body) : undefined,
    credentials: "same-origin",
  });
  const datos = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(datos.error || "Error de conexión."), { status: res.status, datos });
  return datos;
}

// ---------- Utilidades ----------
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const thumb = id => `https://i.ytimg.com/vi/${encodeURIComponent(id)}/hqdefault.jpg`;
const generoPorId = id => GENEROS.find(g => g.id === id);
const qs = obj => new URLSearchParams(Object.entries(obj).filter(([, v]) => v != null && v !== "")).toString();
const numero = n => new Intl.NumberFormat("es-CO").format(n);

function extraerIdYouTube(texto) {
  const t = texto.trim();
  if (/^[\w-]{11}$/.test(t)) return t;
  try {
    const url = new URL(t);
    const host = url.hostname.replace(/^(www|m|music)\./, "");
    if (host === "youtu.be") return url.pathname.slice(1, 12) || null;
    if (host === "youtube.com" || host === "youtube-nocookie.com") {
      if (url.searchParams.get("v")) return url.searchParams.get("v").slice(0, 11);
      return url.pathname.match(/\/(embed|shorts|live|v)\/([\w-]{11})/)?.[2] ?? null;
    }
  } catch { /* no es URL */ }
  return null;
}

function hace(fechaSql) {
  const d = new Date(fechaSql.replace(" ", "T") + "Z");
  const s = (Date.now() - d) / 1000;
  const unidades = [["año", 31536000], ["mes", 2592000], ["semana", 604800], ["día", 86400], ["hora", 3600], ["minuto", 60]];
  for (const [u, seg] of unidades) {
    const n = Math.floor(s / seg);
    if (n >= 1) return `hace ${n} ${u}${n > 1 ? (u === "mes" ? "es" : "s") : ""}`;
  }
  return "hace un momento";
}

function toast(msg) {
  const el = document.createElement("div");
  el.className = "toast";
  el.textContent = msg;
  document.body.appendChild(el);
  setTimeout(() => el.remove(), 2500);
}

function pedirSesion(msg = "Inicia sesión para continuar") {
  toast(msg);
  location.hash = `#/entrar?volver=${encodeURIComponent(location.hash)}`;
}

// ---------- Componentes ----------
function tarjeta(v) {
  const g = generoPorId(v.genero);
  const meta = [esc(v.artista), v.vistas ? `${numero(v.vistas)} vistas` : null, v.anio ? esc(v.anio) : null].filter(Boolean).join(" · ");
  return `
    <a class="card" href="#/ver/${encodeURIComponent(v.id)}">
      <div class="thumb">
        <img src="${thumb(v.id)}" alt="" loading="lazy" />
        ${g ? `<span class="badge" style="background:${g.color}">${esc(g.nombre)}</span>` : ""}
      </div>
      <div>
        <h4>${esc(v.titulo)}</h4>
        <div class="meta">${meta}</div>
        ${v.subidoPor ? `<div class="meta">Subido por ${esc(v.subidoPor)}</div>` : ""}
      </div>
    </a>`;
}
const grid = (videos, vacio = `Todavía no hay videos aquí. <a href="#/subir">¡Sube el primero!</a>`) =>
  videos.length ? `<div class="grid">${videos.map(tarjeta).join("")}</div>` : `<p class="empty">${vacio}</p>`;

function chips(activo) {
  return `<div class="chips">
    <a class="chip ${!activo ? "active" : ""}" href="#/">Todos</a>
    ${GENEROS.map(g => `<a class="chip ${activo === g.id ? "active" : ""}" href="#/genero/${g.id}">${esc(g.nombre)}</a>`).join("")}
  </div>`;
}

function renderTopnav() {
  $topnav.innerHTML = usuario
    ? `<a href="#/subir" class="btn-subir" title="Subir video">＋<span>Subir</span></a>
       <a href="#/canal/${encodeURIComponent(usuario.nombre)}" class="avatar" title="Mi canal">${esc(usuario.nombre[0].toUpperCase())}</a>`
    : `<a href="#/subir" class="btn-subir" title="Subir video">＋<span>Subir</span></a>
       <a href="#/entrar" title="Iniciar sesión">👤<span>Entrar</span></a>`;
}

function renderSidebar(ruta) {
  const link = (href, icono, txt) =>
    `<a href="${href}" class="${ruta === href ? "active" : ""}">${icono}<span>${txt}</span></a>`;
  $sidebar.innerHTML = `
    ${link("#/", "🏠", "Inicio")}
    ${link("#/populares", "🔥", "Más vistos")}
    ${link("#/favoritos", "❤️", "Favoritos")}
    ${link("#/subir", "➕", "Subir video")}
    ${usuario ? `
      ${link(`#/canal/${encodeURIComponent(usuario.nombre)}`, "📺", "Mi canal")}
      <a href="#" data-salir>🚪<span>Cerrar sesión</span></a>`
    : link("#/entrar", "👤", "Iniciar sesión")}
    <h3>Ritmos colombianos</h3>
    ${GENEROS.map(g => link(`#/genero/${g.id}`, `<span class="dot" style="background:${g.color}"></span>`, esc(g.nombre))).join("")}
  `;
}

// ---------- Vistas (cada una devuelve HTML) ----------
async function vistaInicio() {
  document.title = "Musicalica — Música colombiana";
  const { videos } = await api("/videos");
  const recientes = videos.filter(v => v.subidoPor).slice(0, 4);
  const secciones = GENEROS.map(g => ({ g, lista: videos.filter(v => v.genero === g.id) })).filter(s => s.lista.length);
  return chips(null)
    + (recientes.length ? `<h2 class="section-title">🆕 Subidos recientemente</h2>${grid(recientes)}` : "")
    + secciones.map(({ g, lista }) => `
      <h2 class="section-title">
        <span class="dot" style="background:${g.color}"></span>${esc(g.nombre)}
        <a href="#/genero/${g.id}">Ver todo (${lista.length}) →</a>
      </h2>
      ${grid(lista.slice(0, 4))}`).join("");
}

async function vistaPopulares() {
  document.title = "Más vistos — Musicalica";
  const { videos } = await api(`/videos?${qs({ orden: "populares", limite: 40 })}`);
  return `<h2 class="section-title">🔥 Más vistos</h2>${grid(videos)}`;
}

async function vistaGenero(id) {
  const g = generoPorId(id);
  if (!g) return vistaNoEncontrada();
  document.title = `${g.nombre} — Musicalica`;
  const { videos } = await api(`/videos?${qs({ genero: id })}`);
  return chips(id) + `
    <section class="hero" style="background:linear-gradient(135deg, ${g.color}, #111)">
      <h1>${esc(g.nombre)}</h1>
      <div class="region">📍 ${esc(g.region)}</div>
      <p>${esc(g.descripcion)}</p>
    </section>
    ${grid(videos)}`;
}

async function vistaVer(id) {
  let video;
  try { ({ video } = await api(`/videos/${encodeURIComponent(id)}`)); }
  catch (e) { if (e.status === 404) return vistaNoEncontrada(); throw e; }
  const g = generoPorId(video.genero);
  document.title = `${video.titulo} — Musicalica`;

  const [{ vistas }, { videos }, { comentarios }] = await Promise.all([
    api(`/videos/${encodeURIComponent(id)}/vista`, { method: "POST" }),
    api("/videos"),
    api(`/videos/${encodeURIComponent(id)}/comentarios`),
  ]);
  const relacionados = [
    ...videos.filter(x => x.id !== id && x.genero === video.genero),
    ...videos.filter(x => x.id !== id && x.genero !== video.genero).sort(() => Math.random() - 0.5),
  ].slice(0, 12);

  return `
    <div class="watch">
      <div>
        <div class="player">
          <iframe src="https://www.youtube-nocookie.com/embed/${encodeURIComponent(id)}?autoplay=1&rel=0"
            title="${esc(video.titulo)}" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
            referrerpolicy="strict-origin-when-cross-origin" allowfullscreen></iframe>
        </div>
        <h1>${esc(video.titulo)}</h1>
        <div class="watch-actions">
          <span class="artist">${esc(video.artista)}</span>
          <button class="btn ${video.esFavorito ? "on" : ""}" data-fav="${esc(id)}" data-on="${video.esFavorito ? 1 : 0}">
            ${video.esFavorito ? "❤️ En favoritos" : "🤍 Favorito"} <span class="count">${numero(video.favoritos)}</span>
          </button>
          <button class="btn" data-compartir>🔗 Compartir</button>
          <a class="btn" href="https://www.youtube.com/watch?v=${encodeURIComponent(id)}" target="_blank" rel="noopener">▶ Ver en YouTube</a>
          ${video.esMio ? `<button class="btn danger" data-borrar="${esc(id)}">🗑 Quitar</button>` : ""}
        </div>
        <div class="info-box">
          <strong>${numero(vistas)} ${vistas === 1 ? "vista" : "vistas"}</strong>
          ${video.anio ? ` · ${esc(video.anio)}` : ""}
          ${video.subidoPor ? ` · Subido por <a class="link" href="#/canal/${encodeURIComponent(video.subidoPor)}">${esc(video.subidoPor)}</a> ${hace(video.creado)}` : ""}<br/>
          ${g ? `<strong><a href="#/genero/${g.id}" style="color:${g.color}">${esc(g.nombre)}</a></strong> · ${esc(g.region)}<br/>${esc(g.descripcion)}` : ""}
        </div>
        <section class="comentarios">
          <h2>${numero(comentarios.length)} ${comentarios.length === 1 ? "comentario" : "comentarios"}</h2>
          ${usuario
            ? `<form id="formComentario" class="comentar" data-video="${esc(id)}">
                 <span class="avatar">${esc(usuario.nombre[0].toUpperCase())}</span>
                 <input name="texto" maxlength="1000" placeholder="Escribe un comentario…" autocomplete="off" required />
                 <button type="submit" class="btn">Comentar</button>
               </form>`
            : `<p class="meta"><a class="link" href="#/entrar?volver=${encodeURIComponent(location.hash)}">Inicia sesión</a> para comentar.</p>`}
          <div id="listaComentarios">${comentarios.map(comentario).join("")}</div>
        </section>
      </div>
      <aside class="related">${relacionados.map(tarjeta).join("")}</aside>
    </div>`;
}

function comentario(c) {
  return `
    <div class="comentario" data-id="${c.id}">
      <span class="avatar">${esc(c.autor[0].toUpperCase())}</span>
      <div>
        <div class="meta"><a class="autor" href="#/canal/${encodeURIComponent(c.autor)}">${esc(c.autor)}</a> · ${hace(c.creado)}
          ${c.esMio ? `<button class="mini" data-borrar-comentario="${c.id}">Borrar</button>` : ""}</div>
        <p>${esc(c.texto)}</p>
      </div>
    </div>`;
}

async function vistaBuscar(q) {
  document.title = `${q} — Musicalica`;
  const { videos } = await api(`/videos?${qs({ q })}`);
  return `<h2 class="section-title">Resultados para “${esc(q)}” (${videos.length})</h2>`
    + grid(videos, `No encontramos nada. Prueba con otro artista o ritmo, o <a href="#/subir">sube el video</a>.`);
}

async function vistaFavoritos() {
  document.title = "Favoritos — Musicalica";
  if (!usuario) return `<h2 class="section-title">❤️ Tus favoritos</h2>
    <p class="empty"><a href="#/entrar?volver=%23%2Ffavoritos">Inicia sesión</a> para guardar tus videos favoritos.</p>`;
  const { videos } = await api("/favoritos");
  return `<h2 class="section-title">❤️ Tus favoritos</h2>`
    + grid(videos, "Aún no tienes favoritos. Abre un video y toca 🤍 Favorito.");
}

async function vistaCanal(nombre) {
  document.title = `${nombre} — Musicalica`;
  const { videos } = await api(`/videos?${qs({ usuario: nombre })}`);
  const mio = usuario && usuario.nombre.toLowerCase() === nombre.toLowerCase();
  const vistas = videos.reduce((s, v) => s + v.vistas, 0);
  return `
    <section class="canal">
      <span class="avatar grande">${esc(nombre[0]?.toUpperCase())}</span>
      <div>
        <h1>${esc(nombre)}</h1>
        <div class="meta">${videos.length} ${videos.length === 1 ? "video" : "videos"} · ${numero(vistas)} vistas</div>
      </div>
      ${mio ? `<button class="btn" data-salir style="margin-left:auto">🚪 Cerrar sesión</button>` : ""}
    </section>
    ${grid(videos, mio ? `Aún no has subido videos. <a href="#/subir">Sube el primero</a>.` : "Este canal aún no ha subido videos.")}`;
}

function vistaSubir() {
  document.title = "Subir video — Musicalica";
  if (!usuario) return `<h2 class="section-title">➕ Subir un video</h2>
    <p class="empty"><a href="#/entrar?volver=%23%2Fsubir">Inicia sesión o crea una cuenta</a> para subir videos.</p>`;
  return `
    <h2 class="section-title">➕ Subir un video de música colombiana</h2>
    <form class="form" id="formSubir" novalidate>
      <label>Enlace de YouTube
        <input name="url" required placeholder="https://www.youtube.com/watch?v=..." autocomplete="off" />
        <span class="hint">Pega el enlace del video (también sirve youtu.be o Shorts).</span>
      </label>
      <div class="preview" id="preview" hidden><img alt="Vista previa" /></div>
      <label>Título de la canción
        <input name="titulo" required maxlength="120" placeholder="Ej: La Gota Fría" />
      </label>
      <label>Artista o agrupación
        <input name="artista" required maxlength="120" placeholder="Ej: Carlos Vives" />
      </label>
      <label>Ritmo
        <select name="genero" required>
          <option value="">Elige un ritmo colombiano…</option>
          ${GENEROS.map(g => `<option value="${g.id}">${esc(g.nombre)} — ${esc(g.region)}</option>`).join("")}
        </select>
      </label>
      <label>Año (opcional)
        <input name="anio" type="number" min="1900" max="2100" placeholder="Ej: 1993" />
      </label>
      <p class="error" id="formError" hidden></p>
      <button type="submit">Publicar</button>
      <p class="hint">Todos los usuarios de Musicalica podrán ver el video.</p>
    </form>`;
}

function vistaEntrar(params) {
  document.title = "Entrar — Musicalica";
  const registro = params.get("modo") === "registro";
  const volver = params.get("volver") || "#/";
  const otro = new URLSearchParams(params); otro.set("modo", registro ? "entrar" : "registro");
  return `
    <form class="form auth" id="formAuth" data-modo="${registro ? "registro" : "entrar"}" data-volver="${esc(volver)}" novalidate>
      <h2>${registro ? "Crear cuenta" : "Iniciar sesión"}</h2>
      <label>Nombre de usuario
        <input name="nombre" required minlength="3" maxlength="30" autocomplete="username" placeholder="Ej: vallenatero_93" />
      </label>
      <label>Contraseña
        <input name="password" type="password" required minlength="6" autocomplete="${registro ? "new-password" : "current-password"}" />
        ${registro ? `<span class="hint">Mínimo 6 caracteres.</span>` : ""}
      </label>
      <p class="error" id="formError" hidden></p>
      <button type="submit">${registro ? "Crear cuenta" : "Entrar"}</button>
      <p class="hint">${registro ? "¿Ya tienes cuenta?" : "¿No tienes cuenta?"}
        <a class="link" href="#/entrar?${otro}">${registro ? "Inicia sesión" : "Crea una gratis"}</a></p>
    </form>`;
}

function vistaNoEncontrada() {
  document.title = "No encontrado — Musicalica";
  return `<p class="empty">No encontramos esta página. <a href="#/">Volver al inicio</a></p>`;
}

// ---------- Enrutador ----------
let navegacion = 0;
async function router() {
  const yo = ++navegacion;
  const [ruta, query = ""] = (location.hash || "#/").split("?");
  const [, seccion = "", param] = ruta.split("/");
  const valor = param ? decodeURIComponent(param) : "";
  renderSidebar(seccion === "genero" || seccion === "canal" ? `#/${seccion}/${param}` : `#/${seccion}`);
  if (seccion !== "buscar") document.getElementById("searchInput").value = "";
  $app.innerHTML = `<div class="cargando">Cargando…</div>`;

  let html;
  try {
    switch (seccion) {
      case "": html = await vistaInicio(); break;
      case "populares": html = await vistaPopulares(); break;
      case "genero": html = await vistaGenero(valor); break;
      case "ver": html = await vistaVer(valor); break;
      case "buscar": html = await vistaBuscar(valor); break;
      case "favoritos": html = await vistaFavoritos(); break;
      case "canal": html = await vistaCanal(valor); break;
      case "subir": html = vistaSubir(); break;
      case "entrar": html = vistaEntrar(new URLSearchParams(query)); break;
      default: html = vistaNoEncontrada();
    }
  } catch (e) {
    html = `<p class="empty">No se pudo cargar: ${esc(e.message)} <a href="#" onclick="location.reload();return false">Reintentar</a></p>`;
  }
  if (yo !== navegacion) return; // el usuario ya navegó a otra página
  $app.innerHTML = html;
  window.scrollTo(0, 0);
}

// ---------- Eventos ----------
document.getElementById("searchForm").addEventListener("submit", e => {
  e.preventDefault();
  const q = document.getElementById("searchInput").value.trim();
  if (q) location.hash = `#/buscar/${encodeURIComponent(q)}`;
});

async function cerrarSesion() {
  await api("/logout", { method: "POST" }).catch(() => {});
  usuario = null;
  renderTopnav();
  toast("Sesión cerrada");
  location.hash = "#/";
  router();
}

document.addEventListener("click", async e => {
  if (e.target.closest("[data-salir]")) { e.preventDefault(); return cerrarSesion(); }

  const fav = e.target.closest("[data-fav]");
  if (fav) {
    if (!usuario) return pedirSesion("Inicia sesión para guardar favoritos");
    const on = fav.dataset.on !== "1";
    try {
      await api(`/videos/${encodeURIComponent(fav.dataset.fav)}/favorito`, { method: on ? "POST" : "DELETE" });
      const contador = fav.querySelector(".count");
      const n = parseInt(contador.textContent.replace(/\D/g, ""), 10) + (on ? 1 : -1);
      fav.dataset.on = on ? "1" : "0";
      fav.classList.toggle("on", on);
      fav.innerHTML = `${on ? "❤️ En favoritos" : "🤍 Favorito"} <span class="count">${numero(n)}</span>`;
    } catch (err) { toast(err.message); }
    return;
  }

  if (e.target.closest("[data-compartir]")) {
    const url = location.href;
    if (navigator.share) navigator.share({ title: document.title, url }).catch(() => {});
    else navigator.clipboard?.writeText(url).then(() => toast("Enlace copiado"), () => toast(url));
    return;
  }

  const borrar = e.target.closest("[data-borrar]");
  if (borrar && confirm("¿Quitar este video de Musicalica? También se borrarán sus comentarios.")) {
    try {
      await api(`/videos/${encodeURIComponent(borrar.dataset.borrar)}`, { method: "DELETE" });
      toast("Video quitado");
      location.hash = `#/canal/${encodeURIComponent(usuario.nombre)}`;
    } catch (err) { toast(err.message); }
    return;
  }

  const borrarC = e.target.closest("[data-borrar-comentario]");
  if (borrarC && confirm("¿Borrar este comentario?")) {
    try {
      await api(`/comentarios/${borrarC.dataset.borrarComentario}`, { method: "DELETE" });
      borrarC.closest(".comentario").remove();
    } catch (err) { toast(err.message); }
  }
});

$app.addEventListener("input", e => {
  if (e.target.name !== "url") return;
  const id = extraerIdYouTube(e.target.value);
  const prev = document.getElementById("preview");
  prev.hidden = !id;
  if (id) prev.querySelector("img").src = thumb(id);
});

$app.addEventListener("submit", async e => {
  const form = e.target;
  e.preventDefault();
  const f = Object.fromEntries(new FormData(form));
  const err = document.getElementById("formError");
  const mostrar = msg => { if (err) { err.textContent = msg; err.hidden = false; } else toast(msg); };
  const boton = form.querySelector("button[type=submit]");
  boton.disabled = true;

  try {
    if (form.id === "formSubir") {
      const { video } = await api("/videos", { method: "POST", body: { ...f, anio: f.anio ? Number(f.anio) : null } });
      toast("¡Video publicado!");
      location.hash = `#/ver/${video.id}`;
    } else if (form.id === "formAuth") {
      const ruta = form.dataset.modo === "registro" ? "/registro" : "/login";
      ({ usuario } = await api(ruta, { method: "POST", body: f }));
      renderTopnav();
      toast(`¡Hola, ${usuario.nombre}!`);
      const volver = form.dataset.volver;
      location.hash = volver && !volver.startsWith("#/entrar") ? volver : "#/";
    } else if (form.id === "formComentario") {
      const { comentario: c } = await api(`/videos/${encodeURIComponent(form.dataset.video)}/comentarios`, { method: "POST", body: f });
      document.getElementById("listaComentarios").insertAdjacentHTML("afterbegin", comentario(c));
      form.reset();
    }
  } catch (error) {
    if (error.status === 401 && form.id !== "formAuth") { usuario = null; renderTopnav(); return pedirSesion(); }
    if (error.status === 409 && error.datos?.id) {
      mostrar(error.message);
      err?.insertAdjacentHTML("beforeend", ` <a class="link" href="#/ver/${encodeURIComponent(error.datos.id)}">Ver video</a>`);
    } else mostrar(error.message);
  } finally {
    boton.disabled = false;
  }
});

// ---------- Inicio ----------
(async () => {
  try {
    const [g, yo] = await Promise.all([api("/generos"), api("/yo")]);
    GENEROS = g.generos;
    usuario = yo.usuario;
  } catch {
    $app.innerHTML = `<p class="empty">No se pudo conectar con el servidor de Musicalica.</p>`;
    return;
  }
  renderTopnav();
  window.addEventListener("hashchange", router);
  router();
})();
