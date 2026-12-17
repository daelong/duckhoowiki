import { z } from "zod";
import {
  eventLocationView, eventView, parseWorldQuery, sourceView, workView, worldResponse,
  type EventLocation, type EventParticipant, type WorldData, type WorldQuery,
} from "./world-contract";
import { buildWorldStructure } from "./world-structure";

const options = z.object({
  order: z.enum(["story", "release"]).default("story"),
  character: z.guid().optional(),
  location: z.guid().optional(),
}).refine(({ character, location }) => !character || !location);

export type TimelineQuery = z.output<typeof options> & { world: WorldQuery };

export function parseTimelineQuery(slug: string, search: URLSearchParams): TimelineQuery | null {
  const world = parseWorldQuery(slug, search);
  if (!world || ["order", "character", "location"].some((key) => search.getAll(key).length > 1)) return null;
  const result = options.safeParse(Object.fromEntries(search));
  return result.success ? { world, ...result.data } : null;
}

const item = z.object({ id: z.guid(), name: z.string() });
const evidence = z.object({ revealSequence: z.int().nonnegative(), source: sourceView });
const place = item.extend({
  role: eventLocationView.shape.role, evidence,
  floor: item.extend({ number: z.int().positive().nullable() }).nullable(),
});
const timelineResponse = z.object({
  work: workView.pick({ slug: true, title: true }), scope: worldResponse.shape.scope,
  order: options.shape.order, demo: z.boolean(), locationsAvailable: z.boolean(),
  characters: z.array(item), location: item.nullable(),
  events: z.array(eventView.pick({
    id: true, title: true, summary: true, story_order: true, story_time_label: true, time_precision: true,
  }).extend({
    evidence, participants: z.array(item.extend({ evidence })), places: z.array(place),
  })),
});
export type Timeline = z.output<typeof timelineResponse>;

export function buildTimeline(
  world: WorldData, participants: EventParticipant[], locations: EventLocation[] | null, query: TimelineQuery,
): Timeline | null {
  const limit = world.scope.upTo === "all" ? Infinity : world.scope.upTo;
  const sources = new Map(world.sources.map((source) => [source.id, source]));
  function proof(row: { source_id: string; reveal_seq: number }) {
    const source = sources.get(row.source_id);
    return source && source.reveal_seq <= row.reveal_seq && row.reveal_seq <= limit
      ? { revealSequence: row.reveal_seq, source } : null;
  }

  const characters = world.entities.flatMap((entity) =>
    entity.kind === "character" && proof(entity) ? [{ id: entity.id, name: entity.safe_name }] : [],
  );
  const people = new Map(characters.map((person) => [person.id, person]));
  if (query.character && !people.has(query.character)) return null;

  const { nodes } = buildWorldStructure(world);
  const spaces = new Map(nodes.filter((node) => node.kind === "location").map((node) => [node.id, node]));
  const selected = query.location ? spaces.get(query.location) : null;
  if (query.location && !selected) return null;

  // A place can only inherit a floor from an unambiguous, visible containment path.
  const parents = new Map<string, string[]>();
  for (const space of spaces.values()) {
    for (const id of space.childIds) parents.set(id, [...(parents.get(id) ?? []), space.id]);
  }
  function floorOf(id: string) {
    let node = spaces.get(id);
    while (node && !node.isFloor) {
      const ids = parents.get(node.id);
      node = ids?.length === 1 ? spaces.get(ids[0]) : undefined;
    }
    return node ? { id: node.id, name: node.name, number: node.floorNumber } : null;
  }

  const byId = new Map<string, Timeline["events"][number]>();
  for (const event of world.events) {
    const evidence = proof(event);
    if (evidence) byId.set(event.id, { ...event, evidence, participants: [], places: [] });
  }
  for (const row of participants) {
    const person = people.get(row.entity_id);
    const evidence = proof(row);
    if (person && evidence) byId.get(row.event_id)?.participants.push({ ...person, evidence });
  }
  for (const row of locations ?? []) {
    const space = spaces.get(row.location_id);
    const evidence = proof(row);
    if (space && evidence) byId.get(row.event_id)?.places.push({
      id: space.id, name: space.name, role: row.role, floor: floorOf(space.id), evidence,
    });
  }

  const events = [...byId.values()].filter((event) => {
    if (query.character) return event.places.length > 0 && event.participants.some((p) => p.id === query.character);
    if (selected) return event.places.some((p) => p.id === selected.id || p.floor?.id === selected.id);
    return true;
  });
  events.sort((a, b) =>
    (query.order === "story" ? (a.story_order ?? Infinity) - (b.story_order ?? Infinity) : 0)
    || a.evidence.revealSequence - b.evidence.revealSequence || a.id.localeCompare(b.id),
  );
  return timelineResponse.parse({
    work: world.work, scope: world.scope, order: query.order, characters, location: selected ?? null,
    demo: world.work.safe_summary.startsWith("[로컬 테스트]") && world.scope.continuity !== "original-kr",
    locationsAvailable: locations !== null, events,
  });
}
