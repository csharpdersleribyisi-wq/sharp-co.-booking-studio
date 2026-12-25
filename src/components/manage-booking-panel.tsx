import { useEffect, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { CalendarPlus, Search } from "lucide-react";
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
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RescheduleDialog, type RescheduleTarget } from "@/components/reschedule-dialog";
import { cancelBookingByCode, lookupBooking } from "@/lib/booking.functions";
import { lookupBookingSchema, type BookingStatus, type ManagedBooking } from "@/lib/booking-schema";
import { downloadBookingIcs } from "@/lib/calendar";
import type { ShopData } from "@/lib/shop-queries";
import { formatDateLong, formatDuration, formatPrice, formatTime } from "@/lib/shop";

const STATUS_BADGE: Record<BookingStatus, { label: string; className: string }> = {
  confirmed: {
    label: "Confirmed",
    className: "rounded border border-primary/40 bg-accent px-2.5 py-1 text-xs font-semibold text-primary",
  },
  completed: {
    label: "Completed",
    className: "rounded border border-emerald-500/40 bg-emerald-500/10 px-2.5 py-1 text-xs font-semibold text-emerald-300",
  },
  no_show: {
    label: "No-show",
    className: "rounded border border-amber-500/40 bg-amber-500/10 px-2.5 py-1 text-xs font-semibold text-amber-300",
  },
  cancelled: {
    label: "Cancelled",
    className: "rounded border border-border bg-muted px-2.5 py-1 text-xs font-semibold text-muted-foreground",
  },
};

type Props = {
  shop: ShopData;
  initialCode?: string;
  initialEmail?: string;
};

