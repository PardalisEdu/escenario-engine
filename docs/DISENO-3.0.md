# escenario-engine 3.0 — diseño de la API

Estado: **diseño acordado y construido** (el avance por fases está en el [`README`](../README.md)).
Los detalles que el diseño no decía y se definieron al construir están reunidos en §7.6, para que el equipo
los revise en un solo lugar.
Es una **reescritura completa**: no se mantiene compatibilidad con la versión 2.0 (`EscenarioEngine` sobre Phaser),
ni con sus mapas, ni con sus partidas guardadas.

## 1. Objetivo

Un paquete simple de usar que dibuje el modo Aventura de Pardalis con estilo «papel»:
**personajes y objetos 2D parados dentro de un escenario 3D**, con cámara en perspectiva.

Decisiones ya tomadas:

| Decisión | Resultado |
| --- | --- |
| Motor gráfico | **Three.js** (se retira Phaser) |
| Mapa | **Tiled visto desde arriba** (plano del lugar) |
| API pública | **Totalmente en español** |
| Framework del host | **Ninguno**: el paquete funciona igual en Svelte, Astro o JavaScript sin framework |
| Assets | Configurables: **carpeta local o CDN**. El arte es **SVG** |
| Cinemáticas | Tres formas: **JSON**, **código** y **video pregrabado** |
| La casa | Nivel intermedio: solo aloja la intro y lleva al escenario principal |
| Animaciones | **Archivos SVG numerados** que se agrupan solos |
| Planos de cámara | Se crean con la **cámara libre del modo depuración**; no habrá editor aparte |
| Versión anterior | **Se reescribe todo.** Sin compatibilidad hacia atrás |

Principios de Pardalis que no cambian: nunca castigar, nada requiere leer, el motor no navega entre páginas
ni guarda por su cuenta, y lo que pasa la validación no falla al jugar.

## 2. Reescritura: qué se toma de la versión anterior

El código se escribe de nuevo. De la versión 2.0 se toman **ideas**, no archivos ni formatos:

| Idea que se mantiene | Por qué |
| --- | --- |
| Un nivel es **datos** (mapa + contenido), no código | Quien escribe niveles no programa. |
| Núcleo de lógica separado del dibujo, sin importar el motor gráfico | Permite validar niveles en CI sin navegador y probar la lógica sin WebGL. |
| Validación por fases con mensajes que apuntan a la ruta del problema | Un nivel roto se detecta antes de jugar. |
| Diálogos como lista de pasos con condiciones | Las cinemáticas usan ese mismo lenguaje. |
| El motor avisa con eventos y el host decide guardar y navegar | El paquete no impone dónde se guarda. |

Lo que **no** se arrastra: Phaser, el formato v1 sin mapa, los mapas en coordenadas de pantalla, el contrato de
minijuegos sobre escenas del motor gráfico, las migraciones de partidas viejas y las advertencias de deprecación.
El formato del contenido puede cambiar donde haga falta para quedar más simple.

### Estructura del código nuevo

```
src/
  dominio/       reglas puras: nivel, pasos, condiciones, estado, partida, geometría, validación, manifiesto de assets
  puertos/       interfaces de lo que la aplicación necesita del exterior
  aplicacion/    casos de uso: validar y cargar un nivel, ejecutar pasos, cinemáticas, minijuegos, guardar
  adaptadores/   una carpeta por tecnología: three/ dom/ audio/ red/ archivos/ tiled/ json/ memoria/
  crear.ts       crearEscenario(): la única puerta de entrada en el navegador
  validar.ts     entrada sin navegador, para validar niveles en CI
  cli.ts         validar y generar manifiestos
```

`dominio/` nunca importa `three` ni toca el DOM. La arquitectura (hexagonal) y sus reglas están en
[`AGENTS.md` §3](../AGENTS.md).

## 3. Uso mínimo

```js
import { crearEscenario } from '@pardalis/escenario-engine';

const juego = await crearEscenario(document.querySelector('#juego'), {
  niveles: {
    casa: '/niveles/casa/nivel.json',
    barrio: '/niveles/barrio/nivel.json',
  },
  nivel: 'casa',
  minijuegos: { Tortilleria },
  partida: JSON.parse(localStorage.getItem('pardalis:partida')),
});

juego.on('guardar', (partida) => localStorage.setItem('pardalis:partida', JSON.stringify(partida)));
```

Eso es todo lo necesario para: mostrar el botón de jugar, reproducir la intro de la casa, pasar al barrio
y avisar cada vez que conviene guardar.

## 4. `crearEscenario(elemento, opciones)`

Devuelve una promesa que **se resuelve cuando el nivel ya se puede jugar** y **rechaza** con `ErrorDeEscenario`
si no pudo arrancar. `error.problemas` es la lista de mensajes del validador (uno por problema, con su ruta).

`elemento` es un `HTMLElement`. El motor ocupa todo su tamaño y se adapta si cambia.

Lo que llega en la llamada se revisa antes de usarlo, y sus problemas también van en `error.problemas`, todos
juntos: un elemento que no se encontró, un id de nivel mal escrito, un minijuego que no se importó.
Una opción que no existe solo da una advertencia en la consola, y una opción en `null` cuenta igual que
no ponerla (salvo `nivel`, que es obligatoria).

### Opciones

| Opción | Tipo | Por defecto | Qué es |
| --- | --- | --- | --- |
| `niveles` | `Record<string, string>` | — | Id de nivel → URL de su `nivel.json`. |
| `nivel` | `string` | — | Id del nivel inicial, o directamente una URL si solo hay un nivel. |
| `minijuegos` | `Record<string, Minijuego>` | `{}` | Ver §6. |
| `cinematicas` | `Record<string, Cinematica>` | `{}` | Cinemáticas escritas en código. Ver §7. |
| `partida` | `object \| null` | `null` | Partida a restaurar. Corrupta o de otra versión: se ignora con advertencia. Si nombra un nivel de `niveles`, el juego continúa en ese nivel y no en `nivel`. |
| `raizDeAssets` | `string` | junto a cada `nivel.json` | Carpeta o CDN donde están los assets. Ver §8. |
| `origenesPermitidos` | `string[]` | `[]` | Orígenes HTTPS externos permitidos (el CDN). |
| `idioma` | `'es' \| 'en'` | `'es'` | Idioma base de la interfaz. |
| `iniciarCon` | `'boton' \| 'host'` | `'boton'` | Quién da el primer toque que desbloquea el audio. Ver §7.5. |
| `proyeccion` | `boolean` | `false` | Modo salón de clases: todo más grande. |
| `pausarAlOcultar` | `boolean` | `true` | Pausa juego, audio y video mientras la página no se ve (otra pestaña, ventana minimizada, teléfono bloqueado) y los reanuda al volver. Ver «Pausa al ocultar la página». |
| `alCargar` | `({ cargados, total }) => void` | — | Progreso de carga de las imágenes de cada nivel, para que el host dibuje su propia barra. Avisa una vez al empezar (0 de `total`) y otra por cada archivo. |
| `senal` | `AbortSignal` | — | Cancela la creación (por ejemplo, si el componente se desmonta mientras carga). |
| `depurar` | `boolean` | `false` | Dibuja piso, huellas y zonas, y activa la cámara libre (§9.3). |

