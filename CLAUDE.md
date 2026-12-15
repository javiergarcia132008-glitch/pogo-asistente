# Asistente PoGo — instrucciones para Claude

App web instalable (PWA) para iPhone que avisa de todos los eventos de Pokémon GO y recomienda cómo maximizar la cuenta del usuario. Responde siempre en **español de España**.

## Reglas que no se rompen
- **Nada que se conecte a los servidores de Niantic/Scopely ni que inicie sesión con la cuenta del juego** (riesgo de baneo). Solo datos públicos y lo que el usuario introduce a mano o exporta él mismo (CSV de Poke Genie).
- **No escribir datos del juego a mano en el código** (jefes, eventos, stats, movimientos): siempre de las fuentes en directo. Excepción: tablas estables de mecánicas (tabla de tipos, CPM, XP por nivel) con su fuente en un comentario.
- **Respetar a ScrapedDuck**: como mucho una descarga cada 3 h por dispositivo, con caché local (IndexedDB) y aviso de "datos guardados" si no hay red. Datos del juego: una vez al día.
- **Arte**: no incluir archivos de PokeMiners/pogo_assets ni otro arte de Niantic/TPC en el repositorio publicado. Las imágenes se cargan por URL desde las fuentes (ScrapedDuck/Leek Duck, sprites de PokeAPI).
- **Datos del usuario**: solo en su dispositivo (IndexedDB/localStorage) y, para push, en el Worker de Cloudflare (privado). Nunca en el repositorio, que es público.
- Antes de instalar paquetes o skills nuevos: revisar el repositorio/código y avisar al usuario si acceden a red, ficheros fuera del proyecto o credenciales. Instalar skills con `DISABLE_TELEMETRY=1`.
- Antes de afirmar cualquier dato del juego (tope de nivel, precios, límites, tasas shiny), comprobarlo con fuentes actuales: el conocimiento interno de Claude está desactualizado (p. ej. el tope de nivel es 80 desde oct 2025).

## Jugador
- Nivel 41 (tope 80), España peninsular (Europe/Madrid), iPhone.
- Prioridades: incursiones/atacantes, shinies y Pokédex, nivel y recursos. **No PvP.**
- Incursiones con **PokeRaid**: a menudo como **anfitrión** (en persona → pase gratis diario o pase premium) y otras en remoto (pases remotos). Límite remoto: 10/día (más en eventos).
- Presupuesto: **máximo 10 €/mes**. Por defecto GO Pass Deluxe; pases remotos con monedas de gimnasio (hasta 50/día). Los pases premium sí le sirven cuando hace de anfitrión.

## Stack
- **Vite + TypeScript (strict) + Preact** (signals para estado). Sin NativeWind/Tailwind.
- **Vitest** para `src/engine` (funciones puras, deben tener tests).
- **idb-keyval** (IndexedDB) para colección, historial de XP, gastos y caché; localStorage solo para preferencias pequeñas. Migrar las claves antiguas `pg.*` de la versión 1.
- Service worker propio (`public/sw.js`): app shell en caché, datos de red primero.
- Publicación: GitHub Actions → GitHub Pages en `https://javiergarcia132008-glitch.github.io/pogo-asistente/` (base `/pogo-asistente/`).
- Push: **Cloudflare Worker** (cron + KV) con Web Push/VAPID. iOS solo recibe push si la app está añadida a la pantalla de inicio (iOS 16.4+) y el permiso se pide tras un toque del usuario.

## Estructura
```
src/engine/   tipos, DPS/TDO/ER, rankings, prioridad de eventos y jefes, plan de pases, plan de XP, plan de gasto
src/data/     descarga + caché de fuentes, normalización de fechas
src/state/    stores (signals)
src/ui/       componentes del sistema de diseño
src/views/    Hoy · Eventos · Incursiones · Mi cuenta · Gasto · Ajustes
public/       manifest, iconos, sw.js
promos.json   en la raíz: lo actualiza la tarea programada; un plugin de vite.config.ts lo sirve y lo copia al build
worker/       Cloudflare Worker de avisos push (pogo-avisos)
design-system/ salida de ui-ux-pro-max (MASTER.md)
```

