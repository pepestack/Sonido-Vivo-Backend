const router = require("express").Router();
const categoriaController = require("../controllers/categoria.controller");
const { autenticar, autorizar } = require("../middlewares/autenticacion");

router.get("/", categoriaController.listar);
router.get("/:id", categoriaController.obtener);

const gestionar = [autenticar, autorizar("Administrador", "Vendedor")];

router.post("/", gestionar, categoriaController.crear);
router.put("/:id", gestionar, categoriaController.actualizar);
router.delete("/:id", autenticar, autorizar("Administrador"), categoriaController.eliminar);

module.exports = router;
