import { expect, test } from 'bun:test';
import { AudioDeMemoria } from '#escenario/adaptadores/memoria/audio-de-memoria';
import { CargadorDeMemoria } from '#escenario/adaptadores/memoria/cargador-de-memoria';
import { ControlesDeMemoria } from '#escenario/adaptadores/memoria/controles-de-memoria';
import { EscenarioDeMemoria } from '#escenario/adaptadores/memoria/escenario-de-memoria';
import { InterfazDeMemoria } from '#escenario/adaptadores/memoria/interfaz-de-memoria';
import { PanelDeDepuracionDeMemoria } from '#escenario/adaptadores/memoria/panel-de-depuracion-de-memoria';
import { RelojDeMemoria } from '#escenario/adaptadores/memoria/reloj-de-memoria';
import { VideoDeMemoria } from '#escenario/adaptadores/memoria/video-de-memoria';
import { leerCondicionDeTexto } from '#escenario/dominio/estado/condicion';
import { AJUSTES_DEL_MUNDO_POR_DEFECTO } from '#escenario/dominio/nivel/contenido';
import type { VariablesDeEstado } from '#escenario/dominio/estado/estado';
import type { Nivel } from '#escenario/dominio/nivel/nivel';
import type { Minijuego } from '#escenario/dominio/escenas/minijuego';
import { jugarNivel } from './jugar-nivel.ts';

/**
 * Un barrio pequeño de 10 × 4 metros. Tommy (el jugador) empieza en (2, 3) y camina a 2 metros por segundo.
 * Doña Tortu está en (6, 2): al hablarle saluda y entrega las tortillas. El comal está en (8, 1).
 * La salida está al fondo a la derecha y pide tener las tortillas.
 */
const NIVEL: Nivel = {
  descripcion: { mapa: 'mapa.tmj', contenido: 'contenido.json', assets: ['.'] },
  contenido: {
    meta: {
      id: 'barrio',
      titulo: 'El barrio',
      personajes: { tommy: { idioma: 'en', sprite: 'spr_tommy' }, tortu: { idioma: 'es', sprite: 'spr_tortu' } },
    },
    jugador: { personaje: 'tommy', velocidadEnMetrosPorSegundo: 2 },
    mundo: AJUSTES_DEL_MUNDO_POR_DEFECTO,
    estado: { objetivos: ['tortillas'], variables: [], lista: {} },
    secuencias: {},
    npcs: {
      tortu: {
        dialogo: [
          {
            pasos: [
              { tipo: 'linea', hablante: 'tortu', texto: '¡Aquí tienes!' },
              { tipo: 'pon', valores: { tortillas: true } },
            ],
          },
        ],
      },
    },
    interactivos: { comal: { dialogo: [{ pasos: [{ tipo: 'linea', hablante: 'tommy', texto: 'Hot!' }] }] } },
    cinematicas: {},
    comentarios: {},
    salida: {
      destino: 'Selector',
      requiere: leerCondicionDeTexto('objetivosCompletos'),
      siBloqueada: { tipo: 'pasos', pasos: [{ tipo: 'linea', hablante: 'tortu', texto: '¡Espérate!' }] },
    },
  },
  mundo: {
    anchoEnMetros: 10,
    profundidadEnMetros: 4,
    suelo: { asset: 'suelo', esquina: { x: 0, y: 0 } },
    telones: [{ descripcion: 'telón', asset: 'suelo', desde: { x: 0, y: 0 }, hasta: { x: 10, y: 0 }, altoEnMetros: 4 }],
    decorado: [
      { descripcion: 'comal', clase: 'parado', asset: 'spr_tortu', huella: { x: 7.5, y: 0.5, ancho: 1, alto: 0.5 }, alturaEnMetros: 0, id: 'comal' },
    ],
    npcs: { tortu: { descripcion: 'tortu', posicion: { x: 6, y: 2 }, mira: 'izquierda' } },
    iniciosDelJugador: [{ descripcion: 'inicio', posicion: { x: 2, y: 3 }, mira: 'derecha' }],
    puntos: {},
    salida: { descripcion: 'salida', forma: { tipo: 'rectangulo', rectangulo: { x: 9, y: 3, ancho: 1, alto: 1 } } },
    zonas: {},
    pisos: [[{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 4 }, { x: 0, y: 4 }]],
  },
  assets: {
    suelo: { carpeta: '.', asset: { tipo: 'imagen', archivo: 'img/suelo.svg', anchoEnPixeles: 1000, altoEnPixeles: 400 } },
    spr_tommy: { carpeta: '../comun', asset: { tipo: 'imagen', archivo: 'img/spr_tommy.svg', anchoEnPixeles: 90, altoEnPixeles: 160 } },
    spr_tortu: { carpeta: '.', asset: { tipo: 'imagen', archivo: 'img/spr_tortu.svg', anchoEnPixeles: 110, altoEnPixeles: 170 } },
  },
};

