begin;
select '1..6';

create function pg_temp.require(ok boolean, message text) returns void language plpgsql as $$
begin
  if ok is distinct from true then
    raise exception '%', message;
  end if;
end;
$$;

create function pg_temp.expect_sqlstate(statement text, expected text) returns void language plpgsql as $$
begin
  begin
    execute statement;
  exception when others then
    if sqlstate = expected then return; end if;
    raise;
  end;
  raise exception 'Expected SQLSTATE % for %', expected, statement;
end;
$$;

insert into auth.users (id, email) values
  (md5('w203-sql-admin')::uuid, 'w203-sql-admin@example.com'),
  (md5('w203-sql-member')::uuid, 'w203-sql-member@example.com');

insert into public.admin_users (user_id, role)
values (md5('w203-sql-admin')::uuid, 'admin');

select pg_temp.require(
  not has_table_privilege('anon', 'public.admin_users', 'select,insert,update,delete,truncate,references,trigger')
    and not has_table_privilege('authenticated', 'public.admin_users', 'select,insert,update,delete,truncate,references,trigger'),
  'Browser roles must have no privileges on administrator membership'
);
select 'ok 1 - browser roles cannot read or change administrator membership';

select pg_temp.require(
  has_table_privilege('service_role', 'public.admin_users', 'select')
    and not has_table_privilege('service_role', 'public.admin_users', 'insert,update,delete,truncate,references,trigger'),
  'The application server role should only be able to read administrator membership'
);
set local role service_role;
select pg_temp.require(
  (select role from public.admin_users where user_id = md5('w203-sql-admin')::uuid) = 'admin',
  'The application server role must be able to read a verified membership'
);
reset role;
select 'ok 2 - service role can only read administrator membership';

select pg_temp.expect_sqlstate($test$
  insert into public.admin_users (user_id, role) values (md5('w203-sql-member')::uuid, 'editor')
$test$, '23514');
select pg_temp.expect_sqlstate($test$
  insert into public.admin_users (user_id, role) values (md5('w203-sql-admin')::uuid, 'admin')
$test$, '23505');
select 'ok 3 - unsupported roles and duplicate memberships rejected';

select pg_temp.expect_sqlstate($test$
  insert into public.admin_users (user_id, role) values (md5('w203-sql-missing')::uuid, 'admin')
$test$, '23503');
select 'ok 4 - membership requires an existing Auth user';

-- Temporary grants exercise RLS independently of the table ACL.
grant select, insert on public.admin_users to anon, authenticated;
set local role anon;
select pg_temp.require(not exists (select from public.admin_users), 'Anonymous RLS read must be denied');
select pg_temp.expect_sqlstate($test$
  insert into public.admin_users (user_id, role) values (md5('w203-sql-member')::uuid, 'admin')
$test$, '42501');
set local role authenticated;
select pg_temp.require(not exists (select from public.admin_users), 'Authenticated RLS read must be denied');
select pg_temp.expect_sqlstate($test$
  insert into public.admin_users (user_id, role) values (md5('w203-sql-member')::uuid, 'admin')
$test$, '42501');
reset role;
select 'ok 5 - RLS still denies browser reads and writes with temporary grants';

delete from auth.users where id = md5('w203-sql-admin')::uuid;
select pg_temp.require(
  not exists (select from public.admin_users where user_id = md5('w203-sql-admin')::uuid),
  'Removing the Auth user must remove its administrator membership'
);
select 'ok 6 - Auth user deletion removes administrator membership';

rollback;
