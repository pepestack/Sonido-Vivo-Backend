const pedidos = require("../repositories/pedido.repository");
const webpay = require("./webpay.service");

// Los tokens de Webpay son de 64 caracteres alfanuméricos; cualquier otra cosa se ignora
const leerToken = (valor) => (typeof valor === "string" && /^\w{1,64}$/.test(valor) ? valor : null);

// "SV12" -> 12 (orden de compra que la API le dio a Transbank)
const idDesdeOrden = (valor) => {
  const coincidencia = /^SV(\d{1,10})$/.exec(typeof valor === "string" ? valor : "");
  return coincidencia ? Number(coincidencia[1]) : null;
};

// Un pago rechazado o abandonado anula el pedido y devuelve el stock reservado
async function rechazar(db, pedido) {
  await pedidos.registrarPago(db, pedido.id, "rechazado");
  if (pedido.estado === "pendiente") await pedidos.cancelar(db, pedido.id, pedido.inventario_descontado, null);
}

// Retorno normal (token_ws): se confirma con Transbank, nunca se confía en lo que trae la URL
async function confirmar(token) {
  return pedidos.enTransaccion(async (db) => {
    const pedido = await pedidos.bloquearPorTokenPago(db, token);
    if (!pedido) return { pedidoId: null, estado: "desconocido" };
    // ya procesado (el comprador recargó o volvió dos veces): se informa lo guardado
    if (pedido.pago_estado !== "pendiente") return { pedidoId: pedido.id, estado: pedido.pago_estado };

    const resultado = await webpay.confirmar(token);
    if (!resultado) return { pedidoId: pedido.id, estado: "pendiente" };
    if (resultado.aprobado && resultado.monto === pedido.total) {
      await pedidos.registrarPago(db, pedido.id, "aprobado", resultado.autorizacion);
      return { pedidoId: pedido.id, estado: "aprobado" };
    }
    await rechazar(db, pedido);
    return { pedidoId: pedido.id, estado: "rechazado" };
  });
}

// El comprador anuló en Webpay (TBK_TOKEN): solo se acepta si el token es el de ese pedido
async function anular(token) {
  return pedidos.enTransaccion(async (db) => {
    const pedido = await pedidos.bloquearPorTokenPago(db, token);
    if (!pedido) return { pedidoId: null, estado: "desconocido" };
    if (pedido.pago_estado === "pendiente") await rechazar(db, pedido);
    return { pedidoId: pedido.id, estado: pedido.pago_estado === "aprobado" ? "aprobado" : "rechazado" };
  });
}

// datos: query y cuerpo del retorno juntos (Webpay vuelve por GET o por POST según el caso)
async function retornoWebpay(datos = {}) {
  const tokenPago = leerToken(datos.token_ws);
  if (tokenPago) return confirmar(tokenPago);
  const tokenAnulado = leerToken(datos.TBK_TOKEN);
  if (tokenAnulado) return anular(tokenAnulado);
  // Tiempo agotado: Webpay no envía token, así que no se puede comprobar de quién es el pedido.
  // Queda pendiente: no se despacha sin pago y el administrador puede cancelarlo.
  return { pedidoId: idDesdeOrden(datos.TBK_ORDEN_COMPRA), estado: "pendiente" };
}

module.exports = { retornoWebpay };
