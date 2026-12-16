begin;
select '1..3';

do $$
declare
  actor uuid := gen_random_uuid();
  item uuid := gen_random_uuid();
begin
  if has_table_privilege('anon', 'public.reports', 'SELECT, INSERT, UPDATE, DELETE')
    or has_table_privilege('authenticated', 'public.reports', 'SELECT, INSERT, UPDATE, DELETE')
    or has_function_privilege('authenticated', 'public.cms_handle_report(uuid,uuid,text,text)', 'EXECUTE')
    or has_function_privilege('anon', 'public.cms_handle_report(uuid,uuid,text,text)', 'EXECUTE')
    or has_table_privilege('service_role', 'public.reports', 'INSERT, UPDATE, DELETE') then
    raise exception 'Unexpected access to moderation';
  end if;
  insert into public.reports (id, target_kind, target_id, sanitized_message)
    values (item, 'events', gen_random_uuid(), '테스트 회차 오류');
  begin
    perform public.cms_handle_report(actor, item, 'resolved', '권한 없음');
    raise exception 'Non-admin closed report';
  exception when insufficient_privilege then null;
  end;
  insert into auth.users (id) values (actor);
  insert into public.admin_users (user_id, role) values (actor, 'admin');
  begin
    perform public.cms_handle_report(actor, item, 'dismissed', '  ');
    raise exception 'Empty reason was accepted';
  exception when invalid_parameter_value then null;
  end;
  perform public.cms_handle_report(actor, item, 'resolved', '공개 회차 수정');
  if not exists (select from public.reports where id = item and status = 'resolved'
    and handled_by = actor and reason = '공개 회차 수정' and handled_at is not null) then
    raise exception 'Missing outcome';
  end if;
  begin
    perform public.cms_handle_report(actor, item, 'dismissed', '다시 처리');
    raise exception 'Closed report was overwritten';
  exception when no_data_found then null;
  end;
end;
$$;
select 'ok 1 - report access is private';
select 'ok 2 - an administrator must include an outcome and reason';
select 'ok 3 - processing a report twice is rejected';
rollback;