/** Pone a jugar un nivel con adaptadores falsos y anota en listas todo lo que el nivel avisa. */
async function empezar(
  nivel: Nivel,
  variablesGuardadas?: VariablesDeEstado,
  minijuegos: Readonly<Record<string, Minijuego>> = {},
) {
  const escenario = new EscenarioDeMemoria();
  const interfaz = new InterfazDeMemoria();
  const audio = new AudioDeMemoria();
  const video = new VideoDeMemoria();
  const controles = new ControlesDeMemoria();
  const reloj = new RelojDeMemoria();
  const objetivosCumplidos: string[] = [];
  const salidas: string[] = [];
  const fallas: unknown[] = [];
  const dialogos: string[] = [];
  /** Los avisos de diálogo, estado y minijuego en el orden en que llegaron. */
  const cronologia: string[] = [];

  const ubicacion = { direccionDelNivel: '/niveles/barrio/nivel.json', cargador: new CargadorDeMemoria({}) };
  const nivelEnJuego = await jugarNivel(
    { nivel, ubicacion, idiomaBase: 'es', minijuegos, variablesGuardadas },
    { escenario, interfaz, audio, video, controles, reloj, azar: () => 0 },
    {
      alCumplirObjetivo: (objetivo) => objetivosCumplidos.push(objetivo),
      alVerPalabra: () => {},
      alSalir: (destino) => salidas.push(destino),
      alFallar: (error) => fallas.push(error),
      alEmpezarCinematica: () => {},
      alTerminarCinematica: () => {},
      alEmpezarDialogo: ({ origen, id }) => {
        dialogos.push(`inicio ${origen} ${id}`);
        cronologia.push(`dialogo inicio ${id}`);
      },
      alTerminarDialogo: ({ origen, id }) => {
        dialogos.push(`fin ${origen} ${id}`);
        cronologia.push(`dialogo fin ${id}`);
      },
      alCambiarElEstado: (cambios) => cronologia.push(`estado ${JSON.stringify(cambios)}`),
      alEmpezarMinijuego: (nombre) => cronologia.push(`minijuego inicio ${nombre}`),
      alTerminarMinijuego: (nombre, cierre) => {
        cronologia.push(`minijuego fin ${nombre} ${cierre.exito} ${JSON.stringify(cierre.cambios)}`);
      },
    },
  );
  const avisos = { objetivosCumplidos, salidas, fallas, dialogos, cronologia };
  return { nivelEnJuego, escenario, interfaz, audio, controles, reloj, ...avisos };
}

test('al empezar, monta la escenografía con la dirección y el tamaño en metros de cada imagen', async () => {
  const { escenario } = await empezar(NIVEL);

  expect(escenario.escenografia?.colorDeFondo).toBe('#bfe6f5');
  expect(escenario.escenografia?.suelo).toEqual({
    esquina: { x: 0, y: 0 },
    imagen: {
      direcciones: ['/niveles/barrio/img/suelo.svg'],
      cuadrosPorSegundo: 0,
      anchoEnPixeles: 1000,
      altoEnPixeles: 400,
      anchoEnMetros: 10,
      altoEnMetros: 4,
    },
  });
  expect(escenario.escenografia?.telones).toHaveLength(1);
  expect(escenario.escenografia?.decorado[0]?.huella).toEqual({ x: 7.5, y: 0.5, ancho: 1, alto: 0.5 });
});

