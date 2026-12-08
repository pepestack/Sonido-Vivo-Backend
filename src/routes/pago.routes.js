const express = require("express");
const pagoController = require("../controllers/pago.controller");

const router = express.Router();

// Retorno de Webpay: lo llama el navegador del comprador redirigido por Transbank, por GET o por
// POST con un formulario (por eso urlencoded). Es público, como la compra de invitados.
router.all(
  "/webpay/retorno",
  express.urlencoded({ extended: false }),
  pagoController.retornoWebpay,
);

module.exports = router;
