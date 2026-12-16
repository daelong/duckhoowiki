begin;
select '1..9';

create function pg_temp.cms_id(label text) returns uuid language sql immutable
return md5('duckhoowiki-w204-test:' || label)::uuid;

create function pg_temp.cms_op(table_name text, operation text, label text, payload jsonb default '{}'::jsonb)
returns jsonb language sql immutable
return jsonb_build_object('table', table_name, 'action', operation, 'id', pg_temp.cms_id(label), 'values', payload);

create function pg_temp.require(ok boolean, message text) returns void language plpgsql as $$
begin
  if ok is distinct from true then
    raise exception '%', message;
  end if;
end;
$$;

create function pg_temp.expect_cms_failure(operations jsonb, code text, scope_label text default 'original',
  preview boolean default false, editor_label text default 'editor') returns void language plpgsql as $$
begin
  begin
    perform public.cms_write(
      pg_temp.cms_id(editor_label), pg_temp.cms_id(scope_label), operations, preview
    );
  exception when others then
    if sqlstate = code then return; end if;
    raise;
  end;
  raise exception 'Expected CMS SQLSTATE %', code;
end;
$$;

insert into auth.users (id, email) values
  (pg_temp.cms_id('editor'), 'cms-db-editor@example.com'),
  (pg_temp.cms_id('reader'), 'cms-db-reader@example.com');
insert into public.admin_users (user_id, role) values (pg_temp.cms_id('editor'), 'admin');

select pg_temp.require(
  has_function_privilege('service_role', 'public.cms_write(uuid,uuid,jsonb,boolean)', 'execute')
   and not has_function_privilege('anon', 'public.cms_write(uuid,uuid,jsonb,boolean)', 'execute')
   and not has_function_privilege('authenticated', 'public.cms_write(uuid,uuid,jsonb,boolean)', 'execute'),
  'Only the application server can execute the CMS RPC'
);
set local role anon;
select pg_temp.expect_cms_failure('[]', '42501');
set local role authenticated;
select pg_temp.expect_cms_failure('[]', '42501');
set local role service_role;
select pg_temp.expect_cms_failure('[]', '42501', null, false, 'reader');
select 'ok 1 - RPC requires the server role and a registered administrator';

select public.cms_write(
  pg_temp.cms_id('editor'), null,
  jsonb_build_array(pg_temp.cms_op('works', 'create', 'work', '{"slug":"cms-db-example","title":"가상 테스트","type":"webtoon"}')),
  false
);
select public.cms_write(
  pg_temp.cms_id('editor'), null,
  jsonb_build_array(pg_temp.cms_op('continuities', 'create', 'original',
    jsonb_build_object('slug', 'original', 'safe_label', '원작', 'work_id', pg_temp.cms_id('work')))),
  true
);
select pg_temp.require(
  not exists (select from public.continuities where id = pg_temp.cms_id('original'))
    and not exists (select from public.chapters where continuity_id = pg_temp.cms_id('original')),
  'Preview must undo both the row and the automatically created introduction chapter'
);
select public.cms_write(
  pg_temp.cms_id('editor'), null,
  jsonb_build_array(pg_temp.cms_op('continuities', 'create', 'original',
    jsonb_build_object('slug', 'original', 'safe_label', '원작', 'work_id', pg_temp.cms_id('work')))),
  false
);
select public.cms_write(
  pg_temp.cms_id('editor'), null,
  jsonb_build_array(pg_temp.cms_op('continuities', 'create', 'anime',
    jsonb_build_object('slug', 'anime', 'safe_label', '애니', 'work_id', pg_temp.cms_id('work')))),
  false
);
select pg_temp.require(
  (select publication_status from public.works where id = pg_temp.cms_id('work')) = 'draft'
    and (select publication_status from public.continuities where id = pg_temp.cms_id('original')) = 'draft'
    and exists (select from public.chapters where continuity_id = pg_temp.cms_id('original') and sequence = 0),
  'Work and continuity writes must create drafts with an introductory chapter'
);
select 'ok 2 - work and continuity drafts, including trigger effects, respect preview';

