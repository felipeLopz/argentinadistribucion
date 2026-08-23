import type { BadgeManualId } from "./promos";

/* Grupo de opciones obligatorias de un producto (ej. Color, Modelo).
   Es una lista de valores a elegir; el stock de cada valor lo resuelve
   stock-config.ts, que puede llevarlo con menos detalle que las opciones. */
export interface ProductOption {
  label: string;
  values: string[];
}

/** Las categorías del catálogo. Las etiquetas de los chips salen de
 *  CATEGORIAS, más abajo. */
export type Categoria = "accesorios" | "vapers" | "termos" | "accesorios-apple";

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
   *  según lo que se elija (las fundas, que tienen una foto por color).
   *
   *  La clave de afuera es el LABEL del grupo (`"Color"`) y la de adentro
   *  el valor (`"Fucsia"`). Se resuelve con `imagenDeOpciones()`.
   *
   *  Es opcional y aditivo: los productos con una sola foto no lo declaran
   *  y siguen funcionando igual. Un valor sin foto propia cae en `image`,
   *  así que nunca queda una imagen rota. */
  imagenesPorOpcion?: Record<string, Record<string, string>>;
  price?: number;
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
   *  ⚠️ HOY NINGÚN PRODUCTO LO USA, y es a propósito: las promos estuvieron
   *  un rato también en Accesorios Apple y las dos categorías terminaban
   *  mostrando casi lo mismo. NO borrar el campo — se va a volver a
   *  necesitar apenas un producto pertenezca de verdad a dos categorías. */
  categoriasExtra?: Categoria[];

  status?: "consultar" | "proximamente";

  /* ─── Promo por cantidad (pack) ───
     Precio TOTAL del pack según cuántas unidades lleva:
     packPrecios[0] = 1 unidad … packPrecios[n-1] = n unidades.
     El tope del pack es packPrecios.length; pasado ese tope se deriva la
     consulta a WhatsApp.

     El carrito NO entiende de promos: el modal resuelve el precio y manda
     el pack ya armado como un ítem de cantidad 1. */
  packPrecios?: number[];

  /** Cómo se nombra cada ítem en la tabla del modal: ["funda", "fundas"].
   *  Si no está, se usa "unidad"/"unidades", que sirve para cualquier
   *  producto. Va en singular y plural porque en castellano no alcanza con
   *  sumarle una "s" ("unidad" → "unidades").
   *
   *  No es editable desde el panel a propósito: una promo por cantidad
   *  cargada ahí sale como "unidades", que es correcto para todo. Poner
   *  un sustantivo propio es un detalle de redacción, y va por código. */
  sustantivoPack?: [singular: string, plural: string];

  /** Nombre corto con el que el ítem entra al carrito y al mensaje de
   *  WhatsApp, cuando el del catálogo es demasiado largo para esa línea.
   *  Si no está, se usa `name`. */
  cartName?: string;

  /** true = siempre disponible: no lleva stock en la base. Ni la web lo
   *  consulta, ni el seed le crea filas, ni el panel lo lista. */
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
   Los vapers y los termos todavía no tienen foto: se omite `image` y la
   card/modal muestran el placeholder.
   Hay fotos compartidas por más de un producto, a propósito.
   ────────────────────────────────────────────── */
const IMG_SILICONE_CASE = "/images/silicone-case.webp";
const IMG_AIRPODS_PRO_2 = "/images/airpods-pro-2.webp";
const IMG_AIRPODS_ANC = "/images/airpods-anc.webp";
const IMG_CABLE_CABEZAL = "/images/cable-cabezal-usbc.webp";
const IMG_TEMPLADO_FUNDA = "/images/promo-templado-funda.webp";

/* ─── Fotos de las fundas, una por color ───
   Vienen del cliente en 9:16; se procesan a 800x800 WebP metiendo la foto
   entera y rellenando los costados con ella misma desenfocada (un recorte
   al centro le cortaba la funda). La NEGRA de cada modelo es la principal:
   es la que se ve en la card antes de que el visitante elija color. */