test('pone en el escenario a los NPCs del mapa y al jugador en su inicio', async () => {
  const { escenario } = await empezar(NIVEL);

  expect(escenario.personajes.get('tortu')).toEqual({ posicion: { x: 6, y: 2 }, mira: 'izquierda', sePuedeTocar: true });
  expect(escenario.personajes.get('tommy')).toEqual({ posicion: { x: 2, y: 3 }, mira: 'derecha', sePuedeTocar: false });
});

test('el escenario sabe quién es el jugador, para que el decorado cerca de la cámara no lo tape', async () => {
  const { escenario } = await empezar(NIVEL);

  expect(escenario.idDelJugador).toBe('tommy');
});

test('tocar el piso hace caminar al jugador hacia ahí, cuadro tras cuadro', async () => {
  const { escenario, reloj } = await empezar(NIVEL);

  escenario.simularToque({ tipo: 'piso', punto: { x: 4, y: 3 } });
  await reloj.avanzar(0.5);

  expect(escenario.personajes.get('tommy')?.posicion).toEqual({ x: 3, y: 3 });
  await reloj.avanzar(0.5);
  expect(escenario.personajes.get('tommy')?.posicion).toEqual({ x: 4, y: 3 });
});

test('cada cuadro se dibuja, aunque nadie se mueva', async () => {
  const { escenario, reloj } = await empezar(NIVEL);

  await reloj.avanzar(0.016);
  await reloj.avanzar(0.016);

  expect(escenario.cuadrosDibujados).toBe(2);
});

test('al tocar a un personaje, el jugador camina hasta quedar junto a él y entonces empieza el diálogo', async () => {
  const { escenario, interfaz, reloj } = await empezar(NIVEL);

  escenario.simularToque({ tipo: 'personaje', id: 'tortu' });
  await reloj.avanzar(0.5);
  expect(interfaz.globo).toBeUndefined();
  await reloj.avanzar(3);

  // Tommy venía de la izquierda: se para 0.9 m a la izquierda de Doña Tortu y un pasito al frente.
  expect(escenario.personajes.get('tommy')?.posicion).toEqual({ x: 5.1, y: 2.1 });
  expect(interfaz.globo?.texto).toBe('¡Aquí tienes!');
});

test('mientras hay un diálogo, tocar el escenario no mueve al jugador', async () => {
  const { escenario, reloj } = await empezar(NIVEL);
  escenario.simularToque({ tipo: 'personaje', id: 'tortu' });
  await reloj.avanzar(3);

  escenario.simularToque({ tipo: 'piso', punto: { x: 1, y: 1 } });
  await reloj.avanzar(1);

  expect(escenario.personajes.get('tommy')?.posicion).toEqual({ x: 5.1, y: 2.1 });
});

test('cuando un diálogo cumple un objetivo, el nivel avisa y la variable queda en el estado', async () => {
  const { nivelEnJuego, escenario, interfaz, reloj, objetivosCumplidos } = await empezar(NIVEL);

  escenario.simularToque({ tipo: 'personaje', id: 'tortu' });
  await reloj.avanzar(3);
  interfaz.simularToqueParaSeguir();
  await reloj.avanzar(0.1);

  expect(objetivosCumplidos).toEqual(['tortillas']);
  expect(nivelEnJuego.leerEstado().variables).toEqual({ 'charlas.tortu': true, tortillas: true });
});

test('un diálogo con un personaje avisa al empezar y al terminar, con quién', async () => {
  const { escenario, interfaz, reloj, dialogos } = await empezar(NIVEL);

  escenario.simularToque({ tipo: 'personaje', id: 'tortu' });
  await reloj.avanzar(3);
  expect(dialogos).toEqual(['inicio npc tortu']);

  interfaz.simularToqueParaSeguir();
  await reloj.avanzar(0.1);
  expect(dialogos).toEqual(['inicio npc tortu', 'fin npc tortu']);
});

