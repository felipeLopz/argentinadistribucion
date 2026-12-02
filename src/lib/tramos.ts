import type { Product } from "./products";
import { admitePromocion } from "./promos";

/* ══════════════════════════════════════════════════════════════
   PRECIOS POR TRAMOS DE CANTIDAD

   Archivo PURO: sin React ni base. El precio POR UNIDAD baja al llegar a
   ciertas cantidades:

       1 a 2 unidades   $30.999 c/u   ← `price`, siempre
       3 a 4 unidades   $29.500 c/u   ← { desde: 3, precio: 29500 }
       5 o más          $27.500 c/u   ← { desde: 5, precio: 27500 }

   ─── Dos formas, a propósito ───
   - `Product.tramos` guarda SÓLO los descuentos (desde 2 en adelante). El
     tramo de 1 unidad es SIEMPRE `price` y no se repite: así no puede haber
     dos fuentes de verdad desfasadas, que es el problema que tenía la
     vieja promo por pack (precio total por cantidad, ya retirada) con el
     precio simple.
   - La ESCALA (`EscalaPrecios`) es la tabla completa, con el tramo de 1
     incluido. Es lo que viaja al carrito: se congela al agregar el
     producto, igual que hoy se congela el precio (un cambio de precio no
     toca los carritos ya abiertos).

   ─── Nunca se cobra más por llevar más ───
   Un tramo que no sea más barato que el anterior se DESCARTA al armar la
   escala. No es una validación que trabe la carga (esa va en el panel): es
   la red de seguridad de la resolución, para que un dato mal cargado no
   le cobre más a quien lleva más unidades.

   ⚠️ Los vapers NO llevan tramos. Un descuento por cantidad es un
   incentivo a comprar más, que es justo lo que la regla de nicotina
   prohíbe. Es una regla del sistema, igual que en promos.ts: `escalaDe`
   consulta `admitePromocion` ANTES de mirar los datos, así que un vaper
   con tramos cargados cobra siempre `price`.
   ══════════════════════════════════════════════════════════════ */

export interface Tramo {
  /** Desde cuántas unidades rige. En `Product.tramos`, de 2 para arriba. */
  desde: number;
  /** Precio POR UNIDAD, en pesos enteros. */
  precio: number;
}

/** Tabla completa y ya saneada: el primer tramo es `{ desde: 1, precio:
 *  price }` y los siguientes tienen `desde` creciente y `precio`
 *  decreciente. Es la que se guarda en el ítem del carrito. */
export type EscalaPrecios = Tramo[];

const esEnteroPositivo = (n: unknown): n is number =>
  typeof n === "number" && Number.isInteger(n) && n > 0;

function esTramo(t: unknown): t is Tramo {
  if (!t || typeof t !== "object") return false;
  const { desde, precio } = t as Record<string, unknown>;
  return esEnteroPositivo(desde) && esEnteroPositivo(precio);
}

/**
 * Arma la escala completa a partir del precio de 1 unidad y los tramos de
 * descuento. Ordena por `desde` y descarta lo que no sirva: tramos
 * inválidos, `desde` menor a 2 o repetido, y cualquier precio que no sea
 * más barato que el del tramo anterior.
 *
 * Devuelve `null` si no queda ningún descuento: un producto sin tramos
 * efectivos se comporta exactamente como uno de precio simple.
 */
export function normalizarEscala(
  base: number | undefined,
  tramos: readonly unknown[] | null | undefined
): EscalaPrecios | null {
  if (!esEnteroPositivo(base) || !Array.isArray(tramos) || tramos.length === 0) return null;

  const candidatos = tramos.filter(esTramo).filter((t) => t.desde >= 2);
  /* `sort` es estable: entre dos tramos con el mismo `desde` queda el que
     venía primero, y el segundo se descarta abajo por no avanzar. */
  candidatos.sort((a, b) => a.desde - b.desde);

  const escala: EscalaPrecios = [{ desde: 1, precio: base }];
  for (const t of candidatos) {
    const anterior = escala[escala.length - 1];
    if (t.desde > anterior.desde && t.precio < anterior.precio) {
      escala.push({ desde: t.desde, precio: t.precio });
    }
  }
  return escala.length > 1 ? escala : null;
}

/**
 * La escala de un producto, o `null` si se vende a precio simple.
 *
 * ⚠️ Acá vive la regla de los vapers: si el producto no admite promoción,
 * no tiene escala, tenga lo que tenga cargado.
 */
export function escalaDe(product: Product): EscalaPrecios | null {
  if (!admitePromocion(product)) return null;
  return normalizarEscala(product.price, product.tramos);
}

/**
 * Precio por unidad que corresponde a `cantidad` según una escala: el del
 * tramo con el `desde` más alto que no se pase de la cantidad. Con 4
 * unidades y tramos en 3 y 5, rige el de 3.
 *
 * Es DEFENSIVA a propósito, porque la usa el carrito sobre lo que guardó en
 * localStorage: con una escala que no sea un array, una cantidad inválida o
 * ningún tramo aplicable devuelve `null`, y quien la llama se queda con el
 * precio que ya tenía.
 */
