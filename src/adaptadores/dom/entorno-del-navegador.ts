// Lo que el motor le pregunta al navegador al arrancar y lo que vigila mientras juega: el lienzo de la
// página, la densidad de la pantalla, si la persona pidió menos movimiento y si la página se ve.
// Solo lo usa `crear.ts`, que se lo entrega a la aplicación.

/**
 * Crea un lienzo (`<canvas>`) suelto, que no está en la página. Sirve para dibujar una imagen
 * y luego usarla como textura.
 */
export function crearLienzo(anchoEnPixeles: number, altoEnPixeles: number): HTMLCanvasElement {
  const lienzo = document.createElement('canvas');
  lienzo.width = anchoEnPixeles;
  lienzo.height = altoEnPixeles;
  return lienzo;
}

/** Cuántos píxeles reales tiene la pantalla por cada punto de CSS: 1 en pantallas comunes, 2 o más en las finas. */
export function leerDensidadDePantalla(): number {
  return window.devicePixelRatio;
}

const CONSULTA_DE_MOVIMIENTO_REDUCIDO = '(prefers-reduced-motion: reduce)';

/**
 * Lee del sistema si la persona pidió «movimiento reducido». Con esa preferencia activa,
 * los movimientos de cámara de las cinemáticas se vuelven cortes (docs/DISENO-3.0.md §7.5).
 */
export function leerSiSePrefiereMenosMovimiento(): boolean {
  return window.matchMedia(CONSULTA_DE_MOVIMIENTO_REDUCIDO).matches;
}

/** Lo que hay que hacer cuando cambia la visibilidad de la página. */
export interface AlCambiarLaVisibilidad {
  readonly alOcultarse: () => void;
  readonly alMostrarse: () => void;
}

/**
 * Avisa cuando la página deja de verse y cuando se ve otra vez: otra pestaña, la ventana minimizada,
 * el teléfono bloqueado. Con esto el juego se pausa solo (la opción `pausarAlOcultar`).
 * Se usa el evento `visibilitychange` del documento, que todos los navegadores actuales tienen.
 *
 * Si la página ya está oculta al llamarla (por ejemplo, el juego terminó de cargar en una pestaña de fondo),
 * avisa `alOcultarse` enseguida. Devuelve una función que deja de vigilar.
 */
export function vigilarLaVisibilidadDeLaPagina(avisos: AlCambiarLaVisibilidad): () => void {
  const alCambiar = (): void => {
    if (document.visibilityState === 'hidden') {
      avisos.alOcultarse();
    } else {
      avisos.alMostrarse();
    }
  };
  const vigilancia = new AbortController();
  document.addEventListener('visibilitychange', alCambiar, { signal: vigilancia.signal });
  if (document.visibilityState === 'hidden') {
    avisos.alOcultarse();
  }
  return () => {
    vigilancia.abort();
  };
}
