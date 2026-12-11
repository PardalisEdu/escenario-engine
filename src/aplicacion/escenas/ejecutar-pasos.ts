// El ejecutor de pasos: recorre una lista de pasos y hace que ocurran, uno tras otro.
// Todo lo que pasa con cada tipo de paso está en el `switch` de `ejecutarPaso`: el orden (condiciones,
// secuencias, pasos a la vez, qué sigue a un minijuego), el estado, y las acciones que se ven y se oyen
// (las que define acciones-de-paso.ts).
//
// Una ejecución va a uno de tres ritmos:
//   - normal: cada paso dura lo que dura;
//   - rápido: la escena se saltó (solo pasa en las cinemáticas, docs/DISENO-3.0.md sección 7.5). El paso en curso
//     se corta y cada paso que falta se resuelve al instante dejando su resultado final: los personajes
//     en su destino y el estado cambiado; las líneas, los sonidos y los videos se omiten;
//   - terminada: la escena se interrumpió. No se ejecuta ningún paso más.
//
// Según lo que les pasa en modo rápido, los pasos de la escena son de tres clases:
//   - los que solo se ven o se oyen (línea, efecto, espera, sonido, video) se omiten;
//   - los que tardan y dejan algo cambiado (camina, camara, fundido, anima) dejan su resultado final;
//   - los que ocurren de una vez (mira, aparece, desaparece, musica, sale, acompana) ocurren igual.

import { cumpleCondicion } from '#escenario/dominio/estado/condicion';
import type { AlVolver, Contenido } from '#escenario/dominio/nivel/contenido';
import type { EstadoEnJuego } from '#escenario/dominio/estado/estado-en-juego';
import type { Paso, PasoDeEleccion, PasoDeJuntos, PasoDeMinijuego, PasosOSecuencia } from '#escenario/dominio/escenas/paso';
import { completarTexto } from '#escenario/dominio/dialogos/texto-con-variables';
import type { AccionesDePaso } from './acciones-de-paso.ts';
import { esperarOCancelar } from './esperar-o-cancelar.ts';

/** Lo que acompaña a una ejecución de pasos de principio a fin. */
export interface EjecucionDePasos {
  readonly contenido: Contenido;
  readonly estado: EstadoEnJuego;
  readonly acciones: AccionesDePaso;
  /**
   * Al dispararse, corta el paso que esté en curso. Lo que pasa después depende de `seEstaSaltando`:
   * si dice que sí, la ejecución sigue en modo rápido; si no, la ejecución termina.
   */
  readonly senal: AbortSignal;
  /**
   * Solo lo dan las cinemáticas: dice si `senal` se disparó porque el jugador saltó la escena.
   * `undefined` = la escena no se puede saltar (un diálogo): al dispararse `senal`, termina.
   */
  readonly seEstaSaltando?: () => boolean;
  /** Qué hacer al volver de un minijuego. `undefined` = nada: se sigue con el paso siguiente. */
  readonly alVolver?: AlVolver;
}

/** `true` si la escena se saltó: los pasos que faltan se resuelven al instante. */
function estaEnModoRapido(ejecucion: EjecucionDePasos): boolean {
  return ejecucion.seEstaSaltando !== undefined && ejecucion.seEstaSaltando();
}

/** `true` si la escena se interrumpió: ya no debe ejecutarse ningún paso. */
function yaTermino(ejecucion: EjecucionDePasos): boolean {
  return ejecucion.senal.aborted && !estaEnModoRapido(ejecucion);
}

export async function ejecutarPasos(pasos: readonly Paso[], ejecucion: EjecucionDePasos): Promise<void> {
  for (const paso of pasos) {
    if (yaTermino(ejecucion)) return;
    await ejecutarPaso(paso, ejecucion);
  }
}

/** Ejecuta los pasos escritos en un lugar, o la secuencia que ese lugar nombra. */
export async function ejecutarPasosOSecuencia(valor: PasosOSecuencia, ejecucion: EjecucionDePasos): Promise<void> {
  switch (valor.tipo) {
    case 'pasos':
      await ejecutarPasos(valor.pasos, ejecucion);
      break;
    case 'secuencia':
      await ejecutarSecuencia(valor.nombre, ejecucion);
      break;
  }
}

