// Musicalica — app de videos de música colombiana (sin servidor, todo en el navegador).

const $app = document.getElementById("app");
const $sidebar = document.getElementById("sidebar");

// ---------- Almacenamiento local ----------
const store = {
  get(key, fallback) {
    try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; }
  },
  set(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* sin almacenamiento */ }
  },
};
const getSubidos = () => store.get("musicalica.subidos", []);
const getFavoritos = () => store.get("musicalica.favoritos", []);
const getVistas = () => store.get("musicalica.vistas", {});

function todosLosVideos() {
  const subidos = getSubidos().map(v => ({ ...v, subido: true }));
  const ids = new Set(subidos.map(v => v.id));
  return [...subidos, ...VIDEOS_BASE.filter(v => !ids.has(v.id))];
}
const generoPorId = id => GENEROS.find(g => g.id === id);

// ---------- Utilidades ----------
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const thumb = id => `https://i.ytimg.com/vi/${encodeURIComponent(id)}/hqdefault.jpg`;
const normalizar = s => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");

function extraerIdYouTube(texto) {
  const t = texto.trim();
  if (/^[\w-]{11}$/.test(t)) return t;
  try {
    const url = new URL(t);
    const host = url.hostname.replace(/^www\.|^m\.|^music\./, "");
    if (host === "youtu.be") return url.pathname.slice(1, 12) || null;
    if (host === "youtube.com" || host === "youtube-nocookie.com") {
      if (url.searchParams.get("v")) return url.searchParams.get("v").slice(0, 11);
      const m = url.pathname.match(/\/(embed|shorts|live|v)\/([\w-]{11})/);
      if (m) return m[2];
    }
  } catch { /* no es URL */ }
  return null;
}

function toast(msg) {
  const el = document.createElement("div");
  el.className = "toast";
  el.textContent = msg;
  document.body.appendChild(el);
  setTimeout(() => el.remove(), 2500);
}

// ---------- Componentes ----------
function tarjeta(v) {
  const g = generoPorId(v.genero);
  return `
    <a class="card" href="#/ver/${encodeURIComponent(v.id)}">
      <div class="thumb">
        <img src="${thumb(v.id)}" alt="" loading="lazy" />
        ${g ? `<span class="badge" style="background:${g.color}">${esc(g.nombre)}</span>` : ""}
      </div>
      <div>
        <h4>${esc(v.titulo)}</h4>
        <div class="meta">${esc(v.artista)}${v.anio ? " · " + esc(v.anio) : ""}${v.subido ? " · Subido por ti" : ""}</div>
      </div>
    </a>`;
}
const grid = videos => videos.length
  ? `<div class="grid">${videos.map(tarjeta).join("")}</div>`
  : `<p class="empty">Todavía no hay videos aquí. <a href="#/subir">¡Sube el primero!</a></p>`;

function chips(activo) {
  return `<div class="chips">
    <a class="chip ${!activo ? "active" : ""}" href="#/">Todos</a>
    ${GENEROS.map(g => `<a class="chip ${activo === g.id ? "active" : ""}" href="#/genero/${g.id}">${esc(g.nombre)}</a>`).join("")}
  </div>`;
}

