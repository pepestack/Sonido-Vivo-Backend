const reporteService = require("../services/reporte.service");

async function ventas(req, res) {
  res.status(200).json(await reporteService.ventas(req.query));
}

module.exports = { ventas };
