import type { Product } from "./products";
import type { Tramo } from "./tramos";

/* ══════════════════════════════════════════════════════════════
   CONTENIDO EDITABLE — lógica pura (sin React, sin base de datos)

   Qué resuelve: el TÍTULO, la FOTO, la DESCRIPCIÓN, el PRECIO y los
   PRECIOS POR TRAMOS DE CANTIDAD de un producto se pueden editar desde
   /admindistribucion sin tocar código ni hacer deploy (y se pueden AGREGAR
   valores de opción, nunca quitar). Los valores de `products.ts` siguen
   siendo la BASE; la base de datos guarda únicamente lo que se editó.

       Precedencia:   override de la base   >   valor de products.ts

   ⚠️⚠️ ESTO FALLA ABIERTO — AL REVÉS QUE EL STOCK ⚠️⚠️

   Si la base no responde, o si una fila guardada quedó corrupta, se usan
   los valores del código. Nunca se muestra un producto sin descripción ni
   sin precio.

   El stock falla CERRADO (sin datos → agotado) porque prometer stock que
   no existe cuesta una venta caída y un cliente enojado. Acá el criterio
   es el OPUESTO: una descripción desactualizada es molesta, pero un
   producto sin descripción o sin precio directamente no se puede vender.

   ⚠️ NO "corregir" esto para que se parezca al stock. Son criterios
   opuestos a propósito, cada uno por su motivo.
   ══════════════════════════════════════════════════════════════ */

/* ─── Límites ───
   Topes de cordura para lo que llega por la API. No son reglas de negocio:
   están para que un payload absurdo no entre a la base. */

/** Largo máximo de un título. El más largo del catálogo tiene 49
 *  ("Auriculares inalámbricos con cancelación de ruido"), y arriba de ~80
 *  la card lo corta feo. */
export const LARGO_MAX_NOMBRE = 80;

/** Largo máximo de una descripción. Las del catálogo rondan los 200. */
export const LARGO_MAX_DESCRIPCION = 600;

/** Máximo de tramos de descuento por producto (sin contar el de 1 unidad,
 *  que es el precio). El que más tiene hoy lleva 5. */
export const MAX_TRAMOS = 10;

/** Desde cuántas unidades puede arrancar, como mucho, un tramo. El más
 *  alto hoy es 50; arriba de esto ya es una venta mayorista por chat. */
export const DESDE_MAX = 999;

/** Techo de cualquier precio en pesos: el simple y el de cada tramo.
 *  No es una regla de negocio, es un tope de cordura para que un cero de
 *  más no entre a la base. Entra holgado en un `integer` de Postgres. */
export const PRECIO_MAX = 100_000_000;

/**
 * Override guardado para un producto.
 *
 * Cada campo es independiente y tiene TRES estados:
 *   - ausente / null  → no hay override: manda el valor de products.ts
 *   - valor válido    → manda el override
 *   - `tramos: []`    → override explícito "este producto NO tiene precios
 *     por cantidad", aunque el código sí se los defina. Es lo que permite
 *     apagarlos sin hacer deploy.
 */
export interface OverrideContenido {
  /** Título del producto. ⚠️ NO pisa `cartName`: los productos que lo
   *  declaran siguen entrando al carrito y al WhatsApp con ese nombre
   *  corto. Es a propósito — ver la nota en `aplicarOverride`. */
  nombre?: string | null;
  /** Foto PRINCIPAL subida desde el panel (URL de Vercel Blob).
   *  ⚠️ NO toca `imagenesPorOpcion`: en las fundas, las fotos por color
   *  siguen siendo las del código. Sólo reemplaza la de la grilla. */
  imagen?: string | null;
  descripcion?: string | null;
  /** Precio de 1 unidad, en pesos enteros. Es también el primer tramo:
   *  los tramos sólo guardan los descuentos de 2 unidades para arriba. */
  precio?: number | null;
  /** Precios POR UNIDAD por tramos de cantidad (ver tramos.ts). Sólo los
   *  descuentos: el tramo de 1 es siempre el precio. `[]` = apagados. */
  tramos?: Tramo[] | null;
  /** Valores de opción AGREGADOS desde el panel, por label de grupo:
   *  `{ "Color": ["Dorado"] }`.
   *
   *  ⚠️ Es puramente ADITIVO. Nunca quita un valor que esté en el código:
   *  si se pudiera, quedaría stock huérfano y los carritos guardados con
   *  esa variante apuntarían a algo que ya no existe. Por eso tampoco hay
   *  acción de borrado en la API — no es sólo que la interfaz no la
   *  ofrezca: no existe. */
  opcionesExtra?: Record<string, string[]> | null;
}

