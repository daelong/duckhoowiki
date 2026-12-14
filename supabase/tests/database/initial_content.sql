begin;
select '1..7';

create function pg_temp.id(label text) returns uuid language sql immutable
return md5(label)::uuid;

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

insert into public.works (id, slug, title, type) values
  (pg_temp.id('w103-work'), 'w103-synthetic', '회귀 테스트용 작품', 'webtoon');

insert into public.continuities (id, work_id, slug, safe_label) values
  (pg_temp.id('original'), pg_temp.id('w103-work'), 'original', '원작'),
  (pg_temp.id('anime'), pg_temp.id('w103-work'), 'anime', '애니판');

insert into public.chapters (continuity_id, sequence, label, part_key, part_episode_no) values
  (pg_temp.id('original'), 1, '1부 0화', 'part-1', 0),
  (pg_temp.id('original'), 2, '1부 1화', 'part-1', 1),
  (pg_temp.id('original'), 3, '1부 특별편', 'part-1', null),
  (pg_temp.id('original'), 4, '2부 1화', 'part-2', 1),
  (pg_temp.id('original'), 5, '번호 없는 외전', null, null),
  (pg_temp.id('anime'), 1, '1기 1화', 'season-1', 1);

select pg_temp.require((
  select count(*) = 2 from public.chapters
  where sequence = 0 and label = '스포일러 없는 개요' and continuity_id in (pg_temp.id('original'), pg_temp.id('anime'))
), 'Each continuity must have its own introduction');
select pg_temp.require((
  select sequence = 1 from public.chapters where continuity_id = pg_temp.id('original') and part_episode_no = 0
), 'The printed episode zero must have a positive release sequence');
select pg_temp.require((
  select array_agg(sequence order by sequence) = array[2, 4] from public.chapters
  where continuity_id = pg_temp.id('original') and part_episode_no = 1
), 'Episode numbers may repeat across parts but overall release order must be distinct');
select 'ok 1 - separate continuities, episode numbers, release order and introduction';

do $$
begin
  perform pg_temp.expect_sqlstate($test$
    insert into public.chapters (continuity_id, sequence, label, part_key, part_episode_no)
    values (pg_temp.id('original'), 2, 'duplicate sequence', 'part-3', 1)
  $test$, '23505');
  perform pg_temp.expect_sqlstate($test$
    insert into public.chapters (continuity_id, sequence, label, part_key, part_episode_no)
    values (pg_temp.id('original'), 6, 'duplicate episode number', 'part-1', 1)
  $test$, '23505');
  perform pg_temp.expect_sqlstate($test$
    insert into public.chapters (continuity_id, sequence, label, part_episode_no)
    values (pg_temp.id('original'), 6, 'missing part key', 2)
  $test$, '23514');
  perform pg_temp.expect_sqlstate($test$
    insert into public.chapters (continuity_id, sequence, label)
    values (pg_temp.id('original'), -1, 'negative sequence')
  $test$, '23514');
  perform pg_temp.expect_sqlstate($test$
    insert into public.chapters (continuity_id, sequence, label, part_key, part_episode_no)
    values (pg_temp.id('original'), 0, 'real episode occupying introduction', 'part-3', 0)
  $test$, '23514');
end;
$$;
select 'ok 2 - invalid or duplicate chapter numbers rejected';

insert into public.sources (id, continuity_id, kind, locator, rights_status, safe_label, reveal_seq, status) values
  (pg_temp.id('source-intro'), pg_temp.id('original'), 'demo', '개요', 'original_demo', '원작 개요', 0, 'published'),
  (pg_temp.id('source-late'), pg_temp.id('original'), 'demo', '2부 1화', 'original_demo', '원작 출처', 4, 'published'),
  (pg_temp.id('source-anime'), pg_temp.id('anime'), 'demo', '1기 1화', 'original_demo', '애니판 출처', 1, 'published'),
  (pg_temp.id('source-draft'), pg_temp.id('original'), 'demo', '검토 대기', 'unknown', '초안 출처', null, 'draft');

insert into public.entities (id, continuity_id, kind, safe_name, reveal_seq, source_id, status, canon_status) values
  (pg_temp.id('person-a'), pg_temp.id('original'), 'character', '인물 A', 0, pg_temp.id('source-intro'), 'published', 'confirmed'),
  (pg_temp.id('person-b'), pg_temp.id('original'), 'character', '인물 B', null, null, 'draft', null),
  (pg_temp.id('anime-person'), pg_temp.id('anime'), 'character', '인물 A', 1, pg_temp.id('source-anime'), 'published', 'confirmed');

