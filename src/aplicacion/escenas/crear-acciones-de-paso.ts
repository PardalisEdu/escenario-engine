// Reúne las acciones que el ejecutor de pasos necesita (ver acciones-de-paso.ts),
// cada una con las piezas del nivel ya puestas. Las acciones largas viven en su archivo (decir-linea.ts,
// caminar-en-escena.ts, animar-en-escena.ts…); las cortas (aparecer, mirar, música, sonido, video) están aquí.

import type { Punto } from '#escenario/dominio/mundo/geometria';
import type { Idioma } from '#escenario/dominio/dialogos/idioma';
import type { PasoDeAparicion, PasoDeMirada } from '#escenario/dominio/escenas/paso';
import type { AccionesDePaso } from './acciones-de-paso.ts';
import { animarEnEscena } from './animar-en-escena.ts';
import { caminarEnEscena, colocarEnEscena } from './caminar-en-escena.ts';
import { decirLinea } from '#escenario/aplicacion/dialogos/decir-linea';
import { elegirOpcion } from '#escenario/aplicacion/dialogos/elegir-opcion';
import { jugarMinijuego } from '#escenario/aplicacion/minijuegos/jugar-minijuego';
import type { PiezasDeDireccion } from './piezas-de-direccion.ts';
import { reproducirEfecto } from './reproducir-efecto.ts';

export function crearAccionesDePaso(piezas: PiezasDeDireccion): AccionesDePaso {
  const escena = piezas.escena;
  return {
    decirLinea(linea, textoCompleto, senal) {
      return decirLinea({ paso: linea, textoCompleto, seCierraConUnToque: true }, senal, escena);
    },
    elegirOpcion(pregunta, opciones, senal) {
      return elegirOpcion({ pregunta, opciones }, senal, escena);
    },
    reproducirEfecto(efecto, senal) {
      return reproducirEfecto(efecto, senal, escena);
    },
    caminar(personaje, punto, senal) {
      return caminarEnEscena({ personaje, punto }, senal, escena);
    },
    colocar(personaje, punto) {
      colocarEnEscena({ personaje, punto }, escena);
    },
    jugarMinijuego(nombre, config, senal) {
      return jugarMinijuego({ nombre, config }, senal, escena);
    },
    esperar(esperaEnSegundos, senal) {
      return escena.reloj.esperar(esperaEnSegundos, senal);
    },

    moverCamara(paso, senal) {
      return piezas.camara.viajarA(paso.destino, paso.duracionEnSegundos, senal);
    },
    cortarCamara(destino) {
      piezas.camara.cortarA(destino);
    },
    mirar(paso) {
      mirarEnEscena(paso, piezas);
    },
    animar(paso, senal) {
      return animarEnEscena(paso, senal, piezas);
    },
    aparecer(paso) {
      return aparecerEnEscena(paso, piezas);
    },
    desaparecer(personaje) {
      escena.reparto.quitar(personaje);
    },
    ponerMusica(clave) {
      // Una música que no está en los assets ya se advirtió al validar: sigue sonando la que había.
      const direccion = escena.direccionDeAsset(clave);
      if (direccion !== undefined) {
        escena.audio.ponerMusica(direccion);
      }
    },
    tocarSonido(clave) {
      // Un sonido que no está en los assets ya se advirtió al validar: no suena.
      const direccion = escena.direccionDeAsset(clave);
      if (direccion !== undefined) {
        escena.audio.tocar(direccion);
      }
    },
    fundir(paso, senal) {
      return piezas.fundido.fundir(paso.sentido, paso.duracionEnSegundos, senal);
    },
    dejarFundido(sentido) {
      piezas.fundido.dejar(sentido);
    },
    reproducirVideo(clavePorIdioma, senal) {
      return reproducirVideoEnEscena(clavePorIdioma, senal, piezas);
    },
    pedirSalida(destino) {
      piezas.pedirSalida(destino);
    },
    cambiarAcompanante(personaje) {
      piezas.cambiarAcompanante(personaje);
    },
  };
}

/**
 * Mete a un personaje al escenario, parado en un punto del mapa. Termina cuando su imagen ya cargó.
 * Si el personaje ya estaba en el escenario, solo lo pasa a ese punto.
 */
async function aparecerEnEscena(paso: PasoDeAparicion, piezas: PiezasDeDireccion): Promise<void> {
  const { reparto, contenido, puntos } = piezas.escena;
  const posicion = puntos[paso.punto]!; // la validación garantiza que el punto existe

  if (reparto.estaEnEscena(paso.personaje)) {
    reparto.mover(paso.personaje, posicion);
    return;
  }

  const personaje = contenido.meta.personajes[paso.personaje]!; // la validación garantiza que el personaje existe
  await reparto.agregar({
    id: paso.personaje,
    imagen: piezas.escena.imagenDeAsset(personaje.sprite),
    posicion,
    mira: 'derecha',
    // Igual que los personajes del mapa: se le puede hablar solo si tiene diálogo en el contenido.
    sePuedeTocar: Object.hasOwn(contenido.npcs, paso.personaje),
  });
}

/** Voltea a un personaje hacia otro personaje o hacia un punto del mapa. */
function mirarEnEscena(paso: PasoDeMirada, piezas: PiezasDeDireccion): void {
  const haciaDonde = buscarLugar(paso.hacia, piezas);
  if (haciaDonde !== undefined) {
    piezas.escena.reparto.mirarHacia(paso.personaje, haciaDonde);
  }
}

/** Dónde está un personaje o un punto del mapa, por su nombre. `undefined` si el personaje no está en escena. */
function buscarLugar(nombre: string, piezas: PiezasDeDireccion): Punto | undefined {
  const { reparto, contenido, puntos } = piezas.escena;
  if (Object.hasOwn(contenido.meta.personajes, nombre)) {
    return reparto.posicionDe(nombre);
  }
  if (Object.hasOwn(puntos, nombre)) {
    return puntos[nombre];
  }
  return undefined;
}

/**
 * Reproduce el video del idioma del sitio. Termina cuando el video acaba o cuando `senal` se dispara.
 * Si el video no existe o no se puede reproducir, avisa en la consola y termina: la escena sigue sin él.
 */
async function reproducirVideoEnEscena(
  clavePorIdioma: Readonly<Record<Idioma, string>>,
  senal: AbortSignal,
  piezas: PiezasDeDireccion,
): Promise<void> {
  const clave = clavePorIdioma[piezas.escena.idiomaBase];
  const direccion = piezas.escena.direccionDeAsset(clave);
  if (direccion === undefined) {
    // La validación garantiza que el video de un nivel existe; esto solo le pasa a una cinemática en código.
    console.warn(`[escenario-engine] no existe el video "${clave}" en los assets del nivel; la escena sigue sin él`);
    return;
  }

  const resultado = await piezas.video.reproducir(direccion, senal);
  if (resultado === 'no_se_pudo') {
    console.warn(`[escenario-engine] no se pudo reproducir el video "${clave}"; la escena sigue sin él`);
  }
}
