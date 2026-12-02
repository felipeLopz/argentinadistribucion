import { Cpu, Zap } from "lucide-react";
import type { ReactNode } from "react";

/* ═══════════════════════════════════════════════
   ICONOS Y TÍTULOS POR CATEGORÍA (compartidos)
   Las claves tienen que coincidir con el campo `category` de products.ts.
   ═══════════════════════════════════════════════ */
export const categoryIcons: Record<string, ReactNode> = {
  tecnologia: <Cpu className="h-6 w-6" />,
  vapers: <Zap className="h-6 w-6" />,
};

export const categoryTitles: Record<string, string> = {
  tecnologia: "Tecnología",
  vapers: "Vapers",
};
