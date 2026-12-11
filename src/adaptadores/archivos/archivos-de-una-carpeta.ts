// Recorre y escribe carpetas del disco. Lo usa la línea de comandos para generar manifiestos de assets.

import { readdir, readFile, writeFile } from 'node:fs/promises';
import { join, relative, sep } from 'node:path';
import { describirError, ErrorDeEscenario } from '#escenario/dominio/validacion/error-de-escenario';
import { esErrorDeInexistente } from './error-de-inexistente.ts';

/**
 * Las rutas de todos los archivos de la carpeta y de sus subcarpetas, relativas a ella y separadas con `/`.
 * Ejemplo: `['assets.json', 'img/spr_mama.svg', 'voz/vo_hola.mp3']`.
 * No incluye los archivos ocultos ni lo que hay dentro de carpetas ocultas (los que empiezan con punto).
 * Rechaza con `ErrorDeEscenario` si la carpeta no existe.
 */
export async function listarArchivos(carpeta: string): Promise<string[]> {
  const entradas = await leerEntradas(carpeta);

  const rutas: string[] = [];
  for (const entrada of entradas) {
    if (!entrada.isFile()) continue;
    const rutaCompleta = join(entrada.parentPath, entrada.name);
    // En Windows las rutas llegan con barra invertida; el motor siempre usa la barra normal.
    const rutaRelativa = relative(carpeta, rutaCompleta).split(sep).join('/');
    if (!estaOculta(rutaRelativa)) {
      rutas.push(rutaRelativa);
    }
  }
  return rutas.sort();
}

/** El contenido de un archivo de la carpeta. `ruta` es relativa a la carpeta. */
export async function leerArchivo(carpeta: string, ruta: string): Promise<Uint8Array> {
  const rutaCompleta = join(carpeta, ruta);
  try {
    return await readFile(rutaCompleta);
  } catch (error) {
    throw new ErrorDeEscenario([`no se pudo leer ${rutaCompleta}: ${describirError(error)}`]);
  }
}

/** Crea o reemplaza un archivo de texto dentro de la carpeta. */
export async function escribirTexto(carpeta: string, ruta: string, texto: string): Promise<void> {
  const rutaCompleta = join(carpeta, ruta);
  try {
    await writeFile(rutaCompleta, texto, 'utf8');
  } catch (error) {
    throw new ErrorDeEscenario([`no se pudo escribir ${rutaCompleta}: ${describirError(error)}`]);
  }
}

async function leerEntradas(carpeta: string) {
  try {
    return await readdir(carpeta, { recursive: true, withFileTypes: true });
  } catch (error) {
    if (esErrorDeInexistente(error)) {
      throw new ErrorDeEscenario([`no existe la carpeta ${carpeta}`]);
    }
    throw new ErrorDeEscenario([`no se pudo abrir la carpeta ${carpeta}: ${describirError(error)}`]);
  }
}

/** Dice si el archivo, o alguna de las carpetas que lo contienen, empieza con punto (como `.git` o `.DS_Store`). */
function estaOculta(rutaRelativa: string): boolean {
  const partes = rutaRelativa.split('/');
  return partes.some((parte) => parte.startsWith('.'));
}
