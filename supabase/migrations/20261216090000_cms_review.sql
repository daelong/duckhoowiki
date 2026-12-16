create table public.cms_revisions (
  id bigint generated always as identity primary key,
  table_name text not null,
  record_id uuid not null,
  action text not null check (action in ('create','update','delete','review','publish','withdraw','reopen')),
  editor_id uuid not null,
  reason text not null,
  before_row jsonb,
  after_row jsonb,
  created_at timestamptz not null default clock_timestamp()
);
create index cms_revisions_record_idx on public.cms_revisions (table_name, record_id, id desc);
alter table public.cms_revisions enable row level security;
revoke all on public.cms_revisions from public, anon, authenticated, service_role;
grant select on public.cms_revisions to service_role;

-- The write RPC validates its allowlist and takes locks before editing. Capture its actual row images.
alter function public.cms_write(uuid, uuid, jsonb, boolean) set schema duckhoo_private;
revoke all on function duckhoo_private.cms_write(uuid, uuid, jsonb, boolean) from service_role;

create function duckhoo_private.record_edit() returns trigger language plpgsql set search_path = ''
as $$
declare
  actor uuid := nullif(current_setting('duckhoo.editor', true), '')::uuid;
begin
  if actor is not null then
    insert into public.cms_revisions(table_name, record_id, action, editor_id, reason, before_row, after_row)
    values (tg_table_name, coalesce(new.id, old.id),
      case tg_op when 'INSERT' then 'create' when 'UPDATE' then 'update' else 'delete' end,
      actor, '초안 편집', to_jsonb(old), to_jsonb(new));
  end if;
  return null;
end;
$$;
revoke all on function duckhoo_private.record_edit() from public;

do $$
declare
  kind text;
