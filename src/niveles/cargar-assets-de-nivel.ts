// Trae el manifiesto (`assets.json`) de cada carpeta de assets de un nivel y los une.
// Los problemas se anotan en el diagnóstico; una carpeta con problemas no impide revisar las demás.

import { leerManifiesto } from '#escenario/adaptadores/json/manifiesto-en-json';
import { unirManifiestos } from '#escenario/dominio/assets/assets-de-nivel';
import type { AssetsDeNivel, ManifiestoDeCarpeta } from '#escenario/dominio/assets/assets-de-nivel';
import type { Diagnostico } from '#escenario/dominio/validacion/diagnostico';
import { ErrorDeEscenario } from '#escenario/dominio/validacion/error-de-escenario';
import { NOMBRE_DEL_MANIFIESTO } from '#escenario/dominio/assets/manifiesto';
import { direccionDeArchivoDeAssets } from '#escenario/aplicacion/nivel/direccion-de-asset';
import type { UbicacionDeAssets } from '#escenario/aplicacion/nivel/direccion-de-asset';

/** Lee y reúne las carpetas de assets en el orden que indica el nivel. */
export async function cargarAssetsDeNivel(
  carpetas: readonly string[],
  ubicacion: UbicacionDeAssets,
  diagnostico: Diagnostico,
): Promise<AssetsDeNivel> {
  const manifiestos: ManifiestoDeCarpeta[] = [];

  for (const carpeta of carpetas) {
    let direccion = '';
    let json: unknown;
    try {
      direccion = direccionDeArchivoDeAssets(carpeta, NOMBRE_DEL_MANIFIESTO, ubicacion);
      json = await ubicacion.cargador.cargarJson(direccion);
    } catch (error) {
      // Un manifiesto que no se pudo traer es un problema del nivel; cualquier otro error no se esconde.
      if (!(error instanceof ErrorDeEscenario)) throw error;
      for (const problema of error.problemas) {
        diagnostico.errores.push(`${problema}; el manifiesto se genera con: escenario-engine assets <carpeta>`);
      }
      continue;
    }

    const lectura = leerManifiesto(json);
    if (lectura.tipo === 'invalido') {
      for (const error of lectura.errores) {
        diagnostico.errores.push(`${direccion}: ${error}`);
      }
      continue;
    }
    manifiestos.push({ carpeta, manifiesto: lectura.valor });
  }

  return unirManifiestos(manifiestos, diagnostico);
}
