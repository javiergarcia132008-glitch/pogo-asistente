# Asistente PoGo

App web para iPhone (se instala en la pantalla de inicio) con:

- Eventos en curso y próximos de Pokémon GO, con prioridad y consejos para tu forma de jugar.
- Plan de pases: reparte el pase gratis (haciendo de anfitrión), los premium y los remotos entre los mejores jefes de la semana.
- Jefes de incursión activos con sus mejores counters y tu equipo.
- Ranking de mejores atacantes por tipo, calculado con los datos actuales del juego.
- Lista rápida de atacantes, búsquedas para el juego y análisis opcional del CSV de Poke Genie (todo se procesa en el móvil).
- Progreso de nivel hasta 80, shinies pendientes, regalos y promociones, y control de gasto mensual.

## Desarrollo

```sh
npm ci --ignore-scripts
npm run dev     # servidor local
npm test        # pruebas del motor
npm run build   # build en dist/
```

Cada push a `main` se prueba, compila y publica con GitHub Actions en GitHub Pages.
`promos.json` (raíz) lo actualiza una tarea programada cada 3 días y se copia al build.

## Créditos

Datos: [ScrapedDuck](https://github.com/bigfoott/ScrapedDuck) / [Leek Duck](https://leekduck.com), [pokemon-resources](https://github.com/mgrann03/pokemon-resources) (DialgaDex), [GO Calendar](https://github.com/othyn/go-calendar), sprites de [PokeAPI](https://github.com/PokeAPI/sprites).
Tipografías Fredoka y Nunito (SIL OFL, vía Fontsource). Iconos al estilo [Lucide](https://lucide.dev) (ISC). Sistema de diseño generado con ui-ux-pro-max.
Proyecto personal sin ánimo de lucro, no afiliado a Niantic, Scopely, Nintendo ni The Pokémon Company.
