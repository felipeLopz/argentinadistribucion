import { getSql } from "./db";
import type { MapaContenido } from "./contenido";
import type { Tramo } from "./tramos";

/* ══════════════════════════════════════════════════════════════
   CONTENIDO EDITABLE — acceso a la base
   ⚠️ SOLO SERVIDOR (importa la conexión).

   Una fila por producto que tenga ALGO editado. Los productos sin editar
   no tienen fila: el catálogo de products.ts ya es la base.

   Cada columna es un override independiente y con tres estados:
     - NULL  → sin override: manda products.ts
     - valor → manda el override
     - `tramos = '[]'` → override explícito "sin precios por cantidad"
       (apagar los tramos que el código sí define, sin hacer deploy)

   ⚠️ La columna vieja `pack_precios` (la promo por pack que se retiró)
   puede seguir existiendo en las bases que ya la tenían: no se borra, pero
   el código ya no la lee ni la escribe. No molesta.

   ⚠️ Este módulo FALLA ABIERTO junto con el resto del contenido: quien
   lee decide qué hacer con el error, y lo que hace es caer al código.
   Ver la cabecera de contenido.ts — el criterio es el OPUESTO al stock.
   ══════════════════════════════════════════════════════════════ */

/** Código de Postgres para "la tabla no existe" (undefined_table). */
const TABLA_INEXISTENTE = "42P01";

/** "la columna no existe" (undefined_column). Pasa en la ventana entre que
 *  se deploya una columna nueva y alguien entra al panel, que es lo que
 *  dispara la migración. Se trata igual que la tabla ausente: todavía no
 *  hay overrides. */
const COLUMNA_INEXISTENTE = "42703";

let tablaLista = false;

/**
 * Crea la tabla si no existe. Idempotente.
 *
 * La llaman SOLO las rutas del panel: la lectura pública no hace DDL, así
 * el tráfico de visitantes nunca dispara un CREATE TABLE. La tabla queda
 * creada la primera vez que entrás al panel.
 */
export async function asegurarTabla(): Promise<void> {
  if (tablaLista) return;
  const sql = getSql();
  await sql`
    CREATE TABLE IF NOT EXISTS contenido_overrides (
      product_id   text PRIMARY KEY,
      nombre         text,
      imagen         text,
      descripcion    text,
      precio         integer,
      tramos         jsonb,
      opciones_extra jsonb,
      updated_at   timestamptz NOT NULL DEFAULT now(),
      updated_by   text
    )
  `;

  /* Para las bases que ya existían antes de que el título fuera editable:
     el CREATE de arriba no corre (la tabla ya está) así que la columna la
     tiene que agregar este ALTER. Es idempotente, se puede correr siempre.
     No hay que ejecutar nada a mano: pasa sola al entrar al panel. */
  await sql`ALTER TABLE contenido_overrides ADD COLUMN IF NOT EXISTS nombre text`;
  await sql`ALTER TABLE contenido_overrides ADD COLUMN IF NOT EXISTS imagen text`;
  await sql`ALTER TABLE contenido_overrides ADD COLUMN IF NOT EXISTS opciones_extra jsonb`;
  /* `integer` alcanza de sobra: el tope de cordura son $100.000.000 y un
     int4 llega a 2.147.483.647. Los precios van sin centavos. */
  await sql`ALTER TABLE contenido_overrides ADD COLUMN IF NOT EXISTS precio integer`;
  /* Precios por tramos: `[{ "desde": 3, "precio": 29500 }, ...]`.
     ⚠️ Está también en el DELETE de `borrarOverride`: sin eso, un producto
     editado SÓLO en sus tramos los perdería en silencio al tocar «Volver al
     código» en cualquier otro campo. */
  await sql`ALTER TABLE contenido_overrides ADD COLUMN IF NOT EXISTS tramos jsonb`;

  tablaLista = true;
}

interface FilaCruda {
  product_id: string;
  nombre: string | null;
  imagen: string | null;
  descripcion: string | null;
  precio: number | null;
  tramos: Tramo[] | null;
  opciones_extra: Record<string, string[]> | null;
}

/**
 * Lee todos los overrides, indexados por id de producto.
 *
 * Si la tabla todavía no existe (nunca se entró al panel) devuelve un mapa
 * vacío en vez de romper: no hay overrides, que es exactamente la verdad.
 * Cualquier otro error SÍ se propaga, y quien llama cae al código.
 */
