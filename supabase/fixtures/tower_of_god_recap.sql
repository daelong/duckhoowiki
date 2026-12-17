-- Local preview only. Run via scripts/seed-local.mjs --recap in one transaction.
-- The synthetic W1-04 'original' uses incompatible chapter numbers. Never write to it.
create function pg_temp.recap_id(n int) returns uuid language sql immutable
return ('a513abc0-2026-4216-8590-' || lpad(n::text, 12, '0'))::uuid;

create function pg_temp.recap_row(kind text, n int, fields jsonb) returns jsonb language sql immutable
return jsonb_build_object('table', kind, 'id', pg_temp.recap_id(n), 'action', 'create', 'values', fields);

create function pg_temp.recap_evidence(seq int) returns jsonb language sql immutable
return jsonb_build_object('reveal_seq', seq, 'source_id', pg_temp.recap_id(10 + seq), 'canon_status', 'confirmed');

do $$
declare
  work_id_local uuid := md5('duckhoowiki-w104-tower-of-god:work')::uuid;
  scope_id uuid := pg_temp.recap_id(0);
  editor uuid := gen_random_uuid();
  scope_row jsonb;
  rows_to_write jsonb;
  targets jsonb;
  reason text := '로컬 시범 검수 · 네이버웹툰 예고편 및 1~2화 대조 · 공식 링크와 자체 메모만 사용';
begin
  perform pg_advisory_xact_lock(hashtext('duckhoowiki-w205-tower-of-god'));
  if not exists (select from public.works where id = work_id_local and slug = 'tower-of-god'
    and safe_summary like '[로컬 테스트]%' and publication_status = 'published') then
    raise exception 'Run the W1-04 local seed first';
  end if;
  -- Never overwrite, restore or re-publish an existing editorial decision.
  if exists (select from public.continuities where id = scope_id and work_id = work_id_local and slug = 'original-kr') then
    return;
  end if;

  -- This disposable local fixture actor has no login and is never visible outside this transaction.
  insert into auth.users (id) values (editor);
  insert into public.admin_users (user_id, role) values (editor, 'admin');
  scope_row := pg_temp.recap_row('continuities', 0, jsonb_build_object(
    'work_id', work_id_local, 'slug', 'original-kr', 'safe_label', '한국어 원작 웹툰 1부'
  ));
  perform public.cms_write(editor, null, jsonb_build_array(scope_row), false);
  targets := jsonb_build_array(scope_row - 'values' - 'action');
  perform public.cms_review(editor, null, 'review', targets, reason);
  perform public.cms_review(editor, null, 'publish', targets, reason);

  rows_to_write := jsonb_build_array(
    pg_temp.recap_row('chapters', 1, '{"sequence":1,"label":"예고편","part_key":"part-1"}'),
    pg_temp.recap_row('chapters', 2, '{"sequence":2,"label":"1화","part_key":"part-1","part_episode_no":1}'),
    pg_temp.recap_row('chapters', 3, '{"sequence":3,"label":"2화","part_key":"part-1","part_episode_no":2}'),
    pg_temp.recap_row('sources', 11, '{
      "kind":"webtoon","locator":"예고편","safe_label":"네이버웹툰 예고편","rights_status":"link_only",
      "url":"https://comic.naver.com/webtoon/detail?titleId=183559&no=1","reveal_seq":1}'),
    pg_temp.recap_row('sources', 12, '{
      "kind":"webtoon","locator":"1부 1화","safe_label":"네이버웹툰 1화","rights_status":"link_only",
      "url":"https://comic.naver.com/webtoon/detail?titleId=183559&no=2","reveal_part":{"part_key":"part-1","part_episode_no":1}}'),
    pg_temp.recap_row('sources', 13, '{
      "kind":"webtoon","locator":"1부 2화 도입부","safe_label":"네이버웹툰 2화","rights_status":"link_only",
      "url":"https://comic.naver.com/webtoon/detail?titleId=183559&no=3","reveal_part":{"part_key":"part-1","part_episode_no":2}}'),
    pg_temp.recap_row('entities', 21, pg_temp.recap_evidence(2) || '{"kind":"character","safe_name":"밤"}'),
    pg_temp.recap_row('entities', 22, pg_temp.recap_evidence(2) || '{"kind":"character","safe_name":"라헬"}'),
    pg_temp.recap_row('entities', 23, pg_temp.recap_evidence(2) || '{"kind":"character","safe_name":"헤돈"}'),
    pg_temp.recap_row('entities', 24, pg_temp.recap_evidence(3) || '{"kind":"character","safe_name":"유리"}'),
    pg_temp.recap_row('entities', 25, pg_temp.recap_evidence(3) || '{"kind":"character","safe_name":"에반"}'),
    pg_temp.recap_row('events', 31, pg_temp.recap_evidence(2) || '{
      "title":"라헬을 따라 탑에 들어간 밤","summary":"라헬은 바깥세계를 보기 위해 탑을 오르기로 한다. 밤은 눈앞에서 사라진 라헬을 찾아 탑에 들어간다."}'),
    pg_temp.recap_row('events', 32, pg_temp.recap_evidence(2) || '{
      "title":"최하층의 첫 시험","summary":"탑 최하층의 관리자 헤돈은 밤에게 위층으로 가려면 시험을 통과해야 한다고 설명한다."}'),
    pg_temp.recap_row('events', 33, pg_temp.recap_evidence(3) || '{
      "title":"최하층으로 향하는 유리","summary":"유리는 탑의 문을 직접 열고 들어온 사람이 누구인지 보러 간다."}'),
    pg_temp.recap_row('relationships', 41, pg_temp.recap_evidence(2) || jsonb_build_object(
      'from_entity_id', pg_temp.recap_id(21), 'to_entity_id', pg_temp.recap_id(22), 'relation_type', 'SEEKS')),
    pg_temp.recap_row('relationships', 42, pg_temp.recap_evidence(2) || jsonb_build_object(
      'from_entity_id', pg_temp.recap_id(23), 'to_entity_id', pg_temp.recap_id(21), 'relation_type', 'TESTS')),
    pg_temp.recap_row('relationships', 43, pg_temp.recap_evidence(3) || jsonb_build_object(
      'from_entity_id', pg_temp.recap_id(25), 'to_entity_id', pg_temp.recap_id(24), 'relation_type', 'ACCOMPANIES'))
  );
  perform public.cms_write(editor, scope_id, rows_to_write, false);
  select jsonb_agg(item - 'values' - 'action') into targets
  from jsonb_array_elements(rows_to_write) item where item ->> 'table' <> 'chapters';
  perform public.cms_review(editor, scope_id, 'review', targets, reason);
  perform public.cms_review(editor, scope_id, 'publish', targets, reason);
  delete from auth.users where id = editor;