test('un minijuego dentro de un diálogo otorga una sola vez, y avisa su fin ya con el estado nuevo', async () => {
  // Doña Tortu cobra con un minijuego que resta 15 pesos: si lo que otorga se aplicara dos veces, quedarían 70.
  const nivelConCobro: Nivel = {
    ...NIVEL,
    contenido: {
      ...NIVEL.contenido,
      estado: { objetivos: ['tortillas'], variables: ['dinero'], lista: {} },
      npcs: { tortu: { dialogo: [{ pasos: [{ tipo: 'juego', nombre: 'Cobro', config: undefined }] }] } },
    },
  };
  const Cobro: Minijuego = async () => ({ exito: true, otorgar: { dinero: { resta: 15 }, tortillas: true } });
  const { nivelEnJuego, escenario, reloj, cronologia } = await empezar(nivelConCobro, { dinero: 100 }, { Cobro });

  escenario.simularToque({ tipo: 'personaje', id: 'tortu' });
  await reloj.avanzar(3);

  expect(nivelEnJuego.leerEstado().variables).toMatchObject({ dinero: 85, tortillas: true });
  expect(cronologia).toEqual([
    'dialogo inicio tortu',
    'estado {"charlas.tortu":true}',
    'minijuego inicio Cobro',
    'estado {"dinero":85,"tortillas":true}',
    'minijuego fin Cobro true {"dinero":85,"tortillas":true}',
    'dialogo fin tortu',
  ]);
});

test('un interactivo y una salida cerrada también avisan su diálogo', async () => {
  const { nivelEnJuego, escenario, interfaz, reloj, dialogos } = await empezar(NIVEL);

  escenario.simularToque({ tipo: 'decorado', id: 'comal' });
  await reloj.avanzar(5);
  interfaz.simularToqueParaSeguir();
  await reloj.avanzar(0.1);
  escenario.simularToque({ tipo: 'piso', punto: { x: 9.5, y: 3.5 } });
  await reloj.avanzar(5);
  nivelEnJuego.interrumpir();
  await reloj.avanzar(0.1);

  expect(dialogos).toEqual([
    'inicio interactivo comal',
    'fin interactivo comal',
    'inicio salida undefined',
    'fin salida undefined',
  ]);
});

test('al tocar un objeto interactivo, el jugador camina hasta quedar frente a él y lo usa', async () => {
  const { escenario, interfaz, reloj } = await empezar(NIVEL);

  escenario.simularToque({ tipo: 'decorado', id: 'comal' });
  await reloj.avanzar(5);

  expect(escenario.personajes.get('tommy')?.posicion).toEqual({ x: 8, y: 1.3 });
  expect(interfaz.globo?.texto).toBe('Hot!');
});

test('al llegar a la salida sin cumplir lo que pide, se ejecutan los pasos de la salida bloqueada', async () => {
  const { escenario, interfaz, reloj, salidas } = await empezar(NIVEL);

  escenario.simularToque({ tipo: 'piso', punto: { x: 9.5, y: 3.5 } });
  await reloj.avanzar(5);

  expect(salidas).toEqual([]);
  expect(interfaz.globo?.texto).toBe('¡Espérate!');
});

test('al llegar a la salida con todo cumplido, el nivel avisa del destino', async () => {
  const { escenario, reloj, salidas } = await empezar(NIVEL, { tortillas: true });

  escenario.simularToque({ tipo: 'piso', punto: { x: 9.5, y: 3.5 } });
  await reloj.avanzar(5);

  expect(salidas).toEqual(['Selector']);
});

test('las variables guardadas se restauran al empezar', async () => {
  const { nivelEnJuego } = await empezar(NIVEL, { tortillas: true, 'charlas.tortu': true });

  expect(nivelEnJuego.leerEstado().variables).toEqual({ tortillas: true, 'charlas.tortu': true });
});

test('interrumpir cierra el diálogo en curso', async () => {
  const { nivelEnJuego, escenario, interfaz, reloj } = await empezar(NIVEL);
  escenario.simularToque({ tipo: 'personaje', id: 'tortu' });
  await reloj.avanzar(3);

  nivelEnJuego.interrumpir();
  await reloj.avanzar(0.1);

  expect(interfaz.globo).toBeUndefined();
});

