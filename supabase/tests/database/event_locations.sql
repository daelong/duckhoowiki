begin;
select '1..5';

create function pg_temp.id(label text) returns uuid language sql immutable
return md5('w302:' || label)::uuid;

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

insert into public.works (id, slug, title, type, publication_status)
values (pg_temp.id('work'), 'w302-demo', '방문 기록 검증', 'webtoon', 'published');
insert into public.continuities (id, work_id, slug, safe_label, publication_status)
select pg_temp.id(label), pg_temp.id('work'), label, label, 'published'
from unnest(array['original','anime']) label;
insert into public.chapters (continuity_id, sequence, label)
values (pg_temp.id('original'), 10, '10화'), (pg_temp.id('original'), 30, '30화');
insert into public.sources (id, continuity_id, kind, locator, rights_status, safe_label, reveal_seq, status)
select pg_temp.id(label), pg_temp.id(scope), 'demo', label, 'original_demo', label, episode, state::public.content_status
from (values
  ('early', 'original', 10, 'published'), ('late', 'original', 30, 'published'),
  ('draft', 'original', 10, 'draft'), ('other', 'anime', 0, 'published')
) as data(label, scope, episode, state);
insert into public.entities (id, continuity_id, kind, safe_name, reveal_seq, source_id, status, canon_status) values
  (pg_temp.id('room'), pg_temp.id('original'), 'location', '방', 10, pg_temp.id('early'), 'published', 'confirmed'),
  (pg_temp.id('person'), pg_temp.id('original'), 'character', '인물', 10, pg_temp.id('early'), 'published', 'confirmed'),
  (pg_temp.id('elsewhere'), pg_temp.id('anime'), 'location', '다른 방', 0, pg_temp.id('other'), 'published', 'confirmed');
insert into public.events (id, continuity_id, title, reveal_seq, source_id, status, canon_status) values
  (pg_temp.id('encounter'), pg_temp.id('original'), '만남', 10, pg_temp.id('early'), 'published', 'confirmed'),
  (pg_temp.id('other-event'), pg_temp.id('anime'), '다른 사건', 0, pg_temp.id('other'), 'published', 'confirmed');

insert into public.event_locations (continuity_id, event_id, location_id, role)
values (pg_temp.id('original'), pg_temp.id('encounter'), pg_temp.id('room'), 'location');
select pg_temp.expect_sqlstate($q$update public.event_locations set status='published'
  where event_id=pg_temp.id('encounter')$q$, '23514');
update public.event_locations set status='published', reveal_seq=30, source_id=pg_temp.id('late'), canon_status='confirmed'
where event_id=pg_temp.id('encounter');
select 'ok 1 - a draft can link a place revealed later than the event once sourced';

do $$
begin
  perform pg_temp.expect_sqlstate($q$update public.event_locations set reveal_seq=10
    where event_id=pg_temp.id('encounter')$q$, '23514');
  perform pg_temp.expect_sqlstate($q$update public.event_locations set source_id=pg_temp.id('draft')
    where event_id=pg_temp.id('encounter')$q$, '23514');
  perform pg_temp.expect_sqlstate($q$update public.event_locations set reveal_seq=31
    where event_id=pg_temp.id('encounter')$q$, '23503');
end;
$$;
select 'ok 2 - early, unpublished and unregistered evidence rejected';

do $$
begin
  perform pg_temp.expect_sqlstate($q$update public.event_locations set location_id=pg_temp.id('elsewhere')
    where event_id=pg_temp.id('encounter')$q$, '23503');
  perform pg_temp.expect_sqlstate($q$update public.event_locations set event_id=pg_temp.id('other-event')
    where event_id=pg_temp.id('encounter')$q$, '23503');
  perform pg_temp.expect_sqlstate($q$update public.event_locations set source_id=pg_temp.id('other')
    where event_id=pg_temp.id('encounter')$q$, '23503');
end;
$$;
select 'ok 3 - event, location and source must share the continuity';

do $$
begin
  perform pg_temp.expect_sqlstate($q$update public.event_locations set location_id=pg_temp.id('person')
    where event_id=pg_temp.id('encounter')$q$, '23503');
  perform pg_temp.expect_sqlstate($q$update public.entities set kind='character' where id=pg_temp.id('room')$q$, '23503');
  perform pg_temp.expect_sqlstate($q$update public.event_locations set role='arbitrary'
    where event_id=pg_temp.id('encounter')$q$, '23514');
  perform pg_temp.expect_sqlstate($q$insert into public.event_locations (continuity_id,event_id,location_id,role,source_id)
    values (pg_temp.id('original'),pg_temp.id('encounter'),pg_temp.id('room'),'location',pg_temp.id('late'))$q$, '23505');
end;
$$;
select 'ok 4 - non-locations, retyped places, invalid roles and duplicate evidence rejected';

do $$
begin
  if not (select relrowsecurity from pg_class where oid='public.event_locations'::regclass)
    or has_table_privilege('anon','public.event_locations','select,insert,update,delete,truncate,references,trigger')
    or has_table_privilege('authenticated','public.event_locations','select,insert,update,delete,truncate,references,trigger')
    or has_table_privilege('service_role','public.event_locations','insert,update,delete,truncate')
    then raise exception 'Unsafe event location privileges'; end if;
end;
$$;
set local role service_role;
do $$
begin
  if not exists (select from public.event_locations where event_id=pg_temp.id('encounter') and reveal_seq=30)
    then raise exception 'Missing server read access'; end if;
end;
$$;
reset role;
select 'ok 5 - only the server role can read scoped event locations via REST';
rollback;
