begin;
select '1..5';

create function pg_temp.require(ok boolean, message text) returns void language plpgsql as $$
begin
  if ok is distinct from true then
    raise exception '%', message;
  end if;
end;
$$;

insert into public.works (slug, title, safe_aliases, type, publication_status)
values
  ('w105-sql-published-comic', 'W105 카탈로그 용의 탑 100%_확인', array['W105 Dragon Tower'], 'webtoon', 'published'),
  ('w105-sql-published-series', 'W105 카탈로그 용의 탑 100xy확인', array['W105 Dragon Tower Animation'], 'anime', 'published'),
  ('w105-sql-draft', 'W105 카탈로그 용의 탑 100%_확인', array['W105 Dragon Tower'], 'webtoon', 'draft');

select pg_temp.require(
  (select array_agg(slug order by slug) from public.search_works('W105 카탈로그 용의'))
    = array['w105-sql-published-comic', 'w105-sql-published-series'],
  'Korean title search must return published works only'
);
select 'ok 1 - partial title and publication status';

select pg_temp.require(
  (select array_agg(slug order by slug) from public.search_works('w105 dragon tow', 'anime'))
    = array['w105-sql-published-series'],
  'Alias search must be case insensitive and respect the work type'
);
select 'ok 2 - safe alias and type filter';

select pg_temp.require(
  (select array_agg(slug order by slug) from public.search_works('100%_확인'))
    = array['w105-sql-published-comic'],
  'Search punctuation must be matched literally'
);
select 'ok 3 - literal search punctuation';

insert into public.works (slug, title, type, publication_status)
select 'w105-sql-page-' || lpad(n::text, 2, '0'), 'W105 cursor fixture', 'manga', 'published'
from generate_series(1, 15) as fixture(n);

select pg_temp.require(
  (select count(*) from public.search_works('W105 cursor fixture')) = 13
    and (select array_agg(slug order by slug) from public.search_works('W105 cursor fixture', 'manga', 'w105-sql-page-12'))
      = array['w105-sql-page-13', 'w105-sql-page-14', 'w105-sql-page-15'],
  'The list must offer a lookahead row and continue after the requested slug'
);
select 'ok 4 - stable cursor and bounded lookahead';

select pg_temp.require(
  not has_function_privilege('anon', 'public.search_works(text,text,text)', 'execute')
    and not has_function_privilege('authenticated', 'public.search_works(text,text,text)', 'execute')
    and has_function_privilege('service_role', 'public.search_works(text,text,text)', 'execute'),
  'Only the server role may call the Data API function'
);
select 'ok 5 - catalogue execution grants';

rollback;
