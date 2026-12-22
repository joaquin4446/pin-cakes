import Image from "next/image";
import Link from "next/link";

const processSteps = [
  {
    number: "01",
    title: "Explora",
    description:
      "Conoce las categorías que Pin Cakes ofrecerá cuando el catálogo esté disponible.",
  },
  {
    number: "02",
    title: "Elige o personaliza",
    description:
      "En el futuro podrás seleccionar una opción o compartir la idea que tienes en mente.",
  },
  {
    number: "03",
    title: "Cuéntanos los detalles",
    description:
      "Podrás agregar observaciones y referencias para explicar mejor tu solicitud.",
  },
  {
    number: "04",
    title: "Envía tu solicitud",
    description:
      "La plataforma permitirá enviar los detalles cuando el sistema de pedidos esté listo.",
  },
  {
    number: "05",
    title: "Recibe confirmación",
    description:
      "El negocio podrá revisar la solicitud y confirmar contigo los siguientes pasos.",
  },
];

const values = [
  {
    number: "01",
    title: "A tu manera",
    description:
      "Un enfoque flexible para ideas y preferencias que merecen sentirse propias.",
  },
  {
    number: "02",
    title: "Cuidado en cada detalle",
    description:
      "La presentación y los pequeños detalles son parte de cómo se disfruta algo especial.",
  },
  {
    number: "03",
    title: "Cercanía desde el inicio",
    description:
      "Una experiencia pensada para que compartir una idea se sienta sencillo y amable.",
  },
];

export function HeroSection() {
  return (
    <section
      aria-labelledby="hero-title"
      className="relative isolate overflow-hidden"
      id="inicio"
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 -z-10 overflow-hidden"
      >
        <div className="absolute -left-36 top-12 h-80 w-80 rounded-full bg-brand-pink/55 blur-3xl sm:h-120 sm:w-120" />
        <div className="absolute -right-28 bottom-0 h-72 w-72 rounded-full bg-brand-rose/45 blur-3xl sm:h-104 sm:w-104" />
      </div>

      <div className="page-shell grid min-h-[calc(100svh-5rem)] items-center gap-10 py-16 sm:py-24 lg:grid-cols-[1.1fr_0.9fr] lg:gap-14 lg:py-28">
        <div className="relative z-10 max-w-2xl">
          <p className="eyebrow">
            Repostería hecha para celebrar a tu manera
          </p>
          <h1
            className="mt-6 font-serif text-5xl leading-[1.06] tracking-tight text-brand-ink sm:text-6xl lg:text-7xl"
            id="hero-title"
          >
            Ideas dulces,
            <br />
            <span className="italic text-brand-rose-700">hechas para ti.</span>
          </h1>
          <p className="mt-7 max-w-xl text-base leading-8 text-brand-ink/80 sm:text-lg">
            En Pin Cakes, cada antojo puede convertirse en algo especial. Muy
            pronto podrás descubrir opciones de repostería y dar forma a una
            creación personalizada.
          </p>
          <div className="mt-9 flex flex-col gap-3 sm:flex-row">
            <Link className="button-primary" href="/productos">
              Explorar productos <span aria-hidden="true">↓</span>
            </Link>
            <a className="button-secondary" href="#pedidos">
              Sobre pedidos personalizados <span aria-hidden="true">↗</span>
            </a>
          </div>
          <p className="mt-7 text-sm text-brand-ink/65">
            Una nueva forma de disfrutar Pin Cakes está tomando forma.
          </p>
        </div>

        <div className="relative mx-auto flex w-full max-w-md items-center justify-center lg:max-w-none">
          <div
            aria-hidden="true"
            className="absolute aspect-square w-[80%] rounded-full border border-brand-rose/40"
          />
          <div
            aria-hidden="true"
            className="absolute aspect-square w-[66%] rounded-full border border-brand-rose/35"
          />
          <div className="relative flex aspect-square w-[76%] items-center justify-center rounded-full bg-white/75 p-8 shadow-[0_30px_90px_rgba(109,64,81,0.14)] ring-1 ring-white sm:p-12">
            <Image
              alt="Logo original de Pin Cakes"
              className="h-full w-full object-contain"
              height={512}
              priority
              src="/brand/pincakes-logo.png"
              width={512}
            />
          </div>
          <div className="absolute bottom-3 left-0 rounded-2xl border border-white/80 bg-brand-cream/95 px-4 py-3 shadow-lg sm:bottom-8 sm:left-2">
            <p className="font-serif text-lg font-semibold text-brand-ink">
              Pin Cakes
            </p>
            <p className="text-xs uppercase tracking-[0.18em] text-brand-ink/65">
              Cakes &amp; Desserts
            </p>
          </div>
          <div
            aria-hidden="true"
            className="absolute right-0 top-8 h-5 w-5 rounded-full bg-brand-rose sm:right-4"
          />
        </div>
      </div>
    </section>
  );
}