/** Overrides indexados por id de producto. */
export type MapaContenido = Record<string, OverrideContenido>;

export type Resultado<T> = { ok: true; valor: T } | { ok: false; error: string };

/* ─── Validaciones ───
   Las usa el handler de escritura ANTES de guardar, y también la
   resolución al leer: una fila que no pasa se descarta y se cae al
   código. Así una fila corrupta no rompe la web. */

/** Valida un título. Devuelve el texto ya recortado. */
export function validarNombre(entrada: unknown): Resultado<string> {
  if (typeof entrada !== "string") {
    return { ok: false, error: "El título tiene que ser texto." };
  }
  const texto = entrada.trim();
  if (texto === "") {
    return {
      ok: false,
      error: "El título no puede quedar vacío. Si querés el original, usá «Volver al código».",
    };
  }
  if (texto.length > LARGO_MAX_NOMBRE) {
    return {
      ok: false,
      error: `El título no puede pasar de ${LARGO_MAX_NOMBRE} caracteres (tiene ${texto.length}).`,
    };
  }
  return { ok: true, valor: texto };
}

/* ─── Valores de opción ─── */

/** Largo máximo de un valor de opción. El más largo hoy tiene 15
 *  ("Rojo desgastado"); arriba de 40 no entra en el botón del modal. */
export const LARGO_MAX_VALOR = 40;

/** Tope de valores por grupo. El grupo más largo que tuvo el catálogo
 *  (los colores de una funda) llegó a 14. */
export const MAX_VALORES_POR_GRUPO = 40;

/**
 * Forma canónica de un valor, sólo para COMPARAR.
 *
 * Sin distinguir mayúsculas ni espacios sobrantes, para que "negro",
 * " Negro " y "NEGRO" cuenten como el mismo y no se dupliquen en el
 * selector. Lo que se guarda es el texto tal como lo escribieron: esto
 * es únicamente el criterio de igualdad.
 */
export function normalizarValor(valor: string): string {
  return valor.trim().replace(/\s+/g, " ").toLowerCase();
}

/** Valida un valor de opción nuevo. Devuelve el texto ya recortado. */
export function validarValorOpcion(entrada: unknown): Resultado<string> {
  if (typeof entrada !== "string") {
    return { ok: false, error: "El valor tiene que ser texto." };
  }
  const texto = entrada.trim().replace(/\s+/g, " ");
  if (texto === "") return { ok: false, error: "Escribí un valor antes de agregarlo." };
  if (texto.length > LARGO_MAX_VALOR) {
    return {
      ok: false,
      error: `El valor no puede pasar de ${LARGO_MAX_VALOR} caracteres (tiene ${texto.length}).`,
    };
  }
  return { ok: true, valor: texto };
}

/* ─── Imagen ─── */

/** Host donde viven las fotos subidas desde el panel. Tiene que coincidir
 *  con `images.remotePatterns` de next.config.ts: si no coinciden,
 *  `next/image` rechaza la URL y la foto no se ve. */
const HOST_BLOB = ".public.blob.vercel-storage.com";

/**
 * Valida la ruta de una imagen guardada como override.
 *
 * Acepta sólo dos formas: una URL https de nuestro Blob, o una ruta
 * relativa `/images/...` (las que viven en el repo). Cualquier otra cosa
 * se descarta y queda la del código.
 *
 * No es sólo higiene: si una fila corrupta metiera un host cualquiera,
 * `next/image` lo rechazaría y el producto quedaría sin foto. Prefiero
 * descartarlo acá y mostrar la del código.
 */
export function validarImagen(entrada: unknown): Resultado<string> {
  if (typeof entrada !== "string") {
    return { ok: false, error: "La imagen tiene que ser una ruta de texto." };
  }
  const ruta = entrada.trim();
  if (ruta === "") return { ok: false, error: "La ruta de la imagen está vacía." };

  if (ruta.startsWith("/images/")) return { ok: true, valor: ruta };

  try {
    const url = new URL(ruta);
    if (url.protocol === "https:" && url.hostname.endsWith(HOST_BLOB)) {
      return { ok: true, valor: ruta };
    }
  } catch {
    /* No es una URL válida: cae al error de abajo */
  }
  return { ok: false, error: "Esa imagen no está alojada en un lugar permitido." };
}

