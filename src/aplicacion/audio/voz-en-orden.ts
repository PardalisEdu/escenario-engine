// Pone en fila todo lo que se dice en voz alta: las líneas del juego, las opciones, los minijuegos y lo que
// pide el host con `juego.decir()`. Envuelve al puerto `Audio` y se usa en su lugar.
//
// Por qué hace falta: el dispositivo tiene una sola voz sintetizada. Si dos frases se piden a la vez, se
// enciman o, peor, callar una calla las dos. Aquí se dice una frase a la vez, en el orden en que se pidieron.
//
// Reglas:
// - Una frase espera a que termine la que se está diciendo. Si su señal se dispara mientras espera,
//   sale de la fila y su promesa termina en ese momento.
// - Con el juego en pausa, las frases del juego esperan; las del host no, porque el host suele pausar
//   el juego justo para mostrar algo suyo (un cuaderno, una pantalla final) y decirlo.
// - Si se pausa mientras el juego dice una frase, esa frase se corta y, al reanudar, se dice otra vez
//   desde el principio. Así queda libre la voz para el host, y la niña o el niño oye la frase completa.
//   La promesa de esa frase sigue esperando hasta que se haya dicho completa.
// - El tope de tiempo de la voz sintetizada (`decirSinEsperarDeMas`) se pone aquí y empieza a contar
//   cuando a la frase le toca hablar, no cuando pidió su turno: así esperar detrás de una frase larga no le
//   gasta el tiempo a la que sigue, que si no se callaría antes de terminar.
// - Lo demás (sonidos, música, volumen) pasa directo al audio.

import { senalDeAccion } from '#escenario/aplicacion/escenas/senal-de-accion';
import type { VolumenesDeAudio } from '#escenario/dominio/audio/volumenes';
import type { Audio, FrasePorDecir, OpcionesDeSonido, ResultadoDeDecir } from '#escenario/puertos/audio';
import type { Reloj } from '#escenario/puertos/reloj';

/**
 * Lo más que se espera a que la voz sintetizada termine una frase. Hay dispositivos cuya voz nunca avisa
 * que terminó; sin este tope, el globo de un comentario se quedaría en pantalla para siempre.
 * Es holgado: ninguna voz tarda tanto en decir la frase.
 */
const SEGUNDOS_MAXIMOS_DE_VOZ_POR_LETRA = 0.25;
const SEGUNDOS_MINIMOS_DEL_TOPE_DE_VOZ = 6;

/** Quién pidió una frase: decide si puede decirse con el juego en pausa. */
type OrigenDeLaFrase = 'juego' | 'host';

/** Una frase que espera su turno o que se está diciendo. */
interface PedidoDeVoz {
  readonly origen: OrigenDeLaFrase;
  /** Le avisa a la frase que ya es su turno. */
  empezar: () => void;
  /** Corta la frase que se está diciendo porque el juego se pausó. `undefined` = no se está diciendo. */
  cortarPorPausa: (() => void) | undefined;
  seCortoPorPausa: boolean;
}

export class VozEnOrden implements Audio {
  private readonly audio: Audio;
  /** El reloj del juego: mide el tope de tiempo de cada frase sintetizada. */
  private readonly reloj: Reloj;
  /** Las frases que esperan su turno, en orden. */
  private readonly enEspera: PedidoDeVoz[] = [];
  /** La frase que se está diciendo. `undefined` = la voz está libre. */
  private enCurso: PedidoDeVoz | undefined;
  private estaPausado = false;
  /** Se dispara al destruir: termina las frases que esperaban. */
  private readonly destruccion = new AbortController();

  constructor(audio: Audio, reloj: Reloj) {
    this.audio = audio;
    this.reloj = reloj;
  }

  /** Dice una frase del juego. Con el juego en pausa, espera a que se reanude. */
  decir(frase: FrasePorDecir, senal: AbortSignal): Promise<ResultadoDeDecir> {
    return this.decirEnSuTurno(frase, senal, 'juego');
  }

  /** Dice una frase que pidió el host. Se dice aunque el juego esté en pausa. */
  decirDelHost(frase: FrasePorDecir, senal: AbortSignal): Promise<ResultadoDeDecir> {
    return this.decirEnSuTurno(frase, senal, 'host');
  }

  tocar(direccionDelSonido: string, opciones?: OpcionesDeSonido): void {
    this.audio.tocar(direccionDelSonido, opciones);
  }

  tocarTono(frecuenciaEnHertz: number, duracionEnSegundos: number): void {
    this.audio.tocarTono(frecuenciaEnHertz, duracionEnSegundos);
  }

  ponerMusica(direccionDeLaMusica: string | undefined): void {
    this.audio.ponerMusica(direccionDeLaMusica);
  }

  ajustarVolumenes(volumenes: VolumenesDeAudio): void {
    this.audio.ajustarVolumenes(volumenes);
  }

  pausar(): void {
    this.estaPausado = true;
    this.audio.pausar();
    const enCurso = this.enCurso;
    if (enCurso === undefined || enCurso.origen !== 'juego' || enCurso.cortarPorPausa === undefined) return;
    enCurso.seCortoPorPausa = true;
    enCurso.cortarPorPausa();
  }

