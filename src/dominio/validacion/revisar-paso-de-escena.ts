// Revisa los pasos de escena (los que mueven personajes y cámara): que exista lo que nombran dentro del contenido.
// Lo que nombran del mapa (puntos) y de los assets (animaciones, sonidos, videos) se revisa aparte,
// al cruzar el contenido con el mapa y con los assets.

import { CAMARA_AL_JUGADOR } from '#escenario/dominio/escenas/paso';
import type { Paso, PasoDeCamara } from '#escenario/dominio/escenas/paso';
import type { Revision } from './revision.ts';

export function revisarPasoDeEscena(paso: Paso, ruta: string, revision: Revision): void {
  switch (paso.tipo) {
    // `anima` no se revisa aquí: también puede nombrar un objeto del decorado, y eso solo lo sabe el mapa.
    case 'mira':
    case 'aparece':
      revisarPersonaje(paso.personaje, ruta, revision);
      break;

    case 'desaparece':
      revisarPersonaje(paso.personaje, ruta, revision);
      revisarQueNoSeaElJugador(paso.personaje, ruta, revision);
      break;

    case 'camara':
      revisarDestinoDeCamara(paso, ruta, revision);
      break;

    case 'acompana':
      revisarAcompanante(paso.personaje, ruta, revision);
      break;

    default:
      break; // los demás pasos no son de escena, o no nombran nada del contenido
  }
}

function revisarPersonaje(personaje: string, ruta: string, revision: Revision): void {
  if (!Object.hasOwn(revision.contenido.meta.personajes, personaje)) {
    revision.diagnostico.errores.push(`${ruta}: el personaje "${personaje}" no existe en meta.personajes`);
  }
}

/** El control libre necesita a su personaje en el escenario todo el tiempo. */
function revisarQueNoSeaElJugador(personaje: string, ruta: string, revision: Revision): void {
  const jugador = revision.contenido.jugador;
  if (jugador !== undefined && jugador.personaje === personaje) {
    revision.diagnostico.errores.push(
      `${ruta}: "desaparece": "${personaje}" no se puede usar: es el personaje del jugador y debe seguir en el escenario`,
    );
  }
}

/** Quien acompaña al jugador es un personaje que no es el propio jugador, en un nivel que tiene jugador. */
function revisarAcompanante(personaje: string | undefined, ruta: string, revision: Revision): void {
  const jugador = revision.contenido.jugador;
  if (jugador === undefined) {
    revision.diagnostico.errores.push(`${ruta}: "acompana" no se puede usar: el nivel no tiene jugador a quien acompañar`);
    return;
  }
  // Sin personaje (`"acompana": null`) el paso solo dice que ya nadie acompaña: no hay nada más que revisar.
  if (personaje === undefined) return;

  revisarPersonaje(personaje, ruta, revision);
  if (personaje === jugador.personaje) {
    revision.diagnostico.errores.push(`${ruta}: "acompana": "${personaje}" es el personaje del jugador: no puede acompañarse a sí mismo`);
  }
}

/** La cámara va a un plano con nombre, a un personaje, o vuelve al jugador. */
function revisarDestinoDeCamara(paso: PasoDeCamara, ruta: string, revision: Revision): void {
  const contenido = revision.contenido;

  if (paso.destino === CAMARA_AL_JUGADOR) {
    if (contenido.jugador === undefined) {
      revision.diagnostico.errores.push(`${ruta}: "camara": "jugador" no se puede usar: el nivel no tiene jugador`);
    }
    return;
  }

  const esUnPlano = Object.hasOwn(contenido.mundo.planos, paso.destino);
  const esUnPersonaje = Object.hasOwn(contenido.meta.personajes, paso.destino);
  if (!esUnPlano && !esUnPersonaje) {
    revision.diagnostico.errores.push(
      `${ruta}: "camara": "${paso.destino}" no es un plano de mundo.planos, ni un personaje, ni "jugador"`,
    );
  }
}
