import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const source = await readFile(new URL("../components/admin-catalog-dashboard.js", import.meta.url), "utf8");

test("bandeja renderiza avance, filtros combinables, búsqueda y selector de un producto", () => {
  assert.match(source, /Descripciones preliminares: \{editorialProgress\.drafted\} de \{editorialIntegrity\.expectedTotal\}/);
  assert.match(source, /Pendientes: \{editorialProgress\.pending\}/);
  assert.match(source, /value=\{editorialCategory\}/);
  assert.match(source, /value=\{editorialStatus\}/);
  assert.match(source, /type="search" value=\{editorialSearch\}/);
  assert.match(source, /filterEditorialProducts\(editorialProducts, \{ category: editorialCategory, status: editorialStatus, search: editorialSearch \}\)/);
  assert.match(source, /inspectApprovedEditorialCatalog\(hierarchyState\.items\)/);
  assert.match(source, /Las coincidencias ambiguas no se pueden editar/);
  assert.match(source, /El texto del editor se conserva, pero la edición queda bloqueada/);
    assert.match(source, /El producto seleccionado ya no aparece en el catálogo actualizado./);
  assert.match(source, /Reintentar lectura/);
  assert.match(source, /filteredEditorialProducts\.map\(/);
  assert.doesNotMatch(source, /renderProductCard/);
});

test("editor único ofrece guardar, cancelar y limpiar sin tocar campos aprobados", () => {
  assert.match(source, /persistEditorialDescriptionIfChanged\(/);
  assert.match(source, /updateAdminEditorialDescription\(product\.id, value, csrfToken, \{ signal: controller\.signal \}\)/);
  assert.match(source, /No hay cambios para guardar/);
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

test("cancelar restaura el persistido y selección conserva guards de requests y cambios locales", () => {
  assert.match(source, /editorialRequests\.current\.get\(product\.id\)\?\.abort\(\)/);
  assert.match(source, /setEditorialForm\(product\.editorial_description_draft \|\| ""\)/);
  assert.match(source, /resolveEditorialProductSelection\(/);
  assert.match(source, /window\.confirm\("Hay cambios sin guardar/);
  assert.match(source, /setEditorialCategory\(event\.target\.value\)/);
  assert.match(source, /setEditorialStatus\(event\.target\.value\)/);
  assert.match(source, /setEditorialSearch\(event\.target\.value\)/);
  assert.doesNotMatch(source, /setEditorialSearch\(event\.target\.value\);\s*clearEditorialSelection/);
  assert.match(source, /if \(editorialBusy \|\| product\.integrityAmbiguous\) return false/);
  assert.match(source, /Siguiente producto pendiente:/);
});

test("foto privada solo previsualiza al seleccionar y requiere guardar explícito", () => {
  const panel = source.slice(source.indexOf("function AdminPrimaryPhotoPanel"), source.indexOf("export default function AdminCatalogDashboard"));
  const chooseHandler = panel.slice(panel.indexOf("async function choosePhoto"), panel.indexOf("async function saveSelection"));
  assert.doesNotMatch(chooseHandler, /uploadAdminPrimaryPhoto\(/);
  assert.match(chooseHandler, /URL\.createObjectURL\(file\)/);
  assert.match(panel, /async function saveSelection\(/);
  assert.match(panel, /onClick=\{saveSelection\}/);
  assert.match(panel, /Guardar fotografía/);
  assert.match(panel, /Cancelar/);
  assert.match(panel, /URL\.revokeObjectURL\(selectionUrlRef\.current\)/);
  assert.match(panel, /La foto guardada anteriormente se conserva/);
  assert.match(panel, /disabled=\{busy \|\| Boolean\(selection\)\}/);
});