create function pg_temp.batch() returns jsonb language sql immutable
return jsonb_build_array(
  pg_temp.cms_op('entity_facts', 'create', 'fact',
    jsonb_build_object('entity_id', pg_temp.cms_id('character'), 'kind', 'alias', 'value', '가상 별칭',
      'source_id', pg_temp.cms_id('reference'), 'reveal_seq', 8)),
  pg_temp.cms_op('entities', 'create', 'character',
    jsonb_build_object('safe_name', '가상 인물', 'kind', 'character', 'canon_status', 'theory',
      'review_note', '공식 확인 대기', 'reveal_seq', 8, 'source_id', pg_temp.cms_id('reference'))),
  pg_temp.cms_op('sources', 'create', 'reference',
    '{"kind":"local_fixture","safe_label":"가상 출처","locator":"테스트", "rights_status":"original_demo","reveal_part":{"part_key":"part-2","part_episode_no":3}}'),
  pg_temp.cms_op('chapters', 'create', 'chapter',
    '{"label":"2부 3화","sequence":8,"part_key":"part-2","part_episode_no":3}'),
  pg_temp.cms_op('chapters', 'create', 'late-chapter',
    '{"label":"2부 4화","sequence":9,"part_key":"part-2","part_episode_no":4}')
);
select pg_temp.require(public.cms_write(pg_temp.cms_id('editor'), pg_temp.cms_id('original'), pg_temp.batch(), true)
  = '{"count":5}', 'Dry-run validates ordered dependencies');
select pg_temp.require(
  not exists (select from public.chapters where id = pg_temp.cms_id('chapter'))
    and not exists (select from public.sources where id = pg_temp.cms_id('reference'))
    and not exists (select from public.entities where id = pg_temp.cms_id('character'))
    and not exists (select from public.entity_facts where id = pg_temp.cms_id('fact')),
  'Preview must not persist any of the dependent writes'
);
select public.cms_write(pg_temp.cms_id('editor'), pg_temp.cms_id('original'), pg_temp.batch(), false);
select pg_temp.require(
  (select reveal_seq from public.sources where id = pg_temp.cms_id('reference') and status = 'draft') = 8
    and (select review_note = '공식 확인 대기' and status = 'draft' from public.entities where id = pg_temp.cms_id('character'))
    and exists (select from public.entity_facts where id = pg_temp.cms_id('fact') and status = 'draft'),
  'Part episodes must resolve to sequence, and imported records must remain drafts'
);
select 'ok 3 - reordered import is atomic and resolves part episodes';

select pg_temp.expect_cms_failure(pg_temp.batch(), '23505');
select pg_temp.expect_cms_failure(jsonb_build_array(
  pg_temp.cms_op('entities', 'create', 'duplicate-in-file', '{"safe_name":"이름","kind":"character"}'),
  pg_temp.cms_op('entities', 'create', 'duplicate-in-file', '{"safe_name":"이름","kind":"character"}')
), '23505');
select 'ok 4 - saved records and duplicate IDs are never overwritten by imports';

select pg_temp.expect_cms_failure(jsonb_build_array(
  pg_temp.cms_op('sources', 'create', 'partial-reference', '{"kind":"local","safe_label":"검증","locator":"검증"}'),
  pg_temp.cms_op('entities', 'create', 'partial-character',
    jsonb_build_object('safe_name', '검증', 'kind', 'character', 'source_id', pg_temp.cms_id('inexistent')))
), '23503');
select pg_temp.require(
  not exists (select from public.sources where id = pg_temp.cms_id('partial-reference')),
  'A later failure must roll back an earlier successful insert'
);
select pg_temp.expect_cms_failure(jsonb_build_array(pg_temp.cms_op('sources', 'create', 'bad-rights',
  '{"kind":"local","safe_label":"검증","locator":"검증","rights_status":"unsupported"}')), '23514', 'original', true);