### El objeto `juego`

| Miembro | Qué hace |
| --- | --- |
| `on(evento, funcion)` | Escucha un evento. **Devuelve una función que cancela la suscripción.** |
| `guardar()` | Devuelve la partida actual como objeto plano. |
| `cargar(nivel)` | Cambia de nivel reutilizando el mismo lienzo. `nivel` es un id de `niveles` o la dirección de un `nivel.json`. Promesa que se resuelve cuando ya se puede jugar y rechaza con `ErrorDeEscenario` si el nivel tiene errores o no cargó alguna de sus imágenes (entonces sigue el nivel que estaba). |
| `reproducir(idDeCinematica)` | Lanza una cinemática del nivel actual, aunque ya se haya visto. Promesa que se resuelve al terminar. |
| `interrumpir()` | Salta la cinemática o cierra el diálogo en curso. |
| `pausar()` / `reanudar()` | Congela y reanuda juego, audio y video. Una frase del juego que se estaba diciendo se corta y, al reanudar, se dice otra vez desde el principio. Volver a la página nunca deshace un `pausar()`. Lo que diga el host con `decir()` sí se oye en pausa. |
| `volumen` | Volumen general, de 0 a 1 (empieza en 1). Multiplica a los tres canales. Ver «Volumen y voz del host». |
| `silenciado` | `true` = no se oye nada, sin olvidar los volúmenes. El juego sigue avanzando (no es una pausa). |
| `volumenes` / `ajustarVolumenes(cambios)` | El volumen de cada canal (`musica`, `voces`, `efectos`), de 0 a 1. `ajustarVolumenes({ musica: 0.3 })` cambia solo los canales que se escriben. |
| `decir(texto, { idioma, clave?, voz?, quien? })` | El host dice algo con la voz del motor. Promesa que termina al acabar de hablar. Ver «Volumen y voz del host». |
| `callar()` | Calla lo que el host dice con `decir()` (y la frase del host que esperaba su turno). Nunca corta las líneas del juego. |
| `proyeccion` | Propiedad booleana; se puede cambiar sin reiniciar. |
| `nivel` | Id del nivel actual (solo lectura). |
| `estado` | El estado del nivel actual, solo para leer: `estado.obtener('dinero')` y `estado.cumple('tengo maiz')`. Es el mismo lector que reciben los minijuegos. Mientras se carga un nivel, `obtener` entrega `undefined` y `cumple`, `false`. |
| `destruir()` | Libera todo: WebGL, audio, video, temporizadores y oyentes. Se puede llamar más de una vez. |

### Volumen y voz del host

Para un botón de bocina en el salón de clases, o para bajar la música en casa:

```js
juego.silenciado = !juego.silenciado;          // todo callado, o todo como estaba
juego.volumen = 0.5;                           // volumen general
juego.ajustarVolumenes({ musica: 0.3 });       // solo la música; también `voces` y `efectos`
```

Un valor que no sirve (fuera de 0 a 1, un canal que no existe) lanza `ErrorDeEscenario` y no cambia nada.
`efectos` son los sonidos cortos (los de `sonido` y los de los minijuegos) y los tonos.

`juego.decir(texto, { idioma, clave?, voz?, quien? })` dice algo del host (una palabra del cuaderno, la pantalla final)
con la voz del motor, en vez de usar `speechSynthesis` por su cuenta:

- Todo lo que se dice pasa por **una sola fila**: lo del host espera a que termine la línea del juego, y la
  línea del juego espera a que termine lo del host. Nada se encima ni se corta.
  El tope de tiempo de una frase (por si la voz del dispositivo nunca avisa que terminó) empieza a contar
  cuando le toca hablar, no mientras espera en la fila.
- Se oye **aunque el juego esté en pausa**: el host suele pausar justo para mostrar lo suyo.
- Una frase nueva de `juego.decir` corta la anterior de `juego.decir` (no las del juego).
- `clave` es una voz grabada del nivel actual; si falta, se usa la voz sintetizada y se avisa en la consola
  **una vez por clave y por nivel** (al cargar otro nivel, el aviso puede volver a salir).
- `quien` es el id de un personaje del nivel actual: la frase suena con su `voz` de `meta.personajes`
  (docs/NIVELES.md), igual que sus líneas, sin que el host copie la tabla de voces. Un id que el nivel no tiene
  no es un error: se avisa una vez por nivel y se usa la voz normal.
- `voz` es `{ tono, velocidad }`, como la de `meta.personajes`. **Si llegan `voz` y `quien`, gana `voz`**: es lo
  más concreto que pidió el host.
- `juego.callar()` corta lo que el host está diciendo y la frase del host que esperaba su turno; sus promesas
  terminan en ese momento. Nunca corta las líneas del juego (para eso está `interrumpir()`).
- La promesa termina al acabar de hablar, al cortarla otra frase, con `callar()` o al destruir el juego.
  Solo rechaza si los argumentos no sirven (por ejemplo, un `quien` que no es texto), con `ErrorDeEscenario`.

```js
await juego.decir('maíz', { idioma: 'es' });
await juego.decir('corn', { idioma: 'en', clave: 'vo_bobby_corn', quien: 'bobby' });
await juego.decir('corn', { idioma: 'en', voz: { tono: 1.2 } });
juego.callar();
```

Limitaciones conocidas: una frase de voz sintetizada que ya empezó termina con el volumen que tenía (el navegador
no deja cambiarlo a media frase); y si la voz del dispositivo nunca avisa que terminó, el tope de tiempo de una
frase no corre mientras el juego está en pausa.

### Eventos

| Evento | Dato | Cuándo |
| --- | --- | --- |
| `guardar` | `partida` | Cada vez que conviene guardar: objetivo cumplido, fin de cinemática, cambio de nivel, o un minijuego que cambió el estado con lo que otorgó (llega después de su `minijuego` de fin). |
| `objetivo` | `id` | Se cumplió un objetivo. |
| `palabra` | `{ en, es }` | Se mostró una tarjeta de vocabulario. |
| `nivel` | `{ id, anterior }` | Se terminó de cargar otro nivel. `anterior` es el id del que se dejó. |
| `cinematica` | `{ id, fase }` | `fase` es `'inicio'` o `'fin'`. Sirve para ocultar la interfaz del host. |
| `dialogo` | `{ fase, origen, id }` | Empezó (`'inicio'`) o terminó (`'fin'`) un diálogo que no es una cinemática. Sirve para que lo que el host dibuja encima no tape los globos. Ver «Diálogos». |
| `minijuego` | `{ nombre, fase }`; al cerrarse, también `{ exito, cambios }` | Se abrió (`'inicio'`) o se cerró (`'fin'`) un minijuego. El minijuego se dibuja dentro del elemento del juego, así que queda debajo de lo que el host tenga encima: con este evento lo esconde. El `'fin'` llega **después** de aplicar lo que el minijuego otorgó: ver «Al cerrarse un minijuego». |
| `estado` | `{ nivel, cambios, variables }` | Cambió alguna variable del nivel: el dinero después de pagar, un objetivo, lo que hizo un `pon` o concedió un minijuego. `cambios` trae solo lo que cambió, con su valor nuevo; `variables`, todas. |
| `salida` | `destino` | El jugador salió hacia un destino que **no** es un nivel registrado: el host decide. |
| `error` | `ErrorDeEscenario` | Falla después de arrancar (por ejemplo, un nivel siguiente que no carga). |

