import "server-only";

import { buildTimeline, type TimelineQuery } from "@/lib/timeline";
import { getWorld } from "./world";

export async function getTimeline(query: TimelineQuery) {
  const result = await getWorld(query.world, { timeline: true });
  if (result.kind !== "ok") return result;
  const data = buildTimeline(result.data, result.participants, result.locations, query);
  return data ? { kind: "ok", data } as const : { kind: "missing" } as const;
}
