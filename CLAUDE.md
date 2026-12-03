# CLAUDE.md — Estado del proyecto (Distribuidor Argentino KOI)

> Archivo de memoria entre sesiones. Leelo al retomar el proyecto para saber
> todo lo necesario sin re-explicar. **Actualizalo al terminar cada sesión con
> cambios relevantes** (ver sección 11).

---

## 0. ⚠️ Antes de tocar nada: NO editar archivos con PowerShell

**Nunca** uses `Get-Content` / `Set-Content` para modificar archivos del repo.
En Windows PowerShell 5.1, `Get-Content` **lee como ANSI**, así que un archivo
UTF-8 con acentos se corrompe, y `Set-Content -Encoding utf8` lo vuelve a
escribir **doble-encodeado** (`ó` → `Ã³`, `…` → `â€¦`).

Ya pasó una vez: rompió `ProductCard.tsx` y llegó a producción con
**"Verificando stockâ€¦"**, **"Promo por cantidad Â· hasta 4"** y
**"PrÃ³ximamente"** a la vista de los clientes.

- Para **editar**: usá las herramientas de edición de archivos (Edit / Write).
- Para **borrar**: `Remove-Item` es seguro (no reescribe contenido).
- Si sospechás que pasó, escaneá el repo buscando `Ã` seguido de otro carácter,
  `â€`, o el carácter de reemplazo U+FFFD.

---

## 1. Qué es el proyecto

Tienda web **"Distribuidor Argentino KOI"**: venta de **tecnología y vapers**
(parlantes, auriculares, cargadores, intercomunicadores para casco, etc.).

> El rubro intermedio fue "vapers, termos Stanley y accesorios Apple"; en
> diciembre de 2026 se reemplazó el catálogo completo (ver sección 7). Termos,
> Promos y Accesorios Apple ya no existen como categorías.

