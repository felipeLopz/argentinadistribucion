-- ══════════════════════════════════════════════════════════════
-- LIMPIEZA DE FILAS HUERFANAS DE stock
--
-- Los pares (product_id, stock_key) de abajo son los VALIDOS, generados
-- desde el catalogo actual de products.ts con clavesDeStock(). Todo lo que
-- este en la tabla y NO este aca, sobra. Eso cubre solo tres casos:
--   · productos eliminados (en el reemplazo de catalogo se fueron las
--     promos, las fundas, el templado, los termos, vap-1 y vap-rec-3...8)
--   · productos que CAMBIARON de clave al sumarles un selector
--   · productos con sinStock, que no deberian tener fila
--
-- Catalogo: 7 productos · 7 pares validos
-- Ninguno tiene selector ni sinStock: cada uno lleva UNA fila con clave ''.
--
-- ⚠️ REGENERAR esto cada vez que cambie el catalogo. Si se agrega un
--    producto o se le suma un selector y no se actualiza, este SQL le
--    borraria sus filas buenas.
--
-- Se corre en el SQL Editor de Neon, de a un bloque, en orden.
-- ══════════════════════════════════════════════════════════════

-- ─── 1) MIRAR: que filas sobran ───────────────────────────────
WITH validos (product_id, stock_key) AS (
  VALUES
    ('tec-parlante', ''),
    ('tec-auriculares', ''),
    ('tec-pistola-agua', ''),
    ('tec-cargador', ''),
    ('tec-intercomunicador', ''),
    ('tec-nuevo-1', ''),
    ('vap-rec-2', '')
)
SELECT s.product_id, s.stock_key, s.cantidad, s.updated_at
  FROM stock s
 WHERE NOT EXISTS (
   SELECT 1 FROM validos v
    WHERE v.product_id = s.product_id AND v.stock_key = s.stock_key
 )
 ORDER BY s.product_id, s.stock_key;

-- ─── 2) RESUMEN: cuantas son y cuantas unidades tienen ────────
WITH validos (product_id, stock_key) AS (
  VALUES
    ('tec-parlante', ''),
    ('tec-auriculares', ''),
    ('tec-pistola-agua', ''),
    ('tec-cargador', ''),
    ('tec-intercomunicador', ''),
    ('tec-nuevo-1', ''),
    ('vap-rec-2', '')
)
SELECT count(*)::int AS filas_a_borrar,
       coalesce(sum(s.cantidad), 0)::int AS unidades_en_esas_filas
  FROM stock s
 WHERE NOT EXISTS (
   SELECT 1 FROM validos v
    WHERE v.product_id = s.product_id AND v.stock_key = s.stock_key
 );

-- ─── 3) BORRAR (recien despues de revisar 1 y 2) ──────────────
WITH validos (product_id, stock_key) AS (
  VALUES
    ('tec-parlante', ''),
    ('tec-auriculares', ''),
    ('tec-pistola-agua', ''),
    ('tec-cargador', ''),
    ('tec-intercomunicador', ''),
    ('tec-nuevo-1', ''),
    ('vap-rec-2', '')
)
DELETE FROM stock s
 WHERE NOT EXISTS (
   SELECT 1 FROM validos v
    WHERE v.product_id = s.product_id AND v.stock_key = s.stock_key
 );

-- ─── 4) COMPROBAR: tiene que dar 0 ───────────────────────────
WITH validos (product_id, stock_key) AS (
  VALUES
    ('tec-parlante', ''),
    ('tec-auriculares', ''),
    ('tec-pistola-agua', ''),
    ('tec-cargador', ''),
    ('tec-intercomunicador', ''),
    ('tec-nuevo-1', ''),
    ('vap-rec-2', '')
)
SELECT count(*)::int AS deberia_ser_cero
  FROM stock s
 WHERE NOT EXISTS (
   SELECT 1 FROM validos v
    WHERE v.product_id = s.product_id AND v.stock_key = s.stock_key
 );

-- ══════════════════════════════════════════════════════════════
-- OPCIONAL: overrides de contenido de productos que ya no existen
--
-- Son las ediciones hechas desde el panel (titulo, foto, descripcion,
-- precio) sobre productos eliminados. NO molestan: la web las ignora,
-- porque aplica overrides recorriendo el catalogo. Se pueden dejar.
--
-- ⚠️ La foto subida al Blob NO se borra con esto (y no hay que borrarla:
--    algun carrito abierto puede tener esa URL guardada).
-- ══════════════════════════════════════════════════════════════

-- 5) MIRAR overrides huerfanos
SELECT product_id, nombre, precio, updated_at
  FROM contenido_overrides
 WHERE product_id NOT IN (
   'tec-parlante', 'tec-auriculares', 'tec-pistola-agua',
   'tec-cargador', 'tec-intercomunicador', 'tec-nuevo-1', 'vap-rec-2'
 )
 ORDER BY product_id;

-- 6) BORRAR overrides huerfanos (descomentar recien despues de mirar 5)
-- DELETE FROM contenido_overrides
--  WHERE product_id NOT IN (
--    'tec-parlante', 'tec-auriculares', 'tec-pistola-agua',
--    'tec-cargador', 'tec-intercomunicador', 'tec-nuevo-1', 'vap-rec-2'
--  );