export function CategoriesPreview() {
  return (
    <section
      aria-labelledby="categories-title"
      className="section-spacing"
      id="categorias"
    >
      <div className="page-shell">
        <div className="mx-auto max-w-2xl text-center">
          <p className="eyebrow justify-center">Un mundo de posibilidades</p>
          <h2 className="section-title mt-4" id="categories-title">
            Categorías para descubrir
          </h2>
          <p className="section-copy mx-auto mt-5">
            Estamos preparando este espacio para que encuentres la inspiración
            dulce que buscas. Las categorías se publicarán cuando el catálogo y
            la información de cada producto estén confirmados.
          </p>
        </div>

        <div className="mt-12 grid gap-4 md:grid-cols-3">
          {["01", "02", "03"].map((item, index) => (
            <article
              className="group relative flex min-h-52 flex-col justify-between overflow-hidden rounded-4xl border border-brand-ink/10 bg-white/75 p-7 shadow-[0_16px_45px_rgba(109,64,81,0.06)]"
              key={item}
            >
              <div
                aria-hidden="true"
                className={`absolute -right-12 -top-14 h-40 w-40 rounded-full blur-2xl ${index === 1 ? "bg-brand-rose/35" : "bg-brand-pink/45"}`}
              />
              <span className="relative font-serif text-4xl text-brand-rose-700/75">
                {item}
              </span>
              <div className="relative">
                <h3 className="font-serif text-xl font-semibold text-brand-ink">
                  Próximamente
                </h3>
                <p className="mt-2 text-sm leading-6 text-brand-ink/70">
                  Categorías y opciones disponibles por confirmar.
                </p>
              </div>
            </article>
          ))}
        </div>
        <div className="mt-9 text-center">
          <Link className="button-secondary" href="/productos">
            Explorar catálogo demo <span aria-hidden="true">→</span>
          </Link>
        </div>
        <p className="mt-6 text-center text-xs leading-5 text-brand-ink/60">
          Los espacios son una vista previa visual; no representan productos ni
          categorías a la venta.
        </p>
      </div>
    </section>
  );
}

export function AboutSection() {
  return (
    <section
      aria-labelledby="about-title"
      className="section-spacing bg-white/65"
      id="nosotros"
    >
      <div className="page-shell grid items-center gap-10 lg:grid-cols-[0.8fr_1.2fr] lg:gap-20">
        <div className="relative mx-auto flex aspect-square w-full max-w-sm items-center justify-center rounded-[2.5rem] bg-brand-pink/40 p-10 sm:p-14">
          <div
            aria-hidden="true"
            className="absolute inset-5 rounded-4xl border border-white/90"
          />
          <Image
            alt=""
            className="relative h-3/4 w-3/4 object-contain"
            height={512}
            src="/brand/pincakes-logo.png"
            width={512}
          />
          <span className="absolute bottom-5 right-5 rounded-full bg-white px-4 py-2 text-xs font-medium tracking-wide text-brand-ink shadow-sm">
            Hecho con intención
          </span>
        </div>

        <div className="max-w-2xl">
          <p className="eyebrow">Un proyecto con sabor propio</p>
          <h2 className="section-title mt-4" id="about-title">
            Un espacio para celebrar lo que te hace sonreír.
          </h2>
          <p className="section-copy mt-6">
            Pin Cakes es un emprendimiento de repostería que busca acercar
            opciones dulces y personalizadas a momentos especiales. Este espacio
            reúne la esencia de la marca y se prepara para crecer junto con las
            ideas de quienes la visitan.
          </p>
          <p className="section-copy mt-4">
            La historia, el equipo y los detalles del negocio se compartirán
            aquí cuando su información esté confirmada.
          </p>
          <Link className="text-link mt-7" href="/#por-que-elegirnos">
            Conoce nuestro enfoque <span aria-hidden="true">→</span>
          </Link>
        </div>
      </div>
    </section>
  );
}

