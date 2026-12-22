import test from "node:test";
import assert from "node:assert/strict";
import { demoProducts } from "../data/demo-catalog.js";
import { getProductBySlug } from "./catalog.js";
import {
  ACCEPTED_REFERENCE_TYPES,
  MAX_INSTRUCTIONS_LENGTH,
  MAX_QUANTITY,
  MAX_REFERENCE_FILE_BYTES,
  MAX_REFERENCE_FILES,
  createCustomizationSelection,
  normalizeQuantity,
  referenceFileIdentity,
  releaseReferencePreviews,
  removeReferenceFile,
  selectReferenceFiles,
  validateInstructions,
  validateReferenceFile,
} from "./customization.js";

const file = (name, type = "image/jpeg", size = 1024, lastModified = 1) => ({ name, type, size, lastModified });

test("resuelve producto por slug exacto sin alterar catálogo", () => {
  const product = getProductBySlug(demoProducts, "torta-cacao-demo");
  assert.equal(product.id, "demo-product-01");
  assert.equal(getProductBySlug(demoProducts, "no-existe"), null);
  assert.equal(getProductBySlug(demoProducts, " "), null);
  assert.equal(getProductBySlug(demoProducts, null), null);
});

test("normaliza cantidad entera entre 1 y 20 y conserva inválidos", () => {
  assert.equal(MAX_QUANTITY, 20);
  assert.equal(normalizeQuantity(1), 1);
  assert.equal(normalizeQuantity(0), 1);
  assert.equal(normalizeQuantity(900), 20);
  assert.equal(normalizeQuantity("3"), 3);
  assert.equal(normalizeQuantity("2.5", 4), 4);
  assert.equal(normalizeQuantity("", 6), 6);
  assert.equal(normalizeQuantity("", 22), 20);
  assert.equal(normalizeQuantity(Infinity, 7), 7);
});

test("valida indicaciones y máximo de caracteres", () => {
  assert.equal(validateInstructions("").valid, true);
  assert.equal(validateInstructions("detalle").valid, true);
  assert.equal(validateInstructions("x".repeat(MAX_INSTRUCTIONS_LENGTH)).valid, true);
  assert.equal(validateInstructions("x".repeat(MAX_INSTRUCTIONS_LENGTH + 1)).valid, false);
  assert.equal(validateInstructions(null).valid, false);
});

test("valida tipo y tamaño de imagen de referencia", () => {
  assert.deepEqual(ACCEPTED_REFERENCE_TYPES, ["image/jpeg", "image/png", "image/webp"]);
  assert.equal(validateReferenceFile(file("a.jpg")).valid, true);
  assert.equal(validateReferenceFile(file("a.png", "image/png")).valid, true);
  assert.equal(validateReferenceFile(file("a.webp", "image/webp")).valid, true);
  assert.equal(validateReferenceFile(file("a.gif", "image/gif")).code, "invalid-type");
  assert.equal(validateReferenceFile(file("empty.jpg", "image/jpeg", 0)).code, "invalid-size");
  assert.equal(validateReferenceFile(file("large.jpg", "image/jpeg", MAX_REFERENCE_FILE_BYTES + 1)).code, "invalid-size");
  assert.equal(validateReferenceFile(file("limit.jpg", "image/jpeg", MAX_REFERENCE_FILE_BYTES)).valid, true);
  assert.equal(validateReferenceFile(null).valid, false);
});

test("selecciona máximo tres imágenes y detecta la misma referencia de archivo", () => {
  assert.equal(MAX_REFERENCE_FILES, 3);
  const selected = selectReferenceFiles([], [file("a.jpg"), file("b.jpg"), file("c.jpg"), file("d.jpg")]);
  assert.equal(selected.files.length, 3);
  assert.match(selected.messages[0], /hasta 3 imágenes/);
  const duplicate = selectReferenceFiles(selected.files, [selected.files[0].file]);
  assert.equal(duplicate.files.length, 3);
  assert.match(duplicate.messages[0], /misma selección/);
});

test("permite retirar archivos y liberar URL temporales", () => {
  const files = [
    { identity: "one", previewUrl: "blob:one" },
    { identity: "two", previewUrl: "blob:two" },
  ];
  assert.deepEqual(removeReferenceFile(files, "one"), [files[1]]);
  const revoked = [];
  releaseReferencePreviews(files, (url) => revoked.push(url));
  assert.deepEqual(revoked, ["blob:one", "blob:two"]);
  const sameFile = file("x.png", "image/png", 12, 9);
  assert.equal(referenceFileIdentity(sameFile), referenceFileIdentity(sameFile));
  assert.notEqual(referenceFileIdentity(sameFile), referenceFileIdentity(file("x.png", "image/png", 12, 9)));
  const oneFile = file("duplicate.jpg");
  const otherFile = file("duplicate.jpg");
  const sameMetadata = selectReferenceFiles([], [oneFile, otherFile]);
  assert.equal(sameMetadata.files.length, 2);
});

test("crea selección conceptual local sin persistencia", () => {
  const chosenFile = file("idea.png", "image/png");
  const selection = createCustomizationSelection({
    productId: "product-1",
    quantity: 3,
    specialInstructions: "Texto de prueba",
    referenceFiles: [{ file: chosenFile }],
  });
  assert.deepEqual(selection, {
    productId: "product-1",
    quantity: 3,
    specialInstructions: "Texto de prueba",
    referenceFiles: [chosenFile],
  });
  assert.equal(Object.keys(selection).some((key) => /storage|upload|request/i.test(key)), false);
});
