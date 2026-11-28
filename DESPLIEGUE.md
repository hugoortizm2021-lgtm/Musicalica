# Publicar Musicalica en internet 🚀

Esta guía explica cómo poner Musicalica en línea para que cualquier persona la use desde su celular o computador.

> **Importante:** Musicalica guarda usuarios, videos, listas y comentarios en una base de datos (un archivo).
> El servicio donde la publiques debe tener **disco persistente**; si no, se borra todo cada vez que el servidor se reinicia.

---

## Opción recomendada: Render

> Hoy `render.yaml` publica la **versión gratis** (sitio estático de la carpeta `docs/`).
> Para la versión completa de pago, renombra `render.pago.yaml` a `render.yaml`.

### Costo aproximado
- Plan **Starter**: unos **US$7 al mes**.
- Disco de 1 GB: unos **US$0,25 al mes**. Alcanza para muchísimos usuarios, porque los videos están en YouTube y la base de datos solo guarda textos.

Confirma los precios actuales en https://render.com/pricing antes de empezar.

### Pasos
1. **Crea la cuenta:** entra a https://render.com y regístrate con **"Sign up with GitHub"**, usando la cuenta dueña del repositorio `Musicalica`.
2. **Crea el servicio:** en el panel, toca **New → Blueprint**.
3. **Conecta el repositorio:** elige `Musicalica`. Si no aparece, toca **"Configure account"** y dale permiso a Render para ese repositorio.
4. **Elige la rama** donde está el código. Hoy es `ccr-f2e61550-chcv0z`.
5. **Revisa y aplica:** Render mostrará un servicio web llamado **musicalica**, con un disco de 1 GB. Toca **Apply** y agrega una tarjeta si te la pide.
6. **Espera de 2 a 5 minutos:** cuando diga **"Live"**, arriba aparece la dirección de tu app, algo como `https://musicalica.onrender.com`. ¡Ya está publicada! 🎉
7. **Pruébala:** abre la dirección, crea tu cuenta y sube un video.

### Actualizaciones automáticas
Cada vez que se suban cambios a la rama elegida en GitHub, Render vuelve a publicar la app sola. Los datos no se pierden porque están en el disco.

### Tener tu propio dominio (opcional)
Si compras un dominio, por ejemplo `musicalica.co`:
1. En Render, entra al servicio → **Settings → Custom Domains → Add**.
2. Escribe el dominio y copia los registros DNS que te muestra Render en la página donde compraste el dominio.

Render da el certificado HTTPS gratis.

### Probar gratis primero (sin guardar datos)
Si solo quieres verla funcionando antes de pagar, haz estos cambios en `render.yaml`:
- cambia `plan: starter` por `plan: free`;
- borra el bloque `disk:` completo.

Ten en cuenta que **en el plan gratis se borran los usuarios y videos subidos cada vez que el servidor se reinicia o se actualiza**. Además, la app "se duerme" si nadie la usa y tarda unos segundos en despertar. El catálogo inicial de 46 videos sí aparece siempre.

---

## Alternativa: Railway u otro servicio con Docker

El proyecto incluye un `Dockerfile`, así que funciona en cualquier servicio que use Docker.

En **Railway** (https://railway.app):
1. Entra con tu cuenta de GitHub y toca **New Project → Deploy from GitHub repo**, luego elige `Musicalica`.
2. Railway detecta el `Dockerfile` solo.
3. En el servicio, ve a **Settings → Volumes → New Volume** y móntalo en la ruta **`/data`**.
4. En **Settings → Networking**, toca **Generate Domain** para obtener la dirección pública.

---

## Copias de seguridad

Todo lo importante está en un solo archivo: `musicalica.db`.
- En **Render** está en `/var/data/musicalica.db`. Render saca copias automáticas del disco una vez al día.
- En **Docker o Railway** está en el volumen montado en `/data`.

## Variables de configuración

| Variable   | Para qué sirve                        | Valor en Render             |
|------------|---------------------------------------|-----------------------------|
| `PORT`     | Puerto del servidor (lo pone Render)  | automático                  |
| `DB_PATH`  | Dónde se guarda la base de datos      | `/var/data/musicalica.db`   |
| `NODE_ENV` | Modo producción                       | `production`                |

## ¿Algo salió mal?

- **Para ver los mensajes del servidor:** en Render, entra al servicio → **Logs**.
- **Para saber si la app está viva:** abre `https://TU-DIRECCION/api/salud`. Debe responder `{"ok":true}`.
