import { expect, test } from 'bun:test';
import { ErrorDeEscenario } from '../dominio/error-de-escenario.ts';
import type { ConfiguracionDeAssets } from '../dominio/manifiesto.ts';
import { generarManifiesto } from './generar-manifiesto.ts';

/** El contenido de un archivo falso: texto, o bytes para imágenes como PNG. */
type ContenidoDeArchivo = string | Uint8Array;

/**
 * Una carpeta falsa con sus archivos en memoria, más la lectura falsa de la configuración: acepta
 * cualquier JSON que tenga la forma `{ cuadrosPorSegundo, secuencias }`.
 */
function crearDependencias(archivosPorCarpeta: Readonly<Record<string, Readonly<Record<string, ContenidoDeArchivo>>>>) {
  return {
    async listarArchivos(carpeta: string): Promise<string[]> {
      if (!Object.hasOwn(archivosPorCarpeta, carpeta)) {
        throw new ErrorDeEscenario([`no existe la carpeta ${carpeta}`]);
      }
      return Object.keys(archivosPorCarpeta[carpeta]!).sort(); // `hasOwn` acaba de comprobar que existe
    },
    async leerArchivo(carpeta: string, ruta: string): Promise<Uint8Array> {
      const contenido = archivosPorCarpeta[carpeta]![ruta]!; // las pruebas solo piden archivos que existen
      if (typeof contenido === 'string') return new TextEncoder().encode(contenido);
      return contenido;
    },
    leerConfiguracion(json: unknown) {
      const esConfiguracion = typeof json === 'object' && json !== null && 'cuadrosPorSegundo' in json;
      if (!esConfiguracion) return { tipo: 'invalido' as const, errores: ['falta cuadrosPorSegundo'] };
      return { tipo: 'leido' as const, valor: json as ConfiguracionDeAssets }; // la línea de arriba comprobó la forma
    },
  };
}

function svgDe(ancho: number, alto: number): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${ancho} ${alto}"></svg>`;
}

test('genera el manifiesto con imágenes medidas, audio y video, e ignora lo que no es un asset', async () => {
  const dependencias = crearDependencias({
    'niveles/casa': {
      'nivel.json': '{}',
      'mapa.tmj': '{}',
      'img/spr_mama.svg': svgDe(110, 170),
      'voz/vo_mama_tortillas.mp3': new Uint8Array([1, 2, 3]),
      'video/intro_tele.mp4': new Uint8Array([1, 2, 3]),
    },
  });

  const resultado = await generarManifiesto('niveles/casa', dependencias);

  const { manifiesto, ...informe } = resultado;
  expect(informe).toEqual({ errores: [], advertencias: [], cantidadDeAssets: 3, animaciones: [] });
  expect(manifiesto).toEqual({
    spr_mama: { tipo: 'imagen', archivo: 'img/spr_mama.svg', anchoEnPixeles: 110, altoEnPixeles: 170 },
    intro_tele: { tipo: 'video', archivo: 'video/intro_tele.mp4' },
    vo_mama_tortillas: { tipo: 'audio', archivo: 'voz/vo_mama_tortillas.mp3' },
  });
});

test('las imágenes numeradas salen como animación, con la velocidad de assets.config.json', async () => {
  const dependencias = crearDependencias({
    'niveles/casa': {
      'assets.config.json': '{ "cuadrosPorSegundo": { "tommy_tele": 4 }, "secuencias": {} }',
      'img/tommy_tele_1.svg': svgDe(90, 160),
      'img/tommy_tele_2.svg': svgDe(90, 160),
    },
  });

  const resultado = await generarManifiesto('niveles/casa', dependencias);

  expect(resultado.errores).toEqual([]);
  expect(resultado.manifiesto).toEqual({
    tommy_tele: {
      tipo: 'animacion',
      cuadros: ['img/tommy_tele_1.svg', 'img/tommy_tele_2.svg'],
      cuadrosPorSegundo: 4,
      anchoEnPixeles: 90,
      altoEnPixeles: 160,
    },
  });
});

test('un SVG sin viewBox es un error y entonces no se escribe el manifiesto', async () => {
  const dependencias = crearDependencias({
    'niveles/casa': {
      'img/spr_mama.svg': svgDe(110, 170),
      'img/sin_medidas.svg': '<svg xmlns="http://www.w3.org/2000/svg"></svg>',
    },
  });

  const resultado = await generarManifiesto('niveles/casa', dependencias);

  expect(resultado).toEqual({
    errores: [
      'img/sin_medidas.svg: el SVG no tiene viewBox (ni width y height); agrégale un viewBox para saber su tamaño',
    ],
    advertencias: [],
    cantidadDeAssets: 0,
    animaciones: [],
  });
  expect(resultado.manifiesto).toBeUndefined();
});

test('una imagen PNG dañada es un error', async () => {
  const dependencias = crearDependencias({ 'niveles/casa': { 'img/fondo.png': new Uint8Array([1, 2, 3]) } });

  const resultado = await generarManifiesto('niveles/casa', dependencias);

  expect(resultado.errores).toEqual([
    'img/fondo.png: no se pudo leer el tamaño de la imagen; revisa que el archivo no esté dañado',
  ]);
});

test('un SVG que enlaza archivos externos da advertencia, pero el manifiesto se escribe', async () => {
  const dependencias = crearDependencias({
    'niveles/casa': { 'img/cartel.svg': '<svg viewBox="0 0 10 10"><image href="foto.png"/></svg>' },
  });

  const resultado = await generarManifiesto('niveles/casa', dependencias);

  expect(resultado).toEqual({
    errores: [],
    advertencias: ['img/cartel.svg: el SVG enlaza archivos externos (foto.png); al usarse como textura no se cargan'],
    manifiesto: { cartel: { tipo: 'imagen', archivo: 'img/cartel.svg', anchoEnPixeles: 10, altoEnPixeles: 10 } },
    cantidadDeAssets: 1,
    animaciones: [],
  });
});

test('una carpeta que no existe se reporta como error', async () => {
  const dependencias = crearDependencias({});

  const resultado = await generarManifiesto('niveles/no_existe', dependencias);

  expect(resultado).toEqual({
    errores: ['no existe la carpeta niveles/no_existe'],
    advertencias: [],
    cantidadDeAssets: 0,
    animaciones: [],
  });
});

test('un assets.config.json que no es JSON es un error', async () => {
  const dependencias = crearDependencias({ 'niveles/casa': { 'assets.config.json': '{ fps: ' } });

  const resultado = await generarManifiesto('niveles/casa', dependencias);

  expect(resultado.errores).toHaveLength(1);
  expect(resultado.errores[0]).toStartWith('assets.config.json no es JSON válido: ');
});

test('un assets.config.json con otra forma se reporta con el nombre del archivo', async () => {
  const dependencias = crearDependencias({ 'niveles/casa': { 'assets.config.json': '{ "velocidades": {} }' } });

  const resultado = await generarManifiesto('niveles/casa', dependencias);

  expect(resultado.errores).toEqual(['assets.config.json: falta cuadrosPorSegundo']);
});

test('el resultado lista las animaciones que se formaron, para que una inesperada se note', async () => {
  const dependencias = crearDependencias({
    'niveles/casa': {
      'img/tele_1.svg': svgDe(40, 30),
      'img/tele_2.svg': svgDe(40, 30),
      'img/spr_mama.svg': svgDe(110, 170),
    },
  });

  const resultado = await generarManifiesto('niveles/casa', dependencias);

  expect(resultado.animaciones).toEqual([{ clave: 'tele', cantidadDeCuadros: 2, cuadrosPorSegundo: 8 }]);
});