function renderSidebar(ruta) {
  const link = (href, icono, texto) =>
    `<a href="${href}" class="${ruta === href ? "active" : ""}">${icono}<span>${texto}</span></a>`;
  $sidebar.innerHTML = `
    ${link("#/", "🏠", "Inicio")}
    ${link("#/favoritos", "❤️", "Favoritos")}
    ${link("#/subir", "➕", "Subir video")}
    <h3>Ritmos colombianos</h3>
    ${GENEROS.map(g => link(`#/genero/${g.id}`, `<span class="dot" style="background:${g.color}"></span>`, esc(g.nombre))).join("")}
  `;
}

// ---------- Vistas ----------
function vistaInicio() {
  const videos = todosLosVideos();
  const secciones = GENEROS
    .map(g => ({ g, lista: videos.filter(v => v.genero === g.id) }))
    .filter(s => s.lista.length);
  document.title = "Musicalica — Música colombiana";
  return chips(null) + secciones.map(({ g, lista }) => `
    <h2 class="section-title">
      <span class="dot" style="background:${g.color}"></span>${esc(g.nombre)}
      <a href="#/genero/${g.id}">Ver todo (${lista.length}) →</a>
    </h2>
    ${grid(lista.slice(0, 4))}
  `).join("");
}

function vistaGenero(id) {
  const g = generoPorId(id);
  if (!g) return vistaNoEncontrada();
  document.title = `${g.nombre} — Musicalica`;
  const lista = todosLosVideos().filter(v => v.genero === id);
  return chips(id) + `
    <section class="hero" style="background:linear-gradient(135deg, ${g.color}, #111)">
      <h1>${esc(g.nombre)}</h1>
      <div class="region">📍 ${esc(g.region)}</div>
      <p>${esc(g.descripcion)}</p>
    </section>
    ${grid(lista)}`;
}

function vistaVer(id) {
  const videos = todosLosVideos();
  const v = videos.find(x => x.id === id);
  if (!v) return vistaNoEncontrada();
  const g = generoPorId(v.genero);
  document.title = `${v.titulo} — Musicalica`;

  const vistas = getVistas();
  vistas[id] = (vistas[id] || 0) + 1;
  store.set("musicalica.vistas", vistas);

  const esFav = getFavoritos().includes(id);
  const relacionados = [
    ...videos.filter(x => x.id !== id && x.genero === v.genero),
    ...videos.filter(x => x.id !== id && x.genero !== v.genero).sort(() => Math.random() - 0.5),
  ].slice(0, 12);

  return `
    <div class="watch">
      <div>
        <div class="player">
          <iframe src="https://www.youtube-nocookie.com/embed/${encodeURIComponent(id)}?autoplay=1&rel=0"
            title="${esc(v.titulo)}" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
            referrerpolicy="strict-origin-when-cross-origin" allowfullscreen></iframe>
        </div>
        <h1>${esc(v.titulo)}</h1>
        <div class="watch-actions">
          <span class="artist">${esc(v.artista)}</span>
          <button class="btn ${esFav ? "on" : ""}" data-fav="${esc(id)}">${esFav ? "❤️ En favoritos" : "🤍 Favorito"}</button>
          <button class="btn" data-compartir>🔗 Compartir</button>
          <a class="btn" href="https://www.youtube.com/watch?v=${encodeURIComponent(id)}" target="_blank" rel="noopener">▶ Ver en YouTube</a>
          ${v.subido ? `<button class="btn danger" data-borrar="${esc(id)}">🗑 Quitar</button>` : ""}
        </div>
        <div class="info-box">
          ${vistas[id]} ${vistas[id] === 1 ? "reproducción" : "reproducciones"} en este dispositivo
          ${v.anio ? ` · ${esc(v.anio)}` : ""}<br/>
          ${g ? `<strong><a href="#/genero/${g.id}" style="color:${g.color}">${esc(g.nombre)}</a></strong> · ${esc(g.region)}<br/>${esc(g.descripcion)}` : ""}
        </div>
      </div>
      <aside class="related">
        ${relacionados.map(tarjeta).join("")}
      </aside>
    </div>`;
}

function vistaBuscar(q) {
  const nq = normalizar(q);
  const lista = todosLosVideos().filter(v => {
    const g = generoPorId(v.genero);
    return normalizar(`${v.titulo} ${v.artista} ${g?.nombre ?? ""} ${g?.region ?? ""}`).includes(nq);
  });
  document.title = `${q} — Musicalica`;
  return `<h2 class="section-title">Resultados para “${esc(q)}” (${lista.length})</h2>` +
    (lista.length ? grid(lista) : `<p class="empty">No encontramos nada. Prueba con otro artista o ritmo, o <a href="#/subir">sube el video</a>.</p>`);
}

function vistaFavoritos() {
  const favs = getFavoritos();
  const videos = todosLosVideos();
  const lista = favs.map(id => videos.find(v => v.id === id)).filter(Boolean);
  document.title = "Favoritos — Musicalica";
  return `<h2 class="section-title">❤️ Tus favoritos</h2>` +
    (lista.length ? grid(lista) : `<p class="empty">Aún no tienes favoritos. Abre un video y toca 🤍 Favorito.</p>`);
}

function vistaSubir() {
  document.title = "Subir video — Musicalica";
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
      <p class="hint">Los videos que subas se guardan en este navegador.</p>
    </form>`;
}

