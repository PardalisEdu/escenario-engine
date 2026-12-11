import { expect, test } from 'bun:test';
import { CargadorDeMemoria } from '#escenario/adaptadores/memoria/cargador-de-memoria';
import { AJUSTES_DEL_MUNDO_POR_DEFECTO } from '#escenario/dominio/nivel/contenido';
import { validarNivel } from './validar-nivel.ts';

const DESCRIPCION = { mapa: 'mapa.tmj', contenido: 'contenido.json', assets: ['.'] };
const CONTENIDO = {
  meta: { id: 'casa', titulo: 'La casa', personajes: { mama: { idioma: 'es' as const, sprite: 'spr_mama' } } },
  secuencias: { saludo: [{ dice: 'mama', texto: '¡Hola!' }] },
};
const MAPA = {
  width: 10,
  height: 6,
  tilewidth: 100,
  tileheight: 100,
  layers: [{
    name: 'piso',
    type: 'objectgroup',
    objects: [{ polygon: [{ x: 0, y: 0 }, { x: 1000, y: 0 }, { x: 1000, y: 600 }] }],
  }],
};
const IMAGEN = { tipo: 'imagen', archivo: 'img/spr_mama.svg', ancho: 110, alto: 170 };
const ARCHIVOS = {
  'niveles/casa/nivel.json': DESCRIPCION,
  'niveles/casa/contenido.json': CONTENIDO,
  'niveles/casa/mapa.tmj': MAPA,
  'niveles/casa/assets.json': { spr_mama: IMAGEN },
};

const PEDIDO = { direccionDelNivel: 'niveles/casa/nivel.json' };

test('un nivel correcto se entrega listo, sin errores', async () => {
  const cargador = new CargadorDeMemoria(ARCHIVOS);

  const resultado = await validarNivel(PEDIDO, cargador);

  expect(resultado).toEqual({
    errores: [],
    advertencias: [],
    nivel: {
      descripcion: DESCRIPCION,
      contenido: {
        meta: CONTENIDO.meta,
        mundo: AJUSTES_DEL_MUNDO_POR_DEFECTO,
        estado: { objetivos: [], variables: [], lista: {} },
        secuencias: { saludo: [{ tipo: 'linea', hablante: 'mama', texto: '¡Hola!' }] },
        npcs: {},
        interactivos: {},
        cinematicas: {},
        comentarios: {},
      },
      mundo: {
        anchoEnMetros: 10,
        profundidadEnMetros: 6,
        pisos: [[{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 6 }]],
        telones: [],
        decorado: [],
        npcs: {},
        iniciosDelJugador: [],
        puntos: {},
        zonas: {},
      },
      assets: {
        spr_mama: {
          asset: { tipo: 'imagen', archivo: IMAGEN.archivo, anchoEnPixeles: 110, altoEnPixeles: 170 },
          carpeta: '.',
        },
      },
    },
  });
});

test('si no existe nivel.json, se reporta y no hay nivel', async () => {
  const cargador = new CargadorDeMemoria({});

  const resultado = await validarNivel(PEDIDO, cargador);

  expect(resultado).toEqual({ errores: ['no existe el archivo niveles/casa/nivel.json'], advertencias: [] });
});

test('los errores de nivel.json dicen de qué archivo son', async () => {
  const cargador = new CargadorDeMemoria({ ...ARCHIVOS, 'niveles/casa/nivel.json': { mapa: 'mapa.tmj' } });

  const resultado = await validarNivel(PEDIDO, cargador);

  expect(resultado.errores).toEqual([
    'niveles/casa/nivel.json: contenido: Entrada inválida: se esperaba texto, recibido indefinido',
  ]);
  expect(resultado.nivel).toBeUndefined();
});

test('el contenido se busca junto a nivel.json, con la ruta que nivel.json indica', async () => {
  const cargador = new CargadorDeMemoria({
    ...ARCHIVOS,
    'niveles/casa/nivel.json': { ...DESCRIPCION, contenido: 'historia.json' },
  });

  const resultado = await validarNivel(PEDIDO, cargador);

  expect(resultado.errores).toEqual(['no existe el archivo niveles/casa/historia.json']);
});

test('si el contenido no tiene la forma esperada, se reportan sus errores y no se revisa nada más', async () => {
  const cargador = new CargadorDeMemoria({
    ...ARCHIVOS,
    'niveles/casa/contenido.json': { meta: { titulo: 'La casa', personajes: {} } },
  });

  const resultado = await validarNivel(PEDIDO, cargador);

  expect(resultado).toEqual({
    errores: ['meta.id: Entrada inválida: se esperaba texto, recibido indefinido'],
    advertencias: [],
  });
});

test('un enlace roto en el contenido es un error y no se entrega el nivel', async () => {
  const contenidoConEnlaceRoto = {
    ...CONTENIDO,
    secuencias: { saludo: [{ dice: 'papa', texto: '¡Hola!' }] },
  };
  const cargador = new CargadorDeMemoria({ ...ARCHIVOS, 'niveles/casa/contenido.json': contenidoConEnlaceRoto });

  const resultado = await validarNivel(PEDIDO, cargador);

  expect(resultado.errores).toEqual(['secuencias.saludo[0]: el hablante "papa" no existe en meta.personajes']);
  expect(resultado.nivel).toBeUndefined();
});

test('los minijuegos del host se usan para revisar los pasos "juego"', async () => {
  const contenidoConMinijuego = {
    ...CONTENIDO,
    secuencias: { jugar: [{ juego: 'Fruteria' }] },
  };
  const cargador = new CargadorDeMemoria({ ...ARCHIVOS, 'niveles/casa/contenido.json': contenidoConMinijuego });

  const resultado = await validarNivel({ ...PEDIDO, minijuegos: ['Tortilleria'] }, cargador);

  expect(resultado.errores).toEqual([
    'minijuego "Fruteria" usado en secuencias.jugar[0] pero el host no lo registró en "minijuegos"',
  ]);
});

