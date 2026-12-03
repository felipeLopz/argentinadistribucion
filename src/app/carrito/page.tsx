"use client";

import { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { motion, AnimatePresence } from "framer-motion";
import {
  ArrowLeft,
  MessageCircle,
  Truck,
  MapPin,
  User,
  Phone,
  Mail,
  Clock,
  CheckCircle2,
  AlertCircle,
  Fish,
  Trash2,
  ShoppingCart,
  ShieldCheck,
  Package,
  IdCard,
  Store,
  Building2,
  MapPinned,
  Hash,
  ExternalLink,
  Lock,
} from "lucide-react";
import { useCart } from "@/lib/cart-context";
import { useStock } from "@/lib/stock-context";
import { contactConfig, linkWhatsApp, products, storeName } from "@/lib/products";
import { controlaStock, STOCK_ACTIVO } from "@/lib/stock-config";
import { ahorroPorUnidadDeEscala, proximoTramoDeEscala } from "@/lib/tramos";
import SinFoto from "@/components/home/SinFoto";
import {
  armarMensajePedido,
  DATOS_VACIOS,
  ORDEN_CAMPOS,
  PROVINCIAS,
  validarPedido,
  type CampoPedido,
  type DatosPedido,
  type MetodoEntrega,
} from "@/lib/pedido";

/* Las tres formas de recibir el pedido. Apiladas en mobile. */
const METODOS: { id: MetodoEntrega; titulo: string; detalle: string; icono: React.ReactNode }[] = [
  { id: "retiro", titulo: "Retirar", detalle: "Coordinás el horario de retiro", icono: <Store className="h-4 w-4" /> },
  { id: "local", titulo: "Envío local", detalle: "Mendoza", icono: <Truck className="h-4 w-4" /> },
  { id: "andreani", titulo: "Otra provincia", detalle: "Por Andreani, a sucursal", icono: <Package className="h-4 w-4" /> },
];

const BUSCADOR_ANDREANI = "https://www.andreani.com/buscar-sucursal";

const HORARIOS = [
  "08:00 - 10:00",
  "10:00 - 12:00",
  "12:00 - 14:00",
  "14:00 - 16:00",
  "16:00 - 18:00",
  "18:00 - 20:00",
];

export default function CarritoPage() {
  const router = useRouter();
  const { items, totalItems, totalPrice, removeItem, updateQuantity, clearCart } = useCart();
  /* Sólo para el renglón que invita a llevar más: no se sugiere un tramo
     que el stock no alcanza a cubrir. */
  const { stockDeClave } = useStock();

  /* Un solo estado para todo el formulario. Nombre, teléfono y email se
     comparten entre las tres opciones; lo escrito en una opción se
     conserva al cambiar a otra, pero sólo se valida y se manda lo de la
     opción elegida (ver `validarPedido` en pedido.ts). */
  const [datos, setDatos] = useState<DatosPedido>(DATOS_VACIOS);
  const [errores, setErrores] = useState<Partial<Record<CampoPedido, string>>>({});
  const [enviado, setEnviado] = useState(false);
  const { metodo } = datos;
  const andreani = metodo === "andreani";

  const cambiar = (campo: CampoPedido, valor: string) => {
    setDatos((d) => ({ ...d, [campo]: valor }));
    if (errores[campo]) setErrores((prev) => ({ ...prev, [campo]: "" }));
  };

  /* Al cambiar de opción se olvidan los errores de los campos que dejan de
     verse, y los que siguen visibles se recalculan (el mensaje del nombre,
     por ejemplo, no es el mismo para Andreani). */
  const elegirMetodo = (m: MetodoEntrega) => {
    setDatos((d) => ({ ...d, metodo: m }));
    setErrores((prev) => {
      const nuevos = validarPedido({ ...datos, metodo: m });
      const quedan: Partial<Record<CampoPedido, string>> = {};
      for (const k of Object.keys(prev) as CampoPedido[])
        if (prev[k] && nuevos[k]) quedan[k] = nuevos[k];
      return quedan;
    });
  };

  const cantErrores = Object.values(errores).filter(Boolean).length;

  const confirmar = () => {
    if (items.length === 0) return;
    const e = validarPedido(datos);
    setErrores(e);
    const primero = ORDEN_CAMPOS.find((c) => e[c]);
    if (primero) {
      /* Lleva al primer campo con error: centrado, para que no quede
         tapado por el encabezado fijo. */
      const el = document.getElementById(primero);
      el?.scrollIntoView({ block: "center", behavior: "smooth" });
      el?.focus({ preventScroll: true });
      return;
    }

    /* El mensaje se arma en `armarMensajePedido` (pedido.ts), una función
       pura probada contra el armado anterior: envío local sale idéntico. */
    const msg = armarMensajePedido(items, totalItems, totalPrice, datos);

    window.open(
      `${contactConfig.whatsappLink}?text=${encodeURIComponent(msg)}`,
      "_blank",
      "noopener,noreferrer"
    );
    clearCart();
    setEnviado(true);
  };

  const claseControl = (id: CampoPedido) =>
    `w-full rounded-xl border bg-white/[0.04] px-4 py-3 text-sm text-[var(--ink)] placeholder:text-[var(--mut)] outline-none transition focus:ring-2 ${
      errores[id]
        ? "border-red-400/60 focus:border-red-400 focus:ring-[rgba(248,113,113,0.2)]"
        : "border-[var(--line)] focus:border-[var(--gold)] focus:ring-[rgba(184,179,171,0.35)]"
    }`;

  const etiqueta = (id: CampoPedido, label: string, icon: React.ReactNode, opcional: boolean) => (
    <label htmlFor={id} className="flex items-center gap-2 text-sm font-semibold text-[var(--ink)] mb-1.5">
      {icon}
      {label}
      {opcional ? (
        <span className="text-xs font-normal text-[var(--mut)]">(opcional)</span>
      ) : (
        <span className="text-red-400 text-xs">*</span>
      )}
    </label>
  );

  const mensajeError = (id: CampoPedido) =>
    errores[id] ? (
      <p id={`${id}-error`} className="mt-1 flex items-center gap-1 text-xs text-red-400">
        <AlertCircle className="h-3 w-3 shrink-0" />
        {errores[id]}
      </p>
    ) : null;

  const campo = (o: {
    id: CampoPedido;
    label: string;
    icon: React.ReactNode;
    placeholder: string;
    type?: string;
    opcional?: boolean;
    inputMode?: React.HTMLAttributes<HTMLInputElement>["inputMode"];
    autoComplete?: string;
    maxLength?: number;
  }) => (
    <div>
      {etiqueta(o.id, o.label, o.icon, !!o.opcional)}
      <input
        id={o.id}
        name={o.id}
        type={o.type ?? "text"}
        value={datos[o.id]}
        onChange={(e) => cambiar(o.id, e.target.value)}
        placeholder={o.placeholder}
        inputMode={o.inputMode}
        autoComplete={o.autoComplete}
        maxLength={o.maxLength}
        required={!o.opcional}
        aria-invalid={errores[o.id] ? true : undefined}
        aria-describedby={errores[o.id] ? `${o.id}-error` : undefined}
        className={claseControl(o.id)}
      />
      {mensajeError(o.id)}
    </div>
  );

  const icono = (I: typeof User) => <I className="h-4 w-4 text-[var(--mut)]" />;

  return (
    <div className="font-archivo min-h-screen bg-[var(--navy)] text-[var(--ink)]">
      <div className="h-1 bg-gradient-to-r from-[var(--blue)] via-[var(--gold)] to-[var(--blue)]" />

      <header className="sticky top-0 z-50 border-b border-[var(--line)] bg-[rgba(28,28,30,0.82)] backdrop-blur-[14px]">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
          <div className="flex h-14 items-center gap-4">
            <button
              onClick={() => router.push("/")}
              className="flex h-9 w-9 items-center justify-center rounded-full text-[var(--ink)] transition-colors hover:bg-white/10 hover:text-[var(--gold)]"
              aria-label="Volver"
            >
              <ArrowLeft className="h-5 w-5" />
            </button>
            <div className="flex items-center gap-2">
              <div className="grid h-8 w-8 place-items-center rounded-lg bg-gradient-to-br from-[var(--blue-l)] to-[var(--blue)]">
                <Fish className="h-4 w-4 text-[#1c1c1e]" />
              </div>
              <span className="text-sm font-extrabold text-[var(--ink)]">{storeName}</span>
            </div>
            <div className="h-6 w-px bg-[var(--line)]" />
            <div className="flex items-center gap-2">
              <div className="grid h-7 w-7 place-items-center rounded-full bg-gradient-to-br from-[var(--blue-l)] to-[var(--blue)]">
                <ShoppingCart className="h-3.5 w-3.5 text-[#1c1c1e]" />
              </div>
              <span className="hidden text-xs font-bold text-[var(--mut)] sm:block">
                Tu carrito ({totalItems} {totalItems === 1 ? "producto" : "productos"})
              </span>
            </div>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8 py-8 sm:py-12">
        <AnimatePresence mode="wait">
          {!enviado ? (
            <motion.div
              key="carrito"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -20 }}
              className="grid lg:grid-cols-5 gap-8"
            >
              {/* COLUMNA IZQUIERDA: Items */}
              <div className="lg:col-span-3 space-y-4">
                <div className="flex items-center justify-between">
                  <h1 className="text-2xl font-black text-white">Tu carrito</h1>
                  {items.length > 0 && (
                    <button
                      onClick={clearCart}
                      className="flex items-center gap-1 text-xs font-semibold text-red-400 transition-colors hover:text-red-300 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Vaciar carrito
                    </button>
                  )}
                </div>

                {items.length === 0 ? (
                  <motion.div
                    initial={{ opacity: 0, scale: 0.95 }}
                    animate={{ opacity: 1, scale: 1 }}
                    className="rounded-3xl border border-[var(--line)] bg-[rgba(var(--navy-3-rgb),0.5)] p-12 text-center"
                  >
                    <div className="mx-auto mb-6 grid h-20 w-20 place-items-center rounded-full bg-white/5">
                      <ShoppingCart className="h-10 w-10 text-[var(--mut)]" />
                    </div>
                    <h2 className="mb-2 text-xl font-bold text-white">Tu carrito está vacío</h2>
                    <p className="mb-6 text-[var(--mut)]">Explorá nuestros productos y agregá los que te gusten.</p>
                    <Link
                      href="/"
                      className="inline-flex items-center gap-2 rounded-full bg-gradient-to-br from-[var(--blue-l)] to-[var(--blue)] px-6 py-3 text-sm font-semibold text-[#1c1c1e] shadow-lg transition hover:-translate-y-px hover:brightness-110"
                    >
                      <ArrowLeft className="h-4 w-4" />
                      Ir a la tienda
                    </Link>
                  </motion.div>
                ) : (
                  <div className="space-y-3">
                    <AnimatePresence>
                      {items.map((item) => (
                        <motion.div
                          key={`${item.productId}-${item.variante}`}
                          layout
                          initial={{ opacity: 0, x: -20 }}
                          animate={{ opacity: 1, x: 0 }}
                          exit={{ opacity: 0, x: 20, height: 0 }}
                          className="flex gap-4 rounded-2xl border border-[var(--line)] bg-gradient-to-b from-[rgba(var(--navy-3-rgb),0.6)] to-[rgba(36,36,39,0.4)] p-4"
                        >
                          <div className="relative h-24 w-24 flex-shrink-0 overflow-hidden rounded-xl bg-[var(--navy-3)]">
                            {/* Miniatura de tamaño fijo (96px), igual que en el panel
                                del carrito. Sin foto todavía → placeholder. */}
                            {item.image ? (
                              <Image
                                src={item.image}
                                alt={item.name}
                                width={96}
                                height={96}
                                loading="lazy"
                                className="h-full w-full object-cover"
                              />
                            ) : (
                              <SinFoto size="sm" />
                            )}
                          </div>
                          <div className="flex-1 min-w-0">
                            <div className="flex items-start justify-between gap-2">
                              <div>
                                <p className="text-sm font-bold text-white line-clamp-1">
                                  {item.name}
                                </p>
                                {item.variante && (
                                  <span className="mt-1 inline-flex items-center gap-1 rounded-md border border-[var(--line)] bg-white/[0.06] px-2 py-0.5 text-[11px] font-bold text-[var(--blue-l)]">
                                    {item.variante}
                                  </span>
                                )}
                              </div>
                              <button
                                onClick={() => removeItem(item.productId, item.variante)}
                                className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-full text-[var(--mut)] transition-colors hover:bg-red-500/10 hover:text-red-400 cursor-pointer"
                                title="Eliminar"
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            </div>
                            <p className="mt-1 text-sm font-extrabold text-[var(--blue-l)]">
                              ${item.price.toLocaleString("es-AR")} c/u
                            </p>
                            {/* Precios por tramos (sólo ítems con `escala`; los
                                demás no muestran nada nuevo). Se leen de la
                                escala GUARDADA en el ítem, no del catálogo, para
                                que digan lo mismo que el precio que se cobra.
                                Renglones sobrios: sólo la cifra del ahorro en
                                cian, y como mucho una por ítem. */}
                            {(() => {
                              if (!item.escala) return null;
                              const ahorro = ahorroPorUnidadDeEscala(item.escala, item.cantidad);
                              const siguiente = proximoTramoDeEscala(item.escala, item.cantidad);
                              /* El stock sólo se sabe sin variante (clave ""):
                                 con variante no se sugiere nada, por las dudas.
                                 Si la web NO controla el stock de este producto
                                 (interruptor apagado o `sinStock`), se sugiere
                                 igual: no hay tope que respetar. */
                              const producto = products.find((p) => p.id === item.productId);
                              const controla = producto ? controlaStock(producto) : STOCK_ACTIVO;
                              const stockItem = item.variante === "" ? stockDeClave(item.productId, "") : null;
                              const alcanza =
                                siguiente !== null &&
                                (!controla || (stockItem !== null && siguiente.desde <= stockItem));
                              return (
                                <>
                                  {ahorro > 0 && (
                                    <p className="mt-0.5 text-[11.5px] text-[var(--mut)]">
                                      Precio por cantidad · ahorrás{" "}
                                      <span className="font-bold text-[var(--promo)]">${ahorro.toLocaleString("es-AR")}</span>{" "}
                                      c/u
                                    </p>
                                  )}
                                  {alcanza && siguiente && (
                                    <p className="mt-0.5 text-[11.5px] text-[var(--mut)]">
                                      Sumando {siguiente.faltan} más pagás ${siguiente.precio.toLocaleString("es-AR")} c/u
                                    </p>
                                  )}
                                </>
                              );
                            })()}
                            <div className="mt-2 flex items-center gap-3">
                              <div className="flex items-center">
                                <button
                                  onClick={() => updateQuantity(item.productId, item.variante, item.cantidad - 1)}
                                  className="flex h-8 w-8 items-center justify-center rounded-l-lg border border-[var(--line)] bg-white/[0.04] text-sm font-bold text-[var(--ink)] transition-colors hover:bg-white/10 active:scale-95 select-none cursor-pointer"
                                >
                                  −
                                </button>
                                <div className="flex h-8 min-w-[40px] items-center justify-center border-y border-[var(--line)] bg-white/[0.02] px-2">
                                  <span className="text-sm font-extrabold text-white tabular-nums">{item.cantidad}</span>
                                </div>
                                <button
                                  onClick={() => updateQuantity(item.productId, item.variante, item.cantidad + 1)}
                                  className="flex h-8 w-8 items-center justify-center rounded-r-lg bg-gradient-to-br from-[var(--blue-l)] to-[var(--blue)] text-sm font-bold text-[#1c1c1e] transition hover:brightness-110 active:scale-95 select-none cursor-pointer"
                                >
                                  +
                                </button>
                              </div>
                              <span className="text-sm font-bold text-white">
                                ${(item.price * item.cantidad).toLocaleString("es-AR")}
                              </span>
                            </div>
                          </div>
                        </motion.div>
                      ))}
                    </AnimatePresence>
                  </div>
                )}

                {items.length > 0 && (
                  <div className="rounded-2xl border border-[var(--line)] bg-[rgba(var(--navy-3-rgb),0.4)] p-4 text-sm text-[var(--mut)]">
                    <p className="text-center">
                      <Package className="inline h-4 w-4 mr-1 text-[var(--blue-l)]" />
                      Se envían {totalItems} {totalItems === 1 ? "producto" : "productos"} — Envíos a todo el país
                    </p>
                  </div>
                )}
              </div>

              {/* COLUMNA DERECHA: Formulario */}
              {items.length > 0 && (
                <div className="lg:col-span-2 space-y-6">
                  <div className="rounded-2xl border border-[var(--line)] bg-[rgba(var(--navy-3-rgb),0.5)] p-6">
                    <h3 className="mb-4 flex items-center gap-2 text-base font-bold text-white">
                      <ShieldCheck className="h-5 w-5 text-[var(--blue-l)]" />
                      Resumen del pedido
                    </h3>
                    <div className="space-y-2 text-sm">
                      {items.map((item) => (
                        <div key={`${item.productId}-${item.variante}`} className="flex justify-between">
                          <span className="mr-2 truncate text-[var(--mut)]">
                            {item.name}{item.variante ? ` - ${item.variante}` : ""} x{item.cantidad}
                          </span>
                          <span className="whitespace-nowrap font-semibold text-white">
                            ${(item.price * item.cantidad).toLocaleString("es-AR")}
                          </span>
                        </div>
                      ))}
                      <div className="my-1 h-px w-full bg-[var(--line)]" />
                      <div className="flex items-center justify-between pt-1">
                        <span className="text-base font-bold text-white">Total</span>
                        <span className="text-2xl font-black text-white">
                          ${totalPrice.toLocaleString("es-AR")}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="rounded-2xl border border-[var(--line)] bg-[rgba(var(--navy-3-rgb),0.5)] p-6">
                    <h2 className="mb-1 text-xl font-bold text-white">Datos de entrega</h2>
                    <p className="text-sm text-[var(--mut)]">Completá tus datos para confirmar la compra.</p>
                    {/* A dónde van los datos: la web no guarda nada. */}
                    <p className="mb-6 mt-2 flex items-start gap-2 text-xs leading-relaxed text-[var(--mut)]">
                      <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--blue-l)]" />
                      Tus datos se envían por WhatsApp al vendedor junto con el pedido, sólo para coordinar la
                      entrega. La página no los guarda.
                    </p>

                    {/* fieldset/legend: agrupa las opciones para el lector de
                        pantalla, con los estilos por defecto del navegador
                        reseteados. Apiladas en mobile y en la columna angosta
                        de desktop; en fila sólo cuando hay ancho (sm a lg). */}
                    <fieldset className="mb-5 m-0 min-w-0 border-0 p-0">
                      <legend className="mb-3 flex items-center gap-2 p-0 text-sm font-semibold text-[var(--ink)]">
                        <Truck className="h-4 w-4 text-[var(--blue-l)]" />
                        Método de entrega
                      </legend>
                      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3 lg:grid-cols-1">
                        {METODOS.map((m) => {
                          const activo = metodo === m.id;
                          return (
                            <button
                              key={m.id}
                              type="button"
                              aria-pressed={activo}
                              onClick={() => elegirMetodo(m.id)}
                              className={`flex items-center gap-3 rounded-xl border-2 px-4 py-3 text-left transition-all cursor-pointer ${
                                activo
                                  ? "border-[var(--blue-l)] bg-[rgba(196,191,183,0.15)] text-white"
                                  : "border-[var(--line)] text-[var(--mut)] hover:border-[var(--blue-l)]/60"
                              }`}
                            >
                              <span className="shrink-0">{m.icono}</span>
                              <span className="min-w-0">
                                <span className="block text-sm font-semibold">{m.titulo}</span>
                                <span className="block text-xs font-normal text-[var(--mut)]">{m.detalle}</span>
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </fieldset>

                    {/* Otra provincia: el costo y el buscador de sucursales.
                        Aparece con un fundido, sin animar la altura. */}
                    {andreani && (
                      <motion.div
                        key="nota-andreani"
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        transition={{ duration: 0.25 }}
                        className="mb-5 rounded-xl border border-[var(--line)] bg-white/[0.03] p-4 text-xs leading-relaxed text-[var(--mut)]"
                      >
                        <p>El costo del envío se cotiza según tu ubicación y se coordina por WhatsApp.</p>
                        <a
                          href={BUSCADOR_ANDREANI}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="mt-2 inline-flex items-center gap-1.5 font-semibold text-[var(--gold-l)] underline-offset-2 hover:underline"
                        >
                          Buscá tu sucursal de Andreani más cercana
                          <ExternalLink className="h-3.5 w-3.5" />
                        </a>
                      </motion.div>
                    )}

                    <div className="space-y-4">
                      {andreani && (
                        <h3 className="text-sm font-bold uppercase tracking-[0.08em] text-[var(--gold)]">
                          Datos para el envío por Andreani
                        </h3>
                      )}
                      {campo({ id: "nombre", label: "Nombre y apellido", icon: icono(User), placeholder: "Ej: Juan Pérez", autoComplete: "name" })}
                      {andreani &&
                        campo({ id: "dni", label: "DNI", icon: icono(IdCard), placeholder: "Ej: 30.123.456", inputMode: "numeric", maxLength: 12 })}
                      {campo({
                        id: "telefono",
                        label: andreani ? "Celular" : "Número de teléfono",
                        icon: icono(Phone),
                        placeholder: "Ej: 2615551234",
                        type: "tel",
                        autoComplete: "tel",
                      })}
                      {campo({
                        id: "email",
                        label: andreani ? "Mail" : "Correo electrónico",
                        icon: icono(Mail),
                        placeholder: "Ej: tu@email.com",
                        type: "email",
                        autoComplete: "email",
                        opcional: !andreani,
                      })}
                      {metodo === "local" &&
                        campo({
                          id: "direccion",
                          label: "Dirección completa",
                          icon: icono(MapPin),
                          placeholder: "Calle, número, piso, ciudad, CP",
                          autoComplete: "street-address",
                        })}

                      {andreani && (
                        <>
                          {campo({
                            id: "sucursal",
                            label: "Dirección de la sucursal de Andreani",
                            icon: icono(Building2),
                            placeholder: "Ej: Av. Colón 1234, Córdoba",
                          })}
                          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-1">
                            <div>
                              {etiqueta("provincia", "Provincia", icono(MapPinned), false)}
                              <select
                                id="provincia"
                                name="provincia"
                                value={datos.provincia}
                                onChange={(e) => cambiar("provincia", e.target.value)}
                                autoComplete="address-level1"
                                required
                                aria-invalid={errores.provincia ? true : undefined}
                                aria-describedby={errores.provincia ? "provincia-error" : undefined}
                                className={`${claseControl("provincia")} h-[46px] cursor-pointer ${datos.provincia ? "" : "text-[var(--mut)]"}`}
                              >
                                <option value="" disabled className="bg-[var(--navy-2)]">
                                  Elegí tu provincia
                                </option>
                                {PROVINCIAS.map((p) => (
                                  <option key={p} value={p} className="bg-[var(--navy-2)] text-[var(--ink)]">
                                    {p}
                                  </option>
                                ))}
                              </select>
                              {mensajeError("provincia")}
                            </div>
                            {campo({
                              id: "localidad",
                              label: "Localidad",
                              icon: icono(MapPin),
                              placeholder: "Ej: San Rafael",
                              autoComplete: "address-level2",
                            })}
                          </div>
                          {campo({
                            id: "codigoPostal",
                            label: "Código postal",
                            icon: icono(Hash),
                            placeholder: "Ej: 5000",
                            inputMode: "numeric",
                            autoComplete: "postal-code",
                            maxLength: 8,
                          })}
                        </>
                      )}

                      {/* Horario: retirar y envío local. Otra provincia no lo
                          lleva (se entrega en la sucursal). */}
                      {!andreani && (
                        <fieldset className="m-0 min-w-0 border-0 p-0">
                          <legend className="mb-1.5 flex items-center gap-2 p-0 text-sm font-semibold text-[var(--ink)]">
                            <Clock className="h-4 w-4 text-[var(--mut)]" />
                            Horario de {metodo === "local" ? "entrega" : "retiro"}
                            <span className="text-red-400 text-xs">*</span>
                          </legend>
                          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                            {HORARIOS.map((h, idx) => (
                              <button
                                key={h}
                                id={idx === 0 ? "horario" : undefined}
                                type="button"
                                aria-pressed={datos.horario === h}
                                aria-describedby={errores.horario ? "horario-error" : undefined}
                                onClick={() => cambiar("horario", h)}
                                className={`rounded-xl border-2 px-3 py-2.5 text-xs font-semibold transition-all cursor-pointer ${
                                  datos.horario === h
                                    ? "border-[var(--blue-l)] bg-gradient-to-br from-[var(--blue-l)] to-[var(--blue)] text-[#1c1c1e] shadow-md"
                                    : errores.horario
                                      ? "border-red-400/60 text-[var(--mut)] hover:border-[var(--blue-l)]/60 hover:bg-white/[0.04]"
                                      : "border-[var(--line)] text-[var(--mut)] hover:border-[var(--blue-l)]/60 hover:bg-white/[0.04]"
                                }`}
                              >
                                {h}
                              </button>
                            ))}
                          </div>
                          {mensajeError("horario")}
                        </fieldset>
                      )}
                    </div>

                    {cantErrores > 0 && (
                      <p
                        role="alert"
                        className="mt-5 flex items-center gap-2 rounded-xl border border-red-400/40 bg-red-500/10 px-3 py-2.5 text-xs font-semibold text-red-300"
                      >
                        <AlertCircle className="h-4 w-4 shrink-0" />
                        {cantErrores === 1
                          ? "Falta completar 1 dato: está marcado en rojo"
                          : `Faltan completar ${cantErrores} datos: están marcados en rojo`}
                      </p>
                    )}

                    <button
                      onClick={confirmar}
                      className="mt-4 flex h-12 w-full items-center justify-center gap-2 rounded-full bg-gradient-to-br from-[var(--blue-l)] to-[var(--blue)] text-base font-bold text-[#1c1c1e] shadow-lg transition hover:-translate-y-px hover:brightness-110 cursor-pointer"
                    >
                      <MessageCircle className="h-5 w-5" />
                      Confirmar compra por WhatsApp
                    </button>
                    <p className="mt-3 text-center text-[11px] text-[var(--mut)]">
                      Se abrirá WhatsApp con todos los productos del carrito para coordinar el pago y la entrega.
                    </p>
                  </div>
                </div>
              )}
            </motion.div>
          ) : (
            <motion.div
              key="confirmado"
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              className="mx-auto flex max-w-lg flex-col items-center justify-center py-20 text-center"
            >
              <motion.div
                initial={{ scale: 0 }}
                animate={{ scale: 1 }}
                transition={{ type: "spring", delay: 0.2 }}
                className="mb-6 flex h-24 w-24 items-center justify-center rounded-full bg-green-500/15"
              >
                <CheckCircle2 className="h-12 w-12 text-green-400" />
              </motion.div>
              <h2 className="mb-2 text-2xl font-black text-white">¡Pedido enviado!</h2>
              <p className="mb-8 leading-relaxed text-[var(--mut)]">
                Tu pedido fue enviado por WhatsApp. Te van a responder a la brevedad para coordinar el pago y la entrega.
              </p>
              <div className="flex w-full flex-col gap-3 sm:flex-row">
                <Link
                  href="/"
                  className="flex flex-1 items-center justify-center gap-2 rounded-full bg-gradient-to-br from-[var(--blue-l)] to-[var(--blue)] px-6 py-3.5 text-sm font-semibold text-[#1c1c1e] shadow-lg transition hover:-translate-y-px hover:brightness-110"
                >
                  <ArrowLeft className="h-4 w-4" />
                  Volver a la tienda
                </Link>
                <a
                  href={linkWhatsApp("Hola! Acabo de hacer un pedido. Quería confirmar el estado.")}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex flex-1 items-center justify-center gap-2 rounded-full bg-[#25a35a] px-6 py-3.5 text-sm font-semibold text-white shadow-lg transition hover:-translate-y-px hover:brightness-110"
                >
                  <MessageCircle className="h-4 w-4" />
                  Abrir WhatsApp
                </a>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </main>

      <footer className="mt-12 border-t border-[var(--line)] bg-[rgba(28,28,30,0.5)] py-6">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-3 px-4 text-xs text-[var(--mut)] sm:flex-row sm:px-6 lg:px-8">
          <p>&copy; {new Date().getFullYear()} {storeName}</p>
          <p>{contactConfig.location} · {contactConfig.shippingNote}</p>
        </div>
      </footer>
    </div>
  );
}
