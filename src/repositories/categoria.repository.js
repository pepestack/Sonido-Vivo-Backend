const pool = require("../config/db");

async function listar() {
  const { rows } = await pool.query(
    `SELECT id, nombre FROM categorias WHERE activo ORDER BY id`,
  );
  return rows;
}

async function listarConInactivas() {
  const { rows } = await pool.query(`SELECT id, nombre, activo FROM categorias ORDER BY id`);
  return rows;
}

async function buscarPorId(id) {
  const { rows } = await pool.query(
    `SELECT id, nombre FROM categorias WHERE id = $1 AND activo`,
    [id],
  );
  return rows[0] ?? null;
}

async function crear(nombre) {
  const { rows } = await pool.query(
    `INSERT INTO categorias (nombre) VALUES ($1) RETURNING id, nombre`,
    [nombre],
  );
  return rows[0];
}

async function reactivar(id, nombre) {
  const { rows } = await pool.query(
    `UPDATE categorias SET nombre = $2, activo = TRUE WHERE id = $1 RETURNING id, nombre`,
    [id, nombre],
  );
  return rows[0];
}

async function actualizar(id, nombre) {
  const { rows } = await pool.query(
    `UPDATE categorias SET nombre = $2 WHERE id = $1 AND activo RETURNING id, nombre`,
    [id, nombre],
  );
  return rows[0] ?? null;
}

async function desactivarSinProductos(id) {
  const { rowCount } = await pool.query(
    `UPDATE categorias SET activo = FALSE
     WHERE id = $1 AND activo
       AND NOT EXISTS (SELECT 1 FROM productos WHERE categoria_id = $1 AND activo)`,
    [id],
  );
  return rowCount > 0;
}

module.exports = {
  listar, listarConInactivas, buscarPorId, crear, reactivar, actualizar, desactivarSinProductos,
};
