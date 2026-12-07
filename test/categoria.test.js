const assert = require("node:assert/strict");
const { test } = require("node:test");

process.env.JWT_SECRET = "clave-solo-para-pruebas-de-categorias";

const repositorio = require("../src/repositories/categoria.repository");
const categoriaService = require("../src/services/categoria.service");
const openapi = require("../src/docs/openapi");

const guardadas = [
  { id: 1, nombre: "Baterías", activo: true },
  { id: 2, nombre: "Micrófonos", activo: true },
  { id: 3, nombre: "Vientos", activo: false },
];

function simular(t, metodos) {
  t.mock.method(repositorio, "listarConInactivas", async () => guardadas);
  t.mock.method(repositorio, "buscarPorId", async (id) =>
    guardadas.find((categoria) => categoria.id === id && categoria.activo) ?? null,
  );
  for (const [nombre, implementacion] of Object.entries(metodos ?? {}))
    t.mock.method(repositorio, nombre, implementacion);
}

test("rechaza con 400 un nombre vacío, muy largo, sin letras ni números o que no es texto", async () => {
  for (const nombre of ["", "   ", "a".repeat(51), "---", 123, undefined])
    await assert.rejects(categoriaService.crear({ nombre }), { status: 400 });
  await assert.rejects(categoriaService.crear(undefined), { status: 400 });
});

test("crea la categoría con el nombre sin espacios sobrantes", async (t) => {
  simular(t, { crear: async (nombre) => ({ id: 4, nombre }) });
  assert.deepEqual(await categoriaService.crear({ nombre: "  Cuerdas " }), { id: 4, nombre: "Cuerdas" });
});

test("un nombre que solo cambia en tildes o mayúsculas está repetido", async (t) => {
  simular(t);
  await assert.rejects(categoriaService.crear({ nombre: "BATERIAS" }), { status: 409 });
  await assert.rejects(categoriaService.actualizar("2", { nombre: "baterias" }), { status: 409 });
});

test("crear una categoría eliminada la reactiva con el mismo id", async (t) => {
  simular(t, { reactivar: async (id, nombre) => ({ id, nombre }) });
  assert.deepEqual(await categoriaService.crear({ nombre: "vientos" }), { id: 3, nombre: "vientos" });
});

test("una categoría puede corregir las tildes de su propio nombre", async (t) => {
  simular(t, { actualizar: async (id, nombre) => ({ id, nombre }) });
  assert.deepEqual(await categoriaService.actualizar("1", { nombre: "Baterias" }), { id: 1, nombre: "Baterias" });
});

test("editar una categoría inexistente o eliminada devuelve 404", async (t) => {
  simular(t);
  await assert.rejects(categoriaService.actualizar("99", { nombre: "Otra" }), { status: 404 });
  await assert.rejects(categoriaService.actualizar("3", { nombre: "Otra" }), { status: 404 });
});

test("eliminar devuelve 409 si tiene productos y 404 si no existe", async (t) => {
  simular(t, { desactivarSinProductos: async () => false });
  await assert.rejects(categoriaService.eliminar("1"), { status: 409 });
  await assert.rejects(categoriaService.eliminar("99"), { status: 404 });
});

test("la documentación exige token para escribir y deja pública la lectura", () => {
  const coleccion = openapi.paths["/api/v1/categorias"];
  const detalle = openapi.paths["/api/v1/categorias/{id}"];
  for (const operacion of [coleccion.post, detalle.put, detalle.delete])
    assert.deepEqual(operacion.security, [{ bearerAuth: [] }]);
  assert.equal(coleccion.get.security, undefined);
  assert.ok(detalle.delete.responses[409]);
});
