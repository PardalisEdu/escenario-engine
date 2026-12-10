// El resultado de leer un archivo que viene de afuera (nivel.json, contenido, assets.json).

/** Resultado de leer un archivo: o el valor ya revisado, o la lista de lo que está mal. */
export type Lectura<Valor> =
  | { readonly tipo: 'leido'; readonly valor: Valor }
  | { readonly tipo: 'invalido'; readonly errores: readonly string[] };