export async function leerOverrides(): Promise<MapaContenido> {
  const sql = getSql();
  let filas: FilaCruda[];
  try {
    filas = (await sql`
      SELECT product_id, nombre, imagen, descripcion, precio, tramos, opciones_extra
        FROM contenido_overrides
    `) as FilaCruda[];
  } catch (err) {
    const code = (err as { code?: string })?.code;
    if (code === TABLA_INEXISTENTE || code === COLUMNA_INEXISTENTE) return {};
    throw err;
  }

  const mapa: MapaContenido = {};
  for (const f of filas) {
    mapa[f.product_id] = {
      nombre: f.nombre,
      imagen: f.imagen,
      descripcion: f.descripcion,
      precio: f.precio,
      tramos: f.tramos,
      opcionesExtra: f.opciones_extra,
    };
  }
  return mapa;
}

/** Fila con metadatos de auditoría, para el panel. */
export interface FilaContenido {
  product_id: string;
  nombre: string | null;
  imagen: string | null;
  descripcion: string | null;
  precio: number | null;
  tramos: Tramo[] | null;
  opciones_extra: Record<string, string[]> | null;
  updated_at: string;
  updated_by: string | null;
}

/** Lee los overrides con metadatos. Solo el panel (requiere sesión). */
export async function leerOverridesDetallados(): Promise<FilaContenido[]> {
  await asegurarTabla();
  const sql = getSql();
  return (await sql`
    SELECT product_id, nombre, imagen, descripcion, precio, tramos, opciones_extra,
           updated_at, updated_by
      FROM contenido_overrides
  `) as FilaContenido[];
}

/** Guarda (o pisa) el título de un producto. */
export async function fijarNombre(
  productId: string,
  texto: string,
  usuario: string
): Promise<void> {
  await asegurarTabla();
  const sql = getSql();
  await sql`
    INSERT INTO contenido_overrides (product_id, nombre, updated_at, updated_by)
    VALUES (${productId}, ${texto}, now(), ${usuario})
    ON CONFLICT (product_id)
    DO UPDATE SET nombre = ${texto}, updated_at = now(), updated_by = ${usuario}
  `;
}

/** Guarda (o pisa) la foto principal de un producto (URL del Blob). */
export async function fijarImagen(
  productId: string,
  url: string,
  usuario: string
): Promise<void> {
  await asegurarTabla();
  const sql = getSql();
  await sql`
    INSERT INTO contenido_overrides (product_id, imagen, updated_at, updated_by)
    VALUES (${productId}, ${url}, now(), ${usuario})
    ON CONFLICT (product_id)
    DO UPDATE SET imagen = ${url}, updated_at = now(), updated_by = ${usuario}
  `;
}

/** Guarda (o pisa) la descripción de un producto. */
export async function fijarDescripcion(
  productId: string,
  texto: string,
  usuario: string
): Promise<void> {
  await asegurarTabla();
  const sql = getSql();
  await sql`
    INSERT INTO contenido_overrides (product_id, descripcion, updated_at, updated_by)
    VALUES (${productId}, ${texto}, now(), ${usuario})
    ON CONFLICT (product_id)
    DO UPDATE SET descripcion = ${texto}, updated_at = now(), updated_by = ${usuario}
  `;
}

/**
 * Guarda (o pisa) el precio de 1 unidad de un producto.
 *
 * No toca `tramos`: el precio es el primer tramo de la escala, y los
 * descuentos de arriba se editan aparte (ver `aplicarOverride`).
 */
export async function fijarPrecio(
  productId: string,
  precio: number,
  usuario: string
): Promise<void> {
  await asegurarTabla();
  const sql = getSql();
  await sql`
    INSERT INTO contenido_overrides (product_id, precio, updated_at, updated_by)
    VALUES (${productId}, ${precio}, now(), ${usuario})
    ON CONFLICT (product_id)
    DO UPDATE SET precio = ${precio}, updated_at = now(), updated_by = ${usuario}
  `;
}

/**
 * Guarda (o pisa) los tramos de precio por cantidad.
 * Una lista vacía se guarda como `[]`, que NO es lo mismo que NULL: es el
 * override explícito de "este producto no tiene precios por cantidad".
 *
 * La regla de los vapers la hace cumplir la ruta ANTES de llamar acá.
 */
