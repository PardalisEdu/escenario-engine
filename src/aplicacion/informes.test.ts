import { expect, test } from 'bun:test';
import { redactarInformeDeAssets, redactarInformeDeValidacion } from './informes.ts';

test('un nivel sin problemas se informa en una sola línea', () => {
  const lineas = redactarInformeDeValidacion('niveles/casa/nivel.json', { errores: [], advertencias: [] });

  expect(lineas).toEqual(['✓ niveles/casa/nivel.json es válido (0 errores, 0 advertencias)']);
});

test('las advertencias van primero y no quitan que el nivel sea válido', () => {
  const lineas = redactarInformeDeValidacion('nivel.json', { errores: [], advertencias: ['rama inalcanzable'] });

  expect(lineas).toEqual(['⚠ rama inalcanzable', '✓ nivel.json es válido (0 errores, 1 advertencia)']);
});

test('con errores, cada uno va en su línea y el nivel no es válido', () => {
  const lineas = redactarInformeDeValidacion('nivel.json', {
    errores: ['falta el hablante', 'falta la secuencia'],
    advertencias: ['rama inalcanzable'],
  });

  expect(lineas).toEqual([
    '⚠ rama inalcanzable',
    '✗ falta el hablante',
    '✗ falta la secuencia',
    '✗ nivel.json no es válido (2 errores, 1 advertencia)',
  ]);
});

test('un solo error se cuenta en singular', () => {
  const lineas = redactarInformeDeValidacion('nivel.json', { errores: ['falta el hablante'], advertencias: [] });

  expect(lineas).toEqual(['✗ falta el hablante', '✗ nivel.json no es válido (1 error, 0 advertencias)']);
});

test('un manifiesto generado se informa con cuántos assets quedaron', () => {
  const lineas = redactarInformeDeAssets('niveles/casa', { errores: [], advertencias: [], cantidadDeAssets: 12, animaciones: [] });

  expect(lineas).toEqual(['✓ niveles/casa/assets.json generado (12 assets, 0 advertencias)']);
});

test('las advertencias van antes y no impiden generar', () => {
  const lineas = redactarInformeDeAssets('niveles/casa', {
    errores: [],
    advertencias: ['img/cartel.svg: enlaza archivos externos'],
    cantidadDeAssets: 1,
    animaciones: [],
  });

  expect(lineas).toEqual([
    '⚠ img/cartel.svg: enlaza archivos externos',
    '✓ niveles/casa/assets.json generado (1 asset, 1 advertencia)',
  ]);
});

test('con errores se dice que el archivo no se generó', () => {
  const lineas = redactarInformeDeAssets('niveles/casa', {
    errores: ['img/a.svg: el SVG no tiene viewBox'],
    advertencias: [],
    cantidadDeAssets: 0,
    animaciones: [],
  });

  expect(lineas).toEqual([
    '✗ img/a.svg: el SVG no tiene viewBox',
    '✗ niveles/casa/assets.json no se generó (1 error, 0 advertencias)',
  ]);
});

test('cada animación que se formó se lista con sus cuadros y su velocidad', () => {
  const lineas = redactarInformeDeAssets('niveles/casa', {
    errores: [],
    advertencias: [],
    cantidadDeAssets: 3,
    animaciones: [{ clave: 'tele', cantidadDeCuadros: 2, cuadrosPorSegundo: 2 }],
  });

  expect(lineas).toEqual([
    '• animación "tele": 2 cuadros a 2 por segundo',
    '✓ niveles/casa/assets.json generado (3 assets, 0 advertencias)',
  ]);
});