test('al terminar, deja de atender toques y de dibujar', async () => {
  const { nivelEnJuego, escenario, reloj } = await empezar(NIVEL);

  nivelEnJuego.terminar();
  escenario.simularToque({ tipo: 'piso', punto: { x: 4, y: 3 } });
  await reloj.avanzar(0.5);

  expect(escenario.personajes.get('tommy')?.posicion).toEqual({ x: 2, y: 3 });
  expect(escenario.cuadrosDibujados).toBe(0);
});

test('en un nivel sin jugador, la cámara mira al centro del lugar y se puede hablar sin caminar', async () => {
  const nivelSinJugador: Nivel = {
    ...NIVEL,
    contenido: { ...NIVEL.contenido, jugador: undefined },
    mundo: { ...NIVEL.mundo, iniciosDelJugador: [] },
  };
  const { escenario, interfaz, reloj } = await empezar(nivelSinJugador);

  escenario.simularToque({ tipo: 'personaje', id: 'tortu' });
  await reloj.avanzar(0.1);

  expect(escenario.puntoEnfocado).toEqual({ x: 5, y: 2 });
  expect(escenario.personajes.has('tommy')).toBe(false);
  expect(interfaz.globo?.texto).toBe('¡Aquí tienes!');
});

test('con una dirección oprimida en el teclado, el jugador camina hacia ese lado mientras se oprime', async () => {
  const { escenario, controles, reloj } = await empezar(NIVEL);

  controles.direccion = { x: 1, y: 0 };
  await reloj.avanzar(0.5);
  expect(escenario.personajes.get('tommy')?.posicion).toEqual({ x: 3, y: 3 });

  controles.direccion = { x: 0, y: 0 };
  await reloj.avanzar(0.5);
  expect(escenario.personajes.get('tommy')?.posicion).toEqual({ x: 3, y: 3 });
});

test('durante un diálogo, el teclado no mueve al jugador', async () => {
  const { escenario, controles, reloj } = await empezar(NIVEL);
  escenario.simularToque({ tipo: 'personaje', id: 'tortu' });
  await reloj.avanzar(3);

  controles.direccion = { x: -1, y: 0 };
  await reloj.avanzar(1);

  expect(escenario.personajes.get('tommy')?.posicion).toEqual({ x: 5.1, y: 2.1 });
});

test('al entrar a una zona con grupo, el jugador comenta sin dejar de poder caminar', async () => {
  const nivelConZona: Nivel = {
    ...NIVEL,
    contenido: {
      ...NIVEL.contenido,
      comentarios: { general: [{ tipo: 'linea', hablante: 'tommy', texto: 'Wow!', traduccion: '¡Qué colorido!' }] },
    },
    mundo: {
      ...NIVEL.mundo,
      zonas: {
        plaza: {
          descripcion: 'plaza',
          forma: { tipo: 'rectangulo', rectangulo: { x: 3, y: 2, ancho: 2, alto: 2 } },
          grupo: 'general',
          esperaEnSegundos: 20,
        },
      },
    },
  };
  const { escenario, interfaz, reloj } = await empezar(nivelConZona);

  escenario.simularToque({ tipo: 'piso', punto: { x: 4, y: 3 } });
  await reloj.avanzar(0.6);

  expect(interfaz.globo).toEqual({ texto: 'Wow!', idioma: 'en', traduccion: '¡Qué colorido!', palabra: undefined });
  // El globo de un comentario no atrapa toques: el jugador puede seguir caminando.
  expect(interfaz.hayQuienEscuchaToques).toBe(false);
});