> Historia: el sitio nació como tienda de figuritas del Mundial ("Argentina
> Distributor") y se le hizo un rebrand completo de rubro en 3 fases. No queda
> nada del rubro viejo. Si ves referencias a figuritas, álbumes o indumentaria en
> algún lado, es un resto y hay que sacarlo.

- **Modelo de venta**: la venta **NO se procesa en la web**. El usuario arma un
  carrito y al finalizar se genera un **link de WhatsApp con el pedido** (productos,
  cantidades, total y datos del cliente) para cerrar la venta por chat.
- **Modelo de negocio (importante para decisiones)**: la página se **vende una sola
  vez** a un cliente; las actualizaciones posteriores de productos son un **servicio
  aparte que se cobra**. Por eso **NO se quiere un CMS ni autogestión**: el catálogo
  se edita **a mano en el código** (`src/lib/products.ts`).

## 2. Stack y estructura

**Stack** (ver `package.json`): Next.js `^16` (App Router) · React `^19` ·
Tailwind CSS `^4` (via `@tailwindcss/postcss`) · framer-motion `^12` ·
lucide-react (iconos) · tipografías con `next/font` (Archivo) · TypeScript `^5`.

**Base de datos**: **Neon Postgres** (`@neondatabase/serverless`), conectada desde
Vercel. **Guarda SOLO el stock** — el catálogo (nombres, precios, imágenes,
opciones) sigue viviendo a mano en `products.ts`. Auth del panel con `bcryptjs`
(hash de contraseña) + `jose` (JWT de sesión).

**Mapa de archivos clave**

| Ruta | Para qué sirve |
|---|---|
| `src/lib/products.ts` | **Catálogo** (array `products` + interface `Product`), `Categoria`, `categoriasDe()`, **`imagenDeOpciones()`** (la foto según la variante elegida, ver sección 3), `CATEGORIAS` (chips), `navSections` (anclas del navbar), `contactConfig` (el **único WhatsApp**, el Instagram y la ubicación; ver sección 9), **`linkWhatsApp()`**, `storeName`. **Se edita a mano.** Campos opcionales del producto: `image` (la PRINCIPAL; si falta, va el placeholder), **`imagenesPorOpcion`** (una foto por valor de opción), `categoriasExtra` (multi-categoría), **`tramos`** (precios por cantidad, ver sección 6), `cartName`, `sinStock`, `badges`, `precioAnterior`. |
| `src/lib/tramos.ts` | **Lógica pura de los precios por cantidad**: `Tramo`, `EscalaPrecios`, `normalizarEscala`, `escalaDe` (acá vive la regla de los vapers), `precioDeEscala`, `proximoTramo`, `ahorroPorUnidadDeEscala`, `porcentajeDescuento` y **`conPrecioDeEscala`** (lo único que el carrito sabe de tramos). Sin React ni base. Ver sección 6. |
| `src/lib/promos.ts` | **Lógica pura de badges y ofertas**: `resolverPromo()`, la cadena de prioridad, el cálculo del ahorro, `UMBRAL_URGENCIA` y `admitePromocion()` (la regla que excluye a los vapers). Ver sección 6. |
| `src/hooks/use-promocion.ts` | **De dónde salen** los datos promocionales. Hoy, del catálogo. **Es la única costura a cambiar** para editarlos desde el panel. |
| `src/lib/filtros.ts` | **Lógica pura de los filtros**, sin React ni base: `Filtros`, `FILTROS_VACIOS`, `ORDENES`, `aplicarFiltros`, `coincideBusqueda`, `hayFiltrosActivos`, `rangoDePrecios`, `diagnosticarVacio`, la **agrupación por categoría** (`correspondeAgrupar` / `agruparPorCategoria`), el ida y vuelta con la URL (`serializarFiltros` / `parsearFiltros`) y el **interruptor `CATEGORIAS_PROXIMAMENTE`** (ver sección 5). **Es el punto de extensión para filtros nuevos.** |
| `src/lib/filtros-context.tsx` | Estado de los filtros (reducer + contexto) y **sincronización con la URL** (History API). Mismo patrón que `CartProvider`/`StockProvider`. |
| `src/lib/cart-context.tsx` | Lógica del **carrito**: React Context + localStorage (clave `argentina-distributor-cart`). `addItem/removeItem/updateQuantity/clearCart` + totales. |
| `src/lib/utils.ts` | Helper `cn()` (clases). |
| `src/app/layout.tsx` | Layout raíz: fuentes, metadata SEO, favicon (🐟), `CartProvider`, `StockProvider`, `Toaster`. |
| `src/app/page.tsx` | **Home**: `FiltrosProvider` + Navbar / Hero / **Catalogo** / Contacto / Footer. El carrito y el modal son estado local. |
| `src/app/carrito/page.tsx` | **Checkout**: formulario con **tres opciones de entrega** (Retirar / Envío local / Otra provincia por Andreani) + `window.open(wa.me?text=...)` + pantalla "pedido enviado". El mensaje y la validación NO viven acá: están en `pedido.ts`. |
| `src/lib/pedido.ts` | **Lógica pura del pedido**: `armarMensajePedido` (el texto de WhatsApp), `validarPedido` (con los mensajes de error), `PROVINCIAS`, `ORDEN_CAMPOS` y la normalización de DNI y código postal. Sin React ni navegador. Ver sección 9. |
| `src/app/globals.css` | Tailwind + **tokens del theme** + utilidades (`.font-archivo`, `.text-gold-gradient`, `.hero-glow`, etc.). |
| `src/components/home/` | Componentes de la landing (ver abajo). |
| `src/components/ui/` | Solo `toast.tsx` + `toaster.tsx` (montado en layout, hoy no se dispara). |
| `src/hooks/use-toast.ts` | Hook del toast. |
| `src/hooks/use-dialogo-accesible.ts` | Foco, Escape y focus trap de los diálogos. Lo comparten `ProductModal` y `CartPanel`. |
| `public/images/` | Imágenes de productos referenciadas por `products.ts`. |
| `src/lib/stock-config.ts` | **El interruptor `STOCK_ACTIVO`** (hoy `false`: stock APAGADO, ver sección 7) y **`controlaStock()`**, que es lo que preguntan los componentes públicos. Además, la granularidad del stock (`STOCK_GROUPS`), derivación de claves y `llevaStock` (qué productos NO llevan stock; lo sigue usando el servidor). Puro: lo usan el navegador, la web pública y el panel. |
| `src/lib/db.ts` | Cliente de Neon. **Solo servidor**, conexión perezosa. |
| `src/lib/stock.ts` | Lectura/escritura del stock en la base. **Solo servidor**. |
| `src/lib/stock-context.tsx` | `StockProvider`: la web pública lee `/api/stock` desde el navegador. |
| `src/lib/contenido.ts` | **Lógica pura del contenido editable**: precedencia (override de la base > `products.ts`) y las validaciones (`validarNombre`, `validarImagen`, `validarDescripcion`, **`validarPrecio`**, **`validarTramos`**, `validarValorOpcion`). Sin React ni base. ⚠️ **FALLA ABIERTO**, al revés que el stock. Ver sección 6. |
| `src/lib/contenido-db.ts` | Tabla `contenido_overrides` y sus lecturas/escrituras. **Solo servidor**. |
| `src/lib/contenido-context.tsx` | `ContenidoProvider`: expone el **catálogo efectivo** (`productos`) ya resuelto. Lo consumen `filtros-context` y `page.tsx`. |
| `src/lib/auth-session.ts` | JWT + cookie. **Compatible con Edge** (sin bcrypt): lo usa el middleware. |
| `src/lib/auth.ts` | Parseo de `ADMIN_USERS`, bcrypt, `requerirSesion()`. Runtime Node. |
| `src/lib/rate-limit.ts` | Límite de intentos de login **contra la base** (tabla `login_attempts`). |
| `src/lib/site.ts` | **URL de producción del sitio** (`SITE_URL`). Única fuente de verdad: la usan `metadataBase` y el sitemap. |
| `src/middleware.ts` | Primera barrera del panel (matcher acotado a `/admindistribucion` y `/api/admindistribucion`). ⚠️ Next 16 avisa que esta convención está **deprecada a favor de `proxy`**: hoy funciona igual y es sólo un warning — ver Pendientes en la sección 7. |
| `src/app/api/stock/route.ts` | **Endpoint público, SOLO LECTURA** del stock. |
| `src/app/api/contenido/route.ts` | **Endpoint público, SOLO LECTURA** de los overrides de contenido. |
| `src/app/api/stock/seed/route.ts` | Carga inicial/sincronización, protegida por `SEED_TOKEN`. Idempotente. |
| `src/app/api/admindistribucion/` | Rutas privadas: `login`, `logout`, `stock`, `contenido` e `imagen` (subida de fotos al Blob). |
| `src/app/admindistribucion/` | **Panel privado**: `login/page.tsx`, `page.tsx`, `PanelStock.tsx`, `PanelContenido.tsx`, `BotonSalir.tsx`. |
| `src/app/admindistribucion/layout.tsx` | Layout del panel: aplica el theme Grafito y el **`noindex`** (`robots: index false`). A propósito **NO** hay un `robots.txt` con `Disallow`: eso le anunciaría la ruta a cualquiera que lo lea. |
| `scripts/hash-password.mjs` | Genera el hash bcrypt de una contraseña (entrada oculta). |
| `src/app/opengraph-image.tsx` | Genera la **imagen de la tarjeta al compartir** (PNG 1200x630) con el theme del sitio. |
| `src/app/twitter-image.tsx` | Reexporta la de arriba para Twitter/X. |
| `src/app/sitemap.ts` | Genera `/sitemap.xml`. **Sólo la home**. |

**`src/components/home/`**

| Componente | Para qué sirve |
|---|---|
| `Navbar` | Logo, buscador (lee del contexto de filtros), links **Inicio** y **Contacto**, y el carrito. **Sin categorías**, a propósito. |
| `Hero` | Título "KOI tu tienda de confianza", pill del rubro, CTA a `#catalogo`. |
| `Catalogo` | **Sección única del catálogo**: barra de filtros + grilla (agrupada o plana) + estado vacío. Acá vive el arreglo del "tirón" y del salto en mobile (ver sección 4). |
| `BarraFiltros` | Chips de categoría, rango de precio, orden y contador. **Sticky** abajo del navbar. En mobile, precio y orden se pliegan detrás de "Filtros". |
| `CatalogoVacio` | **Único** estado vacío: se diagnostica solo (texto / precio / categoría / combinación) y ofrece un atajo puntual + "Limpiar filtros". |
| `EncabezadoGrupo` | Título de cada bloque de categoría en "Ver todo" (ícono + nombre + contador + hairline). Reusa el encabezado de sección que tenía el catálogo antes de los filtros. |
| `ProductCard` | Tarjeta. Clickeable, abre el modal. Cuelga el badge sobre la foto. |
| `CardPrecio` | Bloque de **precio + disponibilidad**: precio anterior tachado, ahorro, y el renglón "Quedan N" / "¡Últimas N unidades!". |
| `BadgeProducto` | La **pastilla de promoción**, sin posicionamiento: la ubica quien la usa (la card, absoluta sobre la foto; el modal, en flujo al lado de la categoría). |
| `SinFoto` | **Placeholder** de los productos sin imagen. 3 tamaños (`sm`/`md`/`lg`) para carrito, card y modal. |
| `ProductModal` | Vista rápida: opciones, stock, cantidad, tabla de precios por cantidad. |
| `CartPanel` | Panel lateral del carrito. |
| `ContactSection`, `Footer`, `ScrollToTop`, `categories` | Contacto (3 tarjetas: WhatsApp, Instagram y Envíos), pie (con links de categoría que activan el chip), botón "volver arriba", e iconos/títulos por categoría. |

**Eliminados** (no reintroducir): `ProductGrid.tsx` (una sección por categoría) y
`SearchEmptyState.tsx` (estado vacío sólo de búsqueda). Los reemplazan `Catalogo`
y `CatalogoVacio`. También `ElegirWhatsApp.tsx`, el selector de vendedor: se fue
al quedar un solo número (ver sección 9).

## 3. Diseño

- **Theme "Grafito"**: gris cálido monocromo, aplicado a todo el sitio **y al panel
  de admin**. Es el tercer theme: nació como "Estadio Nocturno", pasó por "Violeta
  Profundo" y hoy es Grafito. El camino está recorrido — el mapeo de abajo sirve de
  guía si algún día hay un cuarto.
- **Tokens de color**: en `src/app/globals.css`, bloque `:root`.
  - **Fondos**: `--navy #1c1c1e` (base), `--navy-2 #242427` (superficie),
    `--navy-3 #2c2c30` (superficie más clara: cards, ítems del carrito, bloques del
    panel). `--navy-3` va **además** como `--navy-3-rgb: 44, 44, 48`, porque los
    fondos translúcidos necesitan su propio alpha y `rgba()` no acepta un hex: se
    escriben `rgba(var(--navy-3-rgb), 0.5)`. Las dos formas apuntan al mismo color.
  - **Acciones** (botones, pill de precio, chip activo): `--blue #b8b3ab`,
    `--blue-l #c4bfb7`. El degradé va `--blue-l` → `--blue`.
  - **Realces** (subrayado del navbar, título del hero, íconos, bordes):
    `--gold #b8b3ab`, `--gold-l #d6d2cb`.
  - **Texto y bordes**: `--ink #eceae7`, `--mut #a09b93`,
    `--line rgba(184,179,171,.16)`.
  ⚠️ **Los nombres de los tokens quedaron del theme original a propósito** (`--navy`,
  `--blue`, `--gold`): renombrarlos obligaba a tocar **406 usos**. Lo que cambia es el
  valor, no el nombre. Lo mismo con `.text-gold-gradient`, que hoy es gris → gris claro.

- **Las dos familias de acento, en una paleta sin tonos.** Antes se separaban por
  color (lila vs violeta). En Grafito no hay tono que gastar, así que la jerarquía
  sale de la **forma** —pastilla rellena vs texto suelto vs borde— más un escalón de
  luminosidad. `--gold` se usa sobre todo en **primer plano** (37 veces como texto,
  23 como borde) y `--blue` sobre todo como **relleno** (50 veces). No las unifiques
  en un solo valor: el escalón es lo que sostiene la jerarquía.

### ⚠️ El acento es CLARO: el texto encima va OSCURO

Sobre cualquier relleno de acento el texto va **`#1c1c1e`**, nunca blanco.

| Combinación | Ratio | |
|---|---|---|
| `--ink` sobre el fondo base | **14.17:1** | AAA |
| `--ink` sobre superficies 2 y 3 | 12.89 / 11.58 | AAA |
| `--mut` sobre las tres superficies | 6.16 / 5.61 / **5.04** | AA |
| **`#1c1c1e` sobre el acento** | **8.16:1** | AAA ✅ |
| blanco sobre el acento | **2.08:1** | ❌ **FALLA** |
| **`#1c1c1e` sobre el cian de promos** | **7.18:1** | AAA ✅ |
| blanco sobre el cian | **2.37:1** | ❌ **FALLA** |

Medidos en el navegador sobre la página real, no calculados a mano.

> **Nota histórica**: la versión anterior de este archivo decía que el blanco sobre
> el lila daba **1.76:1**. El valor real era **2.72:1** (el 1.76 se parece al del
> `--gold-l`). La conclusión no cambiaba —el blanco fallaba igual— pero el número
> estaba mal.

⚠️ **Fueron 25 lugares, no 18.** Al migrar hubo que invertir a texto oscuro 25
puntos, y **un grep simple no los encuentra a todos**, porque:
  - en 7 casos el relleno está en el contenedor y el `text-white` en el **ícono hijo**
    (`<Fish>`, `<ShoppingCart>`, `<Lock>`), a veces a 5 líneas de distancia;
  - 1 caso usa un **relleno sólido** (el contador del carrito, con `bg-` y el token
    directo) y no un degradé, así que un grep que busque los degradés por su prefijo
    `from-` no lo encuentra.
  De los **77 `text-white`** del repo sólo esos 25 estaban sobre acento; los otros 52
  van sobre fondo oscuro y **tienen que quedar blancos** (ojo con el `<h1>` del login
  y el nombre de la tienda en el footer: están *al lado* de un contenedor de acento
  pero no encima). La forma confiable de chequearlo es **medir el contraste en el
  navegador** recorriendo el DOM, no leer el código.

### ⚠️ El cian `--promo` es SÓLO para promociones

`--promo #3fb8c4` con `--promo-ink #1c1c1e` es el **único color** de toda la paleta,
y se usa en **cuatro lugares y nada más**: los badges, el precio anterior tachado, el
ahorro y el renglón "¡Últimas N unidades!".

**No lo extiendas al resto de la interfaz.** Su fuerza viene de ser escaso: si el
cian aparece en botones y títulos, los badges dejan de destacar, que es exactamente
lo que se quiere evitar. Para cualquier otro acento está la gama gris.

Los **tres tonos de badge comparten el mismo cian** y se distinguen por **ícono y
texto**, no por color — si cada uno tuviera el suyo, el cian dejaría de leerse como
"esto es una promo".

- **Sombras y glows**: las sombras de profundidad van en **negro** (`rgba(0,0,0,…)`),
  porque un halo gris sobre fondo gris se ve como una mancha.
  ⚠️ **Dos excepciones, las dos a propósito**:
  - **`.hero-glow` va en gris tenue, NO en negro.** No es un halo alrededor de un
    elemento: es la **luz de fondo** que levanta la parte de arriba del hero. En negro
    lo oscurecería en vez de iluminarlo. Lo que evita la mancha ahí es la opacidad
    baja (el violeta llegaba a 0.55; en gris va a 0.10).
  - **Los indicadores de foco van en gris, NO en negro.** Un anillo negro sobre fondo
    oscuro es invisible, y quien navega con teclado pierde el rastro del foco. Se
    distinguen por la forma: `0_0_0_Npx` es un anillo de foco, `0_Ypx_Bpx` es
    profundidad.
- **Colores que NO siguen la paleta** (a propósito): verde de WhatsApp
  (`#25a35a` / `#37c46f`), rosa de Instagram (`#e46bb0`) y el rojo de error/agotado.
- **Tipografía**: **Archivo** (Google Fonts vía `next/font`, variable
  `--font-archivo`); se aplica con la clase `.font-archivo`.
- **Marca**: ícono **pez koi** (`Fish` de lucide) en navbar, footer y checkout;
  favicon 🐟. Es neutro respecto de los productos, que van a seguir cambiando.
- **Reglas de las cards** (`ProductCard.tsx`):
  - Son **clickeables y abren el modal**. **No** tienen botón "Agregar" ni badge de
    categoría. El **precio** va en una **pill de acento centrada**, con texto oscuro
    encima (`PRICE_PILL`, en `CardPrecio.tsx`).
  - **Sin foto**: se renderiza `SinFoto` en el mismo hueco, así el layout no cambia.
  - **Badge de promoción**: arriba a la izquierda de la foto, uno solo (ver sección 6).
  - **Precios por cantidad** (`tramos`): la pill **sigue con el precio de 1 unidad**
    y abajo va el renglón gris **"Por cantidad: desde $X c/u"** (el tramo más
    barato). La tabla completa está en el modal (ver sección 6). Agotado lo apaga.

### Imagen por variante: una foto por cada valor de opción

⚠️ **Hoy no lo usa ningún producto**: lo estrenaron las fundas por color, que se
fueron con el reemplazo del catálogo. El mecanismo queda entero.

Un producto puede cambiar de foto según la opción elegida (una funda por color). Lo
resuelve el campo opcional `imagenesPorOpcion` de `Product`, indexado por **label del
grupo** y después por **valor**: `{ "Color": { "Fucsia": "/images/funda-fucsia.webp" } }`.

Quien lo lee es la función pura **`imagenDeOpciones(product, opciones)`**
(`products.ts`), y **falla siempre hacia la foto principal**: si el producto no
declara el campo, si todavía no se eligió nada, o si ese valor puntual no tiene foto
propia, devuelve `product.image`. **Nunca deja una imagen rota.**

- **`image` sigue siendo la principal**: es la que muestra la card en la grilla, antes
  de que el visitante elija nada. En las fundas era **la NEGRA** de cada modelo.
- **Es aditivo**: los productos con una sola foto no declaran el campo y no cambiaron.
- **Dónde se muestra cada una** — de los cuatro lugares, sólo el modal necesitó tocarse:

  | Dónde | Qué foto | ¿Se tocó? |
  |---|---|---|
  | Card de la grilla | la principal | no, sigue leyendo `product.image` |
  | Modal | la del color elegido | **sí**, usa `imagenDeOpciones` |
  | Panel del carrito | la del color elegido | no, lee el ítem guardado |
  | `/carrito` | la del color elegido | no, ídem |

- ⚠️ **La foto del color elegido se resuelve en `ProductModal`, ANTES de llamar a
  `addItem`.** El carrito sigue guardando un `image: string` y sin saber que existen
  fotos por variante: no hubo que tocar `cart-context.tsx`. Si algún día parece que
  hay que tocarlo para esto, es señal de que algo se está resolviendo en el lugar
  equivocado.

### ⚠️ Fotos verticales: se rellenan, NO se recortan

Las fotos del cliente suelen venir **verticales** (9:16, sacadas con el celular) y
las cards son **cuadradas con `object-cover`**: un recorte al centro le corta el
producto arriba y abajo. Pasó con las fundas, que ocupaban ~1200-1400px de alto
sobre 900 de ancho.

Se procesan a **800×800 WebP** metiendo la foto **entera** (`fit: inside`) y
rellenando los costados con **la misma foto ampliada y desenfocada**. El relleno
queda con el color y la textura de esa foto, así que no se lee como una banda
pegada, y es **imposible que corte el producto**. Es el mismo criterio que aplica
el panel al subir una foto (blur 26, calidad 82).

- ⚠️ **Excepción: renders sobre fondo blanco liso.** Ahí el relleno desenfocado
  mete una mancha oscura del propio producto arriba y abajo. Van con **relleno
  liso del color de la esquina**. Hoy es el caso del intercomunicador (sección 7).

- Se probó detectar el recuadro de la funda por color y por bordes: **las dos
  fallaron**. La tela tiene textura y arrugas, así que la detección marcaba la imagen
  entera o daba cajas inconsistentes. El caso peor es la funda **blanca** sobre tela
  crema. No volver a intentarlo sin una forma de verificar las 21 a ojo.
- ⚠️ **`sharp` corre el `resize` ANTES del `composite`**, sin importar el orden en que
  se llamen los métodos. Encadenar `create → composite → resize` falla con
  *"Image to composite must have same dimensions or smaller"*: hay que armar el fondo
  en su propia llamada y recién después componer.

## 4. Decisiones y convenciones ya tomadas

- **NO tocar sin cuidado** (es la conversión de la venta):
  - La lógica del carrito → `src/lib/cart-context.tsx`.
  - La **generación del mensaje de WhatsApp del checkout** → `armarMensajePedido`
    en `src/lib/pedido.ts` (antes vivía adentro de `confirmar()`; se extrajo para
    poder probarlo). Cualquier cambio se compara contra la referencia: ver sección 9.
- **El carrito NO entiende de promos**: badges, ofertas y precio tachado se
  resuelven *antes* y el ítem entra ya armado, con su `price`.
  ⚠️ **La única excepción son los tramos**, y es **aditiva**: el ítem trae
  congelada su `escala` y el carrito, al cambiar la cantidad, sólo llama a
  `conPrecioDeEscala` (que vive en `tramos.ts`, no en el carrito). Un ítem sin
  `escala` queda **byte a byte** como antes: se verificó con el mismo SHA-256 del
  `localStorage` antes y después. Ver sección 6.
  - Si aparece otra promo rara (combos, 2x1), **no** sumar más lógica al carrito:
    resolver el precio antes de `addItem`.
  - La vieja promo por pack (precio TOTAL por cantidad, `packPrecios`) **se
    retiró**: la reemplazan los tramos.
- **El catálogo es una sola sección filtrable** (`#catalogo`), no secciones apiladas.
- **La grilla se AGRUPA por categoría en "Ver todo"**, con un bloque por categoría en
  el orden de los chips (`EncabezadoGrupo`). Con un chip puntual va **plana**, porque
  son todos de la misma categoría y no hay nada que separar. La regla vive en
  `correspondeAgrupar()` (`filtros.ts`) y es de una línea: agrupa si la categoría es
  `"todo"`. Ver sección 5.
- **Multi-categoría (`categoriasExtra`): existe pero HOY NO LO USA NADIE, a propósito.**
  Un producto puede pertenecer a varias categorías sin dejar de ser uno solo
  (`products` lo guarda una única vez, así que "Ver todo" lo muestra una vez y la
  deduplicación sale gratis).
  - Se usó un tiempo para que las promos salieran también en otra categoría, y se
    revirtió: las dos categorías terminaban mostrando **casi lo mismo** (5 de 6
    productos repetidos). Hoy cada producto está en una sola categoría y **la suma de
    los contadores de los chips coincide con "Ver todo"** (hoy 6 = 6, con Vapers
    oculta; ver sección 5).
  - ⚠️ **NO borrar el campo ni `categoriasDe()`**: se va a volver a necesitar apenas
    un producto pertenezca de verdad a dos categorías.
  - Si se reactiva: `category` es la **principal** (la del badge del modal y la del
    bloque en "Ver todo"), `categoriasExtra` son las adicionales, y ahí sí la suma de
    los chips vuelve a quedar mayor que el total. Filtrar siempre con
    `categoriasDe()`, **nunca concatenando categorías** — eso sí duplicaría.
- **Las categorías NO van en el navbar.** Viven sólo en los chips. Tenerlas en los dos
  lados daría dos formas distintas de hacer lo mismo. `navSections` quedó con
  **Inicio** y **Contacto** nada más; el footer sí lista categorías, pero sus links
  **activan el chip**, no scrollean.
- **El salto al cambiar de categoría** (`Catalogo.tsx`) — dos problemas distintos que
  se arreglaron juntos, y las dos soluciones son frágiles si se tocan:
  1. **El "tirón"**: pasar de muchas cards a pocas (se detectó yendo de 19 a 3)
     acorta el documento y el navegador
     **clampea** el scroll. Se arregla con el **orden de las operaciones**: primero el
     scroll, después el cambio de filtro. Corregir *después* no sirve, porque las
     cards salen con animación y la altura colapsa un frame más tarde.
     ⚠️ **El scroll va INSTANTÁNEO, nunca suave**: una animación de scroll compitiendo
     con el cambio de altura es exactamente el tirón que se quiere evitar.
  2. **El espacio vacío en mobile**: al principio sólo se reposicionaba si el usuario
     estaba **por debajo** del inicio de la grilla. En mobile el **hero mide más que
     la pantalla** (865px contra 812), así que el chip se toca cuando recién asoma al
     pie — con el usuario **ARRIBA** del catálogo — y entonces no se scrolleaba nada:
     la primera card quedaba a 810px de un viewport de 812.
     ⚠️ **Reposiciona en las DOS direcciones.** No volver a la condición de una sola.
  - En desktop eso también cambió la conducta (antes, tocar un chip desde arriba no
    hacía nada). **Se dejó igual a propósito**: en los dos tamaños, tocar una
    categoría baja al catálogo.
- **El alto del navbar NO se hardcodea.** El `Navbar` se mide y publica su alto real
  en la variable CSS `--alto-navbar` (75px normal, **129px con el buscador mobile
  desplegado**). La usan el `sticky` de la barra de filtros y el salto al catálogo.
  Antes era un `74` hardcodeado que además quedaba corto al abrir el buscador.
- **Eliminado a propósito (NO reintroducir)**:
  - La página de detalle `/producto/[id]`.
  - El **botón flotante del carrito** (`CartIcon`) y el **flotante de WhatsApp**.
  - El **sistema de talles** (`talleStock`, `stockKeyDeTalle`, `stockDeTalle` y el
    selector de talles del modal). Se fue con la camiseta; no hay producto con talles.
  - Quedó como único flotante el **"Volver arriba"** (`ScrollToTop`).
- **Hero**: el botón secundario **"Consultar por promos"** tiene un mensaje **fijo**:
  `Hola! Quiero consultar por las promos activas.` ⚠️ Con el catálogo nuevo no hay
  ninguna promo activa: está anotado como pendiente de decidir (sección 7).
- **Flujo de trabajo**: el usuario prueba/visualiza él mismo en el navegador.

## 5. El sistema de filtros

**Cómo funciona**

- **Chips de categoría**: hoy `Ver todo | Tecnología` (Vapers está **oculta**, ver
  el interruptor más abajo). Las categorías se definen en `CATEGORIAS`
  (`products.ts`); los chips salen de **`CATEGORIAS_VISIBLES`** (`filtros.ts`), que
  descuenta las ocultas. `"todo"` no es una categoría de producto: es el estado sin
  filtrar.
- **Buscador**: el del navbar. **No hay dos mecanismos**: escribe en el mismo estado
  que lee la grilla. Matchea por nombre **o** descripción, sin distinguir mayúsculas.
- **Precio**: rango desde/hasta. ⚠️ Con un tope activo, los productos **sin precio**
  quedan afuera (hoy no aplica: todos tienen precio).
- **Orden**: por defecto (el de `products.ts`), precio asc, precio desc, alfabético.
  El default es el orden del archivo **a propósito**: se controla a mano qué va primero.
- **Contador**: cuántos productos hay en la vista actual.
- **Estado vacío**: `CatalogoVacio` **se diagnostica solo** con `diagnosticarVacio()`,
  que afloja un filtro por vez y ve cuál devuelve resultados. Prioridad
  **precio → categoría → búsqueda**: lo que el usuario escribió es lo que más quiere
  conservar, así que se sugiere aflojar los controles antes de abandonar la búsqueda.

**La agrupación por categoría**

En **"Ver todo" la grilla va SIEMPRE agrupada**: un bloque por categoría con su
encabezado, en el orden de los chips. Con un **chip puntual va plana**, porque son
todos de la misma categoría y no hay nada que separar.

`correspondeAgrupar()` es de una línea a propósito: **sólo mira la categoría**. Ni el
orden ni la búsqueda entran en la decisión.

- **El orden se aplica DENTRO de cada bloque.** "Precio de menor a mayor" ordena los
  productos de tecnología entre sí y los vapers entre sí, no el catálogo entero. Es una consecuencia
  asumida y decidida: un catálogo mezclado sin separaciones es más difícil de recorrer
  que uno ordenado por bloques. No hace falta código extra — `aplicarFiltros` ordena
  la lista completa y `filter` respeta la posición relativa, así que cada bloque queda
  ordenado solo.
- **Con búsqueda activa también agrupa**, mostrando únicamente los bloques que tienen
  resultados (buscar "vaper" muestra sólo el bloque Vapers).
- ⚠️ **NO reintroducir un aplanado al ordenar o al buscar.** Estuvo implementado un
  rato —con el argumento de que agrupar y ordenar son incompatibles— y **se sacó a
  propósito**. Si aparece de nuevo esa condición en `correspondeAgrupar()`, es una
  regresión.

### El interruptor de categorías ocultas (hoy: VAPERS)

Una categoría se puede **ocultar a propósito**: mostrar todos sus productos en
"Agotado" es peor que no mostrarlos. Se usó con Vapers y con Termos, y **hoy está
oculta Vapers** (diciembre 2026, a pedido): su único producto, `vap-rec-2`, sigue
entero en `products.ts`.

**El interruptor es una sola constante**, en `filtros.ts`:

```ts
export const CATEGORIAS_PROXIMAMENTE: readonly Categoria[] = ["vapers"];
```

**Para ocultar una categoría: agregarla a esa lista. Para reactivarla: sacarla.
Nada más.** No hay que tocar componentes, ni descomentar nada, ni volver a agregar
productos. Con la lista vacía el sitio tiene su conducta normal y el cartel no existe.

Qué hace estar en la lista:

| | |
|---|---|
| El chip en la barra de filtros | **desaparece** (sale de `CATEGORIAS_VISIBLES`) |
| El link del footer | **desaparece** también |
| Un link viejo con `?cat=vapers` | muestra el cartel de **"Próximamente"** en vez de la grilla, sin ningún chip activo |
| El contador, en ese caso | dice **"Próximamente"** en vez de "0 productos" |
| Sus productos | **no aparecen en ninguna vista**: ni en su categoría, ni en "Ver todo", ni en el buscador, ni por rango de precio |
| `products.ts` | **intacto**: los productos siguen con sus datos, fotos y stock |
| El panel de admin | **los sigue listando**, para poder cargarles stock mientras están ocultos |

⚠️ **Cambió con Vapers**: con Termos el chip **quedaba visible** y el cartel salía
al tocarlo. Al ocultar Vapers se pidió que el chip directamente no aparezca, así que
la barra de filtros y el footer pasaron a leer `CATEGORIAS_VISIBLES`. El cartel se
conservó para los links compartidos con `?cat=`: así quien llega por uno ve que la
sección no está disponible, en vez de caer en el catálogo sin explicación. El resto
(agrupación, URL, etiquetas) sigue mirando `CATEGORIAS` completo.

- **La compuerta vive dentro de `aplicarFiltros`**, antes que cualquier otro filtro.
  Está ahí y no en el contexto para que la cubra también `diagnosticarVacio`, que
  llama a la misma función: un solo lugar tapa la grilla, el buscador, la agrupación,
  el contador y el diagnóstico del estado vacío.
- **Con multi-categoría alcanza con que UNA de las categorías del producto esté
  oculta** para que no se muestre. Se falla del lado de ocultar, igual que
  `admitePromocion`.
- El cartel es el componente local `Proximamente` de `Catalogo.tsx` (mismo lugar que
  `Grilla`). Comparte la carcasa con `CatalogoVacio` y el ícono de reloj con el estado
  "Próximamente" por producto que ya usaban las cards.
  ⚠️ **Se chequea ANTES del estado vacío**: con la categoría oculta no queda ningún
  producto, así que si no, saldría `CatalogoVacio` diciendo "no hay resultados", que
  es otra cosa.
- El campo `status: "proximamente"` de `Product` es **otra cosa**: es por producto y
  hoy no lo usa nadie. Esto es por CATEGORÍA.

**Dónde vive el estado**

- `filtros.ts` — **puro**. Toda la semántica de "qué se muestra y en qué orden".
  Para sumar un filtro nuevo (ej. "Nuevos / Usados" cuando entren los celulares
  usados): un campo en `Filtros`, su default en `FILTROS_VACIOS`, su condición en
  `aplicarFiltros`, y un control. **Ningún componente cambia.**
- `filtros-context.tsx` — el estado de React (reducer) + la URL. Expone `filtros`,
  `resultados`, `total`, `hayFiltros`, `tocado` y los setters. El provider va en
  `page.tsx`, **no** en el layout raíz: `/carrito` no necesita filtros.
- `tocado` = el usuario ya movió algún filtro. Lo usa la grilla para **escalonar la
  entrada de las cards sólo en la carga inicial**.

**La URL — por qué History API nativa**

Los filtros se reflejan en `?cat=&q=&min=&max=&orden=` (sólo lo distinto del default),
con `history.replaceState`, debounce de 300 ms y `popstate` para atrás/adelante.

⚠️ **No migrar a `useSearchParams`.** Ese hook obliga a envolver el catálogo en
`<Suspense>`, y eso **saca la grilla del HTML prerenderizado**, perdiendo el SEO que
ya está hecho. Con la API nativa, `/` sigue siendo `○ Static`.

La URL se lee en un **efecto** y no en el estado inicial, también a propósito: la home
se prerenderiza con los filtros vacíos, así que arrancar distinto en el cliente
rompería la hidratación. El costo es un frame con el catálogo sin filtrar.

## 6. Badges, ofertas y urgencia

**Qué se muestra**

- **Badges manuales**, marcados en `products.ts` (`badges: [...]`): **OFERTA**,
  **NUEVO INGRESO** y **MÁS COMPRADO**. Van arriba a la izquierda de la foto, y
  también en el modal al lado del badge de categoría.
- **Precio anterior tachado** (`precioAnterior`), con el ahorro en pesos y porcentaje
  ("Ahorrás $7.000 (22%)"). Se muestra en la card y en el modal.
  Un dato mal cargado (anterior **igual o menor** al actual) **se ignora**, en vez de
  mostrar un ahorro negativo o 0%.
- **"¡Últimas N unidades!"**: variante urgente del renglón "Quedan N", cuando el stock
  total es **≤ 3** (`UMBRAL_URGENCIA`). Sale **solo del stock**, no se marca a mano.

**Se muestra UN SOLO badge**, por prioridad:

> **OFERTA → NUEVO INGRESO → MÁS COMPRADO**

Tres pastillas apiladas sobre una foto de 262px tapan el producto y se anulan entre sí.
El orden va de lo más accionable a lo más informativo.

⚠️ **La urgencia NO compite por el badge.** Vive en el renglón de disponibilidad, así
que un producto con poco stock **y** oferta muestra **las dos cosas**: badge OFERTA
arriba, "¡Últimas 2 unidades!" abajo. (Hubo un badge "ÚLTIMOS N" en la primera versión;
se quitó porque duplicaba el mensaje del renglón.)

**Agotado apaga la promoción**: sin stock no se muestra ni el badge ni la oferta. El
cartel de "Agotado" manda, y un "Ahorrás $7.000" en cian brillante al lado de "Agotado"
se contradice.

**La oferta pone su badge sola**: con sólo cargar `precioAnterior` aparece OFERTA, sin
marcar nada más.

### ⚠️ Regla del sistema: los vapers NO llevan promoción

`CATEGORIAS_SIN_PROMOCION` en `promos.ts` excluye a `vapers` de **todo**: sin badges,
sin precio tachado y sin urgencia. Sí muestran el renglón neutro "Quedan N".

**El motivo es legal, no estético**: son productos con nicotina y su publicidad está
regulada. **No quitar esta regla.**

Es una **regla del sistema y no una convención**: `resolverPromo` la aplica *antes* de
mirar los datos, así que un vaper marcado a mano igual no muestra nada. De hecho
`vap-rec-2` está marcado a propósito con `badges: ["oferta"]` y `precioAnterior: 25000`
**para poder comprobarlo** — si alguna vez le aparece un badge, la regla se rompió.
(Antes el testigo era `vap-1`, que se eliminó con el reemplazo del catálogo; ver
sección 7.)

Con multi-categoría alcanza con que **una** de las categorías del producto esté
restringida para que no lleve promoción: se falla del lado seguro.

### Cómo migrar los badges al panel de admin

Está preparado para que sea **agregar la fuente de datos, no rehacer componentes**.
Ningún componente lee `product.badges` ni `product.precioAnterior`: consumen el objeto
`PromoResuelta` que devuelve `resolverPromo`.

```
products.ts ──► use-promocion.ts ──► promos.ts ──► BadgeProducto / CardPrecio / ProductModal
 (la fuente)     (LA COSTURA)        (las reglas)          (sólo dibujan)
```

**`src/hooks/use-promocion.ts` es el único archivo a cambiar.** Los pasos, con el mismo
patrón que ya usa el stock:

1. tabla `promos` (`product_id`, `badges`, `precio_anterior`) y su endpoint público de
   solo lectura, igual que `/api/stock`;
2. un `PromoProvider` que la lea desde el navegador, calcado de `StockProvider`;
3. en `use-promocion.ts`, reemplazar `datosDelCatalogo(product)` por
   `usePromoContext().datosDe(product.id)`.

`promos.ts` y los tres componentes **no se tocan**. Los campos de `products.ts` pueden
quedar como fallback o eliminarse; se decide en ese momento.

### Contenido editable desde el panel — HECHO

Desde `/admindistribucion` se edita **sin tocar código ni hacer deploy**:

| Qué | Columna | Notas |
|---|---|---|
| **Título** | `nombre` | ⚠️ NO pisa `cartName` (ver abajo) |
| **Foto principal** | `imagen` | Se sube al Blob y se reprocesa a 800×800 WebP |
| **Descripción** | `descripcion` | |
| **Precio** | `precio` | Entero de pesos, sin centavos. Es también el **tramo de 1 unidad** |
| **Precios por cantidad** | `tramos` | `[]` = apagados. ⚠️ **Los vapers no**: aviso en vez del editor y el servidor rechaza la acción |
| **Valores de opción** | `opciones_extra` | ⚠️ **SÓLO se agregan, nunca se quitan** |

Todo vive en la misma tabla `contenido_overrides`, con la misma precedencia y el
mismo fallar-abierto. Las columnas se agregan solas con `ALTER TABLE ... ADD COLUMN
IF NOT EXISTS` al entrar al panel: **no hay que correr ninguna migración a mano**.

⚠️ `leerOverrides` trata el error `42703` (columna inexistente) igual que el de
tabla inexistente. Sin eso, entre que se deploya una columna nueva y alguien entra
al panel, **todos** los overrides quedarían desactivados.

⚠️ **Al agregar una columna de override hay que sumarla al `DELETE` del final de
`borrarOverride`.** Esa consulta borra la fila cuando ya no le queda ningún
override, y para eso enumera **todas** las columnas con `IS NULL`. Si falta una, un
producto editado **sólo** en ese campo pierde su override apenas alguien toque
«Volver al código» en cualquier otro — y se pierde en silencio, sin error.
Hoy la lista es: `nombre`, `imagen`, `opciones_extra`, `descripcion`, `precio` y
**`tramos`**.

⚠️ **La columna vieja `pack_precios` NO está en ese `DELETE`, a propósito.** Se
retiró la promo por pack y el código ya no la lee ni la escribe: lo que quede ahí
es dato muerto. Además, en una base creada de cero esa columna no existe, y
nombrarla haría fallar el `DELETE`. No se borra la columna de las bases que ya la
tienen: no molesta.

### Precios por tramos de cantidad

El precio **por unidad** baja al llegar a ciertas cantidades. Reemplaza a la vieja
promo por pack (`packPrecios`, precio TOTAL según cuántas unidades), que **se
retiró** del todo: del tipo `Product`, del modal, de la card, de la base y del
panel.

```
1 a 2 unidades   $30.999 c/u   ← price (siempre)
3 a 4 unidades   $29.500 c/u   ← { desde: 3, precio: 29500 }
5 o más          $27.500 c/u   ← { desde: 5, precio: 27500 }
```

- **`Product.tramos` guarda SÓLO los descuentos** (`desde` ≥ 2). El tramo de 1
  unidad es **siempre `price`** y no se repite: así no hay dos fuentes de verdad
  desfasadas, que era el problema del pack con el precio simple. Con 4 unidades
  rige el de 3 (los tramos son **ralos**: llegan hasta 30 o 50 sin listar cada
  cantidad).
- **La escala** (`EscalaPrecios`) es la tabla completa, con el tramo de 1 incluido.
  La arma `escalaDe(product)` y es la que viaja al carrito.
- **Nunca se cobra más por llevar más**: `normalizarEscala` **descarta** cualquier
  tramo que no sea más barato que el anterior. Es la red de seguridad de la
  resolución, aparte de la validación del panel.

**El carrito (la parte delicada, ver sección 4)**

- El modal agrega el ítem con `price` = precio del tramo que corresponde y la
  **`escala` congelada** (`CartItem.escala`, opcional).
- `cart-context.tsx` sólo llama a `conPrecioDeEscala` al fusionar y al cambiar la
  cantidad. **Agregar 2 y después 1 da 3 al precio del tramo de 3** (verificado).
  Al fusionar manda `actual.escala ?? newItem.escala`.
- **Un ítem sin `escala` sale idéntico, byte a byte**: `conPrecioDeEscala` devuelve
  el mismo objeto. Verificado con el SHA-256 del `localStorage` antes y después.
- `precioDeEscala` es **defensiva** (lee de `localStorage`): con una escala
  corrupta, el ítem se queda con el precio que ya tenía.
- **El armado del mensaje NO se tocó** (entonces en `confirmar()`, hoy en
  `armarMensajePedido`): sale con `price × cantidad` igual que
  siempre (`Parlante x3 — $88.500`).

**Qué se ve**

| Dónde | Qué |
|---|---|
| Card | la pill con el precio de **1 unidad** + renglón gris "Por cantidad: desde $X c/u" |
| Modal | **tabla** con rangos ("3 a 4 unidades"), `−%` y "c/u", con la fila que rige resaltada; "N × $X" bajo el subtotal; y el renglón **"Llevando 5 pagás $27.500 c/u · ahorrás $3.499 c/u"** |
| `/carrito` | "Precio por cantidad · ahorrás $X c/u" y "Sumando N más pagás $X c/u" |

- ⚠️ **El ahorro va POR UNIDAD, no total.** Total quedaba agresivo ("ahorrás
  $150.000" llevando 30 cargadores); por unidad es el mismo dato, sobrio. Sin
  signos de exclamación, y **sólo la cifra** va en cian (es "el ahorro", uno de sus
  cuatro usos permitidos, sección 3).
- **El renglón que invita a llevar más sólo sale si el stock alcanza** para llegar
  al tramo siguiente. Sin dato de stock no se promete nada; agotado apaga todo,
  igual que apaga la oferta.
  ⚠️ **Con el stock APAGADO (hoy) el renglón sale SIEMPRE que haya un tramo
  siguiente**, en el modal y en `/carrito`: la web ya deja agregar cualquier
  cantidad, así que no hay tope contra el cual medir, y esconderlo sería esconder
  un precio que el sitio sí cobra. La tabla del modal no dependía del stock y
  sigue igual. La condición está en `mostrarSiguiente` (`ProductModal`) y en
  `alcanza` (`/carrito`): con el stock prendido vuelven a exigir que alcance.
- El precio de la card y el **filtro/orden por precio** siguen usando `price` (el de
  1 unidad).

⚠️ **Los vapers NO llevan tramos** (regla legal, la misma de los badges):
`escalaDe` consulta `admitePromocion` **antes** de mirar los datos. El testigo
`vap-rec-2` tiene tramos cargados a propósito (`2 → $18.000`, `5 → $15.000`) y
**cobra siempre $20.000** (5 unidades = $100.000), sin tabla ni renglón. Si algún día
le aparece la tabla, la regla se rompió. **No le saques esos tramos.**

**En el panel**

- Editor de filas `Desde N unidades · $X c/u`, en cualquier orden (se guardan
  ordenados). Vista previa "1 u. $30.999 · 3+ $29.500 (−5%) …".
- **`validarTramos`** (misma función en navegador y servidor): `desde` entero de 2 a
  999, precio entero positivo, sin `desde` repetidos, **precios estrictamente
  decrecientes**, hasta 10 tramos. Errores en castellano llano.
- ⚠️ **NO se valida contra el precio de 1 unidad**, por el mismo motivo de siempre:
  precio y tramos se guardan con acciones separadas, y una regla cruzada trabaría
  los cambios en algún sentido. El panel **avisa** en ámbar ("el tramo desde 2 no
  es más barato que el precio de 1 unidad") y deja guardar; la web lo descarta sola.
- **Vapers**: aviso fijo en lugar del editor, y la acción `fijar-tramos` responde
  **400** aunque se la mande a mano.

### ⚠️ Cambiar el precio NO toca los carritos ya abiertos

El carrito guarda el precio **del momento en que se agregó el producto**
(`localStorage`), así que quien lo tenga abierto lo conserva al precio viejo y así
llega su pedido por WhatsApp. **Es a propósito y no se toca**: el precio se resuelve
al mostrar el catálogo, no en el carrito (ver sección 4). **El panel lo avisa** con
un renglón fijo en el campo de precio, porque si no parece que el cambio no se
aplicó.

**Lo mismo con los tramos**: la `escala` se congela al agregar el producto, así que
un carrito abierto sigue recalculando con la tabla vieja. También lo avisa el panel.

`products.ts` sigue siendo la **base**; la tabla `contenido_overrides` guarda
sólo lo editado. Es la misma costura que describe el apartado de arriba para los
badges, pero ya construida: **sirve de implementación de referencia**.

```
products.ts ──► contenido-db.ts ──► /api/contenido ──► ContenidoProvider ──► filtros-context ──► cards / modal / carrito
  (la base)      (los overrides)     (lectura pública)   (catálogo efectivo)     (y el buscador)
```

> ### ⚠️⚠️ ESTO FALLA ABIERTO — ES LO CONTRARIO AL STOCK
>
> Si la base no responde, se usan **los valores de `products.ts`** y la web
> funciona igual. El stock falla **cerrado** (sin datos → agotado) porque prometer
> stock inexistente cuesta una venta caída; acá el criterio es el opuesto, porque
> un producto **sin descripción o sin precio no se puede vender**.
>
> **NO "corregirlo" para que se parezca al stock.** Está anotado en
> `contenido.ts`, `contenido-db.ts` y `contenido-context.tsx` justamente porque
> parece una inconsistencia y no lo es.

**Decisiones a tener presentes**

- **Se filtra sobre el catálogo efectivo, no sobre `products`.** El buscador matchea
  por descripción, así que tiene que buscar por el texto que el visitante ve. Por eso
  `FiltrosProvider` consume `useContenido().productos`, y lo mismo hace
  `CatalogoVacio` para diagnosticar.
- **`aplicarOverrides` devuelve el MISMO array si no hay nada que pisar**, y el mismo
  objeto por producto sin cambios. Sin esa identidad, cada carga de overrides
  re-renderizaría la grilla entera. No romperlo.
- **Tres estados por campo**: `NULL` = sin override (manda el código) · valor = manda
  el override · `tramos = '[]'` = **precios por cantidad apagados a propósito**, que
  es cómo se sacan de la web los tramos que el código sí define.
- **Un override inválido se descarta y queda el código.** Vale también para una fila
  corrupta o editada a mano en la base: `resolverContenido` no lanza nunca.
- **Las validaciones son funciones puras que corren igual en el navegador** (aviso
  instantáneo) **y en el servidor** (que es el que manda). La de los tramos está
  descripta arriba, en "Precios por tramos de cantidad".

### ⚠️ El título NO cambia el nombre del carrito ni del WhatsApp

Los productos que declaran **`cartName`** (hoy **ninguno**) siguen entrando
al carrito y al mensaje de WhatsApp con ese nombre corto, aunque se les edite el
título desde el panel. `cartName` existe justamente para que esa línea del pedido no
se vaya de largo.

**No es un bug y el panel lo avisa** con un renglón en los productos que lo tienen.
Si algún día se quiere que el título mande también ahí, hay que decidirlo aparte:
toca la generación del pedido.

### Fotos subidas desde el panel (Vercel Blob)

- **Dónde**: un store de **Vercel Blob** en modo Public. La variable
  `BLOB_READ_WRITE_TOKEN` la inyecta Vercel sola al conectar el store al proyecto;
  **no se copia a mano ni aparece en el código**.
- ⚠️ **`next.config.ts` necesita `images.remotePatterns`** con
  `*.public.blob.vercel-storage.com`. Sin eso `next/image` rechaza las URLs subidas y
  **no se ve ninguna foto nueva** — y el error recién aparece en producción.
- **El navegador achica antes de subir** (canvas, lado mayor 1600px, WebP). No es
  cosmético: las funciones de Vercel cortan el body en ~4,5 MB y una foto de celular
  pesa 3-8 MB. De paso convierte el **HEIC** de los iPhone, que sharp no lee.
- **El servidor reprocesa igual** a 800×800 WebP con relleno desenfocado: del cliente
  no nos fiamos, y así el encuadre sale con el mismo criterio que las fotos hechas a
  mano (ver "Fotos verticales" arriba).
- ⚠️ **La foto anterior NUNCA se borra del Blob.** Los carritos abiertos guardan la
  URL en `localStorage`: si se borrara, mostrarían una imagen rota. Cada una pesa
  ~40 KB. Por lo mismo, "volver al código" sólo olvida la URL, no borra el blob.
- **En un producto con `imagenesPorOpcion` cambia sólo la principal** (hoy no hay
  ninguno; eran las fundas): ese campo no se toca, así que al elegir un color se
  sigue viendo la foto de ese color.

### ⚠️ Opciones nuevas: SÓLO se agregan, nunca se quitan

Desde el panel se pueden sumar valores a un grupo que ya exista (un color a una
funda, una ficha al cable). **No se pueden crear grupos nuevos ni borrar valores.**

**No es sólo que la interfaz no lo ofrezca: no existe la acción en la API.**
`CampoContenido` no incluye `opcionesExtra` y el handler de `borrar` la rechaza. Si
se pudiera quitar un valor quedaría **stock huérfano** y los carritos guardados con
esa variante apuntarían a algo inexistente.

- **La resolución es aditiva**: los valores del código van primero y en su orden; los
  agregados se apilan al final. Un duplicado se ignora, comparando **sin distinguir
  mayúsculas ni espacios sobrantes** ("negro" no entra al lado de "Negro").
- **Cada opción nueva crea su fila de stock en 0** (agotada hasta que le carguen
  cantidad), con `INSERT ... ON CONFLICT DO NOTHING`.
  ⚠️ **Nunca con `fijarStock`**, que hace UPSERT: si la clave ya tuviera stock
  cargado, lo pisaría a 0 y se perderían unidades reales.
- **El caso multi-grupo está resuelto de forma genérica**: se comparan las claves de
  `clavesDeStock` antes y después, y se crea una fila por cada clave nueva. Hoy ningún
  producto tiene dos grupos, pero sumar un color a un producto con Color y Modelo
  generaría una fila por modelo. Ya funciona para cuando entren los celulares usados.
- **Un color nuevo sin foto propia** cae en la principal, gracias a
  `imagenDeOpciones`. No queda una imagen rota.

### ⚠️ La ruta de stock del panel usa el CATÁLOGO EFECTIVO

`/api/admindistribucion/stock` resuelve los overrides antes de armar los casilleros y
antes de validar. **Sin esto, una opción creada desde el panel no aparecería en el
panel de stock y `validarPar` la rechazaría** como clave fantasma.

- El catálogo se resuelve **una vez por request** y se le pasa al validador, para que
  el listado y el guard miren exactamente lo mismo.
- **El guard no se aflojó**: sigue exigiendo que la clave exista. Lo único que cambió
  es contra qué compara.
- **Falla ABIERTO**: si la base de overrides no responde, se sigue con el catálogo del
  código. Cargar stock es más urgente que ver un título editado.
- El endpoint público `/api/stock` **no cambió**: sigue siendo de sólo lectura y
  fallando cerrado.

## 7. Estado actual y pendientes

**Catálogo actual — 7 productos, 2 categorías** (en `products.ts`, en este orden).
Se ven **6**: **Vapers está oculta** con `CATEGORIAS_PROXIMAMENTE` (ver sección 5).

| Categoría (`category`) | Chip | # | Productos |
|---|---|---|---|
| `tecnologia` | **Tecnología** | 6 | **Parlante Bluetooth portátil** $30.999 · **Auriculares inalámbricos** $17.000 · **Pistola de agua eléctrica recargable** $21.999 · **Cargador completo** $12.999 · **Intercomunicador para casco** $21.999 · **Producto nuevo (a completar)** $1 — **placeholder** (ver abajo) |
| `vapers` | *(oculta, sin chip)* | 1 | **Vaper Recargable** $20.000 — datos **provisorios**, **sin foto** (ver abajo) |

El chip de Tecnología (6) **coincide** con "Ver todo" (6): no hay multi-categoría
(ver sección 4) y Vapers no se cuenta porque está oculta.

Los 5 primeros de Tecnología tienen **precios por tramos de cantidad** (ver
sección 6), sin selectores y sin badges. Tramos cargados en el código (`desde` →
precio c/u; el de 1 unidad es el precio de la tabla de arriba):

| Producto | Tramos |
|---|---|
| `tec-parlante` | 3 → $29.500 · 5 → $27.500 |
| `tec-auriculares` | 3 → $15.500 · 5 → $15.000 · 10 → $14.500 |
| `tec-pistola-agua` | 2 → $20.999 · 5 → $18.999 · 10 → $17.999 |
| `tec-cargador` | 3 → $10.999 · 5 → $9.999 · 10 → $8.999 · 30 → $7.999 · 50 → $6.999 |
| `tec-intercomunicador` | 2 → $20.999 · 5 → $18.999 · 10 → $18.500 · 20 → $17.999 · 30 → $17.600 |
| `vap-rec-2` | 2 → $18.000 · 5 → $15.000 — **TESTIGO**: no se aplican (regla legal) |

**Hoy ningún producto tiene selector de opciones**, ni `cartName`, ni `sinStock`,
ni `imagenesPorOpcion`: los mecanismos siguen en el código, listos para cuando
hagan falta.

### El placeholder `tec-nuevo-1`

Un producto **vacío a propósito**, para que el cliente lo complete **desde el
panel** sin tocar código: título, descripción, precio, foto y tramos (todo eso se
puede editar en cualquier producto; ver sección 6).

- **Nombre** "Producto nuevo (a completar)" y descripción "Descripción pendiente:
  completar desde el panel.": que se lea que falta algo.
- **Precio $1**: imposible de confundir con un precio real. ⚠️ **Se ve en la web**
  mientras nadie lo cambie: hay que completarlo o cargarle stock 0.
- **Sin foto** (sale `SinFoto`), **sin selector y sin tramos**.
- **Lleva stock** (no es `sinStock`): una fila con clave `""`. En el panel aparece
  con "SIN CARGAR" y hasta que se le cargue cantidad la web lo muestra **Agotado**.
  Está sumado a `limpieza-stock.sql` (7 pares) para que la limpieza no le borre la
  fila.
- ⚠️ **El id no describe el producto, a propósito.** Es la clave del stock y de los
  overrides: **no renombrarlo** cuando el cliente le ponga nombre. Si hace falta
  otro placeholder, que sea `tec-nuevo-2`.

### El reemplazo completo del catálogo (diciembre 2026)

El rubro pasó de "vapers, termos Stanley y accesorios Apple" a **"tecnología y
vapers"**. Se fue **todo** el catálogo anterior menos un vaper:

- **Eliminados**: las promos (`promo-silicone`, `promo-airpods-pro-2`,
  `promo-airpods-anc`, `promo-cable-cabezal`, `promo-templado-funda`), las fundas
  (`apl-funda-11`, `apl-funda-12`), el templado (`apl-templado`), los tres termos
  (`ter-1`…`ter-3`), `vap-1` y `vap-rec-3`…`vap-rec-8`.
- **Categorías**: `accesorios-apple` pasó a ser **`tecnologia`** (cambió el id, no
  sólo la etiqueta). **Promos** (`accesorios`) y **Termos** (`termos`) desaparecieron
  del tipo `Categoria`, de los chips, de `categories.tsx` y del interruptor de
  "Próximamente". Un link viejo con `?cat=termos` cae solo en "Ver todo"
  (`parsearFiltros` ignora lo que no reconoce).
- **Imágenes**: se borraron las 26 de `public/images/` (fundas, AirPods, cable,
  templado, silicone case). Quedan sólo las 5 nuevas.
- **Textos del rubro**: pill del hero, tagline del navbar, subtítulo del hero, footer,
  `SITE_TITLE` / `SITE_DESCRIPTION` / keywords de `layout.tsx` y la imagen OG.
- **Ids nuevos `tec-*`** a propósito: no reusan ningún id eliminado, así no heredan
  filas de stock viejas.
- **El modal ya no dice "por pack"** en los productos sin selector (herencia de las
  figuritas): dice "por unidad" y "Cantidad de unidades" siempre, salvo en una promo
  por cantidad.

### Fotos de Tecnología

Procesadas a **800×800 WebP** con el criterio de siempre (foto entera + relleno de
la misma foto desenfocada, blur 26, calidad 82: el mismo que aplica el panel). Las
originales están en `Escritorio\Fotos luchi para web\`.

⚠️ **El intercomunicador es la excepción**: es un **render sobre fondo blanco**, y
el relleno desenfocado dejaba arriba y abajo una mancha oscura del propio aparato.
Va con **relleno blanco liso**. Si se reemplaza por una foto real, vuelve al
criterio normal. Además es de **baja resolución** (500×319 de origen, ampliada):
conviene una foto mejor.

⚠️ **El cargador NO lleva los watts**: el proveedor dice 35W pero la caja de la foto
dice 20W. No publicar ningún número hasta que el cliente lo confirme.

⚠️ **Los auriculares NO tienen cancelación de ruido.** El nombre original lo decía
y se corrigió a pedido: hoy son **"Auriculares inalámbricos"**, con estuche de carga,
cable USB-C, almohadillas de repuesto y garantía. No volver a agregarlo.

### ⚠️ El vaper: datos provisorios y TESTIGO de la regla legal

Queda **un solo vaper**, `vap-rec-2`, un dispositivo recargable **sin líquido** a
$20.000, sin selector (su stock va en una sola fila con clave `""`). El nombre
pasó de "Vaper Recargable 2" a **"Vaper Recargable"** (solo, el número no tenía
sentido); **el id se conservó** a propósito, así que si ya tenía stock o un título
editado en la base, los sigue teniendo. **No renombrar el id para "emprolijar".**

El nombre real, la foto y la descripción se cargan **desde el panel**, sin tocar
código.

⚠️ **Es el TESTIGO de la regla legal** (antes lo era `vap-1`, que se eliminó). Está
marcado a propósito con `badges: ["oferta"]` y `precioAnterior: 25000`, y como los
vapers no admiten promoción, **no muestra ninguna de las dos cosas**, ni tampoco
"¡Últimas N unidades!". Si algún día le aparece un badge, un precio tachado o la
urgencia, la regla se rompió. **No le saques esos dos campos.**

**También tiene `tramos` cargados a propósito** (`2 → $18.000`, `5 → $15.000`) y
**no se aplican**: cobra siempre $20.000 por unidad, sin tabla ni renglón de ahorro.
Verificado en el navegador: 5 unidades = $100.000. En el panel, en vez del editor
de tramos sale un aviso, y el servidor rechaza la acción.

Verificado en el navegador al hacer el reemplazo, inyectando stock falso: con 2
unidades el parlante dice "¡Últimas 2 unidades!" y el vaper se queda en "Quedan 2",
sin badge ni tachado ni en la card ni en el modal.

⚠️ **En Argentina los únicos sabores autorizados son tabaco y mentol.** Si algún
vaper vuelve a llevar selector de sabor, sumar otro no es una mejora técnica: es una
decisión del cliente y además está regulada.

Las descripciones de los vapers son **deliberadamente técnicas** (formato, batería,
capacidad), sin adjetivos promocionales ni nada que invite al consumo. Es un producto
regulado: si se amplía, mantener ese tono.

### ⚠️ El stock está APAGADO (interruptor `STOCK_ACTIVO`)

Desde diciembre 2026 el control de stock está **apagado** en la web y en el panel,
con **una sola constante** en `stock-config.ts`:

```ts
export const STOCK_ACTIVO = false;
```

| Con `false` (hoy) | |
|---|---|
| `/api/stock` | **no se pide**, ni al cargar ni al volver a la pestaña (`StockProvider` arranca en el estado `"apagado"`) |
| Cards y modal | sin "Quedan N", "Agotado", "Verificando stock…" ni "¡Últimas N unidades!" |
| Agregar al carrito | **siempre habilitado y sin tope** de cantidad |
| Opciones del modal | **habilitadas y sin "Stock: N"** (si no, cada chip quedaba en "…" para siempre) |
| Renglón de tramos | sale siempre que haya tramo siguiente (ver sección 6) |
| Panel | **la sección Stock no se renderiza**; los textos de opciones nuevas no hablan de casilleros |

**Qué NO se apagó, a propósito**: la base (vive ahí `contenido_overrides`), las
rutas de la API (`/api/stock` sigue respondiendo de sólo lectura), el seed,
`PanelStock.tsx` (sigue importado, sólo no se muestra), `sinStock` y `llevaStock`.

⚠️ **`llevaStock` NO cambió de significado.** Los componentes públicos preguntan
`controlaStock(p)` (= `STOCK_ACTIVO && llevaStock(p)`); el servidor sigue con
`llevaStock`, así que crear una opción nueva **sigue creando su fila en 0** aunque
el stock esté apagado. Así, al prenderlo, no falta ninguna fila.

**Para volver a prenderlo: poner `true`. Nada más.** Se probó en local: vuelve a
pedirse `/api/stock`, vuelven "Agotado" y el bloqueo del botón (en local todo
agotado, porque no hay base: falla cerrado).
⚠️ **Antes de prenderlo, recontar todo**: mientras estuvo apagado nadie descontó
unidades, así que los números de la base quedaron viejos. Y los productos que no
tengan fila van a salir "Agotado" (ver Pendientes).

**Terminado** ✅

- **Sistema de stock real** (Neon Postgres). Hoy son **7 pares `(product_id,
  stock_key)` válidos**, uno por producto con clave `""` (ninguno tiene selector).
  Un producto con selector lleva **una fila por opción**, y los marcados `sinStock`
  **no llevan ninguna**. La web muestra **"Quedan N" / "Agotado"** y **bloquea
  agregar** lo agotado; mientras carga dice "Verificando stock…". `/api/stock` es
  **SOLO LECTURA** (POST/PUT/DELETE → 405). **Fallar cerrado**: si la base no
  responde, todo se trata como agotado — la **única** excepción es `sinStock`.
  ⚠️ **`STOCK_GROUPS` sigue VACÍO**: sólo hace falta para llevar el stock con MENOS
  detalle que las opciones (ej. ofrecer 11 colores × 6 modelos pero contar sólo por
  modelo). Se conserva para los celulares usados que vienen.
- **Panel privado** en **`/admindistribucion`**, no enlazado y con `noindex`. Login con
  email + bcrypt, sesión **JWT en cookie `HttpOnly` + `Secure` + `SameSite=Lax`** de 7
  días. Permite **ver, editar, descontar (−1) y agotar**, con buscador. Los casilleros
  se **derivan de `stock-config.ts`** y las escrituras **rechazan claves fuera de esa
  granularidad**. Doble barrera (middleware + revalidación por handler) y **5 intentos
  de login / 15 min**.
- **Variables de entorno en Vercel** (Production + Preview), **ninguna con
  `NEXT_PUBLIC_`**: `DATABASE_URL`, `SEED_TOKEN`, `ADMIN_USERS` (`email:hash`, varios
  separados por coma), `AUTH_SECRET` y **`BLOB_READ_WRITE_TOKEN`** (la inyecta Vercel
  sola al conectar el Blob store; no se copia a mano).
  ⚠️ **`vercel env pull` trae los valores sensibles REDACTADOS** como `[SENSITIVE]`:
  el `.env.local` que genera sirve para saber qué variables existen, **no** para
  correr con base ni con Blob en local. Para eso hay que poner los valores a mano.
  ⚠️ **La única variable de base que lee el código es `DATABASE_URL`** (`db.ts`; nada
  más abre conexión). El entorno **Preview** tiene su propia `DATABASE_URL`
  apuntando a una **copia** de la base, así que lo que se guarda en Preview no toca
  producción. **El Blob store sí es compartido**: una foto subida desde Preview queda
  guardada en el mismo store (no pisa nada, pero queda).
- **Auditoría técnica**: imágenes WebP + `next/image` (−83% de transferencia), Open
  Graph + Twitter cards con **imagen OG generada**, `metadataBase`, sitemap, diálogos
  accesibles (`role="dialog"`, Escape, focus trap), y `noopener,noreferrer` en todos
  los `window.open`.
- **Rebrand a "Distribuidor Argentino KOI"** (Fase 1): nombre, metadata, imagen OG,
  favicon 🐟 e ícono de marca. Cero rastros del rubro viejo.
- **Reestructura del catálogo** (Fase 2): fuera figuritas, álbumes e indumentaria;
  placeholder `SinFoto` para los productos sin imagen.
- **Catálogo filtrable** (Fase 3): chips, precio, orden, contador, estado vacío único,
  URL con History API, arreglo del tirón, y `CardPrecio` extraído.
- **Badges y ofertas** (Fase 4, ver sección 6): badges manuales, precio anterior
  tachado con el ahorro, "¡Últimas N unidades!" con umbral 3, la regla que excluye a
  los vapers, y la resolución aislada para migrarla al panel.
- **Agrupación por categoría en "Ver todo"** y arreglo del espacio vacío en mobile al
  cambiar de chip (ver secciones 4 y 5).
- **Imagen por variante** (`imagenesPorOpcion`, ver sección 3). La estrenaron las
  fundas por color; hoy no la usa ningún producto, pero el mecanismo queda.
- **Migración de paleta a "Grafito"** (ver sección 3): los 9 tokens + `--navy-3` +
  `--promo`/`--promo-ink`, los fondos translúcidos, las sombras en negro, el cian de
  promociones y la imagen OG. **25 lugares** pasaron de texto blanco a oscuro sobre
  el acento. Verificado midiendo el contraste de los **86 textos** de la home en el
  navegador: **cero** por debajo de AA. De paso se arregló el rótulo "Sin foto", que
  ya venía fallando en violeta (3.62:1) y ahora da 5.04:1.
- **Panel de autogestión completo** (ver sección 6): se editan **título**, **foto
  principal** (subida a Vercel Blob, achicada en el navegador y reprocesada a
  800×800 WebP), **descripción**, **precio**, **precios por cantidad** y se pueden
  **agregar valores de opción**, que crean su fila de stock en 0. La ruta de stock
  del panel usa el **catálogo efectivo**. Falla ABIERTO. `/` sigue `○ Static`.
  ⚠️ Falta probar la creación de opciones y el guardado de precio **contra la
  base**: se verificó la lógica, no la escritura real.
- **Reemplazo completo del catálogo** (ver arriba): 6 productos, 2 categorías
  (Tecnología y Vapers), 5 fotos nuevas, 26 imágenes viejas borradas, textos del
  rubro actualizados, testigo de la regla legal movido a `vap-rec-2`. Verificado con
  `tsc`, `build` (`/` sigue `○ Static`), `lint` (los 4 de siempre) y en el navegador:
  chips, conteos, testigo, carrito y el mensaje de WhatsApp de punta a punta.
- **Precios por tramos de cantidad** (ver sección 6): `tramos.ts`, escala congelada
  en el carrito (cambio aditivo en `cart-context.tsx`, `confirmar()` intacto),
  tabla en el modal, renglón en la card y en `/carrito`, ahorro **por unidad**,
  editor en el panel con la regla de los vapers también en el servidor, y la vieja
  promo por pack (`packPrecios`, `sustantivoPack`, `pack_precios`) **retirada**.
  Verificado: 118 pruebas puras de `tramos.ts` / `validarTramos` / overrides; mismo
  SHA-256 del `localStorage` para ítems sin tramos; en el navegador, 2 + 1 = 3 al
  precio del tramo de 3, el testigo vaper, el renglón por unidad en modal y
  `/carrito`, y el mensaje de WhatsApp (`Parlante x3 — $88.500`). El editor del
  panel se probó en el navegador con la API simulada (en local no hay base ni
  sesión).
  ⚠️ **Falta probar la escritura real de tramos contra la base** (guardar, apagar con
  `[]`, «Volver al código» y el rechazo del vaper). Lo natural es un deploy de
  **Preview**, que tiene su propia copia de la base.
- **Stock apagado con un interruptor** (`STOCK_ACTIVO`, ver arriba). Se tocaron
  `stock-config.ts`, `stock-context.tsx`, `ProductCard`, `ProductModal`,
  `/carrito` (sólo el renglón de tramos; `confirmar()` idéntica) y el panel
  (`page.tsx` y dos textos de `PanelContenido`). `cart-context.tsx`, la
  autenticación y el middleware sin cambios. Verificado en el navegador: sin pedido
  a `/api/stock`, sin textos de stock, 59 parlantes agregados al precio del tramo de
  5, opciones habilitadas (con un producto falso de dos grupos en una página
  temporal, ya borrada), "Sumando 2 más pagás $29.500 c/u" en `/carrito`; y la
  prueba de prenderlo en `true` (vuelve todo) y dejarlo en `false`.
- **Un solo WhatsApp, sin selector de vendedor** (ver sección 9): fuera el número,
  el Instagram y el email de Luciana; borrado `ElegirWhatsApp`; hero, card, modal,
  checkout y "pedido enviado" abren directo el único número. Verificado: el mensaje
  del pedido idéntico a la referencia en tres pedidos (sólo cambia el número), cero
  rastros en el código y en la página renderizada, y Contacto a 375, 768 y 1280.
  De paso, los auriculares perdieron el "con cancelación de ruido" que no tenían.
- **Opciones de envío en el checkout** (ver "El checkout: tres opciones de entrega"
  en la sección 9): Retirar, Envío local (Mendoza) y Otra provincia por Andreani,
  con el mensaje y la validación extraídos a `pedido.ts`. Verificado: 33 pruebas
  puras (envío local **idéntico** al armado viejo en los tres pedidos de
  referencia; retirar igual menos la dirección; el bloque de Andreani; la
  validación), y en el navegador por el camino real (`window.open` atrapado):
  mismos SHA-256 de referencia para envío local, el de retirar esperado, el
  mensaje de Andreani, los 8 errores con el foco en el primero, y el layout a 375,
  768 y 1280.

**Pendiente** ⏳

- [ ] **Cargar el stock de los productos nuevos desde el panel.** ⏸️ **CONGELADO
  mientras el stock esté apagado** (ver "El stock está APAGADO" arriba): hoy la web
  no lo lee, así que no urge. **Hacerlo ANTES de poner `STOCK_ACTIVO = true`**: sin
  fila de stock, la web los muestra **"Agotado"** (falla cerrado), o sea **toda la
  categoría Tecnología agotada**. Con el stock prendido aparecen en el panel con el
  badge **"SIN CARGAR"**; se cargan escribiendo el número y dando Guardar.
  ⚠️ **No correr el seed**: les pondría 10 de relleno (ver sección 8).

  | Producto | Clave a cargar |
  |---|---|
  | `tec-parlante` | `""` |
  | `tec-auriculares` | `""` |
  | `tec-pistola-agua` | `""` |
  | `tec-cargador` | `""` |
  | `tec-intercomunicador` | `""` |
  | `tec-nuevo-1` | `""` — el placeholder: cargarle stock recién cuando esté completo |
  | `vap-rec-2` | `""` — puede que ya la tenga, de cuando era uno de los 7 placeholders. Hoy está oculta: no urge |

  Son **7 filas**: coinciden con los pares válidos que genera `clavesDeStock` y con
  la lista del SQL de limpieza.

- [ ] **Título del panel con el stock apagado**: el login dice **"Gestión de stock"**
  (`login/page.tsx`) y la pestaña también (`metadata.title` del `layout.tsx` del
  panel). Con el stock apagado el panel ya no trata de stock. **Se dejaron igual**
  porque el login está pegado a la autenticación y no era parte del pedido; es un
  cambio de texto de una línea cada uno si se quiere.
- [ ] **Completar el placeholder `tec-nuevo-1` desde el panel**: título,
  descripción, precio (hoy **$1**, visible en la web), foto y tramos si lleva. No
  hace falta tocar código. Ver "El placeholder `tec-nuevo-1`" arriba.
- [ ] **Decidir los textos del rubro con Vapers oculta.** La pill del hero y el
  tagline del navbar dicen "Tecnología · Vapers", y el título del sitio, la
  descripción SEO y la imagen OG también nombran los vapers. **Se dejaron igual**
  porque ocultar la categoría no implica dejar de vender vapers (se pueden seguir
  consultando por WhatsApp); cambiarlos es una decisión de redacción del cliente.

- [ ] **Confirmar los watts del cargador** con el cliente (proveedor: 35W; caja de la
  foto: 20W). Hasta entonces la descripción no dice ninguno.
- [ ] **Foto mejor del intercomunicador**: la actual es un render de 500×319,
  ampliado. Lo ideal es una foto real de 900 px o más.
- [ ] **Completar el vaper desde el panel**: nombre real, foto y descripción, cuando
  el cliente los pase. No hace falta tocar código.
- [ ] **Decidir el botón "Consultar por promos" del hero.** Con el catálogo nuevo no
  hay ninguna promo activa (Tecnología no tiene ofertas y los vapers no las admiten),
  y la categoría Promos ya no existe. El botón y su mensaje fijo
  ("Hola! Quiero consultar por las promos activas.") **se dejaron como estaban** porque
  cambiarlos es una decisión de redacción del cliente.
- [ ] **Limpieza de la base** (ver abajo): el SQL ya está regenerado con los 7 pares
  actuales (incluye el placeholder). Con el reemplazo, casi todo lo que hay en la tabla sobra.
- [ ] **Panel aparte para la prima del cliente** — *planificado, sin empezar*. Es ella
  la que vende, así que necesita **descontar stock** sin que eso implique darle el panel
  entero. La idea es un panel **propio**, con **cuenta propia** (su usuario en
  `ADMIN_USERS`, no el mío compartido) y **sin acceso al resto**: nada de descripciones,
  precios, fotos ni opciones. Sólo ver el stock y bajarlo cuando cierra una venta.
  **No hay nada hecho**: hoy `ADMIN_USERS` no distingue permisos, todos los usuarios
  entran al mismo panel completo, así que hace falta además un concepto de rol.
- [ ] **Migrar `src/middleware.ts` a la convención `proxy` de Next 16** — *deuda
  técnica, no urge*. Next avisa en cada `build` y en cada `dev` que el archivo
  `middleware` está deprecado a favor de `proxy`. **Hoy funciona perfecto**: es sólo un
  warning, el panel sigue protegido y no hay nada roto. Se hace cuando toque subir de
  versión mayor o cuando el warning pase a ser un breaking change; no antes, porque es
  tocar la primera barrera de autenticación sin ninguna ganancia inmediata.
- [ ] **Panel para los badges**: editarlos desde `/admindistribucion` en vez de a mano.
  Ya está preparado — ver "Cómo migrar los badges al panel" en la sección 6.
- [ ] **Celulares usados** (cuando entren al catálogo). Traen dos cosas nuevas:
  - **Filtro de atributos** ("Nuevos / Usados"): la arquitectura ya lo contempla, es un
    campo en `Filtros` + su condición en `aplicarFiltros` (ver sección 5).
  - **Fichas técnicas y comparador**: hoy `Product` no tiene dónde guardar specs
    (memoria, batería, estado). Habría que sumar un campo estructurado y una vista de
    comparación. **No hay nada hecho de esto.**
- [ ] **Carpeta `mockup/`**: tiene los HTML de diseño de la época de las figuritas
  ("Argentina Distributor", "Paquetes de Figuritas", "Accesorios Apple"). No los usa el
  sitio, pero Tailwind los escanea (ver sección 11). Se dejaron porque borrarlos no
  era parte de ningún pedido; si ya no sirven de referencia, se pueden eliminar.

**Limpieza de la base**: quedan filas huérfanas de productos borrados y de productos
que **cambiaron de clave** al sumarles un selector. No molestan —nadie las lee, todo
se arma desde el catálogo— pero si se quiere dejar prolijo:

> **Historia**: la primera pasada borró **52 filas** y la comprobación dio **0**.
> Después se crearon los 7 placeholders `vap-rec-*` y, con el **reemplazo completo
> del catálogo**, quedaron sin dueño las filas de **todos** los productos eliminados.
> Las que se conocen por el catálogo anterior son **48**: las 21 de las fundas, las 11
> del templado, 2 del cable, 2 del templado + funda, los 2 AirPods, los 3 termos, el
> `Mentol` de `vap-1` y los `vap-rec-3`…`vap-rec-8`. A eso se suman las que hubieran
> quedado de antes (por ejemplo los `vap-2`…`vap-8` viejos). El SQL las cubre a todas
> sin necesidad de listarlas.

⚠️ **NO borrar con una lista de ids anotada a mano.** Se fue desactualizando cada vez
que se eliminó un producto o cambió una clave, y para cuando hizo falta usarla ya no
era confiable. El SQL correcto **se genera desde el catálogo**: se arma la lista de
pares `(product_id, stock_key)` válidos con `clavesDeStock()` y se borra todo lo que
no esté ahí. Así cubre solo, sin acordarse de nada:

- productos eliminados;
- productos que **cambiaron de clave** al sumarles un selector;
- productos con `sinStock` que nunca deberían tener fila.

El archivo **`limpieza-stock.sql`** de la raíz tiene las cuatro consultas listas
(mirar → resumen → borrar → comprobar) y, aparte, dos **opcionales** para los
overrides de contenido de productos eliminados (mirar, y un borrado comentado). Se
corre en el **SQL Editor de Neon**, de a un bloque.

Para regenerarlo cuando vuelva a cambiar el catálogo, la receta es: recorrer
`products`, sacar `clavesDeStock(p)` de cada uno, y armar un `WITH validos (...)
AS (VALUES ...)` con esos pares.

## 8. Notas / cómo operar el stock

- **Entrar al panel**: `https://<dominio>/admindistribucion` (en local,
  `http://localhost:3000/admindistribucion`). **No hay ningún link al panel** en la web:
  se entra escribiendo la URL a mano, a propósito.
- **Credenciales**: email + contraseña. **La contraseña está guardada aparte (gestor de
  contraseñas), NO está en el repo ni en este archivo.** En Vercel solo vive el **hash
  bcrypt**, dentro de `ADMIN_USERS`. Para cambiarla o sumar un usuario:
  `node scripts/hash-password.mjs` → pegar `email:hash` en `ADMIN_USERS` → redeploy.
  **No hace falta tocar código.** Si se sospecha una filtración: cambiar `AUTH_SECRET`
  invalida todas las sesiones.
- ⚠️ **Hoy el stock está APAGADO** (`STOCK_ACTIVO = false`, sección 7): el panel no
  muestra la sección Stock y la web no lo usa. Lo que sigue vale para cuando se
  vuelva a prender.
- **El stock se cambia SOLO desde el panel.** No baja solo cuando alguien consulta por
  WhatsApp: la venta se cierra por chat, así que al confirmarla hay que entrar al panel
  y usar **"−1"** (o "Agotar" / editar el número).
- **Editar fotos, textos y precios**: en el mismo panel, sección
  **"Fotos, textos y precios"**. Cada campo dice si está **DEL CÓDIGO** o
  **EDITADO**, muestra el valor de `products.ts` como referencia cuando lo pisaste, y
  tiene **"Volver al código"** para borrar el override. Ver sección 6.
- **Precios por cantidad**: mismo panel, debajo del precio. Cada fila es
  **"Desde N unidades · $X c/u"**; se agregan y se quitan de a una, en cualquier
  orden (se guardan ordenadas, y quitar una del medio **no** corre a las demás). El
  precio de 1 unidad es el campo **Precio** de arriba. Abajo se ve cómo queda
  ("1 u. $30.999 · 3+ $29.500 (−5%) …"). Guardar con la lista vacía **apaga** los
  tramos (queda como **"APAGADOS"**). En los vapers no hay editor: sale un aviso.
  ⚠️ **La tabla `contenido_overrides` se crea sola** al entrar al panel; no hay que
  correr ningún seed.
- **Cambiar el precio de un producto**: mismo lugar, campo **Precio**. Va en pesos
  enteros, sin centavos ni puntos — se escribe `35000` y al lado se ve `$35.000`
  para confirmar que el número es el que se quiso poner. Se refleja al instante en
  la card, el modal, el filtro y el orden.
  ⚠️ **No cambia los carritos ya abiertos** (ver sección 6). Es también el precio
  de **1 unidad** de los tramos: los descuentos se calculan contra él, y si un
  tramo queda igual o más caro, el panel lo avisa en ámbar y la web lo descarta.
- **El cliente todavía NO tiene acceso al panel** (decisión de negocio: las
  actualizaciones las hago yo y se cobran aparte). Ni siquiera sabe que existe.
- **Si algún día se le da el panel al cliente**: conviene antes revisar los textos y la
  usabilidad pensando en alguien **no técnico** (hoy dice cosas como "variante" o
  "Sin variantes", y los errores de la API son bastante técnicos). También habría que
  crearle su propio usuario en `ADMIN_USERS` en vez de compartir el mío.
- **La URL del sitio vive en `src/lib/site.ts`** (`SITE_URL`). Es el **único lugar** a
  cambiar si algún día se pasa a un dominio propio: de ahí salen el `metadataBase` y el
  `sitemap.xml`. Si no se actualiza, las tarjetas al compartir apuntarían al dominio
  viejo.
- **Si se agregan productos nuevos al catálogo**: **normalmente no hay que hacer nada**.
  El panel arma su listado desde el **catálogo**, no desde la base, así que el producto
  nuevo aparece solo con el badge **"SIN CARGAR"**; al escribir la cantidad y dar
  Guardar se crea la fila. Ese es el camino recomendado.
  El seed queda como atajo para **cargas masivas** (es idempotente y **no pisa** los
  valores existentes), pero ojo: **rellena con 10** las filas que crea, así que promete
  stock que nadie contó.
  ```
  curl -X POST https://<dominio>/api/stock/seed -H "x-seed-token: <SEED_TOKEN>"
  ```
- **Los productos con `sinStock` no aparecen en el panel** (no tienen casilleros) y las
  escrituras sobre ellos se rechazan. Es a propósito: están siempre disponibles.

## 9. El WhatsApp (un solo número)

Atiende **una sola persona** y todos los puntos de contacto abren el mismo número,
directo, sin elegir nada.

| Número | Link |
|---|---|
| 2615079703 | `https://wa.me/5492615079703` |

**Vive en un solo lugar**: `contactConfig.whatsapp`, en `products.ts`. Ningún
componente escribe un número a mano.

⚠️ **El link se DERIVA del número** (`contactConfig.whatsappLink` sale de la misma
constante), no se escribe aparte. Así es imposible que el número que se muestra y
el que abre el chat queden distintos — que es el error más caro posible acá,
porque no falla: manda al cliente a un chat equivocado sin que nadie se entere.

**`linkWhatsApp(mensaje)`** (`products.ts`) arma el link con un mensaje ya escrito.
Lo usan el hero, la card, el modal y la pantalla de "pedido enviado". El pedido del
checkout arma el suyo con `armarMensajePedido` (`pedido.ts`), aparte.

| Dónde | Qué abre |
|---|---|
| Hero ("Consultar por promos") | link directo, mensaje fijo |
| Card ("Consultar", sólo productos sin precio) | link directo; corta el click **y el teclado** para no abrir el modal |
| Modal ("Consultar por WhatsApp") | link directo con producto, cantidad y subtotal |
| Checkout ("Confirmar compra") | `window.open` con el pedido armado |
| Pantalla de "pedido enviado" | link directo, mensaje fijo |
| Contacto y Footer | el número a la vista |

Las consultas son **links de verdad** (`<a target="_blank">`), no botones con
`window.open`: se pueden abrir con click largo y funcionan igual.

> **Historia**: hubo dos números (Luciana y Jere) y un selector de vendedor
> (`ElegirWhatsApp`, un popover en las consultas y chips en el checkout). En
> diciembre de 2026 quedó una sola persona y se sacó todo: el selector, el número,
> el Instagram y el email de Luciana. **No había otro email, así que la tarjeta de
> Email de Contacto y el renglón del Footer desaparecieron.** Contacto quedó en 3
> tarjetas (WhatsApp, Instagram, Envíos).

### ⚠️ El mensaje del pedido: ahora es una función pura, y se prueba contra la referencia

**La regla cambió.** Antes decía *"no reestructurar `confirmar()`"*: el mensaje
vivía adentro de esa función del componente, y la única forma de comprobar que no
se había roto era por el navegador. Mientras los cambios fueron de una línea (a
qué número se manda, al sumar y al sacar el segundo vendedor) no tocarlo era lo
más seguro, y así se hizo: el armado quedó **idéntico** (27 líneas, mismo SHA-256).

Con las **tres opciones de entrega** el mensaje sí tenía que cambiar, así que se
extrajo a **`armarMensajePedido`** en `src/lib/pedido.ts` (decisión del usuario).
El objetivo de la regla vieja —que el mensaje no se rompa— se cumple mejor así:
una función pura se compara contra el armado anterior con los mismos pedidos de
prueba, en milisegundos y sin navegador. `confirmar()` quedó en validar, armar
con esa función y abrir el link.

**La regla de ahora: cualquier cambio a `armarMensajePedido` se compara contra la
referencia antes de commitear.** Cómo se hizo (y cómo repetirlo):

1. El armado viejo se saca **de git**, copiado tal cual del commit anterior a la
   extracción (`68081bf`, `src/app/carrito/page.tsx`, desde `const lineas` hasta
   el `.join`), y se envuelve en una función de prueba.
2. Se corren los tres pedidos de referencia (envío sin email; retiro con tres
   productos y email; envío con variante, comillas, `&`, `+`, `#` y `°`) por las
   dos funciones, con `jiti`.
3. Resultado: **envío local idéntico byte a byte** en los tres; **retirar igual
   menos el renglón de dirección** (que retirar ya no pide). Los SHA-256 del texto
   coinciden además con los que se midieron en el navegador antes del cambio.
4. Se repitió en el navegador, por el camino real (`window.open` atrapado): mismo
   SHA-256 del texto y de la query codificada para envío local.

⚠️ **Los renglones en blanco del mensaje NUNCA llegan a WhatsApp.** El array tiene
renglones vacíos para separar bloques, pero termina en `.filter(Boolean)`, que los
borra junto con los opcionales vacíos (el email). El pedido llega como un bloque
corrido. Es así desde siempre y se deja así: cambiarlo cambia el mensaje de envío
local. Para separar bloques visualmente sirve la línea `━━━━`, que el filtro no
borra (el bloque de Andreani la usa).

### El checkout: tres opciones de entrega

| | Retirar | Envío local (Mendoza) | Otra provincia (Andreani) |
|---|---|---|---|
| Nombre | ✔ | ✔ | ✔ (con apellido: ≥ 2 palabras) |
| Teléfono | ✔ | ✔ | ✔ (se rotula "Celular") |
| Email | opcional | opcional | **obligatorio** (se rotula "Mail") |
| Dirección | — | ✔ | — |
| Horario | ✔ ("de retiro") | ✔ ("de entrega") | — |
| DNI, sucursal, provincia, localidad, CP | — | — | ✔ |
| "🚚 Entrega" en el mensaje | Retiro en persona | Envío a domicilio | Envío a otra provincia por Andreani |

- **Nombre, teléfono y email se comparten** entre las tres. Lo escrito en una
  opción se conserva al cambiar a otra, pero **sólo se valida y se manda lo de la
  opción elegida**: una dirección escrita en Envío local no se cuela en un pedido
  de Retirar (probado).
- Al cambiar de opción se borran los errores de los campos que dejan de verse.
- **El mensaje de Andreani** va en su propio bloque entre líneas `━━━━`, con el
  título `📦 *DATOS PARA ANDREANI*` y un renglón `*Etiqueta:* valor` por campo, en
  el orden del formulario de Andreani. Los datos salen **normalizados**: sin
  espacios repetidos, el **DNI sólo con números** (se puede escribir con puntos) y
  el **código postal en mayúsculas** (acepta 4 números o el CPA, `M5500ABC`).
- **Provincias**: las 24 jurisdicciones, **Mendoza incluida** (el interior
  mendocino también va por Andreani). Es un `select`, no texto libre.
- Bajo "Otra provincia": "El costo del envío se cotiza según tu ubicación y se
  coordina por WhatsApp" y el link al buscador de sucursales
  (`https://www.andreani.com/buscar-sucursal`, en singular: `/sucursales` da 404).
- Debajo de "Datos de entrega", en las tres opciones, el aviso de que los datos
  van por WhatsApp al vendedor y **la página no los guarda**.
- **Errores**: mensajes en castellano llano con ejemplo ("El DNI tiene 7 u 8
  números (ej: 30.123.456)"). Al confirmar con errores se scrollea al **primero**
  y recibe el foco, y arriba del botón sale "Faltan completar N datos: están
  marcados en rojo". Cada campo con error lleva `aria-invalid` y
  `aria-describedby`.
- **Layout**: las tres opciones van **apiladas** en mobile y también en la columna
  angosta de desktop (desde `lg`); en fila sólo entre `sm` y `lg`, donde sobra
  ancho. Provincia y Localidad, lado a lado sólo en ese mismo rango (en la
  columna de desktop, 175px cortaban "Ciudad Autónoma de Buenos Aires").
- En mobile: teclado numérico para DNI y CP, `type="tel"` y `type="email"`, y
  `autocomplete` en nombre, teléfono, email, dirección, provincia, localidad y CP.

## 10. Cómo correr el proyecto

- **Local (Windows)**:
  ```
  npm install
  npm run dev
  ```
  Abrir **http://localhost:3000**. (Si `node` no está en el PATH del shell, abrir una
  terminal nueva; Node se instaló vía winget.)
  ⚠️ **Sin `.env.local` el stock no funciona en local**: `/api/stock` devuelve 503 y,
  por el "fallar cerrado", **todo se ve agotado** (con el stock **apagado**, como hoy,
  no se nota: ni se pide). Para probar con stock hay que crear
  un `.env.local` (ya cubierto por `.gitignore`) con `DATABASE_URL`, y sumar
  `ADMIN_USERS` + `AUTH_SECRET` si además se quiere entrar al panel.
  ⚠️ Con el `.env.local` que trae `vercel env pull`, el **panel no abre en local**:
  `AUTH_SECRET` llega como `[SENSITIVE]` (11 caracteres) y el código exige 32, así
  que ninguna sesión se puede verificar. Para probar sólo la interfaz del panel se
  puede montar `PanelContenido` en una página temporal con `fetch` simulado (y
  borrarla después).
  En cambio `/api/contenido` también devuelve 503 sin base, pero **no se nota**: por
  el "fallar abierto" la web muestra los textos y precios de `products.ts`. Los 503 de
  la consola en local son esperados.
- **Chequeos antes de commitear**: `npx tsc --noEmit` y `npm run build`.
  `npm run lint` reporta **4 errores preexistentes** de `react-hooks/set-state-in-effect`
  en `ProductModal.tsx`, `cart-context.tsx` y `stock-context.tsx`. Es la línea base: si
  aparecen más, son nuevos.
- **Deploy**: `git push origin main` dispara el **deploy automático en Vercel**.
  Repo: `github.com/felipeLopz/argentinadistribucion`, rama `main`.

## 11. Mantenimiento de este archivo

**Actualizá este `CLAUDE.md` al terminar cada sesión con cambios relevantes**
(marcá pendientes como hechos, agregá decisiones nuevas), para que sirva de contexto
en la sesión siguiente. Editalo con las herramientas de edición, **nunca con
PowerShell** (ver sección 0).

### ⚠️ Tailwind LEE este archivo: no escribas clases de ejemplo con relleno

Tailwind 4 escanea **todos los archivos del repo que no estén en `.gitignore`**, y
este `CLAUDE.md` es uno de ellos. Cualquier cosa con forma de clase de valor
arbitrario que aparezca acá —aunque sea prosa explicando código— la toma como clase
real y genera CSS con ella.

Ya rompió el sitio una vez: documentando la migración de paleta quedó escrito el
patrón de un degradé con `var` y tres puntos de relleno adentro de los corchetes.
Tailwind generó `--tw-gradient-from:` con ese relleno textual y el CSS dejó de
parsear, con la home en **500**.

- **Peor todavía**: `npm run build` **NO falla**, sólo `npm run dev`. Se puede
  commitear y deployar sin enterarse.
- **La regla**: al documentar, nombrá el prefijo suelto (`from-`, `bg-`) o citá una
  clase **completa y válida**. Nunca una con puntos suspensivos o un placeholder
  adentro de los corchetes.
- **Cómo chequearlo**: después de tocar este archivo, levantá `npm run dev` de verdad
  —no alcanza con el build— y confirmá que la home responde 200.
