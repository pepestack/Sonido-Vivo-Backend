const categoriaService = require("../services/categoria.service");

async function listar(req, res) {
  res.status(200).json(await categoriaService.listar());
}

async function obtener(req, res) {
  res.status(200).json(await categoriaService.obtener(req.params.id));
}

async function crear(req, res) {
  res.status(201).json(await categoriaService.crear(req.body));
}

async function actualizar(req, res) {
  res.status(200).json(await categoriaService.actualizar(req.params.id, req.body));
}

async function eliminar(req, res) {
  await categoriaService.eliminar(req.params.id);
  res.status(204).end();
}

module.exports = { listar, obtener, crear, actualizar, eliminar };