begin
  foreach kind in array array['works','continuities','chapters','sources','entities','worldlines',
    'entity_facts','relationships','events','worldline_transitions','event_links','event_participants']
  loop
    execute format('create trigger record_edit after insert or update or delete on public.%I
      for each row execute function duckhoo_private.record_edit()', kind);
  end loop;
end;
$$;

create function public.cms_write(p_editor uuid, p_scope uuid, p_operations jsonb, p_dry_run boolean)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare
  result jsonb;
begin
  perform set_config('duckhoo.editor', case when p_dry_run then '' else p_editor::text end, true);
  result := duckhoo_private.cms_write(p_editor, p_scope, p_operations, p_dry_run);
  perform set_config('duckhoo.editor', '', true);
  return result;
end;
$$;

-- Only published children are relevant. The composite foreign keys already enforce the continuity.
create view duckhoo_private.published_nodes as
  select 'entities' as kind, id, continuity_id, reveal_seq, to_jsonb(e) as fields from public.entities e where status='published'
  union all select 'worldlines', id, continuity_id, reveal_seq, to_jsonb(w) from public.worldlines w where status='published'
  union all select 'events', id, continuity_id, reveal_seq, to_jsonb(e) from public.events e where status='published'
  union all select 'entity_facts', id, continuity_id, reveal_seq, to_jsonb(f) from public.entity_facts f where status='published'
  union all select 'relationships', id, continuity_id, reveal_seq, to_jsonb(r) from public.relationships r where status='published'
  union all select 'event_links', id, continuity_id, reveal_seq, to_jsonb(l) from public.event_links l where status='published'
  union all select 'event_participants', id, continuity_id, reveal_seq, to_jsonb(p) from public.event_participants p where status='published'
  union all select 'worldline_transitions', id, continuity_id, reveal_seq, to_jsonb(t) from public.worldline_transitions t where status='published';

create view duckhoo_private.dependencies as
  select n.kind, n.id, n.continuity_id, n.reveal_seq, n.fields, ref.parent_kind, (n.fields ->> ref.field)::uuid as parent_id
  from duckhoo_private.published_nodes n
  cross join (values
    ('sources','source_id'), ('entities','entity_id'), ('entities','from_entity_id'), ('entities','to_entity_id'),
    ('worldlines','worldline_id'), ('worldlines','from_line_id'), ('worldlines','to_line_id'),
    ('events','event_id'), ('events','from_event_id'), ('events','to_event_id')
  ) as ref(parent_kind, field)
  where n.fields ->> ref.field is not null;

create function public.cms_review(p_editor uuid, p_scope uuid, p_action text, p_records jsonb, p_reason text)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare
  kinds constant text[] := array['works','continuities','sources','entities','worldlines','events',
    'entity_facts','relationships','event_links','event_participants','worldline_transitions'];
  item jsonb;
  kind_name text;
  target uuid;
  state_column text;
  previous jsonb;
  current_row jsonb;
  outcome public.content_status;
begin
  perform 1 from public.admin_users where user_id = p_editor and role = 'admin' for share;
  if not found then raise insufficient_privilege; end if;
  if jsonb_typeof(p_records) is distinct from 'array' or p_reason is null or length(btrim(p_reason)) not between 1 and 500 then
    raise invalid_parameter_value;
  end if;
  if jsonb_array_length(p_records) not between 1 and 100 then raise invalid_parameter_value; end if;
  case p_action
    when 'review' then outcome := 'review';
    when 'publish' then outcome := 'published';
    when 'withdraw' then outcome := 'archived';
    when 'reopen' then outcome := 'draft';
    else raise invalid_parameter_value;
  end case;
  if p_scope is not null then
    perform 1 from public.continuities where id=p_scope and publication_status='published' for update;
    if not found then raise no_data_found; end if;
  end if;
  for item in select value from jsonb_array_elements(p_records)
    order by array_position(kinds, value->>'table'), value->>'id'
  loop
    kind_name := item->>'table';
    if array_position(kinds, kind_name) is null or item - array['id','table'] <> '{}'::jsonb
      or (kind_name in ('works','continuities')) <> (p_scope is null) then
      raise invalid_parameter_value;
    end if;
    target := (item->>'id')::uuid;
    state_column := case when p_scope is null then 'publication_status' else 'status' end;
    execute format('select to_jsonb(r) from public.%I r where id=$1 for update',kind_name) into previous using target;
    if previous is null or (previous->>'continuity_id')::uuid is distinct from p_scope then raise no_data_found; end if;
    if not (case p_action
      when 'review' then previous->>state_column = 'draft'
      when 'publish' then previous->>state_column = 'review'
      when 'withdraw' then previous->>state_column = 'published'
      when 'reopen' then previous->>state_column in ('archived','review')
    end) then raise check_violation using message = 'Invalid review transition'; end if;

    if p_action = 'publish' then
      if kind_name = 'continuities' then
        perform 1 from public.works where id = (previous->>'work_id')::uuid and publication_status='published' for share;
        if not found then raise check_violation; end if;
      elsif kind_name = 'sources' then
        if (previous->>'rights_status' = 'link_only' and previous->>'url' is null)
          or (previous->>'url' is not null and previous->>'url' !~ '^https?://[^[:space:]/]+[^[:space:]]*$') then
          raise check_violation using message = 'Missing or invalid source URL';
        end if;
      elsif p_scope is not null and previous->>'canon_status' is distinct from 'confirmed' then
        raise check_violation using message = 'Only confirmed knowledge may be published';
      end if;
    end if;
    execute format('update public.%I r set %I=$1 where id=$2 returning to_jsonb(r)', kind_name, state_column)
      into current_row using outcome, target;
    insert into public.cms_revisions(table_name,record_id,action,editor_id,reason,before_row,after_row)
      values (kind_name,target,p_action,p_editor,btrim(p_reason),previous,current_row);
  end loop;

  -- Check the final batch together so dependency order in the request is irrelevant.
  if p_action = 'publish' and p_scope is not null and exists (
    select 1 from duckhoo_private.dependencies d
    join jsonb_to_recordset(p_records) r("table" text, id uuid) on (d.kind,d.id)=(r."table",r.id)
    left join duckhoo_private.published_nodes parent
      on parent.continuity_id=p_scope and parent.kind=d.parent_kind and parent.id=d.parent_id
    where d.continuity_id=p_scope and d.parent_kind <> 'sources'
      and (parent.id is null or parent.reveal_seq > d.reveal_seq or parent.fields->>'canon_status' <> 'confirmed'
        or (d.kind='event_links' and parent.fields->>'worldline_id' is not null and not exists (
          select from public.events other where other.id in ((d.fields->>'from_event_id')::uuid,(d.fields->>'to_event_id')::uuid)
            and other.id <> parent.id and other.worldline_id is not distinct from (parent.fields->>'worldline_id')::uuid))
        or (d.kind='worldline_transitions' and parent.kind='events' and parent.fields->>'worldline_id' is not null
          and parent.fields->>'worldline_id' not in (d.fields->>'from_line_id', d.fields->>'to_line_id'))
        or not exists (select from public.sources s where s.id=(parent.fields->>'source_id')::uuid
          and s.status='published' and s.reveal_seq<=parent.reveal_seq))
  ) then raise check_violation using message = 'Unpublished, late or incompatible dependency'; end if;

  if p_action = 'withdraw' and exists (
    select 1 from jsonb_to_recordset(p_records) r("table" text, id uuid)
    where exists (select from duckhoo_private.dependencies d where d.continuity_id=p_scope
        and d.parent_kind=r."table" and d.parent_id=r.id)
      or (r."table"='works' and exists (select from public.continuities c where c.work_id=r.id and c.publication_status='published'))
      or (r."table"='continuities' and exists (select from public.sources s where s.continuity_id=r.id and s.status='published'))
  ) then raise check_violation using message = 'Withdraw dependent records together'; end if;
  return jsonb_build_object('count',jsonb_array_length(p_records));
end;
$$;

revoke all on function public.cms_write(uuid,uuid,jsonb,boolean) from public, anon, authenticated;
revoke all on function public.cms_review(uuid,uuid,text,jsonb,text) from public, anon, authenticated;
grant execute on function public.cms_write(uuid,uuid,jsonb,boolean) to service_role;
grant execute on function public.cms_review(uuid,uuid,text,jsonb,text) to service_role;
notify pgrst, 'reload schema';
