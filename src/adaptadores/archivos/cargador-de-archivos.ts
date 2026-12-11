// Cargador que lee archivos del disco. Lo usa la línea de comandos (corre en Bun y en Node).

import { readFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { describirError, ErrorDeEscenario } from '#escenario/dominio/validacion/error-de-escenario';
import type { Cargador } from '#escenario/puertos/cargador';
import { esErrorDeInexistente } from './error-de-inexistente.ts';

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
