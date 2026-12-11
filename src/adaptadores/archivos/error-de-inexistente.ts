// Reconoce el error que da el sistema de archivos cuando algo no existe. Lo usan el cargador y las carpetas de disco.

import { esObjetoPlano } from '#escenario/dominio/validacion/es-objeto-plano';

/** Código con el que el sistema avisa que un archivo o carpeta no existe. */
const CODIGO_DE_INEXISTENTE = 'ENOENT';

/** Dice si el error es el que da el sistema cuando el archivo o la carpeta no existe. */
export function esErrorDeInexistente(error: unknown): boolean {
  return esObjetoPlano(error) && error.code === CODIGO_DE_INEXISTENTE;
}