/** Valida una descripción. Devuelve el texto ya recortado. */
export function validarDescripcion(entrada: unknown): Resultado<string> {
  if (typeof entrada !== "string") {
    return { ok: false, error: "La descripción tiene que ser texto." };
  }
  const texto = entrada.trim();
  if (texto === "") {
    return {
      ok: false,
      error: "La descripción no puede quedar vacía. Si querés el texto original, usá «Volver al código».",
    };
  }
  if (texto.length > LARGO_MAX_DESCRIPCION) {
    return {
      ok: false,
      error: `La descripción no puede pasar de ${LARGO_MAX_DESCRIPCION} caracteres (tiene ${texto.length}).`,
    };
  }
  return { ok: true, valor: texto };
}

/**
 * Valida un precio simple.
 *
 * Entero de pesos, positivo y por debajo del tope de cordura. Sin
 * centavos: el catálogo entero está en pesos redondos y el sitio los
 * muestra sin decimales, así que aceptar 4500.5 sólo lograría que se
 * viera "$4.500,5" en la pill.
 *
 * ⚠️ NO valida nada contra los tramos, a propósito: los dos campos se
 * guardan por separado, así que una regla cruzada haría imposible
 * cambiarlos (ver `validarTramos`).
 */
export function validarPrecio(entrada: unknown): Resultado<number> {
  if (entrada === null || entrada === undefined || entrada === "") {
    return {
      ok: false,
      error: "El precio no puede quedar vacío. Si querés el original, usá «Volver al código».",
    };
  }
  if (typeof entrada !== "number" || !Number.isFinite(entrada)) {
    return { ok: false, error: "El precio tiene que ser un número." };
  }
  if (!Number.isInteger(entrada)) {
    return {
      ok: false,
      error: `El precio tiene que ser un número entero, sin centavos (llegó ${entrada}).`,
    };
  }
  if (entrada <= 0) {
    return { ok: false, error: "El precio tiene que ser mayor que 0." };
  }
  if (entrada > PRECIO_MAX) {
    return {
      ok: false,
      error: `El precio es demasiado grande: el máximo es $${PRECIO_MAX.toLocaleString("es-AR")}.`,
    };
  }
  return { ok: true, valor: entrada };
}

const esEntero = (n: unknown): n is number => typeof n === "number" && Number.isInteger(n);

/**
 * Valida los tramos de precio por cantidad (ver tramos.ts).
 *
 * Cada tramo es `{ desde, precio }`: desde cuántas unidades rige y el
 * precio POR UNIDAD. Sólo los descuentos — el tramo de 1 unidad es el
 * precio del producto y no va acá, por eso `desde` arranca en 2.
 *
 * Se aceptan en cualquier orden y se devuelven ORDENADOS por `desde`: así
 * en el panel se puede agregar un tramo al final aunque vaya en el medio.
 * Ya ordenados, cada uno tiene que ser MÁS BARATO que el anterior: si no,
 * llevar más unidades saldría igual o más caro, y es un error de carga.
 *
 * ⚠️ NO se compara contra el precio de 1 unidad, a propósito: el precio y
 * los tramos se guardan con acciones separadas, y una regla cruzada
 * trabaría el cambio en los dos sentidos (bajar el precio fallaría por
 * los tramos, y bajar los tramos por el precio). El panel AVISA si algún
 * tramo no es más barato que el precio, y la resolución lo ignora
 * (`normalizarEscala`): nunca se cobra más por llevar más.
 *
 * Una lista vacía es válida y significa "sin precios por cantidad".
 */
