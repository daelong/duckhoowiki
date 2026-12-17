import "server-only";

import { eventView, type WorldQuery } from "@/lib/world-contract";
import { buildWorldlines, transitionView } from "@/lib/worldlines";
import { readRows } from "./postgrest";
import { resolveWorldScope } from "./world";

export async function getWorldlines(query: WorldQuery) {
  const scope = await resolveWorldScope(query);
  if (scope.kind !== "ok") return scope;
  const { confirmed, work, visibleLines, currentLine, sources } = scope;
  const selected = query.line ? currentLine : undefined;
  const [transitions, events] = await Promise.all([
    readRows("worldline_transitions", transitionView, {
      ...confirmed, select: "id,reveal_seq,source_id,from_line_id,to_line_id,event_id,transition_type",
      ...(selected && { or: `(from_line_id.eq.${selected.id},to_line_id.eq.${selected.id})` }),
    }),
    readRows("events", eventView, {
      ...confirmed, select: "id,reveal_seq,source_id,title,summary,story_order,time_precision,worldline_id",
    }),
  ]);
  const data = buildWorldlines({
    work, scope: { continuity: query.continuity, upTo: query.upTo, line: selected?.slug ?? null },
    worldlines: visibleLines, sources, events, transitions,
  });
  return { kind: "ok", data } as const;
}
