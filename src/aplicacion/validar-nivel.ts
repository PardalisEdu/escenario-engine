// Caso de uso: validar un nivel antes de jugarlo. Lo usan la línea de comandos y, más adelante, la carga del juego.
//
// La validación va por fases y se detiene en la primera que encuentra errores:
//   1. nivel.json existe y tiene la forma esperada
//   2. el contenido existe y tiene la forma esperada (tipos, campos obligatorios, claves conocidas)
//   3. enlaces: todo lo que el contenido nombra existe (secuencias, hablantes, variables, minijuegos)
//   4. mapa: existe, se puede leer y coincide con el contenido (NPCs, puntos, zonas, salida, inicio del jugador)
//   5. assets: cada carpeta de assets tiene su manifiesto, y existe cada imagen y voz que se nombra

import { crearDiagnostico } from '../dominio/diagnostico.ts';
import type { Contenido } from '../dominio/contenido.ts';
import type { DescripcionDeNivel } from '../dominio/descripcion-de-nivel.ts';
import type { Diagnostico } from '../dominio/diagnostico.ts';
import { ErrorDeEscenario } from '../dominio/error-de-escenario.ts';
import type { Lectura } from '../dominio/lectura.ts';
import type { Manifiesto } from '../dominio/manifiesto.ts';
import type { Mundo } from '../dominio/mundo.ts';
import type { Nivel } from '../dominio/nivel.ts';
import { revisarAssetsDelMundo } from '../dominio/revisar-assets-del-mundo.ts';
import { revisarAssets } from '../dominio/revisar-assets.ts';
import { revisarCruce } from '../dominio/revisar-cruce.ts';
import { revisarEnlaces } from '../dominio/revisar-enlaces.ts';
import type { Cargador } from '../puertos/cargador.ts';
import { cargarAssetsDeNivel } from './cargar-assets-de-nivel.ts';

export interface PedidoDeValidacion {
  /** Dirección del `nivel.json`: una URL en el navegador, una ruta en la línea de comandos. */
  readonly direccionDelNivel: string;
  /** Nombres de los minijuegos que registró el host. `undefined` = no se sabe, así que no se revisan. */
  readonly minijuegos?: readonly string[];
  /** Nombres de las cinemáticas en código que registró el host. `undefined` = no se sabe, así que no se revisan. */
  readonly cinematicas?: readonly string[];
  /** Carpeta o CDN donde están los assets. `undefined` = junto a cada `nivel.json`. */
  readonly raizDeAssets?: string;
}

/**
 * Lo que `validarNivel` necesita de afuera: el cargador y las funciones que convierten cada archivo,
 * tal como llega, en tipos del dominio. Las entradas (`crear.ts`, `validar.ts`) entregan las de verdad;
 * las pruebas, funciones simples.
 */
export interface DependenciasParaValidar {
  readonly cargador: Cargador;
  /** Lee el JSON de un `nivel.json`. */
  readonly leerDescripcionDeNivel: (json: unknown) => Lectura<DescripcionDeNivel>;
  /** Lee el JSON de un archivo de contenido. Cada error lleva la ruta del problema dentro del archivo. */
  readonly leerContenido: (json: unknown) => Lectura<Contenido>;
  /** Lee el JSON de un manifiesto de assets (`assets.json`). */
  readonly leerManifiesto: (json: unknown) => Lectura<Manifiesto>;
  /**
   * Lee el JSON de un mapa; las medidas vienen en píxeles y se pasan a metros con `pixelesPorMetro`.
   * Anota los problemas en `diagnostico` y devuelve `undefined` si el archivo no es un mapa que se pueda leer.
   */
  readonly leerMundo: (json: unknown, pixelesPorMetro: number, diagnostico: Diagnostico) => Mundo | undefined;
}

export interface ResultadoDeValidacion {
  readonly errores: readonly string[];
  readonly advertencias: readonly string[];
  /** El nivel listo para usarse. Solo existe si no hubo errores. */
  readonly nivel?: Nivel;
}

export async function validarNivel(
  pedido: PedidoDeValidacion,
  dependencias: DependenciasParaValidar,
): Promise<ResultadoDeValidacion> {
  const diagnostico = crearDiagnostico();
  let nivel: Nivel | undefined;

  try {
    nivel = await leerYRevisar(pedido, dependencias, diagnostico);
  } catch (error) {
    // Un archivo que no se pudo traer es un problema del nivel y se reporta con los demás.
    // Cualquier otro error es una falla del motor y no se esconde.
    if (!(error instanceof ErrorDeEscenario)) throw error;
    diagnostico.errores.push(...error.problemas);
  }

  if (diagnostico.errores.length > 0) {
    return { errores: diagnostico.errores, advertencias: diagnostico.advertencias };
  }
  return { errores: [], advertencias: diagnostico.advertencias, nivel };
}

/** Devuelve el nivel, o `undefined` si una fase anotó errores y no tiene caso seguir. */
async function leerYRevisar(
  pedido: PedidoDeValidacion,
  dependencias: DependenciasParaValidar,
  diagnostico: Diagnostico,
): Promise<Nivel | undefined> {
  const direccionDelNivel = pedido.direccionDelNivel;

  const jsonDelNivel = await dependencias.cargador.cargarJson(direccionDelNivel);
  const lecturaDelNivel = dependencias.leerDescripcionDeNivel(jsonDelNivel);
  if (lecturaDelNivel.tipo === 'invalido') {
    for (const error of lecturaDelNivel.errores) {
      diagnostico.errores.push(`${direccionDelNivel}: ${error}`);
    }
    return undefined;
  }
  const descripcion = lecturaDelNivel.valor;

  const direccionDelContenido = dependencias.cargador.resolverJuntoA(direccionDelNivel, descripcion.contenido);
  const jsonDelContenido = await dependencias.cargador.cargarJson(direccionDelContenido);
  const lecturaDelContenido = dependencias.leerContenido(jsonDelContenido);
  if (lecturaDelContenido.tipo === 'invalido') {
    diagnostico.errores.push(...lecturaDelContenido.errores);
    return undefined;
  }
  const contenido = lecturaDelContenido.valor;

  revisarEnlaces(contenido, { minijuegos: pedido.minijuegos, cinematicas: pedido.cinematicas }, diagnostico);
  if (diagnostico.errores.length > 0) return undefined;

  const direccionDelMapa = dependencias.cargador.resolverJuntoA(direccionDelNivel, descripcion.mapa);
  const jsonDelMapa = await dependencias.cargador.cargarJson(direccionDelMapa);
  const mundo = dependencias.leerMundo(jsonDelMapa, contenido.mundo.pixelesPorMetro, diagnostico);
  if (mundo === undefined || diagnostico.errores.length > 0) return undefined;

  revisarCruce(contenido, mundo, diagnostico);
  if (diagnostico.errores.length > 0) return undefined;

  const ubicacion = { direccionDelNivel, raizDeAssets: pedido.raizDeAssets, cargador: dependencias.cargador };
  const pedidoDeAssets = { descripcion, ubicacion, leerManifiesto: dependencias.leerManifiesto };
  const assets = await cargarAssetsDeNivel(pedidoDeAssets, diagnostico);
  if (diagnostico.errores.length > 0) return undefined;

  revisarAssets(contenido, assets, diagnostico);
  revisarAssetsDelMundo(mundo, assets, diagnostico);
  return { descripcion, contenido, mundo, assets };
}
