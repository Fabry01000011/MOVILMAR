import {
  ArrowRight,
  Banknote,
  MapPin,
  MessageCircle,
  ShieldCheck,
} from "lucide-react";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { LogoMark } from "@/components/brand/logo";
import { Button } from "@/components/ui/button";
import { STORE_INFO } from "@/config/store";
import { ProductGrid } from "@/features/catalog/components/product-card";
import { getFeaturedProducts } from "@/features/catalog/queries";
import { serializeJsonLd, storeJsonLd } from "@/features/catalog/seo";
import { getStoreSettings } from "@/features/settings/queries";
import { resolveSiteUrl } from "@/lib/env";

/**
 * Hidden until the admin marks products as featured.
 *
 * Resolved per request (connection) instead of at build time: the home shell
 * stays static, builds never need database access, and the data still comes
 * from the shared "use cache" layer. A failure only omits the section.
 */
async function FeaturedProducts() {
  await connection();
  let products: Awaited<ReturnType<typeof getFeaturedProducts>>;
  try {
    products = await getFeaturedProducts(8);
  } catch (error) {
    console.error("[home] featured products unavailable", error);
    return null;
  }
  if (products.length === 0) return null;

  return (
    <section
      aria-labelledby="featured-heading"
      className="mx-auto grid max-w-6xl gap-4 px-4 pb-16"
    >
      <div className="flex items-end justify-between gap-4">
        <h2 id="featured-heading" className="text-2xl font-extrabold">
          Destacados
        </h2>
        <Link
          href="/catalogo"
          className="text-primary inline-flex min-h-11 items-center text-sm font-semibold hover:underline"
        >
          Ver todo
        </Link>
      </div>
      <ProductGrid products={products} />
    </section>
  );
}

const HIGHLIGHTS = [
  {
    icon: MapPin,
    title: "Retiro en el local",
    text: `Comprá online y retirá en ${STORE_INFO.address.street}, CABA.`,
  },
  {
    icon: ShieldCheck,
    title: "Mercado Pago",
    text: "Pagá con tarjeta, dinero en cuenta o los medios que ofrece Mercado Pago.",
  },
  {
    icon: Banknote,
    title: "Transferencia o efectivo",
    text: "Transferencia con confirmación manual. Efectivo solo al retirar en el local.",
  },
  {
    icon: MessageCircle,
    title: "Envíos coordinados",
    text: "Coordinamos el envío por WhatsApp a través de Uber Envíos.",
  },
] as const;

/** schema.org Store: address and phone for local search results. */
async function StoreJsonLd() {
  // Per request (settings are cached): keeps the build independent of the
  // database and the data current. Streams in the same HTML response.
  await connection();
  const settings = await getStoreSettings().catch(() => null);
  if (!settings) return null;
  const data = storeJsonLd(settings, resolveSiteUrl().replace(/\/$/, ""));
  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: serializeJsonLd(data) }}
    />
  );
}

export default function HomePage() {
  return (
    <>
      <section className="relative overflow-hidden">
        <div
          aria-hidden="true"
          className="bg-primary/15 pointer-events-none absolute -top-40 left-1/2 h-[28rem] w-[56rem] -translate-x-1/2 rounded-full blur-3xl"
        />
        <div className="relative mx-auto flex max-w-6xl flex-col items-start gap-6 px-4 py-20 sm:py-28">
          <LogoMark className="size-14" />
          <h1 className="max-w-3xl text-4xl font-extrabold sm:text-6xl">
            Tecnología y más, ahora también{" "}
            <span className="text-primary">online</span>.
          </h1>
          <p className="text-muted-foreground max-w-xl text-lg">
            Comprá online y retirá en nuestro local de CABA, o coordinamos el
            envío por WhatsApp.
          </p>
          <Button asChild size="lg">
            <Link href="/catalogo">
              Ver catálogo
              <ArrowRight aria-hidden="true" />
            </Link>
          </Button>
        </div>
      </section>

      <Suspense fallback={null}>
        <StoreJsonLd />
      </Suspense>
      <Suspense fallback={null}>
        <FeaturedProducts />
      </Suspense>

      <section className="mx-auto grid max-w-6xl gap-4 px-4 pb-20 sm:grid-cols-2 lg:grid-cols-4">
        {HIGHLIGHTS.map(({ icon: Icon, title, text }) => (
          <article
            key={title}
            className="bg-card text-card-foreground rounded-xl border p-5"
          >
            <Icon className="text-primary size-6" aria-hidden="true" />
            <h2 className="mt-3 text-base font-bold">{title}</h2>
            <p className="text-muted-foreground mt-1 text-sm">{text}</p>
          </article>
        ))}
      </section>
    </>
  );
}
