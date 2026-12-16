-- The public submission endpoint and rate limits belong to W4-03.
create table public.reports (
  id uuid primary key default gen_random_uuid(),
  target_kind text not null check (target_kind in ('events', 'relationships')),
  target_id uuid not null,
  sanitized_message text not null check (length(btrim(sanitized_message)) between 1 and 1000),
  status text not null default 'open' check (status in ('open', 'resolved', 'dismissed')),
  reason text check (length(btrim(reason)) between 1 and 500),
  handled_by uuid,
  handled_at timestamptz,
  created_at timestamptz not null default now(),
  check (case when status = 'open' then reason is null and handled_by is null and handled_at is null
              else reason is not null and handled_by is not null and handled_at is not null end)
);
create index reports_queue_idx on public.reports (status, created_at desc, id);
alter table public.reports enable row level security;
revoke all on public.reports from public, anon, authenticated, service_role;
grant select on public.reports to service_role;

create function public.cms_handle_report(p_editor uuid, p_id uuid, p_status text, p_reason text)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
begin
  if not exists (select from public.admin_users where user_id = p_editor and role = 'admin') then
    raise insufficient_privilege using message = 'Admin permission required';
  end if;
  if p_status is null or p_status not in ('resolved', 'dismissed') or nullif(btrim(p_reason), '') is null then
    raise invalid_parameter_value using message = 'Report outcome and reason required';
  end if;
  update public.reports
  set status = p_status, reason = btrim(p_reason), handled_by = p_editor, handled_at = now()
  where id = p_id and status = 'open';
  if not found then
    raise no_data_found using message = 'No open report';
  end if;
  return jsonb_build_object('count', 1);
end;
$$;
revoke all on function public.cms_handle_report(uuid, uuid, text, text) from public, anon, authenticated;
grant execute on function public.cms_handle_report(uuid, uuid, text, text) to service_role;
