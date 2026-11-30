# Agartha

Juego de losetas medieval para jugar online entre amigos: creás una sala, pasás el link y juegan por turnos o en vivo (con reloj).

## Jugar en tu compu
```
npm install
npm run jugar        # compila y levanta el servidor en http://localhost:3000
```

## Desarrollo
```
npm run dev          # servidor + página (http://localhost:3000)
npm test             # tests del motor, del servidor y de las expansiones
```
- `src/engine` — reglas: losetas, colocación, construcciones, puntuación, Río, Abad, seguidor grande, Posadas y Catedrales, Comerciantes y Constructores
- `src/server` — salas online (Socket.IO), modo en vivo con reloj
- `src/client` — interfaz (React); `art/paint.ts` pinta las losetas, `audio/` música y efectos
- `http://localhost:3000/#losetas` — galería de todas las losetas

## Publicar en Render (gratis)
[![Deploy to Render](https://render.com/images/deploy-to-render-button.svg)](https://render.com/deploy?repo=https://github.com/Patoje/Agartha)

El archivo `render.yaml` ya tiene la configuración:
- Build: `npm install --include=dev && npm run build`
- Start: `npm start`
- Health check: `/salud`

En Render: **New → Blueprint** (o **Web Service**) → elegir este repositorio → crear. Cada `git push` a `main` vuelve a publicar.
En el plan gratis el servicio se duerme tras 15 minutos sin uso (el primero en entrar espera ~1 minuto) y las partidas guardadas se pierden si se reinicia.

## Créditos de la música
Descargada de chosic.com, con licencias libres:
- Alexander Nakarada — One Bard Band, Tavern Brawl (ft. Kevin MacLeod), Forest Walk, Adventure, Now We Ride (CC BY 4.0)
- RandomMind — The Old Tower Inn, King's Feast, Market Day, Exploration, Rejoicing (CC0)
- Darren Curtis — Fireside Tales, Ale And Anecdotes, A Robust Crew (CC BY 3.0)
- Keys of Moon — Minstrel's Song (CC BY 4.0)
- PeriTune — Bustling Village (CC BY 4.0)

Licencias: https://creativecommons.org/licenses/by/4.0/ · https://creativecommons.org/licenses/by/3.0/ · https://creativecommons.org/publicdomain/zero/1.0/
