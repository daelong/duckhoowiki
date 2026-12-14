import type { WorldData } from "./world-contract";

type SpatialNode = {
  kind: "world" | "location";
  name: string;
  descriptions: Set<string>;
  aliases: Set<string>;
  sourceIds: Set<string>;
  childIds: Set<string>;
  locationKind?: { value: string; source_id: string };
  floorNumber?: { value: number; source_id: string };
};

function inRevealOrder(left: { id: string; reveal_seq: number }, right: typeof left) {
  return left.reveal_seq - right.reveal_seq || left.id.localeCompare(right.id);
}

function hasPath(nodes: Map<string, SpatialNode>, from: string, to: string) {
  const pending = [from];
  const visited = new Set<string>();

  while (pending.length) {
    const id = pending.pop()!;
    if (id === to) return true;
    if (visited.has(id)) continue;
    visited.add(id);
    for (const childId of nodes.get(id)?.childIds ?? []) pending.push(childId);
  }

  return false;
}

export function supportsTowerExplorer(workSlug: string, continuity: string) {
  return workSlug === "tower-of-god" && continuity === "original";
}

export function buildWorldStructure(world: WorldData) {
  const sourceSequences = new Map(world.sources.map(({ id, reveal_seq }) => [id, reveal_seq]));
  const upTo = world.scope.upTo === "all" ? Infinity : world.scope.upTo;
  const hasEvidence = ({ source_id, reveal_seq }: { source_id: string; reveal_seq: number }) =>
    reveal_seq <= upTo && (sourceSequences.get(source_id) ?? Infinity) <= reveal_seq;

  const spatialNodes = new Map<string, SpatialNode>();
  for (const entity of world.entities) {
    if ((entity.kind !== "world" && entity.kind !== "location") || !hasEvidence(entity)) continue;
    spatialNodes.set(entity.id, {
      kind: entity.kind,
      name: entity.safe_name,
      descriptions: new Set(),
      aliases: new Set(),
      sourceIds: new Set([entity.source_id]),
      childIds: new Set(),
    });
  }

  for (const fact of [...world.facts].sort(inRevealOrder)) {
    const node = spatialNodes.get(fact.entity_id);
    if (!node || !hasEvidence(fact)) continue;

    if (fact.kind === "alias" || fact.kind === "description") {
      (fact.kind === "alias" ? node.aliases : node.descriptions).add(fact.value);
      node.sourceIds.add(fact.source_id);
    } else if (node.kind === "location" && fact.kind === "location_kind") {
      node.locationKind = fact;
    } else if (node.kind === "location" && fact.kind === "floor_number") {
      node.floorNumber = fact;
    }
  }

  const children = new Set<string>();
  let hasCycle = false;
  for (const edge of [...world.relationships].sort(inRevealOrder)) {
    if ((edge.relation_type !== "CONTAINS" && edge.relation_type !== "LOCATED_IN") || !hasEvidence(edge)) continue;
    const [parentId, childId] = edge.relation_type === "CONTAINS"
      ? [edge.from_entity_id, edge.to_entity_id]
      : [edge.to_entity_id, edge.from_entity_id];
    const parent = spatialNodes.get(parentId);
    const child = spatialNodes.get(childId);
    if (!parent || !child) continue;

    if (!parent.childIds.has(childId)) {
      if (hasPath(spatialNodes, childId, parentId)) {
        hasCycle = true;
        continue;
      }
      parent.childIds.add(childId);
      children.add(childId);
    }
    parent.sourceIds.add(edge.source_id);
    child.sourceIds.add(edge.source_id);
  }

  const nodes = Array.from(spatialNodes, ([id, node]) => {
    const floorKind = node.locationKind?.value === "floor" ? node.locationKind : undefined;
    const floorNumber = floorKind ? node.floorNumber : undefined;
    if (floorKind) node.sourceIds.add(floorKind.source_id);
    if (floorNumber) node.sourceIds.add(floorNumber.source_id);
    return {
      id,
      name: node.name,
      kind: node.kind,
      isFloor: floorKind !== undefined,
      floorNumber: floorNumber?.value ?? null,
      descriptions: [...node.descriptions],
      aliases: [...node.aliases],
      sourceIds: [...node.sourceIds],
      childIds: [...node.childIds],
    };
  });

  const usedSources = new Set(nodes.flatMap(({ sourceIds }) => sourceIds));
  return {
    nodes,
    rootIds: nodes.filter(({ id }) => !children.has(id)).map(({ id }) => id),
    floorIds: nodes.filter(({ isFloor }) => isFloor).sort((left, right) =>
      (left.floorNumber ?? Infinity) - (right.floorNumber ?? Infinity)
      || left.name.localeCompare(right.name, "ko") || left.id.localeCompare(right.id),
    ).map(({ id }) => id),
    sources: world.sources.filter(({ id }) => usedSources.has(id)),
    hasCycle,
  };
}
