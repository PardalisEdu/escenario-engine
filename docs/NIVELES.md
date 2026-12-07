# Cómo se escribe un nivel

Referencia para quien dibuja mapas y escribe diálogos. El ejemplo completo está en
[`ejemplo/niveles/barrio/`](../ejemplo/niveles/barrio).

> **Estado:** todo lo que este documento describe ya se lee, se valida y se puede jugar: caminar, hablar con
> personajes y objetos, elegir opciones, minijuegos, efectos, comentarios de las zonas, música, cinemáticas,
> y pasar de un nivel a otro.

Un nivel es **una carpeta** con estos archivos, que se unen por `id` y por clave:

| Archivo | Responde | Lo edita |
| --- | --- | --- |
| `nivel.json` | **De qué archivos** se compone el nivel | quien arma el nivel |
| Mapa de Tiled (`mapa.tmj`) | **DÓNDE**: piso, decorado, personajes, puntos, salida, zonas | quien dibuja, en [Tiled](https://www.mapeditor.org) |
| Contenido (`contenido.json`) | **QUÉ PASA**: personajes, diálogos, estado, minijuegos, salida | quien escribe la historia |
| Assets (`img/`, `voz/`, `video/`) y su `assets.json` | **CON QUÉ**: imágenes, voces, sonidos y videos | quien dibuja y graba; `assets.json` lo genera un comando |

Mover algo en Tiled nunca rompe un diálogo, y cambiar un diálogo nunca rompe una posición.

Los dos ejemplos del repositorio se juegan uno tras otro: [`casa`](../ejemplo/niveles/casa) (un nivel sin jugador:
solo una cinemática de entrada que termina saliendo al barrio) y [`barrio`](../ejemplo/niveles/barrio).

> **Principios de Pardalis que todo nivel respeta:** nada requiere leer (todo texto lleva `audio` o se dice con voz
> sintetizada, y las opciones llevan `imagen`); nunca castigar (un minijuego sin éxito lleva a un diálogo amable, `siNo`);
> en pantalla solo aparecen palabras que la niña o el niño ya vio.

---

## 1. `nivel.json`

```json
{ "mapa": "mapa.tmj", "contenido": "contenido.json", "assets": [".", "../comun"] }
```

Todas las rutas son relativas al propio `nivel.json`. `assets` es la lista de carpetas donde están las imágenes
y sonidos del nivel; si se omite, es la carpeta del nivel (`["."]`).

## 2. El mapa de Tiled

El mapa es el **plano del lugar visto desde arriba**, hecho en [Tiled](https://www.mapeditor.org) y guardado como
JSON (`.tmj`). `x` es izquierda–derecha; `y` es profundidad: más abajo en Tiled = más cerca de la cámara.
La altura no se dibuja en el mapa: sale del tamaño de cada imagen.

**Medidas:** todo en el mapa está en píxeles, y `mundo.pixelesPorMetro` del contenido (por defecto 100) los convierte
a metros del escenario, igual que a las imágenes. Un personaje dibujado de 160 px de alto mide 1.6 m.

### Capas (nombres exactos, en minúsculas)

| Capa | Tipo en Tiled | Contenido |
| --- | --- | --- |
| `suelo` | Capa de imagen | La imagen del piso, tal como se ve desde arriba. Propiedad `asset` (clave). Se coloca según el desplazamiento de la capa y mide lo que mide la imagen. |
| `telones` | Capa de objetos | Una **línea de dos puntos** por cada fondo vertical (fachadas, cielo). Propiedades `asset` y `alto` (en píxeles). |
| `decorado` | Capa de objetos | Un **rectángulo** por objeto: su forma es **la huella real** del objeto en el piso. Clase del catálogo y propiedad `asset`. |
| `npcs` | Capa de objetos | Un objeto por personaje (un punto es lo más cómodo). Propiedades `id` y, opcionales, `mira` y `anima` (ver «Pose inicial»). |
| `interaccion` | Capa de objetos | Objetos de clase `inicioJugador`, `punto`, `salida` o `zona`. |
| `piso` | Capa de objetos | Polígonos (o rectángulos) por donde se puede caminar. |

Solo `piso` es obligatoria. Otra capa da advertencia, salvo que lleve la propiedad booleana `ignorar` marcada
(por ejemplo, notas del equipo).

### Catálogo de decorado

La clase de un objeto de `decorado` dice cómo se dibuja:

| Clase | Cómo se dibuja | ¿Bloquea el paso? |
| --- | --- | --- |
| `parado` | Papel vertical, parado en el centro de su huella. | Sí: exactamente su huella. |
| `plano` | Pintado sobre el piso, estirado a su huella (un tapete, una flecha). | No. |
| `colgado` | Papel vertical en lo alto. Propiedad `altura` (píxeles del piso a su borde inferior; por defecto 2.2 m). | No. |

**Lo parado que se encima:** entre personajes y objetos `parado`, se dibuja encima el que pisa más cerca de la
cámara (el de `y` mayor en el mapa), sin importar lo alto que sea.

**Lo `plano` que se encima** (un cojín sobre el tapete): el que va **después** en la capa `decorado` se pinta
encima. En Tiled es el orden de la lista de objetos de la capa (con «Orden de dibujo: manual», el mapa se ve
igual que en el juego); para subir uno, usa «Subir objeto». Lo `plano` siempre queda bajo las sombras y los pies
de los personajes.

Con la propiedad `id`, el objeto se puede tocar: su diálogo está en `interactivos` del contenido.
Un objeto también puede llevar `id` **solo para nombrarlo** desde un plano de cámara (`mira`) o desde un paso
`anima`, sin diálogo: entonces no se puede tocar. Un `id` que no está en `interactivos` y que nada nombra es error.
Lo que se dibuja en el plano es exactamente lo que bloquea: no hay ajustes de «huella» a mano.

**Lo `parado` no tapa al jugador:** si un objeto `parado` queda entre la cámara y el jugador (un árbol o alguien
parado cerca de la cámara) y le cubre la cabeza o el cuerpo, se vuelve transparente poco a poco mientras lo tapa,
y recupera su color al dejar de taparlo. Lo bajito que solo le tapa los pies (una banca) no cambia. No hace falta mover el dibujo; aun así, no pongas cosas altas donde el jugador camina seguido.

Si el `asset` de un objeto es una **animación** (archivos numerados, ver §4), se repite sola todo el tiempo:
sirve para una tele encendida, una bandera o un foco que parpadea.

#### Decorado que aparece y desaparece (`visibleCuando`)

Con la propiedad de texto `visibleCuando`, un objeto solo se ve mientras se cumple esa condición, escrita igual
que en el contenido (ver «Condiciones»). Cambia sola en cuanto cambia el estado, también a media cinemática:

| Objeto | `visibleCuando` | Qué pasa |
| --- | --- | --- |
| El letrero de «hay verduras» (`colgado`) | `no tengo verduras` | Se quita en cuanto se compran. |
| Una flecha pintada en el piso (`plano`) | `objetivosCompletos` | Aparece cuando ya se tiene todo. |

- Sus variables deben estar declaradas en el contenido (si no, es error, como en cualquier condición).
- Mientras no se ve, tampoco se puede tocar ni cuenta como «a la mano».
- Limitación conocida: el piso por donde se camina se calcula una vez al empezar el nivel, así que un objeto
  `parado` escondido **sigue bloqueando el paso** (el validador lo advierte). Úsalo en `plano` y `colgado`.

> **Para que el lugar se vea completo:** la cámara de una cinemática puede girar y acercarse, y entonces deja ver
> lo que hay más allá del fondo. Cierra el lugar con telones también a los lados (como las paredes de la casa
> de ejemplo) y haz el suelo un poco más grande que el piso por donde se camina.

### Clases de la capa `interaccion`

| Clase | Forma | Propiedades |
| --- | --- | --- |
| `inicioJugador` | punto | `mira` (`izquierda`/`derecha`, por defecto `derecha`) y, opcional, `anima`. Exactamente uno si el nivel tiene jugador, dentro del piso. |
| `punto` | punto | Su **nombre** es su identificador (p. ej. `frente_tortilleria`); lo usan los pasos `camina`. No se repite. |
| `salida` | rectángulo o polígono | Máximo una. |
| `zona` | rectángulo o polígono | Su **nombre** es su identificador. Opcionales: `grupo` (qué lista de `comentarios` usar al entrar) y `espera` (segundos antes de repetir; por defecto 20). |

#### Pose inicial (`anima`)

Un personaje del mapa (un objeto de `npcs`, o el `inicioJugador`) puede llevar la propiedad de texto `anima`:
la clave de la imagen o animación con que **empieza**, en vez de su `sprite`. Así lo que se ve detrás del botón
de jugar ya es la primera toma de la cinemática de entrada (Pardi sentado viendo la tele), y no un personaje
parado que de pronto cambia.

- Es como un paso `anima` con `repite` que ya pasó: las caras de una línea (`con`) vuelven a esta pose al terminar.
- Para que regrese a su dibujo normal: `{ "anima": "pardi", "con": "spr_pardi", "repite": true }`.
- La imagen debe existir en los assets (si no, es error).

### Cómo se une el mapa con el contenido

- Un objeto de `npcs` con `id: "tortu"` es el personaje `tortu` de `meta.personajes`: de ahí sale su dibujo.
  **Su diálogo es opcional:** sin entrada en `npcs` del contenido, el personaje está en el escenario pero no se puede tocar.
- Cada entrada de `npcs` del contenido es de alguien que está en el mapa **o que entra después** con un paso
  `aparece`. Cada entrada de `interactivos` necesita su objeto en el mapa.
- Cada `punto` que nombran los pasos `camina`, `aparece` y `mira` debe existir, y a quien se mueve, voltea o anima
  debe estar alguna vez en el escenario (ser el jugador, un NPC del mapa o alguien que entra con `aparece`).
- El `grupo` de una zona debe existir en `comentarios`, y la sección `salida` del contenido necesita un objeto `salida`.
- Un plano de cámara apunta a un personaje, a un `punto` o a un objeto del decorado con `id`; y la zona que hace
  empezar una cinemática debe existir en el mapa.

La clase de un objeto se escribe en el campo **Clase** de Tiled. No se usan tilesets ni objetos de imagen.

## 3. El contenido

### Estructura

```jsonc
{
  "meta": { "id": "barrio", "titulo": "El barrio", "personajes": { ... } },
  "jugador": { "personaje": "tommy", "acompanante": "bobby" },   // opcional: un nivel sin jugador no tiene control libre
  "mundo": {
    "pixelesPorMetro": 100,
    "camara": { "distancia": 8, "altura": 4, "giro": 0 },
    "fondo": "#bfe6f5",
    "sonidos": { "musica": "mus_barrio" },
    "planos": { "plano_puesto": { "mira": "tortu", "distancia": 5, "altura": 2.5, "giro": 20 } }
  },
  "estado": { "objetivos": [...], "variables": [...], "lista": { ... }, "dinero": 100 },
  "secuencias": { "nombre": [ ...pasos ] },
  "npcs": { "tortu": { "dialogo": [...], "alVolver": { ... } } },
  "interactivos": { "comal": { "dialogo": [...] } },
  "comentarios": { "general": [ ...líneas ] },
  "cinematicas": { "intro": { "inicia": "alEntrar", "pasos": [...] } },
  "salida": { ... }
}
```

Solo `meta` es obligatoria. **Una clave que el motor no conoce es un error**: así un error de dedo
(`"audioo"`, `"salidas"`) se detecta al validar y no pasa inadvertido.

### `meta.personajes`

```json
"personajes": {
  "tommy": { "idioma": "en", "sprite": "spr_tommy" },
  "tortu": { "idioma": "es", "sprite": "spr_tortu" }
}
```

- `idioma`: `es` o `en`. Si es distinto del idioma base del sitio, sus líneas pueden traer `trad`.
- `sprite`: clave de su imagen. Si la clave es una **animación**, el personaje la repite todo el tiempo
  (así respira o parpadea mientras está quieto).
- Un NPC del mapa con `id: "tortu"` se dibuja con el personaje `tortu`.
- Los dibujos miran **a la derecha**: para mirar a la izquierda, el motor voltea la figura como un papel.

#### Voz de cada personaje

Mientras no haya voces grabadas, cada línea se dice con la voz sintetizada del dispositivo. Para que cada
personaje suene distinto, `voz` le cambia el tono y la velocidad (es opcional, y no cambia las voces grabadas):

```json
"personajes": {
  "mama":  { "idioma": "es", "sprite": "spr_mama",  "voz": { "tono": 0.9, "velocidad": 0.95 } },
  "pardi": { "idioma": "es", "sprite": "spr_pardi", "voz": { "tono": 1.4, "velocidad": 1.05 } },
  "bobby": { "idioma": "en", "sprite": "spr_bobby", "voz": { "tono": 1.2 } }
}
```

- `tono`: de `0.5` (más grave) a `2` (más agudo). `velocidad`: de `0.5` (más despacio) a `2` (más rápido).
  En los dos, `1` es la voz normal, y es lo que vale si no se escribe.
- La traducción (`trad`) de una línea se dice con la voz normal, no con la del personaje.
- En el globo, el texto lleva el idioma de quien habla y su traducción el del sitio (atributo `lang`), igual que
  las dos palabras de la tarjeta de vocabulario: así un lector de pantalla pronuncia cada una en su idioma.
- Los minijuegos y el host pueden hablar con la misma voz nombrando al personaje: `audio.decir(texto, idioma,
  clave, 'bobby')` en un minijuego y `juego.decir(texto, { idioma, quien: 'bobby' })` en el host.
- El motor elige, de las voces del dispositivo, una que hable el idioma del personaje: para español prefiere
  la de México, luego otra de América y luego cualquier español; para inglés, la de Estados Unidos y luego
  cualquier inglés. Entre voces de la misma región prefiere una natural a una robótica de Apple (Eddy,
  Grandma…) y luego la que el dispositivo usa por omisión; nunca elige las voces de efectos de Apple
  (Albert, Bubbles, Zarvox…). Si el dispositivo no tiene ninguna de ese
  idioma, solo pide el acento.

### `jugador` y `mundo`

| Campo | Por defecto | Qué es |
| --- | --- | --- |
| `jugador.personaje` | — | Id en `meta.personajes` (obligatorio si hay `jugador`). |
| `jugador.velocidad` | 2.4 | Metros por segundo al caminar. |
| `jugador.acompanante` | — | Id del personaje que **sigue al jugador** mientras explora. Ver «Acompañante». |
| `jugador.distanciaDelAcompanante` | 0.9 | Metros entre el jugador y el lugar donde se queda su acompañante. |
| `mundo.pixelesPorMetro` | 100 | Cuántos píxeles del mapa y de las imágenes son un metro del escenario. |
| `mundo.camara.distancia` | 8 | Metros entre la cámara y lo que sigue. |
| `mundo.camara.altura` | 4 | Metros de la cámara sobre el piso. |
| `mundo.camara.giro` | 0 | Grados que la cámara gira alrededor de lo que sigue. 0 = de frente. |
| `mundo.fondo` | `"#bfe6f5"` (cielo claro) | Color de lo que se ve donde no hay piso ni telones, escrito `#rrggbb`. En un interior, ponle el color de las paredes o uno oscuro para que no se asome cielo; en un exterior, el color del cielo de tus telones (un atardecer, la noche). |
| `mundo.sonidos.musica` | — | Clave de la música de fondo, que se repite mientras se juega. Si falta el archivo, hay advertencia y el nivel se juega sin música. |
| `mundo.planos` | — | Planos de cámara con nombre, para los pasos `camara`. Ver abajo. |
| `mundo.franjas` | `"normales"` | Grosor de las franjas negras de cine: `"normales"`, `"delgadas"` (la mitad) o `"ninguna"`. Ver «Franjas de cine». |

La cámara sigue al jugador; en un nivel sin jugador mira al centro del lugar.

#### Acompañante

```json
"jugador": { "personaje": "pardi", "acompanante": "bobby" }
```

El acompañante es un personaje que va con el jugador: lo sigue a un paso de distancia mientras explora.

- Camina por el piso rodeando el decorado, igual que el jugador, y voltea hacia donde camina.
- **Va detrás del jugador y un poco más lejos de la cámara:** del lado contrario al que camina el jugador, a
  `jugador.distanciaDelAcompanante` metros (0.9 si no se dice), y un poco hacia el fondo. Así, al caminar de lado,
  su dibujo queda detrás del del jugador y no lo tapa. Si ahí hay una pared o un puesto, se pone del otro lado
  o a la misma altura.
- Cuando el jugador se detiene, el acompañante se queda en su lugar: no se encima ni se le adelanta. Vuelve a
  caminar cuando el jugador se aleja (su distancia y 0.6 m más) o si quedó delante de él, tapándolo.
- **Durante un diálogo o una cinemática deja de seguir:** ahí lo mueven los pasos `camina`, `mira` y `anima`
  como a cualquier personaje. Al terminar la escena vuelve a seguir desde donde quedó.
- Debe estar en el escenario: ser un NPC del mapa o entrar con un paso `aparece` (empieza a seguir en cuanto
  aparece). Si tiene diálogo en `npcs`, tocarlo lo abre como siempre.
- **Cede el paso:** como camina pegado al jugador, muchas veces queda delante de lo que el jugador quiere tocar.
  Si se toca al acompañante y detrás de él hay otro personaje u objeto que se pueda tocar, el toque es para ese.
  Igual con la tecla de hablar y el aviso de «a la mano»: el acompañante solo cuenta si no hay nada más cerca.
- El paso `{ "acompana": "bobby" }` lo cambia a media aventura y `{ "acompana": null }` lo quita, para historias
  donde el acompañante llega o se va.
- Como siempre está cerca, los `comentarios` de las zonas los puede decir él.

Al volver a un nivel ya visitado, el acompañante es otra vez el de `jugador.acompanante`: la partida todavía
no recuerda un cambio hecho con el paso `acompana`.

#### Planos de cámara

Un plano dice **a qué** mira la cámara y **desde dónde**:

```json
"planos": {
  "plano_puesto": { "mira": "tortu", "distancia": 5, "altura": 2.5, "giro": 20 },
  "plano_sala":   { "mira": "centro_sala", "distancia": 8, "altura": 3.2 }
}
```

- `mira` (obligatorio): el id de un personaje (y entonces la cámara lo sigue si camina), el nombre de un `punto`
  del mapa, o el `id` de un objeto del decorado.
- `distancia`, `altura` y `giro` son los mismos de `mundo.camara`, con sus mismos valores por defecto.
  Un `giro` positivo lleva la cámara hacia la derecha de lo que mira.
- Para ir de un giro a otro la cámara toma el camino recto entre los dos números: de `350` a `10` daría la vuelta
  larga. Escribe giros cercanos (por ejemplo `-10` y `10`).
- Los planos se componen para una pantalla **16:9**. En una más angosta (una tableta 4:3) la cámara abre su
  ángulo vertical y se sigue viendo el mismo ancho: nadie queda cortado por la orilla, solo se ve un poco más de
  cielo y de piso. Ese ajuste tiene un tope: en un teléfono de pie sí se ve menos de ancho. Encuadra en 16:9 y deja
  un poco de aire arriba y abajo de los personajes.

Los números de un plano no se adivinan: se encuadra a mano con la **cámara libre** y se copia el resultado
(ver [«Crear planos con la cámara libre»](#crear-planos-con-la-cámara-libre)).

### `estado`

```json
"estado": {
  "objetivos": ["tortillas", "aguacates"],
  "variables": ["globo"],
  "compartidas": ["flor"],
  "lista": { "tortillas": "las tortillas", "aguacates": "los aguacates" },
  "dinero": 100
}
```

- **Toda condición y todo `pon` debe usar un nombre declarado**; si no, es error. Están declarados:
  - los `objetivos`, las `variables` y las `compartidas`;
  - `dinero`, si el nivel lo trae;
  - `charlas.<id>` por cada NPC e interactivo: el motor la marca sola al hablar con él. No hace falta escribirla.
  - `vista.<id>` por cada cinemática: el motor la marca sola cuando la cinemática termina.
- `lista` da el nombre con artículo para `{faltan}` → «Te faltan las tortillas y los aguacates». El artículo
  también le dice a `{falta_o_faltan}` si el nombre es singular o plural (ver «Variables en los textos»).
- `compartidas` son las variables **de la aventura**: las únicas que pasan de un nivel a otro. Ver abajo.

#### Variables que pasan de un nivel a otro

Cada nivel tiene su propio estado, pero una historia de varios niveles necesita recordar cosas: la flor que
regalaron en el mercado se entrega después en la casa. Para eso, **cada nivel que usa la variable la declara**
en `estado.compartidas`:

```jsonc
// mercado/contenido.json
"estado": { "compartidas": ["flor", "estrellas"] }
{ "pon": { "flor": true } }

// comedor/contenido.json
"estado": { "compartidas": ["flor"] }
{ "cuando": "tengo flor", "dice": [ { "dice": "mama", "texto": "¡Qué flor tan bonita! Gracias, mijo." } ] }
```

- Se usan igual que cualquier variable: en `pon`, en las condiciones y en `otorgar` de un minijuego.
- A un nivel solo le llegan las que él mismo declara. El validador revisa cada nivel por separado, así que
  **el nombre debe escribirse igual en los dos niveles**: un `"flores"` en uno y `"flor"` en el otro no da error,
  pero son dos variables distintas.
- Un objetivo o el `dinero` también se pueden compartir: basta nombrarlos en `compartidas` (el dinero que sobró
  del mandado vuelve a casa si los dos niveles declaran `"dinero"` ahí; el nivel que llega lo recibe en lugar
  de su `dinero` inicial).
- En la partida viven aparte, en el campo `compartidas`, junto a `niveles`.

### Diálogo de un NPC o interactivo: ramas

```json
"dialogo": [
  { "cuando": "tengo tortillas", "dice": [ ...pasos de revisita... ] },
  { "dice": [ ...pasos de primera visita... ] }
]
```

Gana **la primera rama cuya condición se cumple**. Una rama sin `cuando` siempre se cumple: debe ir al final
(si no, las siguientes son inalcanzables y hay advertencia).

### Señal de lo pendiente (`senal`)

Un NPC o un interactivo puede llevar una estrellita amarilla que brinca encima de él, para que quien todavía no
lee sepa **a dónde ir**:

```json
"npcs": {
  "igu": { "senal": { "visibleCuando": "no tengo verduras" }, "dialogo": [ ... ] }
}
```

- Se ve mientras se cumple `visibleCuando` (sin él, siempre). Sus variables deben estar declaradas.
- Solo se ve mientras el jugador explora: en un diálogo o una cinemática se quita.
- No se ve sobre lo que el jugador ya tiene a la mano: ahí ya está el aviso de que puede hablar.
- Sobre un interactivo escondido por su `visibleCuando` del mapa, tampoco.
- Puede haber varias a la vez; para que guíen, conviene que sean pocas (lo que falta del mandado).

### Pasos

| Paso | Ejemplo | Qué hace |
| --- | --- | --- |
| Línea | `{ "dice": "tortu", "texto": "¡Hola!", "audio": "vo_hola" }` | Globo sobre quien habla. Termina con un toque o al acabar el audio. Un toque solo la cierra cuando ya lleva medio segundo a la vista, para que un doble toque no se salte la línea que acaba de empezar. Opcional: `trad`, y `en` + `es` (siempre juntos) para una **tarjeta de vocabulario**; `con`, `reacciona` y `piensa` (ver «Caras y pensamientos»). |
| Opción | `{ "elige": "¿Cuál quieres?", "opciones": [ { "imagen": "img_rosa", "audio": "vo_rosa", "secuencia": [...] } ] }` | Espera la elección. Cada opción: `texto`, `trad`, `imagen`, `audio`, `cuando`, y `secuencia` (pasos o nombre de secuencia). El `texto` va en el idioma del sitio (así se lee en voz alta) y `trad` en el otro (`"texto": "Agua", "trad": "water"`). Una opción sin `imagen` da advertencia. |
| Efecto | `{ "efecto": "magia" }` | Partículas y sonido. Disponibles: `magia`, `confeti` (papelitos que llueven sobre todo lo que se ve; se ven del mismo tamaño con la cámara cerca o lejos) y `destello` (un flash blanco de toda la pantalla, como el de una cámara de fotos). Opcional: `sonido`, la clave del sonido que lo acompaña (por ejemplo un obturador); sin él suenan unas notas cortas. Dura un segundo. |
| Estado | `{ "pon": { "globo": "rosa" } }` | Asigna objetivos o variables. Con números también suma y resta: `{ "pon": { "dinero": { "resta": 10 }, "estrellas": { "suma": 1 } } }`. |
| Minijuego | `{ "juego": "Tortilleria", "config": { "palabras": ["hot"] } }` | Abre el minijuego que registró el host y, al volver, ejecuta `alVolver`. |
| Caminar | `{ "camina": "frente_tortilleria", "quien": "tortu" }` | Camina hasta un `punto` del mapa. Sin `quien`, camina el jugador. Sigue el piso y rodea el decorado; ver «Por dónde camina». |
| Secuencia | `{ "secuencia": "aun_no_item" }` | Ejecuta una secuencia de `secuencias`. Los ciclos entre secuencias son error. |
| Condicional | `{ "cuando": "globo", "dice": [ ...pasos ] }` | Ejecuta sus pasos solo si se cumple la condición. |

#### Variables en los textos

El `texto` de una línea y la pregunta de `elige` pueden llevar variables entre llaves, que se reemplazan al decirse:

| Variable | Se reemplaza por | Ejemplo |
| --- | --- | --- |
| `{faltan}` | los objetivos pendientes, con su nombre de `estado.lista` | «las tortillas y el maíz» |
| `{falta_o_faltan}` | el verbo que concuerda con `{faltan}`: «falta» o «faltan» | «falta» |
| `{cuantos_faltan}` | cuántos objetivos faltan | «2» |
| `{dinero}` | el dinero que tiene el jugador | «35» |
| `{estrellas}` | el número de cualquier variable de `estado.variables` o `estado.compartidas` | «7» |

Otro nombre entre llaves es error, con la ruta del texto. Los objetivos no se pueden mostrar: guardan «ya lo
tengo», no un número.

**Que el verbo concuerde.** `"Te faltan {faltan}."` dice bien «Te faltan las tortillas y el maíz», pero cuando
solo queda el maíz diría «Te faltan el maíz». Para eso está `{falta_o_faltan}`: escribe el verbo con la variable
y el motor elige.

```json
{ "dice": "pardi", "texto": "Nos {falta_o_faltan} {faltan}.", "audio": "vo_pardi_faltan" }
```

| Lo que falta | Se dice |
| --- | --- |
| las verduras y el maíz | «Nos faltan las verduras y el maíz.» |
| el maíz | «Nos falta el maíz.» |
| las tortillas | «Nos faltan las tortillas.» |

- Dice «falta» solo cuando queda **un** objetivo y su nombre empieza con `el`, `la`, `un`, `una` (o `lo`, `mi`,
  `tu`, `su`). Con dos o más, o con un nombre plural (`los`, `las`, `unos`, `unas`, `mis`, `tus`, `sus`), «faltan».
- Si un nivel usa `{falta_o_faltan}` y el nombre de algún objetivo no empieza con una de esas palabras
  (`"pan"`, o un objetivo que no está en `lista`), hay **advertencia**: en ese caso dirá «faltan».
- `{falta_o_faltan}` siempre se escribe en minúsculas: ponlo después de otra palabra («Te», «Nos», «Todavía»),
  no al empezar la frase.
- Cuando ya no falta nada, `{faltan}` queda vacío y `{falta_o_faltan}` dice «faltan»: esa línea va dentro de
  `{ "cuando": "no objetivosCompletos", ... }`.

**Números del nivel.** `{estrellas}`, `{compras}` o cualquier variable declarada en `estado.variables` o
`estado.compartidas` se muestra con su número. Igual que en las comparaciones, una variable sin valor, o con un
valor que no es un número, se muestra como `0`.

```json
{ "dice": "mama", "texto": "¡Juntaron {estrellas} estrellas!", "audio": "vo_mama_estrellas" }
```

- Una voz grabada dice siempre lo mismo: si la línea lleva un número que cambia, se graba una línea por caso
  (`"cuando": "estrellas >= 7"`) o se deja sin grabar para que la diga la voz sintetizada.
- `{faltan}`, `{falta_o_faltan}`, `{cuantos_faltan}` y `{dinero}` son del motor: una variable del nivel con uno de
  esos nombres no se puede mostrar en un texto.

#### Por dónde camina

- Si **quien camina y el punto están sobre el piso**, la caminata sigue el piso y rodea el decorado que
  bloquea (la clase `parado`): no hace falta cuidar que entre dos puntos no haya un puesto.
- Si **alguno de los dos está fuera del piso** (alguien que entra desde fuera del escenario, un punto detrás
  de un telón) o no hay paso entre ellos, va **en línea recta, también a través del decorado**.
  Así se puede escribir una entrada desde fuera; pero un punto mal puesto se nota: revísalo con las guías
  del modo depuración.

El jugador hace lo mismo al tocar un lugar o a alguien: rodea lo que estorbe, y si toca un lugar al que no se
puede llegar (encima de un puesto), camina hasta lo más cerca que se pueda.

#### Caras y pensamientos

Los personajes se sienten vivos cuando cambian de cara al hablar. Una línea puede llevar:

```json
{ "dice": "pardi", "texto": "¡Esa lista es interminable!", "con": "pardi_sorpresa", "reacciona": { "bobby": "bobby_feliz" } }
{ "dice": "pardi", "texto": "¿Y si no me alcanza?", "piensa": true }
```

- `con`: la clave del dibujo (una imagen o una animación) que **quien habla** toma mientras dura la línea.
- `reacciona`: el dibujo que toman **quienes escuchan**, por id de personaje.
- Al terminar la línea, cada quien **vuelve solo al dibujo que tenía** (su `sprite`, o la pose en que lo dejó un
  paso `anima` con `repite`). No hace falta ningún paso para regresarlo.
- `piensa`: el personaje no lo dice, lo piensa. El globo se dibuja como una nube con burbujitas, para que se
  note sin leer. La voz se oye igual: nada requiere leer.

Los dibujos deben existir en los assets (si no, es error) y, como el `sprite`, mirar a la derecha.
Quien reacciona debe estar en el escenario.

### Pasos de escena

Mueven la cámara y a los personajes. Nacieron para las cinemáticas, pero sirven igual dentro de cualquier diálogo.

| Paso | Ejemplo | Qué hace |
| --- | --- | --- |
| A la vez | `{ "juntos": [ ...pasos ] }` | Empieza todos sus pasos al mismo tiempo y sigue cuando el último terminó. |
| Espera | `{ "espera": 2 }` | Una pausa, en segundos. |
| Cámara | `{ "camara": "plano_puesto", "duracion": 2 }` | Lleva la cámara a un plano de `mundo.planos`, a un personaje (por su id) o a `"jugador"`. Con `duracion` viaja con suavidad; sin ella es un corte. |
| Voltear | `{ "mira": "tommy", "hacia": "mama" }` | Voltea a un personaje hacia otro personaje o hacia un `punto` del mapa, con giro de papel. |
| Animar | `{ "anima": "tommy", "con": "tommy_saluda" }` | Cambia el dibujo de un personaje (o de un objeto del decorado con `id`) por una animación (o una imagen) de los assets. Ver abajo. |
| Aparecer | `{ "aparece": "mama", "en": "puerta" }` | Mete a un personaje al escenario, parado en un `punto`. Si ya estaba, solo lo cambia de lugar. |
| Desaparecer | `{ "desaparece": "mama" }` | Lo saca del escenario. No se puede sacar al personaje del jugador. |
| Música | `{ "musica": "mus_fiesta" }` | Cambia la música de fondo. |
| Sonido | `{ "sonido": "puerta_abre" }` | Toca un sonido corto, sin esperar a que termine. |
| Fundido | `{ "fundido": "cerrar", "duracion": 1 }` | `cerrar` oscurece la pantalla hasta negro; `abrir` la aclara partiendo de negro. Sin `duracion` es de golpe. |
| Video | `{ "video": "intro_tele" }` | Reproduce un video a pantalla completa. Con voces, uno por idioma: `{ "video": { "es": "intro_es", "en": "intro_en" } }`. |
| Salir | `{ "sale": "barrio" }` | Pide terminar el nivel hacia un destino. Ver abajo. |
| Acompañar | `{ "acompana": "bobby" }` | Desde ahora ese personaje sigue al jugador mientras explora. Con `{ "acompana": null }`, ya nadie lo sigue. |

**Animar.** `anima` nombra a un personaje o, si ningún personaje se llama así, a un **objeto del decorado** por
su `id` del mapa: así la familia sentada a la mesa puede levantar los platos al «¡Provecho!»
(`{ "anima": "mesa_familia", "con": "mesa_familia_brinda" }`). El objeto toma el dibujo nuevo en su misma huella y,
sin `repite`, al terminar vuelve a su `asset` del mapa.

Hay dos formas:

- Sin `repite`, la animación pasa **una vez**, el paso espera a que termine y el personaje regresa a su dibujo
  normal (su `sprite`). Sirve para un gesto: saludar, brincar.
- Con `"repite": true`, el personaje **se queda** con el dibujo nuevo y el paso sigue de inmediato. Sirve para
  dejarlo en una pose («sentado viendo la tele»); para volver al dibujo normal se anima con su propio `sprite`:
  `{ "anima": "tommy", "con": "spr_tommy", "repite": true }`. Una imagen fija necesita `repite`
  (sin él no se alcanzaría a ver, y el validador lo advierte).

Para una cara que solo dura **lo que dura una línea** no hace falta `anima`: usa `con` en el paso `dice`
(ver «Caras y pensamientos»), que regresa solo al dibujo anterior.

El dibujo nuevo puede medir distinto que el `sprite`. Como este, debe mirar a la derecha.

**Salir.** `sale` no corta la escena: el nivel termina cuando el diálogo o la cinemática **acaba**, así que lo
normal es escribirlo al final. Si el destino es otro nivel que el sitio registró, el motor lo carga solo;
cualquier otro destino (`"Selector"`, `"Creditos"`) se le avisa al sitio, que decide qué hacer.

**Al terminar una escena** (un diálogo o una cinemática), si la cámara quedó en otro lado regresa sola al jugador
y, si la pantalla quedó oscura, se aclara: el jugador nunca se queda sin ver. La excepción es una escena que
termina con `sale`: ahí la pantalla puede quedarse en negro mientras carga el nivel siguiente.

### Condiciones

| Expresión | Se cumple cuando |
| --- | --- |
| `"tengo tortillas"` | `tortillas` tiene un valor verdadero |
| `"globo"` | lo mismo: `tengo` es opcional y solo ayuda a leer |
| `"no tengo limones"` | negación; `no` va delante de cualquier condición |
| `"objetivosCompletos"` | todos los objetivos están cumplidos |
| `"charlas.tortu"` | ya se habló con `tortu` |
| `"vista.intro"` | ya se vio la cinemática `intro` |
| `"dinero >= 10"` | el número de `dinero` es 10 o más. Los signos son `>=`, `<=`, `>`, `<` y `=` |
| `"premio = pizarron"` | `premio` guarda justo el texto `pizarron`. Con un texto a la derecha solo se usa `=` |
| `["a", "b"]` | se cumplen `a` **y** `b` |
| `{ "alguno": ["a", "b"] }` | se cumple `a` **o** `b` |

**Números.** Una suma o una resta parten del número que la variable tenga en ese momento, y en una comparación
una variable que todavía no tiene valor cuenta como `0`. Así se cobra sin escribir código:

```json
{ "cuando": "dinero >= 10", "dice": [
  { "pon": { "dinero": { "resta": 10 }, "helado": true } },
  { "dice": "axo", "texto": "¡Aquí tienes tu helado!" }
] },
{ "cuando": "dinero < 10", "dice": [
  { "dice": "axo", "texto": "Te falta un poquito. ¡Vuelve luego!" }
] }
```

**Textos.** Una variable también puede guardar un texto, que le da un `pon` (`{ "pon": { "premio": "pizarron" } }`)
o el `otorgar` de un minijuego. Para preguntar cuál es, se compara con `=`:

```json
{ "cuando": "premio = pizarron", "dice": [
  { "dice": "tlacua", "texto": "¡Te ganaste el premio mayor!" }
] },
{ "cuando": "tengo premio", "dice": [
  { "dice": "tlacua", "texto": "¡Ya tienes tu premio!" }
] }
```

- Si lo de la derecha es un número (`"estrellas = 3"`), se comparan números; si no, textos.
- El texto se compara **tal cual**: `"premio = Pizarron"` y `"premio = pizarrón"` no se cumplen con `"pizarron"`.
  Conviene que los valores sean palabras cortas, sin acentos ni mayúsculas, iguales a las del `pon` o del minijuego.
- Una variable sin valor, o con un número, no es igual a ningún texto. Para «cualquier premio» basta `"tengo premio"`,
  y para «cualquiera menos este», `"no premio = pizarron"`.
- `>=`, `<=`, `>` y `<` solo van con números: `"premio > globo"` es error.
- También es error lo que nunca se cumpliría: el texto entre comillas (`"premio = 'pizarron'"`), preguntar por
  sí o no (`"premio = true"`: se escribe `"tengo premio"`) y comparar un objetivo, `charlas.<id>` o `vista.<id>`
  con un texto, porque solo guardan si ya pasó.

### `alVolver` (después de un minijuego)

```json
"alVolver": { "siLogrado": [ ...pasos ], "siNo": "aun_no_item" }
```

Si el minijuego terminó con éxito → `siLogrado`; si no (o si falló con un error) → `siNo`.
`siNo` debe ser amable («¡Otro día lo intentamos!»), nunca un «perdiste».
Lo que el minijuego concede (`otorgar`) se aplica al estado antes de ejecutar cualquiera de los dos
(y antes de avisar al host que el minijuego se cerró).
`otorgar` acepta las mismas sumas y restas que `pon`: `{ "dinero": { "resta": 15 } }`.
Si `otorgar` cambió alguna variable, el motor avisa al host que conviene guardar (evento `guardar`), aunque el
minijuego no cumpla ningún objetivo: así un premio o el dinero de un antojo no se pierden al recargar la página.

### `comentarios`

Frases que el jugador dice al **entrar** a una zona del mapa que lleva la propiedad `grupo`; se elige una al azar
de ese grupo. Cada zona espera su `espera` (20 segundos por defecto) antes de repetir, un comentario nunca
interrumpe un diálogo, y su globo no detiene al jugador: puede seguir caminando mientras lo oye.

```json
"comentarios": { "general": [ { "dice": "tommy", "texto": "Wow!", "trad": "¡Qué colorido!", "audio": "vo_wow" } ] }
```

### `cinematicas`

Una cinemática es una escena que se reproduce sola: mientras dura, el jugador no controla nada y se ven las
franjas negras de cine. Es una lista de pasos, los mismos de los diálogos.

```jsonc
"cinematicas": {
  "intro": {
    "inicia": "alEntrar",
    "cuando": "no vista.intro",   // opcional
    "saltable": true,             // opcional
    "pasos": [
      { "fundido": "abrir", "duracion": 1 },
      { "juntos": [ { "aparece": "mama", "en": "puerta" }, { "sonido": "puerta_abre" } ] },
      { "camina": "junto_al_sillon", "quien": "mama" },
      { "dice": "mama", "texto": "¿Me traes tortillas, mijo?", "audio": "vo_mama_tortillas" },
      { "sale": "barrio" }
    ]
  }
}
```

| Campo | Por defecto | Qué es |
| --- | --- | --- |
| `inicia` | — (obligatorio) | Qué la hace empezar: `"alEntrar"` (al entrar al nivel), `{ "zona": "nombre" }` (cuando el jugador entra a esa zona del mapa), `{ "objetivo": "nombre" }` (cuando se cumple ese objetivo) o `"manual"` (solo cuando el sitio la pide). |
| `cuando` | `"no vista.<id>"` | Solo empieza si se cumple. Sin `cuando`, **se ve una sola vez**. |
| `saltable` | `true` | Si aparece el botón de saltar. |
| `pasos` | — | Los pasos de la escena. En vez de `pasos` puede llevar `"codigo": "nombre"`: una cinemática que el sitio escribió en código. |

- **No puede llevar** `elige` ni `juego` (ni directo, ni dentro de `juntos` o de una secuencia): necesitan al jugador.
- **Nunca interrumpe un diálogo:** si le toca empezar a media conversación, espera a que acabe. Varias en espera
  se reproducen en orden.
- **Saltar** no la corta: la pasa en modo rápido. Cada paso que falta deja su resultado final al instante
  (los personajes en su destino, lo que hagan `pon`, `aparece`, `musica` y `sale`); las líneas, los sonidos,
  los efectos y los videos se omiten. Así el nivel queda igual que si se hubiera visto completa.
- Al terminar, el motor marca `vista.<id>`. Si la partida se guarda a media cinemática, al volver empieza de nuevo.
- Las líneas (`dice`) se cierran solas al acabar la voz, o con un toque (pasado medio segundo).
- Con «movimiento reducido» activo en el dispositivo, los viajes de cámara se vuelven cortes.

#### Franjas de cine

Mientras dura una cinemática se ven dos franjas negras, arriba y abajo. Tapan casi una décima del alto cada una,
así que **lo que quede bajo ellas no se ve**: encuadra los planos con la cámara libre, que las marca con una guía
punteada (ver «Crear planos con la cámara libre»).

Los globos de diálogo, con su tarjeta de vocabulario, siempre quedan entre las dos franjas: si la cabeza de quien
habla está muy arriba, el globo baja lo necesario y su piquito sigue apuntándole.

Un nivel que es casi todo cinemática (una casa donde solo se cuenta la historia, una comida final) puede usar
`"mundo": { "franjas": "delgadas" }` para tapar la mitad, o `"ninguna"` para no dibujarlas. Aun sin franjas, durante
la cinemática los toques no llegan al escenario y el botón de saltar sigue en su lugar.

La **casa de ejemplo** es un nivel hecho solo de una cinemática: no tiene `jugador`, su `intro` empieza
`alEntrar` y termina con `{ "sale": "barrio" }`.

### `salida`

```json
"salida": {
  "destino": "Selector",
  "requiere": "objetivosCompletos",
  "siBloqueada": "bloquea_salida",
  "flecha": { "visibleCuando": "objetivosCompletos", "texto": "¡A casa!" }
}
```

El jugador intenta salir al entrar al área de la salida (caminando o tocándola). Si `requiere` no se cumple,
se ejecuta `siBloqueada`. Si se cumple, el nivel termina hacia `destino`: si es otro nivel que el sitio registró,
el motor lo carga solo; si no, el destino le llega al sitio con el evento `salida`.

Al pasar de un nivel a otro la pantalla se cierra sola a negro y el nivel nuevo la abre al empezar
(con su cinemática de entrada, si tiene una): no hace falta escribir ese fundido.

Cada nivel guarda su propio estado. Al volver a un nivel ya visitado se restauran sus variables
(objetivos cumplidos, charlas, cinemáticas vistas) y el jugador aparece en su inicio.
Solo las variables de `estado.compartidas` pasan de un nivel a otro.

Una flecha que sube y baja señala la salida. Aparece cuando se cumple `flecha.visibleCuando`, o siempre si la
salida no lo dice. `flecha.texto` es opcional y solo debe usar palabras que la niña o el niño ya vio.

## 4. Assets (imágenes, voces y videos)

Todo se nombra por **clave**: el nombre del archivo sin carpeta ni extensión. `img/spr_tortu.svg` es `spr_tortu`.

```
niveles/
  comun/                 lo que comparten varios niveles
    assets.json          (generado)
    img/spr_tommy.svg
  barrio/
    nivel.json           "assets": [".", "../comun"]
    assets.json          (generado)
    img/spr_tortu.svg
    voz/vo_tortu_provecho.mp3
```

| Tipo | Archivos | Notas |
| --- | --- | --- |
| Imagen | `.svg` (único formato de imagen: un `.png` o `.webp` es error) | Un SVG debe traer `viewBox` (o `width` y `height`): de ahí sale su tamaño. |
| Animación | `clave_1.svg`, `clave_2.svg`… | Dos o más imágenes numeradas se agrupan solas en la animación `clave`, en orden numérico. Todos los cuadros deben medir lo mismo. |
| Audio | `.mp3`, `.ogg`, `.wav`, `.m4a` | Voces, sonidos y música. |
| Video | `.mp4` | H.264 + AAC, que funciona en iPad y en Chrome. Suena junto con la música que esté puesta: si el video trae su propio sonido, conviene que el nivel no tenga música en ese momento. |

> **Cuidado con los nombres que terminan en `_número`.** Dos o más imágenes llamadas igual salvo por ese número
> **siempre** se toman como cuadros de una animación, y entonces sus claves sueltas dejan de existir:
> `item_moneda_5.svg` e `item_moneda_10.svg` se vuelven la animación `item_moneda`. Si el número es parte del
> nombre de la cosa (una moneda de 5, un billete de 50, dos adornos distintos), escríbelo sin guion bajo
> (`item_moneda5`) o con letras (`papel_picado_a`). El generador lista cada animación que formó, y avisa
> cuando los números no van seguidos desde 1.

Las subcarpetas (`img/`, `voz/`…) son para ordenar: no cambian la clave. Por eso **dos archivos de una carpeta
de assets no pueden llamarse igual**, aunque estén en subcarpetas distintas o tengan otra extensión.

### Generar el manifiesto

Cada carpeta de assets lleva un `assets.json` que **nadie escribe a mano**. Se genera, y se vuelve a generar
cada vez que se agrega, quita o renombra un archivo:

```bash
bunx escenario-engine assets niveles/barrio
bunx escenario-engine assets niveles/comun
```

Por defecto una animación va a 8 cuadros por segundo. Para cambiarlo, crea junto a los assets un archivo
`assets.config.json`:

```json
{ "fps": { "tommy_viendo_tele": 4 }, "secuencia": { "spr_pardi": [1, 1, 1, 1, 1, 2] } }
```

`secuencia` dice **en qué orden pasan los cuadros**, y un cuadro se puede repetir. Sirve para que un personaje
parpadee con solo dos dibujos: con `spr_pardi_1.svg` (ojos abiertos) y `spr_pardi_2.svg` (ojos cerrados), la
secuencia de arriba deja los ojos abiertos cinco cuadros y los cierra uno; a `"fps": { "spr_pardi": 3 }` son
casi dos segundos abiertos y un instante cerrados. Cada número es el del archivo; nombrar uno que no existe
es error. Sin `secuencia`, los cuadros pasan del primero al último.

Los minijuegos usan las mismas animaciones, con el mismo ritmo y la misma secuencia: `assets.animar(img, clave)`
mueve un `<img>` (ver `docs/DISENO-3.0.md` §6, «Imágenes animadas en un minijuego»).

El generador avisa si un SVG enlaza archivos externos (una foto, una fuente): al usarse en el juego no se cargan.

Al terminar dice qué animaciones formó, para que una que nadie quiso se note al momento:

```
⚠ "item_moneda_1", "item_moneda_5", "item_moneda_10" se agruparon en la animación "item_moneda", pero sus números no van seguidos desde 1; si son imágenes distintas, cámbiales el nombre para que no termine en _número
• animación "tele": 2 cuadros a 2 por segundo
✓ niveles/casa/assets.json generado (9 assets, 1 advertencia)
```

### Qué revisa el validador

- Una **imagen** que el contenido o el mapa nombran y no existe es **error**: el nivel no puede dibujarse.
- Una **voz** que no existe es **advertencia**: se usa voz sintetizada, así que se puede escribir el nivel antes de grabar.
- La animación de un paso `anima` y un **video** que no existen son **error**; un **sonido** o una **música**
  que faltan son **advertencia**: solo no suenan.
- Usar una clave del tipo equivocado (una imagen donde va un audio) es error.
- Si la misma clave está en dos carpetas de `assets`, **gana la primera de la lista** y hay advertencia.
  Así un nivel puede reemplazar a propósito un asset común.

## 5. Validar

```bash
bunx escenario-engine validar ruta/al/nivel.json --minijuegos Tortilleria,Fruteria --cinematicas intro
```

`--minijuegos` y `--cinematicas` son los nombres que el sitio registró; sin ellos, los pasos `juego` y las
cinemáticas con `codigo` no se revisan.

Corrige hasta tener **cero errores**; el comando termina con código 1 si queda alguno. Las advertencias se revisan,
pero no bloquean. Cada mensaje dice dónde está el problema, con la ruta dentro del contenido:

```
✗ secuencia "aun_no_item" usada en npcs.tortu.alVolver.siNo pero no existe en "secuencias"
✗ npcs.tortu.dialogo[1].dice[0]: el hablante "tortuga" no existe en meta.personajes
✗ meta.personajes.tortu.sprite: no existe la imagen "spr_tortu" en los assets del nivel
⚠ npcs.tortu.dialogo[0].dice[0].audio: no existe la voz "vo_tortu_provecho"; se usará voz sintetizada
```

Los problemas del mapa nombran el objeto de Tiled por su número y su nombre:

```
✗ mapa: objeto #12 "Doña Tortu" (npc) tiene id "tortu2", que no existe en meta.personajes
✗ mapa: objeto #7 de la capa "decorado": la clase "puesto" no existe; las clases de decorado son: parado, plano, colgado
✗ camina "frente_tortileria" en npcs.tortu.dialogo[1].dice[0]: no hay un punto con ese nombre en el mapa
```

Y los de las cinemáticas y los pasos de escena:

```
✗ cinematicas.intro.pasos[2]: una cinemática no puede llevar "elige", que necesita al jugador
✗ cinematicas.intro.pasos[0]: "camara": "plano_sla" no es un plano de mundo.planos, ni un personaje, ni "jugador"
✗ cinematicas.intro.pasos[3]: "desaparece": "tommy" no se puede usar: es el personaje del jugador y debe seguir en el escenario
✗ mundo.planos.plano_sala.mira: "sillon" no es un personaje, ni un punto del mapa, ni un objeto del decorado con id
⚠ cinematicas.intro.pasos[1]: "tommy_sentado" es una imagen fija y el paso no lleva "repite": no se alcanzará a ver; agrega "repite": true para dejar al personaje con ese dibujo
```

### Cómo se juega

| Para… | Con dedo o ratón | Con teclado |
| --- | --- | --- |
| Caminar | Tocar un lugar del piso | Mantener oprimida `W` `A` `S` `D` o una flecha (rodea lo pequeño que estorba) |
| Hablar con alguien o usar un objeto | Tocarlo: el jugador camina hasta ahí | — |
| Hablar con quien se tiene a la mano | — | `E`, `Enter` o la barra espaciadora |
| Seguir un diálogo | Tocar la pantalla | `Enter` o la barra espaciadora |
| Elegir una opción | Tocar su tarjeta | Las teclas `1` a `9`; o `Enter`, la barra espaciadora o `Tab` para llegar a la primera tarjeta, `Tab` hasta la que se quiere y otra vez `Enter` o la barra |
| Saltar una cinemática | Tocar el botón de saltar | `Tab` hasta el botón y `Enter` |

Si el foco está en un botón, un enlace, un campo o algo con `role="button"` o `role="dialog"` (los del tablero
del host, los de un minijuego, las tarjetas), `Enter` y la barra espaciadora oprimen ese botón: el motor no
las toma para hablar ni para seguir el diálogo. `E` sigue sirviendo para hablar, salvo dentro de un
minijuego o de un diálogo del host, que tapan a quien está detrás; ahí tampoco las flechas mueven al jugador.

Con las tarjetas de un `elige` a la vista y el foco en ningún lado, `Enter` o la barra espaciadora no eligen:
llevan el foco a la primera tarjeta (se ve su marco), y la segunda vez la eligen. Así quien venía siguiendo el
diálogo con `Enter` sigue con la misma tecla, pero un `Enter` de más no escoge algo sin querer. Por lo mismo,
`Enter` y la barra descansan medio segundo al salir las tarjetas y al enfocar una: dos oprimidas seguidas, de
prisa, no eligen la primera. Una tecla que se queda oprimida tampoco elige: hay que soltarla y oprimirla otra vez. `Tab` también va
directo a la primera tarjeta (con mayúsculas, a la última), antes que los botones del host.

Después de que un toque, `Enter` o la barra espaciadora cierran la última línea de una plática o de una escena,
hablar descansa medio segundo: el segundo toque (o la segunda tecla) de un doble toque no empieza otra plática
con quien quedó debajo del dedo o con quien está a la mano, casi siempre el acompañante.

### Verlo en la demo

```bash
bun ejemplo/servidor.ts     # y abrir http://localhost:3000
```

La demo empieza en `ejemplo/niveles/casa` y sigue en `ejemplo/niveles/barrio`. Para entrar directo a un nivel,
nómbralo en la dirección: `http://localhost:3000/?nivel=barrio`. Para agregar un nivel, regístralo en
`ejemplo/demo.ts`.

Desde código (por ejemplo, en una prueba del host):

```js
import { validarNivel } from '@pardalis/escenario-engine/validar';

const resultado = await validarNivel('niveles/barrio/nivel.json', { minijuegos: ['Tortilleria'] });
// resultado.errores, resultado.advertencias
```

Después, pruébalo como lo usarán: en una tablet con el dedo, con teclado y en modo proyección.
Revisa que nada requiera leer.

### Crear planos con la cámara libre

Abre el nivel en modo depuración: en la demo, agrega `depurar` a la dirección
(`http://localhost:3000/?nivel=barrio&depurar`); en un sitio, crea el juego con `depurar: true`.

En ese modo se ven **las guías del mapa** sobre el piso, cada una con su nombre: el piso (verde), las huellas
que bloquean el paso (rojo), lo que no bloquea (naranja), las zonas (azul), la salida (morado) y los puntos.
Sirven para comprobar que el mapa dice lo que quisiste decir.

Con la tecla `C` entras a la cámara libre (el juego se pausa mientras tanto):

| Control | Acción |
| --- | --- |
| `C` | Entra o sale de la cámara libre |
| Arrastrar | Gira alrededor de lo que se mira; hacia arriba o abajo, baja o sube la cámara |
| Rueda | Acerca o aleja |
| Clic en un personaje, en un objeto con `id` o cerca de un punto | Lo fija como `mira` del plano |
| `1`–`9` | Salta a los planos que el nivel ya tiene, para compararlos o ajustarlos |
| `P` | Copia el plano actual |

Mientras la cámara libre está activa, una guía punteada marca dónde quedarán las franjas de cine (con el grosor
de `mundo.franjas`): lo que encuadres debajo de ellas no se verá en una cinemática.

Arriba del juego se ve siempre el plano que llevas, ya escrito como va en el contenido:

```
"plano_nuevo": { "mira": "tortu", "distancia": 5.5, "altura": 2.4, "giro": -14 }
```

Pégalo dentro de `mundo.planos`, cámbiale el nombre y úsalo en un paso `camara`.
Un plano solo puede mirar a algo con nombre: si quieres mirar a un lugar vacío, agrégale un `punto` al mapa.

## 6. Qué cambió respecto a la versión 2.0

Para quien trae niveles de la versión anterior (no hay conversión automática):

| En la 2.0 | En la 3.0 |
| --- | --- |
| Formato v1 sin mapa (`layout`, coordenadas en el JSON) | Se quitó: todo nivel lleva mapa de Tiled. |
| `{ "camina": { "x": 900, "y": 470 } }` y `{ "camina": 300 }` | Solo `{ "camina": "nombre_de_un_punto" }`. |
| `"variables": ["charlas.*"]` | No hace falta: `charlas.<id>` ya está declarada. Los comodines `.*` se quitaron. |
| `alVolver.conItem` | Se quitó: `siLogrado` o `siNo` se elige por el `exito` del minijuego. |
| Claves desconocidas se ignoraban | Son error. |
| La clave llevaba subcarpeta y se le agregaba `.webp` o `.mp3` | La clave es solo el nombre; el archivo real lo dice `assets.json`. |
| Animaciones como atlas (`.webp` + `.json`) | Imágenes numeradas `clave_1.svg`, `clave_2.svg`… |
| Mapa en coordenadas de pantalla, con capas `capas` y parallax | Mapa visto desde arriba, con capas `suelo` y `telones`. |
| Decorado como objetos de imagen con catálogo de mercado (`puesto`, `cajas`…) y `huella` a mano | Rectángulos que son la huella, con tres clases: `parado`, `plano`, `colgado`. |
| `zonaComentario` con `cooldown`; `enfoqueCamara`; `puntoInteraccion` | `zona` con `grupo` y `espera`; los otros dos no existen. |
| Todo NPC del mapa necesitaba diálogo | El diálogo es opcional. |
| `velocidadX`/`velocidadY` en píxeles; cámara `follow`/`rails`/`pan` | `jugador.velocidad` en metros por segundo; `mundo.camara` con `distancia`, `altura` y `giro`. |
| `jugador.animaciones`, `radioAviso`… | No existen en la 3.0. Un personaje se anima con un `sprite` que sea animación y con el paso `anima`. |
