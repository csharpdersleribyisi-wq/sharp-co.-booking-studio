import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { CalendarX, Mail, Phone } from "lucide-react";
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
import { Wordmark } from "@/components/site-header";
import { RouteError, RouteNotFound } from "@/components/route-states";
import { supabase } from "@/integrations/supabase/client";
import { isAdminQueryOptions, upcomingBookingsQueryOptions } from "@/lib/admin-queries";
import { cancelBookingMock } from "@/lib/booking.functions";
import { isUsingMockBackend } from "@/lib/mock-supabase-client";
import { formatDateLong, formatPrice, formatTime } from "@/lib/shop";

export const Route = createFileRoute("/_authenticated/admin")({
  loader: async ({ context }) => {
    await Promise.all([
      context.queryClient.ensureQueryData(isAdminQueryOptions),
      context.queryClient.ensureQueryData(upcomingBookingsQueryOptions),
    ]);
  },
  head: () => ({
    meta: [
      { title: "Upcoming bookings — Sharp & Co." },
      { name: "description", content: "Owner view of upcoming appointments at Sharp & Co." },
      { name: "robots", content: "noindex" },
      { property: "og:title", content: "Upcoming bookings — Sharp & Co." },
      { property: "og:description", content: "Owner view of upcoming appointments at Sharp & Co." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: AdminPage,
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
});

function AdminPage() {
  const { user } = Route.useRouteContext();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { data: isAdmin } = useSuspenseQuery(isAdminQueryOptions);
  const { data: bookings } = useSuspenseQuery(upcomingBookingsQueryOptions);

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
      await queryClient.invalidateQueries({ queryKey: ["admin-bookings"] });
      void queryClient.invalidateQueries({ queryKey: ["busy"] });
    },
    onError: () => toast.error("Couldn't cancel the appointment. Please try again."),
  });

  async function handleSignOut() {
    await queryClient.cancelQueries();
    queryClient.clear();
    await supabase.auth.signOut();
    void navigate({ to: "/auth", replace: true });
  }

  const days = new Map<string, typeof bookings>();
  for (const booking of bookings) {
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
            <div className="mt-3 flex flex-wrap items-end justify-between gap-3">
              <h1 className="text-3xl sm:text-4xl">Upcoming bookings</h1>
              <p className="text-sm text-muted-foreground">
                {bookings.length} {bookings.length === 1 ? "appointment" : "appointments"}
              </p>
            </div>

            {bookings.length === 0 ? (
              <div className="mt-10 rounded-lg border border-dashed border-border p-12 text-center">
                <CalendarX className="mx-auto size-8 text-muted-foreground" aria-hidden="true" />
                <p className="mt-3 text-muted-foreground">No upcoming appointments.</p>
              </div>
            ) : (
              <div className="mt-8 space-y-10">
                {[...days.entries()].map(([day, items]) => (
                  <section key={day}>
                    <h2 className="border-b border-border pb-3 text-xl">{formatDateLong(day)}</h2>
                    <ul className="divide-y divide-border">
                      {items.map((booking) => (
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
                            <p className="font-semibold">{booking.customer_name}</p>
                            <p className="text-sm text-muted-foreground">
                              {booking.services?.name ?? "Service"} with{" "}
                              {booking.barbers?.name ?? "barber"}
                              {booking.services ? ` · ${formatPrice(booking.services.price_cents)}` : ""}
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
                          <AlertDialog>
                            <AlertDialogTrigger asChild>
                              <Button variant="outline" size="sm" className="w-fit">
                                Cancel
                              </Button>
                            </AlertDialogTrigger>
                            <AlertDialogContent>
                              <AlertDialogHeader>
                                <AlertDialogTitle>Cancel this appointment?</AlertDialogTitle>
                                <AlertDialogDescription>
                                  {booking.customer_name}, {formatDateLong(day)} at{" "}
                                  {formatTime(booking.starts_at.slice(11, 16))}. The time becomes
                                  available to book again.
                                </AlertDialogDescription>
                              </AlertDialogHeader>
                              <AlertDialogFooter>
                                <AlertDialogCancel>Keep it</AlertDialogCancel>
                                <AlertDialogAction onClick={() => cancel.mutate(booking.id)}>
                                  Cancel appointment
                                </AlertDialogAction>
                              </AlertDialogFooter>
                            </AlertDialogContent>
                          </AlertDialog>
                        </li>
                      ))}
                    </ul>
                  </section>
                ))}
              </div>
            )}
          </>
        )}
      </main>
    </div>
  );
}
