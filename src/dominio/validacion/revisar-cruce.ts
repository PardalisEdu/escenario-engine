// Cruza el mapa (el DÓNDE) con el contenido (el QUÉ PASA): lo que uno nombra debe existir en el otro.
//
// - Cada NPC del mapa es un personaje del contenido. Su diálogo es opcional: sin él, no se puede tocar.
// - Cada diálogo de `npcs` es de alguien que está en el mapa o que entra después con un paso `aparece`.
// - Cada diálogo de `interactivos` tiene su objeto en el mapa, y cada objeto con id su diálogo, salvo que
//   el id solo esté para nombrarlo desde un plano de cámara o un paso `anima` (entonces no se puede tocar).
// - Hay piso, y si el nivel tiene jugador, exactamente un inicio dentro del piso.
// - Los puntos de los pasos `camina`, los grupos de las zonas y la salida existen en los dos lados.
// - La condición `visibleCuando` de un objeto del decorado usa variables que el contenido declara.
//
// Lo que nombran los pasos de escena, los planos y las cinemáticas se cruza en revisar-cruce-de-escena.ts.

import type { Contenido } from '#escenario/dominio/nivel/contenido';
import type { Diagnostico } from './diagnostico.ts';
import { puntoDentroDePoligono } from '#escenario/dominio/mundo/geometria';
import type { Mundo } from '#escenario/dominio/mundo/mundo';
import type { PasoDeCaminata } from '#escenario/dominio/escenas/paso';
import { recorrerPasos } from '#escenario/dominio/escenas/recorrer-pasos';
import { revisarCruceDeEscena } from './revisar-cruce-de-escena.ts';
import { reunirVariablesDeclaradas, revisarCondicion } from './revisar-variables.ts';

export function revisarCruce(contenido: Contenido, mundo: Mundo, diagnostico: Diagnostico): void {
  revisarNpcsDelMapa(contenido, mundo, diagnostico);
  const npcs = reunirNpcsDelNivel(contenido, mundo);
  revisarDialogosDeNpcs(contenido, npcs, diagnostico);
  revisarInteractivos(contenido, mundo, diagnostico);
  revisarPisoEInicio(contenido, mundo, diagnostico);
  revisarZonas(contenido, mundo, diagnostico);
  revisarSalida(contenido, mundo, diagnostico);
  revisarVisibilidadDelDecorado(contenido, mundo, diagnostico);
  // El jugador puede actuar en una escena aunque no sea un NPC con diálogo.
  const personajesEnEscena = new Set(npcs);
  if (contenido.jugador !== undefined) {
    personajesEnEscena.add(contenido.jugador.personaje);
  }
  revisarCruceDeEscena({ contenido, mundo, personajesEnEscena, diagnostico });

  recorrerPasos(contenido, {
    alVerPaso(paso, ruta) {
      if (paso.tipo === 'camina') {
        revisarDestinoDeCaminata(paso, ruta, mundo, diagnostico);
      }
    },
  });
}

function revisarNpcsDelMapa(contenido: Contenido, mundo: Mundo, diagnostico: Diagnostico): void {
  for (const id of Object.keys(mundo.npcs)) {
    if (!Object.hasOwn(contenido.meta.personajes, id)) {
      const npc = mundo.npcs[id]!; // `id` viene de `Object.keys`, así que existe
      diagnostico.errores.push(`mapa: ${npc.descripcion} (npc) tiene id "${id}", que no existe en meta.personajes`);
    }
  }
}

function revisarDialogosDeNpcs(contenido: Contenido, npcs: ReadonlySet<string>, diagnostico: Diagnostico): void {
  for (const id of Object.keys(contenido.npcs)) {
    if (!npcs.has(id)) {
      diagnostico.errores.push(
        `npcs.${id} no tiene un objeto con ese id en la capa "npcs" del mapa, ni entra con un paso "aparece"`,
      );
    }
  }
}

/** Los NPCs que empiezan en el mapa o entran más tarde con un paso `aparece`. */
function reunirNpcsDelNivel(contenido: Contenido, mundo: Mundo): Set<string> {
  const npcs = new Set(Object.keys(mundo.npcs));
  recorrerPasos(contenido, {
    alVerPaso(paso) {
      if (paso.tipo === 'aparece') {
        npcs.add(paso.personaje);
      }
    },
  });
  return npcs;
}

function revisarInteractivos(contenido: Contenido, mundo: Mundo, diagnostico: Diagnostico): void {
  const idsEnElMapa = new Set<string>();
  const idsQueSeNombran = reunirIdsQueSeNombran(contenido);

  for (const objeto of mundo.decorado) {
    if (objeto.id === undefined) continue;
    if (idsEnElMapa.has(objeto.id)) {
      diagnostico.errores.push(`mapa: ${objeto.descripcion} (decorado) repite el id "${objeto.id}" de otro objeto`);
    }
    idsEnElMapa.add(objeto.id);
    if (!Object.hasOwn(contenido.interactivos, objeto.id) && !idsQueSeNombran.has(objeto.id)) {
      diagnostico.errores.push(
        `mapa: ${objeto.descripcion} (decorado) tiene id "${objeto.id}", que no existe en interactivos`,
      );
    }
  }
  for (const id of Object.keys(contenido.interactivos)) {
    if (!idsEnElMapa.has(id)) {
      diagnostico.errores.push(`interactivos.${id} no tiene un objeto con ese id en la capa "decorado" del mapa`);
    }
  }
}

