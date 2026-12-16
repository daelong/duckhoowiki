alter table public.entities add column review_note text;
alter table public.worldlines add column review_note text;
alter table public.entity_facts add column review_note text;
alter table public.relationships add column review_note text;
alter table public.events add column review_note text;
alter table public.worldline_transitions add column review_note text;
alter table public.event_links add column review_note text;
alter table public.event_participants add column review_note text;

create function public.cms_write(p_editor uuid, p_scope uuid, p_operations jsonb, p_dry_run boolean)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  table_order constant text[] := array[
    'works', 'continuities', 'chapters', 'sources', 'entities', 'worldlines',
    'entity_facts', 'relationships', 'events', 'worldline_transitions', 'event_links', 'event_participants'
  ];
  knowledge_fields constant text[] := array['reveal_seq', 'reveal_part', 'source_id', 'canon_status', 'review_note'];
  batch_count integer;
  scope_status public.content_status;
  item jsonb;
  target_table text;
  operation text;
  record_id uuid;
  changes jsonb;
  previous_values jsonb;
  effective_values jsonb;
  allowed_columns text[];
  lookup_condition text;
  insert_columns text;
  update_columns text;
  part jsonb;
  release_order integer;
  old_release_order integer;
  evidence_id uuid;
  evidence_release_order integer;
  dependency_table text;
  has_dependency boolean;
