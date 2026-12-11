// Comprueba la transparencia que se ve en pantalla con una cámara en perspectiva.

import { expect, test } from 'bun:test';
import { Mesh, MeshBasicMaterial, PerspectiveCamera, PlaneGeometry } from 'three';
import { DecoradoQueSeTransparenta } from './decorado-que-se-transparenta.ts';

function crearHoja(ancho: number, alto: number, profundidad: number) {
  const geometria = new PlaneGeometry(ancho, alto);
  geometria.translate(0, alto / 2, 0);
  const hoja = new Mesh(geometria, new MeshBasicMaterial());
  hoja.position.z = profundidad;
  hoja.updateMatrixWorld();
  return hoja;
}

test('al mover la cámara se recalcula qué piezas cubren al menos un cuarto de la parte superior del jugador', () => {
  const camara = new PerspectiveCamera();
  camara.position.z = 10;
  const jugador = crearHoja(2, 2, 0);
  const decorado = new DecoradoQueSeTransparenta();
  // A la mitad de distancia, un metro ocupa lo mismo en pantalla que dos metros del jugador.
  const banca = crearHoja(1, 0.5, 5);
  const arbol = crearHoja(1, 1, 5);
  decorado.agregar(banca);
  decorado.agregar(arbol);

  camara.position.x = 1.4; // El árbol cubre el 30 % del ancho.
  decorado.actualizar(camara, jugador, 1);
  expect(banca.material.opacity).toBe(1);
  expect(arbol.material.opacity).toBe(0.35);

  camara.position.x = 1.6; // Ahora solo cubre el 20 %.
  decorado.actualizar(camara, jugador, 1);
  expect(arbol.material.opacity).toBe(1);
});

test('un árbol que tapa al jugador sigue claro cuando la hoja del jugador queda de canto', () => {
  const camara = new PerspectiveCamera();
  camara.position.z = 10;
  const jugador = crearHoja(2, 2, 0);
  const arbol = crearHoja(1, 1, 5);
  const decorado = new DecoradoQueSeTransparenta();
  decorado.agregar(arbol);
  decorado.actualizar(camara, jugador, 1);

  jugador.scale.x = 0;
  decorado.actualizar(camara, jugador, 1);
  expect(arbol.material.opacity).toBe(0.35);
});
