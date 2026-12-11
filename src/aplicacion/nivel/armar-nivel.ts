// Arma un nivel: lo monta en el escenario y crea todas sus piezas (estado, cámara, escenas, control del jugador,
// señales), ya conectadas entre sí. Ponerlo en marcha es cosa de jugar-nivel.ts.

import { crearEstadoDeNivel } from '../../dominio/estado/estado.ts';
import type { Punto } from '../../dominio/mundo/geometria.ts';
import type { Nivel } from '../../dominio/nivel/nivel.ts';
import { crearMapaDeCaminos } from '../../dominio/mundo/rejilla-de-caminos.ts';
import type { MapaDeCaminos } from '../../dominio/mundo/rejilla-de-caminos.ts';
import { DISTANCIA_DEL_ACOMPANANTE_POR_DEFECTO_EN_METROS } from '../../dominio/mundo/seguir.ts';
import { crearTerreno } from '../../dominio/mundo/terreno.ts';
import { completarTexto } from '../../dominio/dialogos/texto-con-variables.ts';
import type { Escenario } from '../../puertos/escenario.ts';
import { Acompanante } from '../exploracion/acompanante.ts';
import { avisarDeLaCarga } from './avisar-de-la-carga.ts';
import { CamaraDeEscena } from '../camara/camara-de-escena.ts';
import { Cercania } from '../exploracion/cercania.ts';
import { ComentariosDeZona } from '../exploracion/comentarios-de-zona.ts';
import { decirLinea } from '../dialogos/decir-linea.ts';
import { buscarCuadrosDeAsset, buscarDireccionDeAsset } from './direccion-de-asset.ts';
import { EscenasDelNivel } from '../escenas/escenas-del-nivel.ts';
import { EstadoEnJuego } from '../../dominio/estado/estado-en-juego.ts';
import { Exploracion } from '../exploracion/exploracion.ts';
import { FlechaDeSalida } from '../exploracion/flecha-de-salida.ts';
import { FundidoDePantalla } from '../escenas/fundido-de-pantalla.ts';
import type { AvisosDelNivel, PedidoDeJuego, PuertosParaJugar } from './nivel-en-juego.ts';
import type { PiezasDeEscena } from '../dialogos/piezas-de-escena.ts';
import {
  crearImagenDeEscena,
  prepararEscenografia,
  prepararImagenesDeEscenas,
  prepararPersonajes,
} from './preparar-escena.ts';
import { Reparto } from './reparto.ts';
import { SalidaDelNivel } from '../exploracion/salida-del-nivel.ts';
import { SenalesDePendientes } from '../exploracion/senales-de-pendientes.ts';
import { VisibilidadDelDecorado } from './visibilidad-del-decorado.ts';
import { VocesDelNivel } from '../audio/voces-del-nivel.ts';

/** Un nivel con todas sus piezas ya creadas y conectadas entre sí, listo para ponerse en marcha. */
export interface NivelArmado {
  readonly nivel: Nivel;
  readonly reparto: Reparto;
  readonly estado: EstadoEnJuego;
  /** El centro del mapa: a donde mira la cámara en un nivel sin jugador. */
  readonly centroDelLugar: Punto;
  /** El control libre del jugador. `undefined` en un nivel sin jugador. */
  readonly exploracion: Exploracion | undefined;
  /** Quien sigue al jugador mientras explora. `undefined` en un nivel sin jugador. */
  readonly acompanante: Acompanante | undefined;
  readonly camara: CamaraDeEscena;
  /** Los diálogos y las cinemáticas. */
  readonly escenas: EscenasDelNivel;
  readonly comentarios: ComentariosDeZona;
  readonly salida: SalidaDelNivel;
  readonly flecha: FlechaDeSalida;
  readonly cercania: Cercania;
  /** Esconde y muestra el decorado que lleva `visibleCuando`. */
  readonly visibilidad: VisibilidadDelDecorado;
  /** Las estrellitas sobre lo que todavía está pendiente (`senal` de un NPC o interactivo). */
  readonly senales: SenalesDePendientes;
  /** Las voces que piden los minijuegos y el host, con sus avisos de lo que falta (una vez por nivel). */
  readonly voces: VocesDelNivel;
}

/** Lo que casi todas las piezas de un nivel necesitan para crearse. */
interface BaseDelNivel {
  /** El terreno del nivel y su rejilla: con ellos el jugador y los pasos `camina` rodean lo que estorba. */
  readonly caminos: MapaDeCaminos;
  readonly pedido: PedidoDeJuego;
  readonly puertos: PuertosParaJugar;
  readonly avisos: AvisosDelNivel;
  readonly reparto: Reparto;
  readonly estado: EstadoEnJuego;
  readonly centroDelLugar: Punto;
}

