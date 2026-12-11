// `crearEscenario()`: la única puerta de entrada del motor en el navegador (docs/DISENO-3.0.md sección 4).
// Es la raíz de composición: el único lugar que crea los adaptadores del navegador y se los entrega a la aplicación.

import { VozSintetizada } from '#escenario/adaptadores/audio/voz-sintetizada';
import { AudioDelNavegador } from '#escenario/adaptadores/audio/audio-del-navegador';
import { ControlesDelTeclado } from '#escenario/adaptadores/dom/controles-del-teclado';
import {
  crearLienzo,
  leerDensidadDePantalla,
  leerSiSePrefiereMenosMovimiento,
  vigilarLaVisibilidadDeLaPagina,
} from '#escenario/adaptadores/dom/entorno-del-navegador';
import { InterfazDelNavegador } from '#escenario/adaptadores/dom/interfaz-del-navegador';
import { RelojDelNavegador } from '#escenario/adaptadores/dom/reloj-del-navegador';
import { VideoDelNavegador } from '#escenario/adaptadores/dom/video-del-navegador';
import { CargadorDeRed } from '#escenario/adaptadores/red/cargador-de-red';
import { EscenarioDeThree } from '#escenario/adaptadores/three/escenario-de-three';
import { JuegoEnCurso } from '#escenario/aplicacion/partida/juego-en-curso';
import { leerNivelPorJugar } from '#escenario/aplicacion/nivel/leer-nivel-por-jugar';
import type { FuenteDeNiveles, NivelPorJugar } from '#escenario/aplicacion/nivel/leer-nivel-por-jugar';
import type { HerramientasDeDepuracion } from '#escenario/aplicacion/nivel/nivel-en-juego';
import { validarNivel } from '#escenario/niveles/validar-nivel';
import { VolumenDelJuego } from '#escenario/aplicacion/audio/volumen-del-juego';
import { VozDelHost } from '#escenario/aplicacion/audio/voz-del-host';
import { VozEnOrden } from '#escenario/aplicacion/audio/voz-en-orden';
import { describirError, ErrorDeEscenario } from '#escenario/dominio/validacion/error-de-escenario';
import { leerPartida } from '#escenario/dominio/estado/partida';
import type { Partida } from '#escenario/dominio/estado/partida';
import { crearAvisosParaElHost, EmisorDeEventos } from './emisor-de-eventos.ts';
import type { Juego } from './juego.ts';
import { JuegoCreado } from './juego-creado.ts';
import type { AdaptadoresDelJuego } from './juego-creado.ts';
import type { OpcionesDeEscenario } from './opciones-de-escenario.ts';
import { PausaDelJuego } from './pausa-del-juego.ts';
import type { PanelDeDepuracion } from '#escenario/puertos/panel-de-depuracion';
import { revisarLoRecibido } from './revisar-opciones.ts';

/**
 * Crea el juego dentro de `elemento`, ocupando todo su tamaño.
 * La promesa termina cuando el nivel ya se puede jugar y rechaza con `ErrorDeEscenario`
 * si no pudo arrancar; `error.problemas` trae un mensaje por problema.
 *
 * @example
 * const juego = await crearEscenario(elemento, {
 *   niveles: { casa: '/niveles/casa/nivel.json', barrio: '/niveles/barrio/nivel.json' },
 *   nivel: 'casa',
 *   minijuegos: { Tortilleria },
 *   partida: partidaGuardada,
 * });
 * juego.on('guardar', (partida) => localStorage.setItem('pardalis:partida', JSON.stringify(partida)));
 */
export async function crearEscenario(elemento: HTMLElement, opcionesDelHost: OpcionesDeEscenario): Promise<Juego> {
  const opciones = revisarLoRecibido(elemento, opcionesDelHost);
  revisarQueNoSeCancelo(opciones);
  const cargador = new CargadorDeRed(opciones.origenesPermitidos ?? []);
  const fuente = crearFuenteDeNiveles(opciones, cargador);
  const partidaInicial = leerPartidaDelHost(opciones.partida);

  // Lo que depende de la red va antes de montar nada en la página: si el primer nivel está roto
  // o no se puede traer el panel de depuración, no queda nada a medias.
  const primerNivel = await leerNivelPorJugar(elegirPrimerNivel(opciones, partidaInicial), fuente);
  const crearPanelDeDepuracion = await importarPanelDeDepuracion(opciones);
  revisarQueNoSeCancelo(opciones);

  const adaptadores = crearAdaptadores(elemento, crearPanelDeDepuracion, opciones.proveedorDeVoz);
  const emisor = new EmisorDeEventos();
  // Todo lo que se dice pasa por una sola fila, también lo que dice el host con `juego.decir()`.
  const voz = new VozEnOrden(adaptadores.audio, adaptadores.reloj);
  const pausa = new PausaDelJuego(adaptadores.reloj, [voz, adaptadores.video]);
  const juegoEnCurso = crearJuegoEnCurso({
    opciones,
    cargador,
    fuente,
    partidaInicial,
    adaptadores,
    voz,
    pausa,
    emisor,
  });
  const dejarDeVigilarLaPagina = pausarAlOcultarLaPagina(opciones, pausa);
  const vozDelHost = new VozDelHost({
    voz,
    vocesDelNivel: () => juegoEnCurso.vocesDelNivel(),
  });
  const volumen = new VolumenDelJuego(voz);
  const juego = new JuegoCreado({
    juegoEnCurso,
    emisor,
    pausa,
    adaptadores,
    voz,
    vozDelHost,
    volumen,
    dejarDeVigilarLaPagina,
  });

  try {
    await empezarElPrimerNivel(primerNivel, opciones, { juego, juegoEnCurso, pausa, adaptadores });
  } catch (error) {
    // Si algo falla o se cancela a medio armar, no se deja nada montado en la página.
    juego.destruir();
    throw error;
  }
  return juego;
}