Cuando `sale` o la salida del mapa nombran un nivel de `niveles`, el motor lo carga solo y emite `nivel`.
Cualquier otro destino (`"Selector"`, `"Creditos"`) llega al host por `salida`.

El evento `estado` no se emite al empezar un nivel, solo cuando algo cambia: para pintar por primera vez
(el monedero, la lista) se lee `juego.estado` al crear el juego y en cada evento `nivel`.

### Diálogos

El evento `dialogo` avisa cuando alguien empieza a hablar fuera de una cinemática, y cuando termina
(completo, cerrado con `interrumpir()` o con un error). `origen` dice qué lo empezó:

| `origen` | `id` | Cuándo |
| --- | --- | --- |
| `'npc'` | id del NPC | El jugador tocó a un personaje (o usó la tecla de hablar). |
| `'interactivo'` | id del interactivo | El jugador tocó un objeto del decorado que tiene diálogo. |
| `'salida'` | `undefined` | El jugador intentó salir sin cumplir `salida.requiere`: se dicen los pasos de `siBloqueada`. |
| `'comentario'` | nombre de la zona | El jugador entró a una zona con `grupo` y dice un comentario. Mientras se oye se puede seguir caminando. |

Reglas:

- Nunca se enciman dos: el `'fin'` de uno llega antes que el `'inicio'` del siguiente. Si un diálogo
  calla un comentario, el `'fin'` del comentario llega primero.
- Una cinemática no emite `dialogo`: avisa con `cinematica`.
- Un minijuego que se abre dentro de un diálogo llega entre sus dos avisos:
  `dialogo` inicio → `minijuego` inicio → `minijuego` fin → `dialogo` fin.
- Si el diálogo termina con un paso `sale`, el `'fin'` llega antes que el cambio de nivel o la `salida`.

```js
juego.on('dialogo', ({ fase, origen }) => {
  if (origen === 'comentario') return; // son cortos: aquí el host decide no esconder nada
  achicarLista(fase === 'inicio');
});
```

### Al cerrarse un minijuego

El orden es siempre el mismo:

1. se cierra el espacio del minijuego;
2. lo que otorgó se aplica al estado, y si algo cambió llega el evento `estado`;
3. llega `minijuego` con `fase: 'fin'`, `exito` y `cambios` (solo las variables que cambiaron por lo que
   otorgó, con su valor nuevo; `{}` si no cambió nada o si el minijuego se cerró sin terminar);
4. el diálogo sigue por `siLogrado` o `siNo`.

Así el host puede volver a mostrar su monedero o su lista justo en el `'fin'` y animar ahí lo que cambió,
en vez de animarlo mientras estaba escondido:

```js
juego.on('minijuego', (aviso) => {
  if (aviso.fase === 'inicio') return ocultarMenu();
  mostrarMenu();
  if (Object.hasOwn(aviso.cambios, 'dinero')) animarMonedero(aviso.cambios.dinero);
});
```

El evento `palabra` solo se emite cuando la tarjeta **se mostró**. Las líneas de una cinemática que se salta
no se muestran, así que sus palabras no se avisan: el «cuaderno de palabras» del host solo guarda lo que la
niña o el niño sí vio.

Si una función que escucha un evento lanza un error, el motor lo muestra en la consola y sigue:
un descuido del host no deja una cinemática o un diálogo a medias.

### Pausa al ocultar la página

Con `pausarAlOcultar` (activa si no se dice otra cosa), el motor escucha `visibilitychange` del documento:
cuando la página deja de verse, el juego se detiene como con `pausar()`, y cuando se ve otra vez, sigue.
Es una razón de pausa aparte de la del host, y ninguna deshace a la otra:

- si el host pausó el juego (un menú abierto), volver a la página **no** lo reanuda: sigue en pausa hasta
  `juego.reanudar()`;
- si el host llama a `juego.reanudar()` con la página oculta, el juego sigue detenido hasta que la página
  se vuelve a ver;
- mientras se espera el botón de inicio (§7.5), volver a la página no echa a andar el tiempo.

Con `pausarAlOcultar: false` el motor no escucha nada y el host decide qué hacer.

## 5. Niveles

### 5.1 Estructura de carpetas

```
niveles/
  comun/                 assets compartidos: personajes, sonidos de interfaz, música
    assets.json          (generado)
  casa/
    nivel.json
    mapa.tmj
    contenido.json
    assets.json          (generado)
    img/  voz/  video/
  barrio/
    ...
```

### 5.2 `nivel.json`

```json
{ "mapa": "mapa.tmj", "contenido": "contenido.json", "assets": [".", "../comun"] }
```

Todas las rutas son relativas al propio `nivel.json`.

### 5.3 La casa como nivel intermedio

`casa/contenido.json` no declara `jugador` con control libre: solo una cinemática `alEntrar` que termina con
`{ "sale": "barrio" }`. El motor carga `barrio` y ahí empieza el juego de verdad.

## 6. Minijuegos

Un minijuego ya no recibe una escena del motor gráfico: recibe **un elemento del DOM** a pantalla completa
encima del escenario. Puede llenarlo con lo que quiera: un componente, un `<canvas>` o HTML a mano.

```js
/** @type {import('@pardalis/escenario-engine').Minijuego} */
export function Tortilleria({ elemento, config, estado, audio, assets, azar, senal }) {
  return new Promise((terminar) => {
    // ...dibujar dentro de `elemento`...
    // terminar({ exito: true, otorgar: { tortillas: true } });
  });
}
```

