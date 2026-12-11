// Comprueba la conexión con la voz del host sin depender de los altavoces del dispositivo.

import { expect, mock, test } from 'bun:test';
import { AudioDelNavegador } from './audio-del-navegador.ts';

test('una frase sin grabación ni proveedor termina sin voz', async () => {
  const audio = new AudioDelNavegador(undefined);
  expect(await audio.decir({ texto: 'Hola', idioma: 'es' }, new AbortController().signal)).toBe('sin_voz');
});

test('la voz del host recibe la frase, el volumen y la señal del juego', async () => {
  const decir = mock(async (): Promise<'dicho'> => 'dicho');
  const destruir = mock(() => {});
  const audio = new AudioDelNavegador({ decir, destruir });
  audio.ajustarVolumenes({ general: 0.5, voces: 0.5, efectos: 1, musica: 1, silenciado: false });
  const senal = new AbortController().signal;
  const voz = { tono: 1.2, velocidad: 1 };
  expect(await audio.decir({ texto: 'Hello', idioma: 'en', voz }, senal)).toBe('dicho');
  expect(decir).toHaveBeenCalledWith({ texto: 'Hello', idioma: 'en', voz, volumen: 0.25 }, senal);
  audio.destruir();
  audio.destruir();
  expect(destruir).toHaveBeenCalledTimes(1);
});

test('un fallo del proveedor deja continuar la frase sin voz', async () => {
  const audio = new AudioDelNavegador({ async decir() { throw new Error('voz desconectada'); } });
  expect(await audio.decir({ texto: 'Hola', idioma: 'es' }, new AbortController().signal)).toBe('sin_voz');
});
