// Los informes de texto que la línea de comandos muestra: después de validar un nivel y después de generar
// un manifiesto de assets. Cada uno devuelve las líneas de texto; quien llama decide dónde imprimirlas.

import { NOMBRE_DEL_MANIFIESTO } from '#escenario/dominio/assets/manifiesto';
import type { Manifiesto } from '#escenario/dominio/assets/manifiesto';
import type { ResultadoDeGenerar } from './generar-manifiesto.ts';
import type { ResultadoDeValidacion } from '#escenario/dominio/nivel/nivel';

/**
 * Escribe una cantidad con su sustantivo en singular o plural, como se dice en español.
 * Ejemplos: `contarConPlural(1, 'error', 'errores')` → `'1 error'`;
 * `contarConPlural(0, 'error', 'errores')` → `'0 errores'`.
 */
function contarConPlural(cantidad: number, singular: string, plural: string): string {
  if (cantidad === 1) return `1 ${singular}`;
  return `${cantidad} ${plural}`;
}

// Informe de validación. Ejemplo:
//   ⚠ npcs.tortu.dialogo[1]: rama inalcanzable, hay una rama sin "cuando" antes; ...
//   ✗ secuencia "aun_no_item" usada en npcs.tortu.alVolver.siNo pero no existe en "secuencias"
//   ✗ niveles/barrio/nivel.json no es válido (1 error, 1 advertencia)

export function redactarInformeDeValidacion(direccionDelNivel: string, resultado: ResultadoDeValidacion): string[] {
  const lineas: string[] = [];

  for (const advertencia of resultado.advertencias) {
    lineas.push(`⚠ ${advertencia}`);
  }
  for (const error of resultado.errores) {
    lineas.push(`✗ ${error}`);
  }

  const cuantosErrores = contarConPlural(resultado.errores.length, 'error', 'errores');
  const cuantasAdvertencias = contarConPlural(resultado.advertencias.length, 'advertencia', 'advertencias');
  const resumen = `(${cuantosErrores}, ${cuantasAdvertencias})`;

  if (resultado.errores.length > 0) {
    lineas.push(`✗ ${direccionDelNivel} no es válido ${resumen}`);
  } else {
    lineas.push(`✓ ${direccionDelNivel} es válido ${resumen}`);
  }
  return lineas;
}

// Informe de assets. Ejemplo:
//   ⚠ img/cartel.svg: el SVG enlaza archivos externos (foto.png); al usarse como textura no se cargan
//   • animación "tele": 2 cuadros a 2 por segundo
//   ✓ niveles/casa/assets.json generado (12 assets, 1 advertencia)
//
// Las animaciones se listan una por una: se forman solas con las imágenes numeradas, y así una
// que nadie quiso (dos imágenes distintas llamadas `adorno_1` y `adorno_2`) se nota al momento.

export function redactarInformeDeAssets(carpeta: string, resultado: ResultadoDeGenerar): string[] {
  const lineas: string[] = [];

  for (const advertencia of resultado.advertencias) {
    lineas.push(`⚠ ${advertencia}`);
  }
  for (const error of resultado.errores) {
    lineas.push(`✗ ${error}`);
  }

  // Sin manifiesto (hubo errores) no hay animaciones que listar.
  if (resultado.manifiesto !== undefined) {
    lineas.push(...describirAnimaciones(resultado.manifiesto));
  }

  const archivo = `${carpeta}/${NOMBRE_DEL_MANIFIESTO}`;
  const cuantasAdvertencias = contarConPlural(resultado.advertencias.length, 'advertencia', 'advertencias');

  if (resultado.errores.length > 0) {
    const cuantosErrores = contarConPlural(resultado.errores.length, 'error', 'errores');
    lineas.push(`✗ ${archivo} no se generó (${cuantosErrores}, ${cuantasAdvertencias})`);
  } else {
    const cantidadDeAssets = resultado.manifiesto === undefined ? 0 : Object.keys(resultado.manifiesto).length;
    const cuantosAssets = contarConPlural(cantidadDeAssets, 'asset', 'assets');
    lineas.push(`✓ ${archivo} generado (${cuantosAssets}, ${cuantasAdvertencias})`);
  }
  return lineas;
}

/** Una línea por animación del manifiesto, en orden alfabético. */
function describirAnimaciones(manifiesto: Manifiesto): string[] {
  const lineas: string[] = [];
  for (const clave of Object.keys(manifiesto).sort()) {
    const asset = manifiesto[clave]!; // `clave` viene de `Object.keys`, así que existe
    if (asset.tipo !== 'animacion') continue;
    const cuantosCuadros = contarConPlural(asset.cuadros.length, 'cuadro', 'cuadros');
    lineas.push(`• animación "${clave}": ${cuantosCuadros} a ${asset.cuadrosPorSegundo} por segundo`);
  }
  return lineas;
}