| Campo | Qué es |
| --- | --- |
| `elemento` | `HTMLElement` vacío. El motor lo crea antes y lo borra después. Está en el DOM normal, así que le aplican los estilos del host. |
| `config` | Lo que venga en el paso `{ "juego": ..., "config": ... }`. |
| `estado` | Solo lectura: `obtener(nombre)`, `cumple(condicion)`. Para cambiarlo se usa `otorgar` en el resultado. |
| `audio` | `tocar(clave, { volumen?, tono? })` (`volumen` de 0 a 1; `tono` de 0.25 a 4 es la velocidad de reproducción, y con ella la nota: `1.2` suena más agudo, para que un acierto tras otro suba de nota), `tocarTono(frecuenciaEnHertz, duracionEnSegundos)` (un «ding» sin archivo) y `decir(texto, idioma, clave?, quien?)`. `decir` devuelve una promesa que termina cuando acaba de hablar: `await audio.decir('¡Lechuga!', 'es'); await audio.decir('lettuce!', 'en');`. Solo se dice una frase a la vez: una frase nueva **corta** la que estuviera sonando. `quien` es el id de un personaje del nivel: la frase suena con su `voz` de `meta.personajes`, como sus líneas (`audio.decir('lettuce!', 'en', undefined, 'bobby')`). Una clave sin voz grabada o un `quien` que el nivel no tiene se avisan una vez por nivel y nunca lanzan un error. |
| `azar` | `azar()` entrega un número de 0 a 1, como `Math.random`. |
| `assets` | `url(clave)` para usar imágenes del manifiesto (de una animación, su primer cuadro); `cuadros(clave)` y `animar(imagen, clave, senal?)` para las animaciones: ver «Imágenes animadas en un minijuego». |
| `senal` | `AbortSignal`: se dispara si el host destruye el juego. El minijuego debe limpiar lo suyo. |
| `pausado` | `true` mientras el juego está en pausa (`juego.pausar()`, la página oculta o antes del botón de inicio). Ver «Pausa en un minijuego». |
| `alPausarOReanudar` | `alPausarOReanudar((pausado) => …, senal?)`: avisa cada vez que el juego se pausa o se reanuda. Devuelve la función que deja de avisar. |
| `enCadaCuadro` | `enCadaCuadro((segundos) => …, senal?)`: llama en cada cuadro con los segundos del reloj del juego, que no avanza en pausa. Devuelve la función que la detiene. |

Resultado: `{ exito: boolean, otorgar?: Record<string, valor> }`. Si la función lanza un error se trata como
`{ exito: false }` y sigue el diálogo amable `siNo`. En `otorgar`, un valor puede ser también `{ suma: n }` o
`{ resta: n }`: el motor hace la cuenta con el número que la variable tenga en ese momento, así el minijuego
no tiene que leer el total y devolverlo.

El motor coloca `elemento` a pantalla completa con un marco propio, así que el minijuego puede ponerle cualquier
estilo sin perder su lugar. Un ejemplo completo está en [`ejemplo/tortilleria.ts`](../ejemplo/tortilleria.ts).

### Imágenes animadas en un minijuego

Los personajes de un minijuego se mueven igual que en el escenario: parpadean, respiran y mueven la boca al
hablar. `assets.animar(imagen, clave)` le va cambiando el `src` a un `<img>` con los cuadros de una animación
del manifiesto, al ritmo (`fps`) y en el orden (`secuencia`) de `assets.config.json`, y la repite sin fin.
Devuelve un control con dos métodos:

- `cambiar(clave)`: pasa a otra animación en la misma imagen, desde su primer cuadro. Con él se alterna entre
  estar quieto (`spr_tepo`) y hablar (`tepo_habla`). Una clave que no existe se ignora con una advertencia.
- `detener()`: la deja en el cuadro que mostraba. Después, `cambiar` ya no hace nada.

```js
const tepo = document.createElement('img');
tepo.alt = '';
const animacion = assets.animar(tepo, 'spr_tepo');   // quieto, parpadeando
elemento.append(tepo);

animacion.cambiar('tepo_habla');                     // mueve la boca mientras habla
await audio.decir('¡Buenos días!', 'es');
animacion.cambiar('spr_tepo');
```

- Todo se detiene solo al cerrarse el minijuego. El tercer parámetro, una `AbortSignal` opcional, la detiene
  antes (por ejemplo, al quitar esa imagen).
- Volver a animar la misma imagen detiene la animación que tenía: nunca quedan dos peleándose por el `src`.
- El tiempo es el del juego: si el host pausa el juego, la animación también se pausa.
- Una imagen fija se pone y no se anima, así que `animar` sirve para cualquier imagen.
- `imagen` puede ser cualquier objeto con `src` (`ImagenAnimable`), no solo un `<img>`.
- Con una clave que no es imagen del nivel, `animar` avisa en la consola y deja la imagen como estaba.

Para dibujar una animación por su cuenta (en un `<canvas>`, en una textura de Three.js) o para precargar sus
cuadros, `assets.cuadros(clave)` entrega `{ urls, cuadrosPorSegundo }`: `urls` ya viene en el orden de la
`secuencia`, con los cuadros repetidos que pida; una imagen fija trae una sola dirección y `cuadrosPorSegundo: 0`,
y una clave que no es imagen del nivel trae `urls: []` y una advertencia.

```js
// El primer cambio de cuadro no parpadea si cada dibujo ya está en la memoria del navegador.
for (const url of new Set(assets.cuadros('tepo_habla').urls)) new Image().src = url;
```

### Pausa en un minijuego

Cuando el host pausa el juego (con el teléfono de pie, con su cuaderno abierto encima) o la página deja de
verse, nadie está viendo el minijuego: lo que se mueve solo debe quedarse quieto, para que nadie pierda una
estrella por chiles que cayeron detrás de un aviso. El motor ya detiene lo suyo: `audio.decir` espera a que se
reanude (y repite desde el principio la frase que la pausa cortó), `assets.animar` se detiene, y `audio.tocar` y
`audio.tocarTono` no suenan mientras dure la pausa. Lo que el minijuego mueve por su cuenta lo detiene él:

- Lo más fácil es moverlo con `enCadaCuadro((segundos) => …)` en vez de `requestAnimationFrame` y
  `performance.now()`: es el reloj del juego, así que en pausa no avanza, y un cuadro nunca dura más de una
  décima de segundo aunque el dispositivo se haya trabado.
- Para lo demás (un temporizador propio, una animación de CSS, un video) están `pausado` y
  `alPausarOReanudar((pausado) => …)`.
- Las dos dejan de llamarse solas al cerrarse el minijuego; su segundo parámetro, una `AbortSignal` opcional,
  las detiene antes. Si la función lanza un error, se anota en la consola y el juego sigue.

```js
const dejarDeCaer = enCadaCuadro((segundos) => {
  chile.y += VELOCIDAD_DE_CAIDA_EN_PUNTOS_POR_SEGUNDO * segundos;
});
alPausarOReanudar((pausado) => canasta.classList.toggle('quieta', pausado));
```

Un host que arma a mano un `ContextoDeMinijuego` (por ejemplo, una mesa de pruebas que abre un minijuego sin
el motor) ahora tiene que darle también `assets.cuadros`, `assets.animar`, `pausado`, `alPausarOReanudar` y
`enCadaCuadro`; TypeScript lo señala. Para una prueba sin pausa bastan `pausado: false`,
`alPausarOReanudar: () => () => {}` y un `enCadaCuadro` hecho con `requestAnimationFrame`. Y para
las animaciones basta con poner el primer cuadro: `animar: (imagen, clave) => { imagen.src = url(clave); return { cambiar:
(otra) => { imagen.src = url(otra); }, detener: () => {} }; }`.

## 7. Cinemáticas

Una cinemática es una lista de **pasos**: el mismo lenguaje que ya usan los diálogos, con pasos nuevos.
Se declara en `contenido.json` y se escribe de una de tres formas.

### 7.1 Declaración

