import { expect, test } from 'bun:test';
import { crearMapaDeCaminos } from '#escenario/dominio/mundo/rejilla-de-caminos';
import { AudioDeMemoria } from '#escenario/adaptadores/memoria/audio-de-memoria';
import { EscenarioDeMemoria } from '#escenario/adaptadores/memoria/escenario-de-memoria';
import { InterfazDeMemoria } from '#escenario/adaptadores/memoria/interfaz-de-memoria';
import { RelojDeMemoria } from '#escenario/adaptadores/memoria/reloj-de-memoria';
import { AJUSTES_DEL_MUNDO_POR_DEFECTO } from '#escenario/dominio/nivel/contenido';
import type { Jugador } from '#escenario/dominio/nivel/contenido';
import { crearEstadoDeNivel } from '#escenario/dominio/estado/estado';
import type { ImagenDeEscena } from '#escenario/puertos/escenario';
import { EstadoEnJuego } from '#escenario/dominio/estado/estado-en-juego';
import type { PiezasDeEscena } from '#escenario/aplicacion/dialogos/piezas-de-escena';
import { reproducirEfecto } from './reproducir-efecto.ts';
import { Reparto } from '#escenario/aplicacion/nivel/reparto';
import { VocesDelNivel } from '#escenario/aplicacion/audio/voces-del-nivel';

const IMAGEN: ImagenDeEscena = {
  direcciones: ['spr.svg'],
  cuadrosPorSegundo: 0,
  anchoEnPixeles: 90,
  altoEnPixeles: 160,
  anchoEnMetros: 0.9,
  altoEnMetros: 1.6,
};

/** Una escena con adaptadores falsos. Si se da un jugador, su personaje ya está parado en (2, 3). */
async function crearEscena(jugador?: Jugador) {
  const escenario = new EscenarioDeMemoria();
  const audio = new AudioDeMemoria();
  const reloj = new RelojDeMemoria();
  const reparto = new Reparto(escenario);
  if (jugador !== undefined) {
    await reparto.agregar({ id: jugador.personaje, imagen: IMAGEN, posicion: { x: 2, y: 3 }, mira: 'derecha', sePuedeTocar: false });
  }
  const piezas: PiezasDeEscena = {
    contenido: {
      meta: { id: 'barrio', titulo: 'El barrio', personajes: { tommy: { idioma: 'en', sprite: 'spr_tommy' } } },
      jugador,
      mundo: AJUSTES_DEL_MUNDO_POR_DEFECTO,
      estado: { objetivos: [], variables: [], lista: {} },
      secuencias: {},
      npcs: {},
      interactivos: {},
      cinematicas: {},
      comentarios: {},
    },
    caminos: crearMapaDeCaminos({ pisos: [], obstaculos: [] }),
    puntos: {},
    centroDelLugar: { x: 5, y: 2 },
    idiomaBase: 'es',
    escenario,
    interfaz: new InterfazDeMemoria(),
    audio,
    reloj,
    reparto,
    estado: new EstadoEnJuego(crearEstadoDeNivel({ objetivos: [], variables: [], lista: {} }), () => {}),
    minijuegos: {},
    direccionDeAsset: () => undefined,
    cuadrosDeAsset: () => undefined,
    voces: new VocesDelNivel({ personajes: {}, direccionDeAsset: () => undefined }),
    azar: () => 0,
    imagenDeAsset: (clave) => ({
      direcciones: [`/img/${clave}.svg`],
      cuadrosPorSegundo: 0,
      anchoEnPixeles: 90,
      altoEnPixeles: 160,
      anchoEnMetros: 0.9,
      altoEnMetros: 1.6,
    }),
    alVerPalabra: () => {},
    alEmpezarMinijuego: () => {},
    alTerminarMinijuego: () => {},
  };
  return { piezas, escenario, audio, reloj };
}

const SIN_INTERRUMPIR = new AbortController().signal;
const TOMMY: Jugador = { personaje: 'tommy', velocidadEnMetrosPorSegundo: 2 };

test('el efecto aparece sobre el jugador', async () => {
  const { piezas, escenario } = await crearEscena(TOMMY);

  void reproducirEfecto({ nombre: 'magia' }, SIN_INTERRUMPIR, piezas);

  expect(escenario.efectosReproducidos).toEqual([{ nombre: 'magia', punto: { x: 2, y: 3 } }]);
});

