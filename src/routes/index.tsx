import { useEffect, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import {
  ChevronLeft,
  ChevronRight,
  Clock,
  Copy,
  Expand,
  ExternalLink,
  Mail,
  MapPin,
  Phone,
  Star,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";
import { RouteError, RouteNotFound } from "@/components/route-states";
import { shopQueryOptions } from "@/lib/shop-queries";
import { barberPhoto } from "@/lib/barber-photos";
import {
  SHOP_ADDRESS,
  SHOP_EMAIL,
  SHOP_MAPS_URL,
  SHOP_MAP_EMBED_URL,
  SHOP_PHONE,
  SHOP_PHONE_HREF,
  WEEKDAY_NAMES,
  formatDuration,
  formatPrice,
  formatTime,
} from "@/lib/shop";
import heroImg from "@/assets/hero.jpg";
import gallery1 from "@/assets/gallery-1.jpg";
import gallery2 from "@/assets/gallery-2.jpg";
import gallery3 from "@/assets/gallery-3.jpg";
import gallery4 from "@/assets/gallery-4.jpg";
import gallery5 from "@/assets/gallery-5.jpg";
import gallery6 from "@/assets/gallery-6.jpg";

const description =
  "Classic cuts, fades and beard work at Sharp & Co. See services and prices, then book your chair online in a minute.";

export const Route = createFileRoute("/")({
  loader: ({ context }) => context.queryClient.ensureQueryData(shopQueryOptions),
  head: () => ({
    meta: [
      { title: "Sharp & Co. Barbershop — Book your cut online" },
      { name: "description", content: description },
      { property: "og:title", content: "Sharp & Co. Barbershop — Book your cut online" },
      { property: "og:description", content: description },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Index,
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
});

const gallery = [
  { src: gallery1, alt: "Barber finishing a skin fade with clippers" },
  { src: gallery2, alt: "Straight razor, shaving brush and towel on the counter" },
  { src: gallery3, alt: "Client with a fresh side part and trimmed beard" },
  { src: gallery4, alt: "Barber trimming a beard with scissors and comb" },
  { src: gallery5, alt: "Pomades and beard oils on a wooden shelf" },
  { src: gallery6, alt: "Vintage barber chair in front of a mirror" },
];

const reviews = [
  {
    name: "Daniel R.",
    text: "Best fade I've had in years. Elias took his time and it still looked sharp three weeks later.",
  },
  {
    name: "Tom W.",
    text: "Booked online in under a minute, was in the chair on time, and walked out looking ten years younger.",
  },
  {
    name: "Amir H.",
    text: "Jonas is an artist with a razor. The hot towel finish alone is worth the visit.",
  },
];

// Monday first, Sunday last.
const weekOrder = [1, 2, 3, 4, 5, 6, 0];

function SectionHeading({ eyebrow, title, text }: { eyebrow: string; title: string; text?: string }) {
  return (
    <div className="mx-auto max-w-2xl text-center">
      <p className="eyebrow">{eyebrow}</p>
      <h2 className="mt-3 text-3xl sm:text-4xl">{title}</h2>
      {text ? <p className="mt-4 text-muted-foreground">{text}</p> : null}
    </div>
  );
}

function Index() {
  const { data: shop } = useSuspenseQuery(shopQueryOptions);
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);

  useEffect(() => {
    if (lightboxIndex === null) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "ArrowRight") {
        setLightboxIndex((prev) => (prev === null ? null : (prev + 1) % gallery.length));
      } else if (event.key === "ArrowLeft") {
        setLightboxIndex((prev) =>
          prev === null ? null : (prev - 1 + gallery.length) % gallery.length,
        );
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [lightboxIndex]);

  const activePhoto = lightboxIndex !== null ? gallery[lightboxIndex] : undefined;

  return (
    <div className="min-h-screen bg-background">
      <SiteHeader />
      <main>
        {/* Hero */}
        <section className="relative isolate overflow-hidden">
          <img
            src={heroImg}
            alt=""
            fetchPriority="high"
            width={1792}
            height={1008}
            className="absolute inset-0 -z-20 size-full object-cover"
          />
          <div className="absolute inset-0 -z-10 bg-linear-to-r from-background via-background/85 to-background/30" />
          <div className="absolute inset-x-0 bottom-0 -z-10 h-40 bg-linear-to-t from-background to-transparent" />
          <div className="mx-auto max-w-6xl px-4 py-24 sm:px-6 sm:py-32 lg:py-44">
            <p className="eyebrow">Barbershop · Est. 2012</p>
            <h1 className="mt-5 max-w-2xl text-5xl leading-[1.05] font-black sm:text-6xl lg:text-7xl">
              Sharp cuts. <span className="text-primary">Clean lines.</span> No shortcuts.
            </h1>
            <p className="mt-6 max-w-xl text-lg text-muted-foreground">
              Classic barbering with a steady hand. Pick your barber, pick your time, and take a
              seat — we'll handle the rest.
            </p>
            <div className="mt-9 flex flex-wrap gap-3">
              <Button asChild size="lg" className="h-12 px-8 text-base font-semibold shadow-gold">
                <Link to="/book">Book now</Link>
              </Button>
              <Button asChild size="lg" variant="outline" className="h-12 px-8 text-base">
                <Link to="/" hash="services">
                  View services
                </Link>
              </Button>
            </div>
          </div>
        </section>

        {/* Services */}
        <section id="services" className="mx-auto max-w-6xl px-4 py-20 sm:px-6 sm:py-24">
          <SectionHeading
            eyebrow="Services"
            title="Simple menu. Serious craft."
            text="Every service includes a consultation and a clean finish."
          />
          <div className="mt-12 grid gap-5 md:grid-cols-3">
            {shop.services.map((service) => (
              <article
                key={service.id}
                className="flex flex-col rounded-lg border border-border bg-card p-7 transition-colors hover:border-primary/60"
              >
                <div className="flex items-start justify-between gap-4">
                  <h3 className="text-2xl">{service.name}</h3>
                  <p className="font-display text-3xl font-extrabold text-primary">
                    {formatPrice(service.price_cents)}
                  </p>
                </div>
                <p className="mt-2 flex items-center gap-1.5 text-sm text-muted-foreground">
                  <Clock className="size-4" aria-hidden="true" />
                  {formatDuration(service.duration_minutes)}
                </p>
                <p className="mt-4 flex-1 text-muted-foreground">{service.description}</p>
                <Button asChild variant="outline" className="mt-6 w-full">
                  <Link to="/book" search={{ service: service.slug }}>
                    Book {service.name}
                  </Link>
                </Button>
              </article>
            ))}
          </div>
        </section>

        {/* Barbers */}
        <section id="barbers" className="border-y border-border/60 bg-card/40">
          <div className="mx-auto max-w-6xl px-4 py-20 sm:px-6 sm:py-24">
            <SectionHeading eyebrow="The team" title="Meet your barbers" />
            <div className="mt-12 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {shop.barbers.map((barber) => (
                <article key={barber.id} className="overflow-hidden rounded-lg border border-border bg-card">
                  <img
                    src={barberPhoto(barber.slug)}
                    alt={`Portrait of ${barber.name}`}
                    loading="lazy"
                    width={800}
                    height={1000}
                    className="aspect-[4/5] w-full object-cover"
                  />
                  <div className="p-6">
                    <h3 className="text-xl">{barber.name}</h3>
                    <p className="mt-1 text-sm font-semibold text-primary">{barber.title}</p>
                    <p className="mt-3 text-sm text-muted-foreground">{barber.bio}</p>
                  </div>
                </article>
              ))}
            </div>
          </div>
        </section>

        {/* Gallery */}
        <section id="gallery" className="mx-auto max-w-6xl px-4 py-20 sm:px-6 sm:py-24">
          <SectionHeading eyebrow="Gallery" title="Inside the shop" />
          <div className="mt-12 grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3">
            {gallery.map((image, index) => (
              <button
                key={image.src}
                type="button"
                onClick={() => setLightboxIndex(index)}
                aria-label={`View photo: ${image.alt}`}
                className="group relative overflow-hidden rounded-lg border border-transparent focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring"
              >
                <img
                  src={image.src}
                  alt={image.alt}
                  loading="lazy"
                  width={900}
                  height={900}
                  className="aspect-square w-full object-cover transition-transform duration-300 group-hover:scale-105"
                />
                <span className="absolute inset-0 flex items-center justify-center bg-background/0 transition-colors duration-200 group-hover:bg-background/35">
                  <span className="rounded-full border border-border/80 bg-background/85 p-2.5 text-foreground opacity-0 transition-opacity duration-200 group-hover:opacity-100">
                    <Expand className="size-4" aria-hidden="true" />
                  </span>
                </span>
              </button>
            ))}
          </div>

          <Dialog
            open={lightboxIndex !== null}
            onOpenChange={(open) => {
              if (!open) setLightboxIndex(null);
            }}
          >
            <DialogContent className="max-w-4xl border-border bg-background/95 p-3 sm:p-5">
              <DialogTitle className="sr-only">
                {activePhoto ? activePhoto.alt : "Shop gallery"}
              </DialogTitle>
              {activePhoto && lightboxIndex !== null ? (
                <div>
                  <div className="relative overflow-hidden rounded-md bg-card">
                    <img
                      src={activePhoto.src}
                      alt={activePhoto.alt}
                      className="max-h-[75vh] w-full object-contain"
                    />
                    <Button
                      type="button"
                      variant="outline"
                      size="icon"
                      aria-label="Previous photo"
                      className="absolute top-1/2 left-3 -translate-y-1/2 bg-background/80 backdrop-blur-sm"
                      onClick={() =>
                        setLightboxIndex((lightboxIndex - 1 + gallery.length) % gallery.length)
                      }
                    >
                      <ChevronLeft className="size-5" aria-hidden="true" />
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="icon"
                      aria-label="Next photo"
                      className="absolute top-1/2 right-3 -translate-y-1/2 bg-background/80 backdrop-blur-sm"
                      onClick={() => setLightboxIndex((lightboxIndex + 1) % gallery.length)}
                    >
                      <ChevronRight className="size-5" aria-hidden="true" />
                    </Button>
                  </div>
                  <div className="mt-3 flex items-center justify-between gap-4 px-1 text-sm">
                    <p className="text-muted-foreground">{activePhoto.alt}</p>
                    <p className="shrink-0 font-medium text-foreground">
                      {lightboxIndex + 1} / {gallery.length}
                    </p>
                  </div>
                </div>
              ) : null}
            </DialogContent>
          </Dialog>
        </section>

        {/* Reviews */}
        <section id="reviews" className="border-y border-border/60 bg-card/40">
          <div className="mx-auto max-w-6xl px-4 py-20 sm:px-6 sm:py-24">
            <SectionHeading eyebrow="Reviews" title="Word from the chair" />
            <div className="mt-12 grid gap-5 md:grid-cols-3">
              {reviews.map((review) => (
                <figure key={review.name} className="rounded-lg border border-border bg-card p-7">
                  <div className="flex gap-1 text-primary" role="img" aria-label="5 out of 5 stars">
                    {[0, 1, 2, 3, 4].map((i) => (
                      <Star key={i} className="size-4 fill-current" aria-hidden="true" />
                    ))}
                  </div>
                  <blockquote className="mt-4 font-display text-lg leading-relaxed">
                    “{review.text}”
                  </blockquote>
                  <figcaption className="mt-5 text-sm font-semibold text-muted-foreground">
                    {review.name}
                  </figcaption>
                </figure>
              ))}
            </div>
          </div>
        </section>

        {/* Hours and map */}
        <section id="visit" className="mx-auto max-w-6xl px-4 py-20 sm:px-6 sm:py-24">
          <SectionHeading eyebrow="Visit" title="Opening hours & location" />
          <div className="mt-12 grid gap-6 lg:grid-cols-2">
            <div className="rounded-lg border border-border bg-card p-7">
              <h3 className="text-2xl">Opening hours</h3>
              <dl className="mt-5 divide-y divide-border">
                {weekOrder.map((weekday) => {
                  const day = shop.hours.find((h) => h.weekday === weekday);
                  const open = day?.opens && day.closes;
                  return (
                    <div key={weekday} className="flex items-center justify-between py-3 text-sm">
                      <dt className="font-medium">{WEEKDAY_NAMES[weekday]}</dt>
                      <dd className={open ? "text-foreground" : "text-muted-foreground"}>
                        {day?.opens && day.closes
                          ? `${formatTime(day.opens)} – ${formatTime(day.closes)}`
                          : "Closed"}
                      </dd>
                    </div>
                  );
                })}
              </dl>
              <div className="mt-6 space-y-2.5 text-sm text-muted-foreground">
                <p className="flex items-start gap-2">
                  <MapPin className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden="true" />
                  <span>{SHOP_ADDRESS}</span>
                </p>
                <p className="flex items-center gap-2">
                  <Phone className="size-4 shrink-0 text-primary" aria-hidden="true" />
                  <a href={SHOP_PHONE_HREF} className="hover:text-primary">
                    {SHOP_PHONE}
                  </a>
                </p>
                <p className="flex items-center gap-2">
                  <Mail className="size-4 shrink-0 text-primary" aria-hidden="true" />
                  <a href={`mailto:${SHOP_EMAIL}`} className="hover:text-primary">
                    {SHOP_EMAIL}
                  </a>
                </p>
              </div>
              <div className="mt-7 flex flex-wrap gap-3">
                <Button asChild className="font-semibold">
                  <Link to="/book">Book now</Link>
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(SHOP_ADDRESS);
                      toast.success("Address copied.");
                    } catch {
                      toast.error("Couldn't copy the address.");
                    }
                  }}
                >
                  <Copy className="size-4" aria-hidden="true" />
                  Copy address
                </Button>
              </div>
            </div>
            <div className="flex min-h-80 flex-col overflow-hidden rounded-lg border border-border bg-card">
              <div className="relative flex-1 min-h-64 bg-muted">
                <iframe
                  title="Sharp & Co. Barbershop location map"
                  src={SHOP_MAP_EMBED_URL}
                  loading="lazy"
                  referrerPolicy="no-referrer-when-downgrade"
                  className="size-full border-0 grayscale-[35%] contrast-[1.05]"
                />
              </div>
              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border bg-card px-5 py-4">
                <div className="min-w-0">
                  <p className="font-display text-lg font-bold">Sharp &amp; Co.</p>
                  <p className="truncate text-xs text-muted-foreground">{SHOP_ADDRESS}</p>
                </div>
                <Button asChild variant="outline" size="sm">
                  <a href={SHOP_MAPS_URL} target="_blank" rel="noopener noreferrer">
                    <ExternalLink className="size-3.5" aria-hidden="true" />
                    Get directions
                  </a>
                </Button>
              </div>
            </div>
          </div>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}