async function ejecutarPaso(paso: Paso, ejecucion: EjecucionDePasos): Promise<void> {
  const { acciones, estado, senal } = ejecucion;

  switch (paso.tipo) {
    case 'pon':
      estado.aplicar(paso.valores);
      break;

    case 'secuencia':
      await ejecutarSecuencia(paso.nombre, ejecucion);
      break;

    case 'condicional':
      if (cumpleCondicion(paso.condicion, estado.actual)) {
        await ejecutarPasos(paso.pasos, ejecucion);
      }
      break;

    case 'juntos':
      await ejecutarJuntos(paso, ejecucion);
      break;

    case 'elige':
      await ejecutarEleccion(paso, ejecucion);
      break;

    case 'juego':
      await ejecutarMinijuego(paso, ejecucion);
      break;

    // Solo se ven o se oyen: al saltar la escena, se omiten.
    case 'linea': {
      if (estaEnModoRapido(ejecucion)) return;
      const textoCompleto = completarTexto(paso.texto, estado.actual);
      await esperarOCancelar(acciones.decirLinea(paso, textoCompleto, senal), senal);
      break;
    }
    case 'efecto':
      if (estaEnModoRapido(ejecucion)) return;
      await esperarOCancelar(acciones.reproducirEfecto(paso, senal), senal);
      break;
    case 'espera':
      if (estaEnModoRapido(ejecucion)) return;
      await esperarOCancelar(acciones.esperar(paso.esperaEnSegundos, senal), senal);
      break;
    case 'sonido':
      if (estaEnModoRapido(ejecucion)) return;
      acciones.tocarSonido(paso.clave);
      break;
    case 'video':
      if (estaEnModoRapido(ejecucion)) return;
      await esperarOCancelar(acciones.reproducirVideo(paso.clavePorIdioma, senal), senal);
      break;

    // Tardan y dejan algo cambiado: al saltar la escena, dejan su resultado final de una vez.
    case 'camina': {
      // Sin `quien`, camina el jugador; la validación garantiza que entonces el nivel tiene jugador.
      const personaje = paso.personaje ?? ejecucion.contenido.jugador!.personaje;
      await tardarODejarElResultado(ejecucion, {
        tardar: () => acciones.caminar(personaje, paso.punto, senal),
        dejarElResultado: () => acciones.colocar(personaje, paso.punto),
      });
      break;
    }
    case 'camara':
      await tardarODejarElResultado(ejecucion, {
        tardar: () => acciones.moverCamara(paso, senal),
        dejarElResultado: () => acciones.cortarCamara(paso.destino),
      });
      break;
    case 'fundido':
      await tardarODejarElResultado(ejecucion, {
        tardar: () => acciones.fundir(paso, senal),
        dejarElResultado: () => acciones.dejarFundido(paso.sentido),
      });
      break;
    case 'anima':
      // Una animación que pasa una sola vez solo se ve: al saltar, se omite.
      // Una que se repite deja al personaje con otro dibujo: ocurre igual, y termina en cuanto el dibujo se ve.
      if (estaEnModoRapido(ejecucion) && !paso.repite) return;
      await acciones.animar(paso, senal);
      break;

    // Ocurren de una vez: igual a ritmo normal y al saltar la escena.
    case 'mira':
      acciones.mirar(paso);
      break;
    case 'aparece':
      await acciones.aparecer(paso);
      break;
    case 'desaparece':
      acciones.desaparecer(paso.personaje);
      break;
    case 'musica':
      acciones.ponerMusica(paso.clave);
      break;
    case 'sale':
      acciones.pedirSalida(paso.destino);
      break;
    case 'acompana':
      acciones.cambiarAcompanante(paso.personaje);
      break;
  }
}