/** La promesa termina cuando el nivel ya se ve en el escenario y todas sus piezas existen. */
export async function armarNivel(
  pedido: PedidoDeJuego,
  puertos: PuertosParaJugar,
  avisos: AvisosDelNivel,
): Promise<NivelArmado> {
  const { nivel } = pedido;
  const { escenario, interfaz } = puertos;
  const reparto = await montarNivel(pedido, escenario);

  const estadoInicial = crearEstadoDeNivel(nivel.contenido.estado, pedido.variablesGuardadas);
  const estado: EstadoEnJuego = new EstadoEnJuego(
    estadoInicial,
    (objetivo) => avisos.alCumplirObjetivo(objetivo),
    (cambios) => avisos.alCambiarElEstado(cambios, estado.actual),
  );
  const centroDelLugar = { x: nivel.mundo.anchoEnMetros / 2, y: nivel.mundo.profundidadEnMetros / 2 };
  // La rejilla se calcula una sola vez por nivel: el piso y el decorado no cambian mientras se juega.
  const caminos = crearMapaDeCaminos(crearTerreno(nivel.mundo));
  const base: BaseDelNivel = { caminos, pedido, puertos, avisos, reparto, estado, centroDelLugar };

  const escena = crearPiezasDeEscena(base);
  const exploracion = crearExploracion(nivel, reparto, caminos);
  const acompanante = crearAcompanante(nivel, reparto, caminos);
  const comentarios = crearComentarios(base, escena);
  const camara = crearCamara(base);
  const escenas = crearEscenas(base, { escena, camara, comentarios, exploracion, acompanante });
  const visibilidad = new VisibilidadDelDecorado({ decorado: nivel.mundo.decorado, estado, escenario });
  // Antes del primer cuadro: lo que empieza escondido no debe asomarse ni un instante.
  visibilidad.actualizar();

  return {
    nivel,
    reparto,
    estado,
    centroDelLugar,
    exploracion,
    acompanante,
    camara,
    escenas,
    comentarios,
    salida: new SalidaDelNivel({
      nivel,
      estado,
      conversacion: escenas.conversacion,
      alSalir: (destino) => avisos.alSalir(destino),
    }),
    flecha: new FlechaDeSalida({ nivel, estado, escenario, interfaz }),
    cercania: new Cercania({ nivel, reparto, escenario, interfaz, acompanante, estado }),
    visibilidad,
    senales: new SenalesDePendientes({ nivel, estado, reparto, escenario, interfaz }),
    voces: escena.voces,
  };
}

/** Lo que comparten las acciones que hacen que un paso se vea y se oiga. */
function crearPiezasDeEscena(base: BaseDelNivel): PiezasDeEscena {
  const { pedido, puertos, avisos } = base;
  const nivel = pedido.nivel;
  return {
    contenido: nivel.contenido,
    puntos: nivel.mundo.puntos,
    decorado: nivel.mundo.decorado,
    caminos: base.caminos,
    centroDelLugar: base.centroDelLugar,
    idiomaBase: pedido.idiomaBase,
    escenario: puertos.escenario,
    interfaz: puertos.interfaz,
    audio: puertos.audio,
    reloj: puertos.reloj,
    azar: puertos.azar,
    reparto: base.reparto,
    estado: base.estado,
    minijuegos: pedido.minijuegos,
    direccionDeAsset: (clave) => buscarDireccionDeAsset(clave, nivel.assets, pedido.ubicacion),
    // Una por nivel: así los avisos de lo que falta salen una vez en cada nivel (voces-del-nivel.ts).
    voces: new VocesDelNivel({
      personajes: nivel.contenido.meta.personajes,
      direccionDeAsset: (clave) => buscarDireccionDeAsset(clave, nivel.assets, pedido.ubicacion),
    }),
    cuadrosDeAsset: (clave) => buscarCuadrosDeAsset(clave, nivel.assets, pedido.ubicacion),
    imagenDeAsset: (clave) => crearImagenDeEscena(clave, nivel, pedido.ubicacion),
    alVerPalabra: (palabra) => avisos.alVerPalabra(palabra),
    alEmpezarMinijuego: (nombre) => avisos.alEmpezarMinijuego(nombre),
    alTerminarMinijuego: (nombre, cierre) => avisos.alTerminarMinijuego(nombre, cierre),
  };
}

/** El control libre del jugador, o `undefined` si el nivel no tiene jugador. */
function crearExploracion(nivel: Nivel, reparto: Reparto, caminos: MapaDeCaminos): Exploracion | undefined {
  const jugador = nivel.contenido.jugador;
  if (jugador === undefined) return undefined;

  return new Exploracion({
    reparto,
    caminos,
    idDelJugador: jugador.personaje,
    velocidadEnMetrosPorSegundo: jugador.velocidadEnMetrosPorSegundo,
  });
}

/** Quien sigue al jugador mientras explora, o `undefined` si el nivel no tiene jugador. */
function crearAcompanante(nivel: Nivel, reparto: Reparto, caminos: MapaDeCaminos): Acompanante | undefined {
  const jugador = nivel.contenido.jugador;
  if (jugador === undefined) return undefined;

  return new Acompanante({
    reparto,
    caminos,
    idDelJugador: jugador.personaje,
    velocidadEnMetrosPorSegundo: jugador.velocidadEnMetrosPorSegundo,
    distanciaEnMetros: jugador.distanciaDelAcompananteEnMetros ?? DISTANCIA_DEL_ACOMPANANTE_POR_DEFECTO_EN_METROS,
    idDelAcompananteInicial: jugador.acompanante,
  });
}

