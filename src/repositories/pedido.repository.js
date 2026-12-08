const pool = require("../config/db");

const SELECCIONAR = `
  SELECT p.id, p.usuario_id AS "usuarioId", p.estado, p.total, p.cliente,
         p.entrega, p.subtotal, p.despacho, p.creado_en AS fecha,
         COALESCE((
           SELECT json_agg(json_build_object(
             'id', COALESCE(i.codigo_producto, producto.codigo),
             'productoId', i.producto_id,
             'nombre', COALESCE(i.nombre_producto, producto.nombre),
             'precio', i.precio_unitario,
             'cantidad', i.cantidad
           ) ORDER BY i.producto_id)
           FROM pedido_items i JOIN productos producto ON producto.id = i.producto_id
           WHERE i.pedido_id = p.id
         ), '[]'::json) AS items,
         p.seguimiento,
         -- el token de Webpay no se expone: sirve para confirmar el pago, no para mostrarlo
         json_build_object('metodo', p.metodo_pago, 'estado', p.pago_estado) AS pago,
         -- quién hizo cada cambio queda en la base, pero no se expone (el cliente no lo necesita)
         COALESCE((
           SELECT json_agg(json_build_object('estado', e.estado, 'fecha', e.creado_en)
                           ORDER BY e.creado_en, e.id)
           FROM pedido_estados e
           WHERE e.pedido_id = p.id
         ), '[]'::json) AS historial
  FROM pedidos p`;

// Deja constancia de un cambio de estado. usuarioId: quién lo hizo (null = invitado)
async function registrarEstado(db, pedidoId, estado, usuarioId) {
  await db.query(
    "INSERT INTO pedido_estados (pedido_id, estado, usuario_id) VALUES ($1, $2, $3)",
    [pedidoId, estado, usuarioId ?? null],
  );
}

async function listar(usuarioId) {
  const { rows } = await pool.query(
    `${SELECCIONAR} WHERE ($1::integer IS NULL OR p.usuario_id = $1)
     ORDER BY p.creado_en DESC, p.id DESC`,
    [usuarioId],
  );
  return rows;
}

async function buscarPorId(id, usuarioId, db = pool) {
  const { rows } = await db.query(
    `${SELECCIONAR} WHERE p.id = $1 AND ($2::integer IS NULL OR p.usuario_id = $2)`,
    [id, usuarioId],
  );
  return rows[0] ?? null;
}

async function enTransaccion(operacion) {
  const db = await pool.connect();
  let errorConexion;
  try {
    await db.query("BEGIN");
    const resultado = await operacion(db);
    await db.query("COMMIT");
    return resultado;
  } catch (error) {
    try {
      await db.query("ROLLBACK");
    } catch (errorRollback) {
      errorConexion = errorRollback;
    }
    throw error;
  } finally {
    db.release(errorConexion);
  }
}

async function bloquearProductos(db, codigos) {
  const { rows } = await db.query(
    `SELECT p.id, p.codigo, p.nombre, p.precio_final, p.stock,
            p.activo AND c.activo AS activo
     FROM productos p JOIN categorias c ON c.id = p.categoria_id
     WHERE p.codigo = ANY($1::text[]) ORDER BY p.id FOR UPDATE OF p`,
    [codigos],
  );
  return rows;
}

async function crear(db, pedido, items) {
  const { rows: [fila] } = await db.query(
    `INSERT INTO pedidos (usuario_id, cliente, entrega, subtotal, despacho, total, inventario_descontado,
                          metodo_pago, pago_estado)
     VALUES ($1, $2, $3, $4, $5, $6, TRUE, $7::text,
             CASE WHEN $7::text = 'webpay' THEN 'pendiente' ELSE 'aprobado' END)
     RETURNING id`,
    [pedido.usuarioId, pedido.cliente, pedido.entrega, pedido.subtotal, pedido.despacho, pedido.total,
      pedido.metodoPago],
  );
  await db.query(
    `INSERT INTO pedido_items
       (pedido_id, producto_id, cantidad, precio_unitario, nombre_producto, codigo_producto)
     SELECT $1, item.* FROM unnest($2::integer[], $3::integer[], $4::integer[], $5::text[], $6::text[]) item`,
    [fila.id, items.map(i => i.id), items.map(i => i.cantidad),
      items.map(i => i.precio), items.map(i => i.nombre), items.map(i => i.codigo)],
  );
  await ajustarStock(db, fila.id, -1);
  await registrarEstado(db, fila.id, "pendiente", pedido.usuarioId);
  return buscarPorId(fila.id, null, db);
}