export function WhyChooseUs() {
  return (
    <section
      aria-labelledby="values-title"
      className="section-spacing"
      id="por-que-elegirnos"
    >
      <div className="page-shell">
        <div className="max-w-2xl">
          <p className="eyebrow">Lo que guía cada idea</p>
          <h2 className="section-title mt-4" id="values-title">
            Los detalles hacen la diferencia.
          </h2>
          <p className="section-copy mt-5">
            Queremos que la experiencia de descubrir y compartir una idea sea
            cercana, clara y tan especial como la ocasión.
          </p>
        </div>

        <div className="mt-12 grid gap-4 md:grid-cols-3">
          {values.map(({ number, title, description }) => (
            <article
              className="rounded-[1.75rem] border border-brand-ink/10 bg-white/75 p-7 shadow-[0_16px_45px_rgba(109,64,81,0.05)]"
              key={number}
            >
              <span className="inline-flex h-12 w-12 items-center justify-center rounded-full bg-brand-pink/50 font-serif text-lg font-semibold text-brand-ink">
                {number}
              </span>
              <h3 className="mt-6 font-serif text-xl font-semibold text-brand-ink">
                {title}
              </h3>
              <p className="mt-3 text-sm leading-7 text-brand-ink/75">
                {description}
              </p>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}

export function OrderProcess() {
  return (
    <section
      aria-labelledby="order-title"
      className="section-spacing bg-brand-ink text-brand-cream"
      id="pedidos"
    >
      <div className="page-shell">
        <div className="mx-auto max-w-2xl text-center">
          <p className="eyebrow justify-center text-brand-pink">
            Del primer antojo a una idea clara
          </p>
          <h2
            className="mt-4 font-serif text-3xl leading-tight text-white sm:text-5xl"
            id="order-title"
          >
            ¿Cómo será pedir en Pin Cakes?
          </h2>
          <p className="mx-auto mt-5 max-w-xl text-sm leading-7 text-brand-cream/80 sm:text-base">
            Este será el recorrido previsto. El sistema de solicitudes todavía
            se implementará en una etapa posterior.
          </p>
        </div>

        <ol className="mt-14 grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          {processSteps.map(({ number, title, description }) => (
            <li
              className="rounded-3xl border border-white/15 bg-white/5 p-6"
              key={number}
            >
              <span className="font-serif text-3xl text-brand-pink">
                {number}
              </span>
              <h3 className="mt-5 font-semibold text-white">{title}</h3>
              <p className="mt-3 text-sm leading-6 text-brand-cream/75">
                {description}
              </p>
            </li>
          ))}
        </ol>
        <p className="mt-8 text-center text-xs text-brand-cream/65">
          Por ahora, esta página no recibe ni guarda pedidos.
        </p>
      </div>
    </section>
  );
}

export function ContactSection() {
  return (
    <section
      aria-labelledby="contact-title"
      className="section-spacing"
      id="contacto"
    >
      <div className="page-shell">
        <div className="relative overflow-hidden rounded-4xl bg-brand-pink/45 px-7 py-12 sm:px-12 sm:py-16 lg:px-16">
          <div
            aria-hidden="true"
            className="absolute -right-12 -top-20 h-64 w-64 rounded-full border border-white/70"
          />
          <div className="relative max-w-2xl">
            <p className="eyebrow">Nos encantará saber de ti</p>
            <h2 className="section-title mt-4" id="contact-title">
              Muy pronto, más formas de conectar.
            </h2>
            <p className="section-copy mt-5">
              Los canales de contacto oficiales se añadirán cuando estén
              confirmados. Mientras tanto, puedes conocer la marca y explorar
              esta vista previa.
            </p>
            <p className="mt-6 inline-flex items-center gap-2 rounded-full border border-brand-ink/15 bg-white/65 px-4 py-2 text-sm font-medium text-brand-ink">
              <span
                aria-hidden="true"
                className="h-2 w-2 rounded-full bg-brand-ink/60"
              />
              Datos de contacto próximamente
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
