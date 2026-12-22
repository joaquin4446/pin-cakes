import {
  MAX_QUANTITY,
  createCustomizationSelection,
  normalizeQuantity,
  validateInstructions,
  validateReferenceFile,
} from "./customization.js";

export function validateCartSelection(selection, products) {
  const product = products.find(({ id }) => id === selection?.productId);
  if (!product) return { valid: false, message: "No encontramos este producto de demostración." };
  if (product.availability === "unavailable") {
    return { valid: false, message: "Este producto no está disponible para añadir a la vista previa del carrito." };
  }

  const quantity = Number(selection.quantity);
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > MAX_QUANTITY) {
    return { valid: false, message: `La cantidad debe ser un número entero entre 1 y ${MAX_QUANTITY}.` };
  }
  const instructions = validateInstructions(selection.specialInstructions);
  if (!instructions.valid) return instructions;
  if (!Array.isArray(selection.referenceFiles) || selection.referenceFiles.length > 3) {
    return { valid: false, message: "Puedes adjuntar hasta 3 imágenes de referencia." };
  }
  for (const file of selection.referenceFiles) {
    const result = validateReferenceFile(file);
    if (!result.valid) return result;
  }
  return { valid: true, message: "", product };
}

export function addCartItem(items, selection, products, createId = () => globalThis.crypto.randomUUID()) {
  const validation = validateCartSelection(selection, products);
  if (!validation.valid) return { items, result: validation };

  const normalized = createCustomizationSelection({
    ...selection,
    referenceFiles: selection.referenceFiles.map((file) => ({ file })),
    quantity: normalizeQuantity(selection.quantity),
  });
  const safeSelection = { ...normalized, referenceFiles: [...selection.referenceFiles] };
  const item = { ...safeSelection, cartProduct: validation.product, itemId: createId() };
  return { items: [...items, item], result: { valid: true, message: "Producto añadido a la vista previa del carrito.", item } };
}

export function updateCartItemQuantity(items, itemId, value) {
  return items.map((item) => item.itemId === itemId
    ? { ...item, quantity: normalizeQuantity(value, item.quantity) }
    : item);
}

export function removeCartItem(items, itemId) {
  return items.filter((item) => item.itemId !== itemId);
}

export function countCartUnits(items) {
  return items.reduce((total, item) => total + item.quantity, 0);
}

export function calculateCartSummary(items, products) {
  let subtotalAmount = 0;
  let pricedLineCount = 0;
  let quoteLineCount = 0;
  for (const item of items) {
    const product = item.cartProduct ?? products.find(({ id }) => id === item.productId);
    if (Number.isSafeInteger(product?.priceAmount) && product.priceAmount >= 0) {
      subtotalAmount += product.priceAmount * item.quantity;
      pricedLineCount += 1;
    } else {
      quoteLineCount += 1;
    }
  }
  return { subtotalAmount, pricedLineCount, quoteLineCount, unitCount: countCartUnits(items) };
}