  reanudar(): void {
    this.estaPausado = false;
    this.audio.reanudar();
    this.darElTurno();
  }

  destruir(): void {
    this.destruccion.abort();
    this.enEspera.length = 0;
    this.audio.destruir();
  }

  private async decirEnSuTurno(
    frase: FrasePorDecir,
    senal: AbortSignal,
    origen: OrigenDeLaFrase,
  ): Promise<ResultadoDeDecir> {
    const corte = new AbortController();
    const finDelPedido = senalDeAccion(corte, senal, this.destruccion.signal);
    try {
      const pedido: PedidoDeVoz = { origen, empezar: () => {}, cortarPorPausa: undefined, seCortoPorPausa: false };
      let vuelveAlFrente = false;
      // Una frase cortada por una pausa da otra vuelta: espera su turno otra vez y se dice desde el principio.
      while (true) {
        const esSuTurno = await this.esperarTurno(pedido, finDelPedido, { alFrente: vuelveAlFrente });
        if (!esSuTurno) return 'dicho';
        const resultado = await this.decirAhora(pedido, frase, finDelPedido);
        if (!pedido.seCortoPorPausa) return resultado;
        pedido.seCortoPorPausa = false;
        vuelveAlFrente = true;
      }
    } finally {
      corte.abort();
    }
  }

  /** Dice la frase que ya tiene el turno y, al terminar, le pasa el turno a la siguiente. */
  private async decirAhora(pedido: PedidoDeVoz, frase: FrasePorDecir, senal: AbortSignal): Promise<ResultadoDeDecir> {
    const pausa = new AbortController();
    const finDeLaFrase = senalDeAccion(pausa, senal);
    pedido.cortarPorPausa = () => pausa.abort();
    // El juego pudo pausarse justo al conceder el turno (por ejemplo, `reanudar()` y `pausar()` seguidos):
    // entonces la frase del juego no empieza y vuelve a la fila, como si la pausa la hubiera cortado.
    if (this.estaPausado && pedido.origen === 'juego') {
      pedido.seCortoPorPausa = true;
      pausa.abort();
    }
    try {
      return await this.decirSinEsperarDeMas(frase, finDeLaFrase);
    } finally {
      // Cancela la espera si terminó la voz, o la voz si se agotó el tiempo.
      pausa.abort();
      pedido.cortarPorPausa = undefined;
      this.enCurso = undefined;
      this.darElTurno();
    }
  }

  /**
   * Espera a que le toque a `pedido`. Termina con `true` cuando ya es su turno (y entonces `pedido` queda en curso),
   * o con `false` si su señal se disparó o el audio se destruyó antes.
   */
  private esperarTurno(pedido: PedidoDeVoz, senal: AbortSignal, colocacion: { alFrente: boolean }): Promise<boolean> {
    if (senal.aborted) return Promise.resolve(false);

    return new Promise((terminar) => {
      const salirDeLaFila = (): void => {
        const posicion = this.enEspera.indexOf(pedido);
        if (posicion >= 0) {
          this.enEspera.splice(posicion, 1);
        }
        terminar(false);
      };
      pedido.empezar = () => {
        senal.removeEventListener('abort', salirDeLaFila);
        terminar(true);
      };
      senal.addEventListener('abort', salirDeLaFila, { once: true });

      if (colocacion.alFrente) {
        this.enEspera.unshift(pedido);
      } else {
        this.enEspera.push(pedido);
      }
      this.darElTurno();
    });
  }

  /** Si la voz está libre, se la da a la primera frase de la fila que pueda decirse ahora. */
  private darElTurno(): void {
    if (this.enCurso !== undefined) return;
    for (let posicion = 0; posicion < this.enEspera.length; posicion++) {
      const pedido = this.enEspera[posicion]!; // la posición está dentro de la fila
      const puedeDecirseAhora = !this.estaPausado || pedido.origen === 'host';
      if (!puedeDecirseAhora) continue;
      this.enEspera.splice(posicion, 1);
      this.enCurso = pedido;
      pedido.empezar();
      return;
    }
  }

  /**
   * Dice una frase y espera a que termine, pero no más de un tiempo razonable si la dice la voz sintetizada.
   * Una voz grabada se espera completa: su archivo sí avisa cuando termina.
   */
  private async decirSinEsperarDeMas(frase: FrasePorDecir, senal: AbortSignal): Promise<ResultadoDeDecir> {
    if (frase.direccionDeLaVoz !== undefined) {
      return this.audio.decir(frase, senal);
    }

    const segundosSegunElTexto = frase.texto.length * SEGUNDOS_MAXIMOS_DE_VOZ_POR_LETRA;
    const segundosDeTope = Math.max(SEGUNDOS_MINIMOS_DEL_TOPE_DE_VOZ, segundosSegunElTexto);
    const voz = this.audio.decir(frase, senal);
    const tiempoAgotado = this.reloj.esperar(segundosDeTope, senal).then((): ResultadoDeDecir => 'dicho');
    return Promise.race([voz, tiempoAgotado]);
  }
}
