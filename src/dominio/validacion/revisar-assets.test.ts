import { expect, test } from 'bun:test';
import type { AssetsDeNivel } from '#escenario/dominio/assets/assets-de-nivel';
import { AJUSTES_DEL_MUNDO_POR_DEFECTO } from '#escenario/dominio/nivel/contenido';
import type { Contenido } from '#escenario/dominio/nivel/contenido';
import { crearDiagnostico } from './diagnostico.ts';
import type { Diagnostico } from './diagnostico.ts';
import type { Paso } from '#escenario/dominio/escenas/paso';
import { revisarAssets } from './revisar-assets.ts';

const ASSETS: AssetsDeNivel = {
  spr_tortu: {
    carpeta: '.',
    asset: { tipo: 'imagen', archivo: 'img/spr_tortu.svg', anchoEnPixeles: 110, altoEnPixeles: 170 },
  },
  img_rosa: {
    carpeta: '.',
    asset: { tipo: 'animacion', cuadros: ['a_1.svg', 'a_2.svg'], cuadrosPorSegundo: 8, anchoEnPixeles: 50, altoEnPixeles: 50 },
  },
  vo_hola: { carpeta: '.', asset: { tipo: 'audio', archivo: 'voz/vo_hola.mp3' } },
};

/** Revisa un contenido cuyo único diálogo son esos pasos, contra los assets de arriba. */
function revisarPasos(pasos: Paso[]): Diagnostico {
  const contenido: Contenido = {
    meta: { id: 'barrio', titulo: 'El barrio', personajes: { tortu: { idioma: 'es', sprite: 'spr_tortu' } } },
    mundo: AJUSTES_DEL_MUNDO_POR_DEFECTO,
    estado: { objetivos: [], variables: [], lista: {} },
    secuencias: { prueba: pasos },
    npcs: {},
    interactivos: {},
    cinematicas: {},
    comentarios: {},
  };
  const diagnostico = crearDiagnostico();
  revisarAssets(contenido, ASSETS, diagnostico);
  return diagnostico;
}

test('un contenido cuyos assets existen no tiene errores ni advertencias', () => {
  const diagnostico = revisarPasos([
    { tipo: 'linea', hablante: 'tortu', texto: '¡Hola!', audio: 'vo_hola' },
    {
      tipo: 'elige',
      pregunta: '¿Cuál?',
      opciones: [{ imagen: 'img_rosa', audio: 'vo_hola', alElegir: { tipo: 'pasos', pasos: [] } }],
    },
  ]);

  expect(diagnostico).toEqual({ errores: [], advertencias: [] });
});

test('el sprite de un personaje que no existe es un error', () => {
  const contenido: Contenido = {
    meta: { id: 'barrio', titulo: 'El barrio', personajes: { tommy: { idioma: 'en', sprite: 'spr_tommy' } } },
    mundo: AJUSTES_DEL_MUNDO_POR_DEFECTO,
    estado: { objetivos: [], variables: [], lista: {} },
    secuencias: {},
    npcs: {},
    interactivos: {},
    cinematicas: {},
    comentarios: {},
  };
  const diagnostico = crearDiagnostico();

  revisarAssets(contenido, ASSETS, diagnostico);

  expect(diagnostico.errores).toEqual([
    'meta.personajes.tommy.sprite: no existe la imagen "spr_tommy" en los assets del nivel',
  ]);
});

test('una voz que no existe es solo una advertencia: se usará el proveedor de voz si está configurado', () => {
  const diagnostico = revisarPasos([{ tipo: 'linea', hablante: 'tortu', texto: '¡Adiós!', audio: 'vo_adios' }]);

  expect(diagnostico.errores).toEqual([]);
  expect(diagnostico.advertencias).toEqual([
    'secuencias.prueba[0].audio: no existe la voz "vo_adios"; se usará el proveedor de voz si está configurado',
  ]);
});

test('una línea sin audio no se revisa', () => {
  const diagnostico = revisarPasos([{ tipo: 'linea', hablante: 'tortu', texto: '¡Hola!' }]);

  expect(diagnostico).toEqual({ errores: [], advertencias: [] });
});

test('la imagen de una opción que no existe es un error; su voz, una advertencia', () => {
  const diagnostico = revisarPasos([
    {
      tipo: 'elige',
      pregunta: '¿Cuál?',
      opciones: [{ imagen: 'img_azul', audio: 'vo_azul', alElegir: { tipo: 'pasos', pasos: [] } }],
    },
  ]);

  expect(diagnostico.errores).toEqual([
    'secuencias.prueba[0].opciones[0].imagen: no existe la imagen "img_azul" en los assets del nivel',
  ]);
  expect(diagnostico.advertencias).toEqual([
    'secuencias.prueba[0].opciones[0].audio: no existe la voz "vo_azul"; se usará el proveedor de voz si está configurado',
  ]);
});

test('usar un asset de otro tipo es un error', () => {
  const diagnostico = revisarPasos([
    { tipo: 'linea', hablante: 'tortu', texto: '¡Hola!', audio: 'spr_tortu' },
    {
      tipo: 'elige',
      pregunta: '¿Cuál?',
      opciones: [{ imagen: 'vo_hola', alElegir: { tipo: 'pasos', pasos: [] } }],
    },
  ]);

  expect(diagnostico.errores).toEqual([
    'secuencias.prueba[0].audio: "spr_tortu" es un asset de tipo imagen, y aquí va un audio',
    'secuencias.prueba[1].opciones[0].imagen: "vo_hola" es un asset de tipo audio, y aquí va una imagen',
  ]);
});

