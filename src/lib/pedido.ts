import { storeName } from "./products";

/* ═══════════════════════════════════════════════
   PEDIDO — el mensaje de WhatsApp del checkout y la validación del
   formulario, como funciones PURAS (sin React ni navegador).

   ⚠️ Esto es lo que convierte la venta: el mensaje es lo que le llega al
   vendedor. Antes vivía adentro de `confirmar()` (`/carrito`) y la regla
   era "no tocarlo". Se extrajo acá al sumar el envío a otra provincia,
   justamente para poder probarlo: una función pura se compara contra la
   referencia con los mismos pedidos de prueba, sin pasar por el
   navegador. Ver CLAUDE.md, sección 9.

   Los casos que ya existían salen IGUAL que antes:
   - Envío local (Mendoza): idéntico byte a byte al mensaje de siempre.
   - Retirar: igual, menos el renglón de dirección (retirar no la pide).
   ═══════════════════════════════════════════════ */

export type MetodoEntrega = "retiro" | "local" | "andreani";

/* Lo mínimo del ítem del carrito que necesita el mensaje. Estructural a
   propósito: así este archivo no depende de `cart-context`. */
export interface ItemPedido {
  name: string;
  variante: string;
  cantidad: number;
  price: number;
}

export interface DatosPedido {
  metodo: MetodoEntrega;
  /* Compartidos por las tres opciones. */
  nombre: string;
  telefono: string;
  email: string;
  /* Sólo envío local. */
  direccion: string;
  /* Envío local y retirar. */
  horario: string;
  /* Sólo otra provincia (Andreani). */
  dni: string;
  sucursal: string;
  provincia: string;
  localidad: string;
  codigoPostal: string;
}

export const DATOS_VACIOS: DatosPedido = {
  metodo: "local",
  nombre: "",
  telefono: "",
  email: "",
  direccion: "",
  horario: "",
  dni: "",
  sucursal: "",
  provincia: "",
  localidad: "",
  codigoPostal: "",
};

/* Las 24 jurisdicciones. Mendoza va incluida a propósito: el interior
   mendocino también se manda por Andreani. */
export const PROVINCIAS = [
  "Buenos Aires",
  "Catamarca",
  "Chaco",
  "Chubut",
  "Ciudad Autónoma de Buenos Aires",
  "Córdoba",
  "Corrientes",
  "Entre Ríos",
  "Formosa",
  "Jujuy",
  "La Pampa",
  "La Rioja",
  "Mendoza",
  "Misiones",
  "Neuquén",
  "Río Negro",
  "Salta",
  "San Juan",
  "San Luis",
  "Santa Cruz",
  "Santa Fe",
  "Santiago del Estero",
  "Tierra del Fuego",
  "Tucumán",
] as const;

/* ─── Normalización (sólo para los datos de Andreani) ─── */

/** Sin espacios en los bordes ni repetidos adentro: "  Ana  Pérez " → "Ana Pérez". */
const limpio = (s: string): string => s.trim().replace(/\s+/g, " ");

/** El DNI sólo con los números: "30.123.456" → "30123456". */
export const normalizarDni = (dni: string): string => dni.replace(/\D/g, "");

/** Código postal sin espacios y en mayúsculas ("m5500abc" → "M5500ABC"). */
export const normalizarCodigoPostal = (cp: string): string =>
  cp.replace(/\s/g, "").toUpperCase();

/* ─── Validación ─── */

export type CampoPedido =
  | "nombre"
  | "telefono"
  | "email"
  | "direccion"
  | "horario"
  | "dni"
  | "sucursal"
  | "provincia"
  | "localidad"
  | "codigoPostal";

/** Orden en que aparecen en pantalla: el primero con error recibe el foco. */
export const ORDEN_CAMPOS: readonly CampoPedido[] = [
  "nombre",
  "dni",
  "telefono",
  "email",
  "direccion",
  "sucursal",
  "provincia",
  "localidad",
  "codigoPostal",
  "horario",
];

const RE_EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
/* Código postal viejo (4 números) o CPA (letra + 4 números + 3 letras). */
const RE_CP = /^(\d{4}|[A-Z]\d{4}[A-Z]{3})$/;

const telefonoValido = (t: string) => /^\d{7,15}$/.test(t.replace(/[\s\-()]/g, ""));

/**
 * Valida SÓLO los campos de la opción elegida: lo que se escribió en las
 * otras se conserva en pantalla pero no se exige ni se manda.
 * Devuelve un objeto vacío si está todo bien.
 */
