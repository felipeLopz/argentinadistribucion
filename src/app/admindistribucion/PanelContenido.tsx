"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Search,
  RefreshCw,
  Save,
  Plus,
  X,
  Undo2,
  Check,
  AlertCircle,
  FileText,
  Tag,
  Type,
  Upload,
  Image as ImageIcon,
  ListPlus,
  DollarSign,
} from "lucide-react";
import {
  validarNombre,
  validarDescripcion,
  validarPrecio,
  validarTramos,
  validarValorOpcion,
  LARGO_MAX_NOMBRE,
  LARGO_MAX_DESCRIPCION,
} from "@/lib/contenido";
import { porcentajeDescuento, type Tramo } from "@/lib/tramos";
import { STOCK_ACTIVO } from "@/lib/stock-config";

/* ═══════════════════════════════════════════════
   PANEL DE CONTENIDO — foto, título, descripción, precio, precios por
   cantidad y valores de opción

   Edita lo que en products.ts es la BASE. Cada campo tiene dos estados
   visibles: "usa el valor del código" o "editado desde el panel", y
   siempre se puede volver al código con un botón.

   Se valida con las MISMAS funciones puras que usa el servidor
   (contenido.ts), así el error se ve al instante y con el mismo texto.
   Igual el servidor revalida todo: esto es comodidad, no seguridad.
   ═══════════════════════════════════════════════ */

interface GrupoOpciones {
  label: string;
  /** Fijos: vienen de products.ts y NO se pueden quitar. */
  delCodigo: string[];
  /** Agregados desde el panel. Tampoco se pueden quitar. */
  agregados: string[];
}

interface ProductoContenido {
  id: string;
  grupos: GrupoOpciones[];
  /** Título efectivo: el editado si existe, si no el del código. */
  nombre: string;
  categoria: string;
  nombreCodigo: string;
  imagenCodigo: string | null;
  descripcionCodigo: string;
  precioCodigo: number | null;
  /** Tramos del código: sólo los descuentos, el de 1 unidad es el precio. */
  tramosCodigo: Tramo[] | null;
  /** false en los vapers: no admiten precios por cantidad (regla legal). */
  admiteTramos: boolean;
  /** true en los productos con una foto por color (hoy ninguno), que no se toca. */
  tieneFotosPorOpcion: boolean;
  /** Nombre corto con el que el ítem entra al carrito y al WhatsApp.
   *  Si el producto lo tiene, editar el título NO lo cambia. */
  cartName: string | null;
  nombreOverride: string | null;
  imagenOverride: string | null;
  descripcionOverride: string | null;
  precioOverride: number | null;
  /** [] = precios por cantidad apagados a propósito; null = sin override. */
  tramosOverride: Tramo[] | null;
  actualizado: string | null;
  por: string | null;
}

type Estado = "cargando" | "listo" | "error";
type Aviso = { tipo: "ok" | "error"; texto: string };

const API = "/api/admindistribucion/contenido";

const pesos = (n: number) => `$${n.toLocaleString("es-AR")}`;

/** Borrador de un tramo en pantalla: strings, porque son lo que hay
 *  escrito en los inputs (un campo vacío no es un cero). */
type TramoBorrador = { desde: string; precio: string };

const aBorrador = (t: Tramo[]): TramoBorrador[] =>
  t.map((x) => ({ desde: String(x.desde), precio: String(x.precio) }));

/** Un campo vacío va como null, para que el validador diga "falta" en vez
 *  de tomarlo como 0. */
const numeroONulo = (s: string) => (s.trim() === "" ? null : Number(s));

/* ─── Achicado en el navegador, antes de subir ───
   Una foto de celular pesa 3-8 MB y las funciones de Vercel cortan el body
   en ~4,5 MB: sin esto, subir del teléfono fallaría casi siempre. Además
   sube mucho más rápido con datos móviles.

   No define la calidad final: el servidor re-procesa igual a 800x800 WebP.
   Esto es sólo para que el archivo entre y viaje liviano.

   De paso resuelve el HEIC de los iPhone: el navegador lo decodifica y acá
   sale como WebP, así que al servidor nunca le llega un formato que sharp
   no sepa leer. */
const LADO_SUBIDA = 1600;
const MAX_ORIGINAL_MB = 25;

async function achicar(archivo: File): Promise<File> {
  /* `imageOrientation` aplica la rotación EXIF al decodificar: sin esto una
     foto sacada de costado se sube acostada. */
  const bitmap = await createImageBitmap(archivo, { imageOrientation: "from-image" });

  const escala = Math.min(1, LADO_SUBIDA / Math.max(bitmap.width, bitmap.height));
  const w = Math.round(bitmap.width * escala);
  const h = Math.round(bitmap.height * escala);

  const lienzo = document.createElement("canvas");
  lienzo.width = w;
  lienzo.height = h;
  const ctx = lienzo.getContext("2d");
  if (!ctx) throw new Error("El navegador no pudo procesar la imagen.");
  ctx.drawImage(bitmap, 0, 0, w, h);
  bitmap.close();

  const blob = await new Promise<Blob | null>((r) => lienzo.toBlob(r, "image/webp", 0.9));
  if (!blob) throw new Error("El navegador no pudo convertir la imagen.");
  return new File([blob], "foto.webp", { type: "image/webp" });
}

