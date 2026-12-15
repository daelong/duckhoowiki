import { describe, expect, it } from "vitest";
import { buildEncyclopedia } from "../../src/lib/encyclopedia";
import { factView, type WorldData } from "../../src/lib/world-contract";

function source(id: string, reveal_seq: number) {
  return { id, reveal_seq, safe_label: id, locator: id, url: null };
}

function entity(id: string, kind: string, reveal_seq = 0, source_id = "overview") {
  return { id, kind, safe_name: id, reveal_seq, source_id };
}

function fact(id: string, entity_id: string, reveal_seq: number, source_id: string) {
  return { id, entity_id, reveal_seq, source_id, worldline_id: null };
}

function edge(id: string, relation_type: string, from_entity_id: string, to_entity_id: string, reveal_seq: number, source_id: string) {
  return { id, relation_type, from_entity_id, to_entity_id, reveal_seq, source_id, worldline_id: null };
}

function world(upTo: WorldData["scope"]["upTo"]): WorldData {
  return {
    work: { slug: "generic-work", title: "가상 작품", safe_summary: "" },
    scope: { continuity: "original", upTo, line: null },
    entities: [entity("character", "character"), entity("guild", "organization"), entity("family", "organization"),
      entity("skill", "ability"), entity("rule", "rule"), entity("role", "rule"),
      entity("late-character", "character", 30, "late"), entity("unverified", "organization", 0, "missing"),
      entity("location", "location")],
    facts: [
      { ...fact("late-family", "family", 30, "late"), kind: "organization_kind", value: "family" },
      { ...fact("late-alias", "character", 30, "late"), kind: "alias", value: "후행 별칭" },
      { ...fact("early-family", "family", 10, "early"), kind: "organization_kind", value: "faction" },
      { ...fact("early-alias", "character", 10, "early"), kind: "alias", value: "초기 별칭" },
      { ...fact("role-name", "character", 10, "early"), kind: "position", value: "길잡이" },
      { ...fact("shinsu-rule", "rule", 10, "early"), kind: "rule_kind", value: "shinsu" },
      { ...fact("position-rule", "role", 10, "early"), kind: "rule_kind", value: "position" },
      { ...fact("wrong-owner", "skill", 10, "early"), kind: "rule_kind", value: "shinsu" },
      { ...fact("missing-evidence", "guild", 10, "missing"), kind: "organization_kind", value: "family" },
      { ...fact("future-evidence", "character", 10, "late"), kind: "description", value: "앞선 회차로 설정된 미래 출처" },
    ],
    relationships: [
      edge("early-member", "MEMBER_OF", "character", "guild", 10, "early"),
      edge("late-member", "MEMBER_OF", "character", "family", 30, "late"),
      edge("late-target", "MEMBER_OF", "late-character", "guild", 10, "early"),
      edge("early-ability", "USES_ABILITY", "character", "skill", 10, "early"),
      edge("unknown-target", "MEMBER_OF", "character", "unverified", 10, "early"),
      edge("wrong-target", "MEMBER_OF", "character", "skill", 10, "early"),
      edge("unknown-evidence", "MEMBER_OF", "character", "family", 10, "missing"),
    ],
    sources: [source("overview", 0), source("early", 10), source("late", 30)],
    worldlines: [],
    events: [],
  };
}

function entriesAt(upTo: WorldData["scope"]["upTo"]) {
  return new Map(buildEncyclopedia(world(upTo)).map((entry) => [entry.id, entry]));
}

describe("공개 세계관 백과", () => {
  it("세력·가문과 신수·능력·포지션은 확인된 분류만 사용한다", () => {
    const initial = entriesAt(0);
    expect(initial.get("family")).toMatchObject({ category: "organizations", kind: "organization" });
    expect(initial.get("rule")?.kind).toBe("rule");

    const early = entriesAt(10);
    expect(early.get("family")).toMatchObject({ kind: "faction", classification: { revealSequence: 10 } });
    expect(early.get("guild")?.kind).toBe("organization");
    expect(early.get("rule")).toMatchObject({ category: "settings", kind: "shinsu" });
    expect(early.get("skill")).toMatchObject({ category: "settings", kind: "ability" });
    expect(early.get("role")).toMatchObject({ category: "settings", kind: "position" });
    expect(early.has("location")).toBe(false);
    expect(early.has("unverified")).toBe(false);

    expect(entriesAt(30).get("family")).toMatchObject({ kind: "family", classification: { revealSequence: 30 } });
  });

  it("공개 사실과 소속·능력의 양방향 링크에 근거를 연결한다", () => {
    const early = entriesAt(10);
    expect(early.get("character")?.facts).toMatchObject([
      { kind: "alias", value: "초기 별칭", evidence: { revealSequence: 10, source: { id: "early" } } },
      { kind: "position", value: "길잡이", evidence: { revealSequence: 10, source: { id: "early" } } },
    ]);
    expect(early.get("character")?.links).toMatchObject([
      { kind: "ability", target: { id: "skill", category: "settings" } },
      { kind: "membership", target: { id: "guild", category: "organizations" }, evidence: { source: { id: "early" } } },
    ]);
    expect(early.get("skill")?.links).toMatchObject([{ kind: "user", target: { id: "character" } }]);
    expect(early.get("guild")?.links).toMatchObject([{ kind: "member", target: { id: "character" } }]);
    expect(early.get("family")?.links).toEqual([]);

    const late = entriesAt(30);
    expect(late.get("character")?.facts.map(({ id }) => id)).toEqual(["early-alias", "role-name", "late-alias"]);
    expect(late.get("family")?.links).toMatchObject([
      { kind: "member", target: { id: "character" }, evidence: { revealSequence: 30, source: { id: "late" } } },
    ]);
  });

  it("응답 계약은 분류 코드와 빈 포지션 값을 검증한다", () => {
    const guid = "91fc4f20-2cc3-4a6f-a9fa-e634425f4ea0";
    const base = fact(guid, guid, 10, guid);
    expect(factView.safeParse({ ...base, kind: "organization_kind", value: "family" }).success).toBe(true);
    expect(factView.safeParse({ ...base, kind: "rule_kind", value: "shinsu" }).success).toBe(true);
    expect(factView.safeParse({ ...base, kind: "organization_kind", value: "unrecognized" }).success).toBe(false);
    expect(factView.safeParse({ ...base, kind: "rule_kind", value: ["shinsu"] }).success).toBe(false);
    expect(factView.safeParse({ ...base, kind: "position", value: "  " }).success).toBe(false);
  });
});
