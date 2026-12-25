import {
  ANY_BARBER_ID,
  type BookingInput,
  type BookingResult,
  type BookingStatus,
  type ManagedBooking,
  type RescheduleInput,
  type UpdateServiceInput,
  type WalkInInput,
} from "./booking-schema";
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
  code: string;
  service_id: string;
  barber_id: string;
  starts_at: string;
  ends_at: string;
  customer_name: string;
  customer_phone: string;
  customer_email: string;
  status: BookingStatus;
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

const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

function generateBookingCode(existingCodes: Set<string>): string {
  for (let attempt = 0; attempt < 20; attempt++) {
    let suffix = "";
    for (let i = 0; i < 4; i++) {
      suffix += CODE_ALPHABET[Math.floor(Math.random() * CODE_ALPHABET.length)];
    }
    const candidate = `SHARP-${suffix}`;
    if (!existingCodes.has(candidate)) return candidate;
  }
  return `SHARP-${Date.now().toString(36).slice(-4).toUpperCase()}`;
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
    code: string;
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
      code: "SHARP-1001",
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
      code: "SHARP-1002",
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
      code: "SHARP-1003",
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
      code: "SHARP-1004",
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
      code: "SHARP-1005",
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
      code: "SHARP-1006",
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
      code: seed.code,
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

  // Seed a few recent history records so the owner History tab is immediately populated.
  const pastOpenDays: string[] = [];
  for (let offset = 1; offset <= 10 && pastOpenDays.length < 2; offset++) {
    const day = addDaysIso(baseDate, -offset);
    if (dateFromIso(day).getDay() !== 0) pastOpenDays.push(day);
  }
  const historySeeds: Array<{
    dayIdx: number;
    serviceSlug: string;
    barberSlug: string;
    time: string;
    name: string;
    phone: string;
    email: string;
    id: string;
    code: string;
    status: BookingStatus;
  }> = [
    {
      dayIdx: 0,
      serviceSlug: "combo",
      barberSlug: "marco",
      time: "11:00",
      name: "David Mercer",
      phone: "555-0111",
      email: "david.mercer@example.com",
      id: "33333333-3333-4333-8333-333333333311",
      code: "SHARP-0991",
      status: "completed",
    },
    {
      dayIdx: 0,
      serviceSlug: "haircut",
      barberSlug: "elias",
      time: "15:00",
      name: "Noah Koster",
      phone: "555-0112",
      email: "noah.koster@example.com",
      id: "33333333-3333-4333-8333-333333333312",
      code: "SHARP-0992",
      status: "no_show",
    },
    {
      dayIdx: 1,
      serviceSlug: "beard-trim",
      barberSlug: "jonas",
      time: "13:30",
      name: "Omar Farouk",
      phone: "555-0113",
      email: "omar.farouk@example.com",
      id: "33333333-3333-4333-8333-333333333313",
      code: "SHARP-0993",
      status: "cancelled",
    },
  ];
  for (const seed of historySeeds) {
    const day = pastOpenDays[seed.dayIdx];
    const service = SERVICES.find((s) => s.slug === seed.serviceSlug);
    const barber = BARBERS.find((b) => b.slug === seed.barberSlug);
    if (!day || !service || !barber) continue;
    rows.push({
      id: seed.id,
      code: seed.code,
      service_id: service.id,
      barber_id: barber.id,
      starts_at: `${day}T${seed.time}:00`,
      ends_at: addMinutesToTimestamp(day, seed.time, service.duration_minutes),
      customer_name: seed.name,
      customer_phone: seed.phone,
      customer_email: seed.email,
      status: seed.status,
      created_at: createdAt,
      cancelled_at: seed.status === "cancelled" ? createdAt : null,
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
      reason instanceof Error ? reason.message : (reason ?? ""),
    );
  }
}

export function isSupabaseConfiguredServer(): boolean {
  return Boolean(process.env["SUPABASE_URL"] && process.env["SUPABASE_PUBLISHABLE_KEY"]);
}

function hasOverlap(
  barberId: string,
  startsAt: string,
  endsAt: string,
  excludeBookingId?: string,
): boolean {
  return mockBookings.some(
    (b) =>
      b.id !== excludeBookingId &&
      b.barber_id === barberId &&
      (b.status === "confirmed" || b.status === "completed") &&
      startsAt < b.ends_at &&
      endsAt > b.starts_at,
  );
}

function resolveBarber(
  requestedBarberId: string,
  date: string,
  startsAt: string,
  endsAt: string,
  excludeBookingId?: string,
): MockBarber | null | "SLOT_TAKEN" {
  const activeBarbers = BARBERS.filter((b) => b.active).sort((a, b) => a.sort_order - b.sort_order);

  if (requestedBarberId !== ANY_BARBER_ID) {
    const barber = activeBarbers.find((b) => b.id === requestedBarberId);
    if (!barber) return null;
    if (hasOverlap(barber.id, startsAt, endsAt, excludeBookingId)) return "SLOT_TAKEN";
    return barber;
  }

  const freeBarbers = activeBarbers.filter(
    (b) => !hasOverlap(b.id, startsAt, endsAt, excludeBookingId),
  );
  if (freeBarbers.length === 0) return "SLOT_TAKEN";

  // Balance load across barbers on the chosen day, breaking ties by sort_order.
  const ranked = freeBarbers
    .map((b) => ({
      barber: b,
      count: mockBookings.filter(
        (bk) =>
          bk.id !== excludeBookingId &&
          bk.barber_id === b.id &&
          bk.status === "confirmed" &&
          bk.starts_at.slice(0, 10) === date,
      ).length,
    }))
    .sort((a, b) => a.count - b.count || a.barber.sort_order - b.barber.sort_order);

  return ranked[0]?.barber ?? null;
}

function validateWindow(
  date: string,
  time: string,
  durationMinutes: number,
): { ok: true; startsAt: string; endsAt: string } | { ok: false; code: "INVALID_TIME" | "OUTSIDE_HOURS" } {
  const now = shopNow();
  const startsAt = `${date}T${time}:00`;
  const nowTimestamp = `${now.date}T${now.time}:00`;
  const maxDate = addDaysIso(now.date, MAX_DAYS_AHEAD);
  if (startsAt <= nowTimestamp || date > maxDate) {
    return { ok: false, code: "INVALID_TIME" };
  }

  const weekday = dateFromIso(date).getDay();
  const hours = OPENING_HOURS.find((h) => h.weekday === weekday);
  const endsAt = addMinutesToTimestamp(date, time, durationMinutes);
  const endDate = endsAt.slice(0, 10);
  const endMinutes = timeToMinutes(endsAt.slice(11, 16));
  const startMinutes = timeToMinutes(time);

  if (
    !hours?.opens ||
    !hours.closes ||
    startMinutes < timeToMinutes(hours.opens) ||
    endDate !== date ||
    endMinutes > timeToMinutes(hours.closes)
  ) {
    return { ok: false, code: "OUTSIDE_HOURS" };
  }

  return { ok: true, startsAt, endsAt };
}

function toManagedBooking(b: MockBooking): ManagedBooking {
  const service = SERVICES.find((s) => s.id === b.service_id);
  const barber = BARBERS.find((bar) => bar.id === b.barber_id);
  return {
    id: b.id,
    code: b.code,
    serviceId: b.service_id,
    serviceName: service?.name ?? "Service",
    priceCents: service?.price_cents ?? 0,
    durationMinutes: service?.duration_minutes ?? 30,
    barberId: b.barber_id,
    barberName: barber?.name ?? "Barber",
    startsAt: b.starts_at,
    endsAt: b.ends_at,
    customerName: b.customer_name,
    customerPhone: b.customer_phone,
    customerEmail: b.customer_email,
    status: b.status,
  };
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
      (b) =>
        b.barber_id === barberId &&
        (b.status === "confirmed" || b.status === "completed") &&
        b.starts_at.slice(0, 10) === date,
    )
    .sort((a, b) => a.starts_at.localeCompare(b.starts_at))
    .map((b) => ({ starts_at: b.starts_at, ends_at: b.ends_at }));
}

