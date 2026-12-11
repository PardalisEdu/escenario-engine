![escenario-engine de Pardalis. Tommy y Doña Tortu frente a la tortillería en un escenario de papel.](docs/imagenes/escenario-engine.png)

# escenario-engine

**El motor del modo Aventura de Pardalis** da vida a juegos de exploración para que niñas y niños de 1.º a 3.º de primaria aprendan inglés. En la aventura de ejemplo, Tommy sale de casa, recorre el barrio y visita a Doña Tortu. Al voltear una tortilla en el comal, escucha una palabra en inglés.

El motor coloca personajes y objetos 2D como figuras de papel en un mundo 3D. Se encarga del movimiento, los diálogos, las decisiones y los cambios de escena. Las imágenes y las voces acompañan a quienes todavía están aprendiendo a leer.

[![Revisar](https://github.com/PardalisEdu/escenario-engine/actions/workflows/revisar.yml/badge.svg)](https://github.com/PardalisEdu/escenario-engine/actions/workflows/revisar.yml) · [Licencia MPL-2.0](LICENSE) · [Avance de la versión 3.0](docs/DISENO-3.0.md#13-avance-por-fases)

## Juega la demo

Desde la raíz del repositorio, con [Bun](https://bun.sh) instalado, ejecuta

```bash
bun install
bun ejemplo/servidor.ts
```

Abre [la demo local](http://localhost:3000). La historia empieza en casa. Cuando llegues al barrio, toca el piso para caminar o usa **WASD** o las **flechas**. Toca a **Doña Tortu** para jugar en la tortillería. La demo usa la voz sintetizada del navegador.

Puedes [empezar directamente en el barrio](http://localhost:3000/?nivel=barrio) o saltar la cinemática con el botón de la esquina inferior derecha.

## Cómo se construye una aventura

En el nivel del barrio puedes seguir una interacción desde el mapa hasta el minijuego.

| Pieza | Qué decide |
| --- | --- |
| [Mapa de Tiled](ejemplo/niveles/barrio/mapa.tmj) | Dónde está la tortillería y por dónde puede caminar Tommy. |
| [Contenido del nivel](ejemplo/niveles/barrio/contenido.json) | Qué dice Doña Tortu y cuándo se abre el minijuego. |
| [Minijuego de la tortillería](ejemplo/tortilleria.ts) | Cómo se voltean las tortillas, qué se escucha y qué resultado recibe el nivel. |

El punto de entrada es [nivel.json](ejemplo/niveles/barrio/nivel.json). La herramienta de línea de comandos permite revisar el mapa, el contenido y sus recursos antes de abrir el juego.

## Usa el motor en tu proyecto

La librería recibe un elemento del DOM y funciona con JavaScript, Svelte o Astro. Tu sitio decide dónde guardar la partida y qué hacer cuando se completa un objetivo. La [integración de la demo](ejemplo/demo.ts) muestra cómo registrar los niveles, conectar la tortillería y escuchar esos eventos.

- **Para integrar el motor**, sigue la [guía de instalación y uso](docs/INTEGRACION.md).
- **Para escribir una aventura**, empieza por la [guía de niveles](docs/NIVELES.md).
- **Para consultar opciones, eventos y métodos**, abre el [diseño de la API](docs/DISENO-3.0.md#4-crearescenarioelemento-opciones).
- **Para contribuir al motor**, consulta la [arquitectura y las reglas del proyecto](AGENTS.md) y los [comandos de desarrollo](docs/INTEGRACION.md#desarrollo).
