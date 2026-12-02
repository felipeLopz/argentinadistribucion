import type { BadgeManualId } from "./promos";
import type { Tramo } from "./tramos";

/* Grupo de opciones obligatorias de un producto (ej. Color, Modelo).
   Es una lista de valores a elegir; el stock de cada valor lo resuelve
   stock-config.ts, que puede llevarlo con menos detalle que las opciones. */
export interface ProductOption {
  label: string;
  values: string[];
}

/** Las categorías del catálogo. Las etiquetas de los chips salen de
 *  CATEGORIAS, más abajo. */
export type Categoria = "tecnologia" | "vapers";

export interface Product {
  id: string;
  name: string;
  description: string;
  /** Ruta de la foto PRINCIPAL. **Opcional**: los productos que todavía no
   *  tienen foto se muestran con el placeholder `SinFoto`. Cuando llegue la
   *  real, alcanza con agregar acá la ruta.
   *
   *  Es la que ve el visitante en la grilla, antes de elegir nada, y el
   *  respaldo de `imagenesPorOpcion`. */
  image?: string;

  /** Fotos por valor de opción, para los productos que cambian de imagen
   *  según lo que se elija (por ejemplo, una funda con una foto por color).
   *  Hoy no lo usa ningún producto; el mecanismo queda para cuando haga falta.
   *
   *  La clave de afuera es el LABEL del grupo (`"Color"`) y la de adentro
   *  el valor (`"Fucsia"`). Se resuelve con `imagenDeOpciones()`.
   *
   *  Es opcional y aditivo: los productos con una sola foto no lo declaran
   *  y siguen funcionando igual. Un valor sin foto propia cae en `image`,
   *  así que nunca queda una imagen rota. */
  imagenesPorOpcion?: Record<string, Record<string, string>>;
  /** Precio de 1 unidad. Es también el primer tramo de `tramos`. */
  price?: number;

  /** Precios POR UNIDAD que bajan al llegar a ciertas cantidades (ver
   *  src/lib/tramos.ts). Sólo los descuentos, de 2 unidades para arriba:
   *  el tramo de 1 es siempre `price` y NO se repite acá.
   *
   *    tramos: [{ desde: 3, precio: 29500 }, { desde: 5, precio: 27500 }]
   *
   *  Con 4 unidades rige el de 3. Un tramo que no sea más barato que el
   *  anterior se ignora: nunca se cobra más por llevar más.
   *
   *  ⚠️ Los vapers los IGNORAN: es una regla del sistema, igual que los
   *  badges y el precio tachado. */
  tramos?: Tramo[];
  options?: ProductOption[];

  /** Categoría principal. Es la que muestra el badge del modal. */
  category: Categoria;

  /** Categorías ADICIONALES en las que también aparece. Un producto puede
   *  estar en varias secciones sin dejar de ser uno solo: `products` lo
   *  guarda una única vez, así que "Ver todo" lo muestra una vez y el
   *  contador de cada chip lo cuenta.
   *
   *  Ojo: cuando se usa, la suma de los contadores de los chips queda
   *  mayor que el total de "Ver todo". Es esperado, no un error de conteo.
   *
   *  ⚠️ HOY NINGÚN PRODUCTO LO USA, y es a propósito: se usó un tiempo y
   *  las dos categorías terminaban mostrando casi lo mismo. NO borrar el
   *  campo — se va a volver a necesitar apenas un producto pertenezca de
   *  verdad a dos categorías. */
  categoriasExtra?: Categoria[];

  status?: "consultar" | "proximamente";

  /** Nombre corto con el que el ítem entra al carrito y al mensaje de
   *  WhatsApp, cuando el del catálogo es demasiado largo para esa línea.
   *  Si no está, se usa `name`. */
  cartName?: string;

  /** true = siempre disponible: no lleva stock en la base. Ni la web lo
   *  consulta, ni el seed le crea filas, ni el panel lo lista.
   *  Hoy no lo usa ningún producto. */
  sinStock?: boolean;

  /* ─── Promoción (ver src/lib/promos.ts) ───
     Se marcan a mano por ahora; están pensados para migrar al panel de
     admin sin tocar componentes. El badge "ÚLTIMOS N" NO se marca acá:
     sale solo del stock.

     ⚠️ Los productos de categorías reguladas (hoy `vapers`) IGNORAN estos
     dos campos: es una regla del sistema, no algo que haya que recordar. */

  /** Badges manuales. Si hay más de uno, se muestra el de mayor prioridad. */
  badges?: BadgeManualId[];

  /** Precio tachado. Se ignora si no es mayor al precio actual. */
  precioAnterior?: number;
}

/** Todas las categorías en las que aparece un producto: la principal más
 *  las adicionales. Es la función que tiene que usar cualquier filtro, en
 *  lugar de comparar contra `category` a secas. */
export function categoriasDe(product: Product): Categoria[] {
  return product.categoriasExtra?.length
    ? [product.category, ...product.categoriasExtra]
    : [product.category];
}

