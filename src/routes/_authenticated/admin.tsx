import { useMemo, useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { format } from "date-fns";
import {
  CalendarDays,
  CalendarX,
  CheckCircle2,
  Clock,
  History,
  Mail,
  Pencil,
  Phone,
  Plus,
  RotateCcw,
  Scissors,
  Search,
  UserX,
  X,
} from "lucide-react";
import { toast } from "sonner";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { EditServiceDialog } from "@/components/edit-service-dialog";
import { RescheduleDialog, type RescheduleTarget } from "@/components/reschedule-dialog";
import { WalkInDialog } from "@/components/walk-in-dialog";
import { Wordmark } from "@/components/site-header";
import { RouteError, RouteNotFound } from "@/components/route-states";
import { supabase } from "@/integrations/supabase/client";
import {
  bookingHistoryQueryOptions,
  isAdminQueryOptions,
  upcomingBookingsQueryOptions,
} from "@/lib/admin-queries";
import { cancelBookingMock, updateBookingStatusMock } from "@/lib/booking.functions";
import type { BookingStatus } from "@/lib/booking-schema";
import { isUsingMockBackend } from "@/lib/mock-supabase-client";
import { shopQueryOptions, type Service } from "@/lib/shop-queries";
import {
  dateFromIso,
  formatDateLong,
  formatDuration,
  formatPrice,
  formatTime,
  shopNow,
} from "@/lib/shop";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/admin")({
  loader: async ({ context }) => {
    await Promise.all([
      context.queryClient.ensureQueryData(isAdminQueryOptions),
      context.queryClient.ensureQueryData(upcomingBookingsQueryOptions),
      context.queryClient.ensureQueryData(bookingHistoryQueryOptions),
      context.queryClient.ensureQueryData(shopQueryOptions),
    ]);
  },
  head: () => ({
    meta: [
      { title: "Owner dashboard — Sharp & Co." },
      { name: "description", content: "Manage appointments, history, and services at Sharp & Co." },
      { name: "robots", content: "noindex" },
      { property: "og:title", content: "Owner dashboard — Sharp & Co." },
      {
        property: "og:description",
        content: "Manage appointments, history, and services at Sharp & Co.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: AdminPage,
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
});

type AdminTab = "upcoming" | "history" | "services";

const STATUS_BADGE: Record<BookingStatus, { label: string; className: string }> = {
  confirmed: {
    label: "Confirmed",
    className: "border-primary/40 bg-accent text-primary",
  },
  completed: {
    label: "Completed",
    className: "border-emerald-500/40 bg-emerald-500/10 text-emerald-300",
  },
  no_show: {
    label: "No-show",
    className: "border-amber-500/40 bg-amber-500/10 text-amber-300",
  },
  cancelled: {
    label: "Cancelled",
    className: "border-border bg-muted text-muted-foreground",
  },
};

function AdminPage() {
  const { user } = Route.useRouteContext();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { data: isAdmin } = useSuspenseQuery(isAdminQueryOptions);
  const { data: upcomingBookings } = useSuspenseQuery(upcomingBookingsQueryOptions);
  const { data: historyBookings } = useSuspenseQuery(bookingHistoryQueryOptions);
  const { data: shop } = useSuspenseQuery(shopQueryOptions);

  const [tab, setTab] = useState<AdminTab>("upcoming");
  const [barberFilter, setBarberFilter] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<"all" | BookingStatus>("all");
  const [dateFilterMode, setDateFilterMode] = useState<"all" | "today" | "date">("all");
  const [selectedDate, setSelectedDate] = useState<Date | undefined>(undefined);
  const [datePickerOpen, setDatePickerOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [walkInOpen, setWalkInOpen] = useState(false);
  const [rescheduleTarget, setRescheduleTarget] = useState<RescheduleTarget | null>(null);
  const [editingService, setEditingService] = useState<Service | null>(null);

  const todayIso = shopNow().date;
  const activeBookings = tab === "history" ? historyBookings : upcomingBookings;

  const filteredBookings = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    const customDateIso = selectedDate ? format(selectedDate, "yyyy-MM-dd") : null;
    return activeBookings.filter((booking) => {
      if (barberFilter !== "all" && booking.barber_id !== barberFilter) return false;
      if (tab === "history" && statusFilter !== "all" && booking.status !== statusFilter) {
        return false;
      }
      const day = booking.starts_at.slice(0, 10);
      if (dateFilterMode === "today" && day !== todayIso) return false;
      if (dateFilterMode === "date" && customDateIso && day !== customDateIso) return false;
      if (query) {
        const haystack = [
          booking.customer_name,
          booking.customer_phone,
          booking.customer_email,
          booking.code ?? "",
          booking.barbers?.name ?? "",
          booking.services?.name ?? "",
        ]
          .join(" ")
          .toLowerCase();
        if (!haystack.includes(query)) return false;
      }
      return true;
    });
  }, [activeBookings, barberFilter, statusFilter, tab, dateFilterMode, selectedDate, todayIso, searchQuery]);

  const hasActiveFilters =
    barberFilter !== "all" ||
    (tab === "history" && statusFilter !== "all") ||
    dateFilterMode !== "all" ||
    searchQuery.trim().length > 0;

  const clearFilters = () => {
    setBarberFilter("all");
    setStatusFilter("all");
    setDateFilterMode("all");
    setSelectedDate(undefined);
    setSearchQuery("");
  };

  const invalidateBookingQueries = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ["admin-bookings"] }),
      queryClient.invalidateQueries({ queryKey: ["admin-history"] }),
      queryClient.invalidateQueries({ queryKey: ["busy"] }),
    ]);
  };

  const setStatusServer = useServerFn(updateBookingStatusMock);
  const updateStatus = useMutation({
    mutationFn: async ({ id, status }: { id: string; status: BookingStatus }) => {
      if (isUsingMockBackend()) {
        const res = await setStatusServer({ data: { id, status } });
        if (!res.ok) throw new Error("Booking status was not updated");
        return status;
      }
      const { data, error } = await supabase
        .from("bookings")
        .update({
          status,
          cancelled_at: status === "cancelled" ? new Date().toISOString() : null,
        })
        .eq("id", id)
        .select("id");
      if (error) throw error;
      if (!data || data.length === 0) throw new Error("Booking status was not updated");
      return status;
    },
    onSuccess: async (status) => {
      const messages: Record<BookingStatus, string> = {
        completed: "Marked as completed.",
        no_show: "Marked as no-show. The time slot is free again.",
        cancelled: "Appointment cancelled. The time is free again.",
        confirmed: "Appointment restored to confirmed.",
      };
      toast.success(messages[status]);
      await invalidateBookingQueries();
    },
    onError: () => toast.error("Couldn't update the appointment status. Please try again."),
  });

  const cancel = useMutation({
    mutationFn: async (id: string) => {
      if (isUsingMockBackend()) {
        const res = await cancelBookingMock({ data: { id } });
        if (!res.ok) throw new Error("Booking was not cancelled");
        return;
      }
      const { data, error } = await supabase
        .from("bookings")
        .update({ status: "cancelled", cancelled_at: new Date().toISOString() })
        .eq("id", id)
        .select("id");
      if (error) throw error;
      if (!data || data.length === 0) throw new Error("Booking was not cancelled");
    },
    onSuccess: async () => {
      toast.success("Appointment cancelled. The time is free again.");
      await invalidateBookingQueries();
    },
    onError: () => toast.error("Couldn't cancel the appointment. Please try again."),
  });

  async function handleSignOut() {
    await queryClient.cancelQueries();
    queryClient.clear();
    await supabase.auth.signOut();
    void navigate({ to: "/auth", replace: true });
  }

  const days = new Map<string, typeof filteredBookings>();
  for (const booking of filteredBookings) {
    const day = booking.starts_at.slice(0, 10);
    days.set(day, [...(days.get(day) ?? []), booking]);
  }

  return (
    <div className="min-h-screen bg-background">
      <header className="border-b border-border/60">
        <div className="mx-auto flex h-16 max-w-5xl items-center justify-between gap-4 px-4 sm:px-6">
          <Wordmark />
          <div className="flex min-w-0 items-center gap-3">
            <span className="hidden truncate text-sm text-muted-foreground sm:inline">
              {user.email}
            </span>
            <Button variant="outline" size="sm" onClick={handleSignOut}>
              Sign out
            </Button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-4 py-10 sm:px-6">
        {!isAdmin ? (
          <div className="mx-auto max-w-md rounded-lg border border-border bg-card p-8 text-center">
            <h1 className="text-2xl">No access</h1>
            <p className="mt-3 text-sm text-muted-foreground">
              {user.email} isn't the owner account for this shop. Sign out and sign in with the
              owner's email.
            </p>
            <Button asChild variant="outline" className="mt-6">
              <Link to="/">Back to the site</Link>
            </Button>
          </div>
        ) : (
          <>
            <p className="eyebrow">Owner area</p>
            <div className="mt-3 flex flex-wrap items-end justify-between gap-4">
              <div>
                <h1 className="text-3xl sm:text-4xl">
                  {tab === "upcoming"
                    ? "Upcoming bookings"
                    : tab === "history"
                      ? "Booking history"
                      : "Services & pricing"}
                </h1>
                <p className="mt-1 text-sm text-muted-foreground">
                  {tab === "services"
                    ? `${shop.services.length} ${shop.services.length === 1 ? "service" : "services"} on the menu`
                    : `${filteredBookings.length} of ${activeBookings.length} ${
                        activeBookings.length === 1 ? "appointment" : "appointments"
                      }`}
                </p>
              </div>
              <Button onClick={() => setWalkInOpen(true)} className="font-semibold">
                <Plus className="size-4" aria-hidden="true" />
                Add walk-in
              </Button>
            </div>

            {/* Section Tabs */}
            <div
              className="mt-6 inline-flex flex-wrap gap-1 rounded-md border border-border bg-card p-1"
              role="tablist"
              aria-label="Owner dashboard sections"
            >
              <button
                type="button"
                role="tab"
                aria-selected={tab === "upcoming"}
                onClick={() => setTab("upcoming")}
                className={cn(
                  "inline-flex items-center gap-2 rounded px-4 py-2 text-sm font-semibold transition-colors",
                  tab === "upcoming"
                    ? "bg-primary text-primary-foreground"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                <CalendarDays className="size-4" aria-hidden="true" />
                Upcoming ({upcomingBookings.length})
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={tab === "history"}
                onClick={() => setTab("history")}
                className={cn(
                  "inline-flex items-center gap-2 rounded px-4 py-2 text-sm font-semibold transition-colors",
                  tab === "history"
                    ? "bg-primary text-primary-foreground"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                <History className="size-4" aria-hidden="true" />
                History ({historyBookings.length})
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={tab === "services"}
                onClick={() => setTab("services")}
                className={cn(
                  "inline-flex items-center gap-2 rounded px-4 py-2 text-sm font-semibold transition-colors",
                  tab === "services"
                    ? "bg-primary text-primary-foreground"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                <Scissors className="size-4" aria-hidden="true" />
                Services
              </button>
            </div>

            {tab === "services" ? (
              <div className="mt-6 grid gap-4 md:grid-cols-3">
                {shop.services.map((service) => (
                  <article
                    key={service.id}
                    className="flex flex-col rounded-lg border border-border bg-card p-6"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <h2 className="text-xl">{service.name}</h2>
                      <p className="font-display text-2xl font-extrabold text-primary">
                        {formatPrice(service.price_cents)}
                      </p>
                    </div>
                    <p className="mt-2 flex items-center gap-1.5 text-sm text-muted-foreground">
                      <Clock className="size-4" aria-hidden="true" />
                      {formatDuration(service.duration_minutes)}
                    </p>
                    <p className="mt-3 flex-1 text-sm text-muted-foreground">
                      {service.description}
                    </p>
                    <Button
                      variant="outline"
                      className="mt-5 w-full"
                      onClick={() => setEditingService(service)}
                    >
                      <Pencil className="size-4" aria-hidden="true" />
                      Edit service
                    </Button>
                  </article>
                ))}
              </div>
            ) : (
              <>
                {/* Filters toolbar */}
                <div className="mt-6 flex flex-col gap-3 rounded-lg border border-border bg-card p-4 sm:flex-row sm:flex-wrap sm:items-center">
                  <div className="relative min-w-0 flex-1 sm:min-w-52">
                    <Search
                      className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
                      aria-hidden="true"
                    />
                    <Input
                      type="search"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Search name, phone, email, or code…"
                      aria-label="Search bookings"
                      className="pl-9"
                    />
                  </div>

                  <Select value={barberFilter} onValueChange={setBarberFilter}>
                    <SelectTrigger className="w-full sm:w-44" aria-label="Filter by barber">
                      <SelectValue placeholder="All barbers" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">All barbers</SelectItem>
                      {shop.barbers.map((barber) => (
                        <SelectItem key={barber.id} value={barber.id}>
                          {barber.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>

                  {tab === "history" ? (
                    <Select
                      value={statusFilter}
                      onValueChange={(value) => setStatusFilter(value as "all" | BookingStatus)}
                    >
                      <SelectTrigger className="w-full sm:w-40" aria-label="Filter by status">
                        <SelectValue placeholder="All statuses" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="all">All statuses</SelectItem>
                        <SelectItem value="completed">Completed</SelectItem>
                        <SelectItem value="no_show">No-show</SelectItem>
                        <SelectItem value="cancelled">Cancelled</SelectItem>
                        <SelectItem value="confirmed">Past unclosed</SelectItem>
                      </SelectContent>
                    </Select>
                  ) : null}

                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      type="button"
                      size="sm"
                      variant={dateFilterMode === "all" ? "default" : "outline"}
                      onClick={() => {
                        setDateFilterMode("all");
                        setSelectedDate(undefined);
                      }}
                    >
                      All dates
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant={dateFilterMode === "today" ? "default" : "outline"}
                      onClick={() => {
                        setDateFilterMode("today");
                        setSelectedDate(dateFromIso(todayIso));
                      }}
                    >
                      Today
                    </Button>
                    <Popover open={datePickerOpen} onOpenChange={setDatePickerOpen}>
                      <PopoverTrigger asChild>
                        <Button
                          type="button"
                          size="sm"
                          variant={dateFilterMode === "date" ? "default" : "outline"}
                        >
                          <CalendarDays className="size-4" aria-hidden="true" />
                          {dateFilterMode === "date" && selectedDate
                            ? format(selectedDate, "MMM d")
                            : "Pick date"}
                        </Button>
                      </PopoverTrigger>
                      <PopoverContent className="w-auto p-2" align="end">
                        <Calendar
                          mode="single"
                          selected={selectedDate}
                          onSelect={(d) => {
                            if (!d) return;
                            setSelectedDate(d);
                            setDateFilterMode("date");
                            setDatePickerOpen(false);
                          }}
                          className="pointer-events-auto bg-transparent"
                        />
                      </PopoverContent>
                    </Popover>
                    {hasActiveFilters ? (
                      <Button type="button" size="sm" variant="ghost" onClick={clearFilters}>
                        <X className="size-4" aria-hidden="true" />
                        Clear
                      </Button>
                    ) : null}
                  </div>
                </div>

                {filteredBookings.length === 0 ? (
                  <div className="mt-10 rounded-lg border border-dashed border-border p-12 text-center">
                    <CalendarX className="mx-auto size-8 text-muted-foreground" aria-hidden="true" />
                    <p className="mt-3 text-muted-foreground">
                      {hasActiveFilters
                        ? "No appointments match your filters."
                        : tab === "history"
                          ? "No past or cancelled appointments yet."
                          : "No upcoming appointments."}
                    </p>
                    {hasActiveFilters ? (
                      <Button variant="outline" size="sm" className="mt-4" onClick={clearFilters}>
                        Clear filters
                      </Button>
                    ) : null}
                  </div>
                ) : (
                  <div className="mt-8 space-y-10">
                    {[...days.entries()].map(([day, items]) => (
                      <section key={day}>
                        <h2 className="border-b border-border pb-3 text-xl">
                          {formatDateLong(day)}
                        </h2>
                        <ul className="divide-y divide-border">
                          {items.map((booking) => {
                            const badge = STATUS_BADGE[booking.status];
                            return (
                              <li
                                key={booking.id}
                                data-testid="booking-row"
                                className="grid gap-4 py-5 sm:grid-cols-[9rem_minmax(0,1fr)_auto] sm:items-center"
                              >
                                <div>
                                  <p className="font-display text-xl font-bold text-primary">
                                    {formatTime(booking.starts_at.slice(11, 16))}
                                  </p>
                                  <p className="text-xs text-muted-foreground">
                                    until {formatTime(booking.ends_at.slice(11, 16))}
                                  </p>
                                </div>
                                <div className="min-w-0">
                                  <div className="flex flex-wrap items-center gap-2">
                                    <p className="font-semibold">{booking.customer_name}</p>
                                    {booking.code ? (
                                      <span className="rounded border border-border bg-muted/60 px-1.5 py-0.5 font-mono text-[11px] font-medium tracking-wider text-muted-foreground">
                                        {booking.code}
                                      </span>
                                    ) : null}
                                    {tab === "history" || booking.status !== "confirmed" ? (
                                      <span
                                        className={cn(
                                          "rounded border px-2 py-0.5 text-[11px] font-semibold",
                                          badge.className,
                                        )}
                                      >
                                        {badge.label}
                                      </span>
                                    ) : null}
                                  </div>
                                  <p className="text-sm text-muted-foreground">
                                    {booking.services?.name ?? "Service"} with{" "}
                                    {booking.barbers?.name ?? "barber"}
                                    {booking.services
                                      ? ` · ${formatPrice(booking.services.price_cents)}`
                                      : ""}
                                  </p>
                                  <div className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-sm">
                                    <a
                                      href={`tel:${booking.customer_phone}`}
                                      className="inline-flex items-center gap-1.5 hover:text-primary"
                                    >
                                      <Phone className="size-3.5" aria-hidden="true" />
                                      {booking.customer_phone}
                                    </a>
                                    <a
                                      href={`mailto:${booking.customer_email}`}
                                      className="inline-flex min-w-0 items-center gap-1.5 hover:text-primary"
                                    >
                                      <Mail className="size-3.5 shrink-0" aria-hidden="true" />
                                      <span className="truncate">{booking.customer_email}</span>
                                    </a>
                                  </div>
                                </div>
                                <div className="flex flex-wrap gap-2 sm:justify-end">
                                  {booking.status === "confirmed" ? (
                                    <>
                                      <Button
                                        variant="outline"
                                        size="sm"
                                        disabled={updateStatus.isPending}
                                        onClick={() =>
                                          updateStatus.mutate({
                                            id: booking.id,
                                            status: "completed",
                                          })
                                        }
                                      >
                                        <CheckCircle2 className="size-3.5" aria-hidden="true" />
                                        Complete
                                      </Button>
                                      <Button
                                        variant="outline"
                                        size="sm"
                                        disabled={updateStatus.isPending}
                                        onClick={() =>
                                          updateStatus.mutate({
                                            id: booking.id,
                                            status: "no_show",
                                          })
                                        }
                                      >
                                        <UserX className="size-3.5" aria-hidden="true" />
                                        No-show
                                      </Button>
                                      {tab === "upcoming" ? (
                                        <Button
                                          variant="outline"
                                          size="sm"
                                          onClick={() =>
                                            setRescheduleTarget({
                                              id: booking.id,
                                              barberId: booking.barber_id,
                                              durationMinutes:
                                                booking.services?.duration_minutes ?? 30,
                                              serviceName: booking.services?.name ?? "Service",
                                              startsAt: booking.starts_at,
                                              customerName: booking.customer_name,
                                            })
                                          }
                                        >
                                          Reschedule
                                        </Button>
                                      ) : null}
                                      <AlertDialog>
                                        <AlertDialogTrigger asChild>
                                          <Button variant="outline" size="sm" className="w-fit">
                                            Cancel
                                          </Button>
                                        </AlertDialogTrigger>
                                        <AlertDialogContent>
                                          <AlertDialogHeader>
                                            <AlertDialogTitle>
                                              Cancel this appointment?
                                            </AlertDialogTitle>
                                            <AlertDialogDescription>
                                              {booking.customer_name}, {formatDateLong(day)} at{" "}
                                              {formatTime(booking.starts_at.slice(11, 16))}. The
                                              time becomes available to book again.
                                            </AlertDialogDescription>
                                          </AlertDialogHeader>
                                          <AlertDialogFooter>
                                            <AlertDialogCancel>Keep it</AlertDialogCancel>
                                            <AlertDialogAction
                                              onClick={() => cancel.mutate(booking.id)}
                                            >
                                              Cancel appointment
                                            </AlertDialogAction>
                                          </AlertDialogFooter>
                                        </AlertDialogContent>
                                      </AlertDialog>
                                    </>
                                  ) : (
                                    <Button
                                      variant="outline"
                                      size="sm"
                                      disabled={updateStatus.isPending}
                                      onClick={() =>
                                        updateStatus.mutate({
                                          id: booking.id,
                                          status: "confirmed",
                                        })
                                      }
                                    >
                                      <RotateCcw className="size-3.5" aria-hidden="true" />
                                      Restore
                                    </Button>
                                  )}
                                </div>
                              </li>
                            );
                          })}
                        </ul>
                      </section>
                    ))}
                  </div>
                )}
              </>
            )}

            <WalkInDialog open={walkInOpen} onOpenChange={setWalkInOpen} shop={shop} />
            <RescheduleDialog
              open={Boolean(rescheduleTarget)}
              onOpenChange={(open) => {
                if (!open) setRescheduleTarget(null);
              }}
              booking={rescheduleTarget}
              shop={shop}
            />
            <EditServiceDialog
              open={Boolean(editingService)}
              onOpenChange={(open) => {
                if (!open) setEditingService(null);
              }}
              service={editingService}
            />
          </>
        )}
      </main>
    </div>
  );
}
