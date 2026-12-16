import { z } from "zod";
import { parseWorldQuery, sourceView, worldResponse, workView, type EventParticipant, type WorldData } from "./world-contract";

export const relationLabels = {
  ALLY_OF: "동료", ENEMY_OF: "대립", SIBLING_OF: "형제자매", PARENT_OF: "부모",
  MENTOR_OF: "스승", MEMBER_OF: "소속", CONTAINS: "포함", LOCATED_IN: "위치",
  USES_ABILITY: "능력 사용", SEEKS: "찾음", TESTS: "시험", ACCOMPANIES: "동행", PARTICIPATES_IN: "사건 참여",
} as const;

export const graphKindLabels = {
  character: "인물", organization: "조직", faction: "세력", family: "가문", world: "세계",
  location: "장소", event: "사건", ability: "능력", race: "종족", item: "물건", rule: "규칙",
} as const;

const relationKind = z.enum(Object.keys(relationLabels) as (keyof typeof relationLabels)[]);
const graphKind = z.enum(Object.keys(graphKindLabels) as (keyof typeof graphKindLabels)[]);
const nodeId = z.union([z.guid(), z.templateLiteral(["event:", z.guid()])]);
const edgeId = z.union([z.guid(), z.templateLiteral(["participation:", z.guid()])]);
const graphOptions = z.object({ focus: nodeId.optional(), type: relationKind.optional(), q: z.string().trim().max(80).default("") });

export const graphLimits = { nodes: 50, edges: 100, choices: 50 } as const;

export function parseGraphQuery(slug: string, search: URLSearchParams) {
  const world = parseWorldQuery(slug, search);
  if (!world || ["focus", "type", "q"].some((key) => search.getAll(key).length > 1)) return null;
  const options = graphOptions.safeParse({
    focus: search.get("focus") ?? undefined,
    type: search.get("type") ?? undefined,
    q: search.get("q") ?? undefined,
  });
  return options.success ? { world, ...options.data } : null;
}

const evidence = z.object({ revealSequence: z.int().nonnegative(), source: sourceView });
const graphNode = z.object({ id: nodeId, kind: graphKind, name: z.string(), evidence, classification: evidence.optional() });
const graphEdge = z.object({ id: edgeId, from: nodeId, to: nodeId, type: relationKind, evidence });

export const graphResponse = z.object({
  work: workView.pick({ title: true, slug: true }),
  scope: worldResponse.shape.scope,
  demo: z.boolean(),
  focus: nodeId.nullable(),
  nodes: z.array(graphNode).max(graphLimits.nodes),
  edges: z.array(graphEdge).max(graphLimits.edges),
  types: z.array(relationKind),
  choices: z.array(graphNode.pick({ id: true, name: true })).max(graphLimits.choices),
  moreChoices: z.boolean(),
  truncated: z.boolean(),
});

export type GraphQuery = NonNullable<ReturnType<typeof parseGraphQuery>>;
export type GraphData = z.output<typeof graphResponse>;
export type GraphEdge = z.output<typeof graphEdge>;
type GraphNode = z.output<typeof graphNode>;

const kindOrder = Object.keys(graphKindLabels);
const eventNodeId = (id: string) => `event:${id}` as const;

export function buildRelationshipGraph(data: WorldData, participants: EventParticipant[], query: GraphQuery): GraphData | null {
  // The world service has already applied work, continuity, worldline and publication filters.
  const sources = new Map(data.sources.map((source) => [source.id, source]));
  function getEvidence(row: { source_id: string; reveal_seq: number }) {
    const source = sources.get(row.source_id);
    if (!source || source.reveal_seq > row.reveal_seq) return null;
    if (data.scope.upTo !== "all" && row.reveal_seq > data.scope.upTo) return null;
    return { revealSequence: row.reveal_seq, source };
  }

  const classifications = new Map(data.facts.flatMap((fact) =>
    fact.kind === "organization_kind" ? [[fact.entity_id, fact] as const] : [],
  ));
  const index = new Map<string, GraphNode>();
  for (const entity of data.entities) {
    const kind = graphKind.safeParse(entity.kind);
    const nodeEvidence = getEvidence(entity);
    if (!kind.success || kind.data === "event" || !nodeEvidence) continue;
    const fact = kind.data === "organization" ? classifications.get(entity.id) : undefined;
    const classification = fact ? getEvidence(fact) : null;
    index.set(entity.id, {
      id: entity.id, kind: fact && classification ? fact.value : kind.data, name: entity.safe_name,
      evidence: nodeEvidence, classification: classification ?? undefined,
    });
  }
  for (const event of data.events) {
    const nodeEvidence = getEvidence(event);
    if (!nodeEvidence) continue;
    const id = eventNodeId(event.id);
    index.set(id, { id, kind: "event", name: event.title, evidence: nodeEvidence });
  }

  const requested = query.focus && index.get(query.focus);
  if (query.focus && !requested) return null;
  const text = query.q.toLocaleLowerCase("ko");
  const matching = [...index.values()].filter(({ name }) => name.toLocaleLowerCase("ko").includes(text))
    .sort((a, b) => kindOrder.indexOf(a.kind) - kindOrder.indexOf(b.kind)
      || a.evidence.revealSequence - b.evidence.revealSequence
      || a.name.localeCompare(b.name, "ko") || a.id.localeCompare(b.id));
  const focus = requested || matching[0];
  const candidates = focus ? [focus, ...matching.filter(({ id }) => id !== focus.id)] : [];
  const choices = candidates.slice(0, graphLimits.choices).map(({ id, name }) => ({ id, name }));

  const nodes = new Map<string, GraphNode>();
  if (focus) nodes.set(focus.id, focus);
  const edges: GraphEdge[] = [];
  const types = new Set<GraphEdge["type"]>();
  let truncated = false;

  function addEdge(id: string, from: string, to: string, rawType: string, row: { source_id: string; reveal_seq: number }) {
    if (!focus || (from !== focus.id && to !== focus.id)) return;
    const neighbor = index.get(from === focus.id ? to : from);
    const type = relationKind.safeParse(rawType);
    const edgeEvidence = getEvidence(row);
    if (!neighbor || !type.success || !edgeEvidence) return;
    types.add(type.data);
    if (query.type && query.type !== type.data) return;
    if (edges.length >= graphLimits.edges || (!nodes.has(neighbor.id) && nodes.size >= graphLimits.nodes)) {
      truncated = true;
      return;
    }
    nodes.set(neighbor.id, neighbor);
    edges.push({ id, from, to, type: type.data, evidence: edgeEvidence });
  }

  for (const row of data.relationships) addEdge(row.id, row.from_entity_id, row.to_entity_id, row.relation_type, row);
  for (const row of participants) addEdge(`participation:${row.id}`, row.entity_id, eventNodeId(row.event_id), "PARTICIPATES_IN", row);

  return graphResponse.parse({
    work: data.work, scope: data.scope, demo: data.work.safe_summary.startsWith("[로컬 테스트]"),
    focus: focus?.id ?? null, choices, moreChoices: candidates.length > graphLimits.choices,
    nodes: [...nodes.values()], edges, types: [...types], truncated,
  });
}
