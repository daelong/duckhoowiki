import { z } from "zod";

export const cmsTableNames = [
  "works", "continuities", "chapters", "sources", "entities", "worldlines", "entity_facts",
  "relationships", "events", "worldline_transitions", "event_links", "event_participants",
] as const;
export type CmsTable = typeof cmsTableNames[number];
export type CmsRow = { id: string; label: string; editable: boolean; status?: string; values: Record<string, unknown> };

export const cmsTableLabels: Record<CmsTable, string> = {
  works: "작품", continuities: "설정 기준", chapters: "회차", sources: "출처", entities: "개체",
  worldlines: "세계선", entity_facts: "개체 사실", relationships: "관계", events: "사건",
  worldline_transitions: "세계선 전이", event_links: "사건 연결", event_participants: "사건 참여",
};

export const cmsId = z.guid().transform((id) => id.toLowerCase());
const tableSchema = z.enum(cmsTableNames);
const slug = z.string().max(100).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
const label = z.string().trim().min(1).max(300);
const text = z.string().trim().max(5_000);
const integer = z.int().min(-2_147_483_648).max(2_147_483_647);
const sequence = integer.nonnegative();
const locateRelease = {
  reveal_seq: sequence.nullish(),
  reveal_part: z.strictObject({ part_key: slug, part_episode_no: sequence }).nullish(),
};
const evidence = {
  ...locateRelease,
  source_id: cmsId.nullish(),
  canon_status: z.enum(["confirmed", "inference", "theory", "disputed"]).nullish(),
  review_note: text.nullish(),
};

export const cmsValues = {
  works: z.strictObject({
    slug, title: label, type: z.enum(["webtoon", "manga", "anime"]),
    safe_summary: text.optional(), safe_aliases: z.array(label).max(30).optional(), creator_credit: label.nullish(),
  }),
  continuities: z.strictObject({ work_id: cmsId, slug, safe_label: label }),
  chapters: z.strictObject({
    sequence: sequence.min(1), label, part_key: slug.nullish(), part_episode_no: sequence.nullish(),
    safe_title: label.nullish(), source_id: cmsId.nullish(),
  }),
  sources: z.strictObject({
    kind: label, locator: label, safe_label: label, url: z.httpUrl().max(2_048).nullish(),
    rights_status: z.enum(["unknown", "restricted", "original_demo", "link_only", "licensed", "permission", "public_domain"]).optional(),
    ...locateRelease,
  }),
  entities: z.strictObject({
    kind: z.enum(["character", "world", "organization", "location", "race", "ability", "item", "rule"]),
    safe_name: label, ...evidence,
  }),
  worldlines: z.strictObject({ slug, safe_label: label, ...evidence }),
  entity_facts: z.strictObject({
    entity_id: cmsId, kind: label, value: z.json().refine((value) => value !== null),
    valid_story_from: integer.nullish(), valid_story_to: integer.nullish(),
    worldline_id: cmsId.nullish(), ...evidence,
  }),
  relationships: z.strictObject({
    from_entity_id: cmsId, to_entity_id: cmsId,
    relation_type: z.enum(["CONTAINS", "LOCATED_IN", "ALLY_OF", "ENEMY_OF", "SIBLING_OF", "PARENT_OF", "MENTOR_OF", "MEMBER_OF", "USES_ABILITY", "SEEKS", "TESTS", "ACCOMPANIES"]),
    worldline_id: cmsId.nullish(), story_from: integer.nullish(), story_to: integer.nullish(),
    note: text.nullish(), ...evidence,
  }),
  events: z.strictObject({
    title: label, summary: text.nullish(), story_order: integer.nullish(), story_time_label: label.nullish(),
    time_precision: z.enum(["exact", "estimated", "relative", "unknown"]).optional(),
    worldline_id: cmsId.nullish(), ...evidence,
  }),
  worldline_transitions: z.strictObject({
    from_line_id: cmsId, to_line_id: cmsId, event_id: cmsId, transition_type: z.enum(["branch", "travel", "merge", "reset"]),
    ...evidence,
  }),
  event_links: z.strictObject({
    from_event_id: cmsId, to_event_id: cmsId, kind: z.enum(["before", "causes"]), ...evidence,
  }),
  event_participants: z.strictObject({ event_id: cmsId, entity_id: cmsId, role: label, ...evidence }),
} satisfies Record<CmsTable, z.ZodObject>;

const reference = "00000000-0000-0000-0000-000000000000";
export const cmsTemplates: Record<CmsTable, Record<string, unknown>> = {
  works: { slug: "", title: "", type: "webtoon" },
  continuities: { work_id: reference, slug: "original", safe_label: "" },
  chapters: { sequence: 1, label: "", part_key: "part-1", part_episode_no: 1 },
  sources: { kind: "note", safe_label: "", locator: "", rights_status: "unknown", reveal_seq: null },
  entities: { kind: "character", safe_name: "", reveal_seq: null, source_id: null, review_note: null },
  worldlines: { slug: "", safe_label: "", reveal_seq: null, source_id: null },
  entity_facts: { entity_id: reference, kind: "description", value: "", canon_status: null, review_note: null },
  relationships: { from_entity_id: reference, to_entity_id: reference, relation_type: "MEMBER_OF" },
  events: { title: "", time_precision: "unknown", reveal_seq: null, source_id: null },
  worldline_transitions: { from_line_id: reference, to_line_id: reference, event_id: reference, transition_type: "branch" },
  event_links: { from_event_id: reference, to_event_id: reference, kind: "before" },
  event_participants: { event_id: reference, entity_id: reference, role: "" },
};

const valuesObject = z.record(z.string(), z.unknown());
export const cmsEditRequest = z.discriminatedUnion("action", [
  z.strictObject({ table: tableSchema, continuityId: cmsId.optional(), action: z.literal("create"), id: cmsId.optional(), values: valuesObject }),
  z.strictObject({ table: tableSchema, continuityId: cmsId.optional(), action: z.literal("update"), id: cmsId, values: valuesObject }),
  z.strictObject({ table: tableSchema, continuityId: cmsId.optional(), action: z.literal("delete"), id: cmsId }),
]);
export const cmsImportRequest = z.strictObject({
  continuityId: cmsId,
  dryRun: z.boolean(),
  records: z.array(z.strictObject({ table: tableSchema, id: cmsId, values: valuesObject })).min(1).max(100),
});
export function usesContinuity(table: CmsTable) {
  return table !== "works" && table !== "continuities";
}

export const reviewRequest = z.strictObject({
  action: z.enum(["review", "publish", "withdraw", "reopen"]),
  continuityId: cmsId.optional(),
  reason: z.string().trim().min(1).max(500),
  records: z.array(z.strictObject({ table: tableSchema.exclude(["chapters"]), id: cmsId })).min(1).max(100),
}).refine(({ records, continuityId }) =>
  records.every(({ table }) => usesContinuity(table) === Boolean(continuityId))
  && new Set(records.map(({ table, id }) => table + id)).size === records.length,
);

export function parseCmsValues(table: CmsTable, values: Record<string, unknown>, update: boolean) {
  const schema = cmsValues[table];
  if (!update) return schema.safeParse(values);
  if (table === "chapters") return cmsValues.chapters.omit({ sequence: true }).partial().safeParse(values);
  if (table === "continuities") return cmsValues.continuities.omit({ work_id: true }).partial().safeParse(values);
  return schema.partial().safeParse(values);
}
