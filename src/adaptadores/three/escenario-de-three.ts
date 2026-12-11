// El escenario dibujado con Three.js: personajes y objetos de papel parados dentro de un lugar en 3D.
//
// Este archivo junta las piezas (cada una en su archivo): la cámara, los personajes, las texturas,
// las animaciones, los efectos y los toques. Aquí quedan el montaje de la escenografía y el dibujo de cada cuadro.
//
// Se verifica a mano en la demo (`bun ejemplo/servidor.ts`); no tiene pruebas automáticas porque necesita WebGL.

import { Color, Group, Scene, Vector3, WebGLRenderer } from 'three';
import type { Object3D } from 'three';
import type { AjustesDeCamara } from '#escenario/dominio/nivel/contenido';
import type { Punto } from '#escenario/dominio/mundo/geometria';
import type { GuiaDeDepuracion } from '#escenario/dominio/mundo/guias-de-depuracion';
import type { Mira } from '#escenario/dominio/mundo/mundo';
import type {
  Escenario,
  Escenografia,
  ImagenDeEscena,
  LugarEnPantalla,
  PersonajeDeEscena,
  Toque,
} from '#escenario/puertos/escenario';
import { AlmacenDeTexturas } from './almacen-de-texturas.ts';
import { AnimacionesDeHojas } from './animaciones-de-hojas.ts';
import { armarEscenografia } from './armar-escenografia.ts';
import { CamaraEnPerspectiva } from './camara-en-perspectiva.ts';
import { ConfetiDePapel } from './confeti-de-papel.ts';
import { DecoradoQueSeTransparenta } from './decorado-que-se-transparenta.ts';
import { DecoradoDePapel } from './decorado-de-papel.ts';
import { EfectoDeParticulas } from './efecto-de-particulas.ts';
import { crearOrdenDeLoTransparente } from './orden-de-lo-transparente.ts';
import { PersonajesDePapel } from './personajes-de-papel.ts';
import { liberarPieza } from './piezas-de-papel.ts';
import type { FabricaDeTexturas } from './texturas.ts';
import { ToquesDelLienzo } from './toques-del-lienzo.ts';

const ALTURA_DE_LOS_EFECTOS_EN_METROS = 0.9;

/** Un efecto que se está animando: chispas (efecto-de-particulas.ts) o confeti (confeti-de-papel.ts). */
interface EfectoEnEscena {
  /** Lo que se agrega a la escena mientras dura. */
  readonly objeto: Object3D;
  /** Lo mueve un cuadro. Devuelve `false` cuando ya terminó. */
  actualizar(segundos: number): boolean;
  liberar(): void;
}

/** Las pantallas muy finas no se aprovechan completas: dibujar tantos píxeles calienta las tablets. */
const DENSIDAD_MAXIMA_DE_DIBUJO = 2;

export class EscenarioDeThree implements Escenario {
  private readonly elemento: HTMLElement;
  private readonly fabrica: FabricaDeTexturas;
  private readonly dibujante: WebGLRenderer;
  private readonly escena = new Scene();
  private readonly camara = new CamaraEnPerspectiva();
  private readonly almacen: AlmacenDeTexturas;
  private readonly animaciones = new AnimacionesDeHojas();
  /** Los objetos que responden al toque, con el toque que les corresponde. */
  private readonly tocables = new Map<Object3D, Toque>();
  private readonly personajes: PersonajesDePapel;
  private readonly toques: ToquesDelLienzo;
  /** Todo lo que `montar` puso: se quita completo al montar otra escenografía. */
  private readonly escenografia = new Group();
  private readonly decorado: DecoradoDePapel;
  /** Cambia con cada `montar`: una escenografía que terminó de cargar tarde, para un lugar anterior, no se pone. */
  private numeroDeMontaje = 0;
  /** Lo parado del decorado, que se aclara mientras tapa al jugador. */
  private readonly loQueTapa = new DecoradoQueSeTransparenta();
  /** El personaje que es el jugador. `undefined` = el nivel no tiene. */
  private idDelJugador: string | undefined;
  /** Los efectos que se están animando ahora. */
  private efectos: EfectoEnEscena[] = [];
  /** Quita y libera las guías del modo depuración que se ven ahora. `undefined` = no hay ninguna. */
  private quitarGuiasActuales: (() => void) | undefined;
  /** Cambia con cada `mostrarGuias`: si dos pedidos se cruzan mientras cargan, gana el último. */
  private numeroDeGuias = 0;
  private readonly observadorDeTamano: ResizeObserver;
  private estaDestruido = false;

