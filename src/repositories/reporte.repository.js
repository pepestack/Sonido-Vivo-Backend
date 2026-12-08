const pool = require("../config/db");

// Día del pedido en la hora de Chile: un pedido del 31 a las 23:00 cuenta para el 31.
const DIA_PEDIDO = `(p.creado_en AT TIME ZONE 'America/Santiago')::date`;
// $1 y $2: desde y hasta (AAAA-MM-DD), ambos incluidos
const EN_RANGO = `${DIA_PEDIDO} BETWEEN $1::date AND $2::date`;
// Un pedido cancelado no es una venta: no suma al total, a las unidades ni al ranking.
const VIGENTE = `p.estado <> 'cancelado'`;

// Las sumas de PostgreSQL llegan como texto (bigint): se convierten a número en el servicio.
async function ventas(desde, hasta) {
  const parametros = [desde, hasta];
  const [resumen, porEstado, masVendidos, porDia] = await Promise.all([
    pool.query(
      `SELECT count(*)::int AS pedidos,
              count(*) FILTER (WHERE ${VIGENTE})::int AS "pedidosVigentes",
              COALESCE(sum(p.total) FILTER (WHERE ${VIGENTE}), 0) AS "totalVendido",
              (SELECT COALESCE(sum(i.cantidad), 0)
               FROM pedido_items i JOIN pedidos p ON p.id = i.pedido_id
               WHERE ${EN_RANGO} AND ${VIGENTE}) AS "unidadesVendidas"
       FROM pedidos p
       WHERE ${EN_RANGO}`,
      parametros,
    ),
    pool.query(
      `SELECT p.estado, count(*)::int AS cantidad
       FROM pedidos p
       WHERE ${EN_RANGO}
       GROUP BY p.estado`,
      parametros,
    ),
    // código y nombre actuales del producto; se agrupa por su id aunque haya cambiado de nombre
    pool.query(
      `SELECT pr.codigo, pr.nombre,
              sum(i.cantidad) AS unidades,
              sum(i.cantidad * i.precio_unitario) AS monto
       FROM pedido_items i
       JOIN pedidos p ON p.id = i.pedido_id
       JOIN productos pr ON pr.id = i.producto_id
       WHERE ${EN_RANGO} AND ${VIGENTE}
       GROUP BY pr.id
       ORDER BY unidades DESC, monto DESC, pr.id
       LIMIT 5`,
      parametros,
    ),
    // un registro por cada día del rango, también los días sin ventas
    pool.query(
      `SELECT to_char(d.dia, 'YYYY-MM-DD') AS fecha,
              count(p.id)::int AS pedidos,
              COALESCE(sum(p.total), 0) AS total
       FROM generate_series($1::date, $2::date, interval '1 day') AS d (dia)
       LEFT JOIN pedidos p ON ${DIA_PEDIDO} = d.dia::date AND ${VIGENTE}
       GROUP BY d.dia
       ORDER BY d.dia`,
      parametros,
    ),
  ]);

  return {
    resumen: resumen.rows[0],
    porEstado: porEstado.rows,
    masVendidos: masVendidos.rows,
    porDia: porDia.rows,
  };
}

module.exports = { ventas };
