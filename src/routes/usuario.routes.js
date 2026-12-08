const router = require("express").Router();
const usuarioController = require("../controllers/usuario.controller");
const { autenticar, autorizar } = require("../middlewares/autenticacion");

// Perfil propio: cualquier rol con sesión. Van antes del filtro de Administrador
// (y antes de "/:id", que tomaría "me" como id).
router.get("/me", autenticar, usuarioController.obtenerPerfil);
router.put("/me", autenticar, usuarioController.actualizarPerfil);

router.use(autenticar, autorizar("Administrador"));

router.get("/", usuarioController.listar);
router.get("/:id", usuarioController.obtener);
router.post("/", usuarioController.crear);
router.put("/:id", usuarioController.actualizar);
router.delete("/:id", usuarioController.eliminar);

module.exports = router;
