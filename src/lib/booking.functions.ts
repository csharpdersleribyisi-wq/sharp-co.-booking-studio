import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import {
  ANY_BARBER_ID,
  bookingInputSchema,
  lookupBookingSchema,
  rescheduleInputSchema,
  updateBookingStatusSchema,
  updateServiceSchema,
  walkInInputSchema,
  type BookingErrorCode,
  type BookingResult,
} from "./booking-schema";
import { createPublicSupabase } from "./supabase-public.server";
import {
  cancelMockBooking,
  cancelMockBookingByCode,
  createMockBooking,
  createMockWalkInBooking,
  getMockBusySlots,
  getMockBusySlotsByBarber,
  getMockHistoryBookings,
  getMockShopData,
  getMockUpcomingBookings,
  isSupabaseConfiguredServer,
  isSupabaseUnavailable,
  lookupMockBookingByCode,
  markSupabaseUnavailable,
  rescheduleMockBooking,
  updateMockBookingStatus,
  updateMockService,
} from "./mock-store.server";

export const checkSupabaseHealth = createServerFn({ method: "GET" }).handler(async () => {
  if (!isSupabaseConfiguredServer() || isSupabaseUnavailable()) return { mock: true };
  try {
    const supabase = createPublicSupabase();
    const { error } = await supabase.from("services").select("id").limit(1);
    if (error) {
      markSupabaseUnavailable(error);
      return { mock: true };
    }
    return { mock: false };
  } catch (error) {
    markSupabaseUnavailable(error);
    return { mock: true };
  }
});

export const getShopData = createServerFn({ method: "GET" }).handler(async () => {
  if (!isSupabaseConfiguredServer() || isSupabaseUnavailable()) return getMockShopData();
  try {
    const supabase = createPublicSupabase();
    const [services, barbers, hours] = await Promise.all([
      supabase
        .from("services")
        .select("id, slug, name, description, price_cents, duration_minutes")
        .order("sort_order"),
      supabase
        .from("barbers")
        .select("id, slug, name, title, bio")
        .eq("active", true)
        .order("sort_order"),
      supabase.from("opening_hours").select("weekday, opens, closes").order("weekday"),
    ]);
    const error = services.error ?? barbers.error ?? hours.error;
    if (error) {
      markSupabaseUnavailable(error);
      return getMockShopData();
    }
    return {
      services: services.data ?? [],
      barbers: barbers.data ?? [],
      hours: hours.data ?? [],
    };
  } catch (error) {
    markSupabaseUnavailable(error);
    return getMockShopData();
  }
});

export const getBusySlots = createServerFn({ method: "GET" })
  .inputValidator((d) =>
    z
      .object({
        barberId: z.union([z.uuid(), z.literal(ANY_BARBER_ID)]),
        date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
        excludeBookingId: z.string().optional(),
      })
      .parse(d),
  )
  .handler(async ({ data }) => {
    if (!isSupabaseConfiguredServer() || isSupabaseUnavailable()) {
      if (data.barberId === ANY_BARBER_ID) {
        return {
          mode: "any" as const,
          busyByBarber: getMockBusySlotsByBarber(data.date, data.excludeBookingId),
        };
      }
      const all = getMockBusySlotsByBarber(data.date, data.excludeBookingId);
      const match = all.find((entry) => entry.barberId === data.barberId);
      return { mode: "single" as const, busy: match?.busy ?? getMockBusySlots(data.barberId, data.date) };
    }
    try {
      const supabase = createPublicSupabase();
      if (data.barberId === ANY_BARBER_ID) {
        const { data: barbers } = await supabase
          .from("barbers")
          .select("id")
          .eq("active", true)
          .order("sort_order");
        const busyByBarber = await Promise.all(
          (barbers ?? []).map(async (b) => {
            const { data: rows } = await supabase.rpc("get_busy_slots", {
              _barber_id: b.id,
              _date: data.date,
            });
            return { barberId: b.id, busy: rows ?? [] };
          }),
        );
        return { mode: "any" as const, busyByBarber };
      }
      const { data: rows, error } = await supabase.rpc("get_busy_slots", {
        _barber_id: data.barberId,
        _date: data.date,
      });
      if (error) {
        markSupabaseUnavailable(error);
        return { mode: "single" as const, busy: getMockBusySlots(data.barberId, data.date) };
      }
      return { mode: "single" as const, busy: rows ?? [] };
    } catch (error) {
      markSupabaseUnavailable(error);
      if (data.barberId === ANY_BARBER_ID) {
        return {
          mode: "any" as const,
          busyByBarber: getMockBusySlotsByBarber(data.date, data.excludeBookingId),
        };
      }
      return { mode: "single" as const, busy: getMockBusySlots(data.barberId, data.date) };
    }
  });

