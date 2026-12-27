-- Expenses typed by hand in /admin, to show the profit and the cost of a new client.
-- One line is either paid once (on starts_on) or every month (from starts_on to
-- ends_on included, or still running when ends_on is empty).
create table if not exists public.admin_expenses (
  id uuid primary key default gen_random_uuid(),
  label text not null check (char_length(label) between 1 and 80),
  category text not null check (category in ('ads', 'clippers', 'tools', 'other')),
  amount_cents integer not null check (amount_cents > 0),
  monthly boolean not null default false,
  starts_on date not null,
  ends_on date check (ends_on >= starts_on),
  created_at timestamptz not null default now(),
  check (monthly or ends_on is null)
);

-- Server-only table: RLS on, no policy, so only the service role reads and writes it.
alter table public.admin_expenses enable row level security;
