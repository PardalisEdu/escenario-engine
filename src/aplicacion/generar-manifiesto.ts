// Caso de uso: armar el manifiesto `assets.json` de una carpeta de assets (docs/DISENO-3.0.md §8.1).
// Es lo que hace `escenario-engine assets <carpeta>`. `generarManifiesto` no escribe nada: devuelve el
// manifiesto. `generarYEscribirManifiesto` además lo guarda como `assets.json` en la carpeta.
//
// Pasos:
//   1. lista los archivos de la carpeta y sus subcarpetas
//   2. lee `assets.config.json`, si existe
//   3. reconoce cada asset por su extensión y mide las imágenes
//   4. arma el manifiesto (claves, animaciones)
//
// Si hay algún error no se entrega manifiesto: uno a medias sería peor que ninguno.

import { armarManifiesto } from '../dominio/armar-manifiesto.ts';
import type { ArchivoDeAsset } from '../dominio/armar-manifiesto.ts';
import { crearDiagnostico } from '../dominio/diagnostico.ts';
import type { Diagnostico } from '../dominio/diagnostico.ts';
import { ErrorDeEscenario } from '../dominio/error-de-escenario.ts';
import type { Lectura } from '../dominio/lectura.ts';
import {
  CONFIGURACION_DE_ASSETS_VACIA,
  NOMBRE_DE_LA_CONFIGURACION_DE_ASSETS,
  NOMBRE_DEL_MANIFIESTO,
} from '../dominio/manifiesto.ts';
import type { ConfiguracionDeAssets, Manifiesto } from '../dominio/manifiesto.ts';
import { medirImagen } from '../dominio/medir-imagen.ts';
import { enlacesExternosDeSvg } from '../dominio/medir-svg.ts';
import { extensionDe, tipoDeArchivoDeAsset } from '../dominio/ruta-de-asset.ts';

/**
 * Lo que `generarManifiesto` necesita de afuera: cómo recorrer la carpeta y cómo leer la configuración.
 * La línea de comandos entrega las de verdad (disco y Zod); las pruebas, funciones simples.
 */
export interface DependenciasParaGenerar {
  /** Las rutas de todos los archivos de la carpeta, relativas a ella. Rechaza con `ErrorDeEscenario` si no existe. */
  readonly listarArchivos: (carpeta: string) => Promise<string[]>;
  /** El contenido de un archivo de la carpeta. `ruta` es relativa a la carpeta. */
  readonly leerArchivo: (carpeta: string, ruta: string) => Promise<Uint8Array>;
  /** Convierte el JSON de un `assets.config.json` en la configuración, o dice qué está mal. */
  readonly leerConfiguracion: (json: unknown) => Lectura<ConfiguracionDeAssets>;
}

/** Además de lo anterior, `generarYEscribirManifiesto` necesita redactar el manifiesto y guardarlo. */
export interface DependenciasParaGenerarYEscribir extends DependenciasParaGenerar {
  /** El texto completo del archivo `assets.json` para ese manifiesto. */
  readonly redactarManifiesto: (manifiesto: Manifiesto) => string;
  /** Crea o reemplaza un archivo de texto dentro de la carpeta. Rechaza con `ErrorDeEscenario` si no puede. */
  readonly escribirTexto: (carpeta: string, ruta: string, texto: string) => Promise<void>;
}

export interface ResultadoDeGenerar {
  readonly errores: readonly string[];
  readonly advertencias: readonly string[];
  /** El manifiesto armado. Solo existe si no hubo errores. */
  readonly manifiesto?: Manifiesto;
}

/**
 * Genera el manifiesto y lo escribe como `assets.json` en la carpeta. Si hubo errores no escribe nada.
 * Si escribir falla, el problema se suma a los errores y el resultado queda sin manifiesto.
 */
export async function generarYEscribirManifiesto(
  carpeta: string,
  dependencias: DependenciasParaGenerarYEscribir,
): Promise<ResultadoDeGenerar> {
  const resultado = await generarManifiesto(carpeta, dependencias);
  if (resultado.manifiesto === undefined) return resultado;

  try {
    const texto = dependencias.redactarManifiesto(resultado.manifiesto);
    await dependencias.escribirTexto(carpeta, NOMBRE_DEL_MANIFIESTO, texto);
  } catch (error) {
    // Un archivo que no se pudo escribir se informa como los demás problemas; otro error es una falla del motor.
    if (!(error instanceof ErrorDeEscenario)) throw error;
    return { errores: [...resultado.errores, ...error.problemas], advertencias: resultado.advertencias };
  }
  return resultado;
}