test('en un nivel sin jugador, el efecto aparece en el centro del lugar', async () => {
  const { piezas, escenario } = await crearEscena();

  void reproducirEfecto({ nombre: 'confeti' }, SIN_INTERRUMPIR, piezas);

  expect(escenario.efectosReproducidos).toEqual([{ nombre: 'confeti', punto: { x: 5, y: 2 } }]);
});

test('"magia" toca tres notas que suben, una tras otra', async () => {
  const { piezas, audio, reloj } = await crearEscena(TOMMY);

  void reproducirEfecto({ nombre: 'magia' }, SIN_INTERRUMPIR, piezas);
  await reloj.avanzar(0.05);
  expect(audio.tonosTocados).toEqual([660]);
  await reloj.avanzar(0.3);

  expect(audio.tonosTocados).toEqual([660, 880, 1320]);
});

test('el efecto termina al segundo de empezar', async () => {
  const { piezas, reloj } = await crearEscena(TOMMY);
  let termino = false;

  void reproducirEfecto({ nombre: 'confeti' }, SIN_INTERRUMPIR, piezas).then(() => {
    termino = true;
  });
  await reloj.avanzar(0.9);
  expect(termino).toBe(false);
  await reloj.avanzar(0.2);

  expect(termino).toBe(true);
});

test('al interrumpir, termina enseguida y ya no toca las notas que faltaban', async () => {
  const { piezas, audio, reloj } = await crearEscena(TOMMY);
  const interrupcion = new AbortController();

  const efecto = reproducirEfecto({ nombre: 'magia' }, interrupcion.signal, piezas);
  await reloj.avanzar(0.05);
  interrupcion.abort();
  await efecto;
  await reloj.avanzar(1);

  expect(audio.tonosTocados).toEqual([660]);
  expect(reloj.hayEsperasPendientes).toBe(false);
});

test('"destello" pone la pantalla blanca de golpe, la aclara poco a poco y no lanza partículas', async () => {
  const { piezas, escenario, reloj } = await crearEscena(TOMMY);
  const interfaz = piezas.interfaz as InterfazDeMemoria; // `crearEscena` usa siempre una interfaz de memoria
  let termino = false;

  void reproducirEfecto({ nombre: 'destello' }, SIN_INTERRUMPIR, piezas).then(() => {
    termino = true;
  });
  expect(interfaz.opacidadDelDestello).toBe(1);
  await reloj.avanzar(0.1);
  await reloj.avanzar(0.3);
  expect(interfaz.opacidadDelDestello).toBeCloseTo(0.5);
  await reloj.avanzar(0.3);
  expect(interfaz.opacidadDelDestello).toBe(0);
  await reloj.avanzar(0.3);

  expect(interfaz.opacidadDelDestello).toBe(0);
  expect(termino).toBe(true);
  expect(escenario.efectosReproducidos).toEqual([]);
});

test('al interrumpir un destello, la pantalla no se queda blanca', async () => {
  const { piezas, reloj } = await crearEscena(TOMMY);
  const interfaz = piezas.interfaz as InterfazDeMemoria; // `crearEscena` usa siempre una interfaz de memoria
  const interrupcion = new AbortController();

  const efecto = reproducirEfecto({ nombre: 'destello' }, interrupcion.signal, piezas);
  await reloj.avanzar(0.02);
  interrupcion.abort();
  await efecto;

  expect(interfaz.opacidadDelDestello).toBe(0);
  expect(reloj.hayEsperasPendientes).toBe(false);
});

test('un efecto con "sonido" toca ese sonido en vez de sus notas', async () => {
  const { piezas, audio } = await crearEscena(TOMMY);
  const conSonidos: PiezasDeEscena = { ...piezas, direccionDeAsset: (clave) => `/voz/${clave}.mp3` };

  void reproducirEfecto({ nombre: 'destello', sonido: 'sfx_foto' }, SIN_INTERRUMPIR, conSonidos);

  expect(audio.sonidosTocados).toEqual(['/voz/sfx_foto.mp3']);
  expect(audio.tonosTocados).toEqual([]);
});
