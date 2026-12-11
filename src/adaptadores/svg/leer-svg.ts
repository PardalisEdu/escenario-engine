// Lee una sola vez el XML de cada dibujo al generar el manifiesto desde la CLI.

import { DOMParser, ParseError, onErrorStopParsing } from '@xmldom/xmldom';
import type { Element } from '@xmldom/xmldom';
import type { Medidas } from '#escenario/dominio/assets/manifiesto';

const ESPACIO_XLINK = 'http://www.w3.org/1999/xlink';
// En viewBox se admiten listas como "0 0 90 160" y "0,0,90,160".
const SEPARADOR = /[\s,]+/;
// width y height aceptan longitudes en píxeles, por ejemplo "110" o "90.5px".
const PIXELES = /^([\d.]+)\s*(?:px)?$/i;

/** Devuelve las medidas y los enlaces de un SVG, o undefined si el archivo no se puede leer como dibujo. */
export function leerSvg(texto: string): { medidas?: Medidas; enlaces: string[] } | undefined {
  const lector = new DOMParser({ xmlns: { xlink: ESPACIO_XLINK }, onError: onErrorStopParsing });
  try {
    const dibujo = lector.parseFromString(texto, 'image/svg+xml');
    const raiz = dibujo.documentElement;
    if (raiz?.localName !== 'svg') return undefined;

    // Solo interesan archivos enlazados por atributos, no referencias internas ni datos incrustados.
    const enlaces: string[] = [];
    for (const elemento of Array.from(dibujo.getElementsByTagName('*'))) {
      for (const enlace of [elemento.getAttribute('href'), elemento.getAttributeNS(ESPACIO_XLINK, 'href')]) {
        const destino = enlace?.trim();
        if (destino && !destino.startsWith('#') && !destino.startsWith('data:')) enlaces.push(destino);
      }
    }
    return { medidas: medir(raiz), enlaces };
  } catch (error) {
    if (error instanceof ParseError) return undefined;
    throw error;
  }
}

function medir(raiz: Element): Medidas | undefined {
  const numeros = raiz.getAttribute('viewBox')?.trim().split(SEPARADOR);
  if (numeros?.length === 4) {
    const medidas = crearMedidas(Number(numeros[2]), Number(numeros[3]));
    if (medidas !== undefined) return medidas;
  }
  const ancho = PIXELES.exec(raiz.getAttribute('width')?.trim() ?? '');
  const alto = PIXELES.exec(raiz.getAttribute('height')?.trim() ?? '');
  return crearMedidas(Number(ancho?.[1]), Number(alto?.[1]));
}

function crearMedidas(anchoEnPixeles: number, altoEnPixeles: number): Medidas | undefined {
  if (!Number.isFinite(anchoEnPixeles) || !Number.isFinite(altoEnPixeles)) return undefined;
  if (anchoEnPixeles <= 0 || altoEnPixeles <= 0) return undefined;
  return { anchoEnPixeles, altoEnPixeles };
}
