// Entrada pública `@pardalis/escenario-engine` (navegador).
// Es el único archivo del proyecto que solo reexporta: todo lo que un host puede importar está aquí.
// Importar este archivo no toca `window` ni `document`; solo `crearEscenario()` necesita navegador.

export { crearEscenario } from './crear.ts';
export { ErrorDeEscenario } from './dominio/validacion/error-de-escenario.ts';

export type { OpcionesDeEscenario } from './opciones-de-escenario.ts';
export type { ProgresoDeCarga } from './dominio/nivel/progreso-de-carga.ts';
export type {
  AvisoDeCinematica,
  AvisoDeDialogo,
  AvisoDeMinijuego,
  CambioDeEstado,
  CambioDeNivel,
  CambiosDeVolumen,
  EventosDeJuego,
  FinDeMinijuego,
  InicioDeMinijuego,
  Juego,
  NombreDeEvento,
  OpcionesDeVoz,
  PalabraMostrada,
} from './juego.ts';

export type {
  CambioDeVariable,
  CambiosDeEstado,
  LectorDeEstado,
  ValorDeEstado,
  VariablesDeEstado,
} from './dominio/estado/estado.ts';
export type { Idioma } from './dominio/dialogos/idioma.ts';
export type { OrigenDeDialogo } from './aplicacion/dialogos/conversacion.ts';
export type { Partida } from './dominio/estado/partida.ts';
export type { VolumenesPorCanal } from './dominio/audio/volumenes.ts';

export type {
  AnimacionDeImagen,
  AssetsParaMinijuego,
  AudioParaMinijuego,
  ContextoDeMinijuego,
  CuadrosDeAsset,
  ImagenAnimable,
  Minijuego,
  OpcionesDeSonidoParaMinijuego,
  ResultadoDeMinijuego,
} from './dominio/escenas/minijuego.ts';
export type {
  CinematicaEnCodigo,
  EscenaDeCinematica,
  EstadoParaCinematica,
  OpcionesDeAnimacion,
  OpcionesDeDuracion,
  OpcionesDeLinea,
  VideoPorIdioma,
} from './dominio/escenas/cinematica-en-codigo.ts';
