create extension if not exists btree_gist with schema extensions;

-- Roles
create type public.app_role as enum ('admin', 'user');

create table public.user_roles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete cascade not null,
  role public.app_role not null,
  unique (user_id, role)
);
grant select on public.user_roles to authenticated;
grant all on public.user_roles to service_role;
alter table public.user_roles enable row level security;

create or replace function public.has_role(_user_id uuid, _role public.app_role)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (select 1 from public.user_roles where user_id = _user_id and role = _role)
$$;
revoke execute on function public.has_role(uuid, public.app_role) from public, anon;
grant execute on function public.has_role(uuid, public.app_role) to authenticated, service_role;

create policy "Users can read their own roles"
on public.user_roles for select to authenticated
using (user_id = (select auth.uid()));

-- Owner emails: accounts created with one of these emails get the admin role
create table public.admin_emails (
  email text primary key
);
grant all on public.admin_emails to service_role;
alter table public.admin_emails enable row level security;

insert into public.admin_emails (email) values ('csharpdersleribyisi@gmail.com');

create or replace function public.assign_admin_role_on_signup()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.email is not null and exists (select 1 from public.admin_emails where email = lower(new.email)) then
    insert into public.user_roles (user_id, role) values (new.id, 'admin')
    on conflict (user_id, role) do nothing;
  end if;
  return new;
end;
$$;
revoke execute on function public.assign_admin_role_on_signup() from public, anon, authenticated;

create trigger on_auth_user_created_assign_admin
after insert on auth.users
for each row execute function public.assign_admin_role_on_signup();

-- Catalogue
create table public.services (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name text not null,
  description text not null default '',
  price_cents integer not null check (price_cents >= 0),
  duration_minutes integer not null check (duration_minutes > 0),
  sort_order integer not null default 0
);

create table public.barbers (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name text not null,
  title text not null default '',
  bio text not null default '',
  active boolean not null default true,
  sort_order integer not null default 0
);

create table public.opening_hours (
  weekday smallint primary key check (weekday between 0 and 6),
  opens time,
  closes time,
  check ((opens is null and closes is null) or (opens < closes))
);

grant select on public.services, public.barbers, public.opening_hours to anon, authenticated;
grant all on public.services, public.barbers, public.opening_hours to service_role;
alter table public.services enable row level security;
alter table public.barbers enable row level security;
alter table public.opening_hours enable row level security;
create policy "Anyone can read services" on public.services for select to anon, authenticated using (true);
create policy "Anyone can read barbers" on public.barbers for select to anon, authenticated using (true);
create policy "Anyone can read opening hours" on public.opening_hours for select to anon, authenticated using (true);

-- Bookings (times are shop-local wall-clock time)
create table public.bookings (
  id uuid primary key default gen_random_uuid(),
  service_id uuid not null references public.services(id),
  barber_id uuid not null references public.barbers(id),
  starts_at timestamp without time zone not null,
  ends_at timestamp without time zone not null,
  customer_name text not null,
  customer_phone text not null,
  customer_email text not null,
  status text not null default 'confirmed' check (status in ('confirmed', 'cancelled')),
  created_at timestamptz not null default now(),
  cancelled_at timestamptz,
  check (ends_at > starts_at),
  constraint bookings_no_overlap exclude using gist (
    barber_id with =,
    tsrange(starts_at, ends_at) with &&
  ) where (status = 'confirmed')
);
create index bookings_service_id_idx on public.bookings (service_id);
create index bookings_starts_at_idx on public.bookings (starts_at);

grant select, update on public.bookings to authenticated;
grant all on public.bookings to service_role;
alter table public.bookings enable row level security;

create policy "Admins can view bookings"
on public.bookings for select to authenticated
using ((select public.has_role((select auth.uid()), 'admin')));

create policy "Admins can update bookings"
on public.bookings for update to authenticated
using ((select public.has_role((select auth.uid()), 'admin')))
with check ((select public.has_role((select auth.uid()), 'admin')));

-- Taken times for one barber on one day, without customer details
create or replace function public.get_busy_slots(_barber_id uuid, _date date)
returns table (starts_at timestamp without time zone, ends_at timestamp without time zone)
language sql
stable
security definer
set search_path = public
as $$
  select b.starts_at, b.ends_at
  from public.bookings b
  where b.barber_id = _barber_id
    and b.status = 'confirmed'
    and b.starts_at >= _date::timestamp
    and b.starts_at < (_date + 1)::timestamp
  order by b.starts_at
$$;
revoke execute on function public.get_busy_slots(uuid, date) from public;
grant execute on function public.get_busy_slots(uuid, date) to anon, authenticated, service_role;

-- The only way for visitors to create a booking
create or replace function public.create_booking(
  _service_id uuid,
  _barber_id uuid,
  _starts_at timestamp without time zone,
  _name text,
  _phone text,
  _email text
)
returns table (id uuid, starts_at timestamp without time zone, ends_at timestamp without time zone)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_duration integer;
  v_ends timestamp without time zone;
  v_now timestamp without time zone := now() at time zone 'Asia/Baku';
  v_opens time;
  v_closes time;
  v_name text := btrim(coalesce(_name, ''));
  v_phone text := btrim(coalesce(_phone, ''));
  v_email text := lower(btrim(coalesce(_email, '')));
  v_id uuid;
