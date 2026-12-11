// Los toques sobre el lienzo del escenario: escucha el lienzo y avisa de cada toque (qué tocó el jugador: un
// personaje, un objeto o el piso). Distingue un toque de un arrastre por lo que se movió el dedo entre apoyarlo
// y soltarlo.
//
// Para saber qué se tocó, `buscarToque` lanza una línea imaginaria desde la cámara por el punto tocado y ve con
// qué choca primero. Si no choca con nada que se pueda tocar, busca dónde cruza el piso. Si lo primero es un
// personaje, también anota lo que estaba detrás de él: la aplicación decide a cuál le toca.

import { Plane, Raycaster, Vector2, Vector3 } from 'three';
import type { Camera, Object3D } from 'three';
import type { Punto } from '#escenario/dominio/mundo/geometria';
import type { Toque, ToqueAAlgo } from '#escenario/puertos/escenario';

/**
 * Si el dedo se movió más que esto entre apoyar y soltar, fue un arrastre y no un toque.
 * Es generoso a propósito: un dedo pequeño sobre una tablet resbala bastante más que un ratón.
 */
const MOVIMIENTO_MAXIMO_DE_UN_TOQUE_EN_PUNTOS = 24;

/** El piso como plano infinito: todo lo que tiene altura 0. */
const PLANO_DEL_PISO = new Plane(new Vector3(0, 1, 0), 0);

/** Un lugar de la pantalla dentro del lienzo, en puntos de CSS desde su esquina superior izquierda. */
interface LugarEnElLienzo {
  readonly x: number;
  readonly y: number;
  readonly anchoDelLienzo: number;
  readonly altoDelLienzo: number;
}

/** Lo que hace falta para saber qué se tocó. */
interface PiezasDeLosToques {
  readonly lienzo: HTMLCanvasElement;
  readonly camara: Camera;
  /** Los objetos que responden al toque, con el toque que les corresponde. */
  readonly tocables: ReadonlyMap<Object3D, Toque>;
}

export class ToquesDelLienzo {
  private readonly piezas: PiezasDeLosToques;
  private funcionesDeToque: ((toque: Toque) => void)[] = [];
  /** Dónde se apoyó el dedo, para saber al soltarlo si fue un toque o un arrastre. */
  private lugarDondeSeApoyo: Punto | undefined;

  constructor(piezas: PiezasDeLosToques) {
    this.piezas = piezas;
    piezas.lienzo.addEventListener('pointerdown', this.alApoyar);
    piezas.lienzo.addEventListener('pointerup', this.alSoltar);
  }

  /** Avisa de cada toque. Devuelve una función que cancela el aviso. */
  alTocar(funcion: (toque: Toque) => void): () => void {
    this.funcionesDeToque.push(funcion);
    return () => {
      this.funcionesDeToque = this.funcionesDeToque.filter((registrada) => registrada !== funcion);
    };
  }

  /** Deja de escuchar el lienzo. */
  destruir(): void {
    this.piezas.lienzo.removeEventListener('pointerdown', this.alApoyar);
    this.piezas.lienzo.removeEventListener('pointerup', this.alSoltar);
    this.funcionesDeToque = [];
  }

  // Estas dos funciones se guardan como propiedades (y no como métodos) para poder quitarlas
  // después con `removeEventListener`, que necesita exactamente la misma función que se registró.
  private readonly alApoyar = (evento: PointerEvent): void => {
    this.lugarDondeSeApoyo = { x: evento.offsetX, y: evento.offsetY };
  };

  private readonly alSoltar = (evento: PointerEvent): void => {
    const apoyo = this.lugarDondeSeApoyo;
    this.lugarDondeSeApoyo = undefined;
    if (apoyo === undefined) return;

    const movimiento = Math.hypot(evento.offsetX - apoyo.x, evento.offsetY - apoyo.y);
    if (movimiento > MOVIMIENTO_MAXIMO_DE_UN_TOQUE_EN_PUNTOS) return;

    const lienzo = this.piezas.lienzo;
    const lugar = {
      x: evento.offsetX,
      y: evento.offsetY,
      anchoDelLienzo: lienzo.clientWidth,
      altoDelLienzo: lienzo.clientHeight,
    };
    const toque = buscarToque(lugar, this.piezas.camara, this.piezas.tocables);
    if (toque === undefined) return;
    for (const funcion of this.funcionesDeToque) {
      funcion(toque);
    }
  };
}

/**
 * Averigua qué se tocó en `lugar`. `tocables` son los objetos que responden al toque,
 * cada uno con el toque que le corresponde.
 * Devuelve `undefined` si se tocó el cielo: ni un objeto ni el piso.
 */
// Se exporta solo para la prueba: se prueba sin DOM porque la clase necesita eventos de puntero.
export function buscarToque(
  lugar: LugarEnElLienzo,
  camara: Camera,
  tocables: ReadonlyMap<Object3D, Toque>,
): Toque | undefined {
  // Three.js mide la pantalla de -1 a 1, con el centro en 0 y la `y` hacia arriba.
  const lugarParaThree = new Vector2(
    (lugar.x / lugar.anchoDelLienzo) * 2 - 1,
    -(lugar.y / lugar.altoDelLienzo) * 2 + 1,
  );
  const lanzador = new Raycaster();
  lanzador.setFromCamera(lugarParaThree, camara);

  // Los choques llegan ordenados del más cercano a la cámara al más lejano.
  const choques = lanzador.intersectObjects([...tocables.keys()], false);
  const primerChoque = choques[0];
  if (primerChoque !== undefined) {
    const loPrimero = tocables.get(primerChoque.object);
    if (loPrimero?.tipo !== 'personaje') return loPrimero;
    const toquesDeAtras = choques.slice(1).map((choque) => tocables.get(choque.object));
    const detras = loQueEstabaDetras(loPrimero.id, toquesDeAtras);
    return detras === undefined ? loPrimero : { ...loPrimero, detras };
  }

  const cruceConElPiso = lanzador.ray.intersectPlane(PLANO_DEL_PISO, new Vector3());
  if (cruceConElPiso === null) return undefined;
  // En el plano del lugar, la profundidad `y` es la `z` del espacio 3D.
  return { tipo: 'piso', punto: { x: cruceConElPiso.x, y: cruceConElPiso.z } };
}

/**
 * Lo primero que se tocó detrás de un personaje y no es él mismo (un personaje puede tener varias piezas).
 * El piso no está en la lista: solo personajes y objetos del decorado.
 */
function loQueEstabaDetras(
  idDelDeEnfrente: string,
  toquesDeAtras: readonly (Toque | undefined)[],
): ToqueAAlgo | undefined {
  for (const toque of toquesDeAtras) {
    if (toque === undefined || toque.tipo === 'piso') continue;
    if (toque.tipo === 'personaje' && toque.id === idDelDeEnfrente) continue;
    return { tipo: toque.tipo, id: toque.id };
  }
  return undefined;
}
