-- Including the kind in the foreign key also prevents retyping a linked place.
create unique index entities_continuity_kind_id_uidx on public.entities (continuity_id, kind, id);

create table public.event_locations (
  id uuid primary key default gen_random_uuid(),
  continuity_id uuid not null references public.continuities (id) on delete cascade,
  event_id uuid not null,
  location_id uuid not null,
  entity_kind text generated always as ('location'::text) stored,
  role text not null check (role in ('location', 'origin', 'destination')),
  reveal_seq integer,
  source_id uuid,
  status public.content_status not null default 'draft',
  canon_status public.canon_status,
  foreign key (continuity_id, event_id) references public.events (continuity_id, id),
  foreign key (continuity_id, entity_kind, location_id) references public.entities (continuity_id, kind, id),
  foreign key (continuity_id, reveal_seq) references public.chapters (continuity_id, sequence),
  foreign key (continuity_id, source_id) references public.sources (continuity_id, id),
  unique (continuity_id, event_id, location_id, role, source_id),
  check (status <> 'published' or (source_id is not null and reveal_seq is not null and canon_status is not null))
);

create index event_locations_scope_idx on public.event_locations (continuity_id, status, reveal_seq);
create index event_locations_location_idx on public.event_locations (continuity_id, location_id, status, reveal_seq);

create trigger check_published_source before insert or update of status, continuity_id, source_id, reveal_seq
  on public.event_locations for each row execute function duckhoo_private.check_published_source();

alter table public.event_locations enable row level security;
revoke all on public.event_locations from public, anon, authenticated, service_role;
grant select on public.event_locations to service_role;
notify pgrst, 'reload schema';
