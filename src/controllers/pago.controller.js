const pagoService = require("../services/pago.service");
const config = require("../config/env");

// Webpay devuelve al navegador del comprador aquí; tras registrar el resultado se lo lleva a la
// página de resultado del frontend. 303: el navegador sigue con GET aunque Webpay haya usado POST.
async function retornoWebpay(req, res) {
  const { pedidoId, estado } = await pagoService.retornoWebpay({ ...req.query, ...req.body });
  const parametros = new URLSearchParams({ estado });
  if (pedidoId) parametros.set("pedido", String(pedidoId));
  res.redirect(303, `${config.urlFrontend}/pago/resultado?${parametros}`);
}

module.exports = { retornoWebpay };