test('un diálogo que empieza reemplaza el comentario, y el comentario no le borra su globo', async () => {
  const nivelConZona: Nivel = {
    ...NIVEL,
    contenido: { ...NIVEL.contenido, comentarios: { general: [{ tipo: 'linea', hablante: 'tommy', texto: 'Wow!' }] } },
    mundo: {
      ...NIVEL.mundo,
      zonas: {
        todo: {
          descripcion: 'todo',
          forma: { tipo: 'rectangulo', rectangulo: { x: 0, y: 0, ancho: 10, alto: 4 } },
          grupo: 'general',
          esperaEnSegundos: 20,
        },
      },
    },
  };
  const { escenario, interfaz, reloj, dialogos } = await empezar(nivelConZona);
  await reloj.avanzar(0.016);
  expect(interfaz.globo?.texto).toBe('Wow!');

  escenario.simularToque({ tipo: 'personaje', id: 'tortu' });
  await reloj.avanzar(3);

  expect(interfaz.globo?.texto).toBe('¡Aquí tienes!');
  // El comentario avisa su fin antes de que el diálogo avise su inicio: nunca se enciman.
  expect(dialogos).toEqual(['inicio comentario todo', 'fin comentario todo', 'inicio npc tortu']);
});

test('la flecha de la salida aparece cuando se cumple su condición y apunta a la salida', async () => {
  const nivelConFlecha: Nivel = {
    ...NIVEL,
    contenido: {
      ...NIVEL.contenido,
      salida: {
        destino: 'Selector',
        flecha: { visibleCuando: leerCondicionDeTexto('objetivosCompletos'), texto: '¡A casa!' },
      },
    },
  };
  const { escenario, interfaz, reloj } = await empezar(nivelConFlecha);

  await reloj.avanzar(0.016);
  expect(interfaz.hayFlecha).toBe(false);

  // Hablar con Doña Tortu entrega las tortillas, que son el único objetivo.
  escenario.simularToque({ tipo: 'personaje', id: 'tortu' });
  await reloj.avanzar(3);
  interfaz.simularToqueParaSeguir();
  await reloj.avanzar(0.1);
  await reloj.avanzar(0.016);

  expect(interfaz.hayFlecha).toBe(true);
  expect(interfaz.textoDeLaFlecha).toBe('¡A casa!');
  // La salida es el cuadro de (9, 3) a (10, 4): su centro es (9.5, 3.5).
  expect(interfaz.lugarDeLaFlecha).toEqual({ x: 9.5, y: 3.5 });
});

test('una salida sin condición para su flecha la muestra desde el principio', async () => {
  const { interfaz, reloj } = await empezar(NIVEL);

  await reloj.avanzar(0.016);

  expect(interfaz.hayFlecha).toBe(true);
  expect(interfaz.textoDeLaFlecha).toBeUndefined();
});

test('si el nivel lleva música, empieza al jugar y se detiene al terminar', async () => {
  const nivelConMusica: Nivel = {
    ...NIVEL,
    contenido: {
      ...NIVEL.contenido,
      mundo: { ...AJUSTES_DEL_MUNDO_POR_DEFECTO, sonidos: { musica: 'mus_barrio' } },
    },
    assets: { ...NIVEL.assets, mus_barrio: { carpeta: '.', asset: { tipo: 'audio', archivo: 'musica/mus_barrio.mp3' } } },
  };
  const { nivelEnJuego, audio } = await empezar(nivelConMusica);

  expect(audio.musica).toBe('/niveles/barrio/musica/mus_barrio.mp3');
  nivelEnJuego.terminar();

  expect(audio.musica).toBeUndefined();
});

test('un efecto de un diálogo aparece sobre el jugador', async () => {
  const nivelConEfecto: Nivel = {
    ...NIVEL,
    contenido: { ...NIVEL.contenido, npcs: { tortu: { dialogo: [{ pasos: [{ tipo: 'efecto', nombre: 'magia' }] }] } } },
  };
  const { escenario, reloj } = await empezar(nivelConEfecto);

  escenario.simularToque({ tipo: 'personaje', id: 'tortu' });
  await reloj.avanzar(3);

  expect(escenario.efectosReproducidos).toEqual([{ nombre: 'magia', punto: { x: 5.1, y: 2.1 } }]);
});

