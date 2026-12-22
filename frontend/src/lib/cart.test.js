import assert from "node:assert/strict";
import test from "node:test";
import { demoProducts } from "../data/demo-catalog.js";
import { addCartItem, calculateCartSummary, countCartUnits, removeCartItem, updateCartItemQuantity, validateCartSelection } from "./cart.js";

const makeSelection = (overrides = {}) => ({
  productId: demoProducts[0].id,
  quantity: 1,
  specialInstructions: "",
  referenceFiles: [],
  ...overrides,
});

test("agrega líneas independientes incluso para el mismo producto y preserva personalizaciones y File", () => {
  const reference = { name: "referencia.png", type: "image/png", size: 128 };
  const first = addCartItem([], makeSelection({ quantity: 2, specialInstructions: "Azul", referenceFiles: [reference] }), demoProducts, () => "line-1");
  const second = addCartItem(first.items, makeSelection({ quantity: 1, specialInstructions: "Rosa" }), demoProducts, () => "line-2");
  assert.equal(second.items.length, 2);
  assert.notEqual(second.items[0].itemId, second.items[1].itemId);
  assert.equal(second.items[0].referenceFiles[0], reference);
  assert.equal(second.items[1].specialInstructions, "Rosa");
  assert.equal(countCartUnits(second.items), 3);
});

test("rechaza selección inválida, producto inexistente o no disponible", () => {
  assert.equal(validateCartSelection(makeSelection({ quantity: 21 }), demoProducts).valid, false);
  assert.equal(validateCartSelection(makeSelection({ specialInstructions: "x".repeat(501) }), demoProducts).valid, false);
  assert.equal(validateCartSelection(makeSelection({ referenceFiles: [{ name: "bad.gif", type: "image/gif", size: 5 }] }), demoProducts).valid, false);
  assert.equal(validateCartSelection(makeSelection({ productId: "missing" }), demoProducts).valid, false);
  assert.equal(validateCartSelection(makeSelection({ productId: "demo-product-05" }), demoProducts).valid, false);
  const rejected = addCartItem([], makeSelection({ productId: "demo-product-05" }), demoProducts, () => "unused");
  assert.equal(rejected.items.length, 0);
});

test("actualiza cantidad de una línea, limita valores y elimina solo identificador pedido", () => {
  const items = [
    { ...makeSelection(), itemId: "a" },
    { ...makeSelection({ productId: demoProducts[1].id }), itemId: "b" },
  ];
  assert.equal(updateCartItemQuantity(items, "a", "4")[0].quantity, 4);
  assert.equal(updateCartItemQuantity(items, "a", "999")[0].quantity, 20);
  assert.equal(updateCartItemQuantity(items, "a", "bad")[0].quantity, 1);
  assert.deepEqual(removeCartItem(items, "a"), [items[1]]);
});

test("calcula subtotal en unidades menores e informa por separado líneas con cotización", () => {
  const items = [
    { ...makeSelection({ quantity: 2 }), itemId: "priced" },
    { ...makeSelection({ productId: "demo-product-03", quantity: 3 }), itemId: "quote" },
  ];
  assert.deepEqual(calculateCartSummary(items, demoProducts), {
    subtotalAmount: demoProducts[0].priceAmount * 2,
    pricedLineCount: 1,
    quoteLineCount: 1,
    unitCount: 5,
  });
  assert.deepEqual(calculateCartSummary([], demoProducts), { subtotalAmount: 0, pricedLineCount: 0, quoteLineCount: 0, unitCount: 0 });
});