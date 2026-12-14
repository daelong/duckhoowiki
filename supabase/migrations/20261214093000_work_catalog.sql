create index works_published_slug_idx on public.works (slug) where publication_status = 'published';

create function public.search_works(
  search_query text default '',
  work_type text default null,
  after_slug text default null
)
returns table (
  slug text,
  title text,
  creator_credit text,
  safe_summary text,
  safe_aliases text[],
  type text
)
language sql
stable
security invoker
set search_path = ''
as $$
  with query as (select lower(btrim(search_query)) as term)
  select w.slug, w.title, w.creator_credit, w.safe_summary, w.safe_aliases, w.type
  from public.works as w
  cross join query
  where w.publication_status = 'published'
    and (work_type is null or w.type = work_type)
    and (after_slug is null or w.slug > after_slug)
    and (
      query.term = ''
      or strpos(lower(w.title), query.term) > 0
      or exists (
        select from unnest(w.safe_aliases) as aliases(alias)
        where strpos(lower(aliases.alias), query.term) > 0
      )
    )
  order by w.slug
  limit 13;
$$;

revoke execute on function public.search_works(text, text, text) from public, anon, authenticated;
grant execute on function public.search_works(text, text, text) to service_role;
