// Cargador que lee archivos del disco. Lo usa la línea de comandos (corre en Bun y en Node).

import { readFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { describirError, ErrorDeEscenario } from '../../dominio/error-de-escenario.ts';
import { esObjetoPlano } from '../../dominio/es-objeto-plano.ts';
import type { Cargador } from '../../puertos/cargador.ts';

/** Código con el que el sistema avisa que un archivo o carpeta no existe. */
const CODIGO_DE_INEXISTENTE = 'ENOENT';

/** Dice si el error es el que da el sistema cuando el archivo o la carpeta no existe. */
export function esErrorDeInexistente(error: unknown): boolean {
  return esObjetoPlano(error) && error.code === CODIGO_DE_INEXISTENTE;
}

export class CargadorDeArchivos implements Cargador {
  async cargarJson(direccion: string): Promise<unknown> {
    const texto = await leerTexto(direccion);
    try {
      const json: unknown = JSON.parse(texto);
      return json;
    } catch (error) {
      throw new ErrorDeEscenario([`${direccion} no es JSON válido: ${describirError(error)}`]);
    }
  }

  resolverJuntoA(direccionBase: string, rutaRelativa: string): string {
    return resolve(dirname(direccionBase), rutaRelativa);
  }
}

async function leerTexto(direccion: string): Promise<string> {
  try {
    return await readFile(direccion, 'utf8');
  } catch (error) {
    if (esErrorDeInexistente(error)) {
      throw new ErrorDeEscenario([`no existe el archivo ${direccion}`]);
    }
    throw new ErrorDeEscenario([`no se pudo leer ${direccion}: ${describirError(error)}`]);
  }
}
