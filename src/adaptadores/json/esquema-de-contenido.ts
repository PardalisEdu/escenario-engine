// Cómo se escribe el archivo de contenido de un nivel, y su conversión al `Contenido` del dominio.
// Los objetos son estrictos: una clave que el motor no conoce es un error, para atrapar errores de dedo.

import { z } from 'zod';
import { TONO_MAXIMO, TONO_MINIMO, VELOCIDAD_MAXIMA, VELOCIDAD_MINIMA, VOZ_NORMAL } from '#escenario/dominio/audio/ajustes-de-voz';
import type { AjustesDeVoz } from '#escenario/dominio/audio/ajustes-de-voz';
import type { Condicion } from '#escenario/dominio/estado/condicion';
import {
  AJUSTES_DEL_MUNDO_POR_DEFECTO,
  GROSORES_DE_FRANJAS,
  PREFIJO_DE_VISTAS,
  VELOCIDAD_DEL_JUGADOR_POR_DEFECTO,
} from '#escenario/dominio/nivel/contenido';
import type {
  AjustesDeCamara,
  AjustesDelMundo,
  AlVolver,
  Cinematica,
  Contenido,
  FlechaDeSalida,
  GuionDeCinematica,
  InicioDeCinematica,
  Interlocutor,
  Jugador,
  Plano,
  Rama,
  Salida,
  SenalDePendiente,
} from '#escenario/dominio/nivel/contenido';
import { esObjetoPlano } from '#escenario/dominio/validacion/es-objeto-plano';
import { esquemaDeCondicion } from './esquema-de-condicion.ts';
import { esquemaDeLinea, esquemaDePaso, esquemaDePasosOSecuencia } from './esquema-de-pasos.ts';

// Los mensajes nombran los límites y qué es lo normal, para que quien escribe el nivel sepa qué número poner.
const MENSAJE_DEL_TONO = `el tono va de ${TONO_MINIMO} (más grave) a ${TONO_MAXIMO} (más agudo); 1 es la voz normal`;
const MENSAJE_DE_LA_VELOCIDAD =
  `la velocidad va de ${VELOCIDAD_MINIMA} (más despacio) a ${VELOCIDAD_MAXIMA} (más rápido); 1 es la voz normal`;

const esquemaDeVoz = z
  .strictObject({
    tono: z
      .number({ error: MENSAJE_DEL_TONO })
      .min(TONO_MINIMO, { error: MENSAJE_DEL_TONO })
      .max(TONO_MAXIMO, { error: MENSAJE_DEL_TONO })
      .default(VOZ_NORMAL.tono),
    velocidad: z
      .number({ error: MENSAJE_DE_LA_VELOCIDAD })
      .min(VELOCIDAD_MINIMA, { error: MENSAJE_DE_LA_VELOCIDAD })
      .max(VELOCIDAD_MAXIMA, { error: MENSAJE_DE_LA_VELOCIDAD })
      .default(VOZ_NORMAL.velocidad),
  })
  .transform((json): AjustesDeVoz => ({ tono: json.tono, velocidad: json.velocidad }));

const esquemaDePersonaje = z.strictObject({
  idioma: z.enum(['es', 'en']),
  sprite: z.string().min(1),
  voz: esquemaDeVoz.optional(),
});

const esquemaDeMeta = z.strictObject({
  id: z.string().min(1),
  titulo: z.string(),
  personajes: z.record(z.string(), esquemaDePersonaje),
});

const esquemaDeJugador = z
  .strictObject({
    personaje: z.string().min(1),
    velocidad: z.number().positive().default(VELOCIDAD_DEL_JUGADOR_POR_DEFECTO),
    acompanante: z.string().min(1).optional(),
    distanciaDelAcompanante: z.number().positive().optional(),
  })
  .transform(
    (json): Jugador => ({
      personaje: json.personaje,
      velocidadEnMetrosPorSegundo: json.velocidad,
      acompanante: json.acompanante,
      distanciaDelAcompananteEnMetros: json.distanciaDelAcompanante,
    }),
  );

const CAMARA_POR_DEFECTO = AJUSTES_DEL_MUNDO_POR_DEFECTO.camara;