/**
 * Foto que corresponde a las opciones elegidas.
 *
 * Cae en la principal (`image`) cuando el producto no tiene fotos por
 * variante, cuando todavía no se eligió nada, o cuando ese valor puntual no
 * tiene foto propia. **Nunca devuelve una ruta que no exista**: si un color
 * se queda sin foto, se ve la principal en vez de romperse.
 *
 * Es pura: la usan el modal (para la vista) y el armado del ítem del
 * carrito, sin que ninguno de los dos sepa cómo están guardadas las fotos.
 */
export function imagenDeOpciones(
  product: Product,
  opciones: Record<string, string>
): string | undefined {
  const porGrupo = product.imagenesPorOpcion;
  if (!porGrupo) return product.image;

  for (const [label, porValor] of Object.entries(porGrupo)) {
    const elegido = opciones[label];
    if (elegido && porValor[elegido]) return porValor[elegido];
  }
  return product.image;
}

/* ──────────────────────────────────────────────
   Imágenes del catálogo.
   Procesadas a 800x800 WebP con la foto ENTERA: lo que sobra a los
   costados se rellena con la misma foto ampliada y desenfocada (el mismo
   criterio que aplica el panel al subir una foto). La excepción es el
   intercomunicador, un render sobre fondo blanco: ahí el desenfoque dejaba
   una mancha oscura, así que va con relleno blanco liso.
   Un producto sin `image` se muestra con el placeholder `SinFoto`.
   ────────────────────────────────────────────── */
const IMG_PARLANTE = "/images/parlante-bluetooth.webp";
const IMG_AURICULARES = "/images/auriculares-inalambricos.webp";
const IMG_PISTOLA_AGUA = "/images/pistola-de-agua.webp";
const IMG_CARGADOR = "/images/cargador-completo.webp";
const IMG_INTERCOMUNICADOR = "/images/intercomunicador-casco.webp";

export const products: Product[] = [
  /* ═══ TECNOLOGÍA ═══
     Nombres descriptivos, SIN marcas registradas. Sin selectores. Todos
     llevan precios por tramos de cantidad (`tramos`), editables también
     desde el panel.

     ⚠️ Los ids son nuevos (`tec-*`) y NO reusan los de los productos
     eliminados: si la base todavía tuviera sus filas de stock, los nuevos
     heredarían unidades que nadie contó. */
  {
    id: "tec-parlante",
    name: "Parlante Bluetooth portátil",
    description:
      "Parlante portátil inalámbrico, con 12 horas de batería y resistente al agua. Garantía de compra.",
    image: IMG_PARLANTE,
    price: 30999,
    tramos: [
      { desde: 3, precio: 29500 },
      { desde: 5, precio: 27500 },
    ],
    category: "tecnologia",
  },
  {
    id: "tec-auriculares",
    name: "Auriculares inalámbricos con cancelación de ruido",
    description:
      "Auriculares inalámbricos con cancelación de ruido. Incluyen estuche de carga, cable USB-C y almohadillas de repuesto. Garantía de compra.",
    image: IMG_AURICULARES,
    price: 17000,
    tramos: [
      { desde: 3, precio: 15500 },
      { desde: 5, precio: 15000 },
      { desde: 10, precio: 14500 },
    ],
    category: "tecnologia",
  },
  {
    id: "tec-pistola-agua",
    name: "Pistola de agua eléctrica recargable",
    description: "Pistola de agua eléctrica con batería recargable y disparo continuo. Garantía de compra.",
    image: IMG_PISTOLA_AGUA,
    price: 21999,
    tramos: [
      { desde: 2, precio: 20999 },
      { desde: 5, precio: 18999 },
      { desde: 10, precio: 17999 },
    ],
    category: "tecnologia",
  },
  {
    id: "tec-cargador",
    name: "Cargador completo",
    /* ⚠️ SIN WATTS a propósito: el proveedor dice 35W pero la caja de la
       foto dice 20W. No se publica hasta confirmarlo. */
    description: "Cable + cabezal de carga rápida. Garantía de compra.",
    image: IMG_CARGADOR,
    price: 12999,
    tramos: [
      { desde: 3, precio: 10999 },
      { desde: 5, precio: 9999 },
      { desde: 10, precio: 8999 },
      { desde: 30, precio: 7999 },
      { desde: 50, precio: 6999 },
    ],
    category: "tecnologia",
  },
  {
    id: "tec-intercomunicador",
    name: "Intercomunicador para casco",
    description:
      "Para cascos abiertos y cerrados. Resistente al agua y al polvo, con 20 a 30 horas de uso continuo y un alcance de 500 a 1000 metros. Intercomunica hasta 4 cascos. Garantía de compra.",
    image: IMG_INTERCOMUNICADOR,
    price: 21999,
    tramos: [
      { desde: 2, precio: 20999 },
      { desde: 5, precio: 18999 },
      { desde: 10, precio: 18500 },
      { desde: 20, precio: 17999 },
      { desde: 30, precio: 17600 },
    ],
    category: "tecnologia",
  },
  {
    /* ⚠️ PLACEHOLDER para que el cliente lo complete DESDE EL PANEL:
       título, descripción, precio, foto y tramos. Por eso no lleva foto
       (sale el placeholder de SinFoto), ni selector, ni tramos.

       El precio de $1 es a propósito: es imposible confundirlo con un
       precio real, y así salta a la vista si alguien se olvida de
       cargarlo.

       ⚠️ El id NO describe el producto a propósito: el cliente le va a
       poner el nombre que quiera desde el panel, y el id es la clave del
       stock y de los overrides. NO renombrarlo cuando se sepa qué es. */
    id: "tec-nuevo-1",
    name: "Producto nuevo (a completar)",
    description: "Descripción pendiente: completar desde el panel.",
    price: 1,
    category: "tecnologia",
  },

  /* ═══ VAPERS ═══
     Descripciones deliberadamente técnicas: formato, batería, capacidad.
     Sin adjetivos promocionales ni nada que invite al consumo.

     ⚠️ Queda UN SOLO vaper, todavía con datos provisorios: el nombre, la
     foto y la descripción reales se cargan DESDE EL PANEL, sin tocar
     código. No lleva selector: al no incluir líquido no hay sabor que
     elegir, así que su stock va en una sola fila con clave "".

     ⚠️ El id `vap-rec-2` se conserva tal cual: si ya tiene stock o un
     título editado en la base, los sigue teniendo. No lo renombres para
     "emprolijar". */
  {
    id: "vap-rec-2",
    name: "Vaper Recargable",
    description: "Dispositivo recargable con carga por USB-C. No incluye líquido.",
    price: 20000,
    /* ⚠️ TESTIGO DE LA REGLA LEGAL — NO SACAR ESTOS TRES CAMPOS.
       Está marcado con badge, precio anterior y tramos a propósito, pero
       la categoría `vapers` no admite promoción (productos con nicotina,
       publicidad regulada), así que NO se aplica ninguno de los tres. Si
       algún día le aparece un badge, un precio tachado o le baja el
       precio al llevar más unidades, la regla se rompió (promos.ts para
       los dos primeros, tramos.ts para el tercero). */
    badges: ["oferta"],
    precioAnterior: 25000,
    tramos: [
      { desde: 2, precio: 18000 },
      { desde: 5, precio: 15000 },
    ],
    category: "vapers",
  },
];

