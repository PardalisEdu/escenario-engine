// Lee el JSON que viene de afuera con esquemas de Zod, con los mensajes en español.
//
// - `leerJsonConEsquema`: lectura de un archivo completo; entrega una `Lectura` (el valor ya convertido
//   al dominio, o la lista de problemas con la ruta de cada uno).
// - `leerConEsquema`: lectura desde dentro de otro esquema, conservando la ruta de cada problema.

import { z } from 'zod';
import type { Lectura } from '../../puertos/lector-de-niveles.ts';

// Se pasan en cada lectura (`esquema.safeParse(json, { error: MENSAJES_EN_ESPANOL })`) en vez de
// configurarlos para todo Zod, porque el host puede usar Zod por su cuenta y no debe cambiarle el idioma.
const MENSAJES_EN_ESPANOL = z.locales.es().localeError;

/** Lo que se muestra cuando el problema está en el objeto principal del archivo y no en un campo. */
const NOMBRE_DE_LA_RAIZ = '(raíz)';

/** Lee un archivo completo con `esquema`: el valor ya convertido, o los problemas con su ruta. */
export function leerJsonConEsquema<Valor>(esquema: z.ZodType<Valor>, json: unknown): Lectura<Valor> {
  const resultado = esquema.safeParse(json, { error: MENSAJES_EN_ESPANOL });
  if (resultado.success) {
    return { tipo: 'leido', valor: resultado.data };
  }

  const errores: string[] = [];
  for (const problema of resultado.error.issues) {
    errores.push(`${rutaLegible(problema.path)}: ${problema.message}`);
  }
  return { tipo: 'invalido', errores };
}

/**
 * Lee `json` con `esquema` desde dentro de otro esquema. Hace falta donde el JSON admite varias formas
 * (un paso puede ser una línea, una caminata, un minijuego...): primero se decide a mano cuál forma es y
 * luego se lee con el esquema de esa forma, así el error dice qué le falta a ESE paso y no un vago
 * «entrada inválida». Si no tiene la forma esperada, anota cada problema en `contexto` (el del esquema
 * que llama) y devuelve `z.NEVER`, que es como Zod marca «aquí no hay valor».
 */
export function leerConEsquema<Valor>(
  esquema: z.ZodType<Valor>,
  json: unknown,
  contexto: z.core.$RefinementCtx,
): Valor {
  const resultado = esquema.safeParse(json, { error: MENSAJES_EN_ESPANOL });
  if (resultado.success) {
    return resultado.data;
  }
  for (const problema of resultado.error.issues) {
    contexto.addIssue({ code: 'custom', message: problema.message, path: problema.path });
  }
  return z.NEVER;
}

/**
 * Convierte la ruta de un problema de Zod en el texto que se muestra a quien escribe niveles.
 * Ejemplo: ['npcs', 'tortu', 'dialogo', 0] → 'npcs.tortu.dialogo[0]'.
 */
function rutaLegible(ruta: readonly PropertyKey[]): string {
  let texto = '';
  for (const parte of ruta) {
    if (typeof parte === 'number') {
      texto += `[${parte}]`;
    } else if (texto === '') {
      texto = String(parte);
    } else {
      texto += `.${String(parte)}`;
    }
  }

  if (texto === '') return NOMBRE_DE_LA_RAIZ;
  return texto;
}
