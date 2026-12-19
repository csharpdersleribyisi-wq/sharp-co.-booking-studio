import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { addDays, format } from "date-fns";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { getBusySlots, rescheduleBooking } from "@/lib/booking.functions";
import { ANY_BARBER_ID } from "@/lib/booking-schema";
import type { ShopData } from "@/lib/shop-queries";
import { computeAnyBarberSlots, computeSlots } from "@/lib/slots";
import {
  MAX_DAYS_AHEAD,
  dateFromIso,
  formatDateLong,
  formatTime,
  shopNow,
} from "@/lib/shop";
import { cn } from "@/lib/utils";

export type RescheduleTarget = {
  id: string;
  barberId: string;
  durationMinutes: number;
  serviceName: string;
  startsAt: string;
  customerName: string;
  code?: string;
  email?: string;
};

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  booking: RescheduleTarget | null;
  shop: ShopData;
  onSuccess?: (result: {
    id: string;
    startsAt: string;
    endsAt: string;
    barberId?: string;
    barberName?: string;
  }) => void;
};

export function RescheduleDialog({ open, onOpenChange, booking, shop, onSuccess }: Props) {
  const queryClient = useQueryClient();
  const [barberId, setBarberId] = useState<string>(booking?.barberId ?? ANY_BARBER_ID);
  const [date, setDate] = useState<Date | undefined>(
    booking ? dateFromIso(booking.startsAt.slice(0, 10)) : undefined,
  );
  const [time, setTime] = useState<string | null>(null);

  useEffect(() => {
    if (open && booking) {
      setBarberId(booking.barberId);
      setDate(dateFromIso(booking.startsAt.slice(0, 10)));
      setTime(null);
    }
  }, [open, booking]);

  const dateStr = date ? format(date, "yyyy-MM-dd") : null;
  const closedWeekdays = useMemo(
    () => [0, 1, 2, 3, 4, 5, 6].filter((d) => !shop.hours.find((h) => h.weekday === d)?.opens),
    [shop.hours],
  );

  const fetchBusy = useServerFn(getBusySlots);
  const busyQuery = useQuery({
    queryKey: ["busy-reschedule", booking?.id, barberId, dateStr],
    queryFn: () =>
      fetchBusy({
        data: {
          barberId,
          date: dateStr ?? "",
          ...(booking?.id ? { excludeBookingId: booking.id } : {}),
        },
      }),
    enabled: Boolean(open && booking && barberId && dateStr),
  });

  const slots = useMemo(() => {
    if (!booking || !dateStr || !date || !busyQuery.data) return [];
    const hours = shop.hours.find((h) => h.weekday === date.getDay());
    const baseInput = {
      date: dateStr,
      opens: hours?.opens ?? null,
      closes: hours?.closes ?? null,
      durationMinutes: booking.durationMinutes,
      now: shopNow(),
    };
    if (busyQuery.data.mode === "any") {
      return computeAnyBarberSlots({
        ...baseInput,
        busyByBarber: busyQuery.data.busyByBarber.map((entry) => entry.busy),
      });
    }
    return computeSlots({ ...baseInput, busy: busyQuery.data.busy });
  }, [booking, dateStr, date, busyQuery.data, shop.hours]);

  const submitReschedule = useServerFn(rescheduleBooking);
  const mutation = useMutation({
    mutationFn: () => {
      if (!booking || !dateStr || !time) throw new Error("Missing selection");
      return submitReschedule({
        data: {
          id: booking.id,
          barberId,
          date: dateStr,
          time,
          ...(booking.code ? { code: booking.code } : {}),
          ...(booking.email ? { email: booking.email } : {}),
        },
      });
    },
    onSuccess: async (result) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["admin-bookings"] }),
        queryClient.invalidateQueries({ queryKey: ["busy"] }),
        queryClient.invalidateQueries({ queryKey: ["busy-reschedule"] }),
      ]);
      if (result.ok) {
        toast.success("Appointment rescheduled.");
        onOpenChange(false);
        onSuccess?.(result.booking);
        return;
      }
      if (result.code === "SLOT_TAKEN" || result.code === "OUTSIDE_HOURS" || result.code === "INVALID_TIME") {
        toast.error("That time isn't available. Please choose another slot.");
        setTime(null);
      } else {
        toast.error("Couldn't reschedule the appointment. Please try again.");
      }
    },
    onError: () => toast.error("Couldn't reschedule the appointment. Please try again."),
  });

  const today = dateFromIso(shopNow().date);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle className="font-display text-2xl">Reschedule appointment</DialogTitle>
          <DialogDescription>
            {booking
              ? `${booking.customerName} · ${booking.serviceName} (currently ${formatDateLong(
                  booking.startsAt.slice(0, 10),
                )} at ${formatTime(booking.startsAt.slice(11, 16))})`
              : ""}
          </DialogDescription>
        </DialogHeader>

        <div className="grid gap-5 py-2">
          <div className="grid gap-2">
            <Label htmlFor="reschedule-barber">Barber</Label>
            <Select
              value={barberId}
              onValueChange={(value) => {
                setBarberId(value);
                setTime(null);
              }}
            >
              <SelectTrigger id="reschedule-barber">
                <SelectValue placeholder="Choose a barber" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={ANY_BARBER_ID}>Any available barber</SelectItem>
                {shop.barbers.map((b) => (
                  <SelectItem key={b.id} value={b.id}>
                    {b.name} — {b.title}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="grid gap-5 sm:grid-cols-[auto_minmax(0,1fr)]">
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
                className="pointer-events-auto bg-transparent [--cell-size:2.25rem]"
              />
            </div>

            <div>
              {!dateStr ? (
                <p className="text-sm text-muted-foreground">Pick a date to see free times.</p>
              ) : busyQuery.isPending ? (
                <p className="text-sm text-muted-foreground">Loading times…</p>
              ) : busyQuery.isError ? (
                <p className="text-sm text-destructive">Couldn't load available times.</p>
              ) : (
                <>
                  <p className="text-sm font-semibold">{formatDateLong(dateStr)}</p>
                  {slots.some((s) => s.available) ? (
                    <div className="mt-3 grid grid-cols-3 gap-2">
                      {slots.map((slot) => (
                        <button
                          key={slot.time}
                          type="button"
                          disabled={!slot.available}
                          aria-pressed={time === slot.time}
                          onClick={() => setTime(slot.time)}
                          className={cn(
                            "rounded-md border px-2 py-2 text-xs font-medium transition-colors focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring sm:text-sm",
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
                    <p className="mt-3 text-sm text-muted-foreground">
                      No free times left on this day. Try another date.
                    </p>
                  )}
                </>
              )}
            </div>
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" type="button" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            type="button"
            disabled={!dateStr || !time || mutation.isPending}
            onClick={() => mutation.mutate()}
            className="font-semibold"
          >
            {mutation.isPending ? "Saving…" : "Save new time"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