/**
 * Los nombres que usan los planos de cámara (`mira`) y los pasos `anima`. Un objeto del decorado puede llevar
 * id solo para eso: así se puede mirar o animar sin que se pueda tocar.
 */
function reunirIdsQueSeNombran(contenido: Contenido): Set<string> {
  const nombres = new Set<string>();
  for (const plano of Object.values(contenido.mundo.planos)) {
    nombres.add(plano.mira);
  }
  recorrerPasos(contenido, {
    alVerPaso(paso) {
      if (paso.tipo === 'anima') {
        nombres.add(paso.personaje);
      }
    },
  });
  return nombres;
}

function revisarPisoEInicio(contenido: Contenido, mundo: Mundo, diagnostico: Diagnostico): void {
  if (mundo.pisos.length === 0) {
    diagnostico.errores.push('mapa: la capa "piso" necesita al menos un polígono por donde caminar');
  }

  const inicios = mundo.iniciosDelJugador;
  if (contenido.jugador === undefined) {
    if (inicios.length > 0) {
      diagnostico.advertencias.push('mapa: hay un objeto inicioJugador, pero el contenido no tiene "jugador"; se ignora');
    }
    return;
  }

  if (inicios.length !== 1) {
    diagnostico.errores.push(
      `mapa: el nivel tiene jugador, así que la capa "interaccion" necesita exactamente un objeto de clase ` +
        `inicioJugador (hay ${inicios.length})`,
    );
    return;
  }
  const inicio = inicios[0]!; // acabamos de comprobar que hay exactamente uno
  const estaSobreElPiso = mundo.pisos.some((piso) => puntoDentroDePoligono(inicio.posicion, piso));
  if (!estaSobreElPiso) {
    diagnostico.errores.push(
      `mapa: ${inicio.descripcion} (inicioJugador) debe estar dentro de un polígono de la capa "piso"`,
    );
  }
}

function revisarZonas(contenido: Contenido, mundo: Mundo, diagnostico: Diagnostico): void {
  for (const nombre of Object.keys(mundo.zonas)) {
    const zona = mundo.zonas[nombre]!; // `nombre` viene de `Object.keys`, así que existe
    if (zona.grupo !== undefined && !Object.hasOwn(contenido.comentarios, zona.grupo)) {
      diagnostico.errores.push(
        `mapa: ${zona.descripcion} (zona) usa el grupo "${zona.grupo}", que no existe en comentarios`,
      );
    }
  }
}

function revisarSalida(contenido: Contenido, mundo: Mundo, diagnostico: Diagnostico): void {
  if (contenido.salida !== undefined && mundo.salida === undefined) {
    diagnostico.errores.push('salida: falta un objeto de clase salida en la capa "interaccion" del mapa');
  }
  if (contenido.salida === undefined && mundo.salida !== undefined) {
    diagnostico.advertencias.push(
      `mapa: ${mundo.salida.descripcion} (salida) no hace nada: el contenido no tiene la sección "salida"`,
    );
  }
}

/** Las condiciones `visibleCuando` del mapa se escriben igual que las del contenido y usan sus variables. */
function revisarVisibilidadDelDecorado(contenido: Contenido, mundo: Mundo, diagnostico: Diagnostico): void {
  const revision = { contenido, variablesDeclaradas: reunirVariablesDeclaradas(contenido), diagnostico };
  for (const objeto of mundo.decorado) {
    if (objeto.visibleCuando === undefined) continue;
    revisarCondicion(objeto.visibleCuando, `mapa: ${objeto.descripcion} (decorado).visibleCuando`, revision);
    // El piso por donde se camina se calcula una sola vez por nivel: esconder algo no abre el paso.
    if (objeto.clase === 'parado') {
      diagnostico.advertencias.push(
        `mapa: ${objeto.descripcion} (decorado) es "parado" y lleva visibleCuando: ` +
          'mientras no se ve, su huella sigue bloqueando el paso',
      );
    }
  }
}

/** El destino de una caminata es un punto del mapa. Que quien camina esté en el escenario se revisa aparte. */
function revisarDestinoDeCaminata(paso: PasoDeCaminata, ruta: string, mundo: Mundo, diagnostico: Diagnostico): void {
  if (!Object.hasOwn(mundo.puntos, paso.punto)) {
    diagnostico.errores.push(`camina "${paso.punto}" en ${ruta}: no hay un punto con ese nombre en el mapa`);
  }
}
