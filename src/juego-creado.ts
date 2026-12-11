// El objeto `juego` que `crearEscenario()` le entrega al host (docs/DISENO-3.0.md sección 4).
// Junta el juego en curso (aplicacion/juego-en-curso.ts) con los adaptadores del navegador que hay que
// pausar, ajustar y, al final, destruir.

import type { AudioDelNavegador } from '#escenario/adaptadores/audio/audio-del-navegador';
import type { ControlesDelTeclado } from '#escenario/adaptadores/dom/controles-del-teclado';
import type { InterfazDelNavegador } from '#escenario/adaptadores/dom/interfaz-del-navegador';
import type { RelojDelNavegador } from '#escenario/adaptadores/dom/reloj-del-navegador';
import type { VideoDelNavegador } from '#escenario/adaptadores/dom/video-del-navegador';
import type { JuegoEnCurso } from '#escenario/aplicacion/partida/juego-en-curso';
import type { VolumenDelJuego } from '#escenario/aplicacion/audio/volumen-del-juego';
import type { VozDelHost } from '#escenario/aplicacion/audio/voz-del-host';
import type { VozEnOrden } from '#escenario/aplicacion/audio/voz-en-orden';
import { cumpleCondicion, leerCondicionDeTexto } from '#escenario/dominio/estado/condicion';
import { valorDe } from '#escenario/dominio/estado/estado';
import type { LectorDeEstado } from '#escenario/dominio/estado/estado';
import type { Partida } from '#escenario/dominio/estado/partida';
import type { VolumenesPorCanal } from '#escenario/dominio/audio/volumenes';
import type { EmisorDeEventos } from './emisor-de-eventos.ts';
import type { CambiosDeVolumen, EventosDeJuego, Juego, NombreDeEvento, OpcionesDeVoz } from './juego.ts';
import type { PausaDelJuego } from './pausa-del-juego.ts';
import type { Escenario } from '#escenario/puertos/escenario';
import type { PanelDeDepuracion } from '#escenario/puertos/panel-de-depuracion';

/** Los adaptadores del navegador que el juego usa y que, al final, hay que destruir. */
export interface AdaptadoresDelJuego {
  readonly escenario: Escenario;
  readonly interfaz: InterfazDelNavegador;
  readonly audio: AudioDelNavegador;
  readonly video: VideoDelNavegador;
  readonly controles: ControlesDelTeclado;
  readonly reloj: RelojDelNavegador;
  /** Solo existe si el juego se creó con `depurar: true`. */
  readonly panelDeDepuracion: PanelDeDepuracion | undefined;
}

/** Lo que `crearEscenario()` armó y el juego necesita para funcionar y para limpiarse. */
export interface PiezasDelJuego {
  readonly juegoEnCurso: JuegoEnCurso;
  readonly emisor: EmisorDeEventos;
  readonly pausa: PausaDelJuego;
  readonly adaptadores: AdaptadoresDelJuego;
  /** Deja de vigilar si la página se ve (la opción `pausarAlOcultar`). */
  readonly dejarDeVigilarLaPagina: () => void;
  /** El audio con sus voces en fila. Al final se destruye este, que destruye también `adaptadores.audio`. */
  readonly voz: VozEnOrden;
  readonly vozDelHost: VozDelHost;
  readonly volumen: VolumenDelJuego;
}

export class JuegoCreado implements Juego {
  private readonly piezas: PiezasDelJuego;
  private proyeccionActiva = false;
  private estaDestruido = false;

  constructor(piezas: PiezasDelJuego) {
    this.piezas = piezas;
  }

  get nivel(): string {
    return this.piezas.juegoEnCurso.idDelNivel;
  }

  get estado(): LectorDeEstado {
    const juegoEnCurso = this.piezas.juegoEnCurso;
    return {
      obtener(nombre) {
        const estado = juegoEnCurso.leerEstado();
        if (estado === undefined) return undefined;
        return valorDe(estado, nombre);
      },
      cumple(condicion) {
        const estado = juegoEnCurso.leerEstado();
        if (estado === undefined) return false;
        return cumpleCondicion(leerCondicionDeTexto(condicion), estado);
      },
    };
  }

  get proyeccion(): boolean {
    return this.proyeccionActiva;
  }

  set proyeccion(estaActiva: boolean) {
    this.proyeccionActiva = estaActiva;
    this.piezas.adaptadores.interfaz.ajustarProyeccion(estaActiva);
  }

  get volumen(): number {
    return this.piezas.volumen.general;
  }

  set volumen(volumen: number) {
    this.piezas.volumen.cambiarGeneral(volumen);
  }

  get silenciado(): boolean {
    return this.piezas.volumen.silenciado;
  }

  set silenciado(estaSilenciado: boolean) {
    this.piezas.volumen.cambiarSilencio(estaSilenciado);
  }

  get volumenes(): VolumenesPorCanal {
    return this.piezas.volumen.porCanal;
  }

  ajustarVolumenes(cambios: CambiosDeVolumen): void {
    this.piezas.volumen.cambiarCanales(cambios);
  }

  decir(texto: string, opciones: OpcionesDeVoz): Promise<void> {
    return this.piezas.vozDelHost.decir(texto, opciones);
  }

  callar(): void {
    this.piezas.vozDelHost.callar();
  }

  on<Evento extends NombreDeEvento>(evento: Evento, funcion: (dato: EventosDeJuego[Evento]) => void): () => void {
    return this.piezas.emisor.on(evento, funcion);
  }

  guardar(): Partida {
    return this.piezas.juegoEnCurso.leerPartida();
  }

  async cargar(nivel: string): Promise<void> {
    await this.piezas.juegoEnCurso.cargar(nivel);
  }

  async reproducir(idDeCinematica: string): Promise<void> {
    await this.piezas.juegoEnCurso.reproducir(idDeCinematica);
  }

  interrumpir(): void {
    this.piezas.juegoEnCurso.interrumpir();
  }

  pausar(): void {
    this.piezas.pausa.pausar();
  }

  reanudar(): void {
    this.piezas.pausa.reanudar();
  }

  destruir(): void {
    if (this.estaDestruido) return;
    this.estaDestruido = true;

    const adaptadores = this.piezas.adaptadores;
    this.piezas.dejarDeVigilarLaPagina();
    this.piezas.juegoEnCurso.terminar();
    adaptadores.reloj.detener();
    adaptadores.controles.destruir();
    this.piezas.vozDelHost.destruir();
    this.piezas.voz.destruir();
    adaptadores.video.destruir();
    if (adaptadores.panelDeDepuracion !== undefined) {
      adaptadores.panelDeDepuracion.destruir();
    }
    adaptadores.interfaz.destruir();
    adaptadores.escenario.destruir();
    this.piezas.emisor.vaciar();
  }
}