export function validarTramos(entrada: unknown): Resultado<Tramo[]> {
  if (!Array.isArray(entrada)) {
    return { ok: false, error: "Los precios por cantidad tienen que venir como una lista." };
  }
  if (entrada.length === 0) return { ok: true, valor: [] };

  if (entrada.length > MAX_TRAMOS) {
    return {
      ok: false,
      error: `Son demasiados tramos: ${entrada.length}. El máximo es ${MAX_TRAMOS}.`,
    };
  }

  const tramos: Tramo[] = [];
  for (const t of entrada) {
    const { desde, precio } = (t ?? {}) as Record<string, unknown>;

    if (desde === null || desde === undefined || desde === "") {
      return { ok: false, error: "Hay un tramo sin cantidad: completá desde cuántas unidades rige." };
    }
    if (!esEntero(desde)) {
      return { ok: false, error: "La cantidad de cada tramo tiene que ser un número entero de unidades." };
    }
    if (desde < 2) {
      return {
        ok: false,
        error: "Los tramos arrancan desde 2 unidades: el precio de 1 unidad es el precio del producto, más arriba.",
      };
    }
    if (desde > DESDE_MAX) {
      return { ok: false, error: `Un tramo no puede arrancar en más de ${DESDE_MAX} unidades.` };
    }

    const cuantas = `${desde} unidades`;
    if (precio === null || precio === undefined || precio === "") {
      return { ok: false, error: `Falta el precio del tramo de ${cuantas}.` };
    }
    if (typeof precio !== "number" || !Number.isFinite(precio)) {
      return { ok: false, error: `El precio del tramo de ${cuantas} tiene que ser un número.` };
    }
    if (!Number.isInteger(precio)) {
      return {
        ok: false,
        error: `El precio del tramo de ${cuantas} tiene que ser un número entero, sin centavos (llegó ${precio}).`,
      };
    }
    if (precio <= 0) {
      return { ok: false, error: `El precio del tramo de ${cuantas} tiene que ser mayor que 0.` };
    }
    if (precio > PRECIO_MAX) {
      return { ok: false, error: `El precio del tramo de ${cuantas} es demasiado grande.` };
    }
    tramos.push({ desde, precio });
  }

  tramos.sort((a, b) => a.desde - b.desde);

  for (let i = 1; i < tramos.length; i++) {
    const anterior = tramos[i - 1];
    const actual = tramos[i];
    if (actual.desde === anterior.desde) {
      return { ok: false, error: `Hay dos tramos que arrancan en ${actual.desde} unidades.` };
    }
    if (actual.precio >= anterior.precio) {
      return {
        ok: false,
        error:
          `El tramo de ${actual.desde} unidades ($${actual.precio.toLocaleString("es-AR")} c/u) tiene que ser ` +
          `más barato que el de ${anterior.desde} ($${anterior.precio.toLocaleString("es-AR")} c/u): ` +
          `si no, llevar más sale igual o más caro.`,
      };
    }
  }

  return { ok: true, valor: tramos };
}

/* ─── Resolución ─── */

/**
 * Devuelve el producto con su contenido efectivo aplicado.
 *
 * Fallar abierto en la práctica: cualquier override ausente, nulo o que
 * no pase la validación se DESCARTA en silencio y queda el valor del
 * código. Esta función no lanza nunca.
 *
 * Si no hay nada que cambiar devuelve el MISMO objeto, para no romper la
 * identidad referencial de la que dependen los memos de la grilla.
 */