test('se revisan también los pasos de adentro de una opción', () => {
  const diagnostico = revisarPasos([
    {
      tipo: 'elige',
      pregunta: '¿Cuál?',
      opciones: [
        {
          imagen: 'img_rosa',
          alElegir: { tipo: 'pasos', pasos: [{ tipo: 'linea', hablante: 'tortu', texto: '¡Sí!', audio: 'vo_si' }] },
        },
      ],
    },
  ]);

  expect(diagnostico.advertencias).toEqual([
    'secuencias.prueba[0].opciones[0].secuencia[0].audio: no existe la voz "vo_si"; se usará el proveedor de voz si está configurado',
  ]);
});

test('una música que no existe es solo una advertencia; una clave de otro tipo, un error', () => {
  const contenidoBase: Contenido = {
    meta: { id: 'barrio', titulo: 'El barrio', personajes: {} },
    mundo: AJUSTES_DEL_MUNDO_POR_DEFECTO,
    estado: { objetivos: [], variables: [], lista: {} },
    secuencias: {},
    npcs: {},
    interactivos: {},
    cinematicas: {},
    comentarios: {},
  };
  const conMusicaQueFalta: Contenido = {
    ...contenidoBase,
    mundo: { ...AJUSTES_DEL_MUNDO_POR_DEFECTO, sonidos: { musica: 'mus_barrio' } },
  };
  const conUnaImagenComoMusica: Contenido = {
    ...contenidoBase,
    mundo: { ...AJUSTES_DEL_MUNDO_POR_DEFECTO, sonidos: { musica: 'spr_tortu' } },
  };
  const diagnosticoDeLaQueFalta = crearDiagnostico();
  const diagnosticoDeLaImagen = crearDiagnostico();

  revisarAssets(conMusicaQueFalta, ASSETS, diagnosticoDeLaQueFalta);
  revisarAssets(conUnaImagenComoMusica, ASSETS, diagnosticoDeLaImagen);

  expect(diagnosticoDeLaQueFalta).toEqual({
    errores: [],
    advertencias: ['mundo.sonidos.musica: no existe el audio "mus_barrio"; el nivel se jugará sin música'],
  });
  expect(diagnosticoDeLaImagen.errores).toEqual([
    'mundo.sonidos.musica: "spr_tortu" es un asset de tipo imagen, y aquí va un audio',
  ]);
});

test('en los pasos de escena, la animación y el video deben existir; un sonido que falta solo se advierte', () => {
  const diagnostico = revisarPasos([
    { tipo: 'anima', personaje: 'tortu', clave: 'img_rosa', repite: true },
    { tipo: 'anima', personaje: 'tortu', clave: 'tortu_baila', repite: true },
    { tipo: 'sonido', clave: 'vo_hola' },
    { tipo: 'sonido', clave: 'puerta_abre' },
    { tipo: 'musica', clave: 'mus_barrio' },
    { tipo: 'video', clavePorIdioma: { es: 'intro_es', en: 'intro_en' } },
    { tipo: 'video', clavePorIdioma: { es: 'vo_hola', en: 'vo_hola' } },
    { tipo: 'efecto', nombre: 'destello', sonido: 'sfx_foto' },
  ]);

  expect(diagnostico.errores).toEqual([
    'secuencias.prueba[1].con: no existe la imagen "tortu_baila" en los assets del nivel',
    'secuencias.prueba[5].video: no existe el video "intro_es" en los assets del nivel',
    'secuencias.prueba[5].video: no existe el video "intro_en" en los assets del nivel',
    'secuencias.prueba[6].video: "vo_hola" es un asset de tipo audio, y aquí va un video',
  ]);
  expect(diagnostico.advertencias).toEqual([
    'secuencias.prueba[3].sonido: no existe el audio "puerta_abre"; no sonará',
    'secuencias.prueba[4].musica: no existe el audio "mus_barrio"; no sonará',
    'secuencias.prueba[7].sonido: no existe el audio "sfx_foto"; no sonará',
  ]);
});

test('animar con una imagen fija sin "repite" se advierte: no se alcanzaría a ver', () => {
  // "spr_tortu" es una imagen fija; "img_rosa" es una animación, que sí dura.
  const diagnostico = revisarPasos([
    { tipo: 'anima', personaje: 'tortu', clave: 'spr_tortu', repite: false },
    { tipo: 'anima', personaje: 'tortu', clave: 'spr_tortu', repite: true },
    { tipo: 'anima', personaje: 'tortu', clave: 'img_rosa', repite: false },
  ]);

  expect(diagnostico.errores).toEqual([]);
  expect(diagnostico.advertencias).toEqual([
    'secuencias.prueba[0]: "spr_tortu" es una imagen fija y el paso no lleva "repite": no se alcanzará a ver; ' +
      'agrega "repite": true para dejar al personaje con ese dibujo',
  ]);
});

test('la pose de quien habla y las reacciones de quienes escuchan deben ser imágenes del nivel', () => {
  const diagnostico = revisarPasos([
    { tipo: 'linea', hablante: 'tortu', texto: '¡Ay!', pose: 'img_rosa', reacciones: { tortu: 'spr_tortu' } },
    { tipo: 'linea', hablante: 'tortu', texto: '¡Ay!', pose: 'tortu_sorpresa', reacciones: { tortu: 'vo_hola' } },
  ]);

  expect(diagnostico.errores).toEqual([
    'secuencias.prueba[1].con: no existe la imagen "tortu_sorpresa" en los assets del nivel',
    'secuencias.prueba[1].reacciona.tortu: "vo_hola" es un asset de tipo audio, y aquí va una imagen',
  ]);
});
