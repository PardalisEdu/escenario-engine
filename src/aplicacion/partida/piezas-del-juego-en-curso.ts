// Lo que el juego completo (juego-en-curso.ts) necesita para funcionar, y cómo le avisa de lo que pasa
// a quien lo creó. En el navegador, `crear.ts` entrega estas piezas y convierte cada aviso en un evento
// de los que el host escucha con `juego.on(...)`.

import type { ErrorDeEscenario } from '#escenario/dominio/validacion/error-de-escenario';
import type { VariablesDeEstado } from '#escenario/dominio/estado/estado';
import type { Idioma } from '#escenario/dominio/dialogos/idioma';
import type { Partida } from '#escenario/dominio/estado/partida';
import type { PalabraDeVocabulario } from '#escenario/dominio/escenas/paso';
import type { ProgresoDeCarga } from '#escenario/dominio/nivel/progreso-de-carga';
import type { Cargador } from '#escenario/puertos/cargador';
import type { CinematicaEnCodigo } from '#escenario/dominio/escenas/cinematica-en-codigo';
import type { Minijuego } from '#escenario/dominio/escenas/minijuego';
import type { DialogoDelNivel } from '#escenario/aplicacion/dialogos/conversacion';
import type { CierreDeMinijuego } from '#escenario/aplicacion/minijuegos/jugar-minijuego';
import type { FuenteDeNiveles } from '#escenario/aplicacion/nivel/leer-nivel-por-jugar';
import type { HerramientasDeDepuracion, PuertosParaJugar } from '#escenario/aplicacion/nivel/nivel-en-juego';

/** Un cambio en las variables del nivel que se juega. */
export interface CambioDeEstadoDelNivel {
  /** Id del nivel al que pertenece el estado. */
  readonly nivel: string;
  /** Solo las variables que cambiaron, con su valor nuevo. */
  readonly cambios: VariablesDeEstado;
  /** Todas las variables del nivel, ya con el cambio. */
  readonly variables: VariablesDeEstado;
}

/** Cómo el juego le avisa de lo que pasa a quien lo creó. */
export interface AvisosDelJuego {
  /** Conviene guardar: aquí va la partida de este momento. */
  alGuardar(partida: Partida): void;
  alCumplirObjetivo(objetivo: string): void;
  alVerPalabra(palabra: PalabraDeVocabulario): void;
  /** Ya se puede jugar otro nivel. `anterior` es el id del que se dejó. */
  alCambiarDeNivel(id: string, anterior: string): void;
  alEmpezarCinematica(id: string): void;
  alTerminarCinematica(id: string): void;
  alEmpezarDialogo(dialogo: DialogoDelNivel): void;
  alTerminarDialogo(dialogo: DialogoDelNivel): void;
  /** Cambió alguna variable del nivel que se juega. */
  alCambiarElEstado(cambio: CambioDeEstadoDelNivel): void;
  alEmpezarMinijuego(nombre: string): void;
  /** Se cerró un minijuego, después de aplicar al estado lo que otorgó. */
  alTerminarMinijuego(nombre: string, cierre: CierreDeMinijuego): void;
  /** El nivel terminó hacia un destino que no es un nivel registrado: el host decide. */
  alSalir(destino: string): void;
  /** Algo falló después de arrancar: un diálogo, una cinemática o la carga del nivel siguiente. */
  alFallar(error: ErrorDeEscenario): void;
}

export interface PiezasDelJuegoEnCurso {
  readonly fuente: FuenteDeNiveles;
  /** Carpeta o CDN donde están los assets. `undefined` = junto a cada `nivel.json`. */
  readonly raizDeAssets?: string;
  readonly cargador: Cargador;
  /** El idioma del sitio. */
  readonly idiomaBase: Idioma;
  readonly minijuegos: Readonly<Record<string, Minijuego>>;
  readonly cinematicasEnCodigo: Readonly<Record<string, CinematicaEnCodigo>>;
  /** `true` si el sistema pide menos movimiento. */
  readonly conMenosMovimiento: boolean;
  /** Si existe, se le avisa del avance mientras cargan las imágenes de cada nivel. */
  readonly alCargar?: (progreso: ProgresoDeCarga) => void;
  /** Lo que hace falta para el modo depuración. `undefined` = se juega sin depuración. */
  readonly depuracion?: HerramientasDeDepuracion;
  readonly puertos: PuertosParaJugar;
  readonly avisos: AvisosDelJuego;
  /** La partida con la que empieza el juego, ya revisada. `undefined` = partida nueva. */
  readonly partidaInicial: Partida | undefined;
}
