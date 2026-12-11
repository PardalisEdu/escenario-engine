# escenario-engine 3.0 — API pública y decisiones de diseño

Para quién es cada documento:

- [`README.md`](../README.md): instalar y empezar.
- **Este documento:** la API pública en detalle (opciones, eventos, métodos, minijuegos, cinemáticas en código) y por qué se decidió así.
- [`NIVELES.md`](NIVELES.md): el formato de los niveles (`nivel.json`, mapa, contenido, assets, pasos, condiciones).
- [`AGENTS.md`](../AGENTS.md): arquitectura y reglas de código.

Es una **reescritura completa**: no hay compatibilidad con la versión 2.0 (`EscenarioEngine` sobre Phaser),
ni con sus mapas, ni con sus partidas guardadas. Los números de sección se citan desde comentarios del
código: no los renumeres.

## 1. Objetivo

Un paquete simple de usar que dibuje el modo Aventura de Pardalis con estilo «papel»:
**personajes y objetos 2D parados dentro de un escenario 3D**, con cámara en perspectiva.

| Decisión | Resultado |
| --- | --- |
| Motor gráfico | **Three.js** (se retira Phaser) |
| Mapa | **Tiled visto desde arriba** (plano del lugar) |
| API pública | **Totalmente en español** |
| Framework del host | **Ninguno**: funciona igual en Svelte, Astro o JavaScript sin framework |
| Assets | **Carpeta local o CDN**. El arte es **SVG** |
| Cinemáticas | Tres formas: **JSON**, **código** y **video pregrabado** |
| La casa | Nivel intermedio: solo aloja la intro y lleva al escenario principal |
| Animaciones | **Archivos SVG numerados** que se agrupan solos |
| Planos de cámara | Se crean con la **cámara libre del modo depuración**; no hay editor aparte |
| Versión anterior | **Se reescribe todo.** Sin compatibilidad hacia atrás |

Los principios de Pardalis (nunca castigar, nada requiere leer, el motor no navega ni guarda por su cuenta,
lo validado no falla al jugar) están en [`AGENTS.md` sección 2](../AGENTS.md).

## 2. Reescritura: qué se toma de la versión anterior

De la versión 2.0 se toman **ideas**, no archivos ni formatos:

| Idea que se mantiene | Por qué |
| --- | --- |
| Un nivel es **datos** (mapa + contenido), no código | Quien escribe niveles no programa. |
| Núcleo de lógica separado del dibujo | Permite validar niveles en CI sin navegador y probar la lógica sin WebGL. |
| Validación por fases con mensajes que apuntan a la ruta del problema | Un nivel roto se detecta antes de jugar. |
| Diálogos como lista de pasos con condiciones | Las cinemáticas usan ese mismo lenguaje. |
| El motor avisa con eventos y el host decide guardar y navegar | El paquete no impone dónde se guarda. |

No se arrastra: Phaser, el formato v1 sin mapa, los mapas en coordenadas de pantalla, el contrato de
minijuegos sobre escenas del motor gráfico, las migraciones de partidas viejas y las advertencias de deprecación.

La estructura del código (carpetas, puertos, adaptadores) y sus reglas están en [`AGENTS.md` sección 3](../AGENTS.md).

## 3. Uso mínimo

