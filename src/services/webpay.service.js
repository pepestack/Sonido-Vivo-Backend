const {
  Environment,
  IntegrationApiKeys,
  IntegrationCommerceCodes,
  Options,
  WebpayPlus,
} = require("transbank-sdk");
const config = require("../config/env");
const { errorHttp } = require("../utils/errores");

// Único lugar que habla con Transbank. Se usa el ambiente de integración (pruebas): el código de
// comercio y la llave son públicos y vienen en el SDK, no se cobra dinero real.
const transaccion = () =>
  new WebpayPlus.Transaction(
    new Options(IntegrationCommerceCodes.WEBPAY_PLUS, IntegrationApiKeys.WEBPAY, Environment.Integration),
  );

const urlRetorno = () => `${config.urlPublicaApi}/api/v1/pagos/webpay/retorno`;

// Orden de compra y sesión con los límites de Transbank (26 y 61 caracteres)
const ordenDeCompra = (pedidoId) => `SV${pedidoId}`;

// Crea la transacción; el navegador debe enviar el token (token_ws) por POST a la url devuelta
async function crearTransaccion(pedido) {
  try {
    const { token, url } = await transaccion().create(
      ordenDeCompra(pedido.id),
      `pedido-${pedido.id}`,
      pedido.total,
      urlRetorno(),
    );
    return { token, url };
  } catch (error) {
    console.error("Webpay create:", error.message);
    throw errorHttp(502, "No fue posible iniciar el pago con Webpay, inténtalo nuevamente");
  }
}

const autorizado = (respuesta) => respuesta?.status === "AUTHORIZED" && respuesta?.response_code === 0;

// El SDK no adjunta la respuesta HTTP al error: si el mensaje trae un código, Transbank sí respondió
// (ej. 422 por un pago no completado); si no, fue un problema de red.
const respondioTransbank = (error) => /status code \d{3}/.test(error?.message ?? "");

// Confirma el pago al volver de Webpay. Si commit falla (pago no completado o ya confirmado),
// se consulta el estado de la transacción. Devuelve { aprobado, monto, autorizacion }, o null
// si no se pudo contactar a Transbank (el pago queda pendiente).
async function confirmar(token) {
  let respuesta;
  try {
    respuesta = await transaccion().commit(token);
  } catch (errorCommit) {
    try {
      respuesta = await transaccion().status(token);
    } catch (errorEstado) {
      console.error("Webpay commit/status:", errorCommit.message, "|", errorEstado.message);
      return respondioTransbank(errorEstado) ? { aprobado: false } : null;
    }
  }
  return {
    aprobado: autorizado(respuesta),
    monto: respuesta?.amount,
    autorizacion: respuesta?.authorization_code ?? null,
  };
}

module.exports = { crearTransaccion, confirmar };