do $$
begin
  perform pg_temp.expect_sqlstate($test$
    update public.entities set status = 'published' where id = pg_temp.id('person-b')
  $test$, '23514');
  perform pg_temp.expect_sqlstate($test$
    update public.entities set reveal_seq = 999 where id = pg_temp.id('person-b')
  $test$, '23503');
  perform pg_temp.expect_sqlstate($test$
    update public.sources set status = 'published', reveal_seq = 1 where id = pg_temp.id('source-draft')
  $test$, '23514');
  perform pg_temp.expect_sqlstate($test$
    update public.entities set source_id = pg_temp.id('source-draft') where id = pg_temp.id('person-a')
  $test$, '23514');
  perform pg_temp.expect_sqlstate($test$
    update public.entities set source_id = pg_temp.id('source-late'), reveal_seq = 2 where id = pg_temp.id('person-a')
  $test$, '23514');
end;
$$;
select 'ok 3 - publication requires verified source, canon status and eligible release sequence';

insert into public.worldlines (id, continuity_id, slug, safe_label) values
  (pg_temp.id('main-line'), pg_temp.id('original'), 'main', '기본 세계선'),
  (pg_temp.id('branch-line'), pg_temp.id('original'), 'branch', '분기 세계선'),
  (pg_temp.id('anime-line'), pg_temp.id('anime'), 'main', '애니판 세계선');

insert into public.events (id, continuity_id, worldline_id, title, story_order, reveal_seq) values
  (pg_temp.id('old-event'), pg_temp.id('original'), pg_temp.id('main-line'), '과거 사건', -3, 4),
  (pg_temp.id('later-event'), pg_temp.id('original'), pg_temp.id('branch-line'), '이후 사건', 2, 2),
  (pg_temp.id('anime-event'), pg_temp.id('anime'), pg_temp.id('anime-line'), '애니판 사건', null, 1);

insert into public.entity_facts (continuity_id, entity_id, kind, value, reveal_seq, source_id, status, canon_status)
values (pg_temp.id('original'), pg_temp.id('person-a'), 'alias', to_jsonb('테스트 별칭'::text), 4, pg_temp.id('source-late'), 'published', 'confirmed');
insert into public.worldline_transitions (continuity_id, from_line_id, to_line_id, event_id, transition_type)
values (pg_temp.id('original'), pg_temp.id('main-line'), pg_temp.id('branch-line'), pg_temp.id('later-event'), 'branch');
insert into public.event_links (continuity_id, from_event_id, to_event_id, kind)
values (pg_temp.id('original'), pg_temp.id('old-event'), pg_temp.id('later-event'), 'before');
insert into public.event_participants (continuity_id, event_id, entity_id, role)
values (pg_temp.id('original'), pg_temp.id('old-event'), pg_temp.id('person-a'), 'present');

select pg_temp.require((
  select array_agg(reveal_seq order by story_order) = array[4, 2] from public.events where continuity_id = pg_temp.id('original')
), 'Story order and release order must stay independent');
select 'ok 4 - same-continuity graph data and independent story times';

