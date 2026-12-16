import "server-only";

import { buildRelationshipGraph, type GraphQuery } from "@/lib/relationship-graph";
import { getWorld } from "./world";

export async function getRelationshipGraph(query: GraphQuery) {
  // The Korean original has a separate, partial recap fixture. This graph uses the demo editions.
  if (query.world.work === "tower-of-god" && query.world.continuity === "original-kr") {
    return { kind: "missing" } as const;
  }
  const result = await getWorld(query.world, { includeEventParticipants: true });
  if (result.kind !== "ok") return result;

  const data = buildRelationshipGraph(result.data, result.participants, query);
  return data ? { kind: "ok", data } as const : { kind: "missing" } as const;
}
