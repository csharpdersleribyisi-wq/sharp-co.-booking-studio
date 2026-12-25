import { describe, expect, it } from "vitest";
import { buildBookingIcs } from "@/lib/calendar";

describe("buildBookingIcs", () => {
  it("generates valid RFC 5545 content preserving shop-local wall-clock times", () => {
    const ics = buildBookingIcs(
      {
        uid: "abc-123",
        title: "Haircut",
        barberName: "Marco Bellini",
        startsAt: "2026-12-26T10:30:00",
        endsAt: "2026-12-26T11:00:00",
        code: "SHARP-1001",
        priceCents: 3500,
      },
      new Date("2026-12-24T12:00:00Z"),
    );

    expect(ics).toContain("BEGIN:VCALENDAR\r\n");
    expect(ics).toContain("BEGIN:VEVENT\r\n");
    expect(ics).toContain("UID:abc-123@sharpandco\r\n");
    expect(ics).toContain("DTSTAMP:20261224T120000Z\r\n");
    expect(ics).toContain("DTSTART;TZID=Asia/Baku:20261226T103000\r\n");
    expect(ics).toContain("DTEND;TZID=Asia/Baku:20261226T110000\r\n");
    expect(ics).toContain("SUMMARY:Haircut — Sharp & Co.\r\n");
    expect(ics).toContain("SHARP-1001");
    expect(ics).toContain("Marco Bellini");
    expect(ics).toContain("LOCATION:24 Nizami Street\\, Sabail District\\, Baku AZ1000\r\n");
    expect(ics).toContain("END:VEVENT\r\n");
    expect(ics).toContain("END:VCALENDAR\r\n");
  });
});
