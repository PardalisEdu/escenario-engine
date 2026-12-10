// Trae el manifiesto (`assets.json`) de cada carpeta de assets de un nivel y los une.
// Los problemas se anotan en el diagnóstico; una carpeta con problemas no impide revisar las demás.

import { leerManifiesto } from '../adaptadores/json/manifiesto-en-json.ts';
import { unirManifiestos } from '../dominio/assets-de-nivel.ts';
import type { AssetsDeNivel, ManifiestoDeCarpeta } from '../dominio/assets-de-nivel.ts';
import type { Diagnostico } from '../dominio/diagnostico.ts';
import { ErrorDeEscenario } from '../dominio/error-de-escenario.ts';
import { NOMBRE_DEL_MANIFIESTO } from '../dominio/manifiesto.ts';
import { direccionDeArchivoDeAssets } from '../aplicacion/direccion-de-asset.ts';
import type { UbicacionDeAssets } from '../aplicacion/direccion-de-asset.ts';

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
