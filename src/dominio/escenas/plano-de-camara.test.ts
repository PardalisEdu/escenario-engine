import { expect, test } from 'bun:test';
import type { Plano } from '#escenario/dominio/nivel/contenido';
import {
  alejarPlano,
  girarPlano,
  mezclarEncuadres,
  perseguirEncuadre,
  redactarPlano,
  suavizarAvance,
} from './plano-de-camara.ts';
import type { Encuadre } from './plano-de-camara.ts';

const DE_LEJOS: Encuadre = {
  punto: { x: 0, y: 0 },
  ajustes: { distanciaEnMetros: 8, alturaEnMetros: 4, giroEnGrados: 0 },
};
const DE_CERCA: Encuadre = {
  punto: { x: 10, y: 2 },
  ajustes: { distanciaEnMetros: 4, alturaEnMetros: 2, giroEnGrados: 20 },
};

test('con avance 0 el encuadre es el de salida y con avance 1 es el de llegada', () => {
  expect(mezclarEncuadres(DE_LEJOS, DE_CERCA, 0)).toEqual(DE_LEJOS);
  expect(mezclarEncuadres(DE_LEJOS, DE_CERCA, 1)).toEqual(DE_CERCA);
});

test('a medio camino, cada medida queda a la mitad', () => {
  expect(mezclarEncuadres(DE_LEJOS, DE_CERCA, 0.5)).toEqual({
    punto: { x: 5, y: 1 },
    ajustes: { distanciaEnMetros: 6, alturaEnMetros: 3, giroEnGrados: 10 },
  });
});

test('el avance suavizado empieza en 0, termina en 1 y pasa por la mitad a medio camino', () => {
  expect(suavizarAvance(0)).toBe(0);
  expect(suavizarAvance(0.5)).toBe(0.5);
  expect(suavizarAvance(1)).toBe(1);
});

test('el avance suavizado arranca despacio y frena al llegar', () => {
  expect(suavizarAvance(0.1)).toBeLessThan(0.1);
  expect(suavizarAvance(0.9)).toBeGreaterThan(0.9);
});

test('un avance fuera de 0 a 1 se queda en el extremo', () => {
  expect(suavizarAvance(-2)).toBe(0);
  expect(suavizarAvance(3)).toBe(1);
});

test('una cámara que persigue se acerca a lo que sigue sin alcanzarlo de golpe', () => {
  const trasUnCuadro = perseguirEncuadre(DE_LEJOS, DE_CERCA, 0.1);

  expect(trasUnCuadro.punto.x).toBeGreaterThan(0);
  expect(trasUnCuadro.punto.x).toBeLessThan(10);
});

test('persiguiendo el tiempo suficiente, la cámara llega a lo que sigue', () => {
  const trasMuchoTiempo = perseguirEncuadre(DE_LEJOS, DE_CERCA, 60);

  expect(trasMuchoTiempo.punto.x).toBeCloseTo(10);
  expect(trasMuchoTiempo.ajustes.distanciaEnMetros).toBeCloseTo(4);
});

test('perseguir da el mismo resultado en un cuadro largo que en dos cortos', () => {
  const enUnCuadro = perseguirEncuadre(DE_LEJOS, DE_CERCA, 0.2);
  const enDosCuadros = perseguirEncuadre(perseguirEncuadre(DE_LEJOS, DE_CERCA, 0.1), DE_CERCA, 0.1);

  expect(enDosCuadros.punto.x).toBeCloseTo(enUnCuadro.punto.x);
});

const PLANO: Plano = { mira: 'tortu', distanciaEnMetros: 8, alturaEnMetros: 4, giroEnGrados: 0 };

test('arrastrar hacia la derecha gira la cámara hacia la izquierda, como si se empujara el escenario', () => {
  const plano = girarPlano(PLANO, { haciaLaDerechaEnPuntos: 100, haciaAbajoEnPuntos: 0 });

  expect(plano.giroEnGrados).toBe(-30);
  expect(plano.alturaEnMetros).toBe(4);
});

test('arrastrar hacia abajo sube la cámara, y hacia arriba la baja sin pasar del piso', () => {
  expect(girarPlano(PLANO, { haciaLaDerechaEnPuntos: 0, haciaAbajoEnPuntos: 50 }).alturaEnMetros).toBe(5);
  expect(girarPlano(PLANO, { haciaLaDerechaEnPuntos: 0, haciaAbajoEnPuntos: -10_000 }).alturaEnMetros).toBe(0.2);
});

test('el giro se queda entre -180 y 180 grados aunque se dé la vuelta completa', () => {
  const casiMediaVuelta: Plano = { ...PLANO, giroEnGrados: -170 };

  const plano = girarPlano(casiMediaVuelta, { haciaLaDerechaEnPuntos: 100, haciaAbajoEnPuntos: 0 });

  expect(plano.giroEnGrados).toBe(160);
});

test('la rueda aleja o acerca la cámara, sin atravesar lo que mira ni irse al infinito', () => {
  expect(alejarPlano(PLANO, 1).distanciaEnMetros).toBeCloseTo(8.8);
  expect(alejarPlano(PLANO, -100).distanciaEnMetros).toBe(1);
  expect(alejarPlano(PLANO, 100).distanciaEnMetros).toBe(60);
});

test('encuadrar no cambia a qué mira el plano', () => {
  const plano = alejarPlano(girarPlano(PLANO, { haciaLaDerechaEnPuntos: 40, haciaAbajoEnPuntos: 10 }), 2);

  expect(plano.mira).toBe('tortu');
});

test('un plano se escribe como el renglón que va en mundo.planos', () => {
  const texto = redactarPlano({ mira: 'tortu', distanciaEnMetros: 5.5, alturaEnMetros: 2.4, giroEnGrados: -14 });

  expect(texto).toBe('"plano_nuevo": { "mira": "tortu", "distancia": 5.5, "altura": 2.4, "giro": -14 }');
});

test('los metros se redondean a un decimal y el giro a grados enteros', () => {
  const texto = redactarPlano({ mira: 'puerta', distanciaEnMetros: 7.96, alturaEnMetros: 3.04, giroEnGrados: 19.6 });

  expect(texto).toBe('"plano_nuevo": { "mira": "puerta", "distancia": 8, "altura": 3, "giro": 20 }');
});

test('lo que resulta es JSON válido si se pone entre llaves', () => {
  const texto = redactarPlano({ mira: 'frente_tele', distanciaEnMetros: 6, alturaEnMetros: 2, giroEnGrados: 0 });

  expect(JSON.parse(`{ ${texto} }`)).toEqual({
    plano_nuevo: { mira: 'frente_tele', distancia: 6, altura: 2, giro: 0 },
  });
});
