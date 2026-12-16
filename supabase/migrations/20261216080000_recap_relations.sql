-- These actions do not imply allegiance, kinship or mentorship.
alter table public.relationships drop constraint relationships_relation_type_check;
alter table public.relationships add constraint relationships_relation_type_check check (relation_type in (
  'CONTAINS', 'LOCATED_IN', 'ALLY_OF', 'ENEMY_OF', 'SIBLING_OF', 'PARENT_OF', 'MENTOR_OF', 'MEMBER_OF',
  'USES_ABILITY', 'SEEKS', 'TESTS', 'ACCOMPANIES'
));
