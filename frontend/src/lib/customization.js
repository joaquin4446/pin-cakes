export const MAX_QUANTITY = 20;
export const MAX_INSTRUCTIONS_LENGTH = 500;
export const MAX_REFERENCE_FILES = 3;
export const MAX_REFERENCE_FILE_BYTES = 5 * 1024 * 1024;
export const ACCEPTED_REFERENCE_TYPES = Object.freeze(["image/jpeg", "image/png", "image/webp"]);
const fileIdentities = new WeakMap();
let nextFileIdentity = 1;

export function normalizeQuantity(value, previousValue = 1) {
  if (value === "" || value == null) return normalizeFallback(previousValue);
  const parsed = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(parsed) || !Number.isInteger(parsed)) return normalizeFallback(previousValue);
  return Math.min(MAX_QUANTITY, Math.max(1, parsed));
}

function normalizeFallback(value) {
  return Number.isInteger(value)
    ? Math.min(MAX_QUANTITY, Math.max(1, value))
    : 1;
}

export function validateInstructions(value) {
  if (typeof value !== "string") return { valid: false, message: "Las indicaciones deben ser texto." };
  if (value.length > MAX_INSTRUCTIONS_LENGTH) {
    return { valid: false, message: `Usa hasta ${MAX_INSTRUCTIONS_LENGTH} caracteres.` };
  }
  return { valid: true, message: "" };
}

export function validateReferenceFile(file, currentCount = 0) {
  if (!file || typeof file !== "object") return { valid: false, code: "invalid-file", message: "No pudimos leer ese archivo. Elige una imagen válida." };
  if (!ACCEPTED_REFERENCE_TYPES.includes(file.type)) {
    return { valid: false, code: "invalid-type", message: "El formato debe ser JPG, PNG o WebP." };
  }
  if (!Number.isFinite(file.size) || file.size <= 0 || file.size > MAX_REFERENCE_FILE_BYTES) {
    return { valid: false, code: "invalid-size", message: "Cada imagen debe pesar más de 0 bytes y hasta 5 MiB." };
  }
  if (currentCount >= MAX_REFERENCE_FILES) {
    return { valid: false, code: "too-many", message: "Puedes seleccionar hasta 3 imágenes." };
  }
  return { valid: true, code: "ok", message: "" };
}

export function referenceFileIdentity(file) {
  if (!file || (typeof file !== "object" && typeof file !== "function")) return null;
  if (!fileIdentities.has(file)) fileIdentities.set(file, `reference-file-${nextFileIdentity++}`);
  return fileIdentities.get(file);
}

export function selectReferenceFiles(currentFiles, candidateFiles) {
  const selected = [...currentFiles];
  const messages = [];
  for (const file of candidateFiles) {
    if (selected.some((item) => item.file === file)) {
      messages.push(`${file.name}: esta misma selección ya está incluida.`);
      continue;
    }
    const validation = validateReferenceFile(file, selected.length);
    if (!validation.valid) {
      messages.push(`${file?.name || "Archivo"}: ${validation.message}`);
      continue;
    }
    const identity = referenceFileIdentity(file);
    selected.push({ identity, file });
  }
  return { files: selected, messages };
}

export function removeReferenceFile(files, identity) {
  return files.filter((item) => item.identity !== identity);
}

export function releaseReferencePreviews(files, revokeObjectURL = URL.revokeObjectURL) {
  for (const item of files) {
    if (item.previewUrl) revokeObjectURL(item.previewUrl);
  }
}

export function createCustomizationSelection({ productId, quantity, specialInstructions, referenceFiles }) {
  const safeInstructions = typeof specialInstructions === "string"
    ? specialInstructions.slice(0, MAX_INSTRUCTIONS_LENGTH)
    : "";
  return {
    productId,
    quantity: normalizeQuantity(quantity),
    specialInstructions: validateInstructions(safeInstructions).valid ? safeInstructions : "",
    referenceFiles: Array.isArray(referenceFiles)
      ? referenceFiles.slice(0, MAX_REFERENCE_FILES).map(({ file }) => file)
      : [],
  };
}