Está en el [`README`](../README.md#uso). Con eso el juego muestra el botón de jugar, reproduce la intro de la
casa, pasa al barrio y avisa cada vez que conviene guardar.

## 4. `crearEscenario(elemento, opciones)`

Devuelve una promesa que **se resuelve cuando el nivel ya se puede jugar** y **rechaza** con `ErrorDeEscenario`
si no pudo arrancar. `error.problemas` es la lista de mensajes del validador (uno por problema, con su ruta).

`elemento` es un `HTMLElement`. El motor ocupa todo su tamaño y se adapta si cambia.

Lo que llega en la llamada se revisa antes de usarlo, y sus problemas también van en `error.problemas`, todos
juntos: un elemento que no se encontró, un id de nivel mal escrito, un minijuego que no se importó.
Con `niveles` registrados, un `nivel` que no es ninguno de sus ids ni parece una dirección (no lleva `/` ni `.`)
es un error: casi siempre es un id mal escrito.
Una opción que no existe solo da una advertencia en la consola (para no romper a un host que todavía pasa una
opción de otra versión). Una opción en `null` cuenta igual que no ponerla (salvo `nivel`, que es obligatoria).

```js
import { crearEscenario, ErrorDeEscenario } from '@pardalis/escenario-engine';

const cancelacion = new AbortController();   // cancelacion.abort() si el componente se desmonta mientras carga
try {
  const juego = await crearEscenario(elemento, {
    nivel: '/niveles/casa/nivel.json',
    alCargar: ({ cargados, total }) => dibujarBarra(cargados / total),
    senal: cancelacion.signal,
  });
} catch (error) {
  if (error instanceof ErrorDeEscenario) mostrar(error.problemas.join('\n'));
}
```

`error.problemas` trae **todos** los problemas juntos, cada uno con su ruta, por ejemplo
`opciones.nivel: "csa" no está en "niveles" (casa, barrio) ni es la dirección de un nivel.json`.

Todo lo que el paquete exporta son `crearEscenario`, el objeto `juego` y `ErrorDeEscenario`; lo demás son tipos.
Cada uno trae su explicación al pasar el cursor en el editor.

### Opciones

| Opción | Tipo | Por defecto | Qué es |
| --- | --- | --- | --- |
| `niveles` | `Record<string, string>` | — | Id de nivel → URL de su `nivel.json`. |
| `nivel` | `string` | — | Id del nivel inicial, o directamente una URL si solo hay un nivel. |
| `minijuegos` | `Record<string, Minijuego>` | `{}` | Ver la sección 6. |
| `cinematicas` | `Record<string, CinematicaEnCodigo>` | `{}` | Cinemáticas escritas en código. Ver la sección 7. |
| `partida` | `unknown` | `undefined` | Partida a restaurar. Corrupta o de otra versión: se ignora con advertencia. Si nombra un nivel de `niveles`, el juego continúa en ese nivel y no en `nivel`. |
| `raizDeAssets` | `string` | junto a cada `nivel.json` | Carpeta o CDN donde están los assets. Ver la sección 8.3. |
| `origenesPermitidos` | `string[]` | `[]` | Orígenes HTTPS externos permitidos (el CDN). |
| `idioma` | `'es' \| 'en'` | `'es'` | Idioma base de la interfaz. |
| `iniciarCon` | `'boton' \| 'host'` | `'boton'` | Quién da el primer toque que desbloquea el audio. Ver la sección 7.5. |
| `proyeccion` | `boolean` | `false` | Modo salón de clases: todo más grande. |
| `pausarAlOcultar` | `boolean` | `true` | Pausa juego, audio y video mientras la página no se ve y los reanuda al volver. Ver «Pausa al ocultar la página». |
| `alCargar` | `({ cargados, total }) => void` | — | Progreso de carga de las imágenes de cada nivel, para que el host dibuje su propia barra. Avisa una vez al empezar (0 de `total`) y otra por cada archivo. |
| `senal` | `AbortSignal` | — | Cancela la creación (por ejemplo, si el componente se desmonta mientras carga). |
| `depurar` | `boolean` | `false` | Dibuja piso, huellas y zonas, y activa la cámara libre (sección 9.3). |

### El objeto `juego`

| Miembro | Qué hace |
| --- | --- |
| `on(evento, funcion)` | Escucha un evento. **Devuelve una función que cancela la suscripción.** |
| `guardar()` | Devuelve la partida actual como objeto plano. |
| `cargar(nivel)` | Cambia de nivel reutilizando el mismo lienzo. `nivel` es un id de `niveles` o la dirección de un `nivel.json`. Rechaza con `ErrorDeEscenario` si el nivel tiene errores o no cargó alguna imagen (entonces sigue el nivel que estaba). |
| `reproducir(idDeCinematica)` | Lanza una cinemática del nivel actual, aunque ya se haya visto. Promesa que se resuelve al terminar. |
| `interrumpir()` | Salta la cinemática o cierra el diálogo en curso. |
| `pausar()` / `reanudar()` | Congela y reanuda juego, audio y video. Una frase del juego que se estaba diciendo se corta y, al reanudar, se dice otra vez desde el principio. Volver a la página nunca deshace un `pausar()`. Lo que diga el host con `decir()` sí se oye en pausa. |
| `volumen` | Volumen general, de 0 a 1 (empieza en 1). Multiplica a los tres canales. |
| `silenciado` | `true` = no se oye nada, sin olvidar los volúmenes. El juego sigue avanzando (no es una pausa). |
| `volumenes` / `ajustarVolumenes(cambios)` | El volumen de cada canal (`musica`, `voces`, `efectos`), de 0 a 1. `ajustarVolumenes({ musica: 0.3 })` cambia solo los canales que se escriben. |
| `decir(texto, { idioma, clave?, voz?, quien? })` | El host dice algo con la voz del motor. Ver «Volumen y voz del host». |
| `callar()` | Calla lo que el host dice con `decir()`. Nunca corta las líneas del juego. |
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

Al crear el escenario, `proveedorDeVoz` elige cómo decir una frase si falta su grabación o falla al reproducirse.
Acepta `'navegador'` o un objeto que implemente `ProveedorDeVoz`. Si se omite, solo se oyen las grabaciones.
Cuando una línea queda sin voz, el globo permanece el tiempo de lectura y luego avanza. El jugador también puede tocar para continuar.

El método `decir(frase, senal)` recibe el texto, el idioma, los ajustes de voz del personaje y el volumen efectivo
de 0 a 1. Su promesa devuelve `'dicho'` cuando termina el audio o `'sin_voz'` si no pudo hablar.
Cuando se cancela la señal, el proveedor debe detener la reproducción y resolver la promesa.
Si el proveedor necesita liberar recursos, puede implementar `destruir()`: el juego lo llama al destruirse.

`juego.decir` dice algo del host (una palabra del cuaderno, la pantalla final) con la voz del motor, en vez de
usar `speechSynthesis` por su cuenta:

- Todo lo que se dice pasa por **una sola fila**: lo del host espera a que termine la línea del juego, y la
  línea del juego espera a que termine lo del host. Nada se encima ni se corta.
  El tope de tiempo de una frase (por si la voz del dispositivo nunca avisa que terminó) empieza a contar
  cuando le toca hablar, no mientras espera en la fila.
- Se oye **aunque el juego esté en pausa**: el host suele pausar justo para mostrar lo suyo.
- Una frase nueva de `juego.decir` corta la anterior de `juego.decir` (no las del juego).
- `clave` es una voz grabada del nivel actual; si falta, se usa el proveedor configurado y se avisa en la consola
  **una vez por clave y por nivel**.
- `quien` es el id de un personaje del nivel actual: la frase suena con su `voz` de `meta.personajes`
  ([`NIVELES.md`](NIVELES.md)), igual que sus líneas. Un id que el nivel no tiene no es un error: se avisa una
  vez por nivel y se usa la voz normal.
- `voz` es `{ tono, velocidad }`, como la de `meta.personajes`. **Si llegan `voz` y `quien`, gana `voz`**: es lo
  más concreto que pidió el host.
- `juego.callar()` corta lo que el host está diciendo y la frase del host que esperaba su turno; sus promesas
  terminan en ese momento. Para cortar las líneas del juego está `interrumpir()`.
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
| `dialogo` | `{ fase, origen, id }` | Empezó (`'inicio'`) o terminó (`'fin'`) un diálogo que no es una cinemática. Ver «Diálogos». |
| `minijuego` | `{ nombre, fase }`; al cerrarse, también `{ exito, cambios }` | Se abrió o se cerró un minijuego. Se dibuja dentro del elemento del juego, así que queda debajo de lo que el host tenga encima: con este evento lo esconde. Ver «Al cerrarse un minijuego». |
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
- mientras se espera el botón de inicio (sección 7.5), volver a la página no echa a andar el tiempo.

Con `pausarAlOcultar: false` el motor no escucha nada y el host decide qué hacer.

## 5. Niveles

El formato de un nivel (carpetas, mapa, contenido, assets) está en [`NIVELES.md`](NIVELES.md).

### 5.2 `nivel.json`

Dice de qué archivos se compone el nivel; sus rutas son relativas a él. Detalle: [`NIVELES.md` sección 1](NIVELES.md#1-niveljson).

### 5.3 La casa como nivel intermedio

Decisión de diseño: **la casa es un nivel que solo aloja la intro**. Su contenido no declara `jugador`: solo una cinemática
`alEntrar` que termina con `{ "sale": "barrio" }`. El motor carga `barrio` y ahí empieza el juego de verdad.

## 6. Minijuegos

Un minijuego no recibe una escena del motor gráfico: recibe **un elemento del DOM** a pantalla completa
encima del escenario. Puede llenarlo con lo que quiera: un componente, un `<canvas>` o HTML a mano.
El nivel lo llama con el paso `{ "juego": "Tortilleria" }` ([`NIVELES.md`](NIVELES.md)).

```js
/** @type {import('@pardalis/escenario-engine').Minijuego} */
export function Tortilleria({ elemento, assets, senal }) {
  return new Promise((terminar) => {
    const tortilla = document.createElement('img');
    tortilla.src = assets.url('item_tortillas');
    tortilla.onclick = () => terminar({ exito: true, otorgar: { tortillas: true } });
    elemento.append(tortilla);
    senal.addEventListener('abort', () => terminar({ exito: false }));
  });
}
```

| Campo | Qué es |
| --- | --- |
| `elemento` | `HTMLElement` vacío. El motor lo crea antes y lo borra después. Está en el DOM normal, así que le aplican los estilos del host. |
| `config` | Lo que venga en el paso `{ "juego": ..., "config": ... }`. |
| `estado` | Solo lectura: `obtener(nombre)`, `cumple(condicion)`. Para cambiarlo se usa `otorgar` en el resultado. |
| `audio` | `tocar(clave, { volumen?, tono? })` (`volumen` de 0 a 1; `tono` de 0.25 a 4 es la velocidad de reproducción, y con ella la nota: `1.2` suena más agudo, para que un acierto tras otro suba de nota), `tocarTono(frecuenciaEnHertz, duracionEnSegundos)` (un «ding» sin archivo) y `decir(texto, idioma, clave?, quien?)`. `decir` devuelve una promesa que termina cuando acaba de hablar: `await audio.decir('¡Lechuga!', 'es'); await audio.decir('lettuce!', 'en');`. Solo se dice una frase a la vez: una frase nueva **corta** la que estuviera sonando. `quien` es el id de un personaje del nivel: la frase suena con su `voz` de `meta.personajes` (`audio.decir('lettuce!', 'en', undefined, 'bobby')`). Una clave sin voz grabada o un `quien` que el nivel no tiene se avisan una vez por nivel y nunca lanzan un error. |
| `azar` | `azar()` entrega un número de 0 a 1, como `Math.random`. Úsalo en vez de `Math.random()`: así el motor tiene un solo lugar donde cambiar el azar. |
| `assets` | `url(clave)` para usar imágenes del manifiesto (de una animación, su primer cuadro); `cuadros(clave)` y `animar(imagen, clave, senal?)` para las animaciones: ver «Imágenes animadas en un minijuego». |
| `senal` | `AbortSignal`: se dispara si el host destruye el juego. El minijuego debe limpiar lo suyo. |
| `pausado` | `true` mientras el juego está en pausa (`juego.pausar()`, la página oculta o antes del botón de inicio). Ver «Pausa en un minijuego». |
| `alPausarOReanudar` | `alPausarOReanudar((pausado) => …, senal?)`: avisa cada vez que el juego se pausa o se reanuda. Devuelve la función que deja de avisar. |
| `enCadaCuadro` | `enCadaCuadro((segundos) => …, senal?)`: llama en cada cuadro con los segundos del reloj del juego, que no avanza en pausa. Devuelve la función que la detiene. |

Resultado: `{ exito: boolean, otorgar?: Record<string, valor> }`. `exito: false` nunca es un castigo: lleva al
diálogo amable `siNo`. Si la función lanza un error se trata como `{ exito: false }`. En `otorgar`, un valor
puede ser también `{ suma: n }` o `{ resta: n }`: el motor hace la cuenta con el número que la variable tenga en
ese momento, así el minijuego no tiene que leer el total y devolverlo.

El motor coloca `elemento` a pantalla completa con un marco propio, así que el minijuego puede ponerle cualquier
estilo sin perder su lugar. Un ejemplo completo está en [`ejemplo/tortilleria.ts`](../ejemplo/tortilleria.ts).

### Imágenes animadas en un minijuego

Los personajes de un minijuego se mueven igual que en el escenario. `assets.animar(imagen, clave)` le va
cambiando el `src` a un `<img>` con los cuadros de una animación del manifiesto, al ritmo (`fps`) y en el orden
(`secuencia`) de `assets.config.json` ([`NIVELES.md` sección 4](NIVELES.md#4-assets-imágenes-voces-y-videos)), y la
repite sin fin. Devuelve un control con dos métodos:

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

Cuando el host pausa el juego o la página deja de verse, nadie está viendo el minijuego: lo que se mueve solo
debe quedarse quieto, para que nadie pierda una estrella por chiles que cayeron detrás de un aviso. El motor ya
detiene lo suyo: `audio.decir` espera a que se reanude (y repite desde el principio la frase que la pausa cortó),
`assets.animar` se detiene, y `audio.tocar` y `audio.tocarTono` no suenan mientras dure la pausa. Lo que el
minijuego mueve por su cuenta lo detiene él:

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
el motor) tiene que darle también `assets.cuadros`, `assets.animar`, `pausado`, `alPausarOReanudar` y
`enCadaCuadro`; TypeScript lo señala. Para una prueba sin pausa bastan `pausado: false`,
`alPausarOReanudar: () => () => {}` y un `enCadaCuadro` hecho con `requestAnimationFrame`. Y para
las animaciones basta con poner el primer cuadro: `animar: (imagen, clave) => { imagen.src = url(clave); return { cambiar:
(otra) => { imagen.src = url(otra); }, detener: () => {} }; }`.

## 7. Cinemáticas

Una cinemática es una lista de **pasos**: el mismo lenguaje que ya usan los diálogos, con pasos nuevos.
Se declara en `contenido.json` y se escribe de una de tres formas: pasos en JSON, código o video.

### 7.1 Declaración

Los campos (`inicia`, `cuando`, `saltable`, `pasos` o `codigo`) están en [`NIVELES.md`](NIVELES.md#cinematicas).
Al terminar, el motor marca `vista.<id>` en el estado.

### 7.2 Pasos nuevos: JSON y código

Qué hace cada paso está en [`NIVELES.md`](NIVELES.md#pasos-de-escena). Esta tabla es el equivalente en código:

| Paso JSON | En código |
| --- | --- |
| `{ "juntos": [ ...pasos ] }` | `escena.juntos(a, b)` |
| `{ "espera": 2 }` | `escena.espera(2)` |
| `{ "camara": "plano", "duracion": 2 }` | `escena.camara('plano', { duracion })` |
| `{ "mira": "tommy", "hacia": "mama" }` | `escena.mira('tommy', 'mama')` |
| `{ "anima": "tommy", "con": "clave", "repite": true }` | `escena.anima('tommy', 'clave', { repite })` |
| `{ "aparece": "mama", "en": "puerta" }` | `escena.aparece('mama', 'puerta')` |
| `{ "desaparece": "mama" }` | `escena.desaparece('mama')` |
| `{ "musica": "clave" }` / `{ "sonido": "clave" }` | `escena.musica('clave')` / `escena.sonido('clave')` |
| `{ "fundido": "abrir", "duracion": 1 }` | `escena.fundido('abrir', { duracion })` |
| `{ "video": "clave" }` | `escena.video('clave')` |
| `{ "sale": "barrio" }` | `escena.sale('barrio')` |
| `{ "acompana": "bobby" }` | `escena.acompana('bobby')` |

Los pasos de los diálogos (`dice`, `camina`, `efecto`, `pon`, `secuencia`) también tienen su método.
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
  if (!escena.estado.cumple('tengo tortillas')) {
    escena.sale('barrio');
  }
}
```

Se registra en `crearEscenario({ cinematicas: { intro } })` y en el JSON se declara `"codigo": "intro"`.
`escena` ofrece además `escena.efecto()`, `escena.secuencia()`, `escena.estado` (lectura y `pon`) y `escena.senal`.
Las opciones de `escena.dice` se llaman igual que los campos del paso `dice`: `audio`, `trad`, `en` + `es`
(siempre juntos) para una tarjeta de vocabulario, y `con`, `reacciona` y `piensa`. `escena.video` acepta
`{ es, en }` como el paso. El paso `cuando` no tiene método: en código se escribe un `if` con
`escena.estado.cumple('...')`.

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
- Si el video no se puede reproducir, la cinemática continúa con el paso siguiente (nunca se queda trabada).
- Pendiente: que el nivel termine de cargar por detrás mientras se ve el video (sección 14).

### 7.5 Reglas

- **Saltar** pone la cinemática en modo rápido: cada paso se resuelve al instante dejando su resultado final.
  Vale igual para JSON y para código. Qué pasos se omiten y cuáles dejan resultado: [`NIVELES.md`](NIVELES.md#cinematicas).
  `juego.interrumpir()` salta también una cinemática con `saltable: false`: ese campo solo decide si el jugador
  ve el botón.
- Durante una cinemática se bloquean toques y teclado y aparecen las franjas de cine (`mundo.franjas`).
- **Audio al inicio:** los navegadores no dejan sonar nada hasta el primer toque. Con `iniciarCon: 'boton'`
  el motor muestra un botón grande de jugar; con `'host'` el host garantiza que ya hubo un toque.
  Con el botón, el tiempo no pasa hasta que lo tocan: la cinemática de entrada empieza con ese toque.
- Con «movimiento reducido» activo en el sistema, los movimientos de cámara se vuelven cortes.
- Si se guarda a media cinemática, al volver empieza de nuevo.

### 7.6 Detalles definidos al construir

El diseño no decía estos detalles; así quedaron. Si alguno debe cambiar, se cambia aquí primero.
Lo que ve quien escribe niveles (acompañante, caras, variables en textos, condiciones) está en [`NIVELES.md`](NIVELES.md).

- **`juego.cargar()` no cierra la pantalla a negro:** ahí el host decide su propia transición. Entre niveles
  que cambia el motor, sí se cierra sola y el nivel nuevo la abre al empezar.
- **Una cinemática espera su turno:** nunca interrumpe un diálogo; varias en espera se reproducen en orden.
  La de un objetivo que ya venía cumplido en la partida, si no se había visto, empieza al entrar al nivel.
- **Quién se dibuja encima:** entre hojas paradas (personajes y decorado `parado` o `colgado`), la que pisa más
  cerca de la cámara se dibuja encima, medido desde el punto donde pisa cada una y no desde su centro: si no, un
  árbol alto detrás del jugador se dibujaba encima de él (`orden-de-lo-transparente.ts`).
- **Lo que tapa al jugador se aclara:** el escenario sabe quién es el jugador
  (`Escenario.marcarJugador`, que llama la aplicación al montar el nivel) y, en cada cuadro, aclara hasta 35 % de
  opacidad cada objeto `parado` que pise más cerca de la cámara que el jugador y le cubra en la pantalla al menos
  una cuarta parte de su mitad de arriba (lo bajito que solo le tapa los pies no se aclara). A media vuelta del
  jugador se mide con su ancho completo, para que el objeto no parpadee. Vuelve a su color con la misma suavidad
  (unas dos décimas de segundo).
- **`confeti`** son papelitos (rectángulos que giran) con un tamaño que crece con la distancia, para verse igual
  en un plano cercano que en uno de 13 metros.
- **Caminos:** al cargar el nivel se corta el piso en una rejilla (celdas de un cuarto de metro, sin las huellas
  del decorado `parado`). Con ella, el jugador al tocar un lugar y los pasos `camina` rodean lo que estorba.
- **El id de un nivel** es su clave en `niveles`; si se cargó por su dirección, es el `meta.id` de su contenido.
- **Desde que un nivel sale hacia otro,** la partida ya dice que el jugador está en el nivel de destino
  (`partida.nivel`), aunque ese nivel todavía esté cargando. Así, si el juego se cierra en ese momento,
  continúa en el destino y no en un nivel intermedio (como la casa) que ya no tiene nada que hacer.
  Si el destino no carga, el juego vuelve al nivel anterior y la partida lo nombra otra vez; si tampoco
  se puede volver, la partida sigue nombrando el destino, para intentarlo de nuevo al abrir el juego.
- **Si el nivel siguiente no logra empezar** (por ejemplo, no cargó una imagen), se vuelve a jugar el anterior
  con su estado guardado y el host recibe el evento `error`.
- **Cada nivel tiene su propio estado.** Solo las variables de `estado.compartidas` viajan con la partida (sección 10).

## 8. Assets

El formato (claves, animaciones, `assets.config.json`, qué revisa el validador) está en
[`NIVELES.md` sección 4](NIVELES.md#4-assets-imágenes-voces-y-videos).

### 8.1 Manifiesto generado

Cada carpeta de assets lleva un `assets.json` que **nadie escribe a mano**: lo genera
`bunx escenario-engine assets <carpeta>`. Es un diccionario clave → asset:

```jsonc
{
  "spr_mama":          { "tipo": "imagen", "archivo": "img/spr_mama.svg", "ancho": 110, "alto": 170 },
  "tommy_viendo_tele": { "tipo": "animacion", "cuadros": ["img/tommy_viendo_tele_1.svg", "img/tommy_viendo_tele_2.svg"], "fps": 4, "ancho": 90, "alto": 160 },
  "vo_mama_tortillas": { "tipo": "audio", "archivo": "voz/vo_mama_tortillas.mp3" },
  "intro_tele":        { "tipo": "video", "archivo": "video/intro_tele.mp4" }
}
```

La duración de audios y videos no se guarda: el navegador la conoce al cargarlos.

### 8.2 SVG

- El motor convierte cada SVG en textura al tamaño que se verá en pantalla, así que se ve nítido en tablet y en proyector.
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
- Seguridad: claves relativas, sin `..`, sin URLs completas dentro de los niveles, y solo el mismo origen o los
  de `origenesPermitidos`.

### 8.4 Carga

1. **Antes de arrancar:** imágenes del escenario, personajes presentes y sonidos de interfaz.
2. **En segundo plano:** voces, en el orden en que pueden aparecer; videos, al acercarse su paso.
3. **Entre niveles:** se conserva lo que el nivel nuevo también usa (la carpeta `comun`) y se libera el resto.

## 9. Mapa y escenario 3D

### 9.1 Tiled visto desde arriba

El mapa es el **plano del lugar**: lo que se dibuja en él es exactamente lo que bloquea el paso, sin ajustes de
«huella» a mano. La altura no está en el mapa: sale del tamaño de cada sprite.
Capas, clases y propiedades: [`NIVELES.md` sección 2](NIVELES.md#2-el-mapa-de-tiled).

### 9.2 Unidades

`mundo.pixelesPorMetro` (por defecto 100) convierte tanto los píxeles del mapa como los de los sprites.
Un personaje de 160 px de alto mide 1.6 m en el escenario.

### 9.3 Cámara y planos

- Cámara en perspectiva que sigue al jugador con un ángulo fijo, configurable en `mundo.camara`.
- Los **planos** para cinemáticas viven en `mundo.planos`. Los campos y cómo se crean con la **cámara libre**
  (`depurar: true`, teclas `C`, `P`, `1`–`9`) están en [`NIVELES.md`](NIVELES.md#crear-planos-con-la-cámara-libre).
  No hay editor aparte.
- La cámara libre es parte del motor, pero solo se carga con `depurar: true`: no pesa en producción.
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

| Para… | Con dedo o ratón | Con teclado |
| --- | --- | --- |
| Hablar con quien se tiene a la mano | — | `E`, `Enter` o la barra espaciadora |
| Seguir un diálogo | Tocar la pantalla | `Enter` o la barra espaciadora |
| Elegir una opción | Tocar su tarjeta | Las teclas `1` a `9`; o `Enter`, la barra espaciadora o `Tab` para llegar a la primera tarjeta, `Tab` hasta la que se quiere y otra vez `Enter` o la barra |
| Saltar una cinemática | Tocar el botón de saltar | `Tab` hasta el botón y `Enter` |

Detalles para que un doble toque o una tecla de más no hagan algo sin querer:

- Con las tarjetas de opciones a la vista y el foco en ningún lado, `Enter`, la barra espaciadora o `Tab` llevan
  el foco a la primera tarjeta (`Tab` con mayúsculas, a la última) sin elegirla; la segunda vez, la tecla la
  elige. Una tecla que se queda oprimida no elige: hay que soltarla y oprimirla otra vez.
- `Enter` y la barra descansan medio segundo al salir las tarjetas y al enfocar una.
- Con el foco en un botón, un enlace o un campo (del host, de un minijuego o una tarjeta de opciones), `Enter` y
  la barra espaciadora son de ese botón: el motor no las usa para hablar ni para seguir la línea. `E` sigue
  sirviendo para hablar, salvo dentro de un minijuego o de un diálogo del host.
- Un toque solo cierra una línea cuando ya lleva medio segundo a la vista, y después de que un toque o una tecla
  cierran la última, hablar descansa medio segundo: así un doble toque ni se salta una línea ni empieza una
  plática que nadie pidió.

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
- CLI: `escenario-engine validar <nivel.json> [--minijuegos A,B] [--cinematicas C,D]` y
  `escenario-engine assets <carpeta>`; corre en Bun y en Node.
- Mientras no esté publicado en npm se instala desde GitHub: el script `prepare` construye `dist/` al instalar
  (los pasos están en el [`README`](../README.md#instalar-desde-otro-proyecto)).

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

## 13. Avance por fases

El código se escribió de cero (la versión 2.0 queda en el historial de git). Cada fase terminó con tipos y
pruebas en verde, el validador aceptando el nivel de ejemplo y la demo funcionando.

| Fase | Qué incluye | Estado |
| --- | --- | --- |
| 1. Paquete | Estructura, construcción a JavaScript con tipos, pruebas, CLI | Hecha |
| 2. Núcleo | Contenido, pasos, condiciones, estado, partida, validación | Hecha |
| 3. Assets | Manifiesto, validación cruzada, carga de SVG | Hecha (`raizDeAssets` no se ha probado contra un CDN real) |
| 4. Escenario | Mapa de Tiled, piso, telones, personajes, cámara | Hecha |
| 5. Interfaz y audio | Globos, opciones, tarjetas, voces | Hecha (el audio no se ha oído en una prueba: verificar en un navegador con sonido) |
| 6. Minijuegos | Minijuegos en un elemento del DOM | Hecha |
| 7. Cinemáticas | Pasos nuevos, saltar, video, modo código, cámara libre | Hecha (el video no se ha probado con un MP4 real) |
| 8. Varios niveles | La casa y el barrio de punta a punta, con partida | Hecha |

## 14. Pendiente

- Nombres finales de los eventos (sección 4): se ajustan al usarlos en el primer host real.
- Cargar el nivel por detrás de un video (sección 7.4).
- El campo `momento` de la partida (sección 10): hoy, al volver a un nivel, el jugador aparece en su inicio.
