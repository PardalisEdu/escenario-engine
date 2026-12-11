// Un nivel ya leído y validado: lo que el motor necesita para jugarlo.
//
import type { AssetsDeNivel } from '#escenario/dominio/assets/assets-de-nivel';
import type { Contenido } from './contenido.ts';
import type { DescripcionDeNivel } from './descripcion-de-nivel.ts';
import type { Mundo } from '#escenario/dominio/mundo/mundo';

export interface Nivel {
  readonly descripcion: DescripcionDeNivel;
  readonly contenido: Contenido;
  /** El DÓNDE: lo que sale del mapa. */
  readonly mundo: Mundo;
  /** Las imágenes, sonidos y videos que el nivel puede usar, por clave. */
  readonly assets: AssetsDeNivel;
}

/** Diagnóstico y nivel que se entrega al terminar la validación. */
export interface ResultadoDeValidacion {
  readonly errores: readonly string[];
  readonly advertencias: readonly string[];
  /** El nivel listo para usarse. Solo existe si no hubo errores. */
  readonly nivel?: Nivel;
}