const esquemaDeCamara = z
  .strictObject({
    distancia: z.number().positive().default(CAMARA_POR_DEFECTO.distanciaEnMetros),
    altura: z.number().nonnegative().default(CAMARA_POR_DEFECTO.alturaEnMetros),
    giro: z.number().default(CAMARA_POR_DEFECTO.giroEnGrados),
  })
  .transform(
    (json): AjustesDeCamara => ({
      distanciaEnMetros: json.distancia,
      alturaEnMetros: json.altura,
      giroEnGrados: json.giro,
    }),
  );

const esquemaDePlano = z
  .strictObject({
    mira: z.string().min(1),
    distancia: z.number().positive(),
    altura: z.number().nonnegative(),
    giro: z.number().default(CAMARA_POR_DEFECTO.giroEnGrados),
  })
  .transform(
    (json): Plano => ({
      mira: json.mira,
      distanciaEnMetros: json.distancia,
      alturaEnMetros: json.altura,
      giroEnGrados: json.giro,
    }),
  );

// Un color escrito como en CSS, con sus seis cifras: "#" y tres pares de rojo, verde y azul.
// Acepta "#2b1a0c" y "#BFE6F5"; no acepta "#fff", "rojo" ni "rgb(0, 0, 0)".
const COLOR_CON_SEIS_CIFRAS = /^#[0-9a-fA-F]{6}$/;

const esquemaDeColor = z.string().regex(COLOR_CON_SEIS_CIFRAS, {
  error: 'se espera un color escrito como "#rrggbb", por ejemplo "#bfe6f5"',
});

const esquemaDeMundo = z
  .strictObject({
    pixelesPorMetro: z.number().positive().default(AJUSTES_DEL_MUNDO_POR_DEFECTO.pixelesPorMetro),
    // `prefault({})`: si falta la sección, se lee como si viniera vacía y entran sus valores por defecto.
    camara: esquemaDeCamara.prefault({}),
    fondo: esquemaDeColor.default(AJUSTES_DEL_MUNDO_POR_DEFECTO.colorDeFondo),
    sonidos: z.strictObject({ musica: z.string().min(1).optional() }).prefault({}),
    planos: z.record(z.string(), esquemaDePlano).default({}),
    franjas: z.enum(GROSORES_DE_FRANJAS).optional(),
  })
  .transform(
    (json): AjustesDelMundo => ({
      pixelesPorMetro: json.pixelesPorMetro,
      camara: json.camara,
      colorDeFondo: json.fondo,
      sonidos: json.sonidos,
      planos: json.planos,
      franjas: json.franjas,
    }),
  );

const esquemaDeEstado = z.strictObject({
  objetivos: z.array(z.string().min(1)).default([]),
  variables: z.array(z.string().min(1)).default([]),
  compartidas: z.array(z.string().min(1)).optional(),
  lista: z.record(z.string(), z.string()).default({}),
  dinero: z.number().optional(),
});

const esquemaDeRama = z
  .strictObject({ cuando: esquemaDeCondicion.optional(), dice: z.array(esquemaDePaso) })
  .transform((json): Rama => ({ condicion: json.cuando, pasos: json.dice }));

const esquemaDeAlVolver: z.ZodType<AlVolver> = z.strictObject({
  siLogrado: esquemaDePasosOSecuencia,
  siNo: esquemaDePasosOSecuencia,
});

const esquemaDeSenalDePendiente: z.ZodType<SenalDePendiente> = z.strictObject({
  visibleCuando: esquemaDeCondicion.optional(),
});

const esquemaDeInterlocutor: z.ZodType<Interlocutor> = z.strictObject({
  dialogo: z.array(esquemaDeRama),
  alVolver: esquemaDeAlVolver.optional(),
  senal: esquemaDeSenalDePendiente.optional(),
});

const esquemaDeFlecha: z.ZodType<FlechaDeSalida> = z.strictObject({
  visibleCuando: esquemaDeCondicion.optional(),
  texto: z.string().optional(),
});

const esquemaDeSalida: z.ZodType<Salida> = z.strictObject({
  destino: z.string().min(1),
  requiere: esquemaDeCondicion.optional(),
  siBloqueada: esquemaDePasosOSecuencia.optional(),
  flecha: esquemaDeFlecha.optional(),
});

