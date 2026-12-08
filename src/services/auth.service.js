const bcrypt = require("bcryptjs");
const { OAuth2Client } = require("google-auth-library");
const usuarios = require("../repositories/usuario.repository");
const { firmarToken } = require("../security/jwt");
const { errorHttp } = require("../utils/errores");
const config = require("../config/env");
const { validarRegistro } = require("../utils/validaciones");

const HASH_FALSO = bcrypt.hashSync("no-existe", 10);

async function iniciarSesion(cuerpo = {}) {
  const correo = String(cuerpo.correo ?? "")
    .trim()
    .toLowerCase();
  const contrasena = String(cuerpo.contrasena ?? "");
  if (!correo || !contrasena)
    throw errorHttp(400, "Ingresa correo y contraseña");

  const usuario = await usuarios.buscarPorCorreo(correo);
  const coincide = await bcrypt.compare(
    contrasena,
    usuario ? usuario.contrasena_hash : HASH_FALSO,
  );
  if (!usuario || !coincide || !usuario.activo)
    throw errorHttp(401, "Correo o contraseña incorrectos");

  return respuestaSesion(usuario);
}

// Misma respuesta para el login con contraseña y con Google
function respuestaSesion(usuario) {
  return {
    accessToken: firmarToken(usuario),
    tokenType: "Bearer",
    expiresIn: config.jwt.expira,
    usuario: {
      id: usuario.id,
      nombre: usuario.nombre,
      apellido: usuario.apellido,
      correo: usuario.correo,
      rol: usuario.rol,
    },
  };
}

let clienteGoogle;

// "Continuar con Google": el frontend manda el ID token (credential) que entregó Google.
// La librería revisa firma, emisor, vencimiento y que el token sea para nuestro ID de cliente.
// Se busca la cuenta por el correo verificado: si existe inicia sesión; si no, responde 404 con
// nombre, apellido y correo para que el frontend complete el registro.
async function iniciarSesionGoogle(cuerpo = {}) {
  if (!config.googleClientId)
    throw errorHttp(503, "El inicio de sesión con Google no está configurado");
  const credencial = cuerpo?.credential;
  if (typeof credencial !== "string" || !credencial)
    throw errorHttp(400, "Falta la credencial de Google");

  clienteGoogle ??= new OAuth2Client();
  let datos;
  try {
    const ticket = await clienteGoogle.verifyIdToken({
      idToken: credencial,
      audience: config.googleClientId,
    });
    datos = ticket.getPayload();
  } catch {
    throw errorHttp(401, "No se pudo verificar la cuenta de Google");
  }
  if (!datos?.email || !datos.email_verified)
    throw errorHttp(401, "Google no confirmó el correo de esta cuenta");

  const correo = datos.email.toLowerCase();
  const usuario = await usuarios.buscarPorCorreo(correo);
  if (!usuario)
    throw errorHttp(404, "No hay una cuenta con ese correo: completa tu registro", {
      nombre: datos.given_name ?? "",
      apellido: datos.family_name ?? "",
      correo,
    });
  if (!usuario.activo) throw errorHttp(401, "Tu cuenta está desactivada");

  return respuestaSesion(usuario);
}

async function registrarUsuario(cuerpo = {}, rol = "Cliente") {
  if (cuerpo === null || typeof cuerpo !== "object" || Array.isArray(cuerpo)) {
    throw errorHttp(400, "Los datos de registro deben ser un objeto");
  }

  const limpiarTexto = (valor) =>
    typeof valor === "string" ? valor.trim() : valor;

  const datos = {
    rut: limpiarTexto(cuerpo.rut),
    nombre: limpiarTexto(cuerpo.nombre),
    apellido: limpiarTexto(cuerpo.apellido),
    fechaNacimiento: limpiarTexto(cuerpo.fechaNacimiento),
    correo: limpiarTexto(cuerpo.correo),
    contrasena: cuerpo.contrasena,
    region: limpiarTexto(cuerpo.region),
    comuna: limpiarTexto(cuerpo.comuna),
    direccion: limpiarTexto(cuerpo.direccion),
  };

  if (typeof datos.rut === "string") datos.rut = datos.rut.toUpperCase();

  if (typeof datos.correo === "string")
    datos.correo = datos.correo.toLowerCase();

  const errores = validarRegistro(datos);

  if (Object.keys(errores).length > 0)
    throw errorHttp(400, "Revisa los datos del registro", errores);

  const contrasenaHash = await bcrypt.hash(datos.contrasena, 10);

  try {
    const usuario = await usuarios.crear(datos, contrasenaHash, rol);

    return {
      mensaje: "Usuario registrado correctamente",
      usuario,
    };
  } catch (error) {
    if (error.code === "23505")
      throw errorHttp(409, "El correo o RUN ya está registrado");

    throw error;
  }
}

module.exports = { iniciarSesion, iniciarSesionGoogle, registrarUsuario, HASH_FALSO };
