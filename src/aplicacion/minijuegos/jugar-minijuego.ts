// Hace que un paso `juego` ocurra: abre un espacio a pantalla completa, llama al minijuego que registró
// el host y espera su resultado (docs/DISENO-3.0.md sección 6).
//
// El minijuego es código del host: no es confiable. Por eso:
// - si lanza un error, cuenta como `{ exito: false }` y el diálogo sigue por el camino amable `siNo`;
// - su resultado se limpia antes de usarse;
// - si el diálogo se interrumpe y el minijuego no termina, su espacio se cierra de todos modos.
//
// Al cerrarse, el orden es siempre el mismo: se cierra su espacio, se aplica al estado lo que otorgó
// (y con eso se avisa del cambio, el evento `estado`) y al final se avisa que terminó (el evento `minijuego`
// con `fase: 'fin'`). Así el host, al volver a mostrar lo suyo, ya puede leer el estado nuevo y animar
// lo que cambió, que llega en `cambios`.

import { esObjetoPlano } from '#escenario/dominio/validacion/es-objeto-plano';
import type { CambioDeVariable, VariablesDeEstado } from '#escenario/dominio/estado/estado';
import type { ContextoDeMinijuego, Minijuego, ResultadoDeMinijuego } from '#escenario/dominio/escenas/minijuego';
import { crearContextoDeMinijuego } from './crear-contexto-de-minijuego.ts';
import { esperarOCancelar } from '#escenario/aplicacion/escenas/esperar-o-cancelar';
import type { PiezasDeEscena } from '#escenario/aplicacion/dialogos/piezas-de-escena';

/** El paso `juego` que se va a ejecutar. */
export interface MinijuegoPorJugar {
  /** Nombre con el que el host registró el minijuego. */
  readonly nombre: string;
  /** Lo que el nivel le pasa al minijuego. */
  readonly config: unknown;
}

/** Cómo terminó un minijuego: lo que se avisa al cerrarse. */
export interface CierreDeMinijuego {
  /** `true` si el minijuego dijo que se logró. Un error o una interrupción cuentan como `false`. */
  readonly exito: boolean;
  /** Las variables que cambiaron por lo que otorgó el minijuego, con su valor nuevo. `{}` = ninguna. */
  readonly cambios: VariablesDeEstado;
}

const SIN_EXITO: ResultadoDeMinijuego = { exito: false };

export async function jugarMinijuego(
  porJugar: MinijuegoPorJugar,
  senal: AbortSignal,
  piezas: PiezasDeEscena,
): Promise<ResultadoDeMinijuego> {
  if (!Object.hasOwn(piezas.minijuegos, porJugar.nombre)) {
    // No pasa si el nivel se validó con los minijuegos del host; si pasa, el juego sigue por `siNo`.
    console.error(`[escenario-engine] el minijuego "${porJugar.nombre}" no está registrado`);
    return SIN_EXITO;
  }
  const minijuego = piezas.minijuegos[porJugar.nombre]!; // `hasOwn` acaba de comprobar que existe

  // El minijuego recibe su propia señal. Se dispara si el diálogo se interrumpe y también
  // cuando el minijuego termina, para que quite sus oyentes y temporizadores.
  const cierre = new AbortController();
  const alInterrumpir = (): void => {
    cierre.abort();
  };
  senal.addEventListener('abort', alInterrumpir, { once: true });

  const elemento = piezas.interfaz.abrirEspacioDeMinijuego();
  // El sitio se entera de cuándo empieza y cuándo termina, para esconder lo que tenga encima del juego.
  piezas.alEmpezarMinijuego(porJugar.nombre);
  let resultado = SIN_EXITO;
  let cambios: VariablesDeEstado = {};
  try {
    const contexto = crearContextoDeMinijuego({ elemento, config: porJugar.config, senal: cierre.signal }, piezas);
    const espera = await esperarOCancelar(llamarSinQueFalle(minijuego, contexto, porJugar.nombre), senal);
    if (espera.tipo === 'termino') {
      resultado = espera.valor;
    }
  } finally {
    senal.removeEventListener('abort', alInterrumpir);
    cierre.abort();
    piezas.interfaz.cerrarEspacioDeMinijuego();
    // Un minijuego interrumpido no otorga nada: `resultado` sigue siendo SIN_EXITO.
    if (resultado.otorgar !== undefined) {
      cambios = piezas.estado.aplicar(resultado.otorgar);
    }
    piezas.alTerminarMinijuego(porJugar.nombre, { exito: resultado.exito, cambios });
  }
  return resultado;
}

/** Llama al minijuego. Si lanza un error o rechaza, lo anota en la consola y responde que no hubo éxito. */
async function llamarSinQueFalle(
  minijuego: Minijuego,
  contexto: ContextoDeMinijuego,
  nombre: string,
): Promise<ResultadoDeMinijuego> {
  try {
    const resultado: unknown = await minijuego(contexto);
    return limpiarResultado(resultado);
  } catch (error) {
    console.error(`[escenario-engine] el minijuego "${nombre}" falló; el diálogo sigue por "siNo":`, error);
    return SIN_EXITO;
  }
}

/**
 * Deja el resultado con la forma esperada: `exito` verdadero o falso,
 * y en `otorgar` solo valores que el estado puede guardar, o sumas y restas a un número.
 */
function limpiarResultado(resultado: unknown): ResultadoDeMinijuego {
  if (!esObjetoPlano(resultado)) return SIN_EXITO;

  const exito = resultado.exito === true;
  if (!esObjetoPlano(resultado.otorgar)) return { exito };

  const otorgar: Record<string, CambioDeVariable> = {};
  for (const nombre of Object.keys(resultado.otorgar)) {
    if (nombre === '__proto__') continue;
    const cambio = leerCambio(resultado.otorgar[nombre]);
    if (cambio !== undefined) {
      otorgar[nombre] = cambio;
    }
  }
  return { exito, otorgar };
}

/** Lo que un minijuego concede a una variable, ya revisado. `undefined` = no se entiende y se descarta. */
function leerCambio(valor: unknown): CambioDeVariable | undefined {
  if (typeof valor === 'boolean' || typeof valor === 'string') return valor;
  if (esNumeroUsable(valor)) return valor;
  if (!esObjetoPlano(valor)) return undefined;

  // `{ suma: 1 }` o `{ resta: 15 }`: una cuenta sobre el número que la variable tenga en ese momento.
  if (esNumeroUsable(valor.suma)) return { suma: valor.suma };
  if (esNumeroUsable(valor.resta)) return { resta: valor.resta };
  return undefined;
}

function esNumeroUsable(valor: unknown): valor is number {
  return typeof valor === 'number' && Number.isFinite(valor);
}