export async function generarManifiesto(
  carpeta: string,
  dependencias: DependenciasParaGenerar,
): Promise<ResultadoDeGenerar> {
  const diagnostico = crearDiagnostico();
  let manifiesto: Manifiesto | undefined;

  try {
    manifiesto = await armar(carpeta, dependencias, diagnostico);
  } catch (error) {
    // Una carpeta o un archivo que no se pudo leer se reporta con los demás problemas.
    // Cualquier otro error es una falla del motor y no se esconde.
    if (!(error instanceof ErrorDeEscenario)) throw error;
    diagnostico.errores.push(...error.problemas);
  }

  if (diagnostico.errores.length > 0 || manifiesto === undefined) {
    return { errores: diagnostico.errores, advertencias: diagnostico.advertencias };
  }
  return { errores: [], advertencias: diagnostico.advertencias, manifiesto };
}

/** Arma el manifiesto de la carpeta. Si se anotaron errores, devuelve `undefined`. */
async function armar(
  carpeta: string,
  dependencias: DependenciasParaGenerar,
  diagnostico: Diagnostico,
): Promise<Manifiesto | undefined> {
  const rutas = await dependencias.listarArchivos(carpeta);

  const configuracion = await leerConfiguracion(carpeta, rutas, dependencias, diagnostico);
  const archivos = await reconocerAssets(carpeta, rutas, dependencias.leerArchivo, diagnostico);

  const armado = armarManifiesto(archivos, configuracion);
  diagnostico.errores.push(...armado.errores);
  diagnostico.advertencias.push(...armado.advertencias);
  if (diagnostico.errores.length > 0) return undefined;
  return armado.manifiesto;
}

/** Lee `assets.config.json`. Si no existe, o si está mal (y entonces anota el error), no hay ajustes. */
async function leerConfiguracion(
  carpeta: string,
  rutas: readonly string[],
  dependencias: DependenciasParaGenerar,
  diagnostico: Diagnostico,
): Promise<ConfiguracionDeAssets> {
  const sinAjustes = CONFIGURACION_DE_ASSETS_VACIA;
  if (!rutas.includes(NOMBRE_DE_LA_CONFIGURACION_DE_ASSETS)) return sinAjustes;

  const bytes = await dependencias.leerArchivo(carpeta, NOMBRE_DE_LA_CONFIGURACION_DE_ASSETS);
  let json: unknown;
  try {
    json = JSON.parse(new TextDecoder().decode(bytes));
  } catch (error) {
    if (!(error instanceof SyntaxError)) throw error;
    diagnostico.errores.push(`${NOMBRE_DE_LA_CONFIGURACION_DE_ASSETS} no es JSON válido: ${error.message}`);
    return sinAjustes;
  }

  const lectura = dependencias.leerConfiguracion(json);
  if (lectura.tipo === 'invalido') {
    for (const error of lectura.errores) {
      diagnostico.errores.push(`${NOMBRE_DE_LA_CONFIGURACION_DE_ASSETS}: ${error}`);
    }
    return sinAjustes;
  }
  return lectura.valor;
}

/** Convierte la lista de rutas en la lista de assets. Los archivos que no son assets se ignoran. */
async function reconocerAssets(
  carpeta: string,
  rutas: readonly string[],
  leerArchivo: DependenciasParaGenerar['leerArchivo'],
  diagnostico: Diagnostico,
): Promise<ArchivoDeAsset[]> {
  const archivos: ArchivoDeAsset[] = [];

  for (const ruta of rutas) {
    const tipo = tipoDeArchivoDeAsset(ruta);
    if (tipo === undefined) continue;

    if (tipo !== 'imagen') {
      archivos.push({ tipo, ruta });
      continue;
    }

    const bytes = await leerArchivo(carpeta, ruta);
    const medidas = medirImagen(ruta, bytes);
    if (medidas === undefined) {
      diagnostico.errores.push(explicarImagenSinMedidas(ruta));
      continue;
    }
    avisarEnlacesExternos(ruta, bytes, diagnostico);
    archivos.push({ tipo: 'imagen', ruta, medidas });
  }
  return archivos;
}

function explicarImagenSinMedidas(ruta: string): string {
  if (extensionDe(ruta) === '.svg') {
    return `${ruta}: el SVG no tiene viewBox (ni width y height); agrégale un viewBox para saber su tamaño`;
  }
  return `${ruta}: no se pudo leer el tamaño de la imagen; revisa que el archivo no esté dañado`;
}

function avisarEnlacesExternos(ruta: string, bytes: Uint8Array, diagnostico: Diagnostico): void {
  if (extensionDe(ruta) !== '.svg') return;

  const enlaces = enlacesExternosDeSvg(new TextDecoder().decode(bytes));
  if (enlaces.length > 0) {
    diagnostico.advertencias.push(
      `${ruta}: el SVG enlaza archivos externos (${enlaces.join(', ')}); al usarse como textura no se cargan`,
    );
  }
}