```jsonc
"cinematicas": {
  "intro": {
    "inicia": "alEntrar",        // alEntrar | { "zona": id } | { "objetivo": id } | "manual"
    "cuando": "no vista.intro",  // opcional; por defecto cada cinemática se ve una sola vez
    "saltable": true,
    "pasos": [ ... ]             // o bien  "codigo": "intro"
  }
}
```

Al terminar, el motor marca `vista.<id>` en el estado.

### 7.2 Pasos nuevos

| Paso JSON | En código | Qué hace |
| --- | --- | --- |
| `{ "juntos": [ ...pasos ] }` | `escena.juntos(a, b)` | Varios pasos a la vez; sigue cuando todos terminan. |
| `{ "espera": 2 }` | `escena.espera(2)` | Pausa en segundos. |
| `{ "camara": "plano", "duracion": 2 }` | `escena.camara('plano', { duracion })` | Mueve la cámara a un plano, a un personaje o a `"jugador"`. Sin `duracion`, corte directo. |
| `{ "mira": "tommy", "hacia": "mama" }` | `escena.mira('tommy', 'mama')` | Voltea a un personaje, con giro de papel. |
| `{ "anima": "tommy", "con": "clave", "repite": true }` | `escena.anima('tommy', 'clave', { repite })` | Reproduce una animación del manifiesto. |
| `{ "aparece": "mama", "en": "puerta" }` | `escena.aparece('mama', 'puerta')` | Mete un personaje en un punto del mapa. |
| `{ "desaparece": "mama" }` | `escena.desaparece('mama')` | Lo saca. |
| `{ "musica": "clave" }` / `{ "sonido": "clave" }` | `escena.musica()` / `escena.sonido()` | Audio. |
| `{ "fundido": "abrir", "duracion": 1 }` | `escena.fundido('abrir', { duracion })` | `abrir` o `cerrar` a negro. |
| `{ "video": "clave" }` | `escena.video('clave')` | Video a pantalla completa; con voces, `{ es, en }` en las dos formas. Ver §7.4. |
| `{ "sale": "barrio" }` | `escena.sale('barrio')` | Termina el nivel hacia un destino. |
| `{ "acompana": "bobby" }` | `escena.acompana('bobby')` | Desde ahora ese personaje sigue al jugador mientras explora; con `null`, nadie. |

Los pasos que ya existían siguen igual: `dice`, `camina`, `efecto`, `pon`, `secuencia`, `cuando`.
Dentro de una cinemática **no** se permiten `elige` ni `juego` (el validador lo marca como error).

### 7.3 En código

```js
// cinematicas/intro.js
export async function intro(escena) {
  await escena.fundido('abrir', { duracion: 1 });
  escena.anima('tommy', 'tommy_viendo_tele', { repite: true });
  await escena.espera(2);
  await escena.juntos(escena.aparece('mama', 'puerta'), escena.sonido('puerta_abre'));
  await escena.camina('mama', 'junto_al_sillon');
  await escena.dice('mama', '¿Me traes tortillas, mijo?', { audio: 'vo_mama_tortillas' });
  escena.sale('barrio');
}
```

Se registra en `crearEscenario({ cinematicas: { intro } })` y en el JSON se declara `"codigo": "intro"`.
`escena` ofrece además `escena.efecto()`, `escena.secuencia()`, `escena.estado` (lectura y `pon`) y `escena.senal`.
Las opciones de `escena.dice` se llaman igual que los campos del paso `dice`: `audio`, `trad`, `en` + `es`
(siempre juntos) para una tarjeta de vocabulario, y `con`, `reacciona` y `piensa`.
El paso `cuando` no tiene método: en código se escribe un `if` con `escena.estado.cumple('...')`.

El validador no puede leer el código, así que cada método revisa al ejecutarse que exista lo que nombra
(personajes, puntos, planos, animaciones). Si algo no existe, lanza un error que dice qué llamada fue;
la cinemática termina ahí, el juego sigue y el host recibe el evento `error`.

**Regla para quien escribe código:** usar `escena.espera()` y no `setTimeout`, para que la cinemática se pueda saltar.

### 7.4 Video

```jsonc
{ "video": "intro_tele" }
{ "video": { "es": "intro_es", "en": "intro_en" } }   // si lleva voces
```

- El video es un asset del manifiesto: el validador sabe si existe.
- Formato: **MP4 (H.264 + AAC)**, que funciona en iPad y en Chrome.
- Mientras se reproduce, el nivel termina de cargar por detrás.
- Si el video no se puede reproducir, la cinemática continúa con el paso siguiente (nunca se queda trabada).

### 7.5 Reglas

- **Saltar** pone la cinemática en modo rápido: cada paso se resuelve al instante dejando su resultado final
  (personajes en su destino, `pon` aplicados; líneas y videos omitidos). Vale igual para JSON y para código.
- Durante una cinemática se bloquean toques y teclado y aparecen las franjas de cine. Su grosor lo elige el nivel
  (`mundo.franjas`: `normales`, `delgadas` o `ninguna`), y los globos siempre quedan entre las dos.
- **Audio al inicio:** los navegadores no dejan sonar nada hasta el primer toque. Con `iniciarCon: 'boton'`
  el motor muestra un botón grande de jugar; con `'host'` el host garantiza que ya hubo un toque.
- Con «movimiento reducido» activo en el sistema, los movimientos de cámara se vuelven cortes.
- Si se guarda a media cinemática, al volver empieza de nuevo.

### 7.6 Detalles definidos al construir

El diseño no decía estos detalles; así quedaron. Si alguno debe cambiar, se cambia aquí primero.

- **`sale` no corta la escena.** El nivel termina cuando el diálogo o la cinemática acaba; lo que siga a `sale`
  todavía se ejecuta. Vale igual para `escena.sale()` en código.
- **Al terminar una escena,** si la cámara quedó en otro lado regresa sola al jugador (un viaje corto) y la
  pantalla se aclara. No pasa si la escena pidió salir: la pantalla puede quedar en negro mientras carga el
  nivel siguiente. Un nivel que empieza sin cinemática de entrada abre la pantalla de una vez.
- **`fundido`:** `abrir` siempre parte de negro; `cerrar` parte de lo oscura que ya esté la pantalla.
- **Entre un nivel y otro** la pantalla se cierra sola a negro (si una cinemática no la cerró ya) y el nivel
  nuevo la abre al empezar: con su cinemática de entrada o, si no tiene, con un fundido corto.
  `juego.cargar()` no cierra la pantalla: ahí el host decide su propia transición.
- **Una cinemática espera su turno:** nunca interrumpe un diálogo; varias en espera se reproducen en orden.
  La de un objetivo que ya venía cumplido en la partida, si no se había visto, empieza al entrar al nivel.
- **Al saltar** se omiten las líneas, los efectos, las esperas, los sonidos, los videos y las animaciones que
  pasan una sola vez; todo lo demás deja su resultado final. `juego.interrumpir()` salta también una
  cinemática con `saltable: false`: ese campo solo decide si el jugador ve el botón.
- **`anima`** sin `repite` regresa al personaje a su `sprite` al terminar; con `repite` lo deja con el dibujo nuevo.
  Un `sprite` o un objeto del decorado que sean animación se repiten solos todo el tiempo.
