const router = require("express").Router();
const reporteController = require("../controllers/reporte.controller");
const { autenticar, autorizar } = require("../middlewares/autenticacion");

// Los reportes son solo para el personal de la tienda
router.use(autenticar, autorizar("Administrador", "Vendedor"));

router.get("/ventas", reporteController.ventas);

module.exports = router;
