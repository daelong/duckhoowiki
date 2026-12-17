-- Local-only synthetic facts for release-scope tests. These are not Tower of God canon.
create function pg_temp.w104_id(label text) returns uuid language sql immutable
return md5('duckhoowiki-w104-tower-of-god:' || label)::uuid;

do $$
begin
  perform pg_advisory_xact_lock(hashtext('duckhoowiki-w104-tower-of-god'));
  if exists (
    select from public.works
    where (slug = 'tower-of-god' or id = pg_temp.w104_id('work'))
      and (id <> pg_temp.w104_id('work') or slug <> 'tower-of-god' or safe_summary not like '[로컬 테스트]%')
  ) then
    raise exception 'Existing Tower of God data is not the W1-04 local fixture';
  end if;
end;
$$;

insert into public.works (id, slug, title, creator_credit, safe_summary, safe_aliases, type, publication_status)
values (pg_temp.w104_id('work'), 'tower-of-god', '신의 탑', 'SIU',
  '[로컬 테스트] 회차별 공개 범위 검증을 위한 가상 설정입니다.', array['Tower of God'], 'webtoon', 'published')
on conflict (id) do nothing;

insert into public.continuities (id, work_id, slug, safe_label, publication_status) values
  (pg_temp.w104_id('original'), pg_temp.w104_id('work'), 'original', '[테스트] 원작 기준', 'published'),
  (pg_temp.w104_id('anime'), pg_temp.w104_id('work'), 'anime', '[테스트] 애니판 기준', 'published')
on conflict (id) do nothing;

insert into public.chapters (id, continuity_id, sequence, label, part_key, part_episode_no)
select pg_temp.w104_id(scope || '-chapter-' || episode), pg_temp.w104_id(scope), episode,
  format('[테스트] %s %s화', part_label, episode), part_key, episode
from (values ('original', '1부', 'part-1', 30), ('anime', '1기', 'season-1', 10)) as parts(scope, part_label, part_key, last_episode)
cross join lateral generate_series(1, last_episode) as episodes(episode)
on conflict (id) do nothing;

insert into public.sources (id, continuity_id, kind, locator, rights_status, safe_label, reveal_seq, status)
select pg_temp.w104_id(source), pg_temp.w104_id(scope), 'local_fixture', format('합성 공개 순서 %s', episode),
  'original_demo', label, episode, status::public.content_status
from (values
  ('source-0', 'original', 0, '[테스트] 소개 근거', 'published'),
  ('source-10', 'original', 10, '[테스트] 10회차 근거', 'published'),
  ('source-20', 'original', 20, '[테스트] 20회차 분기 근거', 'published'),
  ('source-30', 'original', 30, '[테스트] 30회차 관계 근거', 'published'),
  ('transition-source-30', 'original', 30, '[테스트] 30회차 세계선 이동 근거', 'published'),
  ('transition-source-draft', 'original', 20, '[테스트] 미공개 전이 근거', 'published'),
  ('tower-number-10', 'original', 10, '[테스트] 층 번호 공개 근거', 'published'),
  ('tower-late-30', 'original', 30, '[테스트] 후행 층·장소 근거', 'published'),
  ('encycl-profile-10', 'original', 10, '[테스트] 탐사 기록 근거', 'published'),
  ('encycl-member-10', 'original', 10, '[테스트] 탐사대 소속 근거', 'published'),
  ('encycl-member-30', 'original', 30, '[테스트] 은빛 집단 소속 근거', 'published'),
  ('encycl-settings-30', 'original', 30, '[테스트] 관측과 감지 근거', 'published'),
  ('encycl-hidden-member', 'original', 10, '[테스트] 숨은 소속 근거', 'published'),
  ('encycl-anime-10', 'anime', 10, '[테스트] 애니판 인물 근거', 'published'),
  ('source-archived', 'original', 10, '[테스트] 철회된 근거', 'archived'),
  ('source-anime', 'anime', 0, '[테스트] 애니판 근거', 'published')
) as evidence(source, scope, episode, label, status)
on conflict (id) do nothing;