- **Una línea puede cambiar caras:** `con` es el dibujo de quien habla y `reacciona` el de quienes escuchan,
  solo mientras dura la línea; al terminar, cada quien vuelve al dibujo que tenía. Con `piensa`, el globo es
  una nube. En código son opciones de `escena.dice` con los mismos nombres. Al saltar una cinemática la línea
  se omite, así que nadie cambia de dibujo.
- **Acompañante:** `jugador.acompanante` nombra a un personaje que sigue al jugador mientras explora, por el
  piso y rodeando el decorado. Su lugar está a `jugador.distanciaDelAcompanante` metros del jugador (0.9 por
  defecto), del lado contrario al que camina el jugador y un poco atrás (más lejos de la cámara), para que su
  dibujo no tape al del jugador. Empieza a caminar cuando el jugador se aleja esa distancia y 0.6 m más, o cuando
  quedó delante de él tapándolo; mientras el jugador camina lo sigue sin pararse. Durante un diálogo o una
  cinemática no sigue: lo mueven los pasos; al terminar, se queda del lado donde lo dejaron. El paso `acompana`
  lo cambia o lo quita; ese cambio todavía no se guarda en la partida.
- **Quién se dibuja encima:** entre hojas paradas (personajes y decorado `parado` o `colgado`), la que pisa más
  cerca de la cámara se dibuja encima, medido desde el punto donde pisa cada una y no desde su centro: si no, un
  árbol alto detrás del jugador se dibujaba encima de él (`orden-de-lo-transparente.ts`).
- **Lo que tapa al jugador se aclara:** el escenario sabe quién es el jugador
  (`Escenario.marcarJugador`, que llama la aplicación al montar el nivel) y, en cada cuadro, aclara hasta 35 % de
  opacidad cada objeto `parado` que pise más cerca de la cámara que el jugador (o sea, que se dibuja encima de él)
  y le cubra en la pantalla al menos una cuarta parte de su mitad de arriba (lo bajito que solo le tapa los pies,
  como una banca o una fuente, no se aclara). A media vuelta del jugador se mide con su ancho completo,
  para que el objeto no parpadee. Vuelve a su color con la misma suavidad (unas dos décimas de segundo).
- **Lo `plano` se encima en el orden del mapa:** entre dos objetos `plano` que se cruzan, el que va después en la
  capa `decorado` se pinta encima. Todos quedan bajo las sombras y los pies de los personajes.
- **`confeti`** son papelitos (rectángulos que giran), repartidos a lo ancho de lo que ve la cámara y con un tamaño
  que crece con la distancia, para verse igual en un plano cercano que en uno de 13 metros. `magia` siguen siendo
  chispas alrededor del punto del efecto.
- **Caminos:** al cargar el nivel se corta el piso en una rejilla (celdas de un cuarto de metro, sin las huellas
  del decorado `parado`). Con ella, el jugador al tocar un lugar y los pasos `camina` rodean lo que estorba.
  Un `camina` va en línea recta solo si quien camina o su punto están fuera del piso.
- **`aparece`** con alguien que ya está en el escenario solo lo cambia de lugar. Quien entra con `aparece`
  puede tener diálogo en `npcs` aunque no esté en el mapa. **`desaparece`** no acepta al personaje del jugador.
- **Con el botón de inicio** (`iniciarCon: 'boton'`) el tiempo no pasa hasta que lo tocan: la cinemática de
  entrada empieza con ese toque.
- **En código, `escena.dice` y `escena.video` aceptan lo mismo que sus pasos del JSON:** `trad`, `en` y `es`
  en las opciones de `dice`, y `{ es, en }` en `video`. El diseño solo mostraba `audio` y una clave.
- **Las opciones de `crearEscenario()` se revisan al llamar.** Lo que impide arrancar es un error (va en
  `error.problemas`); una opción desconocida es solo una advertencia, para no romper a un host que
  todavía pasa una opción de otra versión. `null` cuenta como no poner la opción. Con `niveles` registrados,
  un `nivel` que no es ninguno de sus ids ni parece una dirección (no lleva `/` ni `.`) es un error: casi
  siempre es un id mal escrito.
- **El id de un nivel** es su clave en `niveles`; si se cargó por su dirección, es el `meta.id` de su contenido.
- **Desde que un nivel sale hacia otro,** la partida ya dice que el jugador está en el nivel de destino
  (`partida.nivel`), aunque ese nivel todavía esté cargando. Así, si el juego se cierra en ese momento,
  continúa en el destino y no en un nivel intermedio (como la casa) que ya no tiene nada que hacer.
  Si el destino no carga, el juego vuelve al nivel anterior y la partida lo nombra otra vez; si tampoco
  se puede volver, la partida sigue nombrando el destino, para intentarlo de nuevo al abrir el juego.
- **Si el nivel siguiente no logra empezar** (por ejemplo, no cargó una imagen), se vuelve a jugar el anterior
  con su estado guardado y el host recibe el evento `error`.
- **Números en el contenido:** `pon` suma y resta (`{ "dinero": { "resta": 10 } }`) y las condiciones comparan
  con un número (`"dinero >= 10"`). Una variable sin valor, o con un valor que no es un número, cuenta como 0.
- **Variables en los textos:** `{faltan}`, `{falta_o_faltan}` (el verbo que concuerda: «falta el maíz», «faltan las
  tortillas»), `{cuantos_faltan}`, `{dinero}` y el número de cualquier variable de `estado.variables` o
  `estado.compartidas` (`{estrellas}`). Otro nombre entre llaves es error de validación.
- **Textos en las condiciones:** `"premio = pizarron"` pregunta si la variable guarda justo ese texto (lo pone un
  `pon` o el `otorgar` de un minijuego). Solo con `=`: un texto no es mayor ni menor que otro.
- **Cada nivel tiene su propio estado.** Un nivel no puede preguntar por las variables de otro, salvo por las
  que los dos declaran en `estado.compartidas`: esas son de la aventura y viajan con la partida (§10).
- **Todavía no se hace:** que el nivel termine de cargar por detrás mientras se ve un video (§7.4).

## 8. Assets

### 8.1 Manifiesto generado

Cada carpeta de assets lleva un `assets.json` que **nadie escribe a mano**:

```bash
bunx escenario-engine assets niveles/casa
```

```jsonc
{
  "spr_mama":          { "tipo": "imagen", "archivo": "img/spr_mama.svg", "ancho": 110, "alto": 170 },
  "tommy_viendo_tele": { "tipo": "animacion", "cuadros": ["img/tommy_viendo_tele_1.svg", "img/tommy_viendo_tele_2.svg"], "fps": 4, "ancho": 90, "alto": 160 },
  "vo_mama_tortillas": { "tipo": "audio", "archivo": "voz/vo_mama_tortillas.mp3" },
  "intro_tele":        { "tipo": "video", "archivo": "video/intro_tele.mp4" }
}
```