/* ──────────────────────────────────────────────
   Navegación del navbar.

   Son SOLO anclas de scroll. Las categorías NO van acá: viven en los
   chips de la barra de filtros del catálogo (ver CATEGORIAS abajo), que
   filtran en lugar de scrollear. Meterlas en los dos lados daría dos
   formas distintas de hacer lo mismo.
   ────────────────────────────────────────────── */
export const navSections = [
  { id: "inicio", label: "Inicio" },
  { id: "contacto", label: "Contacto" },
] as const;

/* ──────────────────────────────────────────────
   Categorías del catálogo — los chips de la barra de filtros.

   "todo" no es una categoría de producto: es el estado sin filtrar.
   Las etiquetas son cortas a propósito, porque en mobile los chips van
   en una fila que scrollea.
   ────────────────────────────────────────────── */
export const CATEGORIAS = [
  { id: "todo", label: "Ver todo" },
  { id: "tecnologia", label: "Tecnología" },
  { id: "vapers", label: "Vapers" },
] as const;

/* ──────────────────────────────────────────────
   Configuración de contacto
   ────────────────────────────────────────────── */
/* ──────────────────────────────────────────────
   Los dos WhatsApp del negocio

   Atienden dos personas. En TODOS los puntos donde se abre WhatsApp el
   visitante elige a cuál escribir, identificados por nombre.

   ⚠️ El link se DERIVA del número, no se escribe a mano: así es imposible
   que el número que se muestra y el que abre el chat queden distintos.
   `549` es el prefijo de Argentina para celulares.

   El ORDEN importa: el primero es el que sale preseleccionado en el
   checkout. Hoy es Luciana, que era el único número del sitio, así que
   quien no toca nada termina donde terminaba antes.
   ────────────────────────────────────────────── */
export interface Vendedor {
  nombre: string;
  /** Como se muestra en pantalla. */
  whatsapp: string;
  /** Derivado del anterior. No escribirlo a mano. */
  whatsappLink: string;
}

const vendedor = (nombre: string, whatsapp: string): Vendedor => ({
  nombre,
  whatsapp,
  whatsappLink: `https://wa.me/549${whatsapp}`,
});

export const contactConfig = {
  vendedores: [vendedor("Luciana", "2617085062"), vendedor("Jere", "2615079703")] as Vendedor[],
  email: "Lucianagargantini0@gmail.com",
  emailLink: "mailto:Lucianagargantini0@gmail.com",
  shippingNote: "Realizamos envíos a toda Argentina.",
  location: "Mendoza, Argentina",
  /* Dos cuentas de Instagram — se muestran ambas en Contacto y en el Footer */
  instagrams: [
    { user: "Luli.gargantini", url: "https://instagram.com/Luli.gargantini" },
    { user: "jere.alarcon11", url: "https://instagram.com/jere.alarcon11" },
  ],
};

/* ──────────────────────────────────────────────
   Nombre de la tienda (centralizado)
   ────────────────────────────────────────────── */
export const storeName = "Distribuidor Argentino KOI";
