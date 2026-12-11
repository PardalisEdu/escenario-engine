// El fundido a negro de toda la pantalla. Los pasos `fundido` la oscurecen (`cerrar`) o la aclaran (`abrir`).
//
// `abrir` siempre parte de negro: así una cinemática de entrada puede empezar con él aunque la pantalla
// estuviera clara. `cerrar` parte de lo oscura que ya esté la pantalla, para no dar un destello si ya era negra.
// Solo hay un fundido a la vez: uno nuevo detiene al que estuviera en curso.

import type { Interfaz } from '#escenario/puertos/interfaz';
import { animarOpacidad } from './animar-opacidad.ts';
import { senalDeAccion } from './senal-de-accion.ts';
import type { Reloj } from '#escenario/puertos/reloj';

const OPACIDAD_DE_PANTALLA_CLARA = 0;
const OPACIDAD_DE_PANTALLA_NEGRA = 1;

/** Hacia dónde va un fundido: `abrir` aclara la pantalla y `cerrar` la oscurece. */
export type SentidoDeFundido = 'abrir' | 'cerrar';

export class FundidoDePantalla {
  private readonly interfaz: Interfaz;
  private readonly reloj: Reloj;
  private opacidad = OPACIDAD_DE_PANTALLA_CLARA;
  /** Detiene el fundido que está en curso y termina su promesa. `undefined` = no hay ninguno. */
  private fundidoEnCurso: AbortController | undefined;

  constructor(interfaz: Interfaz, reloj: Reloj) {
    this.interfaz = interfaz;
    this.reloj = reloj;
  }

  /** `true` si la pantalla está oscurecida, aunque sea un poco. */
  get estaOscura(): boolean {
    return this.opacidad > OPACIDAD_DE_PANTALLA_CLARA;
  }

  /** Deja la pantalla de una vez como queda al terminar un fundido: clara (`abrir`) o negra (`cerrar`). */
  dejar(sentido: SentidoDeFundido): void {
    this.fundidoEnCurso?.abort();
    this.poner(opacidadFinalDe(sentido));
  }

  /**
   * Aclara u oscurece la pantalla poco a poco. La promesa termina cuando acaba el fundido.
   * Si `senal` se dispara antes, termina en ese momento y la pantalla se queda como iba.
   */
  async fundir(sentido: SentidoDeFundido, duracionEnSegundos: number, senal: AbortSignal): Promise<void> {
    if (duracionEnSegundos <= 0) {
      this.dejar(sentido);
      return;
    }
    if (senal.aborted) {
      return;
    }
    this.fundidoEnCurso?.abort();

    const opacidadFinal = opacidadFinalDe(sentido);
    let opacidadInicial = this.opacidad;
    if (sentido === 'abrir') {
      opacidadInicial = OPACIDAD_DE_PANTALLA_NEGRA;
    }
    if (opacidadInicial === opacidadFinal) {
      // La pantalla ya está como debe quedar (se pidió cerrar y ya estaba negra): no hay nada que esperar.
      return;
    }
    const corte = new AbortController();
    this.fundidoEnCurso = corte;
    this.poner(opacidadInicial);
    try {
      await animarOpacidad({
        desde: opacidadInicial,
        hasta: opacidadFinal,
        duracionEnSegundos,
        poner: (opacidad) => this.poner(opacidad),
      }, this.reloj, senalDeAccion(corte, senal));
    } finally {
      corte.abort();
      if (this.fundidoEnCurso === corte) this.fundidoEnCurso = undefined;
    }
  }

  private poner(opacidad: number): void {
    this.opacidad = opacidad;
    this.interfaz.ponerFundido(opacidad);
  }
}

function opacidadFinalDe(sentido: SentidoDeFundido): number {
  if (sentido === 'cerrar') return OPACIDAD_DE_PANTALLA_NEGRA;
  return OPACIDAD_DE_PANTALLA_CLARA;
}