select 'ok 5 - late FK failures roll back all rows and preview enforces rights checks';

select pg_temp.expect_cms_failure(jsonb_build_array(pg_temp.cms_op('sources', 'create', 'missing-part',
  '{"kind":"local","safe_label":"검증","locator":"검증","reveal_part":{"part_key":"part-2","part_episode_no":3}}')), '23503', 'anime');
select pg_temp.expect_cms_failure(jsonb_build_array(pg_temp.cms_op('entities', 'create', 'foreign-source',
  jsonb_build_object('safe_name', '검증', 'kind', 'character', 'source_id', pg_temp.cms_id('reference')))), '23503', 'anime');
select pg_temp.expect_cms_failure(jsonb_build_array(pg_temp.cms_op('entities', 'create', 'future-source',
  jsonb_build_object('safe_name', '검증', 'kind', 'character', 'reveal_seq', 0, 'source_id', pg_temp.cms_id('reference')))), '23514');
select pg_temp.expect_cms_failure(jsonb_build_array(pg_temp.cms_op('sources', 'update', 'reference', '{"reveal_seq":9}')), '23514');
select 'ok 6 - cross-continuity and future evidence are rejected';

select public.cms_write(pg_temp.cms_id('editor'), pg_temp.cms_id('original'),
  jsonb_build_array(pg_temp.cms_op('entities', 'update', 'character', '{"review_note":"추가 검수"}')), false);
select pg_temp.require(
  (select safe_name = '가상 인물' and review_note = '추가 검수' and reveal_seq = 8
    from public.entities where id = pg_temp.cms_id('character')),
  'Updates must not clear omitted values'
);
select pg_temp.expect_cms_failure(jsonb_build_array(pg_temp.cms_op('entities', 'update', 'character', '{"reveal_seq":0}')), '23514');
select pg_temp.expect_cms_failure(jsonb_build_array(pg_temp.cms_op('entities', 'update', 'character', '{"status":"published"}')), '22023');
select pg_temp.expect_cms_failure(jsonb_build_array(pg_temp.cms_op('chapters', 'update', 'chapter', '{"sequence":12}')), '22023');
select 'ok 7 - partial edits preserve evidence and reject protected fields';

update public.sources set status = 'published' where id = pg_temp.cms_id('reference');
update public.continuities set publication_status = 'published' where id = pg_temp.cms_id('original');
select pg_temp.expect_cms_failure(jsonb_build_array(pg_temp.cms_op('sources', 'delete', 'reference')), 'P0002');
select pg_temp.expect_cms_failure(jsonb_build_array(pg_temp.cms_op('chapters', 'update', 'chapter', '{"label":"검증"}')), 'P0002');
select pg_temp.expect_cms_failure(jsonb_build_array(pg_temp.cms_op('continuities', 'update', 'original', '{"safe_label":"검증"}')), 'P0002', null);
select 'ok 8 - published rows and their chapter definitions are protected from edits';

select pg_temp.expect_cms_failure(jsonb_build_array(pg_temp.cms_op('works', 'delete', 'work')), '23503', null);
select public.cms_write(pg_temp.cms_id('editor'), pg_temp.cms_id('original'),
  jsonb_build_array(pg_temp.cms_op('entity_facts', 'delete', 'fact')), false);
select public.cms_write(pg_temp.cms_id('editor'), pg_temp.cms_id('original'),
  jsonb_build_array(pg_temp.cms_op('entities', 'delete', 'character')), false);
select public.cms_write(pg_temp.cms_id('editor'), null,
  jsonb_build_array(pg_temp.cms_op('continuities', 'delete', 'anime')), false);
select pg_temp.require(
  not exists (select from public.entities where id = pg_temp.cms_id('character'))
    and not exists (select from public.chapters where continuity_id = pg_temp.cms_id('anime')),
  'Only removable drafts and empty draft continuities with intro are deletable'
);
select 'ok 9 - draft deletion preserves dependents and protects the work tree';

rollback;