- La **clave** es el nombre del archivo sin extensión.
- La duración de audios y videos no se guarda: el navegador la conoce al cargarlos.
- Si la misma clave está en dos carpetas de `assets` de un nivel, **gana la primera de la lista**
  (la del nivel antes que `comun`) y el validador lo advierte.
- **Animación:** archivos numerados `clave_1.svg`, `clave_2.svg`… se agrupan solos en una animación, en orden numérico.
  Todos los cuadros deben tener el mismo `viewBox`; si no, el generador da error.
  Los `fps` (por defecto 8) se ajustan en un archivo opcional `assets.config.json` que el generador respeta.
  Ahí mismo, `secuencia` cambia el orden de los cuadros y deja repetirlos (`[1, 1, 1, 1, 1, 2]`): un parpadeo
  se hace con dos dibujos y no con seis archivos iguales.
  El generador lista cada animación que formó y advierte si la numeración no va seguida desde 1: un nombre
  como `moneda_5` casi nunca es un cuadro.
- El validador cruza cada clave del mapa y del contenido contra el manifiesto: imagen o video que falta es
  **error**; voz que falta es **advertencia** (se usa voz sintetizada, sin pedir el archivo).

### 8.2 SVG

- El motor convierte cada SVG en textura al tamaño que se verá en pantalla, así que se ve nítido en tablet y en proyector.
- El generador exige que cada SVG tenga `viewBox` (o `width` y `height`); de ahí salen `ancho` y `alto`.
- Advertencia si un SVG depende de archivos externos (fuentes o imágenes enlazadas): al usarse como textura no se cargan.
- Solo se aceptan imágenes SVG. Un `.png`, `.webp` u otra imagen de píxeles en la carpeta de assets, o en un
  `assets.json`, es un **error** (`assets/fondo.png: el motor solo acepta imágenes SVG; conviértela a .svg`).

### 8.3 Carpeta o CDN

Por defecto los assets se buscan junto a cada `nivel.json`. Para servirlos desde otro lugar:

```js
crearEscenario(elemento, {
  raizDeAssets: 'https://assets.pardalis.mx/aventura/',
  origenesPermitidos: ['https://assets.pardalis.mx'],
  ...
});
```

La estructura de carpetas es la misma en ambos casos; solo cambia la raíz. Así en desarrollo se usa la carpeta
local y en producción el CDN, sin tocar los niveles.

La raíz ocupa el lugar de **la carpeta que contiene a las carpetas de los niveles**. Con el nivel en
`/niveles/barrio/nivel.json` y la raíz de arriba, la carpeta de assets `"."` es
`https://assets.pardalis.mx/aventura/barrio/` y `"../comun"` es `https://assets.pardalis.mx/aventura/comun/`.
Los manifiestos `assets.json` también se leen de ahí.

- **El CDN debe enviar cabeceras CORS** (`Access-Control-Allow-Origin`). Sin ellas el navegador no permite usar
  las imágenes como texturas.
- Seguridad (igual que hoy): claves relativas, sin `..`, sin URLs completas dentro de los niveles, y solo el
  mismo origen o los de `origenesPermitidos`.

### 8.4 Carga

1. **Antes de arrancar:** imágenes del escenario, personajes presentes y sonidos de interfaz.
2. **En segundo plano:** voces, en el orden en que pueden aparecer; videos, al acercarse su paso.
3. **Entre niveles:** se conserva lo que el nivel nuevo también usa (la carpeta `comun`) y se libera el resto.

## 9. Mapa y escenario 3D

### 9.1 Tiled visto desde arriba

El mapa es el **plano del lugar**. `x` es izquierda–derecha; `y` es profundidad (más abajo en Tiled = más cerca
de la cámara). La altura no se dibuja en el mapa: sale del tamaño de cada sprite.

| Capa | Tipo | Contenido |
| --- | --- | --- |
| `suelo` | Capa de imagen | La textura del piso, tal como se ve desde arriba. |
| `telones` | Capa de objetos | Líneas donde se levanta un fondo vertical (fachadas, cielo). Propiedades `asset` y `alto`. |
| `decorado` | Capa de objetos | Rectángulos: su forma es **la huella real** del objeto en el piso. Propiedad `asset` y clase del catálogo. |
| `npcs` | Capa de objetos | Un punto por personaje: `id`, `mira`. |
| `interaccion` | Capa de objetos | `inicioJugador`, `punto`, `salida`, `zona`. |
| `piso` | Capa de objetos | Polígonos por donde se puede caminar. |

Lo que se dibuja en el plano es exactamente lo que bloquea el paso: no hay ajustes de «huella» a mano.

El **catálogo de decorado** tiene tres clases, que dicen cómo se dibuja el objeto y sirven para cualquier lugar:
`parado` (papel vertical; bloquea el paso), `plano` (pintado sobre el piso; se puede pisar) y `colgado`
(papel vertical en lo alto; no bloquea).

Una **zona** se identifica por su nombre y puede llevar `grupo` (qué lista de `comentarios` del contenido se usa
al entrar) y `espera` (segundos antes de repetir, por defecto 20).

Un **NPC** del mapa debe ser un personaje de `meta.personajes`. Su diálogo en el contenido es opcional:
sin él, el personaje está en el escenario pero no se puede tocar.

El detalle de cada capa y propiedad está en [`NIVELES.md`](NIVELES.md).

### 9.2 Unidades

`mundo.pixelesPorMetro` (por defecto 100) convierte tanto los píxeles del mapa como los de los sprites.
Un personaje de 160 px de alto mide 1.6 m en el escenario.

### 9.3 Cámara y planos

- Cámara en perspectiva que sigue al jugador con un ángulo fijo configurable en `mundo.camara`, con los mismos
  campos que un plano: `{ "distancia": 8, "altura": 4, "giro": 0 }` (metros y grados; esos son los valores por defecto).
- El color que se ve donde no hay piso ni telones es `mundo.fondo` (`"#rrggbb"`; por defecto un cielo claro,
  `"#bfe6f5"`). Así un interior no deja ver cielo y un exterior puede ser de tarde o de noche.
- Los **planos** para cinemáticas viven en `mundo.planos`:

```jsonc
"planos": { "plano_sala": { "mira": "sillon", "distancia": 6, "altura": 2.5, "giro": 20 } }
```

- Los planos se crean con la **cámara libre** del modo depuración (`depurar: true`). No hay editor aparte.

| Control | Acción |
| --- | --- |
| `C` | Entra o sale de la cámara libre (el juego se pausa mientras tanto) |
| Arrastrar | Gira alrededor del punto que se mira; hacia arriba o abajo, baja o sube la cámara |
| Rueda | Acerca o aleja |
| Clic en un personaje, en un objeto con `id` o cerca de un punto | Lo fija como `mira` del plano |
| `P` | Copia el plano actual como JSON, listo para pegar en `mundo.planos` |
| `1`–`9` | Salta a los planos ya definidos, para compararlos |

Es parte del motor, pero solo se carga con `depurar: true`: no pesa en producción.
En ese modo se dibujan también las guías del mapa (piso, huellas, zonas, salida y puntos, con su nombre).

