// Versión gratis (sin servidor): imita la API de Musicalica dentro del navegador.
// El catálogo viene de catalogo.js y los favoritos, Me gusta, vistas y listas
// se guardan en el navegador de cada persona (localStorage).
(() => {
  const { GENEROS, VIDEOS_BASE } = window.CATALOGO;
  const CLAVE = "musicalica.local.v1";

  const vacio = () => ({ vistas: {}, favoritos: [], meGusta: [], listas: [], siguienteLista: 1 });
  let estado;
  try { estado = { ...vacio(), ...JSON.parse(localStorage.getItem(CLAVE)) }; } catch { estado = vacio(); }
  const guardar = () => { try { localStorage.setItem(CLAVE, JSON.stringify(estado)); } catch { /* sin almacenamiento */ } };

  const normalizar = s => String(s).toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
  const ahora = () => new Date().toISOString().slice(0, 19).replace("T", " ");
  const error = (status, mensaje) => Object.assign(new Error(mensaje), { status, datos: { error: mensaje } });

  const video = v => ({
    ...v,
    anio: v.anio ?? null,
    vistas: estado.vistas[v.id] || 0,
    creado: "2000-01-01 00:00:00",
    subidoPor: null,
    favoritos: estado.favoritos.includes(v.id) ? 1 : 0,
    meGusta: estado.meGusta.includes(v.id) ? 1 : 0,
  });
  const buscarVideo = id => {
    const v = VIDEOS_BASE.find(x => x.id === id);
    if (!v) throw error(404, "Video no encontrado.");
    return v;
  };
  const resumenLista = l => ({
    id: l.id, nombre: l.nombre, creado: l.creado, autor: "ti",
    total: l.videos.length, portada: l.videos[0] ?? null,
  });
  const buscarLista = id => {
    const l = estado.listas.find(x => x.id === Number(id));
    if (!l) throw error(404, "Lista no encontrada.");
    return l;
  };
  const alternar = (arr, id, on) => (on ? (arr.includes(id) ? arr : [id, ...arr]) : arr.filter(x => x !== id));

  window.apiLocal = async (rutaCompleta, { method = "GET", body } = {}) => {
    const [ruta, query = ""] = rutaCompleta.split("?");
    const q = new URLSearchParams(query);
    const p = ruta.split("/").filter(Boolean).map(decodeURIComponent);
    const M = method;

    if (p[0] === "generos") return { generos: GENEROS };
    if (p[0] === "yo") return { usuario: { id: 0, nombre: "Tú", local: true } };
    if (p[0] === "logout") return { ok: true };

    if (p[0] === "favoritos") {
      return { videos: estado.favoritos.map(id => VIDEOS_BASE.find(v => v.id === id)).filter(Boolean).map(video) };
    }

    if (p[0] === "videos" && p.length === 1) {
      let lista = VIDEOS_BASE.map(video);
      if (q.get("genero")) lista = lista.filter(v => v.genero === q.get("genero"));
      if (q.get("usuario")) lista = [];
      const texto = normalizar(q.get("q") || "");
      if (texto) {
        lista = lista.filter(v => {
          const g = GENEROS.find(x => x.id === v.genero);
          return normalizar(`${v.titulo} ${v.artista} ${g?.nombre ?? ""} ${g?.region ?? ""}`).includes(texto);
        });
      }
      if (q.get("orden") === "populares") lista = lista.filter(v => v.vistas).sort((a, b) => b.vistas - a.vistas);
      return { videos: lista.slice(0, Number(q.get("limite")) || 200) };
    }

    if (p[0] === "videos" && p[1]) {
      const v = buscarVideo(p[1]);
      if (p.length === 2) {
        return { video: { ...video(v), esFavorito: estado.favoritos.includes(v.id), leGusta: estado.meGusta.includes(v.id), esMio: false } };
      }
      if (p[2] === "vista" && M === "POST") {
        estado.vistas[v.id] = (estado.vistas[v.id] || 0) + 1; guardar();
        return { vistas: estado.vistas[v.id] };
      }
      if (p[2] === "favorito") {
        estado.favoritos = alternar(estado.favoritos, v.id, M === "POST"); guardar();
        return { esFavorito: M === "POST" };
      }
      if (p[2] === "megusta") {
        estado.meGusta = alternar(estado.meGusta, v.id, M === "POST"); guardar();
        return { leGusta: M === "POST", meGusta: M === "POST" ? 1 : 0 };
      }
      if (p[2] === "comentarios") return { comentarios: [] };
    }

    if (p[0] === "listas") {
      if (p.length === 1 && M === "GET") return { listas: [] }; // no hay listas de la comunidad sin servidor
      if (p[1] === "mias") {
        const vid = q.get("video");
        return { listas: [...estado.listas].reverse().map(l => ({ ...resumenLista(l), contiene: !!vid && l.videos.includes(vid) })) };
      }
      if (p.length === 1 && M === "POST") {
        const nombre = String(body?.nombre || "").trim().slice(0, 80);
        if (!nombre) throw error(400, "Ponle un nombre a la lista.");
        const l = { id: estado.siguienteLista++, nombre, creado: ahora(), videos: [] };
        estado.listas.push(l); guardar();
        return { lista: resumenLista(l) };
      }
      const l = buscarLista(p[1]);
      if (p.length === 2) {
        if (M === "GET") {
          return { lista: { ...resumenLista(l), esMia: true }, videos: l.videos.map(id => VIDEOS_BASE.find(v => v.id === id)).filter(Boolean).map(video) };
        }
        if (M === "PATCH") {
          const nombre = String(body?.nombre || "").trim().slice(0, 80);
          if (!nombre) throw error(400, "Ponle un nombre a la lista.");
          l.nombre = nombre; guardar(); return { ok: true };
        }
        if (M === "DELETE") { estado.listas = estado.listas.filter(x => x !== l); guardar(); return { ok: true }; }
      }
      if (p[2] === "videos") {
        if (M === "POST") {
          const vid = buscarVideo(String(body?.videoId || "")).id;
          if (!l.videos.includes(vid)) l.videos.push(vid);
          guardar(); return { ok: true };
        }
        if (M === "DELETE") { l.videos = l.videos.filter(x => x !== p[3]); guardar(); return { ok: true }; }
      }
    }

    throw error(404, "Esta función necesita la versión con servidor.");
  };
})();