export function ManageBookingPanel({ shop, initialCode, initialEmail }: Props) {
  const queryClient = useQueryClient();
  const [code, setCode] = useState(initialCode ?? "");
  const [email, setEmail] = useState(initialEmail ?? "");
  const [error, setError] = useState<string | null>(null);
  const [found, setFound] = useState<ManagedBooking | null>(null);
  const [rescheduleTarget, setRescheduleTarget] = useState<RescheduleTarget | null>(null);

  useEffect(() => {
    if (initialCode) setCode(initialCode);
    if (initialEmail) setEmail(initialEmail);
  }, [initialCode, initialEmail]);

  const performLookup = useServerFn(lookupBooking);
  const lookupMutation = useMutation({
    mutationFn: () => {
      const parsed = lookupBookingSchema.safeParse({ code, email });
      if (!parsed.success) {
        throw new Error(parsed.error.issues[0]?.message ?? "Enter your booking code and email.");
      }
      return performLookup({ data: parsed.data });
    },
    onSuccess: (result) => {
      if (result.ok) {
        setError(null);
        setFound(result.booking);
      } else {
        setFound(null);
        setError("We couldn't find a booking matching that code and email.");
      }
    },
    onError: (err) => {
      setFound(null);
      setError(err instanceof Error ? err.message : "Couldn't look up your booking.");
    },
  });

  const performCancel = useServerFn(cancelBookingByCode);
  const cancelMutation = useMutation({
    mutationFn: () => {
      if (!found) throw new Error("No booking selected");
      return performCancel({ data: { code: found.code, email: found.customerEmail } });
    },
    onSuccess: async (res) => {
      if (!res.ok) {
        toast.error("Couldn't cancel this booking. Please try again.");
        return;
      }
      setFound((prev) => (prev ? { ...prev, status: "cancelled" } : prev));
      toast.success("Your appointment has been cancelled.");
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["busy"] }),
        queryClient.invalidateQueries({ queryKey: ["admin-bookings"] }),
      ]);
    },
    onError: () => toast.error("Couldn't cancel this booking. Please try again."),
  });

  return (
    <div className="max-w-2xl">
      <div className="rounded-lg border border-border bg-card p-6 sm:p-8">
        <h2 className="text-2xl">Find your appointment</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          Enter your booking code and the email address you booked with to reschedule or cancel.
        </p>

        <form
          className="mt-6 grid gap-4 sm:grid-cols-2"
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            setError(null);
            lookupMutation.mutate();
          }}
        >
          <div className="grid gap-2">
            <Label htmlFor="manage-code">Booking code</Label>
            <Input
              id="manage-code"
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase())}
              placeholder="SHARP-1001"
              maxLength={24}
              className="font-mono uppercase"
            />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="manage-email">Email</Label>
            <Input
              id="manage-email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              maxLength={255}
            />
          </div>
          <div className="sm:col-span-2">
            <Button type="submit" disabled={lookupMutation.isPending} className="font-semibold">
              <Search className="size-4" aria-hidden="true" />
              {lookupMutation.isPending ? "Looking up…" : "Find booking"}
            </Button>
          </div>
        </form>

        {error ? (
          <p className="mt-4 text-sm text-destructive" role="alert">
            {error}
          </p>
        ) : null}
      </div>

      {found ? (
        <div className="mt-6 rounded-lg border border-border bg-card p-6 sm:p-8">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="font-mono text-xs font-medium tracking-wider text-primary">
                {found.code}
              </p>
              <h3 className="mt-1 text-2xl">{found.serviceName}</h3>
            </div>
            <span className={STATUS_BADGE[found.status].className}>
              {STATUS_BADGE[found.status].label}
            </span>
          </div>

          <dl className="mt-6 divide-y divide-border border-y border-border text-sm">
            <div className="grid grid-cols-[6rem_minmax(0,1fr)] gap-4 py-3">
              <dt className="text-muted-foreground">Barber</dt>
              <dd className="font-medium">{found.barberName}</dd>
            </div>
            <div className="grid grid-cols-[6rem_minmax(0,1fr)] gap-4 py-3">
              <dt className="text-muted-foreground">Date</dt>
              <dd className="font-medium">{formatDateLong(found.startsAt.slice(0, 10))}</dd>
            </div>
            <div className="grid grid-cols-[6rem_minmax(0,1fr)] gap-4 py-3">
              <dt className="text-muted-foreground">Time</dt>
              <dd className="font-medium">
                {formatTime(found.startsAt.slice(11, 16))} · {formatDuration(found.durationMinutes)}
              </dd>
            </div>
            <div className="grid grid-cols-[6rem_minmax(0,1fr)] gap-4 py-3">
              <dt className="text-muted-foreground">Price</dt>
              <dd className="font-medium">{formatPrice(found.priceCents)}</dd>
            </div>
            <div className="grid grid-cols-[6rem_minmax(0,1fr)] gap-4 py-3">
              <dt className="text-muted-foreground">Guest</dt>
              <dd className="font-medium">{found.customerName}</dd>
            </div>
          </dl>

          {found.status === "confirmed" ? (
            <div className="mt-6 flex flex-wrap gap-3">
              <Button
                className="font-semibold"
                onClick={() =>
                  setRescheduleTarget({
                    id: found.id,
                    barberId: found.barberId,
                    durationMinutes: found.durationMinutes,
                    serviceName: found.serviceName,
                    startsAt: found.startsAt,
                    customerName: found.customerName,
                    code: found.code,
                    email: found.customerEmail,
                  })
                }
              >
                Reschedule
              </Button>
              <Button
                variant="outline"
                onClick={() => {
                  downloadBookingIcs({
                    uid: found.id,
                    title: found.serviceName,
                    barberName: found.barberName,
                    startsAt: found.startsAt,
                    endsAt: found.endsAt,
                    code: found.code,
                    priceCents: found.priceCents,
                  });
                  toast.success("Calendar invite downloaded.");
                }}
              >
                <CalendarPlus className="size-4" aria-hidden="true" />
                Add to calendar (.ics)
              </Button>
              <AlertDialog>
                <AlertDialogTrigger asChild>
                  <Button variant="outline">Cancel booking</Button>
                </AlertDialogTrigger>
                <AlertDialogContent>
                  <AlertDialogHeader>
                    <AlertDialogTitle>Cancel your appointment?</AlertDialogTitle>
                    <AlertDialogDescription>
                      {found.serviceName} on {formatDateLong(found.startsAt.slice(0, 10))} at{" "}
                      {formatTime(found.startsAt.slice(11, 16))}. Your time slot will be released
                      immediately.
                    </AlertDialogDescription>
                  </AlertDialogHeader>
                  <AlertDialogFooter>
                    <AlertDialogCancel>Keep booking</AlertDialogCancel>
                    <AlertDialogAction onClick={() => cancelMutation.mutate()}>
                      Yes, cancel it
                    </AlertDialogAction>
                  </AlertDialogFooter>
                </AlertDialogContent>
              </AlertDialog>
            </div>
          ) : (
            <p className="mt-5 text-sm text-muted-foreground">
              {found.status === "cancelled"
                ? "This appointment has been cancelled. You can book a new time from the booking tab."
                : found.status === "completed"
                  ? "This appointment has been completed. We look forward to seeing you again."
                  : "This appointment was marked as a no-show. You can book a new time from the booking tab."}
            </p>
          )}
        </div>
      ) : null}

      <RescheduleDialog
        open={Boolean(rescheduleTarget)}
        onOpenChange={(open) => {
          if (!open) setRescheduleTarget(null);
        }}
        booking={rescheduleTarget}
        shop={shop}
        onSuccess={(updated) => {
          setFound((prev) =>
            prev
              ? {
                  ...prev,
                  startsAt: updated.startsAt,
                  endsAt: updated.endsAt,
                  barberId: updated.barberId ?? prev.barberId,
                  barberName: updated.barberName ?? prev.barberName,
                }
              : prev,
          );
        }}
      />
    </div>
  );
}
