// Plano de cámara: los encuadres de la cámara y cómo pasa de uno a otro con suavidad (pasos `camara` con
// duración y seguimiento), cómo se encuadra a mano con la cámara libre del modo depuración
// (docs/DISENO-3.0.md sección 9.3) y cómo se escribe un plano como renglón de `mundo.planos`.

import type { AjustesDeCamara, Plano } from '#escenario/dominio/nivel/contenido';
import type { Punto } from '#escenario/dominio/mundo/geometria';

/** A qué punto del piso mira la cámara y desde dónde lo mira. */
export interface Encuadre {
  readonly punto: Punto;
  readonly ajustes: AjustesDeCamara;
}

/**
 * El encuadre que queda en el camino entre dos. `avance` va de 0 (el de salida) a 1 (el de llegada).
 *
 * Limitación conocida: el giro se mezcla en línea recta, así que de 350° a 10° da la vuelta larga.
 * Para girar poco, escribe los dos giros cerca uno del otro (por ejemplo -10 y 10).
 */
export function mezclarEncuadres(salida: Encuadre, llegada: Encuadre, avance: number): Encuadre {
  return {
    punto: {
      x: mezclarNumeros(salida.punto.x, llegada.punto.x, avance),
      y: mezclarNumeros(salida.punto.y, llegada.punto.y, avance),
    },
    ajustes: {
      distanciaEnMetros: mezclarNumeros(salida.ajustes.distanciaEnMetros, llegada.ajustes.distanciaEnMetros, avance),
      alturaEnMetros: mezclarNumeros(salida.ajustes.alturaEnMetros, llegada.ajustes.alturaEnMetros, avance),
      giroEnGrados: mezclarNumeros(salida.ajustes.giroEnGrados, llegada.ajustes.giroEnGrados, avance),
    },
  };
}

/**
 * Convierte un avance parejo (de 0 a 1) en uno que arranca despacio, corre en medio y frena al llegar.
 * Así un movimiento de cámara no empieza ni termina de golpe.
 */
export function suavizarAvance(avance: number): number {
  const avanceLimitado = Math.min(1, Math.max(0, avance));
  // Esta curva vale 0 en 0, vale 1 en 1 y es plana en los dos extremos.
  return avanceLimitado * avanceLimitado * (3 - 2 * avanceLimitado);
}

function mezclarNumeros(salida: number, llegada: number, avance: number): number {
  return salida + (llegada - salida) * avance;
}

/** Qué tan pronto la cámara alcanza a lo que sigue. Más grande = más pegada; más chico = más perezosa. */
const RAPIDEZ_DE_SEGUIMIENTO = 5;

/**
 * El encuadre de una cámara que persigue a otro encuadre: en cada cuadro recorre una parte de lo que le falta,
 * así que alcanza a lo que sigue con suavidad en vez de saltar. `segundos` es el tiempo desde el cuadro anterior.
 */
export function perseguirEncuadre(actual: Encuadre, deseado: Encuadre, segundos: number): Encuadre {
  // Esta fórmula da el mismo movimiento sin importar cuántos cuadros por segundo dibuje el dispositivo.
  const parteDelCaminoQueSeRecorre = 1 - Math.exp(-RAPIDEZ_DE_SEGUIMIENTO * segundos);
  return mezclarEncuadres(actual, deseado, parteDelCaminoQueSeRecorre);
}

/** Cuánto gira la cámara por cada punto que se arrastra el ratón hacia un lado. */
const GRADOS_POR_PUNTO_ARRASTRADO = 0.3;
/** Cuánto sube la cámara por cada punto que se arrastra el ratón hacia abajo. */
const METROS_POR_PUNTO_ARRASTRADO = 0.02;
/** Por cuánto se multiplica la distancia con cada muesca de la rueda. */
const FACTOR_DE_DISTANCIA_POR_MUESCA = 1.1;

