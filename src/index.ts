// Entrada pública `@pardalis/escenario-engine` (navegador).
// Es el único archivo del proyecto que solo reexporta: todo lo que un host puede importar está aquí.
// Importar este archivo no toca `window` ni `document`; solo `crearEscenario()` necesita navegador.

export { crearEscenario } from './crear.ts';
export { ErrorDeEscenario } from './dominio/error-de-escenario.ts';

export type { OpcionesDeEscenario } from './opciones-de-escenario.ts';
export type { ProgresoDeCarga } from './dominio/progreso-de-carga.ts';
export type {
  AvisoDeCinematica,
  AvisoDeDialogo,
  AvisoDeMinijuego,
  CambioDeEstado,
  CambioDeNivel,
  EventosDeJuego,
  FinDeMinijuego,
  InicioDeMinijuego,
  Juego,
  NombreDeEvento,
  PalabraMostrada,
} from './juego.ts';

export type {
  CambiosDeEstado,
  LectorDeEstado,
  ValorDeEstado,
  VariablesDeEstado,
} from './dominio/estado.ts';
export type { Idioma } from './dominio/idioma.ts';
export type { OrigenDeDialogo } from './aplicacion/conversacion.ts';
export type { Partida } from './dominio/partida.ts';

export type {
  AnimacionDeImagen,
  ContextoDeMinijuego,
  CuadrosDeAsset,
  ImagenAnimable,
  Minijuego,
  ResultadoDeMinijuego,
} from './dominio/minijuego.ts';
export type {
  CinematicaEnCodigo,
  EscenaDeCinematica,
  EstadoParaCinematica,
  OpcionesDeAnimacion,
  OpcionesDeDuracion,
  OpcionesDeLinea,
  VideoPorIdioma,
} from './dominio/cinematica-en-codigo.ts';
