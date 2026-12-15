import type { WorldData } from "./world-contract";

export const encyclopediaCategories = ["characters", "organizations", "settings"] as const;
export type EncyclopediaCategory = typeof encyclopediaCategories[number];
export type EntryKind = "character" | "organization" | "faction" | "family" | "shinsu" | "ability" | "position" | "rule";

export type EncyclopediaEvidence = {
  revealSequence: number;
  source: WorldData["sources"][number];
};

type EntryLinkTarget = { id: string; name: string; category: EncyclopediaCategory };

export type EncyclopediaEntry = EntryLinkTarget & {
  kind: EntryKind;
  evidence: EncyclopediaEvidence;
  classification?: EncyclopediaEvidence;
  facts: Array<{
    id: string;
    kind: "alias" | "description" | "position";
    value: string;
    evidence: EncyclopediaEvidence;
  }>;
  links: Array<{
    id: string;
    kind: "membership" | "member" | "ability" | "user";
    target: EntryLinkTarget;
    evidence: EncyclopediaEvidence;
  }>;
};

const categoryByKind = {
  character: "characters",
  organization: "organizations",
  ability: "settings",
  rule: "settings",
} as const;

function inRevealOrder(left: { id: string; reveal_seq: number }, right: typeof left) {
  return left.reveal_seq - right.reveal_seq || left.id.localeCompare(right.id);
}

function linkTarget({ id, name, category }: EncyclopediaEntry): EntryLinkTarget {
  return { id, name, category };
}

export function buildEncyclopedia(world: WorldData): EncyclopediaEntry[] {
  const sources = new Map(world.sources.map((source) => [source.id, source]));
  const upTo = world.scope.upTo === "all" ? Infinity : world.scope.upTo;
  function evidenceFor(row: { source_id: string; reveal_seq: number }): EncyclopediaEvidence | undefined {
    const source = sources.get(row.source_id);
    if (source && source.reveal_seq <= row.reveal_seq && row.reveal_seq <= upTo) {
      return { revealSequence: row.reveal_seq, source };
    }
  }

  const entries = new Map<string, EncyclopediaEntry>();
  for (const { id, kind, safe_name, ...row } of world.entities) {
    if (kind !== "character" && kind !== "organization" && kind !== "ability" && kind !== "rule") continue;
    const evidence = evidenceFor(row);
    if (!evidence) continue;
    entries.set(id, { id, name: safe_name, kind, category: categoryByKind[kind], evidence, facts: [], links: [] });
  }

  for (const fact of [...world.facts].sort(inRevealOrder)) {
    const entry = entries.get(fact.entity_id);
    const evidence = evidenceFor(fact);
    if (!entry || !evidence) continue;

    const { id, kind, value } = fact;
    if (kind === "alias" || kind === "description" || (kind === "position" && entry.kind === "character")) {
      entry.facts.push({ id, kind, value, evidence });
    } else if (
      (kind === "organization_kind" && entry.category === "organizations")
      || (kind === "rule_kind" && entry.category === "settings" && entry.kind !== "ability")
    ) {
      entry.kind = value;
      entry.classification = evidence;
    }
  }

  for (const edge of [...world.relationships].sort(inRevealOrder)) {
    const from = entries.get(edge.from_entity_id);
    const to = entries.get(edge.to_entity_id);
    const evidence = evidenceFor(edge);
    if (from?.kind !== "character" || !to || !evidence) continue;

    const { id, relation_type } = edge;
    if (relation_type === "MEMBER_OF" && to.category === "organizations") {
      from.links.push({ id, kind: "membership", target: linkTarget(to), evidence });
      to.links.push({ id, kind: "member", target: linkTarget(from), evidence });
    } else if (relation_type === "USES_ABILITY" && to.kind === "ability") {
      from.links.push({ id, kind: "ability", target: linkTarget(to), evidence });
      to.links.push({ id, kind: "user", target: linkTarget(from), evidence });
    }
  }

  return [...entries.values()].sort((left, right) =>
    left.name.localeCompare(right.name, "ko") || left.id.localeCompare(right.id),
  );
}
