import { SLOT_STEP_MINUTES, minutesToTime, timeToMinutes } from "./shop";

/** A taken range, as shop-local timestamps like "2026-12-07T10:00:00". */
export type BusyRange = { starts_at: string; ends_at: string };

export type Slot = { time: string; available: boolean };

export type SlotInput = {
  /** Day being booked, "YYYY-MM-DD". */
  date: string;
  /** Opening and closing time for that weekday; null when closed. */
  opens: string | null;
  closes: string | null;
  durationMinutes: number;
  busy: BusyRange[];
  /** Current shop-local date and minutes since midnight. */
  now: { date: string; minutes: number };
  stepMinutes?: number;
};

/**
 * Start times a service could begin at on one day for one barber. A slot is
 * unavailable when it is in the past or would overlap an existing booking.
 * Slots that would run past closing time are not listed at all.
 */
export function computeSlots(input: SlotInput): Slot[] {
  const { date, opens, closes, durationMinutes, busy, now } = input;
  if (!opens || !closes) return [];
  const step = input.stepMinutes ?? SLOT_STEP_MINUTES;
  const open = timeToMinutes(opens);
  const close = timeToMinutes(closes);

  const taken = busy
    .filter((b) => b.starts_at.slice(0, 10) === date)
    .map((b) => ({
      start: timeToMinutes(b.starts_at.slice(11, 16)),
      end: timeToMinutes(b.ends_at.slice(11, 16)),
    }));

  const slots: Slot[] = [];
  for (let start = open; start + durationMinutes <= close; start += step) {
    const end = start + durationMinutes;
    const inPast = date < now.date || (date === now.date && start <= now.minutes);
    const overlaps = taken.some((t) => start < t.end && end > t.start);
    slots.push({ time: minutesToTime(start), available: !inPast && !overlaps });
  }
  return slots;
}

/**
 * Combined availability across multiple barbers. A slot is available when at
 * least one barber can fit the full service duration without overlapping any
 * of their own bookings.
 */
export function computeAnyBarberSlots(
  input: Omit<SlotInput, "busy"> & { busyByBarber: BusyRange[][]; exclude?: BusyRange },
): Slot[] {
  const { busyByBarber, exclude, ...rest } = input;
  if (busyByBarber.length === 0) return [];
  const perBarber = busyByBarber.map((busy) => {
    const filtered = exclude
      ? busy.filter((b) => !(b.starts_at === exclude.starts_at && b.ends_at === exclude.ends_at))
      : busy;
    return computeSlots({ ...rest, busy: filtered });
  });
  const first = perBarber[0] ?? [];
  return first.map((slot, index) => ({
    time: slot.time,
    available: perBarber.some((list) => list[index]?.available === true),
  }));
}