/** Las dos formas de ejecutar un paso que tarda. */
interface FormasDeUnPasoQueTarda {
  /** A ritmo normal: la acción completa, que debe terminar en cuanto la señal de la ejecución se dispara. */
  readonly tardar: () => Promise<void>;
  /** Cómo queda todo cuando la acción ya terminó, sin esperar nada. */
  readonly dejarElResultado: () => void;
}

/**
 * A ritmo normal ejecuta la acción completa. Si la escena se salta, antes de empezar o a la mitad,
 * deja el resultado final: así el nivel queda igual que si la escena se hubiera visto entera.
 */
async function tardarODejarElResultado(ejecucion: EjecucionDePasos, formas: FormasDeUnPasoQueTarda): Promise<void> {
  if (!estaEnModoRapido(ejecucion)) {
    await esperarOCancelar(formas.tardar(), ejecucion.senal);
  }
  if (estaEnModoRapido(ejecucion)) {
    formas.dejarElResultado();
  }
}

async function ejecutarSecuencia(nombre: string, ejecucion: EjecucionDePasos): Promise<void> {
  const pasos = ejecucion.contenido.secuencias[nombre]!; // la validación garantiza que la secuencia existe
  await ejecutarPasos(pasos, ejecucion);
}

/** Empieza todos los pasos a la vez y termina cuando el último de ellos terminó. */
async function ejecutarJuntos(paso: PasoDeJuntos, ejecucion: EjecucionDePasos): Promise<void> {
  const pasosEnCurso: Promise<void>[] = [];
  for (const pasoInterno of paso.pasos) {
    pasosEnCurso.push(ejecutarPaso(pasoInterno, ejecucion));
  }
  await Promise.all(pasosEnCurso);
}

async function ejecutarEleccion(paso: PasoDeEleccion, ejecucion: EjecucionDePasos): Promise<void> {
  const { acciones, estado, senal } = ejecucion;
  // Elegir necesita al jugador: en una escena que se salta no se pregunta nada.
  if (estaEnModoRapido(ejecucion)) return;

  const opcionesVisibles = paso.opciones.filter((opcion) => {
    return opcion.condicion === undefined || cumpleCondicion(opcion.condicion, estado.actual);
  });
  // Sin opciones que mostrar no hay nada que elegir: el paso se salta (la validación lo advierte).
  if (opcionesVisibles.length === 0) return;

  const pregunta = completarTexto(paso.pregunta, estado.actual);
  const espera = await esperarOCancelar(acciones.elegirOpcion(pregunta, opcionesVisibles, senal), senal);
  if (espera.tipo === 'cancelada') return;

  const opcionElegida = opcionesVisibles[espera.valor];
  if (opcionElegida === undefined) {
    throw new Error(
      `[escenario-engine] se eligió la opción ${espera.valor}, pero solo había ${opcionesVisibles.length}`,
    );
  }
  await ejecutarPasosOSecuencia(opcionElegida.alElegir, ejecucion);
}

async function ejecutarMinijuego(paso: PasoDeMinijuego, ejecucion: EjecucionDePasos): Promise<void> {
  const { acciones, senal } = ejecucion;
  // Un minijuego necesita al jugador: en una escena que se salta no se abre.
  if (estaEnModoRapido(ejecucion)) return;

  // Lo que el minijuego otorga ya quedó en el estado cuando `jugarMinijuego` termina: lo aplica la acción
  // antes de avisar al host que el minijuego se cerró (ver jugar-minijuego.ts).
  const espera = await esperarOCancelar(acciones.jugarMinijuego(paso.nombre, paso.config, senal), senal);
  if (espera.tipo === 'cancelada') return;
  const resultado = espera.valor;
  if (ejecucion.alVolver === undefined) return;

  const loQueSigue = resultado.exito ? ejecucion.alVolver.siLogrado : ejecucion.alVolver.siNo;
  // Se quita `alVolver` para que un minijuego abierto desde estos pasos no vuelva a dispararlo.
  await ejecutarPasosOSecuencia(loQueSigue, { ...ejecucion, alVolver: undefined });
}