async function bloquearPedido(db, id) {
  const { rows } = await db.query(
    `SELECT estado, entrega, inventario_descontado, pago_estado
     FROM pedidos WHERE id = $1 FOR UPDATE`,
    [id],
  );
  return rows[0] ?? null;
}

// Pedido de un pago de Webpay, bloqueado para que dos retornos con el mismo token no se procesen a la vez
async function bloquearPorTokenPago(db, token) {
  const { rows } = await db.query(
    `SELECT id, estado, total, inventario_descontado, pago_estado
     FROM pedidos WHERE pago_token = $1 AND metodo_pago = 'webpay' FOR UPDATE`,
    [token],
  );
  return rows[0] ?? null;
}

async function guardarTokenPago(db, id, token) {
  await db.query("UPDATE pedidos SET pago_token = $2 WHERE id = $1", [id, token]);
}

// estado: 'aprobado' o 'rechazado'; autorizacion: código que entrega Transbank al aprobar
async function registrarPago(db, id, estado, autorizacion = null) {
  await db.query(
    `UPDATE pedidos SET pago_estado = $2, pago_autorizacion = $3, actualizado_en = NOW() WHERE id = $1`,
    [id, estado, autorizacion],
  );
}

// Al despachar se genera el número de seguimiento: SV + id con 6 dígitos + 4 caracteres al azar
// (ej. SV000012-4F9A). El id lo hace único; si ya tenía uno, se conserva.
async function actualizarEstado(db, id, estado, usuarioId) {
  await db.query(
    `UPDATE pedidos SET
       estado = $2::text,
       actualizado_en = NOW(),
       seguimiento = CASE
         WHEN $2::text = 'enviado' AND seguimiento IS NULL
           THEN 'SV' || lpad(id::text, 6, '0') || '-' || upper(substr(md5(random()::text), 1, 4))
         ELSE seguimiento
       END
     WHERE id = $1`,
    [id, estado],
  );
  await registrarEstado(db, id, estado, usuarioId);
  return buscarPorId(id, null, db);
}

async function ajustarStock(db, id, factor) {
  await db.query(
    `UPDATE productos p SET stock = p.stock + $2 * i.cantidad, actualizado_en = NOW()
     FROM pedido_items i WHERE i.pedido_id = $1 AND p.id = i.producto_id`,
    [id, factor],
  );
}

async function cancelar(db, id, inventarioDescontado, usuarioId) {
  if (inventarioDescontado) {
    // Mismo orden de bloqueo que al comprar para evitar interbloqueos.
    await db.query(
      `SELECT p.id FROM productos p JOIN pedido_items i ON i.producto_id = p.id
       WHERE i.pedido_id = $1 ORDER BY p.id FOR UPDATE OF p`,
      [id],
    );
    await ajustarStock(db, id, 1);
  }
  await db.query(
    `UPDATE pedidos SET estado = 'cancelado', inventario_descontado = FALSE, actualizado_en = NOW()
     WHERE id = $1`,
    [id],
  );
  await registrarEstado(db, id, "cancelado", usuarioId);
}

module.exports = {
  listar, buscarPorId, enTransaccion, bloquearProductos, crear,
  bloquearPedido, actualizarEstado, cancelar,
  bloquearPorTokenPago, guardarTokenPago, registrarPago,
};
