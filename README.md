# Sharp & Co. — Barbershop Booking

A booking website for the fictional barbershop **Sharp & Co.** Customers pick a service, a barber, a date and a free time, leave their contact details and get a confirmation. The owner signs in to see upcoming appointments and cancel them. The same barber can never be booked twice for the same time.

![Home page](docs/screenshots/01-hero.jpg)

## Contents

- [Walkthrough video](#walkthrough-video)
- [Features](#features)
- [Screens](#screens)
- [How booking works](#how-booking-works)
- [How double-booking is prevented](#how-double-booking-is-prevented)
- [Owner area](#owner-area)
- [Data model](#data-model)
- [Design](#design)
- [Project structure](#project-structure)
- [Running locally](#running-locally)
- [Tests](#tests)
- [Changing shop content](#changing-shop-content)

## Walkthrough video

A 27-second recording of the real app: browsing the home page, booking a haircut, seeing the taken time blocked, then cancelling the booking as the owner.

![Walkthrough](docs/walkthrough.gif)

Full-quality video: [docs/walkthrough.mp4](docs/walkthrough.mp4)

## Features

| Area | What it does |
| --- | --- |
| Home page | Hero with a "Book now" button, services with prices and durations, the team, a gallery, customer reviews, opening hours and a map placeholder |
| Booking | Four steps — service, barber, date and time, your details — with a running summary |
| Availability | Times already taken, in the past or outside opening hours cannot be picked |
| Confirmation | A summary of the service, barber, date, time, price and contact details |
| Owner area | Sign in, see upcoming bookings grouped by day, cancel an appointment |
| No double-booking | Enforced by the database itself, not only by the page |
| Responsive | Works on phones, tablets and desktops |

## Screens

### Home page

| Services | Barbers |
| --- | --- |
| ![Services](docs/screenshots/02-services.jpg) | ![Barbers](docs/screenshots/02-barbers.jpg) |

| Gallery | Reviews |
| --- | --- |
| ![Gallery](docs/screenshots/02-gallery.jpg) | ![Reviews](docs/screenshots/02-reviews.jpg) |

Opening hours and the map placeholder:

![Opening hours and map](docs/screenshots/02-visit.jpg)

### Booking flow

**1. Choose a service**

![Choose a service](docs/screenshots/03-book-service.jpg)

**2–3. Choose a barber, then a date and a free time.** Crossed-out times are already taken.

![Pick date and time](docs/screenshots/04-book-datetime.jpg)

**4. Enter name, phone and email**

![Your details](docs/screenshots/05-book-details.jpg)

**Confirmation**

![Confirmation](docs/screenshots/06-confirmation.jpg)

After that booking, the 10:30 time is blocked for the next visitor:

![Taken slot](docs/screenshots/07-slot-taken.jpg)

### Owner area

| Sign in | Upcoming bookings |
| --- | --- |
| ![Sign in](docs/screenshots/08-sign-in.jpg) | ![Upcoming bookings](docs/screenshots/11-admin.jpg) |

Cancelling asks for confirmation and frees the time again:

![Cancel dialog](docs/screenshots/12-admin-cancel.jpg)

### Phone

| Home | Booking |
| --- | --- |
| ![Mobile home](docs/screenshots/09-mobile-home.jpg) | ![Mobile booking](docs/screenshots/10-mobile-book.jpg) |

## How booking works

1. The home and booking pages load services, barbers and opening hours from the database.
2. When a barber and a date are chosen, the page asks for that barber's taken times on that day. Only start and end times are returned — never other customers' details.
3. `src/lib/slots.ts` builds the list of half-hour start times between opening and closing. A time is disabled when it has passed or when the chosen service would overlap an existing booking. Times that would run past closing are not listed.
4. On "Confirm booking" the details are validated in the browser, again on the server, and a third time inside the database function `create_booking`, which also checks opening hours and that the time is in the future (up to 60 days ahead).
5. On success the confirmation screen shows the summary. If someone else took the time a moment earlier, the visitor is told and sent back to pick another time.

Times are stored as the shop's own clock time (timezone `Asia/Baku`, set in `src/lib/shop.ts` and in `create_booking`), so every visitor sees the same slots wherever they are.

## How double-booking is prevented

The `bookings` table has an exclusion constraint:

```sql
constraint bookings_no_overlap exclude using gist (
  barber_id with =,
  tsrange(starts_at, ends_at) with &&
) where (status = 'confirmed')
```

Two confirmed bookings for the same barber can never overlap, even if two people press "Confirm booking" at the same instant. The second one is refused with `SLOT_TAKEN`. Cancelled bookings are ignored by the constraint, so a cancelled time becomes available again.

## Owner area

- Open `/admin` (or "Owner area" in the footer). Signed-out visitors are sent to `/auth`.
- Sign in with email and password, Google or Lovable.
- Only an account with the owner role sees bookings. The role is given automatically when an account is created with an email listed in the `admin_emails` table. Any other account sees a "No access" message, and the database refuses to return bookings to it.
- First time: choose "Create the owner account" on the sign-in page with the owner email, confirm the email, then sign in. Signing in with Google using that same email works too.
- Forgotten password: "Forgot password?" sends a link to `/reset-password`.

## Data model

| Table | Holds | Who can read | Who can change |
| --- | --- | --- | --- |
| `services` | Name, description, price, duration | Everyone | — |
| `barbers` | Name, title, bio | Everyone | — |
| `opening_hours` | Opening and closing time per weekday | Everyone | — |
| `bookings` | Service, barber, start, end, customer name, phone, email, status | Owner only | Owner (cancel); visitors only through `create_booking` |
| `user_roles` | Which accounts are owners | Each account, its own row | — |
| `admin_emails` | Emails that become owners on sign-up | — | — |

Database functions:

- `create_booking(...)` — the only way a visitor can add a booking; validates everything.
- `get_busy_slots(barber, date)` — taken time ranges for one barber and day, without customer details.
- `has_role(user, role)` — used by the access rules to recognise the owner.

Sample data: three services (Haircut $35 / 30 min, Beard Trim $20 / 20 min, Haircut & Beard Combo $50 / 50 min), three barbers and six bookings.

## Design

- Dark charcoal background, warm gold accent.
- Headings in Playfair Display (bold serif), body text in Manrope (sans-serif).
- All colors and fonts are tokens in `src/styles.css`.

## Project structure

```text
src/
  routes/
    index.tsx                 Home page
    book.tsx                  Booking steps and confirmation
    auth.tsx                  Owner sign-in
    reset-password.tsx        Set a new password
    _authenticated/
      route.tsx               Sign-in gate
      admin.tsx               Upcoming bookings
  lib/
    booking.functions.ts      Server functions: shop data, taken times, create booking
    booking-schema.ts         Validation of booking input
    slots.ts                  Which times are free
    shop.ts                   Shop timezone, formatting helpers
    admin-queries.ts          Owner check and bookings list
  components/                 Header, footer, shared pieces
  assets/                     Photos
  test/slots.test.ts          Tests for the availability rules
drizzle/migrations/           Database schema and sample data
docs/                         Screenshots and video used in this README
```

Built with TanStack Start (React), Tailwind CSS and Lovable Cloud for the database and sign-in.

## Running locally

```sh
bun install
bun run dev
```

The app runs at `http://localhost:8080`. The `.env` file holds the public backend address and key.

## Tests

```sh
bun run test
```

`src/test/slots.test.ts` covers the availability rules: a booked time is blocked, a longer service cannot run into an existing booking, nothing is offered after closing or on a closed day, and past times are blocked.

## Changing shop content

- Services, barbers, prices and opening hours live in the database.
- Reviews, the address and the phone number are placeholders in `src/routes/index.tsx`.
- Photos are in `src/assets/`.

---

Built with [Lovable](https://lovable.dev/projects/fe112bdc-dff8-4ddb-822b-a06abc56facb).