  /** Lanza un error si el navegador no puede crear un lienzo con WebGL. */
  constructor(elemento: HTMLElement, fabrica: FabricaDeTexturas) {
    this.elemento = elemento;
    this.fabrica = fabrica;
    this.almacen = new AlmacenDeTexturas(fabrica);
    this.personajes = new PersonajesDePapel({
      escena: this.escena,
      almacen: this.almacen,
      animaciones: this.animaciones,
      tocables: this.tocables,
    });
    this.decorado = new DecoradoDePapel({
      grupo: this.escenografia,
      almacen: this.almacen,
      animaciones: this.animaciones,
      tocables: this.tocables,
      loQueTapa: this.loQueTapa,
    });
    this.dibujante = new WebGLRenderer({ antialias: true });
    this.dibujante.setPixelRatio(Math.min(fabrica.densidadDePantalla, DENSIDAD_MAXIMA_DE_DIBUJO));
    // Las hojas de papel se enciman según dónde pisan, no según su centro: ver orden-de-lo-transparente.ts.
    this.dibujante.setTransparentSort(crearOrdenDeLoTransparente(this.camara.camara));
    this.escena.add(this.escenografia);

    const lienzo = this.dibujante.domElement;
    lienzo.style.display = 'block';
    // Evita que el navegador desplace o amplíe la página al tocar el juego.
    lienzo.style.touchAction = 'none';
    elemento.appendChild(lienzo);
    this.toques = new ToquesDelLienzo({ lienzo, camara: this.camara.camara, tocables: this.tocables });

    this.observadorDeTamano = new ResizeObserver(() => this.ajustarAlElemento());
    this.observadorDeTamano.observe(elemento);
    this.ajustarAlElemento();
  }

  async montar(escenografia: Escenografia): Promise<void> {
    this.numeroDeMontaje++;
    const esteMontaje = this.numeroDeMontaje;
    this.almacen.empezarOtroLugar();

    // Primero se descarga todo y hasta el final se cambia lo que se ve: así el lugar anterior no queda a medias.
    const lista = await armarEscenografia(escenografia, this.almacen);
    if (this.estaDestruido || esteMontaje !== this.numeroDeMontaje) return;

    this.quitarEscenografia();
    this.personajes.quitarTodos();
    this.escena.background = new Color(escenografia.colorDeFondo);
    for (const pieza of lista.fondo) {
      this.escenografia.add(pieza);
    }
    this.decorado.poner(lista.decorado);
  }

  cambiarVisibilidadDelDecorado(indice: number, opciones: { readonly esVisible: boolean }): void {
    this.decorado.cambiarVisibilidad(indice, opciones.esVisible);
  }

  async ponerDibujoDeDecorado(
    indice: number,
    imagen: ImagenDeEscena,
    opciones: { readonly repite: boolean },
  ): Promise<void> {
    await this.decorado.ponerDibujo(indice, imagen, opciones);
  }

  async agregarPersonaje(personaje: PersonajeDeEscena): Promise<void> {
    await this.personajes.agregar(personaje);
  }

  quitarPersonaje(id: string): void {
    this.personajes.quitar(id);
  }

  moverPersonaje(id: string, posicion: Punto): void {
    this.personajes.mover(id, posicion);
  }

  voltearPersonaje(id: string, mira: Mira): void {
    this.personajes.voltear(id, mira);
  }

  async ponerDibujoDePersonaje(
    id: string,
    imagen: ImagenDeEscena,
    opciones: { readonly repite: boolean },
  ): Promise<void> {
    await this.personajes.ponerDibujo(id, imagen, opciones);
  }

  async precargar(imagenes: readonly ImagenDeEscena[]): Promise<void> {
    await Promise.all(imagenes.map((imagen) => this.almacen.cargar(imagen)));
    // Con esto el lugar ya tiene todo lo que usa: lo que quedó del lugar anterior y ya no hace falta, se libera.
    this.almacen.liberarLasQueSobran();
  }

  alCargarImagen(funcion: () => void): () => void {
    return this.almacen.alCargarUnArchivo(funcion);
  }

  lugarEnPantallaDe(id: string): LugarEnPantalla | undefined {
    const personaje = this.personajes.buscarLugarYAltura(id);
    if (personaje === undefined) return undefined;
    return this.lugarEnPantallaDelPunto(personaje.dondePisa, personaje.altoEnMetros);
  }

  lugarEnPantallaDelPunto(punto: Punto, alturaEnMetros: number): LugarEnPantalla {
    // `project` convierte un punto del espacio 3D a la medida de pantalla de Three.js:
    // de -1 a 1, con el centro en 0 y la `y` hacia arriba. De ahí se pasa a puntos de CSS.
    const enElEspacio = new Vector3(punto.x, alturaEnMetros, punto.y);
    enElEspacio.project(this.camara.camara);
    const lienzo = this.dibujante.domElement;
    return {
      x: ((enElEspacio.x + 1) / 2) * lienzo.clientWidth,
      y: ((1 - enElEspacio.y) / 2) * lienzo.clientHeight,
    };
  }