### 9.4 Lo que se dibuja dónde

| Qué | Dónde |
| --- | --- |
| Piso, telones, decorado, personajes, sombras, efectos | Three.js (WebGL) |
| Globos de diálogo, opciones, tarjetas de vocabulario, botones, franjas de cine, video | DOM encima del lienzo |

La interfaz en DOM da texto nítido y accesible. Vive dentro de un *shadow root*, así los estilos del host
(Tailwind incluido) no la rompen. Se personaliza con variables CSS: `--escenario-fuente`, `--escenario-color-globo`…

### 9.5 Controles

El jugador se mueve de dos formas, que conviven:

- **Tocar o hacer clic** en un lugar del piso: su personaje camina hasta ahí, rodeando el decorado. Si el lugar
  no se puede alcanzar, llega lo más cerca que se pueda. Tocar a un personaje o a un objeto interactivo lo lleva
  junto a él y empieza su diálogo.
- **Teclado:** mantener oprimida `W` `A` `S` `D` o una flecha lo hace caminar hacia ese lado. El teclado manda
  sobre el lugar tocado. Durante un diálogo o un minijuego no mueve al jugador. Contra lo que estorba, el jugador
  se desliza por su orilla; si va de frente contra algo y a menos de medio metro de lado puede librarlo (un
  arbusto, una maceta), lo rodea por el lado más cercano en vez de quedarse pegado.

En los diálogos, `Enter` o la barra espaciadora siguen la línea, y las teclas `1` a `9` eligen una opción.
Con las tarjetas de opciones a la vista y el foco en ningún lado, `Enter`, la barra espaciadora o `Tab` llevan el
foco a la primera tarjeta (`Tab` con mayúsculas, a la última) sin elegirla; la segunda vez, la tecla la elige.
`Enter` y la barra descansan medio segundo al salir las tarjetas y al enfocar una, para que dos oprimidas
seguidas no elijan la primera tarjeta sin querer.
Con el foco en un botón o un campo (del host, de un minijuego o una tarjeta de opciones), `Enter` y la barra
espaciadora son de ese botón: el motor no las cancela ni las usa para hablar o seguir la línea.
Un toque solo cierra una línea cuando ya lleva medio segundo a la vista, y después de que un toque o una tecla
cierran la última, hablar descansa medio segundo: la capa de toque se queda atrapando toques y la tecla de
hablar no pide hablar. Así un doble toque ni se salta una línea ni empieza una plática que nadie pidió.

## 10. Partida

La partida guarda el estado de cada nivel visitado:

```jsonc
{
  "v": 1,
  "nivel": "barrio",
  "niveles": { "casa": { "estado": { ... } }, "barrio": { "estado": { ... }, "momento": { ... } } },
  "compartidas": { "flor": true }
}
```

`compartidas` guarda las variables de la aventura (las de `estado.compartidas` de cada nivel) y solo aparece
cuando hay alguna. Al empezar un nivel, recibe de ahí las que él declara.

Una partida corrupta o de otra versión se ignora con advertencia; nunca impide jugar.
No se leen partidas de la versión 2.0.

## 11. Paquete

- Se publica **JavaScript compilado** (ESM) con tipos `.d.ts`: funciona en cualquier empaquetador y da
  autocompletado aunque el host esté escrito en JavaScript.
- **Ningún framework como dependencia.** Dependencias: `three` y `zod`.
- **Importar el paquete no toca `window` ni `document`**: se puede importar en código que también corre en
  el servidor. Solo `crearEscenario()` necesita navegador.
- Entradas: `@pardalis/escenario-engine` (navegador) y `@pardalis/escenario-engine/validar` (sin navegador).
- CLI: `escenario-engine validar <nivel.json> [--minijuegos A,B]` y `escenario-engine assets <carpeta>`;
  corre en Bun y en Node.
- Se quita `private: true` y `typescript` deja de ser dependencia de quien lo usa.
- Mientras no esté publicado en npm se instala desde GitHub: el script `prepare` construye `dist/` al instalar
  (los pasos, que cambian según el gestor de paquetes, están en el [`README`](../README.md)).

## 12. Uso por framework

**Svelte 5 (JavaScript)**

```svelte
<script>
  import { crearEscenario } from '@pardalis/escenario-engine';
  let { opciones } = $props();
  let elemento;

  $effect(() => {
    const cancelar = new AbortController();
    let juego;
    crearEscenario(elemento, { ...opciones, senal: cancelar.signal })
      .then((creado) => { juego = creado; })
      .catch((error) => console.error(error.problemas ?? error));
    return () => { cancelar.abort(); juego?.destruir(); };
  });
</script>

<div bind:this={elemento} class="h-full w-full"></div>
```

**Astro**

```astro
<div id="juego" style="width:100%;height:100vh"></div>
<script>
  import { crearEscenario } from '@pardalis/escenario-engine';
  const juego = await crearEscenario(document.querySelector('#juego'), { nivel: '/niveles/casa/nivel.json' });
  addEventListener('pagehide', () => juego.destruir());
</script>
```

**JavaScript sin framework:** igual que el `<script>` de Astro, en un `<script type="module">`.

Un minijuego puede estar hecho con cualquier framework, porque solo recibe un elemento:

```js
import { mount, unmount } from 'svelte';
import Juego from './Tortilleria.svelte';

export const Tortilleria = ({ elemento, config, audio, senal }) =>
  new Promise((terminar) => {
    const componente = mount(Juego, { target: elemento, props: { config, audio, terminar } });
    senal.addEventListener('abort', () => unmount(componente), { once: true });
  });
```

## 13. Orden de construcción

Repositorio limpio: se parte de cero y la versión 2.0 queda en el historial de git.

1. **Paquete:** estructura, build a JavaScript con tipos, pruebas, CLI vacío. Se puede instalar desde otro proyecto.
2. **Núcleo:** esquema del contenido, pasos, condiciones, estado, partida, validación. Todo con pruebas, sin navegador.
3. **Assets:** generador de manifiesto, validación cruzada, `raizDeAssets`, carga de SVG como textura.
4. **Escenario:** lector de Tiled desde arriba, piso, telones, personajes de papel, cámara que sigue al jugador.
5. **Interfaz y audio:** globos, opciones, tarjetas de vocabulario, voces con respaldo de voz sintetizada.
6. **Minijuegos en DOM.**
7. **Cinemáticas:** pasos nuevos, `juntos`, saltar, video, modo código, cámara libre de depuración.
8. **Varios niveles:** la casa y el barrio de punta a punta, con partida.

Cada fase termina con tipos y pruebas en verde, el validador aceptando el nivel de ejemplo y la demo funcionando.

## 14. Pendiente

- Nombres finales de los eventos (§4): se ajustan al usarlos en el primer host real.
- Cargar el nivel por detrás de un video (§7.4).
- El campo `momento` de la partida (§10): hoy, al volver a un nivel, el jugador aparece en su inicio.

Resuelto: el motor se escribe en **TypeScript estricto** y se publica como JavaScript compilado con tipos
(ver `AGENTS.md` §4.5).