/** Arma el `JuegoEnCurso` con las opciones del host y los adaptadores ya creados. */
function crearJuegoEnCurso(piezas: {
  readonly opciones: OpcionesDeEscenario;
  readonly cargador: CargadorDeRed;
  readonly fuente: FuenteDeNiveles;
  readonly partidaInicial: Partida | undefined;
  readonly adaptadores: AdaptadoresDelJuego;
  readonly voz: VozEnOrden;
  readonly pausa: PausaDelJuego;
  readonly emisor: EmisorDeEventos;
}): JuegoEnCurso {
  const { opciones, adaptadores } = piezas;
  return new JuegoEnCurso({
    fuente: piezas.fuente,
    raizDeAssets: opciones.raizDeAssets,
    cargador: piezas.cargador,
    idiomaBase: opciones.idioma ?? 'es',
    minijuegos: opciones.minijuegos ?? {},
    cinematicasEnCodigo: opciones.cinematicas ?? {},
    conMenosMovimiento: leerSiSePrefiereMenosMovimiento(),
    alCargar: opciones.alCargar,
    depuracion: crearHerramientasDeDepuracion(adaptadores.panelDeDepuracion, piezas.pausa),
    // Los niveles usan la voz en fila en vez del audio del navegador.
    puertos: {
      escenario: adaptadores.escenario,
      interfaz: adaptadores.interfaz,
      audio: piezas.voz,
      video: adaptadores.video,
      controles: adaptadores.controles,
      reloj: adaptadores.reloj,
      azar: Math.random,
    },
    avisos: crearAvisosParaElHost(piezas.emisor),
    partidaInicial: piezas.partidaInicial,
  });
}

/**
 * Con `pausarAlOcultar` (por defecto, sí), el juego se detiene mientras la página no se ve.
 * Devuelve la función que deja de vigilarla; sin la opción, una que no hace nada.
 */
function pausarAlOcultarLaPagina(opciones: OpcionesDeEscenario, pausa: PausaDelJuego): () => void {
  if (opciones.pausarAlOcultar === false) {
    return () => {};
  }
  return vigilarLaVisibilidadDeLaPagina({
    alOcultarse: () => pausa.ocultarLaPagina(),
    alMostrarse: () => pausa.mostrarLaPagina(),
  });
}

/** Crea el panel de depuración dentro del elemento del juego. */
type CreadorDelPanelDeDepuracion = (elemento: HTMLElement) => PanelDeDepuracion;

/**
 * Con `depurar: true`, trae el panel de depuración y devuelve cómo crearlo; sin él, `undefined`.
 * Se importa hasta que se pide, para que el modo depuración no pese en producción.
 */
async function importarPanelDeDepuracion(
  opciones: OpcionesDeEscenario,
): Promise<CreadorDelPanelDeDepuracion | undefined> {
  if (opciones.depurar !== true) return undefined;
  const modulo = await import('#escenario/adaptadores/dom/panel-de-depuracion-del-navegador');
  return (elemento) => new modulo.PanelDeDepuracionDelNavegador(elemento);
}