  reproducirEfecto(nombre: string, punto: Punto): void {
    if (this.estaDestruido) return;
    const efecto = this.crearEfecto(nombre, punto);
    if (efecto === undefined) return;
    this.efectos.push(efecto);
    this.escena.add(efecto.objeto);
  }

  /** El efecto de ese nombre, o `undefined` si no existe (la validación de niveles lo impide). */
  private crearEfecto(nombre: string, punto: Punto): EfectoEnEscena | undefined {
    // El efecto nace a la altura del pecho de un personaje parado en ese punto.
    const centro = new Vector3(punto.x, ALTURA_DE_LOS_EFECTOS_EN_METROS, punto.y);
    // El confeti llueve sobre todo lo que ve la cámara, por eso es el único que la necesita.
    if (nombre === 'confeti') return new ConfetiDePapel(this.camara.camara, centro);
    return EfectoDeParticulas.crear(nombre, centro);
  }

  marcarJugador(id: string | undefined): void {
    this.idDelJugador = id;
  }

  enfocar(punto: Punto, camara: AjustesDeCamara): void {
    this.camara.colocar(punto, camara);
    // Las medidas de pantalla que se piden después (dónde va un globo) deben salir de la cámara ya colocada.
    this.camara.camara.updateMatrixWorld();
  }

  dibujar(segundos: number): void {
    if (this.estaDestruido) return;
    this.personajes.avanzar(segundos);
    this.animaciones.avanzar(segundos);
    this.animarEfectos(segundos);
    const hojaDelJugador = this.idDelJugador === undefined ? undefined : this.personajes.buscarHoja(this.idDelJugador);
    this.loQueTapa.actualizar(this.camara.camara, hojaDelJugador, segundos);
    this.dibujante.render(this.escena, this.camara.camara);
  }

  async mostrarGuias(guias: readonly GuiaDeDepuracion[]): Promise<void> {
    this.numeroDeGuias++;
    const estePedido = this.numeroDeGuias;
    // El dibujo de las guías se importa hasta que hace falta: así el modo depuración no pesa en producción.
    const { crearGrupoDeGuias, liberarGrupoDeGuias } = await import('./guias-en-el-piso.ts');
    if (this.estaDestruido || estePedido !== this.numeroDeGuias) return;

    if (this.quitarGuiasActuales !== undefined) {
      this.quitarGuiasActuales();
      this.quitarGuiasActuales = undefined;
    }
    if (guias.length === 0) return;

    const grupo = crearGrupoDeGuias(guias, this.fabrica.crearLienzo);
    this.escena.add(grupo);
    this.quitarGuiasActuales = () => {
      this.escena.remove(grupo);
      liberarGrupoDeGuias(grupo);
    };
  }

  alTocar(funcion: (toque: Toque) => void): () => void {
    return this.toques.alTocar(funcion);
  }

  destruir(): void {
    if (this.estaDestruido) return;
    this.estaDestruido = true;

    this.toques.destruir();
    this.observadorDeTamano.disconnect();

    this.quitarEscenografia();
    this.personajes.quitarTodos();
    this.animaciones.olvidarTodas();
    this.tocables.clear();
    for (const efecto of this.efectos) {
      this.escena.remove(efecto.objeto);
      efecto.liberar();
    }
    this.efectos = [];
    if (this.quitarGuiasActuales !== undefined) {
      this.quitarGuiasActuales();
      this.quitarGuiasActuales = undefined;
    }
    this.almacen.liberarTodas();

    this.dibujante.dispose();
    this.dibujante.domElement.remove();
  }

  /** Mueve cada efecto y quita los que ya terminaron. */
  private animarEfectos(segundos: number): void {
    const efectosQueSiguen: EfectoEnEscena[] = [];
    for (const efecto of this.efectos) {
      const sigueVivo = efecto.actualizar(segundos);
      if (sigueVivo) {
        efectosQueSiguen.push(efecto);
      } else {
        this.escena.remove(efecto.objeto);
        efecto.liberar();
      }
    }
    this.efectos = efectosQueSiguen;
  }

  private quitarEscenografia(): void {
    this.loQueTapa.olvidarTodas();
    for (const pieza of this.escenografia.children) {
      this.tocables.delete(pieza);
      this.animaciones.olvidar(pieza);
      liberarPieza(pieza);
    }
    this.escenografia.clear();
    this.decorado.olvidarTodos();
  }

  /** Hace que el lienzo ocupe todo el elemento del host, también cuando este cambia de tamaño. */
  private ajustarAlElemento(): void {
    const ancho = this.elemento.clientWidth;
    const alto = this.elemento.clientHeight;
    if (ancho === 0 || alto === 0) return;
    this.dibujante.setSize(ancho, alto);
    this.camara.cambiarProporcion(ancho / alto);
    // Cambiar el tamaño borra el lienzo. Se dibuja de una vez, por si el juego está en pausa
    // y el siguiente cuadro tarda en llegar.
    this.dibujante.render(this.escena, this.camara.camara);
  }
}
