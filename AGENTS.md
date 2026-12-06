<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `add_connector` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

## Project rules

- Booking times are shop-local wall-clock `timestamp without time zone` values in `SHOP_TIMEZONE` (`src/lib/shop.ts`); never convert them through `Date`/UTC. Why: keeps slots identical for every visitor's timezone.
- Double-booking is enforced by the `bookings_no_overlap` exclusion constraint; the UI slot list (`src/lib/slots.ts`) is only a hint. Why: only the database is race-safe.
- Visitors create bookings only through the `create_booking` database function and read taken times only through `get_busy_slots`; no anon policy on `bookings`. Why: customer contact details stay private and every rule is checked in one place.
- Public server reads use `createPublicSupabase()` (`src/lib/supabase-public.server.ts`) inside `src/lib/*.functions.ts`. Why: the browser client must not run in server code.
- Owner access is the `admin` role in `user_roles`, granted on account creation to emails in `admin_emails`. Why: roles never live in client code or profiles.
- Opening hours come from the `opening_hours` table for both the site and booking validation. Why: one source of truth.
