import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const source = await readFile(new URL("../components/admin-catalog-dashboard.js", import.meta.url), "utf8");

test("bandeja renderiza avance, filtros combinables, búsqueda y selector de un producto", () => {
  assert.match(source, /Descripciones preliminares: \{editorialProgress\.withDescription\} de \{editorialProgress\.total\}/);
  assert.match(source, /Pendientes: \{editorialProgress\.pending\}/);
  assert.match(source, /value=\{editorialCategory\}/);
  assert.match(source, /value=\{editorialStatus\}/);
  assert.match(source, /type="search" value=\{editorialSearch\}/);
  assert.match(source, /filterEditorialProducts\(editorialProducts, \{ category: editorialCategory, status: editorialStatus, search: editorialSearch \}\)/);
  assert.match(source, /filteredEditorialProducts\.map\(/);
  assert.doesNotMatch(source, /renderProductCard/);
});

test("editor único ofrece guardar, cancelar y limpiar sin tocar campos aprobados", () => {
  assert.match(source, /updateAdminEditorialDescription\(product\.id, value \|\| null, csrfToken, \{ signal: controller\.signal \}\)/);
  assert.match(source, /cancelEditorialEdit\(selectedEditorialProduct\)/);
  assert.match(source, /Limpiar descripción preliminar/);
  assert.match(source, /Descripción original aprobada \(solo lectura\)/);
  assert.match(source, /Alias aprobado \(solo lectura\)/);
  assert.match(source, /aprobados \(solo lectura\)/);
  assert.match(source, /No publicada · No aprobada/);
  assert.match(source, /El texto permanece en el formulario/);
  assert.match(source, /editorialSelectionRef\.current !== product\.id/);
  assert.match(source, /editorialSelectionRef\.current === product\.id/);
});

test("cancelar edición aborta la escritura y descarta resultado al filtrar o cambiar producto", () => {
  assert.match(source, /editorialRequests\.current\.get\(product\.id\)\?\.abort\(\)/);
  assert.match(source, /function clearEditorialSelection\(\)/);
  assert.match(source, /editorialRequests\.current\.get\(selectedId\)\?\.abort\(\)/);
  assert.match(source, /onChange=\{\(event\) => \{ setEditorialCategory\(event\.target\.value\); clearEditorialSelection\(\); \}\}/);
  assert.match(source, /onChange=\{\(event\) => \{ setEditorialStatus\(event\.target\.value\); clearEditorialSelection\(\); \}\}/);
  assert.match(source, /setEditorialSearch\(event\.target\.value\); clearEditorialSelection\(\);/);
  assert.match(source, /Siguiente producto pendiente:/);
});
