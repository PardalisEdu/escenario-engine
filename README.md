# escenario-engine

[![Revisar](https://github.com/PardalisEdu/escenario-engine/actions/workflows/revisar.yml/badge.svg)](https://github.com/PardalisEdu/escenario-engine/actions/workflows/revisar.yml)
[![Licencia: MPL 2.0](https://img.shields.io/badge/licencia-MPL%202.0-brightgreen.svg)](LICENSE)

Motor del **modo Aventura de Pardalis**: juegos educativos libres para que niñas y niños de 1.º a 3.º de primaria
aprendan inglés. Dibuja personajes y objetos 2D «de papel» parados dentro de un escenario 3D.

Un nivel son datos, no código: un mapa de Tiled (el dónde) y un JSON de contenido (el qué pasa).
Es una librería sin framework: recibe un elemento del DOM y funciona igual en Svelte, Astro o JavaScript a secas.

> **Versión 3.0, reescritura completa.** Ya valida niveles, los dibuja en 3D, se juegan enteros (caminar, hablar,
> elegir, minijuegos, cinemáticas, varios niveles con partida) y trae un CLI. Avance por fases:
> [`docs/DISENO-3.0.md` sección 13](docs/DISENO-3.0.md#13-avance-por-fases).

## Documentación

| Quiero… | Leer |
| --- | --- |
| Usar el motor desde mi sitio (opciones, eventos, minijuegos) | [`docs/DISENO-3.0.md`](docs/DISENO-3.0.md) |
| Escribir un nivel (mapa, contenido, assets, pasos) | [`docs/NIVELES.md`](docs/NIVELES.md) |
| Cambiar el código del motor | [`AGENTS.md`](AGENTS.md) |

## Ver la demo

```bash
bun install
bun ejemplo/servidor.ts     # y abrir http://localhost:3000
```

Empieza en la casa (`ejemplo/niveles/casa`): una cinemática que termina saliendo al barrio
(`ejemplo/niveles/barrio`). Ahí Tommy se mueve tocando el piso o con `W` `A` `S` `D` y las flechas. Toca a Doña
Tortu para abrir el minijuego de las tortillas ([`ejemplo/tortilleria.ts`](ejemplo/tortilleria.ts)).
Las cinemáticas se saltan con el botón de abajo a la derecha.

- `http://localhost:3000/?nivel=barrio` entra directo a un nivel.
- `&depurar` muestra las guías del mapa; la tecla `C` abre la cámara libre.
- Las voces del ejemplo no están grabadas: se oye la voz sintetizada del navegador.

## Instalar desde otro proyecto

El paquete todavía no está en npm: se instala **desde GitHub**. La carpeta `dist/` no está en el repositorio;
se construye sola al instalar (script `prepare`). Hace falta tener [Bun](https://bun.sh).

Con **npm**, **pnpm** o **yarn**:

```bash
npm install github:PardalisEdu/escenario-engine
```

Con **Bun** hacen falta dos cosas en el `package.json` del proyecto, porque Bun no corre los scripts de una
dependencia sin permiso ni instala lo que esa necesita para construirse:

```json
{
  "dependencies": { "@pardalis/escenario-engine": "github:PardalisEdu/escenario-engine" },
  "trustedDependencies": ["@pardalis/escenario-engine"],
  "devDependencies": { "typescript": "^7.0.2", "@types/bun": "^1.4.4", "@types/three": "^0.187.0" }
}
```

Si `dist/` no aparece, `bun pm untrusted` dice si el script quedó bloqueado.
Conviene fijar un commit (`github:PardalisEdu/escenario-engine#<commit>`) para que el motor no cambie solo.

## Uso

Las grabaciones del nivel tienen prioridad. Para las frases sin grabación, pasa tu propio
`proveedorDeVoz` a `crearEscenario` o elige `'navegador'` como en la demo. Si omites la opción,
el diálogo deja tiempo para leer y avanza. Los proyectos que usaban la síntesis automática
pueden conservarla añadiendo esta opción al crear el juego.

```js
import { crearEscenario } from '@pardalis/escenario-engine';

const juego = await crearEscenario(document.querySelector('#juego'), {
  niveles: { casa: '/niveles/casa/nivel.json', barrio: '/niveles/barrio/nivel.json' },
  nivel: 'casa',
  proveedorDeVoz: 'navegador',
  minijuegos: { Tortilleria },
  partida: JSON.parse(localStorage.getItem('pardalis:partida')),
});

juego.on('guardar', (partida) => localStorage.setItem('pardalis:partida', JSON.stringify(partida)));
```

Con eso el juego muestra el botón de jugar, reproduce la intro de la casa, pasa al barrio y avisa cada vez que
conviene guardar. Solo `nivel` es obligatoria. El motor no navega entre páginas ni guarda por su cuenta:
avisa con eventos y el host decide.

### Lo que ofrece, en una línea

Todo está explicado, con ejemplos, en [`docs/DISENO-3.0.md` sección 4](docs/DISENO-3.0.md#4-crearescenarioelemento-opciones).

- **Opciones:** `niveles`, `nivel`, `minijuegos`, `cinematicas`, `partida`, `raizDeAssets`, `origenesPermitidos`,
  `idioma`, `iniciarCon`, `proyeccion`, `pausarAlOcultar`, `alCargar`, `senal`, `depurar`.
- **Eventos** (`juego.on`): `guardar`, `objetivo`, `palabra`, `nivel`, `cinematica`, `dialogo`, `minijuego`,
  `estado`, `salida`, `error`.
- **Métodos y propiedades de `juego`:** `guardar`, `cargar`, `reproducir`, `interrumpir`, `pausar`, `reanudar`,
  `decir`, `callar`, `ajustarVolumenes`, `destruir`; `volumen`, `silenciado`, `volumenes`, `proyeccion`, `nivel`,
  `estado`.
- **Minijuegos** (una función que recibe un elemento y promete un resultado): [sección 6](docs/DISENO-3.0.md#6-minijuegos).
- **Cinemáticas en código:** [sección 7.3](docs/DISENO-3.0.md#73-en-código).
- **Errores:** `crearEscenario` rechaza con `ErrorDeEscenario`; `error.problemas` lista cada problema con su ruta.

## Validar un nivel

```bash
bunx escenario-engine validar niveles/barrio/nivel.json --minijuegos Tortilleria
bunx escenario-engine assets niveles/barrio    # genera assets.json de esa carpeta
```

`validar` revisa `nivel.json`, el mapa de Tiled, el contenido y que existan sus imágenes y voces, y lista cada
problema con su ruta. El formato de los niveles: [`docs/NIVELES.md`](docs/NIVELES.md).

## Desarrollo

Hace falta [Bun](https://bun.sh).

```bash
bun install
bun check            # tipos: debe decir "No type errors"
bun test             # pruebas, incluida la de arquitectura
bun run construir    # genera dist/ (JavaScript y tipos)
bun src/cli.ts validar ejemplo/niveles/barrio/nivel.json --minijuegos Tortilleria
bun src/cli.ts validar ejemplo/niveles/casa/nivel.json
bun src/cli.ts assets ejemplo/niveles/barrio
bun ejemplo/servidor.ts    # la demo, en http://localhost:3000
```

Antes de cambiar código, lee [`AGENTS.md`](AGENTS.md): explica la arquitectura y las reglas.

### Dónde empezar según lo que quieres cambiar

| Si quieres cambiar… | Empieza en |
| --- | --- |
| Cómo se abre un nivel | [`src/aplicacion/nivel/jugar-nivel.ts`](src/aplicacion/nivel/jugar-nivel.ts) |
| Cómo se mueve o interactúa el jugador | [`src/aplicacion/exploracion/`](src/aplicacion/exploracion/) y las reglas de [`src/dominio/mundo/`](src/dominio/mundo/) |
| Cómo se muestra un diálogo o se elige una respuesta | [`src/aplicacion/dialogos/`](src/aplicacion/dialogos/) |
| Cuándo empieza una cinemática o cómo se ejecuta cada paso | [`src/aplicacion/escenas/`](src/aplicacion/escenas/) |
| Cómo se encuadra una escena o cambia el volumen | [`src/aplicacion/camara/`](src/aplicacion/camara/) y [`src/aplicacion/audio/`](src/aplicacion/audio/) |
| Cómo se ejecuta un minijuego | [`src/aplicacion/minijuegos/`](src/aplicacion/minijuegos/) |
| Cómo se guarda la partida o cambia una variable | [`src/dominio/estado/`](src/dominio/estado/) y [`src/aplicacion/partida/`](src/aplicacion/partida/) |
| Qué se comprueba al leer un nivel | [`src/niveles/validar-nivel.ts`](src/niveles/validar-nivel.ts) y las reglas de [`src/dominio/validacion/`](src/dominio/validacion/) |
| Cómo se dibuja el escenario o aparece un control en pantalla | [`src/adaptadores/three/`](src/adaptadores/three/) y [`src/adaptadores/dom/`](src/adaptadores/dom/) |

## Licencia

[MPL-2.0](LICENSE).
