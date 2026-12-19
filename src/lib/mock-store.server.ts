import type { BookingInput, BookingResult } from "./booking-schema";
import { MAX_DAYS_AHEAD, dateFromIso, minutesToTime, shopNow, timeToMinutes } from "./shop";

type MockService = {
  id: string;
  slug: string;
  name: string;
  description: string;
  price_cents: number;
  duration_minutes: number;
  sort_order: number;
};

type MockBarber = {
  id: string;
  slug: string;
  name: string;
  title: string;
  bio: string;
  active: boolean;
  sort_order: number;
};

type MockOpeningHour = {
  weekday: number;
  opens: string | null;
  closes: string | null;
};

type MockBooking = {
  id: string;
  service_id: string;
  barber_id: string;
  starts_at: string;
  ends_at: string;
  customer_name: string;
  customer_phone: string;
  customer_email: string;
  status: "confirmed" | "cancelled";
  created_at: string;
  cancelled_at: string | null;
};

const pad = (n: number) => String(n).padStart(2, "0");

function addDaysIso(isoDate: string, days: number): string {
  const d = dateFromIso(isoDate);
  d.setDate(d.getDate() + days);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function addMinutesToTimestamp(date: string, time: string, minutes: number): string {
  const total = timeToMinutes(time) + minutes;
  const extraDays = Math.floor(total / 1440);
  const minsInDay = total % 1440;
  const endDate = extraDays > 0 ? addDaysIso(date, extraDays) : date;
  return `${endDate}T${minutesToTime(minsInDay)}:00`;
}

// Seed data matching drizzle/migrations/0000_barbershop_booking_schema.sql
const SERVICES: MockService[] = [
  {
    id: "11111111-1111-4111-8111-111111111101",
    slug: "haircut",
    name: "Haircut",
    description: "Consultation, precision cut, wash and style, finished with a hot towel.",
    price_cents: 3500,
    duration_minutes: 30,
    sort_order: 1,
  },
  {
    id: "11111111-1111-4111-8111-111111111102",
    slug: "beard-trim",
    name: "Beard Trim",
    description: "Shape, line-up and razor edging, finished with beard oil.",
    price_cents: 2000,
    duration_minutes: 20,
    sort_order: 2,
  },
  {
    id: "11111111-1111-4111-8111-111111111103",
    slug: "combo",
    name: "Haircut & Beard Combo",
    description: "The full works: a tailored cut and a sculpted beard in one sitting.",
    price_cents: 5000,
    duration_minutes: 50,
    sort_order: 3,
  },
];

const BARBERS: MockBarber[] = [
  {
    id: "22222222-2222-4222-8222-222222222201",
    slug: "marco",
    name: "Marco Bellini",
    title: "Master Barber",
    bio: "Fifteen years behind the chair. Classic scissor cuts and sharp side parts.",
    active: true,
    sort_order: 1,
  },
  {
    id: "22222222-2222-4222-8222-222222222202",
    slug: "elias",
    name: "Elias Okafor",
    title: "Fade Specialist",
    bio: "Skin fades, tapers and crisp line-ups that hold their shape.",
    active: true,
    sort_order: 2,
  },
  {
    id: "22222222-2222-4222-8222-222222222203",
    slug: "jonas",
    name: "Jonas Varga",
    title: "Beard & Shave Expert",
    bio: "Hot towel shaves and beard sculpting with a steady hand.",
    active: true,
    sort_order: 3,
  },
];

const OPENING_HOURS: MockOpeningHour[] = [
  { weekday: 0, opens: null, closes: null },
  { weekday: 1, opens: "09:00:00", closes: "19:00:00" },
  { weekday: 2, opens: "09:00:00", closes: "19:00:00" },
  { weekday: 3, opens: "09:00:00", closes: "19:00:00" },
  { weekday: 4, opens: "09:00:00", closes: "19:00:00" },
  { weekday: 5, opens: "09:00:00", closes: "19:00:00" },
  { weekday: 6, opens: "09:00:00", closes: "17:00:00" },
];

function createSeedBookings(): MockBooking[] {
  const baseDate = shopNow().date;
  const openDays: string[] = [];
  for (let offset = 1; offset <= 14 && openDays.length < 3; offset++) {
    const day = addDaysIso(baseDate, offset);
    if (dateFromIso(day).getDay() !== 0) openDays.push(day);
  }

  const seeds: Array<{
    dayIdx: number;
    serviceSlug: string;
    barberSlug: string;
    time: string;
    name: string;
    phone: string;
    email: string;
    id: string;
  }> = [
    {
      dayIdx: 0,
      serviceSlug: "haircut",
      barberSlug: "marco",
      time: "10:00",
      name: "Daniel Reyes",
      phone: "555-0101",
      email: "daniel.reyes@example.com",
      id: "33333333-3333-4333-8333-333333333301",
    },
    {
      dayIdx: 0,
      serviceSlug: "combo",
      barberSlug: "elias",
      time: "11:30",
      name: "Tom Whitaker",
      phone: "555-0102",
      email: "tom.whitaker@example.com",
      id: "33333333-3333-4333-8333-333333333302",
    },
    {
      dayIdx: 0,
      serviceSlug: "beard-trim",
      barberSlug: "jonas",
      time: "14:00",
      name: "Amir Haddad",
      phone: "555-0103",
      email: "amir.haddad@example.com",
      id: "33333333-3333-4333-8333-333333333303",
    },
    {
      dayIdx: 1,
      serviceSlug: "haircut",
      barberSlug: "elias",
      time: "09:30",
      name: "Lukas Brandt",
      phone: "555-0104",
      email: "lukas.brandt@example.com",
      id: "33333333-3333-4333-8333-333333333304",
    },
    {
      dayIdx: 1,
      serviceSlug: "combo",
      barberSlug: "marco",
      time: "16:00",
      name: "Sam Okoye",
      phone: "555-0105",
      email: "sam.okoye@example.com",
      id: "33333333-3333-4333-8333-333333333305",
    },
    {
      dayIdx: 2,
      serviceSlug: "haircut",
      barberSlug: "jonas",
      time: "12:00",
      name: "Peter Lindqvist",
      phone: "555-0106",
      email: "peter.lindqvist@example.com",
      id: "33333333-3333-4333-8333-333333333306",
    },
  ];

  const createdAt = new Date().toISOString();
  const rows: MockBooking[] = [];
  for (const seed of seeds) {
    const day = openDays[seed.dayIdx];
    const service = SERVICES.find((s) => s.slug === seed.serviceSlug);
    const barber = BARBERS.find((b) => b.slug === seed.barberSlug);
    if (!day || !service || !barber) continue;
    rows.push({
      id: seed.id,
      service_id: service.id,
      barber_id: barber.id,
      starts_at: `${day}T${seed.time}:00`,
      ends_at: addMinutesToTimestamp(day, seed.time, service.duration_minutes),
      customer_name: seed.name,
      customer_phone: seed.phone,
      customer_email: seed.email,
      status: "confirmed",
      created_at: createdAt,
      cancelled_at: null,
    });
  }
  return rows;
}

const mockBookings: MockBooking[] = createSeedBookings();

let warnedMock = false;
function logMockOnce() {
  if (!warnedMock) {
    warnedMock = true;
    console.warn("[AI Studio] Using in-memory mock store (Supabase unavailable or unconfigured).");
  }
}

let backendUnavailable = false;

export function isSupabaseUnavailable(): boolean {
  return backendUnavailable;
}

export function markSupabaseUnavailable(reason?: unknown) {
  if (!backendUnavailable) {
    backendUnavailable = true;
    console.warn(
      "[AI Studio] Supabase backend unreachable — falling back to in-memory mock store.",
      reason instanceof Error ? reason.message : reason ?? "",
    );
  }
}

export function isSupabaseConfiguredServer(): boolean {
  return Boolean(process.env["SUPABASE_URL"] && process.env["SUPABASE_PUBLISHABLE_KEY"]);
}

export function getMockShopData() {
  logMockOnce();
  return {
    services: [...SERVICES]
      .sort((a, b) => a.sort_order - b.sort_order)
      .map(({ sort_order: _sort, ...rest }) => rest),
    barbers: BARBERS.filter((b) => b.active)
      .sort((a, b) => a.sort_order - b.sort_order)
      .map(({ active: _active, sort_order: _sort, ...rest }) => rest),
    hours: [...OPENING_HOURS].sort((a, b) => a.weekday - b.weekday),
  };
}

export function getMockBusySlots(barberId: string, date: string) {
  logMockOnce();
  return mockBookings
    .filter(
      (b) => b.barber_id === barberId && b.status === "confirmed" && b.starts_at.slice(0, 10) === date,
    )
    .sort((a, b) => a.starts_at.localeCompare(b.starts_at))
    .map((b) => ({ starts_at: b.starts_at, ends_at: b.ends_at }));
}

export function createMockBooking(data: BookingInput): BookingResult {
  logMockOnce();
  const service = SERVICES.find((s) => s.id === data.serviceId);
  if (!service) return { ok: false, code: "INVALID" };
  const barber = BARBERS.find((b) => b.id === data.barberId && b.active);
  if (!barber) return { ok: false, code: "INVALID" };

  const now = shopNow();
  const startsAt = `${data.date}T${data.time}:00`;
  const nowTimestamp = `${now.date}T${now.time}:00`;
  const maxDate = addDaysIso(now.date, MAX_DAYS_AHEAD);
  if (startsAt <= nowTimestamp || data.date > maxDate) {
    return { ok: false, code: "INVALID_TIME" };
  }

  const weekday = dateFromIso(data.date).getDay();
  const hours = OPENING_HOURS.find((h) => h.weekday === weekday);
  const endsAt = addMinutesToTimestamp(data.date, data.time, service.duration_minutes);
  const endDate = endsAt.slice(0, 10);
  const endMinutes = timeToMinutes(endsAt.slice(11, 16));
  const startMinutes = timeToMinutes(data.time);

  if (
    !hours?.opens ||
    !hours.closes ||
    startMinutes < timeToMinutes(hours.opens) ||
    endDate !== data.date ||
    endMinutes > timeToMinutes(hours.closes)
  ) {
    return { ok: false, code: "OUTSIDE_HOURS" };
  }

  const overlaps = mockBookings.some(
    (b) =>
      b.barber_id === data.barberId &&
      b.status === "confirmed" &&
      startsAt < b.ends_at &&
      endsAt > b.starts_at,
  );
  if (overlaps) return { ok: false, code: "SLOT_TAKEN" };

  const id = crypto.randomUUID();
  mockBookings.push({
    id,
    service_id: service.id,
    barber_id: barber.id,
    starts_at: startsAt,
    ends_at: endsAt,
    customer_name: data.name.trim(),
    customer_phone: data.phone.trim(),
    customer_email: data.email.trim().toLowerCase(),
    status: "confirmed",
    created_at: new Date().toISOString(),
    cancelled_at: null,
  });

  return { ok: true, booking: { id, startsAt, endsAt } };
}

export function getMockUpcomingBookings() {
  logMockOnce();
  const now = shopNow();
  const nowTs = `${now.date}T${now.time}:00`;
  return mockBookings
    .filter((b) => b.status === "confirmed" && b.ends_at >= nowTs)
    .sort((a, b) => a.starts_at.localeCompare(b.starts_at))
    .map((b) => {
      const service = SERVICES.find((s) => s.id === b.service_id);
      const barber = BARBERS.find((bar) => bar.id === b.barber_id);
      return {
        id: b.id,
        starts_at: b.starts_at,
        ends_at: b.ends_at,
        customer_name: b.customer_name,
        customer_phone: b.customer_phone,
        customer_email: b.customer_email,
        services: service ? { name: service.name, price_cents: service.price_cents } : null,
        barbers: barber ? { name: barber.name } : null,
      };
    });
}

export function cancelMockBooking(id: string): boolean {
  logMockOnce();
  const booking = mockBookings.find((b) => b.id === id && b.status === "confirmed");
  if (!booking) return false;
  booking.status = "cancelled";
  booking.cancelled_at = new Date().toISOString();
  return true;
}
