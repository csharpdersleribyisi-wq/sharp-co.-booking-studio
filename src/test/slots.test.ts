import { describe, expect, it } from "vitest";
import { computeAnyBarberSlots, computeSlots } from "@/lib/slots";

const base = {
  date: "2026-12-08",
  opens: "09:00:00",
  closes: "17:00:00",
  now: { date: "2026-12-06", minutes: 600 },
};
const taken = [{ starts_at: "2026-12-08T10:00:00", ends_at: "2026-12-08T10:30:00" }];
const availability = (slots: ReturnType<typeof computeSlots>) =>
  Object.fromEntries(slots.map((s) => [s.time, s.available]));

describe("computeSlots", () => {
  it("blocks a slot that is already booked for the same barber", () => {
    const slots = availability(computeSlots({ ...base, durationMinutes: 30, busy: taken }));
    expect(slots["10:00"]).toBe(false);
    expect(slots["09:30"]).toBe(true);
    expect(slots["10:30"]).toBe(true);
  });

  it("blocks a longer service that would run into an existing booking", () => {
    const slots = availability(computeSlots({ ...base, durationMinutes: 50, busy: taken }));
    expect(slots["09:00"]).toBe(true);
    expect(slots["09:30"]).toBe(false);
    expect(slots["10:00"]).toBe(false);
    expect(slots["10:30"]).toBe(true);
  });

  it("does not offer slots that would end after closing time", () => {
    const times = computeSlots({ ...base, durationMinutes: 50, busy: [] }).map((s) => s.time);
    expect(times.at(-1)).toBe("16:00");
  });

  it("offers nothing on a closed day", () => {
    expect(computeSlots({ ...base, opens: null, closes: null, durationMinutes: 30, busy: [] })).toEqual([]);
  });

  it("blocks times that have already passed today", () => {
    const slots = availability(
      computeSlots({ ...base, durationMinutes: 30, busy: [], now: { date: "2026-12-08", minutes: 600 } }),
    );
    expect(slots["09:30"]).toBe(false);
    expect(slots["10:00"]).toBe(false);
    expect(slots["10:30"]).toBe(true);
  });
});

describe("computeAnyBarberSlots", () => {
  it("keeps a slot open if at least one barber is free", () => {
    const slots = availability(
      computeAnyBarberSlots({
        ...base,
        durationMinutes: 30,
        busyByBarber: [taken, []],
      }),
    );
    expect(slots["10:00"]).toBe(true);
  });

  it("blocks a long service when no single barber has a continuous gap", () => {
    const barberA = [{ starts_at: "2026-12-08T10:00:00", ends_at: "2026-12-08T10:30:00" }];
    const barberB = [{ starts_at: "2026-12-08T10:30:00", ends_at: "2026-12-08T11:00:00" }];
    const slots = availability(
      computeAnyBarberSlots({
        ...base,
        durationMinutes: 50,
        busyByBarber: [barberA, barberB],
      }),
    );
    // 10:00-10:50 hits barberA (10:00-10:30) and barberB (10:30-11:00).
    expect(slots["10:00"]).toBe(false);
    expect(slots["09:30"]).toBe(true);
  });
});