begin
  if not exists (select from public.admin_users where user_id = p_editor and role = 'admin') then
    raise insufficient_privilege using message = 'CMS administrator permission is required';
  end if;
  if jsonb_typeof(p_operations) is distinct from 'array' or p_dry_run is null then
    raise invalid_parameter_value using message = 'Invalid CMS operation batch';
  end if;
  batch_count := jsonb_array_length(p_operations);
  if batch_count not between 1 and 100 then
    raise invalid_parameter_value using message = 'A CMS batch requires 1 to 100 records';
  end if;
  if batch_count > 1 and exists (
    select 1 from jsonb_array_elements(p_operations) as batch(value)
    where value ->> 'action' is distinct from 'create'
  ) then
    raise invalid_parameter_value using message = 'Batch imports only create new drafts';
  end if;
  if batch_count <> (
    select count(distinct (value ->> 'id')::uuid) from jsonb_array_elements(p_operations) as batch(value)
  ) then
    raise unique_violation using message = 'Duplicate or missing CMS record ID';
  end if;

  begin
    -- Serialize writes in the same continuity so scope and evidence checks survive concurrent edits.
    if p_scope is not null then
      select publication_status into scope_status
      from public.continuities where id = p_scope and publication_status in ('draft', 'published')
      for update;
      if not found then
        raise no_data_found using message = 'CMS continuity is unavailable';
      end if;
      if not exists (select from public.admin_users where user_id = p_editor and role = 'admin') then
        raise insufficient_privilege using message = 'CMS administrator permission is required';
      end if;
    end if;

    for item in
      select value from jsonb_array_elements(p_operations) with ordinality as batch(value, item_order)
      order by array_position(table_order, value ->> 'table'), item_order
    loop
      target_table := item ->> 'table';
      operation := item ->> 'action';
      record_id := (item ->> 'id')::uuid;
      changes := coalesce(item -> 'values', '{}'::jsonb);
      if jsonb_typeof(item) is distinct from 'object' or item - array['table', 'action', 'id', 'values'] <> '{}'::jsonb
        or array_position(table_order, target_table) is null
        or operation is null or operation not in ('create', 'update', 'delete')
        or jsonb_typeof(changes) is distinct from 'object'
        or (operation = 'delete' and changes <> '{}'::jsonb)
        or (operation = 'update' and changes = '{}'::jsonb)
      then
        raise invalid_parameter_value using message = 'Invalid CMS operation';
      end if;

      case target_table
        when 'works' then
          allowed_columns := array['slug', 'title', 'creator_credit', 'safe_summary', 'safe_aliases', 'type'];
        when 'continuities' then
          allowed_columns := array['work_id', 'slug', 'safe_label'];
        when 'chapters' then
          allowed_columns := array['sequence', 'label', 'part_key', 'part_episode_no', 'safe_title', 'source_id'];
        when 'sources' then
          allowed_columns := array['kind', 'locator', 'url', 'rights_status', 'safe_label', 'reveal_seq', 'reveal_part'];
        when 'entities' then
          allowed_columns := knowledge_fields || array['kind', 'safe_name'];
        when 'worldlines' then
          allowed_columns := knowledge_fields || array['slug', 'safe_label'];
        when 'entity_facts' then
          allowed_columns := knowledge_fields || array['entity_id', 'kind', 'value', 'worldline_id', 'valid_story_from', 'valid_story_to'];
        when 'relationships' then
          allowed_columns := knowledge_fields || array['from_entity_id', 'to_entity_id', 'relation_type', 'worldline_id', 'story_from', 'story_to', 'note'];
        when 'events' then
          allowed_columns := knowledge_fields || array['worldline_id', 'title', 'summary', 'story_order', 'story_time_label', 'time_precision'];
        when 'worldline_transitions' then
          allowed_columns := knowledge_fields || array['from_line_id', 'to_line_id', 'event_id', 'transition_type'];
        when 'event_links' then
          allowed_columns := knowledge_fields || array['from_event_id', 'to_event_id', 'kind'];
        when 'event_participants' then
          allowed_columns := knowledge_fields || array['event_id', 'entity_id', 'role'];
      end case;
      if exists (select 1 from jsonb_object_keys(changes) as fields(key) where key <> all(allowed_columns)) then
        raise invalid_parameter_value using message = 'A CMS field is not editable';
      end if;

      lookup_condition := 'target.id = $2';
      if target_table in ('works', 'continuities') then
        if p_scope is not null or batch_count <> 1 then
          raise invalid_parameter_value using message = 'Work and continuity changes must be submitted individually';
        end if;
        lookup_condition := lookup_condition || ' and target.publication_status = ''draft''';
        if target_table = 'continuities' and operation = 'update' and changes ? 'work_id' then
          raise invalid_parameter_value using message = 'An existing continuity cannot be moved to another work';
        end if;
      else
        if p_scope is null then
          raise invalid_parameter_value using message = 'A continuity is required for this CMS operation';
        end if;
        lookup_condition := lookup_condition || ' and target.continuity_id = $3';
        if target_table = 'chapters' then
          lookup_condition := lookup_condition || ' and target.sequence > 0';
          if operation = 'create' and coalesce((changes ->> 'sequence')::integer, 0) < 1 then
            raise check_violation using message = 'CMS chapters require a positive sequence';
          elsif operation <> 'create' and scope_status <> 'draft' then
            raise no_data_found using message = 'Only chapters of a draft continuity are editable';
          elsif operation = 'update' and changes ? 'sequence' then
            raise invalid_parameter_value using message = 'An existing chapter sequence cannot be changed';
          end if;
        else
          lookup_condition := lookup_condition || ' and target.status = ''draft''';
        end if;
      end if;

      if operation <> 'create' then
        execute format('select to_jsonb(target) from public.%I as target where %s for update', target_table, lookup_condition)
          into previous_values using null::jsonb, record_id, p_scope;
        if previous_values is null then
          raise no_data_found using message = 'CMS draft record is unavailable';
        end if;
      end if;

      if operation = 'delete' then
        if target_table = 'works' and exists (select from public.continuities where work_id = record_id) then
          raise foreign_key_violation using message = 'Remove the work continuities before deleting the work draft';
        elsif target_table = 'continuities' then
          if exists (select from public.chapters where continuity_id = record_id and sequence > 0) then
            raise foreign_key_violation using message = 'Remove the chapters before deleting the continuity draft';
          end if;
          foreach dependency_table in array table_order[4:12] loop
            execute format('select exists (select from public.%I where continuity_id = $1)', dependency_table)
              into has_dependency using record_id;
            if has_dependency then
              raise foreign_key_violation using message = 'Remove the content before deleting the continuity draft';
            end if;
          end loop;
        end if;
        execute format('delete from public.%I as target where %s', target_table, lookup_condition)
          using null::jsonb, record_id, p_scope;
        continue;
      end if;

      if changes ? 'reveal_part' then
        part := changes -> 'reveal_part';
        changes := changes - 'reveal_part';
        if part <> 'null'::jsonb then
          if jsonb_typeof(part) <> 'object' or part - array['part_key', 'part_episode_no'] <> '{}'::jsonb
            or changes ->> 'reveal_seq' is not null then
            raise invalid_parameter_value using message = 'Provide a part episode or a release sequence';
          end if;
          select sequence into release_order from public.chapters
          where continuity_id = p_scope
            and part_key = part ->> 'part_key' and part_episode_no = (part ->> 'part_episode_no')::integer;
          if not found then
            raise foreign_key_violation using message = 'Part episode is not registered in this continuity';
          end if;
          changes := changes || jsonb_build_object('reveal_seq', release_order);
        end if;
      end if;
      effective_values := coalesce(previous_values, '{}'::jsonb) || changes;
      if target_table not in ('works', 'continuities') then
        release_order := case when target_table = 'chapters' then (effective_values ->> 'sequence')::integer
          else (effective_values ->> 'reveal_seq')::integer end;
        evidence_id := (effective_values ->> 'source_id')::uuid;
        if evidence_id is not null and release_order is not null then
          select reveal_seq into evidence_release_order from public.sources
          where id = evidence_id and continuity_id = p_scope;
          if evidence_release_order > release_order then
            raise check_violation using message = 'A source cannot be revealed after its content';
          end if;
        end if;
        if target_table = 'sources' and operation = 'update' and release_order is not null then
          old_release_order := (previous_values ->> 'reveal_seq')::integer;
          if old_release_order is null or release_order > old_release_order then
            if exists (select from public.chapters where source_id = record_id and sequence < release_order) then
              raise check_violation using message = 'A source cannot be moved after a dependent chapter';
            end if;
            foreach dependency_table in array table_order[5:12] loop
              execute format('select exists (select from public.%I where source_id = $1 and reveal_seq < $2)', dependency_table)
                into has_dependency using record_id, release_order;
              if has_dependency then
                raise check_violation using message = 'A source cannot be moved after its dependent content';
              end if;
            end loop;
          end if;
        end if;
      end if;

      if operation = 'create' then
        changes := changes || jsonb_build_object('id', record_id);
        if p_scope is not null then
          changes := changes || jsonb_build_object('continuity_id', p_scope);
        end if;
        -- Status is never writable here. Table defaults place new records in draft.
        select string_agg(quote_ident(key), ', ' order by key) into insert_columns
        from jsonb_object_keys(changes) as fields(key);
        execute format(
          'insert into public.%1$I (%2$s) select %2$s from jsonb_populate_record(null::public.%1$I, $1)',
          target_table, insert_columns
        ) using changes;
      elsif changes <> '{}'::jsonb then
        select string_agg(format('%1$I = input.%1$I', key), ', ' order by key) into update_columns
        from jsonb_object_keys(changes) as fields(key);
        execute format(
          'update public.%1$I as target set %2$s from jsonb_populate_record(null::public.%1$I, $1) as input where %3$s',
          target_table, update_columns, lookup_condition
        ) using changes, record_id, p_scope;
      end if;
    end loop;

    if p_dry_run then
      raise exception using errcode = 'ZC401', message = 'CMS preview validated';
    end if;
  exception when sqlstate 'ZC401' then
    -- Roll back every write above, including trigger effects, on a successful preview.
    null;
  end;

  return jsonb_build_object('count', batch_count);
end;
$$;

revoke all on function public.cms_write(uuid, uuid, jsonb, boolean) from public, anon, authenticated;
grant execute on function public.cms_write(uuid, uuid, jsonb, boolean) to service_role;