const KNOWN_CODES: BookingErrorCode[] = ["SLOT_TAKEN", "OUTSIDE_HOURS", "INVALID_TIME"];

export const createBooking = createServerFn({ method: "POST" })
  .inputValidator((d) => bookingInputSchema.parse(d))
  .handler(async ({ data }): Promise<BookingResult> => {
    if (!isSupabaseConfiguredServer() || isSupabaseUnavailable()) return createMockBooking(data);
    try {
      if (data.barberId === ANY_BARBER_ID) {
        return createMockBooking(data);
      }
      const supabase = createPublicSupabase();
      const { data: rows, error } = await supabase.rpc("create_booking", {
        _service_id: data.serviceId,
        _barber_id: data.barberId,
        _starts_at: `${data.date}T${data.time}:00`,
        _name: data.name,
        _phone: data.phone,
        _email: data.email,
      });
      if (error) {
        const known = KNOWN_CODES.find((code) => error.message.includes(code));
        if (known) return { ok: false, code: known };
        if (error.message.includes("INVALID_")) return { ok: false, code: "INVALID" };
        markSupabaseUnavailable(error);
        return createMockBooking(data);
      }
      const row = rows?.[0];
      if (!row) return { ok: false, code: "UNKNOWN" };
      return { ok: true, booking: { id: row.id, startsAt: row.starts_at, endsAt: row.ends_at } };
    } catch (error) {
      markSupabaseUnavailable(error);
      return createMockBooking(data);
    }
  });

export const createWalkInBooking = createServerFn({ method: "POST" })
  .inputValidator((d) => walkInInputSchema.parse(d))
  .handler(async ({ data }): Promise<BookingResult> => {
    return createMockWalkInBooking(data);
  });

export const rescheduleBooking = createServerFn({ method: "POST" })
  .inputValidator((d) => rescheduleInputSchema.parse(d))
  .handler(async ({ data }): Promise<BookingResult> => {
    return rescheduleMockBooking(data);
  });

export const lookupBooking = createServerFn({ method: "POST" })
  .inputValidator((d) => lookupBookingSchema.parse(d))
  .handler(async ({ data }) => {
    return lookupMockBookingByCode(data.code, data.email);
  });

export const cancelBookingByCode = createServerFn({ method: "POST" })
  .inputValidator((d) => lookupBookingSchema.parse(d))
  .handler(async ({ data }) => {
    return { ok: cancelMockBookingByCode(data.code, data.email) };
  });

export const getAdminBookingsMock = createServerFn({ method: "GET" }).handler(async () => {
  if (isSupabaseConfiguredServer() && !isSupabaseUnavailable()) return [];
  return getMockUpcomingBookings();
});

export const getAdminHistoryBookingsMock = createServerFn({ method: "GET" }).handler(async () => {
  if (isSupabaseConfiguredServer() && !isSupabaseUnavailable()) return [];
  return getMockHistoryBookings();
});

export const updateBookingStatusMock = createServerFn({ method: "POST" })
  .inputValidator((d) => updateBookingStatusSchema.parse(d))
  .handler(async ({ data }) => {
    return updateMockBookingStatus(data.id, data.status);
  });

export const updateServiceMock = createServerFn({ method: "POST" })
  .inputValidator((d) => updateServiceSchema.parse(d))
  .handler(async ({ data }) => {
    return updateMockService(data);
  });

export const cancelBookingMock = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ id: z.string().min(1) }).parse(d))
  .handler(async ({ data }) => {
    if (isSupabaseConfiguredServer() && !isSupabaseUnavailable()) return { ok: false };
    return { ok: cancelMockBooking(data.id) };
  });
