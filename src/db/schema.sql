SET client_encoding = 'UTF8';
CREATE TABLE IF NOT EXISTS roles (
  id     SMALLSERIAL PRIMARY KEY,
  nombre VARCHAR(30) NOT NULL UNIQUE
);

INSERT INTO roles (nombre)
VALUES ('Administrador'), ('Vendedor'), ('Cliente')
ON CONFLICT (nombre) DO NOTHING;

CREATE TABLE IF NOT EXISTS usuarios (
  id               SERIAL PRIMARY KEY,
  rut              VARCHAR(9)   NOT NULL UNIQUE,
  nombre           VARCHAR(50)  NOT NULL,
  apellido         VARCHAR(100) NOT NULL,
  fecha_nacimiento DATE,
  correo           VARCHAR(100) NOT NULL UNIQUE,
  contrasena_hash  VARCHAR(100) NOT NULL,
  region           VARCHAR(100) NOT NULL,
  comuna           VARCHAR(100) NOT NULL,
  direccion        VARCHAR(300) NOT NULL,
  rol_id           SMALLINT     NOT NULL REFERENCES roles (id),
  activo           BOOLEAN      NOT NULL DEFAULT TRUE,
  creado_en        TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

-- Categorías del catálogo, administrables desde el frontend.
-- Una categoría con productos no se borra: se desactiva con "activo".
CREATE TABLE IF NOT EXISTS categorias (
  id        SERIAL PRIMARY KEY,
  nombre    VARCHAR(50) NOT NULL UNIQUE,
  activo    BOOLEAN     NOT NULL DEFAULT TRUE,
  creado_en TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Solo se cargan si la tabla está vacía: al volver a aplicar el esquema
-- no reaparecen las categorías iniciales que se hayan renombrado.
INSERT INTO categorias (nombre)
SELECT iniciales.nombre
FROM (VALUES
  ('Guitarras Acústicas'), ('Guitarras Eléctricas'), ('Bajos Eléctricos'),
  ('Baterías'), ('Teclados y Pianos'), ('Amplificadores'), ('Micrófonos'),
  ('Pedales de Efectos'), ('Accesorios'), ('Estudio y Grabación')
) AS iniciales (nombre)
WHERE NOT EXISTS (SELECT 1 FROM categorias);

-- Catálogo de productos. Precios en pesos chilenos (enteros, sin decimales).
-- "codigo" es el código del catálogo (ej. GA001). Datos iniciales en catalogo.sql.
CREATE TABLE IF NOT EXISTS productos (
  id             SERIAL PRIMARY KEY,
  codigo         VARCHAR(10)  NOT NULL UNIQUE,
  nombre         VARCHAR(100) NOT NULL,
  marca          VARCHAR(50)  NOT NULL,
  modelo         VARCHAR(50)  NOT NULL,
  descripcion    VARCHAR(500),
  categoria_id   INTEGER      NOT NULL REFERENCES categorias (id),
  precio         INTEGER      NOT NULL CHECK (precio >= 0),
  stock          INTEGER      NOT NULL DEFAULT 0 CHECK (stock >= 0),
  imagen         VARCHAR(500),
  activo         BOOLEAN      NOT NULL DEFAULT TRUE,
  creado_en      TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  actualizado_en TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS productos_categoria_id_idx ON productos (categoria_id);

-- Precio final en CLP cuando hay promoción. Se aplica si es menor que el precio base.
ALTER TABLE productos
  ADD COLUMN IF NOT EXISTS precio_promocional INTEGER CHECK (precio_promocional >= 0);

-- Precio que se cobra y se muestra. Lo calcula PostgreSQL en cada INSERT/UPDATE,
-- así el catálogo y los pedidos usan la misma regla y nadie puede escribirlo a mano.
ALTER TABLE productos
  ADD COLUMN IF NOT EXISTS precio_final INTEGER
  GENERATED ALWAYS AS (LEAST(precio, COALESCE(precio_promocional, precio))) STORED;

-- Stock crítico: con stock igual o menor el producto aparece en "Productos críticos".
-- Se agrega una sola vez: al crear la columna, los productos del catálogo que no usan
-- el valor por defecto (3) reciben el suyo; si ya existe no se toca lo que editó el admin.
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = current_schema() AND table_name = 'productos' AND column_name = 'stock_critico'
  ) THEN
    ALTER TABLE productos
      ADD COLUMN stock_critico INTEGER NOT NULL DEFAULT 3 CHECK (stock_critico >= 0);
    UPDATE productos p SET stock_critico = v.stock_critico
    FROM (VALUES ('GA001', 2), ('BA001', 2), ('MI002', 2), ('MI004', 2), ('AC006', 5), ('AC007', 5))
      AS v (codigo, stock_critico)
    WHERE p.codigo = v.codigo;
  END IF;
END $$;

-- Pedidos de clientes e invitados. El total se calcula en el servidor.
CREATE TABLE IF NOT EXISTS pedidos (
  id             SERIAL PRIMARY KEY,
  usuario_id     INTEGER      REFERENCES usuarios (id),
  estado         VARCHAR(20)  NOT NULL DEFAULT 'pendiente'
                 CHECK (estado IN ('pendiente', 'confirmado', 'enviado', 'entregado', 'cancelado')),
  total          INTEGER      NOT NULL CHECK (total >= 0),
  creado_en      TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  actualizado_en TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

-- Los pedidos previos no reponen inventario sin registro del descuento.
ALTER TABLE pedidos
  ALTER COLUMN usuario_id DROP NOT NULL,
  ADD COLUMN IF NOT EXISTS cliente JSONB,
  ADD COLUMN IF NOT EXISTS entrega JSONB,
  ADD COLUMN IF NOT EXISTS subtotal INTEGER CHECK (subtotal >= 0),
  ADD COLUMN IF NOT EXISTS despacho INTEGER CHECK (despacho >= 0),
  ADD COLUMN IF NOT EXISTS inventario_descontado BOOLEAN NOT NULL DEFAULT FALSE;

CREATE INDEX IF NOT EXISTS pedidos_usuario_id_idx ON pedidos (usuario_id);

-- Detalle del pedido. precio_unitario guarda el precio al momento de comprar,
-- para que el pedido no cambie si después se modifica el precio del producto.
CREATE TABLE IF NOT EXISTS pedido_items (
  pedido_id       INTEGER NOT NULL REFERENCES pedidos (id) ON DELETE CASCADE,
  producto_id     INTEGER NOT NULL REFERENCES productos (id),
  cantidad        INTEGER NOT NULL CHECK (cantidad > 0),
  precio_unitario INTEGER NOT NULL CHECK (precio_unitario >= 0),
  PRIMARY KEY (pedido_id, producto_id)
);

ALTER TABLE pedido_items
  ADD COLUMN IF NOT EXISTS nombre_producto VARCHAR(100),
  ADD COLUMN IF NOT EXISTS codigo_producto VARCHAR(10);

-- Número de seguimiento del despacho. Se genera al pasar a "enviado" (Despachado);
-- los retiros en tienda no tienen.
ALTER TABLE pedidos
  ADD COLUMN IF NOT EXISTS seguimiento VARCHAR(20) UNIQUE;

-- Historial de estados: una fila por cada cambio. usuario_id es quien hizo el cambio
-- (null = compra como invitado o pedidos anteriores a este historial).
CREATE TABLE IF NOT EXISTS pedido_estados (
  id         SERIAL PRIMARY KEY,
  pedido_id  INTEGER     NOT NULL REFERENCES pedidos (id) ON DELETE CASCADE,
  estado     VARCHAR(20) NOT NULL
             CHECK (estado IN ('pendiente', 'confirmado', 'enviado', 'entregado', 'cancelado')),
  usuario_id INTEGER     REFERENCES usuarios (id),
  creado_en  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS pedido_estados_pedido_id_idx ON pedido_estados (pedido_id);

-- Pedidos creados antes del historial: se registra su creación y, si ya cambió,
-- su estado actual con la fecha del último cambio. Solo para los que no tienen historial.
INSERT INTO pedido_estados (pedido_id, estado, creado_en)
SELECT p.id, cambio.estado, cambio.fecha
FROM pedidos p
CROSS JOIN LATERAL (
  VALUES (1, 'pendiente', p.creado_en), (2, p.estado, p.actualizado_en)
) AS cambio (orden, estado, fecha)
WHERE NOT EXISTS (SELECT 1 FROM pedido_estados e WHERE e.pedido_id = p.id)
  AND (cambio.orden = 1 OR p.estado <> 'pendiente')
ORDER BY p.id, cambio.orden;

-- Pago del pedido: "simulado" (formulario de tarjeta de prueba, se aprueba al comprar) o
-- "webpay" (Transbank Webpay Plus en ambiente de integración: queda pendiente hasta que
-- Webpay devuelve al comprador). Los pedidos anteriores quedan como simulados y aprobados.
ALTER TABLE pedidos
  ADD COLUMN IF NOT EXISTS metodo_pago VARCHAR(20) NOT NULL DEFAULT 'simulado'
    CHECK (metodo_pago IN ('simulado', 'webpay')),
  ADD COLUMN IF NOT EXISTS pago_estado VARCHAR(20) NOT NULL DEFAULT 'aprobado'
    CHECK (pago_estado IN ('pendiente', 'aprobado', 'rechazado')),
  ADD COLUMN IF NOT EXISTS pago_token VARCHAR(64) UNIQUE,
  ADD COLUMN IF NOT EXISTS pago_autorizacion VARCHAR(10);

-- ===== KaijuApp (DSY1105) =====
-- Usuarios de KaijuApp, separados de los de Sonido Vivo (otros roles y otros datos).
CREATE TABLE IF NOT EXISTS kaiju_roles (
  id     SMALLSERIAL PRIMARY KEY,
  nombre VARCHAR(30) NOT NULL UNIQUE
);

INSERT INTO kaiju_roles (nombre)
VALUES ('Administrador'), ('Encargado de inventario'), ('Vendedor')
ON CONFLICT (nombre) DO NOTHING;

CREATE TABLE IF NOT EXISTS kaiju_usuarios (
  id              SERIAL PRIMARY KEY,
  nombre          VARCHAR(100) NOT NULL,
  correo          VARCHAR(100) NOT NULL UNIQUE,
  contrasena_hash VARCHAR(100) NOT NULL,
  rol_id          SMALLINT     NOT NULL REFERENCES kaiju_roles (id),
  activo          BOOLEAN      NOT NULL DEFAULT TRUE,
  creado_en       TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);