export function getMockBusySlotsByBarber(date: string, excludeBookingId?: string) {
  logMockOnce();
  const activeBarbers = BARBERS.filter((b) => b.active).sort((a, b) => a.sort_order - b.sort_order);
  return activeBarbers.map((barber) => ({
    barberId: barber.id,
    busy: mockBookings
      .filter(
        (b) =>
          b.id !== excludeBookingId &&
          b.barber_id === barber.id &&
          (b.status === "confirmed" || b.status === "completed") &&
          b.starts_at.slice(0, 10) === date,
      )
      .sort((a, b) => a.starts_at.localeCompare(b.starts_at))
      .map((b) => ({ starts_at: b.starts_at, ends_at: b.ends_at })),
  }));
}

export function createMockBooking(data: BookingInput): BookingResult {
  logMockOnce();
  const service = SERVICES.find((s) => s.id === data.serviceId);
  if (!service) return { ok: false, code: "INVALID" };

  const windowCheck = validateWindow(data.date, data.time, service.duration_minutes);
  if (!windowCheck.ok) return { ok: false, code: windowCheck.code };

  const resolved = resolveBarber(data.barberId, data.date, windowCheck.startsAt, windowCheck.endsAt);
  if (resolved === "SLOT_TAKEN") return { ok: false, code: "SLOT_TAKEN" };
  if (!resolved) return { ok: false, code: "INVALID" };

  const id = crypto.randomUUID();
  const code = generateBookingCode(new Set(mockBookings.map((b) => b.code)));
  mockBookings.push({
    id,
    code,
    service_id: service.id,
    barber_id: resolved.id,
    starts_at: windowCheck.startsAt,
    ends_at: windowCheck.endsAt,
    customer_name: data.name.trim(),
    customer_phone: data.phone.trim(),
    customer_email: data.email.trim().toLowerCase(),
    status: "confirmed",
    created_at: new Date().toISOString(),
    cancelled_at: null,
  });

  return {
    ok: true,
    booking: {
      id,
      code,
      barberId: resolved.id,
      barberName: resolved.name,
      startsAt: windowCheck.startsAt,
      endsAt: windowCheck.endsAt,
    },
  };
}

