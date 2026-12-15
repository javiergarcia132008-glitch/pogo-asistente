# Asistente PoGo — Sistema de diseño (MASTER)

Generado con **ui-ux-pro-max** y ajustado al tema. La propuesta automática del catálogo (azul SaaS + Orbitron "cyberpunk", o naranja infantil + claymorphism) no encajaba; se conservan sus criterios: **estilo plano**, **Fredoka + Nunito** (recomendada para gaming/entretenimiento), superficies oscuras del catálogo y su checklist de accesibilidad. Los colores salen del propio tema (Poké Ball, shiny, cielo).

Tokens: `src/ui/tokens.css`. Muestra visual: `design-system/preview.html`.

## Principios
1. **La información primero**: cada tarjeta responde "qué es, cuándo y qué hago".
2. **Plano**: sin sombras ni degradados; la jerarquía sale del color de superficie, el tamaño y el peso.
3. **Un acento por pantalla**: el rojo marca lo imprescindible y la acción principal; el dorado solo para shiny.
4. **Pulgar primero**: navegación inferior de 5 pestañas, objetivos de 44 px, acciones al alcance.

## Color (WCAG AA verificado en claro y oscuro)
| Token | Claro | Oscuro | Uso |
|---|---|---|---|
| `--bg` | #FFFFFF | #0F172A | Fondo |
| `--surface` | #F1F4F8 | #172033 | Tarjetas |
| `--surface-2` | #FFFFFF | #1E293B | Elementos dentro de tarjetas |
| `--border` | #E2E8F0 | #2B3A55 | Separadores |
| `--text` / `--text-muted` | #0F172A / #475569 | #F8FAFC / #CBD5E1 | Texto |
| `--primary` | #C42B0A | #FF6A47 | Acción principal, "Imprescindible" |
| `--primary-soft` | #FDE8E3 | #3B1A14 | Fondo de tarjetas prioritarias |
| `--shiny` / `--shiny-soft` | #8A5A00 / #FFF3D1 | #FFD25A / #3A2F10 | Solo shiny |
| `--info` / `--info-soft` | #075985 / #E0F2FE | #7DD3FC / #0C2A3D | Etiquetas de tipo, información |
| `--success` | #15803D | #4ADE80 | "Lo tienes", completado |
| `--warning` | #B45309 | #FBBF24 | "Se acaba pronto", datos guardados |
| `--danger` | #DC2626 | #F87171 | Errores |
| `--header` | #C42B0A (ambos) | | Banda superior, texto blanco (5,7:1) |

## Tipografía
- Títulos: **Fredoka** 600/700, `line-height 1.1`. Texto: **Nunito** 400/600/700, `line-height 1.5`.
- Escala: 13 (mínimo) · 15 · **17 (cuerpo)** · 20 · 24 · 32 · 40.
- Números grandes (XP, euros): Fredoka 700 con `font-variant-numeric: tabular-nums`.

## Espaciado, forma y movimiento
- Escala de 4 px: 4 · 8 · 12 · 16 · 20 · 24 · 32 · 40 · 48. Margen lateral 16 px (+ safe area).
- Radios: 8 chips · 12 botones/inputs · 16 tarjetas · 24 hojas · píldora.
- Transiciones 150–200 ms `ease-out`, solo color/opacidad/transform. Todo a 0 con `prefers-reduced-motion`.
- Iconos: SVG de trazo (Lucide), 24 px, nunca emoji.

## Componentes
- **Tarjeta de evento**: miniatura 56 px, etiquetas (tipo · prioridad), título, fecha + estado relativo, Pokémon en chips, 2–4 consejos, acciones.
- **Chip de Pokémon**: sprite 32 px + nombre + insignia shiny.
- **Etiquetas**: píldora 13 px semibold; variantes info, primary (sólida), shiny, success, warning.
- **Botones**: primario (relleno rojo), secundario (borde), terciario (texto). Altura 44 px.
- **Fila de ranking**: posición · sprite · nombre + movimientos · métrica alineada a la derecha.
- **Barra de progreso**: 8 px, pista `--border`, relleno `--primary`.
- **Barra de pestañas**: 5 pestañas, icono + etiqueta de 13 px, activa en `--primary`.

## Estados obligatorios en cada vista
- **Cargando**: esqueletos con la forma del contenido (sin brillo animado si hay movimiento reducido).
- **Vacío**: icono, una frase que explica y una acción ("Marca tus atacantes").
- **Error**: banda `--warning-soft` con "Sin conexión: datos de hace X" + botón Reintentar. Nunca pantalla en blanco.

## Checklist antes de entregar (de ui-ux-pro-max)
- [ ] Sin emoji como iconos · [ ] contraste ≥ 4,5:1 · [ ] foco visible · [ ] `prefers-reduced-motion`
- [ ] Sin scroll horizontal a 375 px · [ ] objetivos de 44 px · [ ] safe areas del iPhone