export function aplicarOverride(product: Product, override?: OverrideContenido | null): Product {
  if (!override) return product;

  const parches: Partial<Product> = {};

  /* ⚠️ Se pisa `name` y NO `cartName`, a propósito. `cartName` es el nombre
     corto con el que el ítem entra al carrito y al mensaje de WhatsApp
     (hoy no lo usa ningún producto), y existe justamente para que esa
     línea del pedido no se vaya de largo. Editar el título cambia lo que
     se ve en la web; el pedido sigue diciendo el nombre corto. El panel lo
     avisa en los productos que tienen `cartName`. */
  if (override.nombre !== undefined && override.nombre !== null) {
    const v = validarNombre(override.nombre);
    if (v.ok && v.valor !== product.name) parches.name = v.valor;
  }

  /* ⚠️ Pisa `image` (la principal, la que ve la grilla) y NO
     `imagenesPorOpcion`. En un producto con foto por color, esas fotos siguen
     siendo las del código: subir una foto cambia sólo la de la grilla, y al
     elegir un color el modal sigue mostrando la de ese color.
     `imagenDeOpciones` cae en `image` sólo cuando no hay foto propia. */
  if (override.imagen !== undefined && override.imagen !== null) {
    const v = validarImagen(override.imagen);
    if (v.ok && v.valor !== product.image) parches.image = v.valor;
  }

  if (override.descripcion !== undefined && override.descripcion !== null) {
    const v = validarDescripcion(override.descripcion);
    if (v.ok && v.valor !== product.description) parches.description = v.valor;
  }

  /* El precio es el de 1 unidad y, a la vez, el primer tramo de la escala:
     no hay dos fuentes de verdad que puedan quedar desfasadas. Editarlo no
     toca los tramos, ni al revés. Si un tramo queda igual o más caro que el
     precio, la resolución (tramos.ts) lo ignora y el panel lo avisa. */
  if (override.precio !== undefined && override.precio !== null) {
    const v = validarPrecio(override.precio);
    if (v.ok && v.valor !== product.price) parches.price = v.valor;
  }

  /* Tramos. ⚠️ La regla de los vapers NO va acá: vive en `escalaDe`
     (tramos.ts), que es la que consultan la card, el modal y el carrito, y
     además el servidor rechaza guardarlos. Así no depende de que esta
     función se acuerde. */
  if (override.tramos !== undefined && override.tramos !== null) {
    const v = validarTramos(override.tramos);
    if (v.ok) {
      /* Lista vacía = "sin precios por cantidad". Se representa quitando el
         campo, que es lo que el resto del código entiende como sin tramos. */
      const nuevo = v.valor.length > 0 ? v.valor : undefined;
      if (!mismosTramos(nuevo, product.tramos)) parches.tramos = nuevo;
    }
  }

  /* ⚠️ Los valores de opción se SUMAN, nunca se restan. Los del código van
     primero y en su orden original; los agregados desde el panel se
     apilan al final. Un valor que ya exista (comparando sin mayúsculas ni
     espacios sobrantes) se ignora en vez de duplicarse.
     Que sea imposible quitar uno del código es lo que garantiza que no
     quede stock huérfano ni carritos apuntando a una variante inexistente. */
  if (override.opcionesExtra) {
    const opciones = aplicarExtras(product.options, override.opcionesExtra);
    if (opciones !== product.options) parches.options = opciones;
  }

  if (Object.keys(parches).length === 0) return product;
  return { ...product, ...parches };
}

/** Suma los valores extra a los grupos que existan. Devuelve el MISMO
 *  array si no hay nada nuevo, para no romper la identidad referencial. */
function aplicarExtras(
  grupos: Product["options"],
  extras: Record<string, string[]>
): Product["options"] {
  if (!grupos?.length) return grupos;

  let cambio = false;
  const salida = grupos.map((g) => {
    const nuevos = extras[g.label];
    if (!Array.isArray(nuevos) || nuevos.length === 0) return g;

    const vistos = new Set(g.values.map(normalizarValor));
    const suma: string[] = [];
    for (const bruto of nuevos) {
      const v = validarValorOpcion(bruto);
      if (!v.ok) continue; // fila corrupta: se descarta ese valor, no el grupo
      const clave = normalizarValor(v.valor);
      if (vistos.has(clave)) continue;
      vistos.add(clave);
      suma.push(v.valor);
    }
    if (suma.length === 0) return g;
    if (g.values.length + suma.length > MAX_VALORES_POR_GRUPO) return g;

    cambio = true;
    return { ...g, values: [...g.values, ...suma] };
  });

  return cambio ? salida : grupos;
}

/** Aplica los overrides a todo el catálogo, preservando identidades. */
export function aplicarOverrides(productos: Product[], mapa: MapaContenido | null): Product[] {
  if (!mapa || Object.keys(mapa).length === 0) return productos;

  let hubocambio = false;
  const salida = productos.map((p) => {
    const efectivo = aplicarOverride(p, mapa[p.id]);
    if (efectivo !== p) hubocambio = true;
    return efectivo;
  });

  /* Sin cambios reales, se devuelve el array original: si no, cada carga
     de overrides dispararía un re-render de la grilla entera para nada. */
  return hubocambio ? salida : productos;
}

function mismosTramos(a: Tramo[] | undefined, b: Tramo[] | undefined): boolean {
  const vacioA = !a || a.length === 0;
  const vacioB = !b || b.length === 0;
  if (vacioA || vacioB) return vacioA && vacioB;
  return (
    a!.length === b!.length &&
    a!.every((t, i) => t.desde === b![i].desde && t.precio === b![i].precio)
  );
}