do $$
begin
  perform pg_temp.expect_sqlstate($test$
    update public.chapters set source_id = pg_temp.id('source-anime')
    where continuity_id = pg_temp.id('original') and sequence = 1
  $test$, '23503');
  perform pg_temp.expect_sqlstate($test$
    update public.entities set source_id = pg_temp.id('source-anime'), reveal_seq = 1 where id = pg_temp.id('person-a')
  $test$, '23503');
  perform pg_temp.expect_sqlstate($test$
    update public.entities set reveal_seq = 4 where id = pg_temp.id('anime-person')
  $test$, '23503');
  perform pg_temp.expect_sqlstate($test$
    insert into public.entity_facts (continuity_id, entity_id, kind, value)
    values (pg_temp.id('original'), pg_temp.id('anime-person'), 'alias', '"다른 설정 기준"')
  $test$, '23503');
  perform pg_temp.expect_sqlstate($test$
    insert into public.relationships (continuity_id, from_entity_id, to_entity_id, relation_type)
    values (pg_temp.id('original'), pg_temp.id('person-a'), pg_temp.id('anime-person'), 'ALLY_OF')
  $test$, '23503');
  perform pg_temp.expect_sqlstate($test$
    update public.events set worldline_id = pg_temp.id('anime-line') where id = pg_temp.id('old-event')
  $test$, '23503');
  perform pg_temp.expect_sqlstate($test$
    insert into public.worldline_transitions (continuity_id, from_line_id, to_line_id, event_id, transition_type)
    values (pg_temp.id('original'), pg_temp.id('main-line'), pg_temp.id('anime-line'), pg_temp.id('old-event'), 'travel')
  $test$, '23503');
  perform pg_temp.expect_sqlstate($test$
    insert into public.event_links (continuity_id, from_event_id, to_event_id, kind)
    values (pg_temp.id('original'), pg_temp.id('old-event'), pg_temp.id('anime-event'), 'before')
  $test$, '23503');
  perform pg_temp.expect_sqlstate($test$
    insert into public.event_participants (continuity_id, event_id, entity_id, role)
    values (pg_temp.id('original'), pg_temp.id('old-event'), pg_temp.id('anime-person'), 'present')
  $test$, '23503');
end;
$$;
select 'ok 5 - cross-continuity references rejected for sources, entries and edges';

insert into public.relationships (continuity_id, from_entity_id, to_entity_id, relation_type, source_id) values
  (pg_temp.id('original'), pg_temp.id('person-a'), pg_temp.id('person-b'), 'ALLY_OF', pg_temp.id('source-late')),
  (pg_temp.id('original'), pg_temp.id('person-a'), pg_temp.id('person-b'), 'SIBLING_OF', pg_temp.id('source-late'));

select pg_temp.expect_sqlstate($test$
  insert into public.relationships (continuity_id, from_entity_id, to_entity_id, relation_type, source_id)
  values (pg_temp.id('original'), pg_temp.id('person-b'), pg_temp.id('person-a'), 'ALLY_OF', pg_temp.id('source-late'))
$test$, '23505');
select 'ok 6 - symmetric edges are deduplicated without merging different relation types';

do $$
declare
  table_name text;
  role_name text;
begin
  foreach table_name in array array[
    'works', 'continuities', 'chapters', 'sources', 'entities', 'worldlines',
    'entity_facts', 'relationships', 'events', 'worldline_transitions', 'event_links', 'event_participants'
  ] loop
    perform pg_temp.require((
      select relrowsecurity from pg_class where oid = to_regclass('public.' || table_name)
    ), 'RLS missing for ' || table_name);

    foreach role_name in array array['anon', 'authenticated'] loop
      perform pg_temp.require(not has_table_privilege(
        role_name, 'public.' || table_name, 'select,insert,update,delete,truncate,references,trigger'
      ), role_name || ' retains a privilege on ' || table_name);
    end loop;
  end loop;
end;
$$;

-- A temporary grant must still return no data because there is no public RLS policy.
grant select on public.works to anon, authenticated;
set local role anon;
do $$ begin
  if exists (select from public.works) then raise exception 'anon bypassed RLS'; end if;
end $$;
set local role authenticated;
do $$ begin
  if exists (select from public.works) then raise exception 'authenticated bypassed RLS'; end if;
end $$;
set local role service_role;
insert into public.continuities (id, work_id, slug, safe_label)
values ('4fb496e9-a8a5-40e9-9ac4-1b96468e024e', md5('w103-work')::uuid, 'service-test', '테스트 설정 기준');
insert into public.sources (id, continuity_id, kind, locator, rights_status, safe_label, reveal_seq, status) values
  ('bdfb4131-cc32-4a88-842d-af35190c8393', '4fb496e9-a8a5-40e9-9ac4-1b96468e024e', 'demo', '개요', 'original_demo', '테스트 개요', 0, 'published');
insert into public.entities (continuity_id, kind, safe_name, reveal_seq, source_id, status, canon_status) values
  ('4fb496e9-a8a5-40e9-9ac4-1b96468e024e', 'character', '테스트 인물', 0, 'bdfb4131-cc32-4a88-842d-af35190c8393', 'published', 'confirmed');
reset role;
select 'ok 7 - RLS denies browser reads; the server can publish sourced content';

rollback;
