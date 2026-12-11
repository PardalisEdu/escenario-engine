// Los archivos del manifiesto de assets: lee `assets.json` y `assets.config.json`, y redacta el texto de `assets.json`.

import type { ConfiguracionDeAssets, Manifiesto } from '#escenario/dominio/assets/manifiesto';
import type { Lectura } from '#escenario/dominio/nivel/lectura';
import { convertirAssetAJson, esquemaDeConfiguracionDeAssets, esquemaDeManifiesto } from './esquema-de-manifiesto.ts';
import { leerJsonConEsquema } from './leer-json.ts';

const ESPACIOS_DE_SANGRIA = 2;

/** Lee el JSON de un manifiesto de assets (`assets.json`). */
export function leerManifiesto(json: unknown): Lectura<Manifiesto> {
  return leerJsonConEsquema(esquemaDeManifiesto, json);
}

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
