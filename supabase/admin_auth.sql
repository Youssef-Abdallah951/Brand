-- Jia admin authorization only.
-- No storefront data, no orders, no products, no public write access.
-- Run once in the Supabase SQL Editor with the project owner account.

create table if not exists public.admin_allowlist (
  user_id uuid primary key references auth.users(id) on delete cascade,
  email text not null unique check (lower(email) = 'jiastore65@gmail.com'),
  active boolean not null default true,
  created_at timestamptz not null default now()
);

alter table public.admin_allowlist enable row level security;

-- Anon has no access at all. Authenticated users may only read their OWN row,
-- and only if that row is the single authorized admin email and is active.
revoke all on table public.admin_allowlist from anon, authenticated;
grant select on table public.admin_allowlist to authenticated;

drop policy if exists "admin_self_read" on public.admin_allowlist;
create policy "admin_self_read"
  on public.admin_allowlist
  for select
  to authenticated
  using (
    auth.uid() = user_id
    and lower(email) = 'jiastore65@gmail.com'
    and active = true
  );

-- Intentionally NO insert/update/delete policies.
-- The only way to become admin is a manual owner-executed SQL insert after the
-- Auth user has been created. No client or public endpoint can grant access.

-- After creating the Auth user manually, run this to grant access:
-- insert into public.admin_allowlist (user_id, email)
-- select id, lower(email)
-- from auth.users
-- where lower(email) = 'jiastore65@gmail.com'
-- on conflict (email) do update set user_id = excluded.user_id, active = true;

-- Verify there is exactly one admin:
-- select count(*) from public.admin_allowlist; -- must return 1
