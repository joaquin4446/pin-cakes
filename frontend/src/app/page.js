import Image from "next/image";

export default function Home() {
  return (
    <main className="relative flex min-h-screen items-center justify-center overflow-hidden px-6 py-16 sm:px-10">
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="absolute -left-28 top-10 h-72 w-72 rounded-full bg-brand-pink/60 blur-3xl sm:h-96 sm:w-96" />
        <div className="absolute -right-24 bottom-0 h-80 w-80 rounded-full bg-brand-rose/35 blur-3xl sm:h-[28rem] sm:w-[28rem]" />
      </div>

      <section className="relative w-full max-w-3xl rounded-[2rem] border border-white/80 bg-white/75 px-7 py-12 text-center shadow-[0_24px_80px_rgba(109,64,81,0.10)] backdrop-blur-sm sm:px-14 sm:py-16">
        <div className="mx-auto mb-8 flex h-36 w-36 items-center justify-center rounded-full bg-white shadow-[0_12px_36px_rgba(109,64,81,0.12)] sm:h-44 sm:w-44">
          <Image
            src="/brand/pincakes-logo.png"
            alt="Logo de Pin Cakes"
            width={512}
            height={512}
            priority
            className="h-full w-full object-contain"
          />
        </div>

        <p className="mb-3 text-xs font-semibold uppercase tracking-[0.28em] text-brand-ink/75 sm:text-sm">
          Cakes &amp; Desserts
        </p>
        <h1 className="font-sans text-4xl font-semibold tracking-tight text-brand-ink sm:text-6xl">
          Pin Cakes
        </h1>
        <div aria-hidden="true" className="mx-auto my-7 h-px w-16 bg-brand-rose" />
        <p className="mx-auto max-w-xl text-base leading-7 text-brand-ink/85 sm:text-lg sm:leading-8">
          Un espacio dulce está tomando forma. Muy pronto encontrarás aquí más
          detalles sobre Pin Cakes.
        </p>
        <p className="mt-8 inline-flex items-center gap-2 rounded-full border border-brand-rose/60 bg-brand-cream px-4 py-2 text-sm font-medium text-brand-ink">
          <span aria-hidden="true" className="h-2 w-2 rounded-full bg-brand-ink/70" />
          Tienda en desarrollo
        </p>
      </section>
    </main>
  );
}
