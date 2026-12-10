// Reglas para las rutas de archivos de assets (AGENTS.md sección 2, principio 5: solo se piden archivos permitidos):
// qué rutas son seguras (relativas a su carpeta de assets: sin subir de carpeta, sin raíz, sin URL), cómo sacar
// la extensión y el nombre de una ruta, qué tipo de asset es cada extensión y cómo se arma la ruta bajo la
// `raizDeAssets` que da el host.

/** Los tipos de archivo que el motor reconoce como assets, por extensión (en minúsculas, con punto). */
const TIPO_POR_EXTENSION: Readonly<Record<string, 'imagen' | 'audio' | 'video'>> = {
  '.svg': 'imagen',
  '.mp3': 'audio',
  '.ogg': 'audio',
  '.wav': 'audio',
  '.m4a': 'audio',
  '.mp4': 'video',
};

// Imágenes que no son SVG. No son assets válidos: se rechazan con un error en vez de ignorarse sin avisar.
const EXTENSIONES_DE_IMAGEN_DE_PIXELES = ['.png', '.webp', '.jpg', '.jpeg', '.gif', '.avif', '.bmp'];

/** Lo que se dice cuando una imagen no es SVG. */
export const MENSAJE_SOLO_SVG = 'el motor solo acepta imágenes SVG; conviértela a .svg';

// Una barra normal o invertida. Sirve para separar las carpetas de una ruta escrita en cualquier sistema.
const SEPARADOR_DE_CARPETAS = /[\\/]/;

// Una ruta que empieza con un esquema de URL. Ejemplos que acepta: "https://sitio/a.svg", "data:image/png", "file:a".
const EMPIEZA_CON_ESQUEMA_DE_URL = /^[a-z][a-z0-9+.-]*:/i;

/** Dice si la ruta se puede usar para pedir un archivo dentro de una carpeta de assets. */
export function esRutaSeguraDeAsset(ruta: string): boolean {
  // Se revisa también la versión decodificada: "%2e%2e" es otra forma de escribir "..".
  const rutaDecodificada = decodificar(ruta).trim();

  if (rutaDecodificada === '') return false;

  const partes = rutaDecodificada.split(SEPARADOR_DE_CARPETAS);
  const subeDeCarpeta = partes.includes('..');
  const empiezaEnLaRaiz = partes[0] === '';
  const esUnaUrl = EMPIEZA_CON_ESQUEMA_DE_URL.test(rutaDecodificada);

  return !subeDeCarpeta && !empiezaEnLaRaiz && !esUnaUrl;
}

/** La extensión en minúsculas y con punto. Ejemplo: `'img/Foto.PNG'` → `'.png'`. Sin extensión, `''`. */
export function extensionDe(ruta: string): string {
  const nombre = nombreDeArchivoDe(ruta);
  const posicionDelPunto = nombre.lastIndexOf('.');
  if (posicionDelPunto <= 0) return '';
  return nombre.slice(posicionDelPunto).toLowerCase();
}

/** El nombre del archivo sin carpetas ni extensión. Ejemplo: `'img/spr_mama.svg'` → `'spr_mama'`. */
export function nombreSinExtensionDe(ruta: string): string {
  const nombre = nombreDeArchivoDe(ruta);
  const extension = extensionDe(ruta);
  return nombre.slice(0, nombre.length - extension.length);
}

/** Dice si el archivo es una imagen de píxeles (`.png`, `.webp`…), formato que el motor no acepta: solo SVG. */
export function esImagenDePixeles(ruta: string): boolean {
  return EXTENSIONES_DE_IMAGEN_DE_PIXELES.includes(extensionDe(ruta));
}

/** Qué clase de asset es un archivo, por su extensión. `undefined` = no es un asset (se ignora). */
export function tipoDeArchivoDeAsset(ruta: string): 'imagen' | 'audio' | 'video' | undefined {
  const extension = extensionDe(ruta);
  if (!Object.hasOwn(TIPO_POR_EXTENSION, extension)) return undefined;
  return TIPO_POR_EXTENSION[extension];
}

function nombreDeArchivoDe(ruta: string): string {
  const partes = ruta.split(SEPARADOR_DE_CARPETAS);
  return partes[partes.length - 1]!; // `split` siempre devuelve al menos una parte
}

function decodificar(ruta: string): string {
  try {
    return decodeURIComponent(ruta);
  } catch (error) {
    // Un "%" mal escrito no se puede decodificar; en ese caso se revisa la ruta tal como llegó.
    if (error instanceof URIError) return ruta;
    throw error;
  }
}

// --- Assets bajo `raizDeAssets` ---
// Con `raizDeAssets` (una carpeta o un CDN) los assets se buscan bajo esa raíz, con la misma estructura de
// carpetas (docs/DISENO-3.0.md sección 8.3). La raíz ocupa el lugar de la carpeta que contiene a las de los niveles:
//
//   nivel:    /niveles/barrio/nivel.json      raíz: https://assets.pardalis.mx/aventura/
//   carpeta "."         archivo img/spr_tortu.svg  →  barrio/img/spr_tortu.svg
//   carpeta "../comun"  archivo img/spr_tommy.svg  →  comun/img/spr_tommy.svg

/**
 * La ruta de un archivo de assets a partir de la raíz.
 * Devuelve `undefined` si la carpeta sube tanto con `..` que se sale de la raíz.
 */
export function rutaDesdeLaRaizDeAssets(
  direccionDelNivel: string,
  carpeta: string,
  archivo: string,
): string | undefined {
  const partesDelNivel = direccionDelNivel.split('/');
  // La última parte es "nivel.json"; la anterior es la carpeta del nivel. Si no hay, el nivel está en la raíz.
  const carpetaDelNivel = partesDelNivel[partesDelNivel.length - 2] ?? '';

  const partes = [carpetaDelNivel, ...carpeta.split('/'), ...archivo.split('/')];
  const ruta: string[] = [];
  for (const parte of partes) {
    if (parte === '' || parte === '.') continue;
    if (parte === '..') {
      if (ruta.length === 0) return undefined;
      ruta.pop();
      continue;
    }
    ruta.push(parte);
  }
  return ruta.join('/');
}
