import { expect, test } from 'bun:test';
import { ErrorDeEscenario } from '#escenario/dominio/validacion/error-de-escenario';
import type { ConfiguracionDeAssets } from '#escenario/dominio/assets/manifiesto';
import { generarManifiesto, generarYEscribirManifiesto } from './generar-manifiesto.ts';

/** El contenido de un archivo falso: texto, o bytes. */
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
  expect(informe).toEqual({ errores: [], advertencias: [] });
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

test('un SVG sin viewBox es un error y entonces no se entrega manifiesto', async () => {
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
  });
  expect(resultado.manifiesto).toBeUndefined();
});

test('una imagen PNG o WebP es un error que pide convertirla a SVG', async () => {
  const dependencias = crearDependencias({
    'niveles/casa': { 'img/fondo.png': new Uint8Array([1, 2, 3]), 'img/Cielo.WEBP': new Uint8Array([4]) },
  });

  const resultado = await generarManifiesto('niveles/casa', dependencias);

  expect(resultado.errores).toEqual([
    'img/Cielo.WEBP: el motor solo acepta imágenes SVG; conviértela a .svg',
    'img/fondo.png: el motor solo acepta imágenes SVG; conviértela a .svg',
  ]);
  expect(resultado.manifiesto).toBeUndefined();
});

test('un SVG que enlaza archivos externos da advertencia, pero el manifiesto se entrega igual', async () => {
  const dependencias = crearDependencias({
    'niveles/casa': { 'img/cartel.svg': '<svg viewBox="0 0 10 10"><image href="foto.png"/></svg>' },
  });

  const resultado = await generarManifiesto('niveles/casa', dependencias);

  expect(resultado).toEqual({
    errores: [],
    advertencias: ['img/cartel.svg: el SVG enlaza archivos externos (foto.png); al usarse como textura no se cargan'],
    manifiesto: { cartel: { tipo: 'imagen', archivo: 'img/cartel.svg', anchoEnPixeles: 10, altoEnPixeles: 10 } },
  });
});

test('una carpeta que no existe se reporta como error', async () => {
  const dependencias = crearDependencias({});

  const resultado = await generarManifiesto('niveles/no_existe', dependencias);

  expect(resultado).toEqual({
    errores: ['no existe la carpeta niveles/no_existe'],
    advertencias: [],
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

test('las imágenes numeradas del mismo nombre quedan como una sola animación en el manifiesto', async () => {
  const dependencias = crearDependencias({
    'niveles/casa': {
      'img/tele_1.svg': svgDe(40, 30),
      'img/tele_2.svg': svgDe(40, 30),
      'img/spr_mama.svg': svgDe(110, 170),
    },
  });

  const resultado = await generarManifiesto('niveles/casa', dependencias);

  expect(Object.keys(resultado.manifiesto!).sort()).toEqual(['spr_mama', 'tele']);
  expect(resultado.manifiesto!.tele!.tipo).toBe('animacion');
});

/** Dependencias para `generarYEscribirManifiesto`: anota lo que se escribió en vez de tocar el disco. */
function crearDependenciasParaEscribir(
  archivosPorCarpeta: Parameters<typeof crearDependencias>[0],
) {
  const escrituras: { carpeta: string; ruta: string; texto: string }[] = [];
  return {
    escrituras,
    dependencias: {
      ...crearDependencias(archivosPorCarpeta),
      redactarManifiesto: (manifiesto: object) => `manifiesto con ${Object.keys(manifiesto).length} assets`,
      async escribirTexto(carpeta: string, ruta: string, texto: string): Promise<void> {
        escrituras.push({ carpeta, ruta, texto });
      },
    },
  };
}

test('sin errores, el manifiesto se escribe como assets.json en la carpeta', async () => {
  const { dependencias, escrituras } = crearDependenciasParaEscribir({
    'niveles/casa': { 'img/spr_mama.svg': svgDe(1, 1) },
  });

  const resultado = await generarYEscribirManifiesto('niveles/casa', dependencias);

  expect(resultado.errores).toEqual([]);
  expect(resultado.manifiesto).toBeDefined();
  expect(escrituras).toEqual([{ carpeta: 'niveles/casa', ruta: 'assets.json', texto: 'manifiesto con 1 assets' }]);
});

test('con errores no se escribe nada', async () => {
  const { dependencias, escrituras } = crearDependenciasParaEscribir({
    'niveles/casa': { 'img/sin_medidas.svg': '<svg xmlns="http://www.w3.org/2000/svg"></svg>' },
  });

  const resultado = await generarYEscribirManifiesto('niveles/casa', dependencias);

  expect(resultado.errores).toHaveLength(1);
  expect(resultado.manifiesto).toBeUndefined();
  expect(escrituras).toEqual([]);
});

test('si escribir falla con un ErrorDeEscenario, es un error del resultado y no hay manifiesto', async () => {
  const { dependencias } = crearDependenciasParaEscribir({ 'niveles/casa': { 'img/spr_mama.svg': svgDe(1, 1) } });
  dependencias.escribirTexto = async () => {
    throw new ErrorDeEscenario(['no se pudo escribir niveles/casa/assets.json: sin permiso']);
  };

  const resultado = await generarYEscribirManifiesto('niveles/casa', dependencias);

  expect(resultado.errores).toEqual(['no se pudo escribir niveles/casa/assets.json: sin permiso']);
  expect(resultado.manifiesto).toBeUndefined();
});
