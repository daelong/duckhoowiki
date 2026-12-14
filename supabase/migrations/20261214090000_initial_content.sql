create type public.content_status as enum ('draft', 'review', 'published', 'archived');
create type public.canon_status as enum ('confirmed', 'inference', 'theory', 'disputed');

create schema duckhoo_private;
revoke all on schema duckhoo_private from public;

create table public.works (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  title text not null check (btrim(title) <> ''),
  creator_credit text,
  safe_summary text not null default '',
  safe_aliases text[] not null default '{}',
  type text not null check (type in ('webtoon', 'manga', 'anime')),
  publication_status public.content_status not null default 'draft'
);

create table public.continuities (
  id uuid primary key default gen_random_uuid(),
  work_id uuid not null references public.works (id) on delete cascade,
  slug text not null check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  safe_label text not null check (btrim(safe_label) <> ''),
  publication_status public.content_status not null default 'draft',
  unique (work_id, slug)
);

create table public.chapters (
  id uuid primary key default gen_random_uuid(),
  continuity_id uuid not null references public.continuities (id) on delete cascade,
  sequence integer not null check (sequence >= 0),
  label text not null check (btrim(label) <> ''),
  part_key text check (part_key ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  part_episode_no integer,
  safe_title text,
  source_id uuid,
  unique (continuity_id, sequence),
  unique (continuity_id, part_key, part_episode_no),
  check (part_episode_no is null or (part_key is not null and part_episode_no >= 0)),
  check (sequence > 0 or (
    part_key is null and part_episode_no is null and safe_title is null and source_id is null
  ))
);

create table public.sources (
  id uuid primary key default gen_random_uuid(),
  continuity_id uuid not null references public.continuities (id) on delete cascade,
  kind text not null check (btrim(kind) <> ''),
  locator text not null check (btrim(locator) <> ''),
  url text,
  rights_status text not null default 'unknown' check (
    rights_status in ('unknown', 'restricted', 'original_demo', 'link_only', 'licensed', 'permission', 'public_domain')
  ),
  safe_label text not null check (btrim(safe_label) <> ''),
  reveal_seq integer,
  status public.content_status not null default 'draft',
  unique (continuity_id, id),
  foreign key (continuity_id, reveal_seq) references public.chapters (continuity_id, sequence),
  check (status <> 'published' or (reveal_seq is not null and rights_status not in ('unknown', 'restricted')))
);

alter table public.chapters add foreign key (continuity_id, source_id) references public.sources (continuity_id, id);

create function duckhoo_private.create_intro_chapter()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  insert into public.chapters (continuity_id, sequence, label) values (new.id, 0, '스포일러 없는 개요');
  return new;
end;
$$;

create trigger create_intro_chapter
after insert on public.continuities
for each row execute function duckhoo_private.create_intro_chapter();

create table public.entities (
  id uuid primary key default gen_random_uuid(),
  continuity_id uuid not null references public.continuities (id) on delete cascade,
  kind text not null check (kind in ('character', 'world', 'organization', 'location', 'race', 'ability', 'item', 'rule')),
  safe_name text not null check (btrim(safe_name) <> ''),
  reveal_seq integer,
  source_id uuid,
  status public.content_status not null default 'draft',
  canon_status public.canon_status,
  unique (continuity_id, id),
  foreign key (continuity_id, reveal_seq) references public.chapters (continuity_id, sequence),
  foreign key (continuity_id, source_id) references public.sources (continuity_id, id),
  check (status <> 'published' or (source_id is not null and reveal_seq is not null and canon_status is not null))
);

create table public.worldlines (
  id uuid primary key default gen_random_uuid(),
  continuity_id uuid not null references public.continuities (id) on delete cascade,
  slug text not null check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  safe_label text not null check (btrim(safe_label) <> ''),
  reveal_seq integer,
  source_id uuid,
  status public.content_status not null default 'draft',
  canon_status public.canon_status,
  unique (continuity_id, id),
  unique (continuity_id, slug),
  foreign key (continuity_id, reveal_seq) references public.chapters (continuity_id, sequence),
  foreign key (continuity_id, source_id) references public.sources (continuity_id, id),
  check (status <> 'published' or (source_id is not null and reveal_seq is not null and canon_status is not null))
);

create table public.entity_facts (
  id uuid primary key default gen_random_uuid(),
  continuity_id uuid not null references public.continuities (id) on delete cascade,
  entity_id uuid not null,
  kind text not null check (btrim(kind) <> ''),
  value jsonb not null check (value <> 'null'::jsonb),
  worldline_id uuid,
  valid_story_from integer,
  valid_story_to integer,
  reveal_seq integer,
  source_id uuid,
  status public.content_status not null default 'draft',
  canon_status public.canon_status,
  foreign key (continuity_id, entity_id) references public.entities (continuity_id, id),
  foreign key (continuity_id, worldline_id) references public.worldlines (continuity_id, id),
  foreign key (continuity_id, reveal_seq) references public.chapters (continuity_id, sequence),
  foreign key (continuity_id, source_id) references public.sources (continuity_id, id),
  check (valid_story_from <= valid_story_to),
  check (status <> 'published' or (source_id is not null and reveal_seq is not null and canon_status is not null))
);

create table public.relationships (
  id uuid primary key default gen_random_uuid(),
  continuity_id uuid not null references public.continuities (id) on delete cascade,
  from_entity_id uuid not null,
  to_entity_id uuid not null,
  relation_type text not null check (relation_type in (
    'CONTAINS', 'LOCATED_IN', 'ALLY_OF', 'ENEMY_OF', 'SIBLING_OF', 'PARENT_OF', 'MENTOR_OF', 'MEMBER_OF', 'USES_ABILITY'
  )),
  worldline_id uuid,
  story_from integer,
  story_to integer,
  note text,
  reveal_seq integer,
  source_id uuid,
  status public.content_status not null default 'draft',
  canon_status public.canon_status,
  foreign key (continuity_id, from_entity_id) references public.entities (continuity_id, id),
  foreign key (continuity_id, to_entity_id) references public.entities (continuity_id, id),
  foreign key (continuity_id, worldline_id) references public.worldlines (continuity_id, id),
  foreign key (continuity_id, reveal_seq) references public.chapters (continuity_id, sequence),
  foreign key (continuity_id, source_id) references public.sources (continuity_id, id),
  check (from_entity_id <> to_entity_id),
  check (story_from <= story_to),
  check (status <> 'published' or (source_id is not null and reveal_seq is not null and canon_status is not null))
);

create table public.events (
  id uuid primary key default gen_random_uuid(),
  continuity_id uuid not null references public.continuities (id) on delete cascade,
  worldline_id uuid,
  title text not null check (btrim(title) <> ''),
  summary text,
  story_order integer,
  story_time_label text,
  time_precision text not null default 'unknown' check (time_precision in ('exact', 'estimated', 'relative', 'unknown')),
  reveal_seq integer,
  source_id uuid,
  status public.content_status not null default 'draft',
  canon_status public.canon_status,
  unique (continuity_id, id),
  foreign key (continuity_id, worldline_id) references public.worldlines (continuity_id, id),
  foreign key (continuity_id, reveal_seq) references public.chapters (continuity_id, sequence),
  foreign key (continuity_id, source_id) references public.sources (continuity_id, id),
  check (status <> 'published' or (source_id is not null and reveal_seq is not null and canon_status is not null))
);

create table public.worldline_transitions (
  id uuid primary key default gen_random_uuid(),
  continuity_id uuid not null references public.continuities (id) on delete cascade,
  from_line_id uuid not null,
  to_line_id uuid not null,
  event_id uuid not null,
  transition_type text not null check (transition_type in ('branch', 'travel', 'merge', 'reset')),
  reveal_seq integer,
  source_id uuid,
  status public.content_status not null default 'draft',
  canon_status public.canon_status,
  foreign key (continuity_id, from_line_id) references public.worldlines (continuity_id, id),
  foreign key (continuity_id, to_line_id) references public.worldlines (continuity_id, id),
  foreign key (continuity_id, event_id) references public.events (continuity_id, id),
  foreign key (continuity_id, reveal_seq) references public.chapters (continuity_id, sequence),
  foreign key (continuity_id, source_id) references public.sources (continuity_id, id),
  check (status <> 'published' or (source_id is not null and reveal_seq is not null and canon_status is not null))
);

create table public.event_links (
  id uuid primary key default gen_random_uuid(),
  continuity_id uuid not null references public.continuities (id) on delete cascade,
  from_event_id uuid not null,
  to_event_id uuid not null,
  kind text not null check (kind in ('before', 'causes')),
  reveal_seq integer,
  source_id uuid,
  status public.content_status not null default 'draft',
  canon_status public.canon_status,
  foreign key (continuity_id, from_event_id) references public.events (continuity_id, id),
  foreign key (continuity_id, to_event_id) references public.events (continuity_id, id),
  foreign key (continuity_id, reveal_seq) references public.chapters (continuity_id, sequence),
  foreign key (continuity_id, source_id) references public.sources (continuity_id, id),
  check (from_event_id <> to_event_id),
  check (status <> 'published' or (source_id is not null and reveal_seq is not null and canon_status is not null))
);

create table public.event_participants (
  id uuid primary key default gen_random_uuid(),
  continuity_id uuid not null references public.continuities (id) on delete cascade,
  event_id uuid not null,
  entity_id uuid not null,
  role text not null check (btrim(role) <> ''),
  reveal_seq integer,
  source_id uuid,
  status public.content_status not null default 'draft',
  canon_status public.canon_status,
  foreign key (continuity_id, event_id) references public.events (continuity_id, id),
  foreign key (continuity_id, entity_id) references public.entities (continuity_id, id),
  foreign key (continuity_id, reveal_seq) references public.chapters (continuity_id, sequence),
  foreign key (continuity_id, source_id) references public.sources (continuity_id, id),
  check (status <> 'published' or (source_id is not null and reveal_seq is not null and canon_status is not null))
);

create index sources_scope_idx on public.sources (continuity_id, status, reveal_seq);
create index entities_scope_idx on public.entities (continuity_id, status, reveal_seq);
create index entity_facts_scope_idx on public.entity_facts (continuity_id, entity_id, status, reveal_seq);
create index relationships_from_scope_idx on public.relationships (continuity_id, from_entity_id, status, reveal_seq);
create index relationships_to_scope_idx on public.relationships (continuity_id, to_entity_id, status, reveal_seq);
create unique index relationships_symmetric_evidence_uidx on public.relationships (
  continuity_id, relation_type, least(from_entity_id, to_entity_id), greatest(from_entity_id, to_entity_id),
  worldline_id, story_from, story_to, source_id
) nulls not distinct where relation_type in ('ALLY_OF', 'ENEMY_OF', 'SIBLING_OF') and source_id is not null;
create index worldlines_scope_idx on public.worldlines (continuity_id, status, reveal_seq);
create index events_scope_idx on public.events (continuity_id, status, reveal_seq);
create index events_story_order_idx on public.events (continuity_id, worldline_id, story_order);
create index worldline_transitions_scope_idx on public.worldline_transitions (continuity_id, status, reveal_seq);
create index event_links_scope_idx on public.event_links (continuity_id, from_event_id, status, reveal_seq);
create index event_participants_event_idx on public.event_participants (continuity_id, event_id, status, reveal_seq);
create index event_participants_entity_idx on public.event_participants (continuity_id, entity_id, status, reveal_seq);

-- Source withdrawal and dependent rows are rechecked by the server on reads.
create function duckhoo_private.check_published_source()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  linked_source_status public.content_status;
  linked_source_sequence integer;
begin
  if new.status = 'published' and new.source_id is not null and new.reveal_seq is not null then
    select status, reveal_seq into linked_source_status, linked_source_sequence
    from public.sources
    where continuity_id = new.continuity_id and id = new.source_id
    for share;

    -- A missing source is handled by the composite foreign key.
    if found and (linked_source_status <> 'published' or linked_source_sequence > new.reveal_seq) then
      raise check_violation using message = 'Published content requires a source available by its reveal sequence';
    end if;
  end if;
  return new;
end;
$$;

revoke all on function duckhoo_private.create_intro_chapter() from public;
revoke all on function duckhoo_private.check_published_source() from public;

do $$
declare
  table_name text;
begin
  foreach table_name in array array[
    'works', 'continuities', 'chapters', 'sources', 'entities', 'worldlines',
    'entity_facts', 'relationships', 'events', 'worldline_transitions', 'event_links', 'event_participants'
  ] loop
    execute format('alter table public.%I enable row level security', table_name);
    execute format('revoke all on table public.%I from public, anon, authenticated', table_name);
    execute format('grant select, insert, update, delete on table public.%I to service_role', table_name);
  end loop;

  foreach table_name in array array[
    'entities', 'worldlines', 'entity_facts', 'relationships', 'events', 'worldline_transitions', 'event_links', 'event_participants'
  ] loop
    execute format(
      'create trigger check_published_source before insert or update of status, continuity_id, source_id, reveal_seq
       on public.%I for each row execute function duckhoo_private.check_published_source()', table_name
    );
  end loop;
end;
$$;
