import { useMemo, useState } from "react";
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
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { createWalkInBooking, getBusySlots } from "@/lib/booking.functions";
import { ANY_BARBER_ID, walkInInputSchema } from "@/lib/booking-schema";
import type { ShopData } from "@/lib/shop-queries";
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

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  shop: ShopData;
};

export function WalkInDialog({ open, onOpenChange, shop }: Props) {
  const queryClient = useQueryClient();
  const today = dateFromIso(shopNow().date);

  const [serviceId, setServiceId] = useState<string>(shop.services[0]?.id ?? "");
  const [barberId, setBarberId] = useState<string>(ANY_BARBER_ID);
  const [date, setDate] = useState<Date | undefined>(today);
  const [time, setTime] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [formError, setFormError] = useState<string | null>(null);

  const service = shop.services.find((s) => s.id === serviceId);
  const dateStr = date ? format(date, "yyyy-MM-dd") : null;
  const closedWeekdays = useMemo(
    () => [0, 1, 2, 3, 4, 5, 6].filter((d) => !shop.hours.find((h) => h.weekday === d)?.opens),
    [shop.hours],
  );

  const fetchBusy = useServerFn(getBusySlots);
  const busyQuery = useQuery({
    queryKey: ["busy-walkin", barberId, dateStr],
    queryFn: () => fetchBusy({ data: { barberId, date: dateStr ?? "" } }),
    enabled: Boolean(open && barberId && dateStr),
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

  const resetForm = () => {
    setName("");
    setPhone("");
    setEmail("");
    setTime(null);
    setFormError(null);
  };

  const submitWalkIn = useServerFn(createWalkInBooking);
  const mutation = useMutation({
    mutationFn: () => {
      if (!dateStr || !time) throw new Error("Choose a date and time");
      const parsed = walkInInputSchema.safeParse({
        serviceId,
        barberId,
        date: dateStr,
        time,
        name,
        phone,
        email,
      });
      if (!parsed.success) {
        throw new Error(parsed.error.issues[0]?.message ?? "Please check the guest details.");
      }
      return submitWalkIn({ data: parsed.data });
    },
    onSuccess: async (result) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["admin-bookings"] }),
        queryClient.invalidateQueries({ queryKey: ["busy"] }),
        queryClient.invalidateQueries({ queryKey: ["busy-walkin"] }),
      ]);
      if (result.ok) {
        toast.success(
          `Walk-in booked${result.booking.barberName ? ` with ${result.booking.barberName}` : ""}${
            result.booking.code ? ` (${result.booking.code})` : ""
          }.`,
        );
        resetForm();
        onOpenChange(false);
        return;
      }
      if (result.code === "SLOT_TAKEN" || result.code === "OUTSIDE_HOURS" || result.code === "INVALID_TIME") {
        setFormError("That time is no longer available. Please pick another slot.");
        setTime(null);
      } else {
        setFormError("Couldn't save the walk-in booking. Please check the details.");
      }
    },
    onError: (err) => {
      setFormError(err instanceof Error ? err.message : "Couldn't save the walk-in booking.");
    },
  });

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) setFormError(null);
        onOpenChange(next);
      }}
    >
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle className="font-display text-2xl">Add walk-in booking</DialogTitle>
          <DialogDescription>
            Reserve the next free chair directly on the schedule. Phone and email are optional.
          </DialogDescription>
        </DialogHeader>

        <form
          className="grid gap-5 py-2"
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            setFormError(null);
            mutation.mutate();
          }}
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="grid gap-2">
              <Label htmlFor="walkin-service">Service</Label>
              <Select
                value={serviceId}
                onValueChange={(value) => {
                  setServiceId(value);
                  setTime(null);
                }}
              >
                <SelectTrigger id="walkin-service">
                  <SelectValue placeholder="Choose a service" />
                </SelectTrigger>
                <SelectContent>
                  {shop.services.map((s) => (
                    <SelectItem key={s.id} value={s.id}>
                      {s.name} ({formatDuration(s.duration_minutes)} · {formatPrice(s.price_cents)})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="grid gap-2">
              <Label htmlFor="walkin-barber">Barber</Label>
              <Select
                value={barberId}
                onValueChange={(value) => {
                  setBarberId(value);
                  setTime(null);
                }}
              >
                <SelectTrigger id="walkin-barber">
                  <SelectValue placeholder="Choose a barber" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={ANY_BARBER_ID}>Any available barber</SelectItem>
                  {shop.barbers.map((b) => (
                    <SelectItem key={b.id} value={b.id}>
                      {b.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <div className="grid gap-2">
              <Label htmlFor="walkin-name">Guest name</Label>
              <Input
                id="walkin-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Alex Morgan"
                maxLength={100}
              />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="walkin-phone">Phone (optional)</Label>
              <Input
                id="walkin-phone"
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="555-0199"
                maxLength={20}
              />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="walkin-email">Email (optional)</Label>
              <Input
                id="walkin-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="guest@example.com"
                maxLength={255}
              />
            </div>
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

          {formError ? (
            <p className="text-sm text-destructive" role="alert">
              {formError}
            </p>
          ) : null}

          <DialogFooter>
            <Button variant="outline" type="button" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={!dateStr || !time || mutation.isPending} className="font-semibold">
              {mutation.isPending ? "Booking…" : "Book walk-in"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