const FUNDA_11 = {
  Negro: "/images/funda-11-negro.webp",
  "Azul marino": "/images/funda-11-azul-marino.webp",
  Fucsia: "/images/funda-11-fucsia.webp",
  Marrón: "/images/funda-11-marron.webp",
  Naranja: "/images/funda-11-naranja.webp",
  Turquesa: "/images/funda-11-turquesa.webp",
  "Verde oliva": "/images/funda-11-verde-oliva.webp",
};

const FUNDA_12 = {
  Negro: "/images/funda-12-negro.webp",
  "Azul marino": "/images/funda-12-azul-marino.webp",
  Blanco: "/images/funda-12-blanco.webp",
  Borravino: "/images/funda-12-borravino.webp",
  "Lila oscuro": "/images/funda-12-lila-oscuro.webp",
  Marrón: "/images/funda-12-marron.webp",
  Morado: "/images/funda-12-morado.webp",
  Naranja: "/images/funda-12-naranja.webp",
  "Rojo desgastado": "/images/funda-12-rojo-desgastado.webp",
  Rosado: "/images/funda-12-rosado.webp",
  "Rosado claro": "/images/funda-12-rosado-claro.webp",
  Verde: "/images/funda-12-verde.webp",
  "Verde agua": "/images/funda-12-verde-agua.webp",
  "Verde militar": "/images/funda-12-verde-militar.webp",
};

/* Opciones reutilizables */
const FICHAS_CABLE = ["C - C", "C - Lightning"];

/* Modelos con templado disponible. En orden ascendente por número y, dentro
   de cada uno, del base al Pro Max: así el que compra baja hasta su modelo
   sin tener que buscarlo salteado.
   No están todos los modelos de cada número a propósito — es lo que hay. */
const MODELOS_TEMPLADO = [
  "iPhone 11",
  "iPhone 12",
  "iPhone 13 Pro Max",
  "iPhone 14 Pro",
  "iPhone 14 Pro Max",
  "iPhone 15",
  "iPhone 15 Pro Max",
  "iPhone 16",
  "iPhone 16 Pro",
  "iPhone 16 Pro Max",
  "iPhone 17 Pro Max",
];

