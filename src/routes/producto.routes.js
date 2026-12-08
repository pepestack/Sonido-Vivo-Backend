const router = require("express").Router();
const productoController = require("../controllers/producto.controller");
const { autenticar, autorizar } = require("../middlewares/autenticacion");

const soloPersonal = autorizar("Administrador", "Vendedor");
const gestionar = [autenticar, soloPersonal];

// El catálogo es público, pero el listado de stock crítico (?critico=...) es solo para el personal
function personalSiCritico(req, res, next) {
  if (req.query.critico === undefined) return next();
  return autenticar(req, res, (error) => (error ? next(error) : soloPersonal(req, res, next)));
}

router.get("/", personalSiCritico, productoController.listar);
router.get("/:id", productoController.obtener);

router.post("/", gestionar, productoController.crear);
router.put("/:id", gestionar, productoController.actualizar);
router.delete("/:id", autenticar, autorizar("Administrador"), productoController.eliminar);

module.exports = router;