export function createMockWalkInBooking(data: WalkInInput): BookingResult {
  return createMockBooking({
    serviceId: data.serviceId,
    barberId: data.barberId,
    date: data.date,
    time: data.time,
    name: data.name,
    phone: data.phone || "Walk-in",
    email: data.email || "walkin@sharpandco.local",
  });
}

function toAdminBookingRow(b: MockBooking) {
  const service = SERVICES.find((s) => s.id === b.service_id);
  const barber = BARBERS.find((bar) => bar.id === b.barber_id);
  return {
    id: b.id,
    code: b.code,
    service_id: b.service_id,
    barber_id: b.barber_id,
    starts_at: b.starts_at,
    ends_at: b.ends_at,
    customer_name: b.customer_name,
    customer_phone: b.customer_phone,
    customer_email: b.customer_email,
    status: b.status,
    services: service
      ? {
          name: service.name,
          price_cents: service.price_cents,
          duration_minutes: service.duration_minutes,
        }
      : null,
    barbers: barber ? { name: barber.name } : null,
  };
}

export function getMockUpcomingBookings() {
  logMockOnce();
  const now = shopNow();
  const nowTs = `${now.date}T${now.time}:00`;
  return mockBookings
    .filter((b) => b.status === "confirmed" && b.ends_at >= nowTs)
    .sort((a, b) => a.starts_at.localeCompare(b.starts_at))
    .map(toAdminBookingRow);
}

export function getMockHistoryBookings() {
  logMockOnce();
  const now = shopNow();
  const nowTs = `${now.date}T${now.time}:00`;
  return mockBookings
    .filter((b) => b.status !== "confirmed" || b.ends_at < nowTs)
    .sort((a, b) => b.starts_at.localeCompare(a.starts_at))
    .map(toAdminBookingRow);
}

