import { expect, test } from 'bun:test';
import type { Manifiesto } from '#escenario/dominio/assets/manifiesto';
import { leerConfiguracionDeAssets, leerManifiesto, redactarManifiesto } from './manifiesto-en-json.ts';

const MANIFIESTO: Manifiesto = {
  vo_hola: { tipo: 'audio', archivo: 'voz/vo_hola.mp3' },
  spr_mama: { tipo: 'imagen', archivo: 'img/spr_mama.svg', anchoEnPixeles: 110, altoEnPixeles: 170 },
  tommy_tele: {
    tipo: 'animacion',
    cuadros: ['img/tommy_tele_1.svg', 'img/tommy_tele_2.svg'],
    cuadrosPorSegundo: 4,
    anchoEnPixeles: 90,
    altoEnPixeles: 160,
  },
  intro_tele: { tipo: 'video', archivo: 'video/intro_tele.mp4' },
};

test('el manifiesto se escribe con las claves en orden alfabético y los nombres del archivo', () => {
  const texto = redactarManifiesto(MANIFIESTO);

  expect(JSON.parse(texto)).toEqual({
    intro_tele: { tipo: 'video', archivo: 'video/intro_tele.mp4' },
    spr_mama: { tipo: 'imagen', archivo: 'img/spr_mama.svg', ancho: 110, alto: 170 },
    tommy_tele: {
      tipo: 'animacion',
      cuadros: ['img/tommy_tele_1.svg', 'img/tommy_tele_2.svg'],
      fps: 4,
      ancho: 90,
      alto: 160,
    },
    vo_hola: { tipo: 'audio', archivo: 'voz/vo_hola.mp3' },
  });
  expect(Object.keys(JSON.parse(texto))).toEqual(['intro_tele', 'spr_mama', 'tommy_tele', 'vo_hola']);
  expect(texto.endsWith('}\n')).toBe(true);
});

test('lo que se escribe se vuelve a leer igual', () => {
  const texto = redactarManifiesto(MANIFIESTO);

  const lectura = leerManifiesto(JSON.parse(texto));

  expect(lectura).toEqual({ tipo: 'leido', valor: MANIFIESTO });
});

test('un manifiesto con una ruta que sale de la carpeta no se acepta', () => {
  const lectura = leerManifiesto({
    spr_mama: { tipo: 'imagen', archivo: '../../secreto.svg', ancho: 110, alto: 170 },
    remoto: { tipo: 'audio', archivo: 'https://otro-sitio.com/a.mp3' },
  });

  const mensaje = 'ruta no permitida: debe ser relativa a la carpeta de assets, sin ".." y sin ser una URL';
  expect(lectura).toEqual({
    tipo: 'invalido',
    errores: [`spr_mama.archivo: ${mensaje}`, `remoto.archivo: ${mensaje}`],
  });
});

test('un manifiesto con una imagen PNG o WebP no se acepta', () => {
  const lectura = leerManifiesto({
    fondo: { tipo: 'imagen', archivo: 'img/fondo.png', ancho: 10, alto: 10 },
    tele: { tipo: 'animacion', cuadros: ['img/tele_1.svg', 'img/tele_2.webp'], fps: 4, ancho: 10, alto: 10 },
  });

  const mensaje = 'el motor solo acepta imágenes SVG; conviértela a .svg';
  expect(lectura).toEqual({
    tipo: 'invalido',
    errores: [`fondo.archivo: ${mensaje}`, `tele.cuadros[1]: ${mensaje}`],
  });
});

test('un manifiesto con una imagen que no termina en .svg no se acepta, aunque la ruta lleve parámetros o no tenga extensión', () => {
  const lectura = leerManifiesto({
    fondo: { tipo: 'imagen', archivo: 'img/fondo.png?v=2', ancho: 10, alto: 10 },
    cielo: { tipo: 'imagen', archivo: 'img/cielo', ancho: 10, alto: 10 },
  });

  const mensaje = 'el motor solo acepta imágenes SVG; conviértela a .svg';
  expect(lectura).toEqual({
    tipo: 'invalido',
    errores: [`fondo.archivo: ${mensaje}`, `cielo.archivo: ${mensaje}`],
  });
});

test('un asset de un tipo desconocido no se acepta', () => {
  const lectura = leerManifiesto({ modelo: { tipo: 'modelo3d', archivo: 'casa.glb' } });

  expect(lectura.tipo).toBe('invalido');
});

test('assets.config.json se lee como velocidades por animación', () => {
  const lectura = leerConfiguracionDeAssets({ fps: { tommy_tele: 4 } });

  expect(lectura).toEqual({ tipo: 'leido', valor: { cuadrosPorSegundo: { tommy_tele: 4 }, secuencias: {} } });
});

test('assets.config.json con una velocidad que no es un número positivo no se acepta', () => {
  const lectura = leerConfiguracionDeAssets({ fps: { tommy_tele: 0 } });

  expect(lectura).toEqual({
    tipo: 'invalido',
    errores: ['fps.tommy_tele: Demasiado pequeño: se esperaba que número fuera >0'],
  });
});

test('la configuración puede traer la secuencia de cuadros de una animación', () => {
  const lectura = leerConfiguracionDeAssets({ secuencia: { spr_pardi: [1, 1, 2] } });

  expect(lectura).toEqual({ tipo: 'leido', valor: { cuadrosPorSegundo: {}, secuencias: { spr_pardi: [1, 1, 2] } } });
});