insert into public.worldlines (id, continuity_id, slug, safe_label, reveal_seq, source_id, status, canon_status) values
  (pg_temp.w104_id('main'), pg_temp.w104_id('original'), 'main', '[테스트] 기본 세계선', 0, pg_temp.w104_id('source-0'), 'published', 'confirmed'),
  (pg_temp.w104_id('branch'), pg_temp.w104_id('original'), 'branch', '[테스트] 20회차 분기', 20, pg_temp.w104_id('source-20'), 'published', 'confirmed'),
  (pg_temp.w104_id('anime-main'), pg_temp.w104_id('anime'), 'main', '[테스트] 애니판 세계선', 0, pg_temp.w104_id('source-anime'), 'published', 'confirmed')
on conflict (id) do nothing;

insert into public.entities (id, continuity_id, kind, safe_name, reveal_seq, source_id, status, canon_status)
select pg_temp.w104_id(entity), pg_temp.w104_id(scope), kind, label, episode, pg_temp.w104_id(source),
  status::public.content_status, canon::public.canon_status
from (values
  ('entry', 'original', 'location', '[테스트] 소개 장소', 0, 'source-0', 'published', 'confirmed'),
  ('tower-root', 'original', 'world', '[테스트] 탑 구조', 0, 'source-0', 'published', 'confirmed'),
  ('tower-early', 'original', 'location', '[테스트] 입구 층', 0, 'source-0', 'published', 'confirmed'),
  ('tower-late', 'original', 'location', '[테스트] 상층 회랑', 30, 'tower-late-30', 'published', 'confirmed'),
  ('tower-archive', 'original', 'location', '[테스트] 상층 기록실', 30, 'tower-late-30', 'published', 'confirmed'),
  ('a', 'original', 'character', '[테스트] 인물 A', 10, 'source-10', 'published', 'confirmed'),
  ('b', 'original', 'character', '[테스트] 인물 B', 10, 'source-10', 'published', 'confirmed'),
  ('c', 'original', 'character', '[테스트] 30회차 인물 C', 30, 'source-30', 'published', 'confirmed'),
  ('draft', 'original', 'character', '[테스트] 비공개 초안 인물', 10, 'source-10', 'draft', 'confirmed'),
  ('encycl-team', 'original', 'organization', '[테스트] 탐사대', 10, 'encycl-profile-10', 'published', 'confirmed'),
  ('encycl-family', 'original', 'organization', '[테스트] 은빛 집단', 10, 'encycl-profile-10', 'published', 'confirmed'),
  ('encycl-draft-team', 'original', 'organization', '[테스트] 비공개 초안 조직', 10, 'encycl-profile-10', 'draft', 'confirmed'),
  ('encycl-shinsu', 'original', 'rule', '[테스트] 신수 기초 규칙', 10, 'encycl-profile-10', 'published', 'confirmed'),
  ('encycl-ability', 'original', 'ability', '[테스트] 흐름 감지', 30, 'encycl-settings-30', 'published', 'confirmed'),
  ('encycl-position', 'original', 'rule', '[테스트] 관측 담당', 30, 'encycl-settings-30', 'published', 'confirmed'),
  ('encycl-anime-a', 'anime', 'character', '[테스트] 인물 A', 10, 'encycl-anime-10', 'published', 'confirmed'),
  ('anime-entry', 'anime', 'location', '[테스트] 애니판 전용 장소', 0, 'source-anime', 'published', 'confirmed')
) as entries(entity, scope, kind, label, episode, source, status, canon)
on conflict (id) do nothing;

insert into public.entity_facts (id, continuity_id, entity_id, kind, value, reveal_seq, source_id, status, canon_status)
select pg_temp.w104_id(fact), pg_temp.w104_id('original'), pg_temp.w104_id(entity), kind, to_jsonb(label),
  episode, pg_temp.w104_id(source), 'published', canon::public.canon_status
