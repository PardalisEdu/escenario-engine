// Los dos archivos del generador de manifiestos: lee `assets.config.json` y redacta el texto de `assets.json`.

import type { ConfiguracionDeAssets, Manifiesto } from '../../dominio/manifiesto.ts';
import type { Lectura } from '../../dominio/lectura.ts';
import { convertirAssetAJson, esquemaDeConfiguracionDeAssets } from './esquema-de-manifiesto.ts';
import { leerJsonConEsquema } from './leer-json.ts';

const ESPACIOS_DE_SANGRIA = 2;

/** Lee el JSON de un `assets.config.json`. */
export function leerConfiguracionDeAssets(json: unknown): Lectura<ConfiguracionDeAssets> {
  return leerJsonConEsquema(esquemaDeConfiguracionDeAssets, json);
}

/**
 * El texto completo del archivo `assets.json` para ese manifiesto.
 * Las claves se escriben en orden alfabético: así el archivo generado cambia lo menos posible
 * entre una vez y otra, y sus diferencias en git se pueden leer.
 */
export function redactarManifiesto(manifiesto: Manifiesto): string {
  const clavesEnOrden = Object.keys(manifiesto).sort();

  const manifiestoEnJson: Record<string, unknown> = {};
  for (const clave of clavesEnOrden) {
    manifiestoEnJson[clave] = convertirAssetAJson(manifiesto[clave]!); // la clave viene de `Object.keys`
  }
  return `${JSON.stringify(manifiestoEnJson, null, ESPACIOS_DE_SANGRIA)}\n`;
}
