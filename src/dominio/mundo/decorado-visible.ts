// Dice si un objeto del decorado se ve ahora: los que llevan `visibleCuando` en el mapa solo se ven
// mientras su condición se cumple (un letrero que se quita al comprar, una flecha que aparece al final).

import { cumpleCondicion } from '#escenario/dominio/estado/condicion';
import type { EstadoDeNivel } from '#escenario/dominio/estado/estado';
import type { Decorado } from './mundo.ts';

/** `true` si el objeto se ve con ese estado: no lleva `visibleCuando`, o su condición se cumple. */
export function estaVisibleElDecorado(objeto: Decorado, estado: EstadoDeNivel): boolean {
  if (objeto.visibleCuando === undefined) return true;
  return cumpleCondicion(objeto.visibleCuando, estado);
}