test('las advertencias no impiden entregar el nivel', async () => {
  const contenidoConOpcionSinImagen = {
    ...CONTENIDO,
    secuencias: {
      pregunta: [
        { elige: '¿Vamos?', opciones: [{ texto: 'Sí', secuencia: [] }] },
      ],
    },
  };
  const cargador = new CargadorDeMemoria({ ...ARCHIVOS, 'niveles/casa/contenido.json': contenidoConOpcionSinImagen });

  const resultado = await validarNivel(PEDIDO, cargador);

  expect(resultado.errores).toEqual([]);
  expect(resultado.advertencias).toHaveLength(1);
  expect(resultado.nivel).toBeDefined();
});

test('si a una carpeta de assets le falta su manifiesto, el error dice cómo generarlo', async () => {
  const cargador = new CargadorDeMemoria({
    'niveles/casa/nivel.json': DESCRIPCION,
    'niveles/casa/contenido.json': CONTENIDO,
    'niveles/casa/mapa.tmj': MAPA,
  });

  const resultado = await validarNivel(PEDIDO, cargador);

  expect(resultado.errores).toEqual([
    'no existe el archivo niveles/casa/assets.json; el manifiesto se genera con: escenario-engine assets <carpeta>',
  ]);
});

test('el manifiesto de cada carpeta se busca relativo a nivel.json', async () => {
  const cargador = new CargadorDeMemoria({
    ...ARCHIVOS,
    'niveles/casa/nivel.json': { ...DESCRIPCION, assets: ['.', 'comun'] },
  });

  const resultado = await validarNivel(PEDIDO, cargador);

  expect(resultado.errores).toEqual([
    'no existe el archivo niveles/casa/comun/assets.json; el manifiesto se genera con: escenario-engine assets <carpeta>',
  ]);
});

test('los errores de un manifiesto dicen de qué archivo son', async () => {
  const cargador = new CargadorDeMemoria({
    ...ARCHIVOS,
    'niveles/casa/assets.json': { spr_mama: { ...IMAGEN, archivo: '../mama.svg' } },
  });

  const resultado = await validarNivel(PEDIDO, cargador);

  expect(resultado.errores).toEqual([
    'niveles/casa/assets.json: spr_mama.archivo: ruta no permitida: debe ser relativa a la carpeta de assets, sin ".." y sin ser una URL',
  ]);
});

test('una imagen que el contenido nombra y no está en los assets es un error', async () => {
  const cargador = new CargadorDeMemoria({ ...ARCHIVOS, 'niveles/casa/assets.json': {} });

  const resultado = await validarNivel(PEDIDO, cargador);

  expect(resultado.errores).toEqual([
    'meta.personajes.mama.sprite: no existe la imagen "spr_mama" en los assets del nivel',
  ]);
  expect(resultado.nivel).toBeUndefined();
});

test('una voz que falta es una advertencia y el nivel se entrega', async () => {
  const contenidoConVoz = {
    ...CONTENIDO,
    secuencias: { saludo: [{ dice: 'mama', texto: '¡Hola!', audio: 'vo_mama_hola' }] },
  };
  const cargador = new CargadorDeMemoria({ ...ARCHIVOS, 'niveles/casa/contenido.json': contenidoConVoz });

  const resultado = await validarNivel(PEDIDO, cargador);

  expect(resultado.errores).toEqual([]);
  expect(resultado.advertencias).toEqual([
    'secuencias.saludo[0].audio: no existe la voz "vo_mama_hola"; se usará el proveedor de voz si está configurado',
  ]);
  expect(resultado.nivel).toBeDefined();
});

test('si no existe el mapa que nivel.json indica, se reporta', async () => {
  const cargador = new CargadorDeMemoria({
    'niveles/casa/nivel.json': DESCRIPCION,
    'niveles/casa/contenido.json': CONTENIDO,
  });

  const resultado = await validarNivel(PEDIDO, cargador);

  expect(resultado.errores).toEqual(['no existe el archivo niveles/casa/mapa.tmj']);
});

test('si el mapa no se puede leer, se reportan sus errores y no hay nivel', async () => {
  const cargador = new CargadorDeMemoria({ ...ARCHIVOS, 'niveles/casa/mapa.tmj': {} });

  const resultado = await validarNivel(PEDIDO, cargador);

  expect(resultado).toEqual({
    errores: ['mapa: el archivo no es un mapa de Tiled en formato JSON: le falta la lista "layers"; en Tiled, guárdalo con «Guardar como» y el formato .tmj'],
    advertencias: [],
  });
});

test('el mapa se cruza con el contenido', async () => {
  const cargador = new CargadorDeMemoria({ ...ARCHIVOS, 'niveles/casa/mapa.tmj': { ...MAPA, layers: [] } });

  const resultado = await validarNivel(PEDIDO, cargador);

  expect(resultado.errores).toEqual(['mapa: la capa "piso" necesita al menos un polígono por donde caminar']);
});

test('las imágenes que el mapa nombra también deben estar en los assets', async () => {
  const suelo = { name: 'suelo', type: 'imagelayer', properties: [{ name: 'asset', value: 'suelo_casa' }] };
  const mapa = { ...MAPA, layers: [...MAPA.layers, suelo] };
  const cargador = new CargadorDeMemoria({ ...ARCHIVOS, 'niveles/casa/mapa.tmj': mapa });

  const resultado = await validarNivel(PEDIDO, cargador);

  expect(resultado.errores).toEqual([
    'mapa: la capa "suelo": no existe la imagen "suelo_casa" en los assets del nivel',
  ]);
});