export function precioDeEscala(escala: unknown, cantidad: number): number | null {
  if (!Array.isArray(escala) || !esEnteroPositivo(cantidad)) return null;
  let elegido: Tramo | null = null;
  for (const t of escala) {
    if (!esTramo(t) || t.desde > cantidad) continue;
    if (!elegido || t.desde > elegido.desde) elegido = t;
  }
  return elegido ? elegido.precio : null;
}

/** Precio por unidad de un producto para una cantidad. Sin escala (o en
 *  un vaper), es `price`. */
export function precioUnitario(product: Product, cantidad: number): number | undefined {
  const escala = escalaDe(product);
  return (escala && precioDeEscala(escala, cantidad)) ?? product.price;
}

export interface ProximoTramo {
  /** Desde cuántas unidades rige el próximo tramo. */
  desde: number;
  /** Su precio por unidad. */
  precio: number;
  /** Cuántas unidades faltan para llegar. */
  faltan: number;
  /** Cuánto se ahorra POR UNIDAD en ese tramo, contra el precio de 1
   *  unidad. Va por unidad y no total a propósito: el total crece con la
   *  cantidad ("ahorrás $150.000" llevando 30 cargadores) y se lee
   *  agresivo; por unidad es el mismo dato, sobrio. */
  ahorroPorUnidad: number;
}

/**
 * El próximo tramo más barato que el actual, según una escala, o `null` si
 * ya está en el último. Lo usa el renglón que invita a llevar más. No mira
 * el stock: eso lo decide quien lo muestra.
 *
 * Defensiva igual que `precioDeEscala`, porque `/carrito` la usa sobre la
 * escala guardada en localStorage: si no hay un tramo de 1 unidad legible
 * (el precio de referencia del ahorro), no inventa nada y devuelve `null`.
 */
export function proximoTramoDeEscala(escala: unknown, cantidad: number): ProximoTramo | null {
  if (!Array.isArray(escala) || !esEnteroPositivo(cantidad)) return null;
  const tramos = escala.filter(esTramo);
  const base = tramos.find((t) => t.desde === 1)?.precio;
  if (base === undefined) return null;
  const actual = precioDeEscala(tramos, cantidad);
  /* El más cercano por encima de la cantidad que además baje el precio. */
  let siguiente: Tramo | null = null;
  for (const t of tramos) {
    if (t.desde <= cantidad || actual === null || t.precio >= actual) continue;
    if (!siguiente || t.desde < siguiente.desde) siguiente = t;
  }
  if (!siguiente) return null;
  return {
    desde: siguiente.desde,
    precio: siguiente.precio,
    faltan: siguiente.desde - cantidad,
    ahorroPorUnidad: base - siguiente.precio,
  };
}

/** Lo mismo, a partir del producto. Sin escala (o en un vaper), `null`. */
export function proximoTramo(product: Product, cantidad: number): ProximoTramo | null {
  return proximoTramoDeEscala(escalaDe(product), cantidad);
}

/** Cuánto se ahorra POR UNIDAD con la escala a esa cantidad, contra el
 *  precio de 1 unidad. 0 si no hay descuento aplicado. Por unidad y no
 *  total, por el mismo motivo que `ProximoTramo.ahorroPorUnidad`. */
export function ahorroPorUnidadDeEscala(escala: unknown, cantidad: number): number {
  if (!Array.isArray(escala)) return 0;
  const base = escala.filter(esTramo).find((t) => t.desde === 1)?.precio;
  const actual = precioDeEscala(escala, cantidad);
  if (base === undefined || actual === null || actual >= base) return 0;
  return base - actual;
}

/** Descuento de un tramo respecto del precio de 1 unidad, redondeado al
 *  entero. Para la tabla del modal ("−5%"). */
export function porcentajeDescuento(base: number, precio: number): number {
  if (!esEnteroPositivo(base) || precio >= base) return 0;
  return Math.round(((base - precio) / base) * 100);
}

/**
 * Recalcula el precio de un ítem del carrito según su cantidad, si trae
 * escala. Es lo único que el carrito sabe de los tramos.
 *
 * Devuelve el MISMO objeto cuando no hay nada que cambiar (sin escala,
 * escala ilegible, o el precio ya es el correcto). Así los ítems sin
 * tramos quedan idénticos, byte a byte, a como los dejaba el carrito antes
 * de que existiera esto.
 */
export function conPrecioDeEscala<T extends { price: number; cantidad: number; escala?: unknown }>(
  item: T
): T {
  if (item.escala === undefined) return item;
  const precio = precioDeEscala(item.escala, item.cantidad);
  return precio === null || precio === item.price ? item : { ...item, price: precio };
}
