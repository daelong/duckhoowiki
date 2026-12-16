begin;
select '1..7';

create function pg_temp.rid(label text) returns uuid language sql immutable
return md5('cms-review-test:' || label)::uuid;

create function pg_temp.items(variadic ids text[]) returns jsonb language sql immutable
return (select jsonb_agg(jsonb_build_object('table', split_part(entry, '.', 1), 'id', pg_temp.rid(entry))) from unnest(ids) entry);

create function pg_temp.moderate(op text, batch jsonb, failure text default null, scope_name text default 'original',
  actor text default 'admin') returns void language plpgsql as $$
begin
  begin
    perform public.cms_review(pg_temp.rid(actor), pg_temp.rid(scope_name), op, batch, '테스트 검수');
  exception when others then
    if sqlstate = failure then return; end if;
    raise;
  end;
  if failure is not null then raise exception 'Expected SQLSTATE % for %', failure, op; end if;
end;
$$;

insert into auth.users (id) values (pg_temp.rid('admin'));
insert into public.admin_users (user_id,role) values (pg_temp.rid('admin'),'admin');
insert into public.works (id,slug,title,type,publication_status)
  values (pg_temp.rid('work'),'review-fixture','검수 예시','webtoon','published');
insert into public.continuities (id,work_id,slug,safe_label,publication_status)
  select pg_temp.rid(label),pg_temp.rid('work'),label,label,'published' from unnest(array['original','anime']) label;
insert into public.chapters (id,continuity_id,sequence,label)
  values (pg_temp.rid('first'),pg_temp.rid('original'),1,'첫 회');
insert into public.sources (id,continuity_id,kind,locator,rights_status,safe_label,reveal_seq)
  select pg_temp.rid('sources.' || label),pg_temp.rid('original'),'test','검수',rights,label,0
  from (values ('ok','original_demo'),('unknown','unknown'),('link','link_only')) refs(label,rights);
insert into public.entities (id,continuity_id,kind,safe_name,reveal_seq,source_id,canon_status)
  select pg_temp.rid('entities.' || label),pg_temp.rid('original'),'character',label,seq,pg_temp.rid('sources.ok'),canon::public.canon_status
  from (values ('a',0,'confirmed'),('b',1,'confirmed'),('c',0,'theory')) people(label,seq,canon);
insert into public.relationships (id,continuity_id,from_entity_id,to_entity_id,relation_type,reveal_seq,source_id,canon_status)
  select pg_temp.rid('relationships.' || label),pg_temp.rid('original'),pg_temp.rid('entities.a'),pg_temp.rid('entities.b'),
    'SEEKS',seq,pg_temp.rid('sources.ok'),'confirmed'
  from (values ('ok',1),('early',0)) relations(label,seq);

set local role anon;
select pg_temp.moderate('review',pg_temp.items('sources.ok'),'42501');
set local role authenticated;
select pg_temp.moderate('review',pg_temp.items('sources.ok'),'42501');
set local role service_role;
select pg_temp.moderate('review',pg_temp.items('sources.ok'),'42501','original','reader');
select pg_temp.moderate('review',pg_temp.items('sources.ok'),'P0002','anime');
select pg_temp.moderate('publish',pg_temp.items('sources.ok'),'23514');
select 'ok 1 - admin, continuity and review state are required';

select pg_temp.moderate('review',pg_temp.items('sources.ok','sources.unknown','sources.link',
  'entities.a','entities.b','entities.c','relationships.ok','relationships.early'));
select pg_temp.moderate('publish',pg_temp.items('sources.unknown'),'23514');
select pg_temp.moderate('publish',pg_temp.items('sources.link'),'23514');
select pg_temp.moderate('publish',pg_temp.items('sources.ok','entities.c'),'23514');
select pg_temp.moderate('publish',pg_temp.items('entities.a'),'23514');
select 'ok 2 - unverified links, unknown rights, non-canon and unpublished sources blocked';

select pg_temp.moderate('publish',pg_temp.items('sources.ok','entities.a','relationships.ok'),'23514');
select pg_temp.moderate('publish',pg_temp.items('sources.ok','entities.a','entities.b','relationships.early'),'23514');
do $$
begin
  if exists (select from public.cms_revisions where editor_id=pg_temp.rid('admin') and action='publish') then
    raise exception 'Failed batch left revision rows';
  end if;
end;
$$;
select 'ok 3 - missing and late endpoints roll back the entire batch and audit';

select pg_temp.moderate('publish',pg_temp.items('relationships.ok','entities.a','entities.b','sources.ok'));
select pg_temp.moderate('withdraw',pg_temp.items('sources.ok'),'23514');
select pg_temp.moderate('withdraw',pg_temp.items('entities.b'),'23514');
select 'ok 4 - out-of-order batch publishes and dangling withdrawals fail';

select pg_temp.moderate('withdraw',pg_temp.items('sources.ok','relationships.ok','entities.a','entities.b'));
select pg_temp.moderate('publish',pg_temp.items('entities.b'),'23514');
select pg_temp.moderate('reopen',pg_temp.items('entities.b'));
select 'ok 5 - dependent withdrawal succeeds and reopening requires fresh review';

do $$
declare
  changes jsonb := jsonb_build_array(jsonb_build_object('action','update','table','entities','id',pg_temp.rid('entities.b'),
    'values',jsonb_build_object('safe_name','수정')));
begin
  perform public.cms_write(pg_temp.rid('admin'),pg_temp.rid('original'),changes,true);
  if exists (select from public.cms_revisions where record_id=pg_temp.rid('entities.b') and action='update') then
    raise exception 'Preview recorded an edit';
  end if;
  perform public.cms_write(pg_temp.rid('admin'),pg_temp.rid('original'),changes,false);
  if not exists (select from public.cms_revisions where record_id=pg_temp.rid('entities.b') and action='update'
    and before_row->>'safe_name'='b' and after_row->>'safe_name'='수정') then
    raise exception 'Edit snapshots missing';
  end if;
end;
$$;
select 'ok 6 - only committed edits have snapshots';
do $$
begin
  if has_table_privilege('service_role','public.cms_revisions','DELETE, UPDATE, INSERT')
    or has_table_privilege('anon','public.cms_revisions','SELECT') or has_table_privilege('authenticated','public.cms_revisions','SELECT')
    then raise exception 'Revision grants are too broad'; end if;
end;
$$;
select 'ok 7 - revision history is private and immutable for API roles';
rollback;
