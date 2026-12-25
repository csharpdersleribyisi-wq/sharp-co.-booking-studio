import { queryOptions } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { BookingStatus } from "./booking-schema";
import { shopNow } from "./shop";
import { getAdminBookingsMock, getAdminHistoryBookingsMock } from "./booking.functions";
import { isUsingMockBackend } from "./mock-supabase-client";

/** Whether the signed-in account is the owner. The database enforces this too. */
export const isAdminQueryOptions = queryOptions({
  queryKey: ["is-admin"],
  queryFn: async () => {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return false;
    const { data, error } = await supabase.rpc("has_role", { _user_id: user.id, _role: "admin" });
    if (error) throw error;
    return data === true;
  },
});

export const upcomingBookingsQueryOptions = queryOptions({
  queryKey: ["admin-bookings"],
  queryFn: async () => {
    if (isUsingMockBackend()) {
      return getAdminBookingsMock();
    }
    const now = shopNow();
    const { data, error } = await supabase
      .from("bookings")
      .select(
        "id, service_id, barber_id, starts_at, ends_at, customer_name, customer_phone, customer_email, status, services(name, price_cents, duration_minutes), barbers(name)",
      )
      .eq("status", "confirmed")
      .gte("ends_at", `${now.date}T${now.time}:00`)
      .order("starts_at");
    if (error) throw error;
    return (data ?? []).map((row) => ({
      ...row,
      code: "",
      status: row.status as BookingStatus,
    }));
  },
});

export const bookingHistoryQueryOptions = queryOptions({
  queryKey: ["admin-history"],
  queryFn: async () => {
    if (isUsingMockBackend()) {
      return getAdminHistoryBookingsMock();
    }
    const now = shopNow();
    const { data, error } = await supabase
      .from("bookings")
      .select(
        "id, service_id, barber_id, starts_at, ends_at, customer_name, customer_phone, customer_email, status, services(name, price_cents, duration_minutes), barbers(name)",
      )
      .or(`status.neq.confirmed,ends_at.lt.${now.date}T${now.time}:00`)
      .order("starts_at", { ascending: false });
    if (error) throw error;
    return (data ?? []).map((row) => ({
      ...row,
      code: "",
      status: row.status as BookingStatus,
    }));
  },
});
