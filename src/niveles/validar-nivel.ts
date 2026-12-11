// Caso de uso: validar un nivel antes de jugarlo. Lo usan la línea de comandos y la carga del juego.
//
// La validación va por fases y se detiene en la primera que encuentra errores:
//   1. nivel.json existe y tiene la forma esperada
//   2. el contenido existe y tiene la forma esperada (tipos, campos obligatorios, claves conocidas)
//   3. enlaces: todo lo que el contenido nombra existe (secuencias, hablantes, variables, minijuegos)
//   4. mapa: existe, se puede leer y coincide con el contenido (NPCs, puntos, zonas, salida, inicio del jugador)
//   5. assets: cada carpeta de assets tiene su manifiesto, y existe cada imagen y voz que se nombra

import { leerContenido, leerDescripcionDeNivel } from '../adaptadores/json/nivel-en-json.ts';
import { leerMundo } from '../adaptadores/tiled/mundo-de-tiled.ts';
import { crearDiagnostico } from '../dominio/validacion/diagnostico.ts';
import type { Diagnostico } from '../dominio/validacion/diagnostico.ts';
import { ErrorDeEscenario } from '../dominio/validacion/error-de-escenario.ts';
import type { Nivel, ResultadoDeValidacion } from '../dominio/nivel/nivel.ts';
import { revisarAssetsDelMundo } from '../dominio/validacion/revisar-assets-del-mundo.ts';
import { revisarAssets } from '../dominio/validacion/revisar-assets.ts';
import { revisarCruce } from '../dominio/validacion/revisar-cruce.ts';
import { revisarEnlaces } from '../dominio/validacion/revisar-enlaces.ts';
import type { Cargador } from '../puertos/cargador.ts';
import { cargarAssetsDeNivel } from './cargar-assets-de-nivel.ts';

interface PedidoDeValidacion {
  /** Dirección del `nivel.json`: una URL en el navegador, una ruta en la línea de comandos. */
  readonly direccionDelNivel: string;
  /** Nombres de los minijuegos que registró el host. `undefined` = no se sabe, así que no se revisan. */
  readonly minijuegos?: readonly string[];
  /** Nombres de las cinemáticas en código que registró el host. `undefined` = no se sabe, así que no se revisan. */
  readonly cinematicas?: readonly string[];
  /** Carpeta o CDN donde están los assets. `undefined` = junto a cada `nivel.json`. */
  readonly raizDeAssets?: string;
}

/** Lee los archivos del nivel y comprueba que su contenido, su mapa y sus assets concuerdan. */
export async function validarNivel(pedido: PedidoDeValidacion, cargador: Cargador): Promise<ResultadoDeValidacion> {
  const diagnostico = crearDiagnostico();
  let nivel: Nivel | undefined;

  try {
    nivel = await leerYRevisar(pedido, cargador, diagnostico);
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
  cargador: Cargador,
  diagnostico: Diagnostico,
): Promise<Nivel | undefined> {
  const direccionDelNivel = pedido.direccionDelNivel;

  const jsonDelNivel = await cargador.cargarJson(direccionDelNivel);
  const lecturaDelNivel = leerDescripcionDeNivel(jsonDelNivel);
  if (lecturaDelNivel.tipo === 'invalido') {
    for (const error of lecturaDelNivel.errores) {
      diagnostico.errores.push(`${direccionDelNivel}: ${error}`);
    }
    return undefined;
  }
  const descripcion = lecturaDelNivel.valor;

  const direccionDelContenido = cargador.resolverJuntoA(direccionDelNivel, descripcion.contenido);
  const jsonDelContenido = await cargador.cargarJson(direccionDelContenido);
  const lecturaDelContenido = leerContenido(jsonDelContenido);
  if (lecturaDelContenido.tipo === 'invalido') {
    diagnostico.errores.push(...lecturaDelContenido.errores);
    return undefined;
  }
  const contenido = lecturaDelContenido.valor;

  revisarEnlaces(contenido, { minijuegos: pedido.minijuegos, cinematicas: pedido.cinematicas }, diagnostico);
  if (diagnostico.errores.length > 0) return undefined;

  const direccionDelMapa = cargador.resolverJuntoA(direccionDelNivel, descripcion.mapa);
  const jsonDelMapa = await cargador.cargarJson(direccionDelMapa);
  const mundo = leerMundo(jsonDelMapa, contenido.mundo.pixelesPorMetro, diagnostico);
  if (mundo === undefined || diagnostico.errores.length > 0) return undefined;

  revisarCruce(contenido, mundo, diagnostico);
  if (diagnostico.errores.length > 0) return undefined;

  const ubicacion = { direccionDelNivel, raizDeAssets: pedido.raizDeAssets, cargador };
  const assets = await cargarAssetsDeNivel(descripcion.assets, ubicacion, diagnostico);
  if (diagnostico.errores.length > 0) return undefined;

  revisarAssets(contenido, assets, diagnostico);
  revisarAssetsDelMundo(mundo, assets, diagnostico);
  return { descripcion, contenido, mundo, assets };
}
