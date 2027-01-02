create table public.departure_permissions (
  id text primary key,
  employee_id text not null,
  employee_name text not null,
  permission_date date not null,
  time_from time not null,
  time_to time not null,
  created_at timestamptz not null default now(),
  check (time_to > time_from)
);

create index departure_permissions_day_employee_idx
  on public.departure_permissions (permission_date, employee_id, time_from);

alter table public.departure_permissions enable row level security;
create policy departure_permissions_admins_all on public.departure_permissions
  for all to authenticated
  using ((select private.is_admin()))
  with check ((select private.is_admin()));

alter publication supabase_realtime add table public.departure_permissions;

create function private.prevent_departure_permission_overlap()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  perform pg_advisory_xact_lock(hashtext(new.employee_id), hashtext(new.permission_date::text));

  if exists (
    select 1
    from public.departure_permissions d
    where d.employee_id = new.employee_id
      and d.permission_date = new.permission_date
      and d.id <> new.id
      and new.time_from < d.time_to
      and new.time_to > d.time_from
  ) then
    raise exception 'departure_permission_overlap' using errcode = 'P0001';
  end if;

  return new;
end;
$$;

create trigger departure_permissions_no_overlap
  before insert or update of employee_id, permission_date, time_from, time_to
  on public.departure_permissions
  for each row execute function private.prevent_departure_permission_overlap();

create function public.create_departure_permission(
  p_id text,
  p_employee_id text,
  p_employee_name text,
  p_permission_date date,
  p_time_from time,
  p_time_to time
)
returns setof public.departure_permissions
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if p_time_to <= p_time_from then
    raise exception 'departure_permission_invalid_range' using errcode = '23514';
  end if;

  return query
    insert into public.departure_permissions (id, employee_id, employee_name, permission_date, time_from, time_to)
    values (p_id, p_employee_id, p_employee_name, p_permission_date, p_time_from, p_time_to)
    returning *;
end;
$$;

revoke all on function public.create_departure_permission(text, text, text, date, time, time) from public, anon;
grant execute on function public.create_departure_permission(text, text, text, date, time, time) to authenticated;
