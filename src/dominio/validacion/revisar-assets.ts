// Cruza el contenido de un nivel con sus assets: revisa que exista cada imagen y cada voz que se nombra.
//
// - Una imagen que falta es un error: el nivel no puede dibujarse.
// - Una voz que falta es una advertencia: el motor usa voz sintetizada (nada requiere leer).
// - Una clave que existe pero es de otro tipo (una imagen donde va un audio) es un error.

import type { AssetsDeNivel } from '#escenario/dominio/assets/assets-de-nivel';
import type { Contenido } from '#escenario/dominio/nivel/contenido';
import type { Diagnostico } from './diagnostico.ts';
import type { Asset } from '#escenario/dominio/assets/manifiesto';
import type { Paso, PasoDeAnimacion, PasoDeLinea } from '#escenario/dominio/escenas/paso';
import { recorrerPasos } from '#escenario/dominio/escenas/recorrer-pasos';

/** Lo que comparten las revisiones de este archivo. */
interface RevisionDeAssets {
  readonly assets: AssetsDeNivel;
  readonly diagnostico: Diagnostico;
}

export function revisarAssets(contenido: Contenido, assets: AssetsDeNivel, diagnostico: Diagnostico): void {
  const revision: RevisionDeAssets = { assets, diagnostico };

  for (const id of Object.keys(contenido.meta.personajes)) {
    const personaje = contenido.meta.personajes[id]!; // `id` viene de `Object.keys`, así que existe
    revisarImagen(personaje.sprite, `meta.personajes.${id}.sprite`, revision);
  }

  revisarMusica(contenido.mundo.sonidos.musica, revision);

  recorrerPasos(contenido, {
    alVerPaso(paso, ruta) {
      revisarAssetsDePaso(paso, ruta, revision);
    },
    alVerSecuenciaPorNombre() {
      // Una secuencia por nombre no nombra assets: sus pasos ya se recorren en `secuencias`.
    },
  });
}

function revisarAssetsDePaso(paso: Paso, ruta: string, revision: RevisionDeAssets): void {
  switch (paso.tipo) {
    case 'linea':
      revisarVoz(paso.audio, `${ruta}.audio`, revision);
      revisarPosesDeLinea(paso, ruta, revision);
      break;

    case 'elige':
      for (let i = 0; i < paso.opciones.length; i++) {
        const opcion = paso.opciones[i]!; // `i` es menor que el largo de la lista
        if (opcion.imagen !== undefined) {
          revisarImagen(opcion.imagen, `${ruta}.opciones[${i}].imagen`, revision);
        }
        revisarVoz(opcion.audio, `${ruta}.opciones[${i}].audio`, revision);
      }
      break;

    case 'anima':
      revisarImagen(paso.clave, `${ruta}.con`, revision);
      revisarQueLaAnimacionSeVea(paso, ruta, revision);
      break;

    case 'musica':
      revisarSonido(paso.clave, `${ruta}.musica`, revision);
      break;

    case 'sonido':
      revisarSonido(paso.clave, `${ruta}.sonido`, revision);
      break;

    case 'efecto':
      if (paso.sonido !== undefined) {
        revisarSonido(paso.sonido, `${ruta}.sonido`, revision);
      }
      break;

    case 'video':
      revisarVideo(paso.clavePorIdioma.es, `${ruta}.video`, revision);
      // Un video sin voces usa la misma clave en los dos idiomas: no hace falta revisarla dos veces.
      if (paso.clavePorIdioma.en !== paso.clavePorIdioma.es) {
        revisarVideo(paso.clavePorIdioma.en, `${ruta}.video`, revision);
      }
      break;

    case 'pon':
    case 'juego':
    case 'camina':
    case 'secuencia':
    case 'condicional':
    case 'juntos':
    case 'espera':
    case 'camara':
    case 'mira':
    case 'aparece':
    case 'desaparece':
    case 'fundido':
    case 'sale':
    case 'acompana':
      break; // estos pasos no nombran assets
  }
}

/** El dibujo que toma quien habla (`con`) y el de quienes escuchan (`reacciona`) deben ser imágenes del nivel. */
function revisarPosesDeLinea(paso: PasoDeLinea, ruta: string, revision: RevisionDeAssets): void {
  if (paso.pose !== undefined) {
    revisarImagen(paso.pose, `${ruta}.con`, revision);
  }
  const reacciones = paso.reacciones ?? {};
  for (const personaje of Object.keys(reacciones)) {
    revisarImagen(reacciones[personaje]!, `${ruta}.reacciona.${personaje}`, revision); // viene de `Object.keys`
  }
}

