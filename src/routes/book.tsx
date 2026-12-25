import { useMemo, useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { addDays, format } from "date-fns";
import { CalendarDays, CalendarPlus, Check, Clock, Copy, Scissors, User, Users } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ManageBookingPanel } from "@/components/manage-booking-panel";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";
import { RouteError, RouteNotFound } from "@/components/route-states";
import { createBooking, getBusySlots } from "@/lib/booking.functions";
import {
  ANY_BARBER_ID,
  contactSchema,
  type BookingInput,
  type ContactDetails,
} from "@/lib/booking-schema";
import { shopQueryOptions } from "@/lib/shop-queries";
import { barberPhoto } from "@/lib/barber-photos";
import { downloadBookingIcs } from "@/lib/calendar";
import { computeAnyBarberSlots, computeSlots } from "@/lib/slots";
import {
  MAX_DAYS_AHEAD,
  dateFromIso,
  formatDateLong,
  formatDuration,
  formatPrice,
  formatTime,
  shopNow,
} from "@/lib/shop";
import { cn } from "@/lib/utils";

const description =
  "Book a haircut, beard trim or combo at Sharp & Co. Choose your barber, date and time online.";

type BookSearch = { service?: string; tab?: "book" | "manage" };

export const Route = createFileRoute("/book")({
  validateSearch: (s: Record<string, unknown>): BookSearch => {
    const service = typeof s["service"] === "string" ? s["service"] : undefined;
    const tab = s["tab"] === "manage" ? "manage" : undefined;
    return {
      ...(service ? { service } : {}),
      ...(tab ? { tab } : {}),
    };
  },
  loader: ({ context }) => context.queryClient.ensureQueryData(shopQueryOptions),
  head: () => ({
    meta: [
      { title: "Book an appointment — Sharp & Co." },
      { name: "description", content: description },
      { property: "og:title", content: "Book an appointment — Sharp & Co." },
      { property: "og:description", content: description },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: BookPage,
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
});

const steps = ["Service", "Barber", "Date & time", "Your details"] as const;

type Confirmed = BookingInput & {
  id: string;
  startsAt?: string;
  endsAt?: string;
  code?: string;
  assignedBarberId?: string;
  assignedBarberName?: string;
};

const optionClass = (selected: boolean) =>
  cn(
    "w-full rounded-lg border bg-card p-5 text-left transition-colors focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring",
    selected ? "border-primary ring-1 ring-primary" : "border-border hover:border-primary/60",
  );

function BookPage() {
  const { data: shop } = useSuspenseQuery(shopQueryOptions);
  const search = Route.useSearch();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const preselected = shop.services.find((s) => s.slug === search.service);
  const activeTab = search.tab === "manage" ? "manage" : "book";

  const [step, setStep] = useState(preselected ? 2 : 1);
  const [serviceId, setServiceId] = useState<string | null>(preselected?.id ?? null);
  const [barberId, setBarberId] = useState<string | null>(null);
  const [date, setDate] = useState<Date | undefined>(undefined);
  const [time, setTime] = useState<string | null>(null);
  const [confirmed, setConfirmed] = useState<Confirmed | null>(null);
  const [managePrefill, setManagePrefill] = useState<{ code: string; email: string } | null>(null);

  const service = shop.services.find((s) => s.id === serviceId);
  const barber = shop.barbers.find((b) => b.id === barberId);
  const isAnyBarber = barberId === ANY_BARBER_ID;
  const dateStr = date ? format(date, "yyyy-MM-dd") : null;

  const closedWeekdays = useMemo(
    () => [0, 1, 2, 3, 4, 5, 6].filter((d) => !shop.hours.find((h) => h.weekday === d)?.opens),
    [shop.hours],
  );

  const fetchBusy = useServerFn(getBusySlots);
  const busyQuery = useQuery({
    queryKey: ["busy", barberId, dateStr],
    queryFn: () => fetchBusy({ data: { barberId: barberId ?? "", date: dateStr ?? "" } }),
    enabled: Boolean(barberId && dateStr && activeTab === "book"),
  });

  const slots = useMemo(() => {
    if (!service || !dateStr || !date || !busyQuery.data) return [];
    const hours = shop.hours.find((h) => h.weekday === date.getDay());
    const baseInput = {
      date: dateStr,
      opens: hours?.opens ?? null,
      closes: hours?.closes ?? null,
      durationMinutes: service.duration_minutes,
      now: shopNow(),
    };
    if (busyQuery.data.mode === "any") {
      return computeAnyBarberSlots({
        ...baseInput,
        busyByBarber: busyQuery.data.busyByBarber.map((entry) => entry.busy),
      });
    }
    return computeSlots({ ...baseInput, busy: busyQuery.data.busy });
  }, [service, dateStr, date, busyQuery.data, shop.hours]);

  const form = useForm<ContactDetails>({
    resolver: zodResolver(contactSchema),
    defaultValues: { name: "", phone: "", email: "" },
  });

  const submitBooking = useServerFn(createBooking);
  const mutation = useMutation({
    mutationFn: (input: BookingInput) => submitBooking({ data: input }),
    onSuccess: (result, input) => {
      void queryClient.invalidateQueries({ queryKey: ["busy"] });
      void queryClient.invalidateQueries({ queryKey: ["admin-bookings"] });
      if (result.ok) {
        setConfirmed({
          ...input,
          id: result.booking.id,
          startsAt: result.booking.startsAt,
          endsAt: result.booking.endsAt,
          ...(result.booking.code ? { code: result.booking.code } : {}),
          ...(result.booking.barberId ? { assignedBarberId: result.booking.barberId } : {}),
          ...(result.booking.barberName ? { assignedBarberName: result.booking.barberName } : {}),
        });
        setStep(5);
        window.scrollTo({ top: 0 });
        return;
      }
      if (result.code === "SLOT_TAKEN") {
        toast.error("That time was just taken. Please pick another one.");
        setTime(null);
        setStep(3);
      } else if (result.code === "OUTSIDE_HOURS" || result.code === "INVALID_TIME") {
        toast.error("That time is no longer available. Please pick another one.");
        setTime(null);
        setStep(3);
      } else if (result.code === "INVALID") {
        toast.error("Please check your details and try again.");
      } else {
        toast.error("We couldn't save your booking. Please try again.");
      }
    },
    onError: () => toast.error("We couldn't save your booking. Please try again."),
  });

  const onSubmit = form.handleSubmit((values) => {
    if (!serviceId || !barberId || !dateStr || !time) return;
    mutation.mutate({ ...values, serviceId, barberId, date: dateStr, time });
  });

  const today = dateFromIso(shopNow().date);
  const canContinue =
    (step === 1 && Boolean(serviceId)) ||
    (step === 2 && Boolean(barberId)) ||
    (step === 3 && Boolean(dateStr && time));

  const switchTab = (nextTab: "book" | "manage") => {
    void navigate({
      to: "/book",
      search: nextTab === "manage" ? { tab: "manage" } : {},
      replace: true,
    });
  };

  if (activeTab === "book" && step === 5 && confirmed) {
    const bookedService = shop.services.find((s) => s.id === confirmed.serviceId);
    const bookedBarberName =
      confirmed.assignedBarberName ??
      shop.barbers.find((b) => b.id === (confirmed.assignedBarberId ?? confirmed.barberId))?.name ??
      "—";
    return (
      <div className="min-h-screen bg-background">
        <SiteHeader />
        <main className="mx-auto max-w-2xl px-4 py-14 sm:px-6 sm:py-20">
          <div className="rounded-lg border border-border bg-card p-7 sm:p-10">
            <div className="flex size-14 items-center justify-center rounded-full bg-gradient-gold text-primary-foreground">
              <Check className="size-7" aria-hidden="true" />
            </div>
            <h1 className="mt-6 text-3xl sm:text-4xl">You're booked.</h1>
            <p className="mt-2 text-muted-foreground">
              Thanks, {confirmed.name.split(" ")[0]}. Here's your booking summary.
            </p>
            {confirmed.code ? (
              <div className="mt-6 flex flex-wrap items-center justify-between gap-3 rounded-md border border-primary/40 bg-accent px-4 py-3">
                <div>
                  <p className="text-xs font-semibold tracking-wider text-muted-foreground uppercase">
                    Booking code
                  </p>
                  <p className="font-mono text-lg font-bold tracking-wider text-primary">
                    {confirmed.code}
                  </p>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(confirmed.code ?? "");
                      toast.success("Booking code copied.");
                    } catch {
                      toast.error("Couldn't copy the booking code.");
                    }
                  }}
                >
                  <Copy className="size-3.5" aria-hidden="true" />
                  Copy
                </Button>
              </div>
            ) : null}
            <dl className="mt-8 divide-y divide-border border-y border-border">
              <SummaryRow label="Service" value={bookedService?.name ?? "—"} />
              <SummaryRow label="Barber" value={bookedBarberName} />
              <SummaryRow label="Date" value={formatDateLong(confirmed.date)} />
              <SummaryRow
                label="Time"
                value={`${formatTime(confirmed.time)}${bookedService ? ` · ${formatDuration(bookedService.duration_minutes)}` : ""}`}
              />
              <SummaryRow
                label="Price"
                value={bookedService ? formatPrice(bookedService.price_cents) : "—"}
              />
              <SummaryRow label="Name" value={confirmed.name} />
              <SummaryRow label="Phone" value={confirmed.phone} />
              <SummaryRow label="Email" value={confirmed.email} />
            </dl>
            <p className="mt-6 text-sm text-muted-foreground">
              Pay at the shop. Save your booking code to reschedule or cancel online anytime.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Button
                type="button"
                className="font-semibold"
                onClick={() => {
                  const fallbackStart = `${confirmed.date}T${confirmed.time}:00`;
                  const duration = bookedService?.duration_minutes ?? 30;
                  const [h, m] = confirmed.time.split(":").map(Number);
                  const total = (h ?? 0) * 60 + (m ?? 0) + duration;
                  const endH = String(Math.floor(total / 60) % 24).padStart(2, "0");
                  const endM = String(total % 60).padStart(2, "0");
                  downloadBookingIcs({
                    uid: confirmed.id,
                    title: bookedService?.name ?? "Appointment",
                    barberName: bookedBarberName,
                    startsAt: confirmed.startsAt ?? fallbackStart,
                    endsAt: confirmed.endsAt ?? `${confirmed.date}T${endH}:${endM}:00`,
                    code: confirmed.code,
                    priceCents: bookedService?.price_cents,
                  });
                  toast.success("Calendar invite downloaded.");
                }}
              >
                <CalendarPlus className="size-4" aria-hidden="true" />
                Add to calendar (.ics)
              </Button>
              <Button asChild variant="outline">
                <Link to="/">Back to home</Link>
              </Button>
              {confirmed.code ? (
                <Button
                  variant="outline"
                  onClick={() => {
                    setManagePrefill({ code: confirmed.code ?? "", email: confirmed.email });
                    switchTab("manage");
                  }}
                >
                  Manage this booking
                </Button>
              ) : null}
              <Button
                variant="outline"
                onClick={() => {
                  setConfirmed(null);
                  setTime(null);
                  setDate(undefined);
                  form.reset();
                  setStep(1);
                }}
              >
                Book another
              </Button>
            </div>
          </div>
        </main>
        <SiteFooter />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background">
      <SiteHeader />
      <main className="mx-auto max-w-6xl px-4 py-10 sm:px-6 sm:py-14">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="eyebrow">
              {activeTab === "manage" ? "Manage booking" : "Book an appointment"}
            </p>
            <h1 className="mt-3 text-3xl sm:text-4xl">
              {activeTab === "manage" ? "Reschedule or cancel" : "Reserve your chair"}
            </h1>
          </div>
          <div className="flex gap-1 rounded-md border border-border bg-card p-1" role="tablist">
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "book"}
              onClick={() => switchTab("book")}
              className={cn(
                "rounded px-4 py-2 text-sm font-semibold transition-colors",
                activeTab === "book"
                  ? "bg-primary text-primary-foreground"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              Book a chair
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "manage"}
              onClick={() => switchTab("manage")}
              className={cn(
                "rounded px-4 py-2 text-sm font-semibold transition-colors",
                activeTab === "manage"
                  ? "bg-primary text-primary-foreground"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              Manage booking
            </button>
          </div>
        </div>

        {activeTab === "manage" ? (
          <div className="mt-8">
            <ManageBookingPanel
              shop={shop}
              {...(managePrefill
                ? { initialCode: managePrefill.code, initialEmail: managePrefill.email }
                : {})}
            />
          </div>
        ) : (
          <>
            <ol className="mt-8 grid grid-cols-4 gap-2" aria-label="Booking steps">
              {steps.map((label, index) => {
                const number = index + 1;
                const done = step > number;
                return (
                  <li key={label} aria-current={step === number ? "step" : undefined}>
                    <div
                      className={cn("h-1 rounded-full", step >= number ? "bg-primary" : "bg-border")}
                    />
                    <p
                      className={cn(
                        "mt-2 text-xs font-semibold sm:text-sm",
                        step >= number ? "text-foreground" : "text-muted-foreground",
                      )}
                    >
                      <span className="text-primary">{done ? "✓" : number}</span>{" "}
                      <span className="hidden sm:inline">{label}</span>
                    </p>
                  </li>
                );
              })}
            </ol>

            <div className="mt-8 grid gap-8 lg:grid-cols-[minmax(0,1fr)_20rem]">
              <section aria-live="polite">
                {step === 1 && (
                  <div>
                    <h2 className="text-2xl">Choose a service</h2>
                    <div className="mt-5 grid gap-3">
                      {shop.services.map((s) => (
                        <button
                          key={s.id}
                          type="button"
                          aria-pressed={serviceId === s.id}
                          className={optionClass(serviceId === s.id)}
                          onClick={() => {
                            setServiceId(s.id);
                            setTime(null);
                          }}
                        >
                          <div className="flex items-start justify-between gap-4">
                            <div className="min-w-0">
                              <p className="font-display text-xl font-bold">{s.name}</p>
                              <p className="mt-1 text-sm text-muted-foreground">{s.description}</p>
                            </div>
                            <div className="shrink-0 text-right">
                              <p className="font-display text-xl font-bold text-primary">
                                {formatPrice(s.price_cents)}
                              </p>
                              <p className="text-sm text-muted-foreground">
                                {formatDuration(s.duration_minutes)}
                              </p>
                            </div>
                          </div>
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {step === 2 && (
                  <div>
                    <h2 className="text-2xl">Choose your barber</h2>
                    <div className="mt-5 grid gap-3">
                      <button
                        type="button"
                        aria-pressed={isAnyBarber}
                        className={cn(optionClass(isAnyBarber), "flex items-center gap-4")}
                        onClick={() => {
                          setBarberId(ANY_BARBER_ID);
                          setTime(null);
                        }}
                      >
                        <div className="flex size-12 shrink-0 items-center justify-center rounded-md border border-primary/40 bg-accent text-primary">
                          <Users className="size-6" aria-hidden="true" />
                        </div>
                        <div className="min-w-0">
                          <p className="font-display text-lg font-bold">Any available barber</p>
                          <p className="text-sm text-muted-foreground">
                            See the most open times — we'll assign the first free barber for your
                            slot.
                          </p>
                        </div>
                      </button>

                      <div className="grid gap-3 sm:grid-cols-3">
                        {shop.barbers.map((b) => (
                          <button
                            key={b.id}
                            type="button"
                            aria-pressed={barberId === b.id}
                            className={cn(
                              optionClass(barberId === b.id),
                              "flex items-center gap-4 sm:block",
                            )}
                            onClick={() => {
                              setBarberId(b.id);
                              setTime(null);
                            }}
                          >
                            <img
                              src={barberPhoto(b.slug)}
                              alt=""
                              width={800}
                              height={1000}
                              className="size-16 shrink-0 rounded-md object-cover sm:aspect-[4/5] sm:size-auto sm:w-full"
                            />
                            <div className="min-w-0 sm:mt-4">
                              <p className="font-display text-lg font-bold">{b.name}</p>
                              <p className="text-sm font-semibold text-primary">{b.title}</p>
                            </div>
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                )}

                {step === 3 && (
                  <div>
                    <h2 className="text-2xl">Pick a date and time</h2>
                    <div className="mt-5 grid gap-6 md:grid-cols-[auto_minmax(0,1fr)]">
                      <div className="w-fit rounded-lg border border-border bg-card p-2">
                        <Calendar
                          mode="single"
                          selected={date}
                          onSelect={(d) => {
                            setDate(d);
                            setTime(null);
                          }}
                          startMonth={today}
                          endMonth={addDays(today, MAX_DAYS_AHEAD)}
                          disabled={[
                            { before: today },
                            { after: addDays(today, MAX_DAYS_AHEAD) },
                            { dayOfWeek: closedWeekdays },
                          ]}
                          className="pointer-events-auto bg-transparent [--cell-size:2.5rem]"
                        />
                      </div>
                      <div>
                        {!dateStr ? (
                          <p className="text-muted-foreground">
                            Select a date to see available times.
                          </p>
                        ) : busyQuery.isPending ? (
                          <p className="text-muted-foreground">Loading times…</p>
                        ) : busyQuery.isError ? (
                          <div>
                            <p className="text-muted-foreground">We couldn't load the times.</p>
                            <Button
                              variant="outline"
                              className="mt-3"
                              onClick={() => busyQuery.refetch()}
                            >
                              Try again
                            </Button>
                          </div>
                        ) : (
                          <>
                            <p className="text-sm font-semibold">{formatDateLong(dateStr)}</p>
                            {slots.some((s) => s.available) ? (
                              <div
                                className="mt-3 grid grid-cols-3 gap-2 sm:grid-cols-4"
                                role="group"
                                aria-label="Available times"
                              >
                                {slots.map((slot) => (
                                  <button
                                    key={slot.time}
                                    type="button"
                                    disabled={!slot.available}
                                    aria-pressed={time === slot.time}
                                    onClick={() => setTime(slot.time)}
                                    className={cn(
                                      "rounded-md border px-2 py-2.5 text-sm font-medium transition-colors focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring",
                                      time === slot.time
                                        ? "border-primary bg-primary text-primary-foreground"
                                        : "border-border bg-card hover:border-primary/60",
                                      !slot.available &&
                                        "cursor-not-allowed border-transparent bg-muted text-muted-foreground line-through opacity-60 hover:border-transparent",
                                    )}
                                  >
                                    {formatTime(slot.time)}
                                  </button>
                                ))}
                              </div>
                            ) : (
                              <p className="mt-3 text-muted-foreground">
                                No times left on this day. Try another date.
                              </p>
                            )}
                            <p className="mt-3 text-xs text-muted-foreground">
                              Crossed-out times are already taken.
                            </p>
                          </>
                        )}
                      </div>
                    </div>
                  </div>
                )}

                {step === 4 && (
                  <form onSubmit={onSubmit} noValidate>
                    <h2 className="text-2xl">Your details</h2>
                    <div className="mt-5 grid gap-5 sm:max-w-md">
                      <Field label="Full name" id="name" error={form.formState.errors.name?.message}>
                        <Input
                          id="name"
                          autoComplete="name"
                          maxLength={100}
                          {...form.register("name")}
                        />
                      </Field>
                      <Field label="Phone" id="phone" error={form.formState.errors.phone?.message}>
                        <Input
                          id="phone"
                          type="tel"
                          autoComplete="tel"
                          maxLength={20}
                          {...form.register("phone")}
                        />
                      </Field>
                      <Field label="Email" id="email" error={form.formState.errors.email?.message}>
                        <Input
                          id="email"
                          type="email"
                          autoComplete="email"
                          maxLength={255}
                          {...form.register("email")}
                        />
                      </Field>
                    </div>
                    <div className="mt-8 flex gap-3">
                      <Button type="button" variant="outline" onClick={() => setStep(3)}>
                        Back
                      </Button>
                      <Button type="submit" className="font-semibold" disabled={mutation.isPending}>
                        {mutation.isPending ? "Booking…" : "Confirm booking"}
                      </Button>
                    </div>
                  </form>
                )}

                {step < 4 && (
                  <div className="mt-8 flex gap-3">
                    {step > 1 && (
                      <Button type="button" variant="outline" onClick={() => setStep(step - 1)}>
                        Back
                      </Button>
                    )}
                    <Button
                      type="button"
                      className="font-semibold"
                      disabled={!canContinue}
                      onClick={() => setStep(step + 1)}
                    >
                      Continue
                    </Button>
                  </div>
                )}
              </section>

              <aside className="h-fit rounded-lg border border-border bg-card p-6 lg:sticky lg:top-24">
                <h2 className="text-lg">Your booking</h2>
                <ul className="mt-4 space-y-3 text-sm">
                  <SideRow
                    icon={<Scissors className="size-4" />}
                    value={service?.name}
                    empty="No service yet"
                  />
                  <SideRow
                    icon={<User className="size-4" />}
                    value={isAnyBarber ? "Any available barber" : barber?.name}
                    empty="No barber yet"
                  />
                  <SideRow
                    icon={<CalendarDays className="size-4" />}
                    value={dateStr ? formatDateLong(dateStr) : undefined}
                    empty="No date yet"
                  />
                  <SideRow
                    icon={<Clock className="size-4" />}
                    value={time ? formatTime(time) : undefined}
                    empty="No time yet"
                  />
                </ul>
                {service && (
                  <div className="mt-5 flex items-center justify-between border-t border-border pt-4">
                    <span className="text-sm text-muted-foreground">
                      {formatDuration(service.duration_minutes)}
                    </span>
                    <span className="font-display text-2xl font-extrabold text-primary">
                      {formatPrice(service.price_cents)}
                    </span>
                  </div>
                )}
              </aside>
            </div>
          </>
        )}
      </main>
      <SiteFooter />
    </div>
  );
}

function SummaryRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="grid grid-cols-[6rem_minmax(0,1fr)] gap-4 py-3 text-sm">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="font-medium break-words">{value}</dd>
    </div>
  );
}

function SideRow({
  icon,
  value,
  empty,
}: {
  icon: React.ReactNode;
  value: string | undefined;
  empty: string;
}) {
  return (
    <li className="flex items-center gap-3">
      <span className="text-primary" aria-hidden="true">
        {icon}
      </span>
      <span className={value ? "font-medium" : "text-muted-foreground"}>{value ?? empty}</span>
    </li>
  );
}

function Field({
  label,
  id,
  error,
  children,
}: {
  label: string;
  id: string;
  error: string | undefined;
  children: React.ReactNode;
}) {
  return (
    <div className="grid gap-2">
      <Label htmlFor={id}>{label}</Label>
      {children}
      {error ? (
        <p className="text-sm text-destructive" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}