function vistaNoEncontrada() {
  document.title = "No encontrado — Musicalica";
  return `<p class="empty">No encontramos esta página. <a href="#/">Volver al inicio</a></p>`;
}

// ---------- Enrutador ----------
function router() {
  const hash = location.hash || "#/";
  const [, seccion, param] = hash.split("/");
  const valor = param ? decodeURIComponent(param) : "";
  renderSidebar(seccion === "genero" ? `#/genero/${valor}` : `#/${seccion || ""}`);

  let html;
  switch (seccion) {
    case "": case undefined: html = vistaInicio(); break;
    case "genero": html = vistaGenero(valor); break;
    case "ver": html = vistaVer(valor); break;
    case "buscar": html = vistaBuscar(valor); break;
    case "favoritos": html = vistaFavoritos(); break;
    case "subir": html = vistaSubir(); break;
    default: html = vistaNoEncontrada();
  }
  $app.innerHTML = html;
  window.scrollTo(0, 0);
  if (seccion !== "buscar") document.getElementById("searchInput").value = "";
}

// ---------- Eventos ----------
document.getElementById("searchForm").addEventListener("submit", e => {
  e.preventDefault();
  const q = document.getElementById("searchInput").value.trim();
  if (q) location.hash = `#/buscar/${encodeURIComponent(q)}`;
});

$app.addEventListener("click", e => {
  const fav = e.target.closest("[data-fav]");
  if (fav) {
    const id = fav.dataset.fav;
    let favs = getFavoritos();
    const on = !favs.includes(id);
    favs = on ? [id, ...favs] : favs.filter(x => x !== id);
    store.set("musicalica.favoritos", favs);
    fav.classList.toggle("on", on);
    fav.textContent = on ? "❤️ En favoritos" : "🤍 Favorito";
    return;
  }
  if (e.target.closest("[data-compartir]")) {
    const url = location.href;
    if (navigator.share) navigator.share({ title: document.title, url }).catch(() => {});
    else navigator.clipboard?.writeText(url).then(() => toast("Enlace copiado"), () => toast(url));
    return;
  }
  const borrar = e.target.closest("[data-borrar]");
  if (borrar && confirm("¿Quitar este video de Musicalica?")) {
    const id = borrar.dataset.borrar;
    store.set("musicalica.subidos", getSubidos().filter(v => v.id !== id));
    store.set("musicalica.favoritos", getFavoritos().filter(x => x !== id));
    toast("Video quitado");
    location.hash = "#/";
  }
});

$app.addEventListener("input", e => {
  if (e.target.name !== "url") return;
  const id = extraerIdYouTube(e.target.value);
  const prev = document.getElementById("preview");
  prev.hidden = !id;
  if (id) prev.querySelector("img").src = thumb(id);
});

$app.addEventListener("submit", e => {
  if (e.target.id !== "formSubir") return;
  e.preventDefault();
  const f = new FormData(e.target);
  const err = document.getElementById("formError");
  const mostrar = msg => { err.textContent = msg; err.hidden = false; };

  const id = extraerIdYouTube(f.get("url") || "");
  const titulo = (f.get("titulo") || "").trim();
  const artista = (f.get("artista") || "").trim();
  const genero = f.get("genero");
  const anio = parseInt(f.get("anio"), 10) || undefined;

  if (!id) return mostrar("Ese enlace no parece un video de YouTube.");
  if (!titulo || !artista) return mostrar("Escribe el título y el artista.");
  if (!generoPorId(genero)) return mostrar("Elige el ritmo colombiano del video.");
  if (todosLosVideos().some(v => v.id === id)) return mostrar("Ese video ya está en Musicalica.");

  store.set("musicalica.subidos", [{ id, titulo, artista, genero, anio }, ...getSubidos()]);
  toast("¡Video publicado!");
  location.hash = `#/ver/${id}`;
});

window.addEventListener("hashchange", router);
router();
