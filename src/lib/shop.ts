export const SHOP_NAME = "Sharp & Co.";
/** Bookings are stored as shop-local wall-clock time in this timezone. */
export const SHOP_TIMEZONE = "Asia/Baku";
export const SHOP_ADDRESS = "24 Nizami Street, Sabail District, Baku AZ1000";
export const SHOP_PHONE = "+994 12 555 0148";
export const SHOP_PHONE_HREF = "tel:+994125550148";
export const SHOP_EMAIL = "hello@sharpandco.example";
export const SHOP_COORDS = { lat: 40.3712, lng: 49.8442 } as const;
export const SHOP_MAPS_URL = `https://www.google.com/maps/search/?api=1&query=${SHOP_COORDS.lat},${SHOP_COORDS.lng}`;
export const SHOP_MAP_EMBED_URL = `https://www.openstreetmap.org/export/embed.html?bbox=${SHOP_COORDS.lng - 0.008}%2C${SHOP_COORDS.lat - 0.005}%2C${SHOP_COORDS.lng + 0.008}%2C${SHOP_COORDS.lat + 0.005}&layer=mapnik&marker=${SHOP_COORDS.lat}%2C${SHOP_COORDS.lng}`;
export const SLOT_STEP_MINUTES = 30;
export const MAX_DAYS_AHEAD = 60;

export const WEEKDAY_NAMES = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
] as const;

const pad = (n: number) => String(n).padStart(2, "0");

export function formatPrice(cents: number): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: cents % 100 === 0 ? 0 : 2,
  }).format(cents / 100);
}

/** "09:30" or "09:30:00" -> minutes since midnight. */
export function timeToMinutes(time: string): number {
  const [h, m] = time.split(":");
  return Number(h ?? 0) * 60 + Number(m ?? 0);
}

export function minutesToTime(minutes: number): string {
  return `${pad(Math.floor(minutes / 60))}:${pad(minutes % 60)}`;
}

/** "14:30" -> "2:30 PM". */
export function formatTime(time: string): string {
  const minutes = timeToMinutes(time);
  const h = Math.floor(minutes / 60);
  const suffix = h >= 12 ? "PM" : "AM";
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${pad(minutes % 60)} ${suffix}`;
}

/** The current date and time on the shop's clock. */
export function shopNow(now: Date = new Date()) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: SHOP_TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(now);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "00";
  const date = `${get("year")}-${get("month")}-${get("day")}`;
  const time = `${get("hour")}:${get("minute")}`;
  return { date, time, minutes: timeToMinutes(time) };
}

/** "2026-12-07" -> a local Date at midnight of that calendar day. */
export function dateFromIso(date: string): Date {
  const [y, m, d] = date.split("-").map(Number);
  return new Date(y ?? 1970, (m ?? 1) - 1, d ?? 1);
}

export function formatDateLong(date: string): string {
  return dateFromIso(date).toLocaleDateString("en-US", {
    weekday: "long",
    month: "long",
    day: "numeric",
    year: "numeric",
  });
}

export function formatDuration(minutes: number): string {
  return `${minutes} min`;
}
