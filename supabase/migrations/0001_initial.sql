-- Crosswalk — initial schema
-- Migration 0001

-- ── Tables ────────────────────────────────────────────────────────────────

create table leads (
  id         uuid primary key default gen_random_uuid(),
  email      text unique not null,
  ip_hash    text,
  source     text,
  created_at timestamptz default now()
);

create table profiles (
  id         uuid primary key references auth.users on delete cascade,
  email      text,
  created_at timestamptz default now()
);

create table usage_events (
  id             bigint generated always as identity primary key,
  user_id        uuid references auth.users,
  ip_hash        text,
  kind           text not null,          -- 'translate'
  input_tokens   int,
  output_tokens  int,
  created_at     timestamptz default now()
);
create index on usage_events (ip_hash, created_at);
create index on usage_events (user_id, created_at);

create table translations (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid references auth.users,
  input      jsonb not null,
  output     jsonb not null,
  created_at timestamptz default now()
);

create table entitlements (
  id                     uuid primary key default gen_random_uuid(),
  user_id                uuid references auth.users not null,
  plan                   text not null,           -- 'pass_12' | 'sub_29'
  status                 text not null,           -- 'active' | 'canceled' | 'expired'
  stripe_customer_id     text,
  stripe_subscription_id text,
  runs_remaining         int,                     -- pass_12 only
  expires_at             timestamptz,
  created_at             timestamptz default now()
);

-- Spend-pause flag table (used by /api/cron/spend)
create table system_flags (
  key        text primary key,
  value      text not null,
  updated_at timestamptz default now()
);

-- ── Row Level Security ────────────────────────────────────────────────────

alter table leads          enable row level security;
alter table profiles       enable row level security;
alter table usage_events   enable row level security;
alter table translations   enable row level security;
alter table entitlements   enable row level security;
alter table system_flags   enable row level security;

-- profiles: users can read their own row
create policy "profiles: own read"
  on profiles for select
  using (auth.uid() = id);

-- translations: users can read their own rows
create policy "translations: own read"
  on translations for select
  using (auth.uid() = user_id);

-- entitlements: users can read their own rows
create policy "entitlements: own read"
  on entitlements for select
  using (auth.uid() = user_id);

-- leads, usage_events, system_flags: service role only (no user policies)
-- All writes to these tables go through API routes using the service role key.

-- ── Trigger: auto-create profile on sign-up ───────────────────────────────

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, email)
  values (new.id, new.email);
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();
