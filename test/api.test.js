// Pruebas de la API: `npm test`
const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");
const { crearApp, extraerIdYouTube } = require("../servidor/app");

let server, base;

before(async () => {
  server = crearApp({ rutaDb: ":memory:" }).listen(0);
  await new Promise(r => server.once("listening", r));
  base = `http://127.0.0.1:${server.address().port}`;
});
after(() => server.close());

// Cliente con su propia cookie de sesión (simula un navegador).
function cliente() {
  let cookie = "";
  return async (ruta, { method = "GET", body } = {}) => {
    const res = await fetch(base + "/api" + ruta, {
      method,
      headers: { ...(body ? { "Content-Type": "application/json" } : {}), ...(cookie ? { Cookie: cookie } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    });
    const set = res.headers.get("set-cookie");
    if (set) cookie = set.split(";")[0];
    return { status: res.status, datos: await res.json() };
  };
}

test("extrae el id de distintos enlaces de YouTube", () => {
  for (const url of [
    "https://www.youtube.com/watch?v=abcdefghijk",
    "https://youtu.be/abcdefghijk?t=10",
    "https://m.youtube.com/watch?v=abcdefghijk&list=x",
    "https://music.youtube.com/watch?v=abcdefghijk",
    "https://www.youtube.com/shorts/abcdefghijk",
    "abcdefghijk",
  ]) assert.equal(extraerIdYouTube(url), "abcdefghijk", url);
  assert.equal(extraerIdYouTube("https://vimeo.com/123"), null);
  assert.equal(extraerIdYouTube("hola"), null);
});

test("el catálogo inicial y los géneros están disponibles", async () => {
  const api = cliente();
  const { datos: g } = await api("/generos");
  assert.ok(g.generos.some(x => x.id === "vallenato"));
  const { datos } = await api("/videos?genero=vallenato");
  assert.ok(datos.videos.length >= 5);
  assert.ok(datos.videos.every(v => v.genero === "vallenato"));
});

test("la búsqueda ignora tildes y mayúsculas", async () => {
  const { datos } = await cliente()("/videos?q=TOTO%20LA%20MOMPOSINA");
  assert.ok(datos.videos.length >= 1);
  const { datos: d2 } = await cliente()("/videos?q=dario%20gomez");
  assert.ok(d2.videos.some(v => v.artista === "Darío Gómez"));
});

test("registro, sesión y cierre de sesión", async () => {
  const api = cliente();
  assert.equal((await api("/registro", { method: "POST", body: { nombre: "ab", password: "123456" } })).status, 400);
  assert.equal((await api("/registro", { method: "POST", body: { nombre: "maria", password: "123" } })).status, 400);

  const r = await api("/registro", { method: "POST", body: { nombre: "maria", password: "secreta123" } });
  assert.equal(r.status, 201);
  assert.equal((await api("/yo")).datos.usuario.nombre, "maria");
  assert.equal((await api("/registro", { method: "POST", body: { nombre: "MARIA", password: "otra1234" } })).status, 409);

  await api("/logout", { method: "POST" });
  assert.equal((await api("/yo")).datos.usuario, null);

  assert.equal((await api("/login", { method: "POST", body: { nombre: "maria", password: "mala" } })).status, 401);
  assert.equal((await api("/login", { method: "POST", body: { nombre: "maria", password: "secreta123" } })).status, 200);
  assert.equal((await api("/yo")).datos.usuario.nombre, "maria");
});

test("subir videos: requiere sesión, valida datos y todos lo ven", async () => {
  const anonimo = cliente();
  const body = { url: "https://youtu.be/AAAAAAAAAAA", titulo: "La Gota Fría", artista: "Carlos Vives", genero: "vallenato", anio: 1993 };
  assert.equal((await anonimo("/videos", { method: "POST", body })).status, 401);

  const juan = cliente();
  await juan("/registro", { method: "POST", body: { nombre: "juan", password: "secreta123" } });
  assert.equal((await juan("/videos", { method: "POST", body: { ...body, url: "https://vimeo.com/1" } })).status, 400);
  assert.equal((await juan("/videos", { method: "POST", body: { ...body, genero: "kpop" } })).status, 400);
  assert.equal((await juan("/videos", { method: "POST", body: { ...body, titulo: "" } })).status, 400);

  const r = await juan("/videos", { method: "POST", body });
  assert.equal(r.status, 201);
  assert.equal(r.datos.video.subidoPor, "juan");
  assert.equal((await juan("/videos", { method: "POST", body })).status, 409);

  // Otro visitante sin cuenta ve el video subido por juan.
  const { datos } = await anonimo("/videos/AAAAAAAAAAA");
  assert.equal(datos.video.titulo, "La Gota Fría");
  assert.equal(datos.video.esMio, false);
  const { datos: canal } = await anonimo("/videos?usuario=juan");
  assert.equal(canal.videos.length, 1);

  // Solo el dueño puede quitarlo.
  const pedro = cliente();
  await pedro("/registro", { method: "POST", body: { nombre: "pedro", password: "secreta123" } });
  assert.equal((await pedro("/videos/AAAAAAAAAAA", { method: "DELETE" })).status, 403);
  assert.equal((await juan("/videos/AAAAAAAAAAA", { method: "DELETE" })).status, 200);
  assert.equal((await anonimo("/videos/AAAAAAAAAAA")).status, 404);
});

test("los videos del catálogo inicial no se pueden borrar", async () => {
  const api = cliente();
  await api("/registro", { method: "POST", body: { nombre: "ana", password: "secreta123" } });
  assert.equal((await api("/videos/-QkmEVNA-fo", { method: "DELETE" })).status, 403);
});

test("vistas, favoritos y comentarios", async () => {
  const api = cliente();
  await api("/registro", { method: "POST", body: { nombre: "luis", password: "secreta123" } });
  const id = "_sOav6GrLr8";

  const v1 = (await api(`/videos/${id}/vista`, { method: "POST" })).datos.vistas;
  const v2 = (await api(`/videos/${id}/vista`, { method: "POST" })).datos.vistas;
  assert.equal(v2, v1 + 1);

  assert.equal((await cliente()(`/videos/${id}/favorito`, { method: "POST" })).status, 401);
  await api(`/videos/${id}/favorito`, { method: "POST" });
  assert.equal((await api(`/videos/${id}`)).datos.video.esFavorito, true);
  assert.equal((await api("/favoritos")).datos.videos[0].id, id);
  await api(`/videos/${id}/favorito`, { method: "DELETE" });
  assert.equal((await api("/favoritos")).datos.videos.length, 0);

  assert.equal((await api(`/videos/${id}/comentarios`, { method: "POST", body: { texto: "  " } })).status, 400);
  const c = await api(`/videos/${id}/comentarios`, { method: "POST", body: { texto: "¡Qué viva la cumbia!" } });
  assert.equal(c.status, 201);
  const lista = (await cliente()(`/videos/${id}/comentarios`)).datos.comentarios;
  assert.equal(lista[0].texto, "¡Qué viva la cumbia!");
  assert.equal(lista[0].autor, "luis");
  assert.equal(lista[0].esMio, false);

  const otro = cliente();
  await otro("/registro", { method: "POST", body: { nombre: "otro", password: "secreta123" } });
  assert.equal((await otro(`/comentarios/${c.datos.comentario.id}`, { method: "DELETE" })).status, 404);
  assert.equal((await api(`/comentarios/${c.datos.comentario.id}`, { method: "DELETE" })).status, 200);
});

test("rechaza peticiones que no son JSON y rutas desconocidas", async () => {
  const res = await fetch(base + "/api/login", {
    method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: "nombre=a&password=b",
  });
  assert.equal(res.status, 415);
  assert.equal((await cliente()("/nada")).status, 404);
});
