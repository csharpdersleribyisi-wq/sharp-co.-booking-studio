import { SHOP_ADDRESS, SHOP_NAME, SHOP_PHONE, SHOP_TIMEZONE, formatPrice } from "./shop";

export type CalendarEventInput = {
  uid: string;
  title: string;
  barberName: string;
  startsAt: string; // "YYYY-MM-DDTHH:mm:ss" shop-local wall-clock time
  endsAt: string; // "YYYY-MM-DDTHH:mm:ss" shop-local wall-clock time
  code?: string | undefined;
  priceCents?: number | undefined;
  location?: string | undefined;
};

/** Escapes special characters per RFC 5545 TEXT property rules. */
function escapeIcsText(value: string): string {
  return value
    .replaceAll("\\", "\\\\")
    .replaceAll(";", "\\;")
    .replaceAll(",", "\\,")
    .replaceAll("\r\n", "\\n")
    .replaceAll("\n", "\\n");
}

/** "2026-12-26T10:30:00" -> "20261226T103000" (keeps wall-clock time intact). */
function toIcsLocalDateTime(ts: string): string {
  const datePart = ts.slice(0, 10).replaceAll("-", "");
  const timePart = (ts.slice(11, 19) || "00:00:00").replaceAll(":", "");
  return `${datePart}T${timePart.padEnd(6, "0")}`;
}

function toIcsUtcStamp(date: Date = new Date()): string {
  return date.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}Z$/, "Z");
}

export function buildBookingIcs(event: CalendarEventInput, now: Date = new Date()): string {
  const details: string[] = [`Barber: ${event.barberName}`];
  if (event.code) details.push(`Booking code: ${event.code}`);
  if (typeof event.priceCents === "number") details.push(`Price: ${formatPrice(event.priceCents)} (pay at shop)`);
  details.push(`Phone: ${SHOP_PHONE}`);

  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Sharp & Co.//Booking Studio//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "BEGIN:VEVENT",
    `UID:${escapeIcsText(event.uid)}@sharpandco`,
    `DTSTAMP:${toIcsUtcStamp(now)}`,
    `DTSTART;TZID=${SHOP_TIMEZONE}:${toIcsLocalDateTime(event.startsAt)}`,
    `DTEND;TZID=${SHOP_TIMEZONE}:${toIcsLocalDateTime(event.endsAt)}`,
    `SUMMARY:${escapeIcsText(`${event.title} — ${SHOP_NAME}`)}`,
    `DESCRIPTION:${escapeIcsText(details.join("\n"))}`,
    `LOCATION:${escapeIcsText(event.location ?? SHOP_ADDRESS)}`,
    "STATUS:CONFIRMED",
    "END:VEVENT",
    "END:VCALENDAR",
  ];

  return `${lines.join("\r\n")}\r\n`;
}

export function downloadBookingIcs(event: CalendarEventInput): void {
  const content = buildBookingIcs(event);
  const blob = new Blob([content], { type: "text/calendar;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  const slug = (event.code ?? event.uid).replace(/[^a-zA-Z0-9_-]/g, "-").toLowerCase();
  link.href = url;
  link.download = `sharp-co-${slug}.ics`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