from (values
  ('intro', 'entry', 'description', '[테스트] 소개 문장', 0, 'source-0', 'confirmed'),
  ('tower-early-kind', 'tower-early', 'location_kind', 'floor', 0, 'source-0', 'confirmed'),
  ('tower-late-kind', 'tower-late', 'location_kind', 'floor', 30, 'tower-late-30', 'confirmed'),
  ('tower-archive-desc', 'tower-archive', 'description', '[테스트] 탐색 경계를 검증하기 위한 가상 기록실입니다.', 30, 'tower-late-30', 'confirmed'),
  ('encycl-profile-a', 'a', 'description', '[테스트] 탐사 기록을 맡은 가상 인물입니다.', 10, 'encycl-profile-10', 'confirmed'),
  ('encycl-alias-a', 'a', 'alias', '[테스트] 길잡이 A', 10, 'encycl-profile-10', 'confirmed'),
  ('alias-30', 'a', 'alias', '[테스트] 30회차 별명', 30, 'source-30', 'confirmed'),
  -- A later disclosure must not overwrite the friendship known at sequence 10.
  ('alliance-end-30', 'b', 'description', '[테스트] 인물 A와의 동료 관계 종료', 30, 'source-30', 'confirmed'),
  ('encycl-kind-team', 'encycl-team', 'organization_kind', 'faction', 10, 'encycl-profile-10', 'confirmed'),
  ('encycl-kind-family', 'encycl-family', 'organization_kind', 'family', 30, 'encycl-member-30', 'confirmed'),
  ('encycl-kind-shinsu', 'encycl-shinsu', 'rule_kind', 'shinsu', 10, 'encycl-profile-10', 'confirmed'),
  ('encycl-desc-shinsu', 'encycl-shinsu', 'description', '[테스트] 흐름을 설명하는 가상 규칙입니다.', 10, 'encycl-profile-10', 'confirmed'),
  ('encycl-kind-position', 'encycl-position', 'rule_kind', 'position', 30, 'encycl-settings-30', 'confirmed'),
  ('encycl-position-a', 'a', 'position', '[테스트] 관측 담당', 30, 'encycl-settings-30', 'confirmed'),
  ('theory', 'a', 'description', '[테스트] 미확정 가설', 10, 'source-10', 'theory')
) as facts(fact, entity, kind, label, episode, source, canon)
on conflict (id) do nothing;

insert into public.entity_facts (id, continuity_id, entity_id, kind, value, reveal_seq, source_id, status, canon_status)
values (pg_temp.w104_id('encycl-anime-alias'), pg_temp.w104_id('anime'), pg_temp.w104_id('encycl-anime-a'),
  'alias', to_jsonb('[테스트] 애니판 별칭'::text), 10, pg_temp.w104_id('encycl-anime-10'), 'published', 'confirmed')
on conflict (id) do nothing;

insert into public.entity_facts (id, continuity_id, entity_id, kind, value, reveal_seq, source_id, status, canon_status)
select pg_temp.w104_id(fact), pg_temp.w104_id('original'), pg_temp.w104_id(entity), 'floor_number', to_jsonb(floor_number),
  episode, pg_temp.w104_id(source), 'published', 'confirmed'
from (values
  ('tower-early-number', 'tower-early', 2, 10, 'tower-number-10'),
  -- A number without a published floor classification must stay out of the response.
  ('tower-unclassified-number', 'entry', 99, 10, 'source-10'),
  ('tower-late-number', 'tower-late', 7, 30, 'tower-late-30')
) as floors(fact, entity, floor_number, episode, source)
on conflict (id) do nothing;

insert into public.relationships (id, continuity_id, from_entity_id, to_entity_id, relation_type, reveal_seq, source_id, status, canon_status)
select pg_temp.w104_id(edge), pg_temp.w104_id('original'), pg_temp.w104_id(origin), pg_temp.w104_id(target), kind,
  episode, pg_temp.w104_id(source), 'published', 'confirmed'
from (values
  ('allies', 'a', 'b', 'ALLY_OF', 10, 'source-10'),
  ('siblings', 'a', 'b', 'SIBLING_OF', 30, 'source-30'),
  ('encycl-a-in-team', 'a', 'encycl-team', 'MEMBER_OF', 10, 'encycl-member-10'),
  ('encycl-a-in-family', 'a', 'encycl-family', 'MEMBER_OF', 30, 'encycl-member-30'),
  ('encycl-a-in-hidden-team', 'a', 'encycl-draft-team', 'MEMBER_OF', 10, 'encycl-hidden-member'),
  ('encycl-a-uses-ability', 'a', 'encycl-ability', 'USES_ABILITY', 30, 'encycl-settings-30'),
  ('tower-has-early', 'tower-root', 'tower-early', 'CONTAINS', 0, 'source-0'),
  ('entry-in-early', 'entry', 'tower-early', 'LOCATED_IN', 0, 'source-0'),
  ('tower-has-late', 'tower-root', 'tower-late', 'CONTAINS', 30, 'tower-late-30'),
  ('late-has-archive', 'tower-late', 'tower-archive', 'CONTAINS', 30, 'tower-late-30'),
  ('hidden-end', 'a', 'draft', 'ALLY_OF', 10, 'source-10')
) as edges(edge, origin, target, kind, episode, source)
on conflict (id) do nothing;