/** Los comentarios que el jugador dice al entrar a una zona: se dicen como una línea que no detiene el juego. */
function crearComentarios(base: BaseDelNivel, escena: PiezasDeEscena): ComentariosDeZona {
  const nivel = base.pedido.nivel;
  return new ComentariosDeZona({
    contenido: nivel.contenido,
    zonas: nivel.mundo.zonas,
    azar: base.puertos.azar,
    decirComentario(linea, senal) {
      const textoCompleto = completarTexto(linea.texto, base.estado.actual);
      return decirLinea({ paso: linea, textoCompleto, seCierraConUnToque: false }, senal, escena);
    },
    alFallar: (error) => base.avisos.alFallar(error),
    alEmpezarComentario: (zona) => base.avisos.alEmpezarDialogo({ origen: 'comentario', id: zona }),
    alTerminarComentario: (zona) => base.avisos.alTerminarDialogo({ origen: 'comentario', id: zona }),
  });
}

function crearCamara(base: BaseDelNivel): CamaraDeEscena {
  const nivel = base.pedido.nivel;
  return new CamaraDeEscena({
    escenario: base.puertos.escenario,
    reparto: base.reparto,
    contenido: nivel.contenido,
    puntos: nivel.mundo.puntos,
    decorado: nivel.mundo.decorado,
    centroDelLugar: base.centroDelLugar,
    conMenosMovimiento: base.pedido.conMenosMovimiento ?? false,
  });
}

/** Las piezas del nivel que las escenas necesitan además de la base. */
interface PiezasParaLasEscenas {
  readonly escena: PiezasDeEscena;
  readonly camara: CamaraDeEscena;
  readonly comentarios: ComentariosDeZona;
  readonly exploracion: Exploracion | undefined;
  readonly acompanante: Acompanante | undefined;
}

/** Los diálogos y las cinemáticas del nivel. */
function crearEscenas(base: BaseDelNivel, piezas: PiezasParaLasEscenas): EscenasDelNivel {
  const { pedido, puertos } = base;
  const nivel = pedido.nivel;
  return new EscenasDelNivel({
    escena: piezas.escena,
    nivel,
    camara: piezas.camara,
    fundido: pedido.fundido ?? new FundidoDePantalla(puertos.interfaz, puertos.reloj),
    video: puertos.video,
    cinematicasEnCodigo: pedido.cinematicasEnCodigo ?? {},
    avisos: base.avisos,
    cambiarAcompanante: (personaje) => {
      // La validación garantiza que el paso `acompana` solo se usa en un nivel con jugador.
      if (piezas.acompanante !== undefined) {
        piezas.acompanante.cambiar(personaje);
      }
    },
    alEmpezarUnaEscena: () => {
      // Un comentario nunca se encima con una escena: al empezar una, el comentario se calla.
      piezas.comentarios.callar();
      // Y el jugador no sigue caminando hacia el lugar que había tocado.
      if (piezas.exploracion !== undefined) {
        piezas.exploracion.detener();
      }
      // Ni su acompañante: durante la escena lo mueven los pasos, no el seguir al jugador.
      if (piezas.acompanante !== undefined) {
        piezas.acompanante.detener();
      }
    },
  });
}

/**
 * Monta en el escenario lo que se ve de un nivel: la escenografía y los personajes que están desde el principio.
 * También descarga por adelantado las imágenes que las escenas usarán después y, si se pidió, avisa del avance.
 * La promesa termina cuando todo cargó, con el reparto de los personajes que ya están en el escenario.
 */
async function montarNivel(pedido: PedidoDeJuego, escenario: Escenario): Promise<Reparto> {
  const { nivel, ubicacion } = pedido;
  const escenografia = prepararEscenografia(nivel, ubicacion);
  const personajes = prepararPersonajes(nivel, ubicacion);
  const imagenesDeEscenas = prepararImagenesDeEscenas(nivel, ubicacion);

  let dejarDeAvisarDeLaCarga = (): void => {};
  if (pedido.alCargar !== undefined) {
    const imagenes = { escenografia, personajes, imagenesDeEscenas };
    dejarDeAvisarDeLaCarga = avisarDeLaCarga(imagenes, escenario, pedido.alCargar);
  }

  const reparto = new Reparto(escenario);
  try {
    await escenario.montar(escenografia);
    // Así el escenario sabe a quién no debe tapar el decorado que queda cerca de la cámara.
    escenario.marcarJugador(nivel.contenido.jugador?.personaje);
    // Todas las imágenes de personajes se piden a la vez, para que la carga dure lo que dura la más lenta.
    await Promise.all(personajes.map((personaje) => reparto.agregar(personaje)));
    // Lo que las escenas usarán más tarde se descarga desde ahora, para que aparezca sin demora cuando le toque.
    await escenario.precargar(imagenesDeEscenas);
  } finally {
    dejarDeAvisarDeLaCarga();
  }
  return reparto;
}
