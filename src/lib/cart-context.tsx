"use client";

import {
  createContext,
  useContext,
  useState,
  useCallback,
  useEffect,
  type ReactNode,
} from "react";
import { conPrecioDeEscala, type EscalaPrecios } from "./tramos";

export interface CartItem {
  productId: string;
  name: string;
  image: string;
  /* Precio POR UNIDAD. Sin `escala` queda fijo desde que se agregó. Con
     `escala`, se recalcula cada vez que cambia la cantidad. */
  price: number;
  /* Variante elegida ya formateada y auto-descriptiva
     (ej. "Talle L", "Negro Mate - iPhone 13", o "" si no tiene opciones).
     Junto con productId forma la identidad del ítem en el carrito. */
  variante: string;
  cantidad: number;
  /* ─── Precios por tramos de cantidad (opcional) ───
     La tabla completa de precios por unidad, con el tramo de 1 incluido,
     CONGELADA al agregar el producto (igual que el precio: un cambio en el
     catálogo no toca los carritos ya abiertos). La arma `escalaDe()` de
     tramos.ts, que ya excluye a los vapers.

     ⚠️ Es ADITIVO: un ítem sin `escala` se comporta exactamente como antes
     de que existiera este campo, y los carritos ya guardados no lo tienen.
     Lo único que hace el carrito con esto es `conPrecioDeEscala()`. */
  escala?: EscalaPrecios;
}

interface CartContextType {
  items: CartItem[];
  totalItems: number;
  totalPrice: number;
  addItem: (item: Omit<CartItem, "cantidad"> & { cantidad?: number }) => void;
  removeItem: (productId: string, variante: string) => void;
  updateQuantity: (productId: string, variante: string, cantidad: number) => void;
  clearCart: () => void;
  justAdded: string | null;
}

const CartContext = createContext<CartContextType | null>(null);

const STORAGE_KEY = "argentina-distributor-cart";

function loadFromStorage(): CartItem[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    /* Migración suave: carritos guardados por el sistema viejo usaban `talle`.
       Los normalizamos al nuevo campo `variante` sin perder el ítem. */
    return parsed.map((i) => {
      if (i && typeof i === "object" && i.variante === undefined) {
        const { talle, ...rest } = i as Record<string, unknown>;
        return { ...rest, variante: typeof talle === "string" ? talle : "" } as CartItem;
      }
      return i as CartItem;
    });
  } catch {
    return [];
  }
}

function saveToStorage(items: CartItem[]) {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
  } catch {
    /* storage full o privado — no hace nada */
  }
}

export function CartProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<CartItem[]>([]);
  const [justAdded, setJustAdded] = useState<string | null>(null);
  const [hydrated, setHydrated] = useState(false);

  /* ─── Cargar desde localStorage al montar ─── */
  useEffect(() => {
    const stored = loadFromStorage();
    if (stored.length > 0) setItems(stored);
    setHydrated(true);
  }, []);

  /* ─── Guardar en localStorage cada vez que cambia items ─── */
  useEffect(() => {
    if (!hydrated) return;           // no guardar hasta que se haya hidratado
    saveToStorage(items);
  }, [items, hydrated]);

  /* ─── Limpiar mensaje "justAdded" después de 2s ─── */
  useEffect(() => {
    if (!justAdded) return;
    const t = setTimeout(() => setJustAdded(null), 2000);
    return () => clearTimeout(t);
  }, [justAdded]);

  const totalItems = items.reduce((s, i) => s + i.cantidad, 0);
  const totalPrice = items.reduce((s, i) => s + i.price * i.cantidad, 0);

  const addItem = useCallback(
    (newItem: Omit<CartItem, "cantidad"> & { cantidad?: number }) => {
      const qty = newItem.cantidad ?? 1;
      setItems((prev) => {
        const idx = prev.findIndex(
          (i) => i.productId === newItem.productId && i.variante === newItem.variante
        );
        if (idx >= 0) {
          const copy = [...prev];
          const actual = copy[idx];
          const sumado = { ...actual, cantidad: actual.cantidad + qty };
          /* Con tramos, sumar unidades puede cambiar de tramo: 2 + 1 = 3
             tiene que pasar a costar lo del tramo de 3. Manda la escala que
             el ítem ya tenía (congelada al agregarlo por primera vez); si
             no tenía, se adopta la que trae el agregado nuevo. */
          const escala = actual.escala ?? newItem.escala;
          copy[idx] = conPrecioDeEscala(escala ? { ...sumado, escala } : sumado);
          return copy;
        }
        return [...prev, conPrecioDeEscala({ ...newItem, cantidad: qty })];
      });
      setJustAdded(newItem.name);
    },
    []
  );

  const removeItem = useCallback((productId: string, variante: string) => {
    setItems((prev) =>
      prev.filter((i) => !(i.productId === productId && i.variante === variante))
    );
  }, []);

  const updateQuantity = useCallback(
    (productId: string, variante: string, cantidad: number) => {
      if (cantidad <= 0) {
        removeItem(productId, variante);
        return;
      }
      setItems((prev) =>
        prev.map((i) =>
          i.productId === productId && i.variante === variante
            ? conPrecioDeEscala({ ...i, cantidad })
            : i
        )
      );
    },
    [removeItem]
  );

  const clearCart = useCallback(() => {
    setItems([]);
    if (typeof window !== "undefined") {
      try { localStorage.removeItem(STORAGE_KEY); } catch { /* ignore */ }
    }
  }, []);

  return (
    <CartContext.Provider
      value={{ items, totalItems, totalPrice, addItem, removeItem, updateQuantity, clearCart, justAdded }}
    >
      {children}
    </CartContext.Provider>
  );
}

export function useCart() {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error("useCart debe usarse dentro de <CartProvider>");
  return ctx;
}