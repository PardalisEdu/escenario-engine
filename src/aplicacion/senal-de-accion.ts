// Combina la cancelación local de una acción con las señales externas que pueden interrumpirla.

/** Al terminar la acción, abortar el controlador local libera también el enlace en versiones antiguas de Safari. */
export function senalDeAccion(local: AbortController, ...externas: AbortSignal[]): AbortSignal {
  if (typeof AbortSignal.any === 'function') return AbortSignal.any([local.signal, ...externas]);
  if (externas.some((externa) => externa.aborted)) {
    local.abort();
  } else if (!local.signal.aborted) {
    const cancelar = (): void => local.abort();
    for (const externa of externas) externa.addEventListener('abort', cancelar, { once: true });
    local.signal.addEventListener('abort', () => {
      for (const externa of externas) externa.removeEventListener('abort', cancelar);
    }, { once: true });
  }
  return local.signal;
}
