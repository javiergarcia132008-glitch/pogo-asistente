<div align="center">

<img src="docs/hero.jpg" alt="Asistente PoGo: eventos, counters, plan de pases y avisos push para Pokémon GO" width="100%">

# Asistente PoGo

**Tu copiloto de Pokémon GO en el iPhone.** Eventos en directo, mejores counters, un plan de pases de incursión hecho a tu medida y avisos push justo cuando importan.

[![Publicar](https://github.com/javiergarcia132008-glitch/pogo-asistente/actions/workflows/deploy.yml/badge.svg)](https://github.com/javiergarcia132008-glitch/pogo-asistente/actions/workflows/deploy.yml)
![Tests](https://img.shields.io/badge/tests-41%20passing-15803d?logo=vitest&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178c6?logo=typescript&logoColor=white)
![Preact](https://img.shields.io/badge/Preact-11-673ab8?logo=preact&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-8-646cff?logo=vite&logoColor=white)
![Cloudflare Workers](https://img.shields.io/badge/Cloudflare-Workers-f38020?logo=cloudflare&logoColor=white)
![PWA](https://img.shields.io/badge/PWA-iOS%20ready-c42b0a?logo=pwa&logoColor=white)
![Bundle](https://img.shields.io/badge/bundle-37%20KB%20gzip-0f172a)
[![License: MIT](https://img.shields.io/badge/license-MIT-yellow)](LICENSE)

**[Abrir la app](https://javiergarcia132008-glitch.github.io/pogo-asistente/)** · [Cómo instalarla](#-instalación-en-iphone) · [Arquitectura](#-arquitectura)

</div>

---

## ✨ Qué hace

| | |
|---|---|
| 📅 **Eventos en directo** | Todo lo que está en curso y lo que viene, agrupado por semanas y puntuado como *Imprescindible*, *Recomendado* u opcional según tu forma de jugar. |
| 🎟️ **Plan de pases** | Reparte tu pase gratis diario (haciendo de anfitrión), tus pases premium y los remotos que puedes comprar con monedas de gimnasio entre los mejores jefes de los próximos 7 días, con la probabilidad de shiny de cada uno. |
| ⚔️ **Counters calculados** | Ranking de atacantes por tipo y contra cada jefe, calculado en el propio móvil con un modelo DPS/TDO a partir de los datos actuales del juego. |
| 🔔 **Avisos push** | La víspera a las 20:00 y 1 h antes de lo imprescindible, lo que está a punto de acabar y los códigos de regalo nuevos. Con horas de silencio. |
| 🧑‍🚀 **Tu cuenta, sin riesgos** | Lista rápida de tus atacantes, qué subir primero, shinies y Pokédex pendientes, cadenas de búsqueda para pegar en el juego e importación opcional del CSV de Poke Genie. Nunca pide tu cuenta. |
| 📈 **Nivel 41 → 80** | XP que te falta, tu ritmo real y fecha estimada para cada hito, más las tareas de los niveles 71–80. |
| 💶 **Gasto con cabeza** | Presupuesto mensual, qué rinde más por cada euro y un plan para el mes según los eventos que vienen. |
| 🎁 **Promociones** | Códigos y ofertas temporales revisados automáticamente cada 3 días. |

## 📱 Capturas

<div align="center">
<img src="docs/screens/hoy-dark.png" width="23%" alt="Hoy, modo oscuro">
<img src="docs/screens/raids-light.png" width="23%" alt="Plan de pases, modo claro">
<img src="docs/screens/eventos-light.png" width="23%" alt="Eventos, modo claro">
<img src="docs/screens/gasto-dark.png" width="23%" alt="Gasto, modo oscuro">
</div>

<sub>Las imágenes del juego aparecen como recuadros grises en las capturas: el arte pertenece a Niantic y The Pokémon Company y no se incluye en este repositorio.</sub>

## 📲 Instalación en iPhone

1. Abre **[la app](https://javiergarcia132008-glitch.github.io/pogo-asistente/)** en **Safari**.
2. Pulsa **Compartir** → **Añadir a pantalla de inicio**.
3. Ábrela desde el icono y, en **Ajustes**, activa los avisos.

Sin App Store, sin cuenta de desarrollador y con actualizaciones automáticas.

## 🏗️ Arquitectura

```mermaid
flowchart LR
    subgraph F["Fuentes públicas"]
        SD[ScrapedDuck<br/>eventos · jefes · huevos]
        GM[pokemon-resources<br/>stats y movimientos]
        PR[promos.json<br/>revisado cada 3 días]
    end
    subgraph M["iPhone"]
        APP[PWA · Preact<br/>motor de cálculo]
        IDB[(IndexedDB<br/>tus datos)]
        SW[Service Worker<br/>offline + push]
    end
    subgraph C["Cloudflare"]
        W[Worker · cron 15 min]
        KV[(KV<br/>suscripción + prefs)]
    end
    SD -- cada 3 h --> APP
    GM -- 1 vez al día --> APP
    PR --> APP
    APP <--> IDB
    APP -- prioridad de eventos --> W
    SD -- cada 3 h --> W
    W <--> KV
    W -- Web Push cifrado --> SW
```

- **Motor puro y testeado** (`src/engine`): tabla de tipos, CPM, simulación DPS/TDO con *ER = (DPS³·TDO)^¼*, rankings, prioridad de eventos y jefes, plan de pases, previsión de XP y plan de gasto.
- **Datos locales primero**: caché en IndexedDB y como mucho una descarga cada 3 horas, para cuidar los servicios gratuitos de los que bebe.
- **Web Push sin dependencias**: cifrado `aes128gcm` (RFC 8291) y firma VAPID (RFC 8292) con WebCrypto, verificados en los tests contra la implementación de referencia [`http_ece`](https://github.com/martinthomson/encrypted-content-encoding).
- **Sistema de diseño propio**: tokens semánticos, modo claro/oscuro con `light-dark()`, contraste AA verificado, objetivos táctiles de 44 px y `prefers-reduced-motion`.
- **CI/CD**: cada push a `main` pasa los tests, compila y se publica en GitHub Pages con GitHub Actions.

## 🔒 Privacidad y seguridad

- **Cero riesgo de baneo**: no se conecta a los servidores del juego ni pide credenciales. Solo usa datos públicos y lo que tú apuntas.
- Tus datos viven en tu iPhone. El servicio de avisos solo guarda la dirección de envío push y tus preferencias.
- El servicio acepta peticiones únicamente desde la app, admite como máximo 10 dispositivos, valida los endpoints push y autentica cada suscripción con un token (del que solo guarda el hash).
- Tipografías alojadas en la propia app: ninguna petición a Google Fonts.

## 🛠️ Desarrollo

```sh
npm ci --ignore-scripts
npm run dev       # servidor local
npm test          # 41 tests: motor de la app y servicio de avisos
npm run build     # build de producción en dist/
```

Servicio de avisos (`worker/`):

```sh
cd worker
npm ci --ignore-scripts
WRANGLER_SEND_METRICS=false npx wrangler deploy
```

<details>
<summary>Estructura del proyecto</summary>

```
src/
  engine/   cálculo puro (tipos, combate, colección, fechas, XP, pases, gasto) + tests
  data/     fuentes, caché local y push
  state/    estado global con signals
  ui/       tokens, estilos y componentes del sistema de diseño
  views/    Hoy · Eventos · Incursiones · Mi cuenta · Gasto · Ajustes
worker/     Cloudflare Worker de avisos (Web Push + cron)
public/     manifest, iconos y service worker
docs/       imágenes del README
design-system/  sistema de diseño (MASTER.md)
```

</details>

## 🙏 Créditos

- Eventos: [Leek Duck](https://leekduck.com) vía [ScrapedDuck](https://github.com/bigfoott/ScrapedDuck).
- Estadísticas: [pokemon-resources](https://github.com/mgrann03/pokemon-resources) ([DialgaDex](https://github.com/mgrann03/dialgadex)).
- Calendarios: [GO Calendar](https://github.com/othyn/go-calendar). Sprites: [PokeAPI](https://github.com/PokeAPI/sprites).
- Tipografías [Fredoka](https://fonts.google.com/specimen/Fredoka) y [Nunito](https://fonts.google.com/specimen/Nunito) (SIL OFL, vía Fontsource). Iconos al estilo [Lucide](https://lucide.dev) (ISC).

## ⚖️ Aviso legal

Proyecto personal y sin ánimo de lucro. **No está afiliado ni respaldado por Niantic, Scopely, Nintendo, Creatures, Game Freak ni The Pokémon Company.** Pokémon y Pokémon GO son marcas de sus respectivos propietarios.

El código se publica bajo licencia [MIT](LICENSE).
