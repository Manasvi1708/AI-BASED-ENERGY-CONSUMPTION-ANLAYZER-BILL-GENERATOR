-- Run this in Supabase SQL Editor
-- Project: AI Energy Analyzer

create extension if not exists pgcrypto;

create table if not exists public.profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  name text not null,
  email text not null unique,
  is_admin boolean not null default false,
  created_at timestamptz not null default now()
);

alter table public.profiles add column if not exists is_admin boolean not null default false;

create table if not exists public.analyses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text,
  consumer_id text,
  address text,
  billing_month text,
  conn_type text not null default 'residential',
  rate numeric(10,2) not null default 0,
  daily numeric(12,4) not null default 0,
  monthly numeric(12,4) not null default 0,
  cost numeric(12,2) not null default 0,
  co2 numeric(12,4) not null default 0,
  score integer,
  appliances jsonb not null default '[]'::jsonb,
  saved_at timestamptz not null default now()
);

create table if not exists public.reviews (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  user_name text not null,
  rating integer not null check (rating between 1 and 5),
  category text not null,
  title text not null,
  body text not null,
  created_at timestamptz not null default now()
);

create table if not exists public.payments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text,
  amount numeric(12,2) not null default 0,
  method text not null,
  txn_id text not null,
  status text not null default 'initiated',
  created_at timestamptz not null default now()
);

create table if not exists public.loans (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  applicant_name text not null,
  mobile text not null,
  bill_amount numeric(12,2) not null default 0,
  tenure integer not null,
  application_id text not null,
  status text not null default 'pending',
  created_at timestamptz not null default now()
);

create table if not exists public.rates (
  id text primary key,
  residential_rate numeric(10,2) not null default 6.50,
  commercial_rate numeric(10,2) not null default 14.03,
  industrial_rate numeric(10,2) not null default 10.78,
  updated_by uuid references auth.users(id) on delete set null,
  updated_at timestamptz not null default now()
);

insert into public.rates (id, residential_rate, commercial_rate, industrial_rate)
values ('global', 6.50, 14.03, 10.78)
on conflict (id) do nothing;

create index if not exists idx_analyses_user_saved on public.analyses(user_id, saved_at desc);
create index if not exists idx_reviews_created on public.reviews(created_at desc);
create index if not exists idx_payments_user_created on public.payments(user_id, created_at desc);
create index if not exists idx_loans_user_created on public.loans(user_id, created_at desc);

create or replace function public.is_admin_user(uid uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.profiles p
    where p.user_id = uid and p.is_admin = true
  );
$$;

revoke all on function public.is_admin_user(uuid) from public;
grant execute on function public.is_admin_user(uuid) to anon, authenticated, service_role;

alter table public.profiles enable row level security;
alter table public.analyses enable row level security;
alter table public.reviews enable row level security;
alter table public.payments enable row level security;
alter table public.loans enable row level security;
alter table public.rates enable row level security;

drop policy if exists "profiles_select_own" on public.profiles;
drop policy if exists "profiles_select_own_or_admin" on public.profiles;
create policy "profiles_select_own_or_admin"
on public.profiles for select
using (auth.uid() = user_id or public.is_admin_user(auth.uid()));

drop policy if exists "profiles_insert_own" on public.profiles;
create policy "profiles_insert_own"
on public.profiles for insert
with check (auth.uid() = user_id);

drop policy if exists "profiles_update_own" on public.profiles;
drop policy if exists "profiles_update_own_or_admin" on public.profiles;
create policy "profiles_update_own_or_admin"
on public.profiles for update
using (auth.uid() = user_id or public.is_admin_user(auth.uid()))
with check (auth.uid() = user_id or public.is_admin_user(auth.uid()));

drop policy if exists "analyses_select_own" on public.analyses;
drop policy if exists "analyses_select_own_or_admin" on public.analyses;
create policy "analyses_select_own_or_admin"
on public.analyses for select
using (auth.uid() = user_id or public.is_admin_user(auth.uid()));

drop policy if exists "analyses_insert_own" on public.analyses;
create policy "analyses_insert_own"
on public.analyses for insert
with check (auth.uid() = user_id);