test('entrar a la salida caminando con el teclado también intenta salir, una sola vez', async () => {
  const { controles, reloj, salidas } = await empezar(NIVEL, { tortillas: true });

  // De (2, 3) hacia la derecha: la salida empieza en x = 9 y abarca de y = 3 a y = 4.
  controles.direccion = { x: 1, y: 0 };
  await reloj.avanzar(1);
  for (let cuadro = 0; cuadro < 30; cuadro++) {
    await reloj.avanzar(0.1);
  }

  expect(salidas).toEqual(['Selector']);
});

test('tocar la salida estando ya dentro vuelve a intentar salir', async () => {
  const { escenario, interfaz, reloj } = await empezar(NIVEL);
  escenario.simularToque({ tipo: 'piso', punto: { x: 9.5, y: 3.5 } });
  await reloj.avanzar(5);
  expect(interfaz.globo?.texto).toBe('¡Espérate!');
  interfaz.simularToqueParaSeguir();
  await reloj.avanzar(0.1);
  expect(interfaz.globo).toBeUndefined();

  escenario.simularToque({ tipo: 'piso', punto: { x: 9.6, y: 3.5 } });
  await reloj.avanzar(0.5);

  expect(interfaz.globo?.texto).toBe('¡Espérate!');
});

test('la tecla de hablar inicia el diálogo con quien el jugador tiene a la mano', async () => {
  const { escenario, interfaz, controles, reloj } = await empezar(NIVEL);
  // Tommy camina hasta quedar a un metro y medio de Doña Tortu, que está en (6, 2).
  escenario.simularToque({ tipo: 'piso', punto: { x: 4.5, y: 2 } });
  await reloj.avanzar(3);
  await reloj.avanzar(0.016);
  expect(interfaz.hayAviso).toBe(true);
  expect(interfaz.lugarDelAviso).toEqual({ x: 6, y: 2 });

  controles.simularTeclaDeHablar();
  await reloj.avanzar(2);

  expect(interfaz.globo?.texto).toBe('¡Aquí tienes!');
  // Durante el diálogo, el aviso se quita.
  expect(interfaz.hayAviso).toBe(false);
});

test('la tecla de hablar no hace nada si no hay nadie cerca, ni durante un diálogo', async () => {
  const { interfaz, controles, reloj } = await empezar(NIVEL);

  controles.simularTeclaDeHablar();
  await reloj.avanzar(1);

  expect(interfaz.hayAviso).toBe(false);
  expect(interfaz.globo).toBeUndefined();
});

test('mientras un minijuego está abierto, la tecla de hablar no empieza otra plática con quien está cerca', async () => {
  // Doña Tortu abre un minijuego que sigue abierto hasta que la prueba lo cierra.
  const nivelConMinijuego: Nivel = {
    ...NIVEL,
    contenido: {
      ...NIVEL.contenido,
      npcs: { tortu: { dialogo: [{ pasos: [{ tipo: 'juego', nombre: 'Comal', config: undefined }] }] } },
    },
  };
  let cerrarElMinijuego = (): void => {};
  const Comal: Minijuego = () =>
    new Promise((terminar) => {
      cerrarElMinijuego = () => terminar({ exito: true });
    });
  const { escenario, controles, reloj, dialogos } = await empezar(nivelConMinijuego, undefined, { Comal });
  escenario.simularToque({ tipo: 'personaje', id: 'tortu' });
  await reloj.avanzar(3);
  expect(dialogos).toEqual(['inicio npc tortu']);

  // Enter en un botón del minijuego llega al motor como la tecla de hablar, y doña Tortu sigue cerca.
  controles.simularTeclaDeHablar();
  await reloj.avanzar(1);
  cerrarElMinijuego();
  await reloj.avanzar(1);

  expect(dialogos).toEqual(['inicio npc tortu', 'fin npc tortu']);
});