function crearAdaptadores(
  elemento: HTMLElement,
  crearPanelDeDepuracion: CreadorDelPanelDeDepuracion | undefined,
  proveedor: OpcionesDeEscenario['proveedorDeVoz'],
): AdaptadoresDelJuego {
  // El escenario va primero: es el único que puede fallar al crearse (si el navegador no tiene WebGL),
  // y así no queda ningún otro adaptador escuchando el teclado sin que nadie lo destruya.
  const escenario = crearEscenarioDeThree(elemento);
  let panelDeDepuracion: PanelDeDepuracion | undefined;
  if (crearPanelDeDepuracion !== undefined) {
    panelDeDepuracion = crearPanelDeDepuracion(elemento);
  }
  return {
    escenario,
    reloj: new RelojDelNavegador(),
    audio: new AudioDelNavegador(proveedor === 'navegador' ? new VozSintetizada() : proveedor),
    controles: new ControlesDelTeclado(),
    video: new VideoDelNavegador(elemento),
    interfaz: new InterfazDelNavegador(elemento),
    panelDeDepuracion,
  };
}

/** Con el panel de depuración, la cámara libre puede pausar el juego mientras se encuadra un plano. */
function crearHerramientasDeDepuracion(
  panel: PanelDeDepuracion | undefined,
  pausa: PausaDelJuego,
): HerramientasDeDepuracion | undefined {
  if (panel === undefined) return undefined;
  return {
    panel,
    pausarElJuego: () => pausa.pausar(),
    reanudarElJuego: () => pausa.reanudar(),
  };
}

/** Lo que hace falta para poner a jugar el primer nivel. */
interface PiezasParaEmpezar {
  readonly juego: JuegoCreado;
  readonly juegoEnCurso: JuegoEnCurso;
  readonly pausa: PausaDelJuego;
  readonly adaptadores: AdaptadoresDelJuego;
}

/** Pone a jugar el primer nivel y, si así se pidió, muestra el botón de inicio. */
async function empezarElPrimerNivel(
  primerNivel: NivelPorJugar,
  opciones: OpcionesDeEscenario,
  piezas: PiezasParaEmpezar,
): Promise<void> {
  const { pausa, adaptadores } = piezas;
  const empiezaConElBoton = opciones.iniciarCon !== 'host';
  if (empiezaConElBoton) {
    // Hasta que toquen el botón no pasa el tiempo: así la cinemática de entrada empieza con ese toque,
    // que es también el que deja al navegador reproducir sonido (sección 7.5).
    pausa.esperarElInicio();
  }
  await piezas.juegoEnCurso.jugar(primerNivel);
  revisarQueNoSeCancelo(opciones);

  piezas.juego.proyeccion = opciones.proyeccion ?? false;
  // Con el tiempo detenido no llegan cuadros: este es el que se ve detrás del botón de inicio.
  adaptadores.escenario.dibujar(0);
  if (empiezaConElBoton) {
    adaptadores.interfaz.mostrarBotonDeInicio(() => pausa.empezar());
  }
}

/** Los niveles se leen de la red y se validan con los minijuegos y las cinemáticas que registró el host. */
function crearFuenteDeNiveles(opciones: OpcionesDeEscenario, cargador: CargadorDeRed): FuenteDeNiveles {
  return {
    niveles: opciones.niveles ?? {},
    leerNivel: (direccionDelNivel) => {
      const pedido = {
        direccionDelNivel,
        minijuegos: Object.keys(opciones.minijuegos ?? {}),
        cinematicas: Object.keys(opciones.cinematicas ?? {}),
        raizDeAssets: opciones.raizDeAssets,
      };
      return validarNivel(pedido, cargador);
    },
  };
}

/**
 * Con una partida guardada, el juego continúa en el nivel donde se quedó el jugador (si ese nivel
 * sigue registrado). Sin ella, empieza en `opciones.nivel`.
 */
function elegirPrimerNivel(opciones: OpcionesDeEscenario, partida: Partida | undefined): string {
  const niveles = opciones.niveles ?? {};
  if (partida !== undefined && Object.hasOwn(niveles, partida.nivel)) {
    return partida.nivel;
  }
  return opciones.nivel;
}

/** Una partida que no sirve se ignora con una advertencia: nunca impide jugar. */
function leerPartidaDelHost(partidaDelHost: unknown): Partida | undefined {
  const lectura = leerPartida(partidaDelHost);
  if (lectura.advertencia !== undefined) {
    console.warn(`[escenario-engine] ${lectura.advertencia}`);
  }
  return lectura.partida;
}

function crearEscenarioDeThree(elemento: HTMLElement): EscenarioDeThree {
  try {
    return new EscenarioDeThree(elemento, { crearLienzo, densidadDePantalla: leerDensidadDePantalla() });
  } catch (error) {
    throw new ErrorDeEscenario([`el navegador no pudo preparar el lienzo 3D (WebGL): ${describirError(error)}`]);
  }
}

/** Si el host canceló la creación con `opciones.senal`, lanza el motivo de la cancelación. */
function revisarQueNoSeCancelo(opciones: OpcionesDeEscenario): void {
  if (opciones.senal !== undefined) {
    opciones.senal.throwIfAborted();
  }
}
