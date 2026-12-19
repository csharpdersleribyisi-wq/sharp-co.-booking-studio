import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { bookingInputSchema, type BookingErrorCode, type BookingResult } from "./booking-schema";
import { createPublicSupabase } from "./supabase-public.server";
import {
  cancelMockBooking,
  createMockBooking,
  getMockBusySlots,
  getMockShopData,
  getMockUpcomingBookings,
  isSupabaseConfiguredServer,
  isSupabaseUnavailable,
  markSupabaseUnavailable,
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
    z.object({ barberId: z.uuid(), date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/) }).parse(d),
  )
  .handler(async ({ data }) => {
    if (!isSupabaseConfiguredServer() || isSupabaseUnavailable()) {
      return getMockBusySlots(data.barberId, data.date);
    }
    try {
      const supabase = createPublicSupabase();
      const { data: rows, error } = await supabase.rpc("get_busy_slots", {
        _barber_id: data.barberId,
        _date: data.date,
      });
      if (error) {
        markSupabaseUnavailable(error);
        return getMockBusySlots(data.barberId, data.date);
      }
      return rows ?? [];
    } catch (error) {
      markSupabaseUnavailable(error);
      return getMockBusySlots(data.barberId, data.date);
    }
  });

const KNOWN_CODES: BookingErrorCode[] = ["SLOT_TAKEN", "OUTSIDE_HOURS", "INVALID_TIME"];

export const createBooking = createServerFn({ method: "POST" })
  .inputValidator((d) => bookingInputSchema.parse(d))
  .handler(async ({ data }): Promise<BookingResult> => {
    if (!isSupabaseConfiguredServer() || isSupabaseUnavailable()) return createMockBooking(data);
    try {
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

export const getAdminBookingsMock = createServerFn({ method: "GET" }).handler(async () => {
  if (isSupabaseConfiguredServer() && !isSupabaseUnavailable()) return [];
  return getMockUpcomingBookings();
});

export const cancelBookingMock = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ id: z.string().min(1) }).parse(d))
  .handler(async ({ data }) => {
    if (isSupabaseConfiguredServer() && !isSupabaseUnavailable()) return { ok: false };
    return { ok: cancelMockBooking(data.id) };
  });
