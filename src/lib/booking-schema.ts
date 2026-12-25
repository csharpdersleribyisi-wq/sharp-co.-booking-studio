import { z } from "zod";

export const ANY_BARBER_ID = "any" as const;

export const barberIdOrAnySchema = z.union([z.uuid(), z.literal(ANY_BARBER_ID)]);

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
  barberId: barberIdOrAnySchema,
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  time: z.string().regex(/^([01]\d|2[0-3]):(00|30)$/),
});

export type BookingInput = z.infer<typeof bookingInputSchema>;

export const walkInInputSchema = z.object({
  serviceId: z.uuid(),
  barberId: barberIdOrAnySchema,
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  time: z.string().regex(/^([01]\d|2[0-3]):(00|30)$/),
  name: z
    .string()
    .trim()
    .min(2, { message: "Please enter the guest's name" })
    .max(100, { message: "Name must be under 100 characters" }),
  phone: z
    .string()
    .trim()
    .refine((val) => val === "" || /^[0-9+() .-]{7,20}$/.test(val), {
      message: "Enter a valid phone number",
    }),
  email: z
    .string()
    .trim()
    .refine((val) => val === "" || z.string().email().safeParse(val).success, {
      message: "Enter a valid email address",
    }),
});

export type WalkInInput = z.infer<typeof walkInInputSchema>;

export const lookupBookingSchema = z.object({
  code: z
    .string()
    .trim()
    .min(4, { message: "Enter your booking code" })
    .max(24, { message: "Booking code is too long" }),
  email: z
    .string()
    .trim()
    .email({ message: "Enter the email used for booking" })
    .max(255, { message: "Email must be under 255 characters" }),
});

export type LookupBookingInput = z.infer<typeof lookupBookingSchema>;

export const rescheduleInputSchema = z.object({
  id: z.string().min(1),
  barberId: barberIdOrAnySchema,
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  time: z.string().regex(/^([01]\d|2[0-3]):(00|30)$/),
  code: z.string().trim().min(4).max(24).optional(),
  email: z.string().trim().email().max(255).optional(),
});

export type RescheduleInput = z.infer<typeof rescheduleInputSchema>;

export const bookingStatusSchema = z.enum(["confirmed", "completed", "no_show", "cancelled"]);

export type BookingStatus = z.infer<typeof bookingStatusSchema>;

export const updateBookingStatusSchema = z.object({
  id: z.string().min(1),
  status: bookingStatusSchema,
});

export type UpdateBookingStatusInput = z.infer<typeof updateBookingStatusSchema>;

export const updateServiceSchema = z.object({
  id: z.string().min(1),
  name: z
    .string()
    .trim()
    .min(2, { message: "Service name must be at least 2 characters" })
    .max(80, { message: "Service name must be under 80 characters" }),
  description: z
    .string()
    .trim()
    .max(240, { message: "Description must be under 240 characters" }),
  priceCents: z.number().int().min(0).max(500000),
  durationMinutes: z.number().int().min(5).max(240),
});

export type UpdateServiceInput = z.infer<typeof updateServiceSchema>;

export type BookingErrorCode =
  | "SLOT_TAKEN"
  | "OUTSIDE_HOURS"
  | "INVALID_TIME"
  | "INVALID"
  | "NOT_FOUND"
  | "UNKNOWN";

export type BookingResult =
  | {
      ok: true;
      booking: {
        id: string;
        startsAt: string;
        endsAt: string;
        code?: string;
        barberId?: string;
        barberName?: string;
      };
    }
  | { ok: false; code: BookingErrorCode };

export type ManagedBooking = {
  id: string;
  code: string;
  serviceId: string;
  serviceName: string;
  priceCents: number;
  durationMinutes: number;
  barberId: string;
  barberName: string;
  startsAt: string;
  endsAt: string;
  customerName: string;
  customerPhone: string;
  customerEmail: string;
  status: BookingStatus;
};