end;
$$;

-- C02 also runs on databases that already have the opening of episode 2.
do $$
declare
  scope_id uuid := pg_temp.recap_id(0);
  editor uuid := gen_random_uuid();
  rows_to_write jsonb;
  targets jsonb;
  reason text := '로컬 시범 검수 · 네이버웹툰 2화 중반 · 포켓 전달 장면 대조';
begin
  -- A withdrawn or deleted record must never be recreated by a later seed.
  if exists (select from public.cms_revisions where
    (table_name = 'sources' and record_id = pg_temp.recap_id(113)) or
    (table_name = 'events' and record_id = pg_temp.recap_id(34))) then
    return;
  end if;
  if not exists (select from public.chapters where continuity_id = scope_id
    and id = pg_temp.recap_id(3) and sequence = 3 and part_key = 'part-1' and part_episode_no = 2) then
    return;
  end if;

  rows_to_write := jsonb_build_array(
    pg_temp.recap_row('sources', 113, '{
      "kind":"webtoon","locator":"1부 2화 중반","safe_label":"네이버웹툰 2화 중반","rights_status":"link_only",
      "url":"https://comic.naver.com/webtoon/detail?titleId=183559&no=3","reveal_seq":3}'),
    pg_temp.recap_row('events', 34, jsonb_build_object(
      'title', '에반이 밤에게 건넨 포켓', 'summary', '에반에게서 여분의 A급 포켓을 받은 밤은 유리의 말을 알아듣는다.',
      'source_id', pg_temp.recap_id(113), 'reveal_seq', 3, 'canon_status', 'confirmed'))
  );
  insert into auth.users (id) values (editor);
  insert into public.admin_users (user_id, role) values (editor, 'admin');
  perform public.cms_write(editor, scope_id, rows_to_write, false);
  select jsonb_agg(item - 'values' - 'action') into targets from jsonb_array_elements(rows_to_write) item;
  perform public.cms_review(editor, scope_id, 'review', targets, reason);
  perform public.cms_review(editor, scope_id, 'publish', targets, reason);
  delete from auth.users where id = editor;
end;
$$;