begin
  if char_length(v_name) < 2 or char_length(v_name) > 100 then
    raise exception 'INVALID_NAME';
  end if;
  if v_phone !~ '^[0-9+() .-]{7,20}$' then
    raise exception 'INVALID_PHONE';
  end if;
  if char_length(v_email) > 255 or v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    raise exception 'INVALID_EMAIL';
  end if;

  select s.duration_minutes into v_duration from public.services s where s.id = _service_id;
  if v_duration is null then
    raise exception 'INVALID_SERVICE';
  end if;
  if not exists (select 1 from public.barbers b where b.id = _barber_id and b.active) then
    raise exception 'INVALID_BARBER';
  end if;

  if _starts_at is null
     or date_trunc('minute', _starts_at) <> _starts_at
     or extract(minute from _starts_at)::int not in (0, 30) then
    raise exception 'INVALID_TIME';
  end if;
  if _starts_at <= v_now or _starts_at > v_now + interval '60 days' then
    raise exception 'INVALID_TIME';
  end if;

  v_ends := _starts_at + make_interval(mins => v_duration);

  select o.opens, o.closes into v_opens, v_closes
  from public.opening_hours o
  where o.weekday = extract(dow from _starts_at)::int;

  if v_opens is null or v_closes is null
     or _starts_at::time < v_opens
     or v_ends::date <> _starts_at::date
     or v_ends::time > v_closes then
    raise exception 'OUTSIDE_HOURS';
  end if;

  begin
    insert into public.bookings (service_id, barber_id, starts_at, ends_at, customer_name, customer_phone, customer_email)
    values (_service_id, _barber_id, _starts_at, v_ends, v_name, v_phone, v_email)
    returning bookings.id into v_id;
  exception when exclusion_violation then
    raise exception 'SLOT_TAKEN';
  end;

  return query select v_id, _starts_at, v_ends;
end;
$$;
revoke execute on function public.create_booking(uuid, uuid, timestamp without time zone, text, text, text) from public;
grant execute on function public.create_booking(uuid, uuid, timestamp without time zone, text, text, text) to anon, authenticated, service_role;

-- Seed data
insert into public.services (slug, name, description, price_cents, duration_minutes, sort_order) values
  ('haircut', 'Haircut', 'Consultation, precision cut, wash and style, finished with a hot towel.', 3500, 30, 1),
  ('beard-trim', 'Beard Trim', 'Shape, line-up and razor edging, finished with beard oil.', 2000, 20, 2),
  ('combo', 'Haircut & Beard Combo', 'The full works: a tailored cut and a sculpted beard in one sitting.', 5000, 50, 3);

insert into public.barbers (slug, name, title, bio, sort_order) values
  ('marco', 'Marco Bellini', 'Master Barber', 'Fifteen years behind the chair. Classic scissor cuts and sharp side parts.', 1),
  ('elias', 'Elias Okafor', 'Fade Specialist', 'Skin fades, tapers and crisp line-ups that hold their shape.', 2),
  ('jonas', 'Jonas Varga', 'Beard & Shave Expert', 'Hot towel shaves and beard sculpting with a steady hand.', 3);

insert into public.opening_hours (weekday, opens, closes) values
  (0, null, null),
  (1, '09:00', '19:00'),
  (2, '09:00', '19:00'),
  (3, '09:00', '19:00'),
  (4, '09:00', '19:00'),
  (5, '09:00', '19:00'),
  (6, '09:00', '17:00');

with open_days as (
  select d::date as day, row_number() over (order by d) as rn
  from generate_series(current_date + 1, current_date + 14, interval '1 day') as d
  where extract(dow from d) <> 0
)
insert into public.bookings (service_id, barber_id, starts_at, ends_at, customer_name, customer_phone, customer_email)
select s.id, b.id,
       od.day + v.start_time::time,
       od.day + v.start_time::time + make_interval(mins => s.duration_minutes),
       v.customer_name, v.customer_phone, v.customer_email
from (values
  (1, 'haircut',    'marco', '10:00', 'Daniel Reyes',  '555-0101', 'daniel.reyes@example.com'),
  (1, 'combo',      'elias', '11:30', 'Tom Whitaker',  '555-0102', 'tom.whitaker@example.com'),
  (1, 'beard-trim', 'jonas', '14:00', 'Amir Haddad',   '555-0103', 'amir.haddad@example.com'),
  (2, 'haircut',    'elias', '09:30', 'Lukas Brandt',  '555-0104', 'lukas.brandt@example.com'),
  (2, 'combo',      'marco', '16:00', 'Sam Okoye',     '555-0105', 'sam.okoye@example.com'),
  (3, 'haircut',    'jonas', '12:00', 'Peter Lindqvist','555-0106', 'peter.lindqvist@example.com')
) as v(day_n, service_slug, barber_slug, start_time, customer_name, customer_phone, customer_email)
join open_days od on od.rn = v.day_n
join public.services s on s.slug = v.service_slug
join public.barbers b on b.slug = v.barber_slug;