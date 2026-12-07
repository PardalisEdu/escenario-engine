// Entrada pública `@pardalis/escenario-engine/validar`: validar niveles sin navegador, por ejemplo en CI.
// Este archivo no debe importar nada de `adaptadores/three/` ni `adaptadores/dom/`.
//
// Uso:
//   import { validarNivel } from '@pardalis/escenario-engine/validar';
//   const resultado = await validarNivel('niveles/barrio/nivel.json', { minijuegos: ['Tortilleria'] });
//   if (resultado.errores.length > 0) { ... }

import { CargadorDeArchivos } from './adaptadores/archivos/cargador-de-archivos.ts';
import { leerManifiesto } from './adaptadores/json/manifiesto-en-json.ts';
import { leerContenido, leerDescripcionDeNivel } from './adaptadores/json/nivel-en-json.ts';
import { leerMundo } from './adaptadores/tiled/mundo-de-tiled.ts';
// Se importa con otro nombre porque la función pública de este archivo también se llama `validarNivel`.
import { validarNivel as validarNivelConDependencias } from './aplicacion/validar-nivel.ts';
import type { ResultadoDeValidacion } from './aplicacion/validar-nivel.ts';

export { ErrorDeEscenario } from './dominio/error-de-escenario.ts';
export type { ResultadoDeValidacion } from './aplicacion/validar-nivel.ts';
export type { Nivel } from './dominio/nivel.ts';

export interface OpcionesDeValidacion {
  /**
   * Nombres de los minijuegos que el host registra en `crearEscenario({ minijuegos })`.
   * Si se omite, los pasos `juego` no se revisan.
   */
  readonly minijuegos?: readonly string[];
  /**
   * Nombres de las cinemáticas en código que el host registra en `crearEscenario({ cinematicas })`.
   * Si se omite, las cinemáticas con `codigo` no se revisan.
   */
  readonly cinematicas?: readonly string[];
}

/**
 * Valida un nivel leyendo sus archivos del disco. Nunca rechaza por un nivel mal escrito:
 * los problemas llegan en `errores` y `advertencias`, cada uno con la ruta de donde está.
 */
export async function validarNivel(
  rutaDelNivel: string,
  opciones: OpcionesDeValidacion = {},
): Promise<ResultadoDeValidacion> {
  const dependencias = {
    cargador: new CargadorDeArchivos(),
    leerDescripcionDeNivel,
    leerContenido,
    leerManifiesto,
    leerMundo,
  };
  const pedido = {
    direccionDelNivel: rutaDelNivel,
    minijuegos: opciones.minijuegos,
    cinematicas: opciones.cinematicas,
  };
  return validarNivelConDependencias(pedido, dependencias);
}
