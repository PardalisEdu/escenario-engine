// Lee los archivos JSON de un nivel (`nivel.json`, contenido y `assets.json`) con Zod y los convierte en tipos del dominio.
// Junto con los esquemas de esta carpeta, es el único lugar del motor que conoce la forma exacta de esos archivos.

import { z } from 'zod';
import type { Contenido } from '../../dominio/contenido.ts';
import type { DescripcionDeNivel } from '../../dominio/descripcion-de-nivel.ts';
import type { Manifiesto } from '../../dominio/manifiesto.ts';
import type { Lectura } from '../../dominio/lectura.ts';
import { esquemaDeContenido } from './esquema-de-contenido.ts';
import { esquemaDeManifiesto } from './esquema-de-manifiesto.ts';
import { leerJsonConEsquema } from './leer-json.ts';

// Cómo se escribe el archivo `nivel.json` (docs/DISENO-3.0.md §5.2):
//   { "mapa": "mapa.tmj", "contenido": "contenido.json", "assets": [".", "../comun"] }
const esquemaDeNivel: z.ZodType<DescripcionDeNivel> = z.strictObject({
  mapa: z.string().min(1),
  contenido: z.string().min(1),
  assets: z.array(z.string().min(1)).default(['.']),
});

/** Lee el JSON de un `nivel.json`. */
export function leerDescripcionDeNivel(json: unknown): Lectura<DescripcionDeNivel> {
  return leerJsonConEsquema(esquemaDeNivel, json);
}

/** Lee el JSON de un archivo de contenido. Cada error lleva la ruta del problema dentro del archivo. */
export function leerContenido(json: unknown): Lectura<Contenido> {
  return leerJsonConEsquema(esquemaDeContenido, json);
}

/** Lee el JSON de un manifiesto de assets (`assets.json`). */
export function leerManifiesto(json: unknown): Lectura<Manifiesto> {
  return leerJsonConEsquema(esquemaDeManifiesto, json);
}
