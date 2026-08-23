"use client";

import { useEffect, useRef, useState } from "react";
import { MessageCircle } from "lucide-react";
import { contactConfig } from "@/lib/products";

/* ═══════════════════════════════════════════════
   ELEGIR WHATSAPP — a cuál de los dos escribir

   Atienden dos personas, así que cada punto de contacto tiene que dejar
   elegir. Este componente resuelve el caso de las CONSULTAS (hero, card,
   modal): mantiene UN SOLO botón —el mismo que ya estaba— y recién al
   tocarlo aparecen los dos nombres.

   Por qué así y no con dos botones fijos: en el hero y en el modal el
   botón de consultar convive con otros CTA (Ver productos, Agregar al
   carrito). Duplicarlo sumaría un tercer y cuarto botón compitiendo por
   la atención, y el visitante que sólo quiere preguntar algo tendría que
   procesar el doble de opciones antes de decidir nada.

   ⚠️ El CHECKOUT no usa este componente, a propósito. Ahí la elección va
   preseleccionada e inline, para no agregar ni un toque más en el momento
   de cerrar la venta. Ver `carrito/page.tsx`.
   ═══════════════════════════════════════════════ */

interface Props {
  /** Texto que se manda ya armado. Se codifica acá. */
  mensaje: string;
  /** Clases del botón disparador: cada lugar conserva su propio estilo. */
  className?: string;
  /** Contenido del disparador (ícono + texto). */
  children: React.ReactNode;
  /** Hacia dónde se despliega el panel. En las cards y el modal el botón
   *  está abajo de todo, así que abrir hacia abajo lo dejaría fuera de la
   *  pantalla. */
  hacia?: "arriba" | "abajo";
  /** La card entera es clickeable y abre el modal: adentro de una card hay
   *  que cortar la propagación o elegir un vendedor abriría el modal. */
  detenerPropagacion?: boolean;
}

export default function ElegirWhatsApp({
  mensaje,
  className = "",
  children,
  hacia = "abajo",
  detenerPropagacion = false,
}: Props) {
  const [abierto, setAbierto] = useState(false);
  const contenedor = useRef<HTMLDivElement>(null);

  /* Escape y click afuera. Es un popover, no un diálogo: no lleva focus
     trap ni bloquea el scroll, porque no tapa la página. */
  useEffect(() => {
    if (!abierto) return;

    const alTocarAfuera = (e: MouseEvent) => {
      if (!contenedor.current?.contains(e.target as Node)) setAbierto(false);
    };
    const alTeclear = (e: KeyboardEvent) => {
      if (e.key === "Escape") setAbierto(false);
    };

    document.addEventListener("mousedown", alTocarAfuera);
    document.addEventListener("keydown", alTeclear);
    return () => {
      document.removeEventListener("mousedown", alTocarAfuera);
      document.removeEventListener("keydown", alTeclear);
    };
  }, [abierto]);

  const abrirChat = (link: string) => {
    window.open(`${link}?text=${encodeURIComponent(mensaje)}`, "_blank", "noopener,noreferrer");
    setAbierto(false);
  };

  return (
    <div
      ref={contenedor}
      className="relative"
      onClick={detenerPropagacion ? (e) => e.stopPropagation() : undefined}
    >
      <button
        type="button"
        onClick={() => setAbierto((v) => !v)}
        aria-haspopup="menu"
        aria-expanded={abierto}
        className={className}
      >
        {children}
      </button>

      {abierto && (
        <div
          role="menu"
          aria-label="Elegí a quién escribirle"
          className={`absolute left-1/2 z-50 w-[230px] -translate-x-1/2 rounded-[14px] border border-[var(--line)] bg-[var(--navy-2)] p-2 shadow-[0_16px_40px_rgba(0,0,0,0.55)] ${
            hacia === "arriba" ? "bottom-full mb-2" : "top-full mt-2"
          }`}
        >
          <p className="px-2 pb-1.5 pt-1 text-[11px] font-semibold uppercase tracking-wider text-[var(--mut)]">
            ¿A quién le escribís?
          </p>
          {contactConfig.vendedores.map((v) => (
            <button
              key={v.whatsapp}
              type="button"
              role="menuitem"
              onClick={() => abrirChat(v.whatsappLink)}
              className="flex w-full items-center gap-2.5 rounded-[10px] px-2 py-2 text-left transition-colors hover:bg-white/[0.07]"
            >
              <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-[rgba(37,163,90,0.14)]">
                <MessageCircle className="h-4 w-4 text-[#37c46f]" />
              </span>
              <span className="min-w-0">
                <span className="block text-[13px] font-bold text-[var(--ink)]">{v.nombre}</span>
                <span className="block text-[11px] tabular-nums text-[var(--mut)]">
                  {v.whatsapp}
                </span>
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
