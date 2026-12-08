const usuarios = require("../repositories/usuario.repository");
const authService = require("./auth.service");
const { validarRegistro, parsearId } = require("../utils/validaciones");
const { errorHttp } = require("../utils/errores");

const ROLES = ["Administrador", "Vendedor", "Cliente"];

const limpiar = (valor) => (typeof valor === "string" ? valor.trim() : valor);

async function listar() {
  return usuarios.listar();
}

async function obtener(id) {
  const usuario = await usuarios.buscarPorId(parsearId(id));
  if (!usuario) throw errorHttp(404, "Usuario no encontrado");
  return usuario;
}

async function crear(cuerpo = {}) {
  if (!ROLES.includes(cuerpo.rol))
    throw errorHttp(400, "Revisa los datos", { rol: "Rol inválido" });
  return authService.registrarUsuario(cuerpo, cuerpo.rol);
}

async function actualizar(id, cuerpo = {}, solicitante = {}) {
  const idUsuario = parsearId(id);
  const datos = {
    nombre: limpiar(cuerpo.nombre),
    apellido: limpiar(cuerpo.apellido),
    fechaNacimiento: limpiar(cuerpo.fechaNacimiento),
    correo:
      typeof cuerpo.correo === "string"
        ? cuerpo.correo.trim().toLowerCase()
        : cuerpo.correo,
    region: limpiar(cuerpo.region),
    comuna: limpiar(cuerpo.comuna),
    direccion: limpiar(cuerpo.direccion),
    rol: cuerpo.rol,
    activo: cuerpo.activo, // opcional: true reactiva, false desactiva
  };

  const errores = validarRegistro(datos);
  delete errores.rut; // el RUN no se modifica
  delete errores.contrasena; // la contraseña no se cambia aquí
  if (!ROLES.includes(datos.rol)) errores.rol = "Rol inválido";
  if (datos.activo !== undefined && typeof datos.activo !== "boolean")
    errores.activo = "activo debe ser true o false";

  if (Object.keys(errores).length > 0)
    throw errorHttp(400, "Revisa los datos", errores);

  // Evita que el administrador se quite a sí mismo el acceso.
  if (idUsuario === solicitante.id && datos.rol !== solicitante.rol)
    throw errorHttp(409, "No puedes cambiar tu propio rol");
  if (idUsuario === solicitante.id && datos.activo === false)
    throw errorHttp(409, "No puedes desactivar tu propia cuenta");

  try {
    const usuario = await usuarios.actualizar(idUsuario, datos);
    if (!usuario) throw errorHttp(404, "Usuario no encontrado");
    return usuario;
  } catch (error) {
    if (error.code === "23505")
      throw errorHttp(409, "El correo ya está registrado");
    throw error;
  }
}

// Perfil propio: cualquier rol con sesión. Solo cambia los datos personales;
// el rol, el estado (activo), el RUN y la contraseña quedan como están aunque vengan en el cuerpo.
async function obtenerPerfil(solicitante) {
  return obtener(solicitante.id);
}

async function actualizarPerfil(solicitante, cuerpo = {}) {
  const actual = await obtener(solicitante.id);
  const datos = {
    nombre: limpiar(cuerpo.nombre),
    apellido: limpiar(cuerpo.apellido),
    fechaNacimiento: limpiar(cuerpo.fechaNacimiento),
    correo:
      typeof cuerpo.correo === "string"
        ? cuerpo.correo.trim().toLowerCase()
        : cuerpo.correo,
    region: limpiar(cuerpo.region),
    comuna: limpiar(cuerpo.comuna),
    direccion: limpiar(cuerpo.direccion),
    rol: actual.rol,
  };

  const errores = validarRegistro(datos);
  delete errores.rut;
  delete errores.contrasena;
  if (Object.keys(errores).length > 0)
    throw errorHttp(400, "Revisa los datos", errores);

  try {
    const usuario = await usuarios.actualizar(actual.id, datos);
    if (!usuario) throw errorHttp(404, "Usuario no encontrado");
    return usuario;
  } catch (error) {
    if (error.code === "23505")
      throw errorHttp(409, "El correo ya está registrado");
    throw error;
  }
}

async function eliminar(id, solicitante = {}) {
  const idUsuario = parsearId(id);
  if (idUsuario === solicitante.id)
    throw errorHttp(409, "No puedes desactivar tu propia cuenta");

  const desactivado = await usuarios.desactivar(idUsuario);
  if (!desactivado) throw errorHttp(404, "Usuario no encontrado");
}

module.exports = {
  listar, obtener, crear, actualizar, eliminar, obtenerPerfil, actualizarPerfil,
};