export default function PanelContenido() {
  const [productos, setProductos] = useState<ProductoContenido[]>([]);
  const [estado, setEstado] = useState<Estado>("cargando");
  const [errorGeneral, setErrorGeneral] = useState("");
  const [busqueda, setBusqueda] = useState("");

  /* Borradores: lo que hay escrito en pantalla, todavía sin guardar */
  const [titulo, setTitulo] = useState<Record<string, string>>({});
  const [nuevaOpcion, setNuevaOpcion] = useState<Record<string, string>>({});
  const [desc, setDesc] = useState<Record<string, string>>({});
  const [precio, setPrecio] = useState<Record<string, string>>({});
  const [tramos, setTramos] = useState<Record<string, TramoBorrador[]>>({});

  const [ocupado, setOcupado] = useState<Record<string, boolean>>({});
  const [aviso, setAviso] = useState<Record<string, Aviso | undefined>>({});

  /* Traer es pura red: no toca el estado, así el efecto de montaje no
     dispara un setState sincrónico. */
  const traer = useCallback(async (): Promise<ProductoContenido[]> => {
    const res = await fetch(API, { cache: "no-store" });
    const data = await res.json().catch(() => null);
    if (!res.ok || !data?.ok) throw new Error(data?.error ?? `HTTP ${res.status}`);
    return data.productos as ProductoContenido[];
  }, []);

  const aplicarListado = useCallback((lista: ProductoContenido[]) => {
    setProductos(lista);

    /* Los borradores arrancan en el valor EFECTIVO: el override si el
       producto tiene uno, y si no el del código. Así el textarea y los
       tramos muestran de entrada lo que hoy ve el visitante. */
    const t: Record<string, string> = {};
    const d: Record<string, string> = {};
    const pr: Record<string, string> = {};
    const tr: Record<string, TramoBorrador[]> = {};
    for (const x of lista) {
      t[x.id] = x.nombreOverride ?? x.nombreCodigo;
      d[x.id] = x.descripcionOverride ?? x.descripcionCodigo;
      /* Un producto sin precio en el código arranca con el campo vacío,
         no con un "0" que parecería un precio real. */
      const efectivo = x.precioOverride ?? x.precioCodigo ?? null;
      pr[x.id] = efectivo === null ? "" : String(efectivo);
      tr[x.id] = aBorrador(x.tramosOverride ?? x.tramosCodigo ?? []);
    }
    setTitulo(t);
    setDesc(d);
    setPrecio(pr);
    setTramos(tr);
    setEstado("listo");
  }, []);

  const fallo = useCallback((e: unknown) => {
    setErrorGeneral(e instanceof Error ? e.message : "No se pudo cargar el contenido");
    setEstado("error");
  }, []);

  useEffect(() => {
    let vivo = true;
    traer().then(
      (lista) => vivo && aplicarListado(lista),
      (e) => vivo && fallo(e)
    );
    return () => {
      vivo = false;
    };
  }, [traer, aplicarListado, fallo]);

  /* La usa el botón "Recargar": acá sí conviene el estado intermedio. */
  const cargar = useCallback(() => {
    setEstado("cargando");
    setErrorGeneral("");
    traer().then(aplicarListado, fallo);
  }, [traer, aplicarListado, fallo]);

  const marcar = (clave: string, a: Aviso | undefined) =>
    setAviso((prev) => ({ ...prev, [clave]: a }));

  const okPasajero = (clave: string, texto: string) => {
    marcar(clave, { tipo: "ok", texto });
    setTimeout(() => marcar(clave, undefined), 2000);
  };

  /** Actualiza un producto en el estado local después de escribir. */
  const aplicar = (id: string, parche: Partial<ProductoContenido>) =>
    setProductos((prev) =>
      prev.map((p) =>
        p.id === id ? { ...p, ...parche, actualizado: new Date().toISOString() } : p
      )
    );

  const enviar = async (clave: string, cuerpo: Record<string, unknown>) => {
    if (ocupado[clave]) return null;
    setOcupado((p) => ({ ...p, [clave]: true }));
    marcar(clave, undefined);
    try {
      const res = await fetch(API, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(cuerpo),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.ok) throw new Error(data?.error ?? `HTTP ${res.status}`);
      return data as Record<string, unknown>;
    } catch (e) {
      marcar(clave, { tipo: "error", texto: e instanceof Error ? e.message : "Error" });
      return null;
    } finally {
      setOcupado((p) => ({ ...p, [clave]: false }));
    }
  };

  /* ─── Opciones ─── */

  const agregarOpcion = async (p: ProductoContenido, grupo: string) => {
    const clave = `${p.id}|op|${grupo}`;
    const texto = nuevaOpcion[clave] ?? "";

    /* Misma validación que el servidor, para avisar sin ida y vuelta */
    const v = validarValorOpcion(texto);
    if (!v.ok) return marcar(clave, { tipo: "error", texto: v.error });

    const r = await enviar(clave, {
      productId: p.id,
      accion: "agregar-opcion",
      grupo,
      valor: v.valor,
    });
    if (!r) return;

    /* El grupo se reemplaza con lo que devolvió el servidor, que es la
       fuente de verdad de qué quedó agregado. */
    setProductos((prev) =>
      prev.map((x) =>
        x.id !== p.id
          ? x
          : {
              ...x,
              grupos: x.grupos.map((g) =>
                g.label !== grupo
                  ? g
                  : { ...g, agregados: [...g.agregados, r.valor as string] }
              ),
            }
      )
    );
    setNuevaOpcion((prev) => ({ ...prev, [clave]: "" }));
    const filas = r.filasCreadas as number;
    /* La fila de stock en 0 se crea igual con el stock apagado (deja los
       datos coherentes para cuando se prenda), pero sólo se menciona si el
       stock está prendido: si no, habla de algo que no se ve. */
    okPasajero(
      clave,
      STOCK_ACTIVO && filas > 0
        ? `Agregado · ${filas} ${filas === 1 ? "casillero" : "casilleros"} de stock en 0`
        : "Agregado"
    );
  };

  /* ─── Foto ─── */

  const subirFoto = async (p: ProductoContenido, archivo: File) => {
    const clave = `${p.id}|foto`;
    if (ocupado[clave]) return;

    if (!archivo.type.startsWith("image/")) {
      return marcar(clave, {
        tipo: "error",
        texto: "Ese archivo no es una imagen. Elegí una foto (JPG, PNG o WebP).",
      });
    }
    if (archivo.size > MAX_ORIGINAL_MB * 1024 * 1024) {
      return marcar(clave, {
        tipo: "error",
        texto: `Esa foto pesa ${(archivo.size / 1024 / 1024).toFixed(1)} MB, demasiado incluso para achicarla. Probá con otra.`,
      });
    }

    setOcupado((o) => ({ ...o, [clave]: true }));
    marcar(clave, { tipo: "ok", texto: "Preparando la foto…" });

    try {
      const chico = await achicar(archivo);
      marcar(clave, { tipo: "ok", texto: "Subiendo…" });

      const datos = new FormData();
      datos.append("productId", p.id);
      datos.append("archivo", chico);

      const res = await fetch("/api/admindistribucion/imagen", { method: "POST", body: datos });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.ok) throw new Error(data?.error ?? `HTTP ${res.status}`);

      aplicar(p.id, { imagenOverride: data.imagen as string });
      okPasajero(clave, `Listo · ${Math.round((data.bytes as number) / 1024)} KB`);
    } catch (e) {
      marcar(clave, {
        tipo: "error",
        texto: e instanceof Error ? e.message : "No se pudo subir la foto.",
      });
    } finally {
      setOcupado((o) => ({ ...o, [clave]: false }));
    }
  };

  /* ─── Título ─── */

  const guardarTitulo = async (p: ProductoContenido) => {
    const clave = `${p.id}|titulo`;
    const texto = titulo[p.id] ?? "";

    const v = validarNombre(texto);
    if (!v.ok) return marcar(clave, { tipo: "error", texto: v.error });

    const r = await enviar(clave, { productId: p.id, accion: "fijar-nombre", nombre: v.valor });
    if (!r) return;
    const guardado = r.nombre as string;
    /* Se actualiza también `nombre`, que es el encabezado de la ficha */
    aplicar(p.id, { nombreOverride: guardado, nombre: guardado });
    setTitulo((prev) => ({ ...prev, [p.id]: guardado }));
    okPasajero(clave, "Guardado");
  };

  /* ─── Descripción ─── */

  const guardarDescripcion = async (p: ProductoContenido) => {
    const clave = `${p.id}|desc`;
    const texto = desc[p.id] ?? "";

    /* Misma validación que el servidor, para avisar sin ida y vuelta */
    const v = validarDescripcion(texto);
    if (!v.ok) return marcar(clave, { tipo: "error", texto: v.error });

    const r = await enviar(clave, {
      productId: p.id,
      accion: "fijar-descripcion",
      descripcion: v.valor,
    });
    if (!r) return;
    aplicar(p.id, { descripcionOverride: r.descripcion as string });
    setDesc((prev) => ({ ...prev, [p.id]: r.descripcion as string }));
    okPasajero(clave, "Guardado");
  };

  /* ─── Precio simple ─── */

  const guardarPrecio = async (p: ProductoContenido) => {
    const clave = `${p.id}|precio`;
    const crudo = (precio[p.id] ?? "").trim();

    /* Vacío es "no escribiste nada", no un cero: se avisa con el mismo
       texto que daría el servidor. `Number("")` sería 0 y pasaría como
       precio válido de no filtrarlo acá. */
    const v = validarPrecio(crudo === "" ? null : Number(crudo));
    if (!v.ok) return marcar(clave, { tipo: "error", texto: v.error });

    const r = await enviar(clave, { productId: p.id, accion: "fijar-precio", precio: v.valor });
    if (!r) return;
    const guardado = r.precio as number;
    aplicar(p.id, { precioOverride: guardado });
    setPrecio((prev) => ({ ...prev, [p.id]: String(guardado) }));
    okPasajero(clave, "Guardado");
  };

  /* ─── Precios por cantidad (tramos) ─── */

  const guardarTramos = async (p: ProductoContenido) => {
    const clave = `${p.id}|tramos`;
    const borrador = tramos[p.id] ?? [];

    /* Misma validación que el servidor, para avisar sin ida y vuelta.
       El orden en pantalla no importa: el validador los ordena. */
    const v = validarTramos(
      borrador.map((t) => ({ desde: numeroONulo(t.desde), precio: numeroONulo(t.precio) }))
    );
    if (!v.ok) return marcar(clave, { tipo: "error", texto: v.error });

    const r = await enviar(clave, { productId: p.id, accion: "fijar-tramos", tramos: v.valor });
    if (!r) return;
    const guardados = r.tramos as Tramo[];
    aplicar(p.id, { tramosOverride: guardados });
    /* Se reescribe el borrador con lo guardado: queda ordenado por
       cantidad, que es como lo va a ver el cliente. */
    setTramos((prev) => ({ ...prev, [p.id]: aBorrador(guardados) }));
    okPasajero(clave, guardados.length === 0 ? "Precios por cantidad apagados" : "Guardado");
  };

  /* ─── Volver al código ─── */

  const CLAVE_DE_CAMPO = {
    nombre: "titulo",
    imagen: "foto",
    descripcion: "desc",
    precio: "precio",
    tramos: "tramos",
  } as const;

  const volverAlCodigo = async (
    p: ProductoContenido,
    campo: "nombre" | "imagen" | "descripcion" | "precio" | "tramos"
  ) => {
    const clave = `${p.id}|${CLAVE_DE_CAMPO[campo]}`;
    const r = await enviar(clave, { productId: p.id, accion: "borrar", campo });
    if (!r) return;

    if (campo === "imagen") {
      aplicar(p.id, { imagenOverride: null });
    } else if (campo === "nombre") {
      aplicar(p.id, { nombreOverride: null, nombre: p.nombreCodigo });
      setTitulo((prev) => ({ ...prev, [p.id]: p.nombreCodigo }));
    } else if (campo === "descripcion") {
      aplicar(p.id, { descripcionOverride: null });
      setDesc((prev) => ({ ...prev, [p.id]: p.descripcionCodigo }));
    } else if (campo === "precio") {
      aplicar(p.id, { precioOverride: null });
      setPrecio((prev) => ({
        ...prev,
        [p.id]: p.precioCodigo == null ? "" : String(p.precioCodigo),
      }));
    } else {
      aplicar(p.id, { tramosOverride: null });
      setTramos((prev) => ({ ...prev, [p.id]: aBorrador(p.tramosCodigo ?? []) }));
    }
    okPasajero(clave, "Volvió al valor del código");
  };

  /* ─── Edición de tramos ───
     Acá NO se renumera nada: cada tramo dice explícitamente desde cuántas
     unidades rige, así que quitar uno del medio no corre a los demás. */

  const editarTramo = (id: string, i: number, campo: keyof TramoBorrador, valor: string) =>
    setTramos((prev) => {
      const lista = [...(prev[id] ?? [])];
      lista[i] = { ...lista[i], [campo]: valor };
      return { ...prev, [id]: lista };
    });

  const agregarTramo = (id: string) =>
    setTramos((prev) => ({ ...prev, [id]: [...(prev[id] ?? []), { desde: "", precio: "" }] }));

  const quitarTramo = (id: string, i: number) =>
    setTramos((prev) => ({ ...prev, [id]: (prev[id] ?? []).filter((_, j) => j !== i) }));

  const filtrados = useMemo(() => {
    const q = busqueda.trim().toLowerCase();
    if (!q) return productos;
    return productos.filter(
      (p) => p.nombre.toLowerCase().includes(q) || p.id.toLowerCase().includes(q)
    );
  }, [productos, busqueda]);

  /* Cuenta un producto una sola vez, tenga uno o cinco campos editados.
     Tiene que nombrarlos a TODOS: si falta alguno, un producto editado
     sólo en ese campo no se cuenta y el resumen miente. */
  const editados = useMemo(
    () =>
      productos.filter(
        (p) =>
          p.nombreOverride !== null ||
          p.imagenOverride !== null ||
          p.descripcionOverride !== null ||
          p.precioOverride !== null ||
          p.tramosOverride !== null
      ).length,
    [productos]
  );

  return (
    <div className="mt-8">
      <div className="mb-5 flex flex-wrap items-center gap-3">
        <div className="relative min-w-[220px] flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--mut)]" />
          <input
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
            placeholder="Buscar producto…"
            className="w-full rounded-xl border border-[var(--line)] bg-white/[0.04] py-2.5 pl-9 pr-4 text-sm text-[var(--ink)] outline-none transition focus:border-[var(--gold)]"
          />
        </div>
        <button
          onClick={cargar}
          className="flex items-center gap-2 rounded-xl border border-[var(--line)] px-4 py-2.5 text-sm font-semibold text-[var(--ink)] transition-colors hover:border-[var(--gold)] hover:text-[var(--gold)]"
        >
          <RefreshCw className="h-4 w-4" />
          Recargar
        </button>
      </div>

      {estado === "listo" && (
        <p className="mb-4 text-xs text-[var(--mut)]">
          {productos.length} productos · {editados} con algo editado desde el panel
        </p>
      )}

      {estado === "cargando" && (
        <p className="animate-pulse py-10 text-center text-sm text-[var(--mut)]">
          Cargando contenido…
        </p>
      )}

      {estado === "error" && (
        <div className="rounded-xl border border-red-400/40 bg-red-500/10 p-4 text-sm text-red-300">
          <p className="flex items-center gap-2 font-semibold">
            <AlertCircle className="h-4 w-4" />
            No se pudo cargar el contenido
          </p>
          <p className="mt-1 text-red-300/80">{errorGeneral}</p>
          <p className="mt-2 text-red-300/60">
            El sitio público no se ve afectado: sigue mostrando los valores del código.
          </p>
        </div>
      )}

      {estado === "listo" && filtrados.length === 0 && (
        <p className="py-10 text-center text-sm text-[var(--mut)]">
          Nada coincide con la búsqueda.
        </p>
      )}

      <div className="space-y-5">
        {filtrados.map((p) => {
          const claveFoto = `${p.id}|foto`;
          const claveTitulo = `${p.id}|titulo`;
          const editandoFoto = p.imagenOverride !== null;
          const fotoActual = p.imagenOverride ?? p.imagenCodigo;
          const claveDesc = `${p.id}|desc`;
          const claveTramos = `${p.id}|tramos`;
          const clavePrecio = `${p.id}|precio`;
          const editandoTitulo = p.nombreOverride !== null;
          const editandoDesc = p.descripcionOverride !== null;
          const editandoPrecio = p.precioOverride !== null;
          const editandoTramos = p.tramosOverride !== null;
          const filasTramos = tramos[p.id] ?? [];
          const textoTitulo = titulo[p.id] ?? "";
          const textoDesc = desc[p.id] ?? "";
          const textoPrecio = precio[p.id] ?? "";

          /* Previsualización con separador de miles: el <input type="number">
             no puede mostrarla (un value con puntos no es un número válido
             y el navegador lo descarta), así que va al lado y se actualiza
             mientras se escribe. */
          const precioNum = Number(textoPrecio.trim());
          const precioPreview =
            textoPrecio.trim() !== "" && Number.isFinite(precioNum) && precioNum > 0
              ? pesos(precioNum)
              : null;

          /* Vista previa de la escala, con el precio EFECTIVO de 1 unidad
             (el del input si es válido, si no el guardado). Sólo cuenta las
             filas completas; el aviso marca las que no bajan del precio de
             1, que la web descartaría. */
          const precioBase =
            precioPreview !== null ? precioNum : (p.precioOverride ?? p.precioCodigo ?? null);
          const tramosLeidos = filasTramos
            .map((t) => ({ desde: Number(t.desde), precio: Number(t.precio) }))
            .filter(
              (t) =>
                Number.isInteger(t.desde) && t.desde >= 2 && Number.isInteger(t.precio) && t.precio > 0
            )
            .sort((x, y) => x.desde - y.desde);
          const noBajan =
            precioBase !== null ? tramosLeidos.filter((t) => t.precio >= precioBase) : [];

          return (
            <div
              key={p.id}
              className="rounded-2xl border border-[var(--line)] bg-[rgba(var(--navy-3-rgb),0.4)] p-5"
            >
              <div className="mb-4 flex items-baseline justify-between gap-3">
                <h3 className="text-base font-bold text-white">{p.nombre}</h3>
                <span className="shrink-0 text-[11px] uppercase tracking-wider text-[var(--mut)]">
                  {p.categoria}
                </span>
              </div>

              {/* ─── Foto ─── */}
              <section className="mb-5">
                <div className="mb-2 flex flex-wrap items-center gap-2">
                  <h4 className="flex items-center gap-1.5 text-sm font-bold text-[var(--ink)]">
                    <ImageIcon className="h-4 w-4 text-[var(--gold)]" />
                    Foto principal
                  </h4>
                  <Etiqueta editado={editandoFoto} />
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  {/* Miniatura. Va como <img> y no <Image> a propósito: es
                      el panel, no hace falta optimizarla, y así no depende
                      de que el host esté en remotePatterns. */}
                  <span className="grid h-20 w-20 shrink-0 place-items-center overflow-hidden rounded-xl border border-[var(--line)] bg-white/[0.04]">
                    {fotoActual ? (
                      <img
                        src={fotoActual}
                        alt=""
                        className="h-full w-full object-cover"
                        key={fotoActual}
                      />
                    ) : (
                      <ImageIcon className="h-6 w-6 text-[var(--mut)]" />
                    )}
                  </span>

                  <div className="flex flex-col gap-2">
                    <label
                      className={`flex w-fit cursor-pointer items-center gap-1.5 rounded-lg bg-gradient-to-br from-[var(--blue-l)] to-[var(--blue)] px-3 py-1.5 text-xs font-bold text-[#1c1c1e] transition hover:brightness-110 ${
                        ocupado[claveFoto] ? "pointer-events-none opacity-40" : ""
                      }`}
                    >
                      <Upload className="h-3.5 w-3.5" />
                      {fotoActual ? "Cambiar foto" : "Subir foto"}
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        disabled={!!ocupado[claveFoto]}
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          /* Se limpia el input para que elegir la MISMA
                             foto otra vez vuelva a disparar el evento. */
                          e.target.value = "";
                          if (f) subirFoto(p, f);
                        }}
                      />
                    </label>

                    <p className="text-[11px] leading-relaxed text-[var(--mut)]">
                      Se achica y se convierte sola: no importa el formato ni el peso.
                    </p>
                  </div>

                  {editandoFoto && (
                    <BotonVolver
                      onClick={() => volverAlCodigo(p, "imagen")}
                      disabled={!!ocupado[claveFoto]}
                    />
                  )}
                  <Mensaje aviso={aviso[claveFoto]} />
                </div>

                {/* Las fundas tienen una foto por color: hay que decirlo o
                    parece que la subida no funcionó. */}
                {p.tieneFotosPorOpcion && (
                  <p className="mt-2 rounded-lg border border-[var(--line)] bg-white/[0.04] px-3 py-2 text-[11px] leading-relaxed text-[var(--mut)]">
                    <span className="font-semibold text-[var(--gold)]">Ojo:</span> este producto
                    tiene <span className="font-semibold text-[var(--ink)]">una foto por color</span>
                    . Acá cambiás sólo la principal, que es la que se ve en la grilla. Al elegir un
                    color, el cliente sigue viendo la foto de ese color.
                  </p>
                )}
              </section>

              {/* ─── Título ─── */}
              <section className="mb-5">
                <div className="mb-2 flex flex-wrap items-center gap-2">
                  <h4 className="flex items-center gap-1.5 text-sm font-bold text-[var(--ink)]">
                    <Type className="h-4 w-4 text-[var(--gold)]" />
                    Título
                  </h4>
                  <Etiqueta editado={editandoTitulo} />
                  <span className="ml-auto text-[11px] tabular-nums text-[var(--mut)]">
                    {textoTitulo.trim().length}/{LARGO_MAX_NOMBRE}
                  </span>
                </div>

                <input
                  value={textoTitulo}
                  disabled={!!ocupado[claveTitulo]}
                  onChange={(e) => setTitulo((prev) => ({ ...prev, [p.id]: e.target.value }))}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") guardarTitulo(p);
                  }}
                  className="w-full rounded-xl border border-[var(--line)] bg-white/[0.05] px-3 py-2 text-sm font-semibold text-white outline-none transition focus:border-[var(--gold)] disabled:opacity-50"
                />

                {editandoTitulo && (
                  <p className="mt-1.5 text-[11px] leading-relaxed text-[var(--mut)]">
                    <span className="font-semibold">En el código:</span> {p.nombreCodigo}
                  </p>
                )}

                {/* Aviso sólo en los productos que llevan nombre corto al
                    carrito. Es el caso raro y hay que decirlo, si no parece
                    que el cambio no se aplicó. */}
                {p.cartName && (
                  <p className="mt-2 rounded-lg border border-[var(--line)] bg-white/[0.04] px-3 py-2 text-[11px] leading-relaxed text-[var(--mut)]">
                    <span className="font-semibold text-[var(--gold)]">Ojo:</span> en el carrito y
                    en el pedido de WhatsApp este producto sigue apareciendo como{" "}
                    <span className="font-semibold text-[var(--ink)]">
                      &ldquo;{p.cartName}&rdquo;
                    </span>
                    , que es su nombre corto. El título de acá cambia lo que se ve en la web.
                  </p>
                )}

                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <BotonGuardar
                    onClick={() => guardarTitulo(p)}
                    disabled={!!ocupado[claveTitulo]}
                  />
                  {editandoTitulo && (
                    <BotonVolver
                      onClick={() => volverAlCodigo(p, "nombre")}
                      disabled={!!ocupado[claveTitulo]}
                    />
                  )}
                  <Mensaje aviso={aviso[claveTitulo]} />
                </div>
              </section>

              {/* ─── Descripción ─── */}
              <section className="mb-5">
                <div className="mb-2 flex flex-wrap items-center gap-2">
                  <h4 className="flex items-center gap-1.5 text-sm font-bold text-[var(--ink)]">
                    <FileText className="h-4 w-4 text-[var(--gold)]" />
                    Descripción
                  </h4>
                  <Etiqueta editado={editandoDesc} />
                  <span className="ml-auto text-[11px] tabular-nums text-[var(--mut)]">
                    {textoDesc.trim().length}/{LARGO_MAX_DESCRIPCION}
                  </span>
                </div>

                <textarea
                  value={textoDesc}
                  rows={3}
                  disabled={!!ocupado[claveDesc]}
                  onChange={(e) => setDesc((prev) => ({ ...prev, [p.id]: e.target.value }))}
                  className="w-full resize-y rounded-xl border border-[var(--line)] bg-white/[0.05] px-3 py-2 text-sm leading-relaxed text-white outline-none transition focus:border-[var(--gold)] disabled:opacity-50"
                />

                {editandoDesc && (
                  <p className="mt-1.5 text-[11px] leading-relaxed text-[var(--mut)]">
                    <span className="font-semibold">En el código:</span> {p.descripcionCodigo}
                  </p>
                )}

                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <BotonGuardar
                    onClick={() => guardarDescripcion(p)}
                    disabled={!!ocupado[claveDesc]}
                  />
                  {editandoDesc && (
                    <BotonVolver
                      onClick={() => volverAlCodigo(p, "descripcion")}
                      disabled={!!ocupado[claveDesc]}
                    />
                  )}
                  <Mensaje aviso={aviso[claveDesc]} />
                </div>
              </section>

              {/* ─── Precio ─── */}
              <section className="mb-5">
                <div className="mb-2 flex flex-wrap items-center gap-2">
                  <h4 className="flex items-center gap-1.5 text-sm font-bold text-[var(--ink)]">
                    <DollarSign className="h-4 w-4 text-[var(--gold)]" />
                    Precio
                  </h4>
                  <Etiqueta editado={editandoPrecio} />
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm text-[var(--mut)]">$</span>
                  <input
                    type="number"
                    min={1}
                    step={1}
                    inputMode="numeric"
                    value={textoPrecio}
                    disabled={!!ocupado[clavePrecio]}
                    onChange={(e) => setPrecio((prev) => ({ ...prev, [p.id]: e.target.value }))}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") guardarPrecio(p);
                    }}
                    className="w-40 rounded-xl border border-[var(--line)] bg-white/[0.05] px-3 py-2 text-sm font-bold tabular-nums text-white outline-none transition focus:border-[var(--gold)] disabled:opacity-50"
                  />
                  {precioPreview && (
                    <span className="text-sm font-bold tabular-nums text-[var(--gold)]">
                      {precioPreview}
                    </span>
                  )}
                </div>

                {editandoPrecio && (
                  <p className="mt-1.5 text-[11px] leading-relaxed text-[var(--mut)]">
                    <span className="font-semibold">En el código:</span>{" "}
                    {p.precioCodigo === null ? "sin precio" : pesos(p.precioCodigo)}
                  </p>
                )}

                {/* Los carritos guardan el precio del momento en que se
                    agregó el producto: hay que decirlo o parece un error. */}
                <p className="mt-2 rounded-lg border border-[var(--line)] bg-white/[0.04] px-3 py-2 text-[11px] leading-relaxed text-[var(--mut)]">
                  <span className="font-semibold text-[var(--gold)]">Ojo:</span> el precio nuevo
                  vale para el catálogo desde que lo guardás, pero{" "}
                  <span className="font-semibold text-[var(--ink)]">
                    no cambia los carritos que ya estén abiertos
                  </span>
                  : quien agregó el producto antes lo conserva al precio de ese momento, y así
                  llega su pedido por WhatsApp.
                </p>

                {/* El precio es también el tramo de 1 unidad: cambiarlo
                    corre la referencia de los descuentos de abajo. */}
                {p.admiteTramos && tramosLeidos.length > 0 && (
                  <p className="mt-2 rounded-lg border border-[var(--line)] bg-white/[0.04] px-3 py-2 text-[11px] leading-relaxed text-[var(--mut)]">
                    Este precio es también el de{" "}
                    <span className="font-semibold text-[var(--ink)]">1 unidad</span> en los
                    precios por cantidad de abajo: los descuentos se calculan contra él.
                  </p>
                )}

                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <BotonGuardar
                    onClick={() => guardarPrecio(p)}
                    disabled={!!ocupado[clavePrecio]}
                  />
                  {editandoPrecio && (
                    <BotonVolver
                      onClick={() => volverAlCodigo(p, "precio")}
                      disabled={!!ocupado[clavePrecio]}
                    />
                  )}
                  <Mensaje aviso={aviso[clavePrecio]} />
                </div>
              </section>

              {/* ─── Precios por cantidad ─── */}
              <section className="border-t border-[var(--line)] pt-4">
                <div className="mb-2 flex flex-wrap items-center gap-2">
                  <h4 className="flex items-center gap-1.5 text-sm font-bold text-[var(--ink)]">
                    <Tag className="h-4 w-4 text-[var(--gold)]" />
                    Precios por cantidad
                  </h4>
                  {!p.admiteTramos ? null : editandoTramos && p.tramosOverride?.length === 0 ? (
                    <span className="rounded-md bg-red-500/15 px-1.5 py-0.5 text-[10px] font-bold text-red-400">
                      APAGADOS
                    </span>
                  ) : (
                    <Etiqueta editado={editandoTramos} />
                  )}
                </div>

                {!p.admiteTramos ? (
                  /* ⚠️ Vapers: aviso fijo en vez del editor. El servidor
                     rechaza la acción igual, por si alguien la manda a mano. */
                  <p className="rounded-lg border border-[var(--line)] bg-white/[0.04] px-3 py-2 text-[11px] leading-relaxed text-[var(--mut)]">
                    <span className="font-semibold text-[var(--gold)]">No disponible:</span> los
                    vapers{" "}
                    <span className="font-semibold text-[var(--ink)]">
                      no pueden tener precios por cantidad
                    </span>
                    . Son productos con nicotina y su promoción está regulada, así que se venden
                    siempre al mismo precio por unidad.
                  </p>
                ) : (
                  <>
                    <p className="mb-2 text-[11px] leading-relaxed text-[var(--mut)]">
                      El precio de <span className="font-semibold text-[var(--ink)]">1 unidad</span>{" "}
                      es el de arriba. Cada tramo dice desde cuántas unidades rige y cuánto sale{" "}
                      <span className="font-semibold text-[var(--ink)]">cada una</span>.
                    </p>

                    {filasTramos.length === 0 ? (
                      <p className="mb-2 text-[12px] text-[var(--mut)]">
                        Sin precios por cantidad. Agregá un tramo para crearlos.
                      </p>
                    ) : (
                      <ul className="mb-2 space-y-1.5">
                        {filasTramos.map((t, i) => (
                          <li key={i} className="flex flex-wrap items-center gap-2">
                            <span className="text-[12px] font-semibold text-[var(--mut)]">Desde</span>
                            <input
                              type="number"
                              min={2}
                              step={1}
                              inputMode="numeric"
                              aria-label="Desde cuántas unidades"
                              value={t.desde}
                              disabled={!!ocupado[claveTramos]}
                              onChange={(e) => editarTramo(p.id, i, "desde", e.target.value)}
                              className="w-20 rounded-lg border border-[var(--line)] bg-white/[0.05] px-2.5 py-1.5 text-sm font-bold tabular-nums text-white outline-none transition focus:border-[var(--gold)]"
                            />
                            <span className="text-[12px] font-semibold text-[var(--mut)]">
                              unidades · $
                            </span>
                            <input
                              type="number"
                              min={1}
                              step={1}
                              inputMode="numeric"
                              aria-label="Precio por unidad"
                              value={t.precio}
                              disabled={!!ocupado[claveTramos]}
                              onChange={(e) => editarTramo(p.id, i, "precio", e.target.value)}
                              className="w-32 rounded-lg border border-[var(--line)] bg-white/[0.05] px-2.5 py-1.5 text-sm font-bold tabular-nums text-white outline-none transition focus:border-[var(--gold)]"
                            />
                            <span className="text-[12px] text-[var(--mut)]">c/u</span>
                            <button
                              onClick={() => quitarTramo(p.id, i)}
                              disabled={!!ocupado[claveTramos]}
                              title="Quitar este tramo"
                              aria-label="Quitar este tramo"
                              className="rounded-lg border border-[var(--line)] p-1.5 text-[var(--mut)] transition-colors hover:border-red-400 hover:text-red-400 disabled:opacity-30"
                            >
                              <X className="h-3.5 w-3.5" />
                            </button>
                          </li>
                        ))}
                      </ul>
                    )}

                    {/* Cómo lo va a ver el cliente, con los porcentajes. */}
                    {precioBase !== null && tramosLeidos.length > 0 && (
                      <p className="mb-2 text-[11px] leading-relaxed text-[var(--mut)]">
                        <span className="font-semibold">Así se ve:</span> 1 u. {pesos(precioBase)}
                        {tramosLeidos.map((t) => {
                          const pct = porcentajeDescuento(precioBase, t.precio);
                          return ` · ${t.desde}+ ${pesos(t.precio)}${pct > 0 ? ` (−${pct}%)` : ""}`;
                        })}
                      </p>
                    )}

                    {/* Aviso, no bloqueo: el precio de 1 unidad se guarda
                        aparte, y exigir la relación trabaría los cambios en
                        algún sentido. La web descarta estos tramos sola. */}
                    {noBajan.length > 0 && precioBase !== null && (
                      <p className="mb-2 text-[11px] leading-relaxed text-amber-300/80">
                        {noBajan.length === 1
                          ? `El tramo desde ${noBajan[0].desde} no es más barato`
                          : `Los tramos desde ${noBajan.map((t) => t.desde).join(", ")} no son más baratos`}{" "}
                        que el precio de 1 unidad ({pesos(precioBase)}). La web no{" "}
                        {noBajan.length === 1 ? "lo" : "los"} va a mostrar: nunca se cobra más por
                        llevar más.
                      </p>
                    )}

                    {editandoTramos && (
                      <p className="mb-2 text-[11px] leading-relaxed text-[var(--mut)]">
                        <span className="font-semibold">En el código:</span>{" "}
                        {p.tramosCodigo?.length
                          ? p.tramosCodigo.map((t) => `${t.desde}+ ${pesos(t.precio)}`).join(" · ")
                          : "sin precios por cantidad"}
                      </p>
                    )}

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        onClick={() => agregarTramo(p.id)}
                        disabled={!!ocupado[claveTramos]}
                        className="flex items-center gap-1.5 rounded-lg border border-[var(--line)] px-3 py-1.5 text-xs font-bold text-[var(--ink)] transition-colors hover:border-[var(--gold)] hover:text-[var(--gold)] disabled:opacity-30"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        Agregar tramo
                      </button>
                      <BotonGuardar
                        onClick={() => guardarTramos(p)}
                        disabled={!!ocupado[claveTramos]}
                      />
                      {editandoTramos && (
                        <BotonVolver
                          onClick={() => volverAlCodigo(p, "tramos")}
                          disabled={!!ocupado[claveTramos]}
                        />
                      )}
                      <Mensaje aviso={aviso[claveTramos]} />
                    </div>

                    {filasTramos.length === 0 && (p.tramosCodigo?.length ?? 0) > 0 && (
                      <p className="mt-2 text-[11px] leading-relaxed text-amber-300/80">
                        Si guardás con la lista vacía, los precios por cantidad que define el código
                        quedan apagados en la web.
                      </p>
                    )}

                    <p className="mt-2 rounded-lg border border-[var(--line)] bg-white/[0.04] px-3 py-2 text-[11px] leading-relaxed text-[var(--mut)]">
                      <span className="font-semibold text-[var(--gold)]">Ojo:</span> igual que el
                      precio, los tramos nuevos{" "}
                      <span className="font-semibold text-[var(--ink)]">
                        no cambian los carritos que ya estén abiertos
                      </span>
                      : cada carrito conserva la tabla del momento en que se agregó el producto.
                    </p>
                  </>
                )}
              </section>

              {/* ─── Opciones ─── */}
              {p.grupos.length > 0 && (
                <section className="mt-5 border-t border-[var(--line)] pt-4">
                  {p.grupos.map((g) => {
                    const claveOp = `${p.id}|op|${g.label}`;
                    return (
                      <div key={g.label} className="mb-4 last:mb-0">
                        <h4 className="mb-2 flex items-center gap-1.5 text-sm font-bold text-[var(--ink)]">
                          <ListPlus className="h-4 w-4 text-[var(--gold)]" />
                          {g.label}
                          <span className="font-normal text-[var(--mut)]">
                            · {g.delCodigo.length + g.agregados.length} opciones
                          </span>
                        </h4>

                        <div className="mb-2 flex flex-wrap gap-1.5">
                          {g.delCodigo.map((v) => (
                            <span
                              key={v}
                              className="rounded-md border border-[var(--line)] bg-white/[0.04] px-2 py-1 text-[11px] font-semibold text-[var(--mut)]"
                            >
                              {v}
                            </span>
                          ))}
                          {g.agregados.map((v) => (
                            <span
                              key={v}
                              className="inline-flex items-center gap-1 rounded-md border border-[var(--gold)]/40 bg-[rgba(184,179,171,0.14)] px-2 py-1 text-[11px] font-semibold text-[var(--ink)]"
                            >
                              {v}
                              <span className="text-[9px] font-bold uppercase tracking-wide text-[var(--gold)]">
                                nuevo
                              </span>
                            </span>
                          ))}
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          <input
                            value={nuevaOpcion[claveOp] ?? ""}
                            placeholder={`Agregar ${g.label.toLowerCase()}…`}
                            disabled={!!ocupado[claveOp]}
                            onChange={(e) =>
                              setNuevaOpcion((prev) => ({ ...prev, [claveOp]: e.target.value }))
                            }
                            onKeyDown={(e) => {
                              if (e.key === "Enter") agregarOpcion(p, g.label);
                            }}
                            className="w-44 rounded-lg border border-[var(--line)] bg-white/[0.05] px-2.5 py-1.5 text-sm text-white outline-none transition placeholder:text-[var(--mut)]/70 focus:border-[var(--gold)] disabled:opacity-50"
                          />
                          <button
                            onClick={() => agregarOpcion(p, g.label)}
                            disabled={!!ocupado[claveOp]}
                            className="flex items-center gap-1.5 rounded-lg border border-[var(--line)] px-3 py-1.5 text-xs font-bold text-[var(--ink)] transition-colors hover:border-[var(--gold)] hover:text-[var(--gold)] disabled:opacity-30"
                          >
                            <Plus className="h-3.5 w-3.5" />
                            Agregar
                          </button>
                          <Mensaje aviso={aviso[claveOp]} />
                        </div>
                      </div>
                    );
                  })}

                  {STOCK_ACTIVO ? (
                    <p className="rounded-lg border border-[var(--line)] bg-white/[0.04] px-3 py-2 text-[11px] leading-relaxed text-[var(--mut)]">
                      Las opciones <span className="font-semibold text-[var(--ink)]">no se pueden
                      borrar</span>, para no perder el stock que ya cargaste ni romper pedidos en
                      curso. Cada opción nueva arranca <span className="font-semibold text-[var(--ink)]">
                      en 0</span>: cargale la cantidad en <span className="font-semibold text-[var(--gold)]">
                      Stock</span>, más arriba.
                    </p>
                  ) : (
                    <p className="rounded-lg border border-[var(--line)] bg-white/[0.04] px-3 py-2 text-[11px] leading-relaxed text-[var(--mut)]">
                      Las opciones <span className="font-semibold text-[var(--ink)]">no se pueden
                      borrar</span>, para no romper pedidos en curso.
                    </p>
                  )}
                </section>
              )}

              {p.actualizado && (
                <p className="mt-3 text-[10px] text-[var(--mut)]/70">
                  Última edición: {new Date(p.actualizado).toLocaleString("es-AR")}
                  {p.por ? ` · ${p.por}` : ""}
                </p>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

/* ─── Piezas chicas ─── */

function Etiqueta({ editado }: { editado: boolean }) {
  return editado ? (
    <span className="rounded-md bg-[rgba(184,179,171,0.18)] px-1.5 py-0.5 text-[10px] font-bold text-[var(--gold)]">
      EDITADO
    </span>
  ) : (
    <span className="rounded-md bg-white/10 px-1.5 py-0.5 text-[10px] font-bold text-[var(--mut)]">
      DEL CÓDIGO
    </span>
  );
}

function BotonGuardar({ onClick, disabled }: { onClick: () => void; disabled: boolean }) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      className="flex items-center gap-1.5 rounded-lg bg-gradient-to-br from-[var(--blue-l)] to-[var(--blue)] px-3 py-1.5 text-xs font-bold text-[#1c1c1e] transition hover:brightness-110 disabled:opacity-40"
    >
      <Save className="h-3.5 w-3.5" />
      Guardar
    </button>
  );
}

function BotonVolver({ onClick, disabled }: { onClick: () => void; disabled: boolean }) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      title="Borra lo editado y vuelve al valor de products.ts"
      className="flex items-center gap-1.5 rounded-lg border border-[var(--line)] px-3 py-1.5 text-xs font-bold text-[var(--ink)] transition-colors hover:border-[var(--gold)] hover:text-[var(--gold)] disabled:opacity-30"
    >
      <Undo2 className="h-3.5 w-3.5" />
      Volver al código
    </button>
  );
}

function Mensaje({ aviso }: { aviso: Aviso | undefined }) {
  if (!aviso) return null;
  return (
    <span
      className={`flex items-center gap-1 text-[11px] font-semibold ${
        aviso.tipo === "ok" ? "text-green-400" : "text-red-400"
      }`}
    >
      {aviso.tipo === "ok" ? (
        <Check className="h-3.5 w-3.5" />
      ) : (
        <AlertCircle className="h-3.5 w-3.5" />
      )}
      {aviso.texto}
    </span>
  );
}
