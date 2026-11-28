# Musicalica 🇨🇴

Una aplicación tipo YouTube dedicada **solo a la música colombiana**: vallenato, cumbia, porro, salsa caleña, champeta, música del Pacífico, joropo llanero, bambuco, carranga, música popular, bullerengue y más.

## Funciones
- Inicio con secciones por ritmo y filtros rápidos (chips)
- Página de cada ritmo con su región e historia
- Reproductor de video (YouTube embebido) con videos relacionados
- Búsqueda por canción, artista, ritmo o región (ignora tildes)
- Favoritos y contador de reproducciones
- **Subir videos**: pega un enlace de YouTube, elige el ritmo y publícalo
- Diseño adaptable a celular y modo oscuro/claro automático

## Cómo usarla
No necesita instalación. Abre `index.html` en el navegador, o sírvela localmente:

```bash
python3 -m http.server 8000
# luego abre http://localhost:8000
```

También se puede publicar gratis con GitHub Pages.

## Estructura
- `index.html` — estructura de la página
- `styles.css` — estilos
- `data.js` — ritmos colombianos y catálogo inicial de videos (edítalo para agregar más)
- `app.js` — lógica: navegación, búsqueda, reproductor, favoritos y subida

> Nota: los videos subidos y los favoritos se guardan en el navegador de cada persona (localStorage).
> Para que todos vean los videos de todos, el siguiente paso sería agregar un servidor con base de datos y cuentas de usuario.