/**
 * Sin `repite`, el personaje vuelve a su dibujo normal en cuanto la animación termina.
 * Una imagen fija «termina» al instante, así que no se alcanzaría a ver.
 */
function revisarQueLaAnimacionSeVea(paso: PasoDeAnimacion, ruta: string, revision: RevisionDeAssets): void {
  const asset = buscarAsset(paso.clave, revision.assets);
  if (asset !== undefined && asset.tipo === 'imagen' && !paso.repite) {
    revision.diagnostico.advertencias.push(
      `${ruta}: "${paso.clave}" es una imagen fija y el paso no lleva "repite": no se alcanzará a ver; ` +
        'agrega "repite": true para dejar al personaje con ese dibujo',
    );
  }
}

/** Un sonido o una música que falta no impide jugar: solo no suena. */
function revisarSonido(clave: string, ruta: string, revision: RevisionDeAssets): void {
  const asset = buscarAsset(clave, revision.assets);
  if (asset === undefined) {
    revision.diagnostico.advertencias.push(`${ruta}: no existe el audio "${clave}"; no sonará`);
    return;
  }
  if (asset.tipo !== 'audio') {
    revision.diagnostico.errores.push(`${ruta}: "${clave}" es un asset de tipo ${asset.tipo}, y aquí va un audio`);
  }
}

/** Un video que falta es un error: la cinemática quedaría con un hueco. */
function revisarVideo(clave: string, ruta: string, revision: RevisionDeAssets): void {
  const asset = buscarAsset(clave, revision.assets);
  if (asset === undefined) {
    revision.diagnostico.errores.push(`${ruta}: no existe el video "${clave}" en los assets del nivel`);
    return;
  }
  if (asset.tipo !== 'video') {
    revision.diagnostico.errores.push(`${ruta}: "${clave}" es un asset de tipo ${asset.tipo}, y aquí va un video`);
  }
}

/**
 * Por qué una clave no sirve como imagen, o `undefined` si sí sirve.
 * Una imagen puede ser fija o una animación.
 */
export function problemaDeImagen(clave: string, assets: AssetsDeNivel): string | undefined {
  const asset = buscarAsset(clave, assets);
  if (asset === undefined) {
    return `no existe la imagen "${clave}" en los assets del nivel`;
  }
  if (asset.tipo !== 'imagen' && asset.tipo !== 'animacion') {
    return `"${clave}" es un asset de tipo ${asset.tipo}, y aquí va una imagen`;
  }
  return undefined;
}

function revisarImagen(clave: string, ruta: string, revision: RevisionDeAssets): void {
  const problema = problemaDeImagen(clave, revision.assets);
  if (problema !== undefined) {
    revision.diagnostico.errores.push(`${ruta}: ${problema}`);
  }
}

/** Una voz ausente (`undefined`) no se revisa: la línea se dirá con voz sintetizada. */
function revisarVoz(clave: string | undefined, ruta: string, revision: RevisionDeAssets): void {
  if (clave === undefined) return;

  const asset = buscarAsset(clave, revision.assets);
  if (asset === undefined) {
    revision.diagnostico.advertencias.push(`${ruta}: no existe la voz "${clave}"; se usará el proveedor de voz si está configurado`);
    return;
  }
  if (asset.tipo !== 'audio') {
    revision.diagnostico.errores.push(`${ruta}: "${clave}" es un asset de tipo ${asset.tipo}, y aquí va un audio`);
  }
}

/** La música es como una voz: si falta, el nivel funciona igual, solo que en silencio. */
function revisarMusica(clave: string | undefined, revision: RevisionDeAssets): void {
  if (clave === undefined) return;

  const ruta = 'mundo.sonidos.musica';
  const asset = buscarAsset(clave, revision.assets);
  if (asset === undefined) {
    revision.diagnostico.advertencias.push(`${ruta}: no existe el audio "${clave}"; el nivel se jugará sin música`);
    return;
  }
  if (asset.tipo !== 'audio') {
    revision.diagnostico.errores.push(`${ruta}: "${clave}" es un asset de tipo ${asset.tipo}, y aquí va un audio`);
  }
}

function buscarAsset(clave: string, assets: AssetsDeNivel): Asset | undefined {
  if (!Object.hasOwn(assets, clave)) return undefined;
  return assets[clave]!.asset; // `hasOwn` acaba de comprobar que existe
}
