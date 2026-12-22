"use client";

import { useId, useState } from "react";
import {
  MAX_INSTRUCTIONS_LENGTH,
  MAX_QUANTITY,
  createCustomizationSelection,
  normalizeQuantity,
  validateInstructions,
} from "@/lib/customization";
import ReferenceImagePicker from "@/components/reference-image-picker";
import { useCart } from "@/context/cart-context";

export default function ProductCustomizationForm({ product }) {
  const quantityId = useId();
  const instructionsId = useId();
  const instructionsHelpId = useId();
  const instructionsErrorId = useId();
  const [quantity, setQuantity] = useState(1);
  const [quantityInput, setQuantityInput] = useState("1");
  const [instructions, setInstructions] = useState("");
  const [referenceFiles, setReferenceFiles] = useState([]);
  const [quantityMessage, setQuantityMessage] = useState("");
  const [instructionsMessage, setInstructionsMessage] = useState("");
  const [cartMessage, setCartMessage] = useState("");
  const { addItem } = useCart();
  const isUnavailable = product.availability === "unavailable";

  function setSafeQuantity(value) {
    const next = normalizeQuantity(value, quantity);
    setQuantity(next);
    setQuantityInput(String(next));
    setQuantityMessage(value === "" || !Number.isInteger(Number(value)) || Number(value) !== next
      ? `La cantidad debe ser un número entero entre 1 y ${MAX_QUANTITY}. Se usa ${next}.`
      : "");
  }

  function handleInstructionsChange(event) {
    const value = event.target.value;
    setInstructions(value);
    setInstructionsMessage(validateInstructions(value).message);
  }

  const conceptualSelection = createCustomizationSelection({
    productId: product.id,
    quantity,
    specialInstructions: instructions,
    referenceFiles,
  });

  function handleAddToCart() {
    const validation = validateInstructions(instructions);
    if (!validation.valid) {
      setInstructionsMessage(validation.message);
      setCartMessage("Revisa las indicaciones antes de continuar.");
      return;
    }
    const result = addItem(conceptualSelection, product);
    setCartMessage(result.message);
  }

  return (
    <section aria-labelledby="customization-title" className="rounded-4xl border border-brand-ink/10 bg-white/85 p-5 shadow-[0_16px_45px_rgba(109,64,81,0.06)] sm:p-7">
      <p className="eyebrow">Vista previa · demostración</p>
      <h2 className="mt-3 font-serif text-2xl font-semibold text-brand-ink" id="customization-title">Personaliza tu pedido</h2>
      <p className="mt-2 text-sm leading-6 text-brand-ink/75">Prueba los controles. Ningún dato se guarda ni se envía.</p>

      <div className="mt-6 grid gap-6">
        <div>
          <label className="mb-2 block text-sm font-semibold text-brand-ink" htmlFor={quantityId}>Cantidad</label>
          <div className="flex max-w-xs items-center gap-2">
            <button aria-label="Disminuir cantidad" className="button-secondary grid min-h-12 min-w-12 place-items-center p-2 text-xl" disabled={quantity <= 1} onClick={() => setSafeQuantity(quantity - 1)} type="button">−</button>
            <input
              aria-describedby={quantityMessage ? `${quantityId}-message` : `${quantityId}-help`}
              aria-label="Cantidad del producto"
              className="min-h-12 w-24 rounded-2xl border border-brand-ink/20 bg-white px-3 text-center font-semibold text-brand-ink focus-visible:outline-2 focus-visible:outline-brand-ink"
              id={quantityId}
              inputMode="numeric"
              max={MAX_QUANTITY}
              min="1"
              onBlur={() => setSafeQuantity(quantityInput)}
              onChange={(event) => setQuantityInput(event.target.value)}
              onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); setSafeQuantity(quantityInput); } }}
              type="number"
              value={quantityInput}
            />
            <button aria-label="Aumentar cantidad" className="button-secondary grid min-h-12 min-w-12 place-items-center p-2 text-xl" disabled={quantity >= MAX_QUANTITY} onClick={() => setSafeQuantity(quantity + 1)} type="button">+</button>
          </div>
          <p className="mt-2 text-xs leading-5 text-brand-ink/70" id={`${quantityId}-help`}>Entre 1 y {MAX_QUANTITY} unidades en esta demostración.</p>
          <p aria-live="polite" className="mt-1 min-h-5 text-sm text-amber-900" id={`${quantityId}-message`} role="status">{quantityMessage}</p>
        </div>

        <div>
          <label className="mb-2 block text-sm font-semibold text-brand-ink" htmlFor={instructionsId}>Indicaciones especiales</label>
          <textarea
            aria-describedby={`${instructionsHelpId} ${instructionsErrorId}`}
            className="min-h-32 w-full resize-y rounded-2xl border border-brand-ink/20 bg-white px-4 py-3 text-sm leading-6 text-brand-ink focus-visible:border-brand-rose-700 focus-visible:outline-2 focus-visible:outline-brand-ink"
            id={instructionsId}
            maxLength={MAX_INSTRUCTIONS_LENGTH}
            onChange={handleInstructionsChange}
            placeholder="Dedicatoria, colores preferidos, decoraciones u observaciones especiales…"
            value={instructions}
          />
          <p className="mt-2 text-sm leading-6 text-brand-ink/75" id={instructionsHelpId}>Cuéntanos cómo te gustaría personalizar tu pedido.</p>
          <p className="mt-1 text-xs text-brand-ink/70">Puedes mencionar dedicatoria, colores, decoraciones u observaciones; no hay opciones comerciales predefinidas.</p>
          <div className="mt-2 flex items-start justify-between gap-3">
            <p aria-live="polite" className="min-h-5 text-sm text-amber-900" id={instructionsErrorId} role="status">{instructionsMessage}</p>
            <p aria-label={`${instructions.length} de ${MAX_INSTRUCTIONS_LENGTH} caracteres`} className="shrink-0 text-xs font-medium text-brand-ink/75">{instructions.length}/{MAX_INSTRUCTIONS_LENGTH}</p>
          </div>
        </div>

        <ReferenceImagePicker files={referenceFiles} onFilesChange={setReferenceFiles} />
      </div>

      <aside className="mt-6 rounded-2xl border border-amber-900/15 bg-amber-50 px-4 py-3 text-sm font-medium leading-6 text-amber-950" role="note">
        {isUnavailable
          ? "Este producto de demostración no está disponible y no se puede añadir al carrito."
          : "Vista previa temporal: esta selección no se guarda ni se envía, y no crea un pedido."}
      </aside>
      <button className="button-primary mt-5 w-full sm:w-auto" disabled={isUnavailable} onClick={handleAddToCart} type="button">
        {isUnavailable ? "Producto no disponible" : "Añadir al carrito temporal"}
      </button>
      <p aria-live="polite" className="mt-3 min-h-6 text-sm font-medium text-brand-ink" role="status">{cartMessage}</p>
      <output aria-label="Selección temporal conceptual" className="sr-only" data-product-id={conceptualSelection.productId} data-quantity={conceptualSelection.quantity} data-special-instructions={conceptualSelection.specialInstructions} data-reference-file-count={conceptualSelection.referenceFiles.length}>
        {`Cantidad ${conceptualSelection.quantity}. ${conceptualSelection.specialInstructions ? "Indicaciones añadidas." : "Sin indicaciones."} ${conceptualSelection.referenceFiles.length} ${conceptualSelection.referenceFiles.length === 1 ? "imagen" : "imágenes"} de referencia.`}
      </output>
    </section>
  );
}