## Fuentes de datos
| Uso | Fuente | Notas |
|---|---|---|
| Eventos, jefes, huevos, investigación, códigos | ScrapedDuck `https://raw.githubusercontent.com/bigfoott/ScrapedDuck/data/{events,raids,eggs,research}.min.json` | AGPL-3.0, citar ScrapedDuck y Leek Duck. Fechas sin `Z` = hora local; con `Z` = UTC; `start` puede ser `null`. |
| Stats y movimientos PvE | mgrann03/pokemon-resources (`pogo_pkm.min.json`, `pogo_fm.json`, `pogo_cm.json`) | Lo usa DialgaDex. Respaldo: alexelgt/game_masters (19,6 MB, preprocesar fuera del móvil). |
| Calendario suscribible | othyn/go-calendar `dist/*.ics` | Horas locales correctas. El ICS de ScrapedDuck tiene un fallo de zona horaria: no usarlo. |
| Promociones | `promos.json` (raíz) | Lo actualiza la tarea programada de Claude cada 3 días (`trig_01MZy7eheyXrciGaqNvwqFfW`). Mantener el esquema. |
| Sprites | PokeAPI/sprites por número de Pokédex | |
| Descartadas | PokeMiners/game_masters (parado desde ago 2026), ccev/pogoinfo (2024), ccev/pogodatapy (2022), pogoapi.net (sin actualizar), pvpoke/ohbem (solo PvP) | |

## Motor de recomendaciones
- Ranking: modelo DPS/TDO de GamePress/DialgaDex, `ER = (DPS³·TDO)^¼`, nivel 40, IV 15/15/15, jefe genérico Def 180, daño recibido ≈ 900/Def. Megas y Primigenios en lista aparte (uno por equipo).
- Prioridad de jefes: top atacante (+2/+3), shiny en 5★ (+2), falta en la Pokédex (+2), Mega (+1).
- Plan de pases: reparte pases (gratis diario, premium para hacer de anfitrión, remotos) entre los próximos jefes según prioridad y límite diario.

## Avisos push (worker/)
- Worker `pogo-avisos` en https://pogo-avisos.pogo-avisos.workers.dev, KV `485961d1bcc643a4814411bc796b948d`, cron cada 15 min.
- Web Push propio sin dependencias (`worker/src/webpush.ts`), verificado en pruebas con `http_ece`. La clave privada VAPID solo existe como secreto `VAPID_PRIVATE_JWK` en Cloudflare; si se pierde, generar un par nuevo, cambiar `VAPID_PUBLIC` (wrangler.jsonc y `src/config.ts`) y volver a activar los avisos en el iPhone.
- La app sube la prioridad de cada evento (`pushPrio`); el worker usa `fallbackScore` si no la tiene. ScrapedDuck desde el worker: como mucho cada 3 h (caché en KV).
- Seguridad: CORS solo para el origen de la app, máx. 10 suscripciones, solo endpoints de servicios push reales, token por suscripción (se guarda su hash).
- Desplegar: `cd worker && WRANGLER_SEND_METRICS=false npx wrangler deploy` (requiere `wrangler login` del usuario). No instalar `cf`.

## Sistema de diseño
Generado con ui-ux-pro-max (`design-system/`). Tokens en `src/ui/tokens.css`. Nunca colores sueltos en los componentes. Modo oscuro con `light-dark()`. Objetivos táctiles de 44 px, texto mínimo de 13 px, `prefers-reduced-motion`. Cada vista tiene estados de carga (esqueleto), vacío (con acción) y error (reintentar + datos guardados).

## Comandos
- `npm ci --ignore-scripts` · `npm run dev` · `npm test` · `npm run build`
- Instalar paquetes siempre con `--ignore-scripts` (ninguna dependencia actual los necesita).
- Publicar: push a `main` (lo despliega GitHub Actions).
- Commits terminan con la línea de coautoría de Claude.