const ALTURA_MINIMA_EN_METROS = 0.2;
const ALTURA_MAXIMA_EN_METROS = 30;
const DISTANCIA_MINIMA_EN_METROS = 1;
const DISTANCIA_MAXIMA_EN_METROS = 60;

const GRADOS_DE_MEDIA_VUELTA = 180;
const GRADOS_DE_UNA_VUELTA = 360;

/** Lo que se arrastró el ratón, en puntos de CSS. Hacia la derecha y hacia abajo son positivos. */
interface Arrastre {
  readonly haciaLaDerechaEnPuntos: number;
  readonly haciaAbajoEnPuntos: number;
}

/**
 * El plano después de arrastrar: hacia un lado gira la cámara alrededor de lo que mira; hacia abajo, la sube.
 * La cámara no baja del piso, y su giro se queda entre -180 y 180 grados.
 */
export function girarPlano(plano: Plano, arrastre: Arrastre): Plano {
  // Se gira al revés del arrastre, como si la mano empujara el escenario y no la cámara.
  const giro = plano.giroEnGrados - arrastre.haciaLaDerechaEnPuntos * GRADOS_POR_PUNTO_ARRASTRADO;
  const altura = plano.alturaEnMetros + arrastre.haciaAbajoEnPuntos * METROS_POR_PUNTO_ARRASTRADO;
  return {
    ...plano,
    giroEnGrados: dejarEntreMediasVueltas(giro),
    alturaEnMetros: limitar(altura, ALTURA_MINIMA_EN_METROS, ALTURA_MAXIMA_EN_METROS),
  };
}

/** El plano después de girar la rueda. `muescas` positivas alejan la cámara; negativas, la acercan. */
export function alejarPlano(plano: Plano, muescas: number): Plano {
  const distancia = plano.distanciaEnMetros * FACTOR_DE_DISTANCIA_POR_MUESCA ** muescas;
  return {
    ...plano,
    distanciaEnMetros: limitar(distancia, DISTANCIA_MINIMA_EN_METROS, DISTANCIA_MAXIMA_EN_METROS),
  };
}

function limitar(valor: number, minimo: number, maximo: number): number {
  return Math.min(maximo, Math.max(minimo, valor));
}

/** Deja un giro entre -180 y 180 grados: después de dar la vuelta completa, vuelve a empezar. */
function dejarEntreMediasVueltas(grados: number): number {
  let resultado = grados % GRADOS_DE_UNA_VUELTA;
  if (resultado > GRADOS_DE_MEDIA_VUELTA) {
    resultado -= GRADOS_DE_UNA_VUELTA;
  }
  if (resultado < -GRADOS_DE_MEDIA_VUELTA) {
    resultado += GRADOS_DE_UNA_VUELTA;
  }
  return resultado;
}

/** Nombre con el que sale el plano copiado; quien lo pega le pone el suyo. */
const NOMBRE_DE_UN_PLANO_NUEVO = 'plano_nuevo';

const DECIMALES_DE_LOS_METROS = 1;

/**
 * Ejemplo: `"plano_nuevo": { "mira": "tortu", "distancia": 5.5, "altura": 2.4, "giro": -14 }`.
 * Los metros se redondean a un decimal y el giro a grados enteros: más detalle no se nota en pantalla.
 */
export function redactarPlano(plano: Plano): string {
  const distancia = redondearMetros(plano.distanciaEnMetros);
  const altura = redondearMetros(plano.alturaEnMetros);
  const giro = Math.round(plano.giroEnGrados);
  const mira = JSON.stringify(plano.mira);
  const medidas = `"distancia": ${distancia}, "altura": ${altura}, "giro": ${giro}`;
  return `"${NOMBRE_DE_UN_PLANO_NUEVO}": { "mira": ${mira}, ${medidas} }`;
}

function redondearMetros(metros: number): number {
  return Number(metros.toFixed(DECIMALES_DE_LOS_METROS));
}
