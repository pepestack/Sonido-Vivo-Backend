const reportes = require("../repositories/reporte.repository");
const { ESTADOS } = require("./pedido.service");
const { errorHttp } = require("../utils/errores");

// Las fechas se interpretan en la hora de Chile, igual que el día de cada pedido.
const ZONA_HORARIA = "America/Santiago";
const DIAS_POR_DEFECTO = 30;
const DIAS_MAXIMOS = 366;
const MS_POR_DIA = 24 * 60 * 60 * 1000;

// "en-CA" da el formato AAAA-MM-DD
const hoyEnChile = () =>
  new Intl.DateTimeFormat("en-CA", { timeZone: ZONA_HORARIA }).format(new Date());

const aFecha = (texto) => new Date(`${texto}T00:00:00Z`);

function sumarDias(texto, dias) {
  const fecha = aFecha(texto);
  fecha.setUTCDate(fecha.getUTCDate() + dias);
  return fecha.toISOString().slice(0, 10);
}

// AAAA-MM-DD y una fecha que existe (rechaza 2026-02-30)
function fechaValida(valor) {
  if (typeof valor !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(valor)) return false;
  const fecha = aFecha(valor);
  return !Number.isNaN(fecha.getTime()) && fecha.toISOString().slice(0, 10) === valor;
}

// Sin fechas: los últimos 30 días hasta hoy. Solo con desde: hasta hoy.
// Solo con hasta: los 30 días que terminan ese día.
function rangoDeFechas(query = {}) {
  const errores = {};
  if (query.desde !== undefined && !fechaValida(query.desde))
    errores.desde = "Usa una fecha válida con el formato AAAA-MM-DD";
  if (query.hasta !== undefined && !fechaValida(query.hasta))
    errores.hasta = "Usa una fecha válida con el formato AAAA-MM-DD";
  if (Object.keys(errores).length > 0) throw errorHttp(400, "Revisa el rango de fechas", errores);

  const hasta = query.hasta ?? hoyEnChile();
  const desde = query.desde ?? sumarDias(hasta, -(DIAS_POR_DEFECTO - 1));
  const dias = (aFecha(hasta) - aFecha(desde)) / MS_POR_DIA + 1;

  if (dias < 1)
    throw errorHttp(400, "Revisa el rango de fechas", {
      desde: "La fecha desde no puede ser posterior a hasta",
    });
  if (dias > DIAS_MAXIMOS)
    throw errorHttp(400, "Revisa el rango de fechas", {
      hasta: `El rango puede tener como máximo ${DIAS_MAXIMOS} días`,
    });
  return { desde, hasta };
}

async function ventas(query) {
  const { desde, hasta } = rangoDeFechas(query);
  const datos = await reportes.ventas(desde, hasta);

  const totalVendido = Number(datos.resumen.totalVendido);
  const pedidosVigentes = datos.resumen.pedidosVigentes;
  // todos los estados aparecen, aunque no tengan pedidos en el rango
  const porEstado = Object.fromEntries(Object.values(ESTADOS).map((estado) => [estado, 0]));
  for (const fila of datos.porEstado) porEstado[ESTADOS[fila.estado]] = fila.cantidad;

  return {
    desde,
    hasta,
    resumen: {
      pedidos: datos.resumen.pedidos,
      pedidosVigentes,
      totalVendido,
      ticketPromedio: pedidosVigentes > 0 ? Math.round(totalVendido / pedidosVigentes) : 0,
      unidadesVendidas: Number(datos.resumen.unidadesVendidas),
    },
    porEstado,
    masVendidos: datos.masVendidos.map((fila) => ({
      codigo: fila.codigo,
      nombre: fila.nombre,
      unidades: Number(fila.unidades),
      monto: Number(fila.monto),
    })),
    ventasPorDia: datos.porDia.map((fila) => ({
      fecha: fila.fecha,
      pedidos: fila.pedidos,
      total: Number(fila.total),
    })),
  };
}

module.exports = { ventas };