export function updateMockBookingStatus(
  id: string,
  status: BookingStatus,
): { ok: true; status: BookingStatus } | { ok: false; code: "NOT_FOUND" } {
  logMockOnce();
  const booking = mockBookings.find((b) => b.id === id);
  if (!booking) return { ok: false, code: "NOT_FOUND" };
  booking.status = status;
  booking.cancelled_at = status === "cancelled" ? new Date().toISOString() : null;
  return { ok: true, status };
}

export function updateMockService(
  input: UpdateServiceInput,
): { ok: true; service: Omit<MockService, "sort_order"> } | { ok: false; code: "NOT_FOUND" } {
  logMockOnce();
  const service = SERVICES.find((s) => s.id === input.id);
  if (!service) return { ok: false, code: "NOT_FOUND" };
  service.name = input.name.trim();
  service.description = input.description.trim();
  service.price_cents = input.priceCents;
  service.duration_minutes = input.durationMinutes;
  const { sort_order: _sort, ...rest } = service;
  return { ok: true, service: rest };
}

export function cancelMockBooking(id: string): boolean {
  return updateMockBookingStatus(id, "cancelled").ok;
}

export function lookupMockBookingByCode(
  code: string,
  email: string,
): { ok: true; booking: ManagedBooking } | { ok: false; code: "NOT_FOUND" } {
  logMockOnce();
  const normalizedCode = code.trim().toUpperCase();
  const normalizedEmail = email.trim().toLowerCase();
  const booking = mockBookings.find(
    (b) => b.code.toUpperCase() === normalizedCode && b.customer_email.toLowerCase() === normalizedEmail,
  );
  if (!booking) return { ok: false, code: "NOT_FOUND" };
  return { ok: true, booking: toManagedBooking(booking) };
}

export function cancelMockBookingByCode(code: string, email: string): boolean {
  logMockOnce();
  const normalizedCode = code.trim().toUpperCase();
  const normalizedEmail = email.trim().toLowerCase();
  const booking = mockBookings.find(
    (b) =>
      b.code.toUpperCase() === normalizedCode &&
      b.customer_email.toLowerCase() === normalizedEmail &&
      b.status === "confirmed",
  );
  if (!booking) return false;
  booking.status = "cancelled";
  booking.cancelled_at = new Date().toISOString();
  return true;
}

export function rescheduleMockBooking(data: RescheduleInput): BookingResult {
  logMockOnce();
  const booking = mockBookings.find((b) => b.id === data.id && b.status === "confirmed");
  if (!booking) return { ok: false, code: "NOT_FOUND" };

  // When code/email are provided (customer self-service), enforce matching credentials.
  if (data.code !== undefined || data.email !== undefined) {
    if (
      !data.code ||
      !data.email ||
      booking.code.toUpperCase() !== data.code.trim().toUpperCase() ||
      booking.customer_email.toLowerCase() !== data.email.trim().toLowerCase()
    ) {
      return { ok: false, code: "NOT_FOUND" };
    }
  }

  const service = SERVICES.find((s) => s.id === booking.service_id);
  if (!service) return { ok: false, code: "INVALID" };

  const windowCheck = validateWindow(data.date, data.time, service.duration_minutes);
  if (!windowCheck.ok) return { ok: false, code: windowCheck.code };

  const resolved = resolveBarber(
    data.barberId,
    data.date,
    windowCheck.startsAt,
    windowCheck.endsAt,
    booking.id,
  );
  if (resolved === "SLOT_TAKEN") return { ok: false, code: "SLOT_TAKEN" };
  if (!resolved) return { ok: false, code: "INVALID" };

  booking.barber_id = resolved.id;
  booking.starts_at = windowCheck.startsAt;
  booking.ends_at = windowCheck.endsAt;

  return {
    ok: true,
    booking: {
      id: booking.id,
      code: booking.code,
      barberId: resolved.id,
      barberName: resolved.name,
      startsAt: booking.starts_at,
      endsAt: booking.ends_at,
    },
  };
}