// Sección `cinematicas` (docs/DISENO-3.0.md sección 7.1):
//
//   "intro": {
//     "inicia": "alEntrar",          // "alEntrar" | "manual" | { "zona": nombre } | { "objetivo": nombre }
//     "cuando": "no vista.intro",    // opcional; si falta, la cinemática se ve una sola vez
//     "saltable": true,              // opcional; por defecto sí se puede saltar
//     "pasos": [ ... ]               // o bien "codigo": "intro"
//   }

const MENSAJE_DE_INICIO = 'se espera "alEntrar", "manual", { "zona": nombre } o { "objetivo": nombre }';

const esquemaDeInicio: z.ZodType<InicioDeCinematica> = z.unknown().transform((json, contexto): InicioDeCinematica => {
  if (json === 'alEntrar') return { tipo: 'alEntrar' };
  if (json === 'manual') return { tipo: 'manual' };

  if (esObjetoPlano(json)) {
    const claves = Object.keys(json);
    const soloTraeUnaClave = claves.length === 1;
    if (soloTraeUnaClave && typeof json.zona === 'string' && json.zona !== '') {
      return { tipo: 'zona', zona: json.zona };
    }
    if (soloTraeUnaClave && typeof json.objetivo === 'string' && json.objetivo !== '') {
      return { tipo: 'objetivo', objetivo: json.objetivo };
    }
  }
  contexto.addIssue({ code: 'custom', message: MENSAJE_DE_INICIO });
  return z.NEVER;
});

const formaDeCinematica = z.strictObject({
  inicia: esquemaDeInicio,
  cuando: esquemaDeCondicion.optional(),
  saltable: z.boolean().default(true),
  pasos: z.array(esquemaDePaso).optional(),
  codigo: z.string().min(1).optional(),
});

/** Las cinemáticas se leen todas juntas porque cada una necesita su id (la clave) para su condición por defecto. */
const esquemaDeCinematicas: z.ZodType<Record<string, Cinematica>> = z
  .record(z.string(), formaDeCinematica)
  .transform((cinematicasEnJson, contexto): Record<string, Cinematica> => {
    const cinematicas: Record<string, Cinematica> = {};

    for (const id of Object.keys(cinematicasEnJson)) {
      const json = cinematicasEnJson[id]!; // `id` viene de `Object.keys`, así que existe

      let guion: GuionDeCinematica | undefined;
      if (json.pasos !== undefined && json.codigo === undefined) {
        guion = { tipo: 'pasos', pasos: json.pasos };
      }
      if (json.codigo !== undefined && json.pasos === undefined) {
        guion = { tipo: 'codigo', nombre: json.codigo };
      }
      if (guion === undefined) {
        contexto.addIssue({
          code: 'custom',
          path: [id],
          message: 'una cinemática lleva "pasos" o "codigo": uno de los dos, ni ambos ni ninguno',
        });
        continue;
      }

      // Sin `cuando`, la cinemática solo empieza si todavía no se ha visto.
      const todaviaNoSeHaVisto: Condicion = {
        tipo: 'no',
        condicion: { tipo: 'variable', nombre: PREFIJO_DE_VISTAS + id },
      };
      cinematicas[id] = {
        inicio: json.inicia,
        condicion: json.cuando ?? todaviaNoSeHaVisto,
        saltable: json.saltable,
        guion,
      };
    }
    return cinematicas;
  });

export const esquemaDeContenido: z.ZodType<Contenido> = z.strictObject({
  meta: esquemaDeMeta,
  jugador: esquemaDeJugador.optional(),
  // `prefault({})`: si el nivel no trae la sección, se lee como si trajera una vacía.
  mundo: esquemaDeMundo.prefault({}),
  estado: esquemaDeEstado.prefault({}),
  secuencias: z.record(z.string(), z.array(esquemaDePaso)).default({}),
  npcs: z.record(z.string(), esquemaDeInterlocutor).default({}),
  interactivos: z.record(z.string(), esquemaDeInterlocutor).default({}),
  comentarios: z.record(z.string(), z.array(esquemaDeLinea)).default({}),
  cinematicas: esquemaDeCinematicas.prefault({}),
  salida: esquemaDeSalida.optional(),
});