drop policy if exists "analyses_update_own" on public.analyses;
drop policy if exists "analyses_update_own_or_admin" on public.analyses;
create policy "analyses_update_own_or_admin"
on public.analyses for update
using (auth.uid() = user_id or public.is_admin_user(auth.uid()))
with check (auth.uid() = user_id or public.is_admin_user(auth.uid()));

drop policy if exists "analyses_delete_own" on public.analyses;
drop policy if exists "analyses_delete_own_or_admin" on public.analyses;
create policy "analyses_delete_own_or_admin"
on public.analyses for delete
using (auth.uid() = user_id or public.is_admin_user(auth.uid()));

drop policy if exists "reviews_select_all" on public.reviews;
create policy "reviews_select_all"
on public.reviews for select
using (true);

drop policy if exists "reviews_insert_own" on public.reviews;
create policy "reviews_insert_own"
on public.reviews for insert
with check (auth.uid() = user_id);

drop policy if exists "reviews_update_own" on public.reviews;
drop policy if exists "reviews_update_own_or_admin" on public.reviews;
create policy "reviews_update_own_or_admin"
on public.reviews for update
using (auth.uid() = user_id or public.is_admin_user(auth.uid()))
with check (auth.uid() = user_id or public.is_admin_user(auth.uid()));

drop policy if exists "reviews_delete_own" on public.reviews;
drop policy if exists "reviews_delete_own_or_admin" on public.reviews;
create policy "reviews_delete_own_or_admin"
on public.reviews for delete
using (auth.uid() = user_id or public.is_admin_user(auth.uid()));

drop policy if exists "payments_select_own" on public.payments;
drop policy if exists "payments_select_own_or_admin" on public.payments;
create policy "payments_select_own_or_admin"
on public.payments for select
using (auth.uid() = user_id or public.is_admin_user(auth.uid()));

drop policy if exists "payments_insert_own" on public.payments;
create policy "payments_insert_own"
on public.payments for insert
with check (auth.uid() = user_id);

drop policy if exists "payments_update_own" on public.payments;
drop policy if exists "payments_update_own_or_admin" on public.payments;
create policy "payments_update_own_or_admin"
on public.payments for update
using (auth.uid() = user_id or public.is_admin_user(auth.uid()))
with check (auth.uid() = user_id or public.is_admin_user(auth.uid()));

drop policy if exists "payments_delete_own" on public.payments;
drop policy if exists "payments_delete_own_or_admin" on public.payments;
create policy "payments_delete_own_or_admin"
on public.payments for delete
using (auth.uid() = user_id or public.is_admin_user(auth.uid()));

drop policy if exists "loans_select_own" on public.loans;
drop policy if exists "loans_select_own_or_admin" on public.loans;
create policy "loans_select_own_or_admin"
on public.loans for select
using (auth.uid() = user_id or public.is_admin_user(auth.uid()));

drop policy if exists "loans_insert_own" on public.loans;
create policy "loans_insert_own"
on public.loans for insert
with check (auth.uid() = user_id);

drop policy if exists "loans_update_own" on public.loans;
drop policy if exists "loans_update_own_or_admin" on public.loans;
create policy "loans_update_own_or_admin"
on public.loans for update
using (auth.uid() = user_id or public.is_admin_user(auth.uid()))
with check (auth.uid() = user_id or public.is_admin_user(auth.uid()));

drop policy if exists "loans_delete_own" on public.loans;
drop policy if exists "loans_delete_own_or_admin" on public.loans;
create policy "loans_delete_own_or_admin"
on public.loans for delete
using (auth.uid() = user_id or public.is_admin_user(auth.uid()));

drop policy if exists "rates_select_all" on public.rates;
create policy "rates_select_all"
on public.rates for select
using (true);

drop policy if exists "rates_insert_admin" on public.rates;
create policy "rates_insert_admin"
on public.rates for insert
with check (public.is_admin_user(auth.uid()));

drop policy if exists "rates_update_admin" on public.rates;
create policy "rates_update_admin"
on public.rates for update
using (public.is_admin_user(auth.uid()))
with check (public.is_admin_user(auth.uid()));

drop policy if exists "rates_delete_admin" on public.rates;
create policy "rates_delete_admin"
on public.rates for delete
using (public.is_admin_user(auth.uid()));

-- Promote first admin manually after sign-up:
-- update public.profiles set is_admin = true where email = 'your-admin-email@example.com';