insert into public.events (id, continuity_id, worldline_id, title, story_order, time_precision, reveal_seq, source_id, status, canon_status)
select pg_temp.w104_id(event), pg_temp.w104_id('original'), pg_temp.w104_id(line), title, story_order,
  'relative', episode, pg_temp.w104_id(source), 'published', 'confirmed'
from (values
  ('event-10', null, '[테스트] 10회차 사건', 10, 10, 'source-10'),
  ('event-30', null, '[테스트] 30회차에 밝혀지는 과거 사건', -5, 30, 'source-30'),
  ('event-branch', 'branch', '[테스트] 분기 전용 사건', 20, 20, 'source-20')
) as occurrences(event, line, title, story_order, episode, source)
on conflict (id) do nothing;

-- Both events are common to the two lines. The first transition is revealed after its event.
insert into public.worldline_transitions (id, continuity_id, from_line_id, to_line_id, event_id,
  transition_type, reveal_seq, source_id, status, canon_status)
select pg_temp.w104_id(edge), pg_temp.w104_id('original'), pg_temp.w104_id(origin), pg_temp.w104_id(target),
  pg_temp.w104_id(event), kind, episode, pg_temp.w104_id(source), status::public.content_status, 'confirmed'
from (values
  ('transition-branch', 'main', 'branch', 'event-10', 'branch', 20, 'source-20', 'published'),
  ('transition-travel', 'branch', 'main', 'event-30', 'travel', 30, 'transition-source-30', 'published'),
  ('transition-draft', 'branch', 'main', 'event-10', 'reset', 20, 'transition-source-draft', 'draft')
) as transitions(edge, origin, target, event, kind, episode, source, status)
on conflict (id) do nothing;

-- Participation in the 10th episode's event is only confirmed in episode 30.
insert into public.event_participants (id, continuity_id, event_id, entity_id, role, reveal_seq, source_id, status, canon_status)
select pg_temp.w104_id(event || '-participant'), pg_temp.w104_id('original'), pg_temp.w104_id(event),
  pg_temp.w104_id(person), '탐사자', episode, pg_temp.w104_id(source), 'published', 'confirmed'
from (values
  ('event-10', 'a', 30, 'source-30'),
  ('event-30', 'a', 30, 'source-30'),
  ('event-branch', 'b', 20, 'source-20')
) as participants(event, person, episode, source)
on conflict (id) do nothing;

insert into public.event_locations (id, continuity_id, event_id, location_id, role, reveal_seq, source_id, status, canon_status)
select pg_temp.w104_id(event || '-location'), pg_temp.w104_id('original'), pg_temp.w104_id(event),
  pg_temp.w104_id(place), 'location', episode, pg_temp.w104_id(source), 'published', 'confirmed'
from (values
  ('event-10', 'entry', 10, 'source-10'),
  ('event-30', 'tower-archive', 30, 'tower-late-30'),
  ('event-branch', 'tower-early', 20, 'source-20')
) as locations(event, place, episode, source)
on conflict (id) do nothing;

-- Withdraw shared evidence after publication, including on fixtures seeded before W3-03.
do $$
begin
  if not exists (select from public.entities where id = pg_temp.w104_id('withdrawn-entity'))
    or not exists (select from public.worldline_transitions where id = pg_temp.w104_id('transition-withdrawn')) then
    update public.sources set status = 'published' where id = pg_temp.w104_id('source-archived');
    insert into public.entities (id, continuity_id, kind, safe_name, reveal_seq, source_id, status, canon_status)
    values (pg_temp.w104_id('withdrawn-entity'), pg_temp.w104_id('original'), 'character',
      '[테스트] 근거 철회 인물', 10, pg_temp.w104_id('source-archived'), 'published', 'confirmed')
    on conflict (id) do nothing;
    insert into public.worldline_transitions (id, continuity_id, from_line_id, to_line_id, event_id,
      transition_type, reveal_seq, source_id, status, canon_status)
    values (pg_temp.w104_id('transition-withdrawn'), pg_temp.w104_id('original'), pg_temp.w104_id('branch'),
      pg_temp.w104_id('main'), pg_temp.w104_id('event-10'), 'merge', 20, pg_temp.w104_id('source-archived'), 'published', 'confirmed')
    on conflict (id) do nothing;
    update public.sources set status = 'archived' where id = pg_temp.w104_id('source-archived');
  end if;
end;
$$;
