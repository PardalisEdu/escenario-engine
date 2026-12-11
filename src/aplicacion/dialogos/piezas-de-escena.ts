// Lo que comparten las acciones que hacen que un paso de diálogo se vea y se oiga
// (decir una línea, elegir una opción, caminar): los puertos y los datos del nivel que necesitan.

import type { Contenido } from '#escenario/dominio/nivel/contenido';
import type { Punto } from '#escenario/dominio/mundo/geometria';
import type { Idioma } from '#escenario/dominio/dialogos/idioma';
import type { Decorado } from '#escenario/dominio/mundo/mundo';
import type { PalabraDeVocabulario } from '#escenario/dominio/escenas/paso';
import type { MapaDeCaminos } from '#escenario/dominio/mundo/rejilla-de-caminos';
import type { Audio } from '#escenario/puertos/audio';
import type { Escenario, ImagenDeEscena } from '#escenario/puertos/escenario';
import type { Interfaz } from '#escenario/puertos/interfaz';
import type { CuadrosDeAsset, Minijuego } from '#escenario/dominio/escenas/minijuego';
import type { Reloj } from '#escenario/puertos/reloj';
import type { EstadoEnJuego } from '#escenario/dominio/estado/estado-en-juego';
import type { CierreDeMinijuego } from '#escenario/aplicacion/minijuegos/jugar-minijuego';
import type { Reparto } from '#escenario/aplicacion/nivel/reparto';
import type { VocesDelNivel } from '#escenario/aplicacion/audio/voces-del-nivel';

export interface PiezasDeEscena {
  readonly contenido: Contenido;
  /** Los puntos con nombre del mapa: los destinos de los pasos `camina`. */
  readonly puntos: Readonly<Record<string, Punto>>;
  /**
   * El decorado del mapa, en el orden en que se montó: un paso `anima` puede cambiarle el dibujo a un objeto con id.
   * `undefined` = el nivel no tiene decorado.
   */
  readonly decorado?: readonly Decorado[];
  /** El terreno del nivel y su rejilla: con ellos las caminatas de un paso `camina` rodean lo que estorba. */
  readonly caminos: MapaDeCaminos;
  /** El centro del mapa: donde aparecen los efectos en un nivel sin jugador. */
  readonly centroDelLugar: Punto;
  /** El idioma del sitio. Las líneas de un personaje que habla otro idioma muestran y dicen su traducción. */
  readonly idiomaBase: Idioma;
  readonly escenario: Escenario;
  readonly interfaz: Interfaz;
  /**
   * En el juego es la fila de voces (voz-en-orden.ts): una frase a la vez, y con tope de tiempo si la voz
   * sintetizada nunca avisa que terminó.
   */
  readonly audio: Audio;
  readonly reloj: Reloj;
  /** El azar del juego (`Math.random`): entrega un número mayor o igual a 0 y menor que 1. Lo reciben los minijuegos. */
  readonly azar: () => number;
  readonly reparto: Reparto;
  /**
   * El estado del nivel. Los minijuegos lo leen; lo cambian el ejecutor de pasos y, con lo que otorga
   * un minijuego al cerrarse, jugar-minijuego.ts.
   */
  readonly estado: EstadoEnJuego;
  /** Los minijuegos que registró el host, por nombre. */
  readonly minijuegos: Readonly<Record<string, Minijuego>>;
  /** La dirección completa de un asset por su clave, o `undefined` si el nivel no lo tiene (una voz sin grabar). */
  readonly direccionDeAsset: (clave: string) => string | undefined;
  /** Las voces que piden los minijuegos: la grabada de una clave y la de cada personaje, con sus avisos. */
  readonly voces: VocesDelNivel;
  /** Los cuadros de una imagen o animación por su clave, para los minijuegos; `undefined` si no es una imagen. */
  readonly cuadrosDeAsset: (clave: string) => CuadrosDeAsset | undefined;
  /** La imagen (o la animación) de una clave de assets, lista para dibujarse. La validación garantiza que existe. */
  readonly imagenDeAsset: (clave: string) => ImagenDeEscena;
  /** Se llama cada vez que una línea muestra una tarjeta de vocabulario. */
  readonly alVerPalabra: (palabra: PalabraDeVocabulario) => void;
  /** Se llama al abrirse el espacio de un minijuego, con el nombre del minijuego. */
  readonly alEmpezarMinijuego: (nombre: string) => void;
  /** Se llama al cerrarse, después de aplicar al estado lo que otorgó: con su nombre y cómo terminó. */
  readonly alTerminarMinijuego: (nombre: string, cierre: CierreDeMinijuego) => void;
}
