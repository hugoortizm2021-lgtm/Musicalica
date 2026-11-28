# Musicalica 🇨🇴

[![Publicar en Render](https://render.com/images/deploy-to-render-button.svg)](https://render.com/deploy?repo=https://github.com/hugoortizm2021-lgtm/Musicalica)

Una aplicación tipo YouTube dedicada **solo a la música colombiana**: vallenato, cumbia, porro, salsa caleña, champeta, música del Pacífico, joropo llanero, bambuco, carranga, música popular, bullerengue y más.

## Funciones
- **Cuentas de usuario**: registro e inicio de sesión (contraseñas cifradas)
- **Subir videos**: pega un enlace de YouTube, elige el ritmo y publícalo — **todos los usuarios lo ven**
- **Canal** de cada usuario con sus videos y vistas totales
- **Comentarios** en cada video
- **Me gusta** 👍 y **Favoritos** ❤️ guardados en tu cuenta, y contador de vistas compartido
- **Listas de reproducción**: crea tus listas, guárdales videos y compártelas; se reproducen seguidas
- **Reproducir todo** un ritmo (por ejemplo, todo el vallenato) con cola y paso automático al siguiente video
- Secciones por ritmo, "Subidos recientemente" y "Más vistos"
- Búsqueda por canción, artista, ritmo, región o usuario (ignora tildes)
- Diseño adaptable a celular y modo oscuro/claro automático

## Requisitos
- [Node.js](https://nodejs.org) 22.13 o más reciente (trae SQLite incluido, no hace falta instalar una base de datos)

## Cómo ejecutarla
```bash
npm install
npm start
# abre http://localhost:3000
```

La base de datos se crea sola en `datos/musicalica.db` con el catálogo inicial de videos.

Variables opcionales:
| Variable  | Para qué sirve                         | Por defecto            |
|-----------|----------------------------------------|------------------------|
| `PORT`    | Puerto del servidor                    | `3000`                 |
| `DB_PATH` | Ruta del archivo de la base de datos   | `datos/musicalica.db`  |

## Pruebas
```bash
npm test
```

## Estructura
```
public/             Página web (lo que ve el usuario)
  index.html
  styles.css
  app.js            Navegación, reproductor, formularios
servidor/
  index.js          Arranca el servidor
  app.js            API: cuentas, videos, favoritos, comentarios
  db.js             Tablas de la base de datos (SQLite)
  catalogo.js       Ritmos colombianos y videos iniciales (edítalo para agregar más)
test/               Pruebas automáticas de la API
```

## Publicarla en internet
Sigue la guía paso a paso en **[DESPLIEGUE.md](DESPLIEGUE.md)**. El proyecto ya trae lo necesario:
- `render.yaml` para publicarla en **Render** con un disco persistente
- `Dockerfile` para Railway, Fly.io o cualquier servidor con Docker
