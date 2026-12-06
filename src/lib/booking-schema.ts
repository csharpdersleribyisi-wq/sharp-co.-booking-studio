import { z } from "zod";

export const contactSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, { message: "Please enter your name" })
    .max(100, { message: "Name must be under 100 characters" }),
  phone: z
    .string()
    .trim()
    .regex(/^[0-9+() .-]{7,20}$/, { message: "Enter a valid phone number" }),
  email: z
    .string()
    .trim()
    .email({ message: "Enter a valid email address" })
    .max(255, { message: "Email must be under 255 characters" }),
});

export type ContactDetails = z.infer<typeof contactSchema>;

export const bookingInputSchema = contactSchema.extend({
  serviceId: z.uuid(),
  barberId: z.uuid(),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  time: z.string().regex(/^([01]\d|2[0-3]):(00|30)$/),
});

export type BookingInput = z.infer<typeof bookingInputSchema>;

export type BookingErrorCode = "SLOT_TAKEN" | "OUTSIDE_HOURS" | "INVALID_TIME" | "INVALID" | "UNKNOWN";

export type BookingResult =
  | { ok: true; booking: { id: string; startsAt: string; endsAt: string } }
  | { ok: false; code: BookingErrorCode };
