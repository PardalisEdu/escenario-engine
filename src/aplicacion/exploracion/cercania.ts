// Sabe qué tiene el jugador a la mano (un personaje con quien hablar o un objeto que usar)
// y se lo señala con un aviso encima. Es lo que usa la tecla de hablar para saber con quién.

import { estaVisibleElDecorado } from '#escenario/dominio/mundo/decorado-visible';
import { centroDeRectangulo } from '#escenario/dominio/mundo/geometria';
import type { Punto } from '#escenario/dominio/mundo/geometria';
import { buscarInteractuableCercano } from '#escenario/dominio/mundo/interactuable-cercano';
import type { Interactuable } from '#escenario/dominio/mundo/interactuable-cercano';
import type { Decorado } from '#escenario/dominio/mundo/mundo';
import type { Nivel } from '#escenario/dominio/nivel/nivel';
import type { Escenario, LugarEnPantalla } from '#escenario/puertos/escenario';
import type { Interfaz } from '#escenario/puertos/interfaz';
import { calcularAlturaDelDecorado } from '#escenario/dominio/mundo/altura-del-decorado';
import type { EstadoEnJuego } from '#escenario/dominio/estado/estado-en-juego';
import type { Reparto } from '#escenario/aplicacion/nivel/reparto';

export interface PiezasDeCercania {
  readonly nivel: Nivel;
  readonly reparto: Reparto;
  readonly escenario: Escenario;
  readonly interfaz: Interfaz;
  /** Quien acompaña al jugador, si alguien lo acompaña: cede su lugar a cualquier otra cosa que esté a la mano. */
  readonly acompanante?: { readonly id: string | undefined };
  /** Con él, un objeto del decorado escondido por su `visibleCuando` no cuenta como a la mano. */
  readonly estado?: EstadoEnJuego;
}

export class Cercania {
  private readonly piezas: PiezasDeCercania;
  private estaElAvisoEnPantalla = false;
  /** Lo que tenía a la mano en el último cuadro, con el aviso encima. `undefined` = nada. */
  private cercanoConAviso: Interactuable | undefined;

  constructor(piezas: PiezasDeCercania) {
    this.piezas = piezas;
  }

  /** Lo que el jugador tiene a la mano desde esa posición, o `undefined` si no hay nada cerca. */
  buscar(posicionDelJugador: Punto): Interactuable | undefined {
    return buscarInteractuableCercano(posicionDelJugador, this.reunirInteractuables(), this.piezas.acompanante?.id);
  }

  /**
   * Se llama en cada cuadro: pone el aviso sobre lo que el jugador tiene a la mano, o lo quita.
   * Con `sePuedeInteractuar` en `false` (hay un diálogo o una cinemática), el aviso no se muestra.
   */
  actualizar(posicionDelJugador: Punto, sePuedeInteractuar: boolean): void {
    let cercano: Interactuable | undefined;
    if (sePuedeInteractuar) {
      cercano = this.buscar(posicionDelJugador);
    }
    if (cercano === undefined) {
      this.ocultar();
      return;
    }

    const lugar = this.buscarLugarEnPantalla(cercano);
    if (lugar === undefined) {
      this.ocultar();
      return;
    }
    this.cercanoConAviso = cercano;
    if (!this.estaElAvisoEnPantalla) {
      this.piezas.interfaz.mostrarAviso();
      this.estaElAvisoEnPantalla = true;
    }
    this.piezas.interfaz.apuntarAviso(lugar);
  }

  /** Lo que tiene el aviso encima ahora: personaje u objeto, por su id. `undefined` = el aviso no se ve. */
  get loQueTieneElAviso(): Interactuable | undefined {
    return this.cercanoConAviso;
  }

  ocultar(): void {
    this.cercanoConAviso = undefined;
    if (this.estaElAvisoEnPantalla) {
      this.piezas.interfaz.ocultarAviso();
      this.estaElAvisoEnPantalla = false;
    }
  }

  /** Los personajes con diálogo (donde estén ahora) y los objetos del decorado que se pueden usar. */
  private reunirInteractuables(): Interactuable[] {
    const interactuables: Interactuable[] = [];

    for (const id of Object.keys(this.piezas.nivel.contenido.npcs)) {
      const posicion = this.piezas.reparto.posicionDe(id);
      if (posicion !== undefined) {
        interactuables.push({ tipo: 'personaje', id, punto: posicion });
      }
    }
    for (const objeto of this.piezas.nivel.mundo.decorado) {
      // Un objeto con id pero sin diálogo (solo lo anima un paso `anima` o lo mira un plano) no se usa.
      if (objeto.id === undefined || !Object.hasOwn(this.piezas.nivel.contenido.interactivos, objeto.id)) continue;
      if (this.seVe(objeto)) {
        interactuables.push({ tipo: 'decorado', id: objeto.id, punto: centroDeRectangulo(objeto.huella) });
      }
    }
    return interactuables;
  }

  private seVe(objeto: Decorado): boolean {
    if (this.piezas.estado === undefined) return true;
    return estaVisibleElDecorado(objeto, this.piezas.estado.actual);
  }

  /** Encima de la cabeza del personaje, o encima del dibujo del objeto. */
  private buscarLugarEnPantalla(interactuable: Interactuable): LugarEnPantalla | undefined {
    if (interactuable.tipo === 'personaje') {
      return this.piezas.escenario.lugarEnPantallaDe(interactuable.id);
    }
    const objeto = this.piezas.nivel.mundo.decorado.find((candidato) => candidato.id === interactuable.id);
    if (objeto === undefined) return undefined;
    const altura = calcularAlturaDelDecorado(objeto, this.piezas.nivel);
    return this.piezas.escenario.lugarEnPantallaDelPunto(interactuable.punto, altura);
  }
}
