create table public.employee_departures (
  id text primary key,
  employee_id text not null,
  employee_name text not null,
  departed_at timestamptz not null default now(),
  returned_at timestamptz,
  check (returned_at is null or returned_at >= departed_at)
);

create unique index employee_departures_one_open_per_employee_idx
  on public.employee_departures (employee_id)
  where returned_at is null;

create index employee_departures_departed_at_idx
  on public.employee_departures (departed_at desc);

alter table public.employee_departures enable row level security;
create policy employee_departures_admins_all on public.employee_departures
  for all to authenticated
  using ((select private.is_admin()))
  with check ((select private.is_admin()));

alter publication supabase_realtime add table public.employee_departures;

create function public.close_employee_departure(p_departure_id text)
returns setof public.employee_departures
language sql
security invoker
set search_path = ''
as $$
  update public.employee_departures
  set returned_at = now()
  where id = p_departure_id and returned_at is null
  returning *;
$$;

revoke all on function public.close_employee_departure(text) from public, anon;
grant execute on function public.close_employee_departure(text) to authenticated;