export async function fijarTramos(
  productId: string,
  tramos: Tramo[],
  usuario: string
): Promise<void> {
  await asegurarTabla();
  const sql = getSql();
  const json = JSON.stringify(tramos);
  await sql`
    INSERT INTO contenido_overrides (product_id, tramos, updated_at, updated_by)
    VALUES (${productId}, ${json}::jsonb, now(), ${usuario})
    ON CONFLICT (product_id)
    DO UPDATE SET tramos = ${json}::jsonb, updated_at = now(), updated_by = ${usuario}
  `;
}

/**
 * Guarda el mapa COMPLETO de valores extra de un producto.
 *
 * Quien llama arma el mapa nuevo a partir del que ya estaba: acá no hay
 * lógica de mezcla, para que la validación (duplicados, largo, tope) viva
 * en un solo lugar y no se duplique entre el handler y el SQL.
 *
 * ⚠️ No existe una función para QUITAR valores, y es a propósito: sacar
 * uno dejaría stock huérfano y carritos apuntando a una variante que ya
 * no existe. Tampoco hay acción de borrado en la API.
 */
export async function fijarOpcionesExtra(
  productId: string,
  mapa: Record<string, string[]>,
  usuario: string
): Promise<void> {
  await asegurarTabla();
  const sql = getSql();
  const json = JSON.stringify(mapa);
  await sql`
    INSERT INTO contenido_overrides (product_id, opciones_extra, updated_at, updated_by)
    VALUES (${productId}, ${json}::jsonb, now(), ${usuario})
    ON CONFLICT (product_id)
    DO UPDATE SET opciones_extra = ${json}::jsonb, updated_at = now(), updated_by = ${usuario}
  `;
}

/** Qué campo se borra al volver al valor del código.
 *  ⚠️ `opcionesExtra` NO está: los valores creados no se pueden quitar. */
export type CampoContenido = "nombre" | "imagen" | "descripcion" | "precio" | "tramos";

/**
 * Borra un override y vuelve al valor de products.ts.
 * Si el producto queda sin ningún override, se borra la fila entera para
 * no dejar filas huérfanas con todo en NULL.
 */
export async function borrarOverride(
  productId: string,
  campo: CampoContenido,
  usuario: string
): Promise<void> {
  await asegurarTabla();
  const sql = getSql();

  if (campo === "nombre") {
    await sql`
      UPDATE contenido_overrides
         SET nombre = NULL, updated_at = now(), updated_by = ${usuario}
       WHERE product_id = ${productId}
    `;
  } else if (campo === "imagen") {
    /* Sólo se olvida la URL: el blob NO se borra, porque los carritos que
       la gente tenga abiertos la siguen referenciando. Ver la nota de la
       ruta de subida. */
    await sql`
      UPDATE contenido_overrides
         SET imagen = NULL, updated_at = now(), updated_by = ${usuario}
       WHERE product_id = ${productId}
    `;
  } else if (campo === "descripcion") {
    await sql`
      UPDATE contenido_overrides
         SET descripcion = NULL, updated_at = now(), updated_by = ${usuario}
       WHERE product_id = ${productId}
    `;
  } else if (campo === "precio") {
    await sql`
      UPDATE contenido_overrides
         SET precio = NULL, updated_at = now(), updated_by = ${usuario}
       WHERE product_id = ${productId}
    `;
  } else {
    await sql`
      UPDATE contenido_overrides
         SET tramos = NULL, updated_at = now(), updated_by = ${usuario}
       WHERE product_id = ${productId}
    `;
  }

  /* ⚠️ Esta limpieza tiene que nombrar TODAS las columnas de override. Si
     alguna falta, un producto que sólo tenga ESE override se borraría
     entero al volver al código en cualquier otro campo, y se perdería en
     silencio. Al agregar una columna nueva, sumarla también acá.

     `pack_precios` ya NO está, a propósito: se retiró la promo por pack y
     el código no la lee, así que lo que quede ahí es dato muerto. Además,
     en una base creada de cero esa columna no existe, y nombrarla haría
     fallar este DELETE. */
  await sql`
    DELETE FROM contenido_overrides
     WHERE product_id = ${productId}
       AND nombre IS NULL
       AND imagen IS NULL
       AND opciones_extra IS NULL
       AND descripcion IS NULL
       AND precio IS NULL
       AND tramos IS NULL
  `;
}