test('pedir hablar con una tecla de movimiento todavía oprimida inicia el diálogo igual', async () => {
  const { escenario, interfaz, controles, reloj } = await empezar(NIVEL);
  escenario.simularToque({ tipo: 'piso', punto: { x: 4.5, y: 2 } });
  await reloj.avanzar(3);

  // El jugador sigue con la tecla de la izquierda oprimida cuando oprime la de hablar.
  controles.direccion = { x: -1, y: 0 };
  controles.simularTeclaDeHablar();
  for (let cuadro = 0; cuadro < 40; cuadro++) {
    await reloj.avanzar(0.05);
  }

  expect(interfaz.globo?.texto).toBe('¡Aquí tienes!');
});

test('en modo depuración se ven las guías del mapa, y con la cámara libre activa un toque no mueve al jugador', async () => {
  const escenario = new EscenarioDeMemoria();
  const panel = new PanelDeDepuracionDeMemoria();
  const reloj = new RelojDeMemoria();
  const ubicacion = { direccionDelNivel: '/niveles/barrio/nivel.json', cargador: new CargadorDeMemoria({}) };

  await jugarNivel(
    {
      nivel: NIVEL,
      ubicacion,
      idiomaBase: 'es',
      minijuegos: {},
      depuracion: { panel, pausarElJuego: () => {}, reanudarElJuego: () => {} },
    },
    {
      escenario,
      interfaz: new InterfazDeMemoria(),
      audio: new AudioDeMemoria(),
      video: new VideoDeMemoria(),
      controles: new ControlesDeMemoria(),
      reloj,
      azar: () => 0,
    },
    {
      alCumplirObjetivo: () => {},
      alVerPalabra: () => {},
      alSalir: () => {},
      alFallar: () => {},
      alEmpezarCinematica: () => {},
      alTerminarCinematica: () => {},
      alEmpezarDialogo: () => {},
      alTerminarDialogo: () => {},
      alCambiarElEstado: () => {},
      alEmpezarMinijuego: () => {},
      alTerminarMinijuego: () => {},
    },
  );

  // El piso, la huella del comal, la salida y el inicio del jugador.
  expect(escenario.guias).toHaveLength(4);

  panel.simularOrden({ tipo: 'alternarCamaraLibre' });
  escenario.simularToque({ tipo: 'piso', punto: { x: 4, y: 3 } });
  await reloj.avanzar(1);
  expect(escenario.personajes.get('tommy')?.posicion).toEqual({ x: 2, y: 3 });

  // Al salir de la cámara libre, los toques vuelven a ser del juego.
  panel.simularOrden({ tipo: 'alternarCamaraLibre' });
  escenario.simularToque({ tipo: 'piso', punto: { x: 4, y: 3 } });
  await reloj.avanzar(1);
  expect(escenario.personajes.get('tommy')?.posicion).toEqual({ x: 4, y: 3 });
});

test('mientras cargan las imágenes del nivel, avisa del avance: una vez al empezar y otra por cada archivo', async () => {
  const avances: string[] = [];
  const ubicacion = { direccionDelNivel: '/niveles/barrio/nivel.json', cargador: new CargadorDeMemoria({}) };

  await jugarNivel(
    {
      nivel: NIVEL,
      ubicacion,
      idiomaBase: 'es',
      minijuegos: {},
      alCargar: (progreso) => avances.push(`${progreso.cargados} de ${progreso.total}`),
    },
    {
      escenario: new EscenarioDeMemoria(),
      interfaz: new InterfazDeMemoria(),
      audio: new AudioDeMemoria(),
      video: new VideoDeMemoria(),
      controles: new ControlesDeMemoria(),
      reloj: new RelojDeMemoria(),
      azar: () => 0,
    },
    {
      alCumplirObjetivo: () => {},
      alVerPalabra: () => {},
      alSalir: () => {},
      alFallar: () => {},
      alEmpezarCinematica: () => {},
      alTerminarCinematica: () => {},
      alEmpezarDialogo: () => {},
      alTerminarDialogo: () => {},
      alCambiarElEstado: () => {},
      alEmpezarMinijuego: () => {},
      alTerminarMinijuego: () => {},
    },
  );

  // El suelo, el telón, el comal, Doña Tortu y Tommy: cinco archivos.
  expect(avances).toEqual(['0 de 5', '1 de 5', '2 de 5', '3 de 5', '4 de 5', '5 de 5']);
});
