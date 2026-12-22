"use client";

import Image from "next/image";
import { useEffect, useId, useRef, useState } from "react";
import {
  ACCEPTED_REFERENCE_TYPES,
  MAX_REFERENCE_FILES,
  releaseReferencePreviews,
  removeReferenceFile,
  selectReferenceFiles,
} from "@/lib/customization";

const acceptValue = ACCEPTED_REFERENCE_TYPES.join(",");

export default function ReferenceImagePicker({ files, onFilesChange }) {
  const inputId = useId();
  const helpId = useId();
  const statusId = useId();
  const filesRef = useRef(files);
  const [messages, setMessages] = useState([]);

  useEffect(() => {
    filesRef.current = files;
  }, [files]);
  useEffect(() => () => releaseReferencePreviews(filesRef.current), []);

  function handleSelection(event) {
    const incoming = Array.from(event.target.files ?? []);
    const result = selectReferenceFiles(files, incoming);
    const withPreviews = result.files.map((item) => {
      if (item.previewUrl) return item;
      return { ...item, previewUrl: URL.createObjectURL(item.file) };
    });
    onFilesChange(withPreviews);
    setMessages(result.messages);
    event.target.value = "";
  }

  function removeFile(identity) {
    const selected = files.find((item) => item.identity === identity);
    if (selected?.previewUrl) releaseReferencePreviews([selected]);
    onFilesChange(removeReferenceFile(files, identity));
    setMessages(["Imagen retirada de la vista previa temporal."]);
  }

  return (
    <section aria-labelledby="reference-images-title" className="rounded-3xl border border-brand-ink/10 bg-white/80 p-5 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="font-serif text-xl font-semibold text-brand-ink" id="reference-images-title">Fotografías de referencia</h3>
          <p className="mt-2 text-sm leading-6 text-brand-ink/75" id={helpId}>
            JPG, PNG o WebP; hasta {MAX_REFERENCE_FILES} imágenes de 5 MiB cada una. Permanecen solo en esta vista temporal.
          </p>
        </div>
        <span className="rounded-full bg-brand-pink/50 px-3 py-1 text-xs font-semibold text-brand-ink">{files.length}/{MAX_REFERENCE_FILES}</span>
      </div>

      <input
        accept={acceptValue}
        aria-describedby={`${helpId} ${statusId}`}
        className="peer absolute h-px w-px overflow-hidden whitespace-nowrap [clip-path:inset(50%)]"
        id={inputId}
        multiple
        onChange={handleSelection}
        type="file"
      />
      <label className="button-secondary mt-5 w-full cursor-pointer sm:w-auto peer-focus-visible:outline-2 peer-focus-visible:outline-offset-4 peer-focus-visible:outline-brand-ink" htmlFor={inputId}>
        Seleccionar imágenes
      </label>

      <p aria-live="polite" className="mt-3 min-h-5 text-sm text-brand-ink/75" id={statusId} role="status">
        {messages.length ? messages.join(" ") : files.length ? `${files.length} ${files.length === 1 ? "imagen seleccionada" : "imágenes seleccionadas"} para previsualizar.` : "Aún no seleccionas imágenes."}
      </p>

      {files.length ? (
        <ul className="mt-4 grid min-w-0 grid-cols-1 gap-4 sm:grid-cols-2">
          {files.map(({ identity, file, previewUrl }) => (
            <li className="min-w-0 overflow-hidden rounded-2xl border border-brand-ink/10 bg-brand-cream/60" key={identity}>
              <Image alt={`Vista previa temporal de ${file.name}`} className="aspect-4/3 w-full bg-white object-contain" height={600} src={previewUrl} unoptimized width={800} />
              <div className="flex min-w-0 items-start justify-between gap-3 p-3">
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-brand-ink" title={file.name}>{file.name}</p>
                  <p className="mt-1 text-xs text-brand-ink/70">{(file.size / (1024 * 1024)).toFixed(2)} MiB</p>
                </div>
                <button
                  aria-label={`Eliminar ${file.name} de la vista previa`}
                  className="button-secondary min-h-10 shrink-0 px-3 py-2 text-sm"
                  onClick={() => removeFile(identity)}
                  type="button"
                >
                  Eliminar
                </button>
              </div>
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}
