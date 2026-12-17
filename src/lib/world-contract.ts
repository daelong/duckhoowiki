import { z } from "zod";

const slug = z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
const sequence = z.int().min(0).max(2_147_483_647);
const releaseScope = z.union([z.literal("all"), sequence]);
const worldQuery = z.object({
  work: slug,
  continuity: slug.default("original"),
  line: slug.optional(),
  upTo: z.union([
    z.literal("all"),
    z.string().regex(/^(0|[1-9][0-9]*)$/).transform(Number).pipe(sequence),
  ]).optional().transform((value) => value ?? 0),
});

export type WorldQuery = z.output<typeof worldQuery>;

export function parseWorldQuery(work: string, search: URLSearchParams): WorldQuery | null {
  if (["continuity", "line", "upTo"].some((key) => search.getAll(key).length > 1)) return null;

  const parsed = worldQuery.safeParse({
    work,
    continuity: search.get("continuity") ?? undefined,
    line: search.get("line") ?? undefined,
    upTo: search.get("upTo") ?? undefined,
  });
  return parsed.success ? parsed.data : null;
}

const evidence = z.object({ id: z.guid(), reveal_seq: sequence, source_id: z.guid() });
const worldlineId = z.guid().nullable();
export const workView = z.object({ slug, title: z.string(), safe_summary: z.string() });
export const sourceView = z.object({
  id: z.guid(), reveal_seq: sequence, safe_label: z.string(), locator: z.string(), url: z.httpUrl().nullable(),
});
export const worldlineView = evidence.extend({ slug, safe_label: z.string() });
export const entityView = evidence.extend({ kind: z.string(), safe_name: z.string() });
const entityFact = evidence.extend({
  entity_id: z.guid(), worldline_id: worldlineId,
});
const textFact = entityFact.extend({ kind: z.enum(["alias", "description"]), value: z.string() });
export const factRow = z.union([
  textFact,
  entityFact.extend({
    kind: z.enum(["location_kind", "floor_number", "organization_kind", "rule_kind", "position"]),
    value: z.unknown(),
  }),
]);
export const factView = z.discriminatedUnion("kind", [
  textFact,
  entityFact.extend({ kind: z.literal("location_kind"), value: z.string() }),
  entityFact.extend({ kind: z.literal("floor_number"), value: z.int().positive() }),
  entityFact.extend({ kind: z.literal("organization_kind"), value: z.enum(["faction", "family"]) }),
  entityFact.extend({ kind: z.literal("rule_kind"), value: z.enum(["shinsu", "position"]) }),
  entityFact.extend({ kind: z.literal("position"), value: z.string().trim().min(1) }),
]);
export const relationshipView = evidence.extend({
  from_entity_id: z.guid(), to_entity_id: z.guid(), relation_type: z.string(), worldline_id: worldlineId,
});
export const eventView = evidence.extend({
  title: z.string(), summary: z.string().nullable(), story_order: z.int().nullable(),
  story_time_label: z.string().nullish(),
  time_precision: z.enum(["exact", "estimated", "relative", "unknown"]), worldline_id: worldlineId,
});
export const eventParticipantView = evidence.extend({ event_id: z.guid(), entity_id: z.guid() });
export type EventParticipant = z.output<typeof eventParticipantView>;
export const eventLocationView = evidence.extend({
  event_id: z.guid(), location_id: z.guid(), role: z.enum(["location", "origin", "destination"]),
});
export type EventLocation = z.output<typeof eventLocationView>;

export const worldResponse = z.object({
  work: workView,
  scope: z.object({ continuity: slug, upTo: releaseScope, line: slug.nullable() }),
  worldlines: z.array(worldlineView),
  entities: z.array(entityView),
  facts: z.array(factView),
  relationships: z.array(relationshipView),
  events: z.array(eventView),
  sources: z.array(sourceView),
});

export type WorldData = z.output<typeof worldResponse>;