export function validarPedido(d: DatosPedido): Partial<Record<CampoPedido, string>> {
  const e: Partial<Record<CampoPedido, string>> = {};
  const andreani = d.metodo === "andreani";

  // Nombre: para Andreani tiene que ir con apellido (lo exige el envío).
  if (andreani) {
    if (d.nombre.trim().split(/\s+/).filter(Boolean).length < 2)
      e.nombre = "Escribí tu nombre y apellido";
  } else if (!d.nombre.trim()) {
    e.nombre = "Ingresá tu nombre completo";
  }

  const queTelefono = andreani ? "el celular" : "el teléfono";
  if (!d.telefono.trim()) e.telefono = andreani ? "Escribí tu celular" : "Ingresá tu teléfono";
  else if (!telefonoValido(d.telefono))
    e.telefono = `Revisá ${queTelefono}: con código de área, sin 0 ni 15 (ej: 2615551234)`;

  // Mail: obligatorio para Andreani, opcional en las otras dos.
  const email = d.email.trim();
  if (andreani && !email) e.email = "Escribí tu mail";
  else if (email && !RE_EMAIL.test(email))
    e.email = "Revisá el mail: tiene que ser algo como nombre@gmail.com";

  if (d.metodo === "local" && !d.direccion.trim()) e.direccion = "Ingresá tu dirección";
  if (!andreani && !d.horario) e.horario = "Seleccioná un horario";

  if (andreani) {
    const dni = normalizarDni(d.dni);
    if (!dni) e.dni = "Escribí tu DNI";
    else if (!/^\d{7,8}$/.test(dni)) e.dni = "El DNI tiene 7 u 8 números (ej: 30.123.456)";

    if (d.sucursal.trim().length < 5)
      e.sucursal = "Escribí la dirección de la sucursal de Andreani";
    if (!(PROVINCIAS as readonly string[]).includes(d.provincia))
      e.provincia = "Elegí tu provincia";
    if (!d.localidad.trim()) e.localidad = "Escribí tu localidad";
    if (!RE_CP.test(normalizarCodigoPostal(d.codigoPostal)))
      e.codigoPostal = "El código postal son 4 números (ej: 5000)";
  }

  return e;
}

/* ─── El mensaje ─── */

const SEPARADOR = "━━━━━━━━━━━━━━━━";

/**
 * Arma el texto del pedido para WhatsApp.
 *
 * ⚠️ Los renglones vacíos ("") NUNCA llegan: el `.filter(Boolean)` final
 * los borra junto con los opcionales vacíos (el email). Es así desde
 * siempre y se deja así, porque cambiarlo cambia el mensaje de envío local.
 * Para separar bloques se usa SEPARADOR, que el filtro no borra.
 */
export function armarMensajePedido(
  items: readonly ItemPedido[],
  totalItems: number,
  totalPrice: number,
  d: DatosPedido
): string {
  const lineas = items.map(
    (i, idx) =>
      `${idx + 1}. ${i.name}${i.variante ? ` - ${i.variante}` : ""} x${i.cantidad} — $${(i.price * i.cantidad).toLocaleString("es-AR")}`
  );

  const encabezado = [
    `*PEDIDO NUEVO — ${storeName}*`,
    ``,
    `🛒 *Productos (${totalItems} unidades):*`,
    ...lineas,
    ``,
    SEPARADOR,
    `💵 *Total del pedido:* $${totalPrice.toLocaleString("es-AR")}`,
    ``,
  ];

  const cuerpo =
    d.metodo === "andreani"
      ? [
          `🚚 *Entrega:* Envío a otra provincia por Andreani`,
          SEPARADOR,
          `📦 *DATOS PARA ANDREANI*`,
          `*Nombre y apellido:* ${limpio(d.nombre)}`,
          `*DNI:* ${normalizarDni(d.dni)}`,
          `*Celular:* ${limpio(d.telefono)}`,
          `*Mail:* ${d.email.trim()}`,
          `*Sucursal:* ${limpio(d.sucursal)}`,
          `*Provincia:* ${d.provincia}`,
          `*Localidad:* ${limpio(d.localidad)}`,
          `*Código postal:* ${normalizarCodigoPostal(d.codigoPostal)}`,
          SEPARADOR,
        ]
      : [
          /* Envío local y retirar: el mismo bloque de siempre. Retirar no
             lleva dirección. */
          `*Datos del cliente:*`,
          `👤 *Nombre:* ${d.nombre}`,
          d.metodo === "local" ? `📍 *Dirección:* ${d.direccion}` : "",
          `📱 *Teléfono:* ${d.telefono}`,
          d.email ? `📧 *Email:* ${d.email}` : "",
          ``,
          `🚚 *Entrega:* ${d.metodo === "local" ? "Envío a domicilio" : "Retiro en persona"}`,
          `🕐 *Horario:* ${d.horario}`,
          ``,
        ];

  return [...encabezado, ...cuerpo, `Por favor confirmá la disponibilidad y el total. ¡Gracias!`]
    .filter(Boolean)
    .join("\n");
}
