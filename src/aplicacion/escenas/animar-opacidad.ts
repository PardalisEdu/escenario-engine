// Interpola la opacidad con el reloj del juego. Al cancelar, deja el último valor dibujado.

import type { Reloj } from '#escenario/puertos/reloj';

interface CambioDeOpacidad {
  readonly desde: number;
  readonly hasta: number;
  readonly duracionEnSegundos: number;
  readonly poner: (opacidad: number) => void;
}

/** Aplica el cambio cuadro a cuadro hasta alcanzar la opacidad final o recibir la señal de corte. */
export function animarOpacidad(cambio: CambioDeOpacidad, reloj: Reloj, senal: AbortSignal): Promise<void> {
  if (senal.aborted) return Promise.resolve();
  return new Promise((terminar) => {
    let segundosTranscurridos = 0;
    const finalizar = (): void => {
      dejarDeAvanzar();
      senal.removeEventListener('abort', finalizar);
      terminar();
    };
    const dejarDeAvanzar = reloj.enCadaCuadro((segundos) => {
      segundosTranscurridos += segundos;
      const avance = Math.min(1, segundosTranscurridos / cambio.duracionEnSegundos);
      cambio.poner(cambio.desde + (cambio.hasta - cambio.desde) * avance);
      if (avance >= 1) finalizar();
    });
    senal.addEventListener('abort', finalizar, { once: true });
  });
}