export const products: Product[] = [
  // ═══ PROMOS ═══
  {
    id: "promo-silicone",
    name: "Silicone Case (iPhone 11 al 17)",
    /* Entra al carrito como "Silicone Case" a secas: la línea del pedido
       ya lleva la cantidad y el precio del pack al lado. */
    cartName: "Silicone Case",
    description: "Fundas de silicona para iPhone 11 al 17.",
    image: IMG_SILICONE_CASE,
    /* Precio de UNA unidad: es el que muestra la card. El precio real del
       pack sale de packPrecios y lo resuelve el modal. */
    price: 5000,
    packPrecios: [5000, 8500, 12500, 16500],
    sustantivoPack: ["funda", "fundas"],
    sinStock: true,
    category: "accesorios",
  },
  {
    /* ⚠️ Convive con `promo-airpods-anc` ($49.990). La diferencia —
       confirmada por el cliente— es la cancelación de ruido, y va
       explícita en el nombre y en la descripción de los dos: a $25.000 vs
       $49.990, el comprador tiene que entender de una qué está pagando. */
    id: "promo-airpods-pro-2",
    name: "AirPods Pro 2 (sin cancelación de ruido)",
    description:
      "AirPods Pro 2 con estuche de carga, cable USB-C y almohadillas de repuesto en todos los talles. No incluyen cancelación de ruido.",
    image: IMG_AIRPODS_PRO_2,
    price: 25000,
    category: "accesorios",
  },
  {
    /* ⚠️ Convive con `promo-airpods-pro-2` ($25.000). Lo que los separa,
       según el cliente, es la cancelación de ruido y la funda de regalo.
       NO afirmar que el otro no la tiene: eso no está confirmado. */
    id: "promo-airpods-anc",
    name: "AirPods Pro 2 con cancelación de ruido + funda",
    description:
      "AirPods Pro 2 con estuche de carga, cable de C a C, almohadillas de repuesto + funda de regalo a elección. La funda la elegís por WhatsApp al coordinar la entrega.",
    image: IMG_AIRPODS_ANC,
    price: 49990,
    category: "accesorios",
  },
  {
    id: "promo-cable-cabezal",
    name: "Cable y cabezal",
    description:
      "Cable de 1 metro (ficha C-C ó C-Lightning) + cabezal de 20W para carga rápida.",
    image: IMG_CABLE_CABEZAL,
    price: 20000,
    /* Dos fichas distintas = dos productos físicos, así que el stock se
       lleva por separado (una fila por ficha). */
    options: [{ label: "Ficha", values: FICHAS_CABLE }],
    category: "accesorios",
  },
  {
    id: "promo-templado-funda",
    name: "Promo templado + funda",
    description:
      "Funda de silicona + templado 9D o templado anti espía (iPhone 11 al 17).",
    image: IMG_TEMPLADO_FUNDA,
    price: 8500,
    options: [{ label: "Templado", values: ["9D", "Anti espía"] }],
    category: "accesorios",
  },

  // ═══ VAPERS ═══
  /* Descripciones deliberadamente técnicas: formato, batería, capacidad.
     Sin adjetivos promocionales ni nada que invite al consumo.

     ⚠️ Queda UN SOLO vaper a propósito: los otros 7 se eliminaron al
     reactivar la categoría, y éste sirve para estrenar la edición desde
     el panel (título, foto, descripción). Ver sección 7. */
  {
    id: "vap-1",
    name: "Vaper Recargable Pod - Negro",
    description:
      "Dispositivo recargable con cápsula reemplazable y carga por USB-C. Color negro. El sabor se elige al comprar.",
    price: 35000,
    /* ⚠️ Arranca con UN solo sabor. En Argentina los únicos autorizados
       son tabaco y mentol: sumar cualquier otro NO es una mejora técnica,
       es una decisión que tiene que tomar el cliente y que además está
       regulada. Los sabores nuevos se agregan desde el panel.

       Cada sabor es un producto físico distinto, así que el stock va por
       sabor: `clavesDeStock` deriva una fila por valor. */
    options: [{ label: "Sabor", values: ["Mentol"] }],
    /* EJEMPLO A PROPÓSITO: marcado con badge y precio anterior, pero la
       categoría `vapers` no admite promoción, así que NO se muestra
       ninguna de las dos cosas. Sirve para comprobar la regla. */
    badges: ["oferta"],
    precioAnterior: 42000,
    category: "vapers",
  },

  /* ─── Dispositivos recargables, sin líquido ───
     ⚠️ NOMBRES PROVISORIOS. El cliente todavía no pasó los reales, así que
     van numerados y se completan DESDE EL PANEL, sin tocar código.
     Mientras tanto el número hace de modelo: es presentable para el que
     compra y obvio para quien administra.

     No llevan selector: al no incluir líquido no hay sabor que elegir, así
     que el stock va en una sola fila con clave "".

     ⚠️ Los ids NO reusan vap-2…vap-8, que fueron otros productos: si la
     base todavía tuviera sus filas viejas (misma clave ""), estos
     heredarían stock que nadie contó. */
  ...[2, 3, 4, 5, 6, 7, 8].map(
    (n): Product => ({
      id: `vap-rec-${n}`,
      name: `Vaper Recargable ${n}`,
      description:
        "Dispositivo recargable con carga por USB-C. No incluye líquido.",
      price: 20000,
      category: "vapers",
    })
  ),

  // ═══ TERMOS ═══
  {
    id: "ter-1",
    name: "Termo Stanley 750ml - Rosa",
    description: "Termo de acero inoxidable de 750 ml, con tapa a rosca y sorbete. Color rosa.",
    price: 45000,
    /* EJEMPLO */
    badges: ["mas-comprados"],
    category: "termos",
  },
  {
    id: "ter-2",
    name: "Termo Stanley 750ml - Azul",
    description: "Termo de acero inoxidable de 750 ml, con tapa a rosca y sorbete. Color azul.",
    price: 45000,
    /* EJEMPLO: ahorro de $7.000 (13%) */
    precioAnterior: 52000,
    category: "termos",
  },
  {
    id: "ter-3",
    name: "Termo Stanley 750ml - Blanco",
    description: "Termo de acero inoxidable de 750 ml, con tapa a rosca y sorbete. Color blanco.",
    price: 45000,
    /* EJEMPLO de prioridad: con dos badges marcados gana NUEVO INGRESO. */
    badges: ["mas-comprados", "nuevo"],
    category: "termos",
  },

  /* ═══ ACCESORIOS APPLE ═══
     Las promos viven sólo en Promos (tenerlas en las dos categorías hacía
     que mostraran casi lo mismo). Acá van los productos SUELTOS. Ya están
     las fundas por modelo; faltan el templado solo y el cable solo, que
     esperan precio del cliente.

     ⚠️ Las fundas conviven a propósito con la `Silicone Case` de Promos:
     aquella es la promo POR CANTIDAD (packs de 2, 3 y 4, sin elegir
     modelo ni color) y estas son la unidad suelta, con modelo y color. */
  {
    id: "apl-templado",
    name: "Templado para iPhone",
    /* Sin specs inventadas: sólo lo que es. */
    description:
      "Vidrio templado para proteger la pantalla. Mismo precio para todos los modelos: elegí el tuyo al comprar.",
    /* Comparte la foto con la "Promo templado + funda" de Promos: es el
       mismo vidrio. Ojo al borrar cualquiera de los dos productos. */
    image: IMG_TEMPLADO_FUNDA,
    price: 4500,
    /* Cada modelo es un producto físico distinto, así que el stock va por
       modelo: `clavesDeStock` deriva una fila por valor. */
    options: [{ label: "Modelo", values: MODELOS_TEMPLADO }],
    category: "accesorios-apple",
  },
  {
    id: "apl-funda-11",
    name: "Funda de silicona iPhone 11",
    /* Sin specs inventadas: sólo lo que se ve en la foto y el packaging. */
    description:
      "Funda de silicona para iPhone 11, con interior suave y protección en los bordes. Elegí el color al comprar.",
    image: FUNDA_11.Negro,
    price: 5000,
    /* Cada color es un producto físico distinto, así que el stock va por
       color: `clavesDeStock` deriva una fila por valor. */
    options: [{ label: "Color", values: Object.keys(FUNDA_11) }],
    imagenesPorOpcion: { Color: FUNDA_11 },
    category: "accesorios-apple",
  },
  {
    /* ⚠️ Es UN producto, no dos: el packaging de la foto dice "12/12 PRO
       Case". Es una sola funda y una sola pila de stock; separarlo en
       "12" y "12 Pro" contaría el mismo stock dos veces. */
    id: "apl-funda-12",
    name: "Funda de silicona iPhone 12 y 12 Pro",
    description:
      "Funda de silicona para iPhone 12 y 12 Pro, que comparten medidas. Interior suave y protección en los bordes. Elegí el color al comprar.",
    image: FUNDA_12.Negro,
    price: 5000,
    options: [{ label: "Color", values: Object.keys(FUNDA_12) }],
    imagenesPorOpcion: { Color: FUNDA_12 },
    category: "accesorios-apple",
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
  { id: "accesorios", label: "Promos" },
  { id: "vapers", label: "Vapers" },
  { id: "termos", label: "Termos" },
  { id: "accesorios-apple", label: "Apple" },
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
