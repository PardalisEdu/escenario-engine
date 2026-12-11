// Entrada pública `@pardalis/escenario-engine` (navegador).
// Es el único archivo del proyecto que solo reexporta: todo lo que un host puede importar está aquí.
// Importar este archivo no toca `window` ni `document`; solo `crearEscenario()` necesita navegador.

export { crearEscenario } from './crear.ts';
export { ErrorDeEscenario } from '#escenario/dominio/validacion/error-de-escenario';

export type { FraseSintetizada, ProveedorDeVoz, ResultadoDeDecir } from '#escenario/puertos/audio';
export type { OpcionesDeEscenario } from './opciones-de-escenario.ts';
export type { ProgresoDeCarga } from '#escenario/dominio/nivel/progreso-de-carga';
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
} from '#escenario/dominio/estado/estado';
export type { Idioma } from '#escenario/dominio/dialogos/idioma';
export type { OrigenDeDialogo } from '#escenario/aplicacion/dialogos/conversacion';
export type { Partida } from '#escenario/dominio/estado/partida';
export type { VolumenesPorCanal } from '#escenario/dominio/audio/volumenes';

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
} from '#escenario/dominio/escenas/minijuego';
export type {
  CinematicaEnCodigo,
  EscenaDeCinematica,
  EstadoParaCinematica,
  OpcionesDeAnimacion,
  OpcionesDeDuracion,
  OpcionesDeLinea,
  VideoPorIdioma,
} from '#escenario/dominio/escenas/cinematica-en-codigo';
