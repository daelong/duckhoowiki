import "server-only";

import { z } from "zod";
import {
  entityView, eventLocationView, eventParticipantView, eventView, factRow, factView, relationshipView, sourceView, worldlineView, worldResponse,
  type WorldQuery,
} from "@/lib/world-contract";
import { getPublishedWork } from "./catalog";
import { MissingTableError, readRows } from "./postgrest";

const idRow = z.object({ id: z.guid() });
const chapterRow = z.object({ sequence: z.int() });
const evidenceFields = "id,reveal_seq,source_id";
const factOwnerKinds = {
  location_kind: "location",
  floor_number: "location",
  organization_kind: "organization",
  rule_kind: "rule",
  position: "character",
};

export async function resolveWorldScope(query: WorldQuery) {
  const work = await getPublishedWork(query.work);
  if (!work) return { kind: "missing" } as const;

  const [continuity] = await readRows("continuities", idRow, {
    select: "id", work_id: `eq.${work.id}`, slug: `eq.${query.continuity}`, publication_status: "eq.published",
  });
  if (!continuity) return { kind: "missing" } as const;

  const continuityFilter = { continuity_id: `eq.${continuity.id}` };
  if (typeof query.upTo === "number" && query.upTo > 0) {
    const [chapter] = await readRows("chapters", chapterRow, {
      ...continuityFilter, select: "sequence", sequence: `eq.${query.upTo}`,
    });
    if (!chapter) return { kind: "invalid" } as const;
  }

  const published = {
    ...continuityFilter,
    status: "eq.published",
    reveal_seq: query.upTo === "all" ? "not.is.null" : `lte.${query.upTo}`,
    order: "reveal_seq.asc,id.asc",
  };
  const confirmed = { ...published, canon_status: "eq.confirmed" };
  const [sources, worldlines] = await Promise.all([
    readRows("sources", sourceView, { ...published, select: "id,reveal_seq,safe_label,locator,url" }),
    readRows("worldlines", worldlineView, { ...confirmed, select: `${evidenceFields},slug,safe_label` }),
  ]);

  const sourceSequences = new Map(sources.map(({ id, reveal_seq }) => [id, reveal_seq]));
  const hasEvidence = (row: { source_id: string; reveal_seq: number }) =>
    (sourceSequences.get(row.source_id) ?? Infinity) <= row.reveal_seq;
  const visibleLines = worldlines.filter(hasEvidence);
  const currentLine = visibleLines.find((line) => line.slug === (query.line ?? "main"));
  if (query.line && !currentLine) return { kind: "missing" } as const;

  return { kind: "ok", work, confirmed, sources, hasEvidence, visibleLines, currentLine } as const;
}

export async function getWorld(query: WorldQuery, { includeEventParticipants = false, timeline = false } = {}) {
  const scope = await resolveWorldScope(query);
  if (scope.kind !== "ok") return scope;
  const { work, confirmed, sources, hasEvidence, visibleLines, currentLine } = scope;
  const lineFilter: Record<string, string> = currentLine
    ? { or: `(worldline_id.is.null,worldline_id.eq.${currentLine.id})` }
    : { worldline_id: "is.null" };
  const [entities, facts, relationships, events, participants, locations] = await Promise.all([
    readRows("entities", entityView, { ...confirmed, select: `${evidenceFields},kind,safe_name` }),
    readRows("entity_facts", factRow, {
      ...confirmed, ...lineFilter, select: `${evidenceFields},entity_id,kind,value,worldline_id`,
      kind: `in.(alias,description,${Object.keys(factOwnerKinds).join(",")})`,
    }),
    readRows("relationships", relationshipView, {
      ...confirmed, ...lineFilter, select: `${evidenceFields},from_entity_id,to_entity_id,relation_type,worldline_id`,
    }),
    readRows("events", eventView, {
      ...confirmed, ...lineFilter, select: `${evidenceFields},title,summary,story_order,time_precision,worldline_id${timeline ? ",story_time_label" : ""}`,
    }),
    includeEventParticipants || timeline ? readRows("event_participants", eventParticipantView, {
      ...confirmed, select: `${evidenceFields},event_id,entity_id`,
    }) : [],
    timeline ? readRows("event_locations", eventLocationView, {
      ...confirmed, select: `${evidenceFields},event_id,location_id,role`,
    }).catch((error) => {
      // The shared development DB may still be on the pre-timeline schema.
      if (error instanceof MissingTableError) return null;
      throw error;
    }) : [],
  ]);

  const visibleEntities = entities.filter(hasEvidence);
  const entityKinds = new Map(visibleEntities.map(({ id, kind }) => [id, kind]));
  const scopedFacts = facts.flatMap((row) => {
    const entityKind = entityKinds.get(row.entity_id);
    if (!entityKind || !hasEvidence(row)) return [];
    if (row.kind === "alias" || row.kind === "description") return [row];
    if (entityKind !== factOwnerKinds[row.kind]) return [];
    const checked = factView.safeParse(row);
    return checked.success ? [checked.data] : [];
  });
  // The ordered facts leave the latest visible classification for each location.
  const locationKinds = new Map(scopedFacts.flatMap((row) =>
    row.kind === "location_kind" ? [[row.entity_id, row.value] as const] : [],
  ));
  const visibleFacts = scopedFacts.filter((row) => row.kind !== "floor_number" || locationKinds.get(row.entity_id) === "floor");
  const visibleRelationships = relationships.filter((row) =>
    entityKinds.has(row.from_entity_id) && entityKinds.has(row.to_entity_id) && hasEvidence(row),
  );
  const visibleEvents = events.filter(hasEvidence);
  const eventIds = new Set(visibleEvents.map(({ id }) => id));
  const visibleParticipants = participants.filter((row) =>
    eventIds.has(row.event_id) && entityKinds.has(row.entity_id) && hasEvidence(row),
  );
  const visibleLocations = locations?.filter((row) =>
    eventIds.has(row.event_id) && entityKinds.get(row.location_id) === "location" && hasEvidence(row),
  ) ?? null;
  const sourceIds = new Set(
    [...visibleLines, ...visibleEntities, ...visibleFacts, ...visibleRelationships, ...visibleEvents, ...visibleParticipants, ...(visibleLocations ?? [])]
      .map((row) => row.source_id),
  );

  return {
    kind: "ok",
    participants: visibleParticipants,
    locations: visibleLocations,
    data: worldResponse.parse({
      work,
      scope: { continuity: query.continuity, upTo: query.upTo, line: currentLine?.slug ?? null },
      worldlines: visibleLines,
      entities: visibleEntities,
      facts: visibleFacts,
      relationships: visibleRelationships,
      events: visibleEvents,
      sources: sources.filter(({ id }) => sourceIds.has(id)),
    }),
  } as const;
}
