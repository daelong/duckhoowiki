import { z } from "zod";
import { worldlineView, worldResponse } from "./world-contract";

const maxLines = 50;
const maxTransitions = 100;
export const transitionLabels = { branch: "분기", travel: "이동", merge: "합류", reset: "리셋" } as const;
export const transitionView = worldlineView.pick({ id: true, reveal_seq: true, source_id: true }).extend({
  from_line_id: z.guid(), to_line_id: z.guid(), event_id: z.guid(),
  transition_type: z.enum(Object.keys(transitionLabels) as (keyof typeof transitionLabels)[]),
});
const worldlinesResponse = worldResponse.pick({
  work: true, scope: true, worldlines: true, events: true, sources: true,
}).extend({ transitions: z.array(transitionView.extend({ cyclic: z.boolean() })), truncated: z.boolean() });

export type WorldlinesData = z.output<typeof worldlinesResponse>;
type WorldlinesInput = Omit<WorldlinesData, "transitions" | "truncated"> & {
  transitions: z.output<typeof transitionView>[];
};

export function buildWorldlines(input: WorldlinesInput): WorldlinesData {
  const { work, scope } = input;
  const limit = scope.upTo === "all" ? Infinity : scope.upTo;
  const sourceSequences = new Map(input.sources.map((row) => [row.id, row.reveal_seq]));
  const visible = (row: { source_id: string; reveal_seq: number }) =>
    row.reveal_seq <= limit && (sourceSequences.get(row.source_id) ?? Infinity) <= row.reveal_seq;

  const available = input.worldlines.filter(visible);
  const lines = new Map(available.map((line) => [line.id, line]));
  const selectedId = available.find((line) => line.slug === scope.line)?.id;
  const eventById = new Map(input.events.filter(visible).map((event) => [event.id, event]));
  const included = new Set<string>();
  if (selectedId) included.add(selectedId);
  const transitions: WorldlinesInput["transitions"] = [];
  let truncated = available.length > maxLines;
  for (const edge of input.transitions) {
    const from = lines.get(edge.from_line_id);
    const to = lines.get(edge.to_line_id);
    const event = eventById.get(edge.event_id);
    if (!visible(edge) || !from || !to || !event) continue;
    if (scope.line !== null && from.id !== selectedId && to.id !== selectedId) continue;
    if (Math.max(from.reveal_seq, to.reveal_seq, event.reveal_seq) > edge.reveal_seq) continue;
    if (event.worldline_id !== null && event.worldline_id !== from.id && event.worldline_id !== to.id) continue;
    if (transitions.length >= maxTransitions || new Set([...included, from.id, to.id]).size > maxLines) {
      truncated = true;
      continue;
    }
    included.add(from.id);
    included.add(to.id);
    transitions.push(edge);
  }
  for (const line of available) {
    if (included.size === maxLines) break;
    included.add(line.id);
  }
  const worldlines = available.filter((line) => included.has(line.id));

  // A displayed edge is cyclic only when the displayed graph has a path back to its start.
  const outgoing = new Map(worldlines.map((line) => [line.id, new Set<string>()]));
  for (const edge of transitions) outgoing.get(edge.from_line_id)?.add(edge.to_line_id);
  function canReturn(edge: z.output<typeof transitionView>) {
    const reached = new Set([edge.to_line_id]);
    for (const line of reached) {
      if (line === edge.from_line_id) return true;
      for (const next of outgoing.get(line) ?? []) reached.add(next);
    }
    return false;
  }

  const eventIds = new Set(transitions.map((edge) => edge.event_id));
  const events = [...eventById.values()].filter((event) => eventIds.has(event.id));
  const sourceIds = new Set([...worldlines, ...events, ...transitions].map((row) => row.source_id));
  return worldlinesResponse.parse({
    work, scope, worldlines, events, truncated,
    transitions: transitions.map((edge) => ({ ...edge, cyclic: canReturn(edge) })),
    sources: input.sources.filter((source) => sourceIds.has(source.id)),
  });
}
