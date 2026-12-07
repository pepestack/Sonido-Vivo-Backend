const categorias = require("../repositories/categoria.repository");
const { parsearId } = require("../utils/validaciones");
const { errorHttp } = require("../utils/errores");

const LARGO_MAXIMO = 50;

const generarValor = (nombre) =>
  nombre
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

function leerNombre(cuerpo) {
  const nombre = typeof cuerpo?.nombre === "string" ? cuerpo.nombre.trim() : "";
  let error = "";
  if (nombre === "" || nombre.length > LARGO_MAXIMO)
    error = `Nombre requerido (máx. ${LARGO_MAXIMO})`;
  else if (generarValor(nombre) === "") error = "Usa al menos una letra o un número";

  if (error) throw errorHttp(400, "Revisa los datos de la categoría", { nombre: error });
  return nombre;
}

function nombreRepetido(mensaje = "Ya existe una categoría con ese nombre") {
  return errorHttp(409, mensaje, { nombre: mensaje });
}

async function buscarEquivalente(nombre, idExcluido = null) {
  const valor = generarValor(nombre);
  const iguales = (await categorias.listarConInactivas()).filter(
    (categoria) => categoria.id !== idExcluido && generarValor(categoria.nombre) === valor,
  );
  return iguales.find((categoria) => categoria.activo) ?? iguales[0] ?? null;
}

async function guardar(operacion) {
  try {
    return await operacion();
  } catch (error) {
    throw error.code === "23505" ? nombreRepetido() : error;
  }
}

async function listar() {
  return categorias.listar();
}

async function obtener(id) {
  const categoria = await categorias.buscarPorId(parsearId(id));
  if (!categoria) throw errorHttp(404, "Categoría no encontrada");
  return categoria;
}

async function crear(cuerpo) {
  const nombre = leerNombre(cuerpo);
  const existente = await buscarEquivalente(nombre);
  if (existente?.activo) throw nombreRepetido();
  return guardar(() =>
    existente ? categorias.reactivar(existente.id, nombre) : categorias.crear(nombre),
  );
}

async function actualizar(id, cuerpo) {
  const idCategoria = parsearId(id);
  const nombre = leerNombre(cuerpo);
  await obtener(idCategoria);

  const existente = await buscarEquivalente(nombre, idCategoria);
  if (existente?.activo) throw nombreRepetido();
  if (existente)
    throw nombreRepetido("Ese nombre es de una categoría eliminada: créala de nuevo para reactivarla");

  const categoria = await guardar(() => categorias.actualizar(idCategoria, nombre));
  if (!categoria) throw errorHttp(404, "Categoría no encontrada");
  return categoria;
}

async function eliminar(id) {
  const idCategoria = parsearId(id);
  if (await categorias.desactivarSinProductos(idCategoria)) return;
  await obtener(idCategoria);
  throw errorHttp(409, "No se puede eliminar una categoría con productos");
}

module.exports = { listar, obtener, crear, actualizar, eliminar };
