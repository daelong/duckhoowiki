import { describe, expect, it } from "vitest";
import { factView, type WorldData } from "../../src/lib/world-contract";
import { buildWorldStructure, supportsTowerExplorer } from "../../src/lib/world-structure";

function entity(id: string, kind: string, safe_name = id, reveal_seq = 0, source_id = "overview") {
  return { id, kind, safe_name, reveal_seq, source_id };
}

function edge(id: string, from_entity_id: string, to_entity_id: string, relation_type = "CONTAINS", source_id = "overview") {
  return { id, from_entity_id, to_entity_id, relation_type, source_id, reveal_seq: 10, worldline_id: null };
}

function source(id: string, reveal_seq = 0) {
  return { id, reveal_seq, safe_label: id, locator: id, url: null };
}

function world(overrides: Partial<WorldData> = {}): WorldData {
  return {
    work: { slug: "tower-of-god", title: "신의 탑", safe_summary: "" },
    scope: { continuity: "original", upTo: 10, line: null },
    entities: [], facts: [], relationships: [], events: [], worldlines: [], sources: [source("overview")],
    ...overrides,
  };
}

const visibleFact = { reveal_seq: 10, source_id: "structure", worldline_id: null };

describe("공개 세계관 공간 구조", () => {
  it("공개된 층 번호를 숫자로 정렬하고 층 번호 미상과 일반 장소를 구분한다", () => {
    const structure = buildWorldStructure(world({
      entities: [
        entity("tower", "world"),
        entity("floor-unknown", "location", "숫자 5가 들어간 이름"),
        entity("floor-20", "location"),
        entity("floor-3", "location"),
        entity("unclassified", "location"),
        entity("future-floor", "location", "나중에 공개되는 층", 30, "future"),
        entity("person", "character", "등장인물", 0, "person-only"),
      ],
      facts: [
        { ...visibleFact, id: "01", entity_id: "floor-20", kind: "floor_number", value: 20 },
        { ...visibleFact, id: "02", entity_id: "floor-3", kind: "floor_number", value: 3 },
        { ...visibleFact, id: "03", entity_id: "floor-unknown", kind: "floor_number", value: 5,
          reveal_seq: 30, source_id: "future" },
        { ...visibleFact, id: "04", entity_id: "unclassified", kind: "floor_number", value: 9,
          source_id: "number-only" },
        { ...visibleFact, id: "05", entity_id: "tower", kind: "location_kind", value: "floor" },
        { ...visibleFact, id: "06", entity_id: "unclassified", kind: "location_kind", value: "floor",
          source_id: "future" },
        { ...visibleFact, id: "07", entity_id: "floor-3", kind: "description", value: "공개 설명" },
        { ...visibleFact, id: "08", entity_id: "floor-3", kind: "alias", value: "공개 별칭" },
        ...["floor-unknown", "floor-20", "floor-3"].map((entity_id) => ({
          ...visibleFact, id: `kind-${entity_id}`, entity_id, kind: "location_kind" as const, value: "floor",
        })),
      ],
      sources: [source("overview"), source("structure", 10), source("future", 30), source("number-only", 10),
        source("person-only")],
    }));

    expect(structure.floorIds).toEqual(["floor-3", "floor-20", "floor-unknown"]);
    const byId = new Map(structure.nodes.map((node) => [node.id, node]));
    expect(byId.get("floor-unknown")).toMatchObject({ isFloor: true, floorNumber: null });
    expect(byId.get("unclassified")).toMatchObject({ isFloor: false, floorNumber: null });
    expect(byId.get("tower")?.isFloor).toBe(false);
    expect(byId.get("floor-3")).toMatchObject({
      floorNumber: 3, descriptions: ["공개 설명"], aliases: ["공개 별칭"], sourceIds: ["overview", "structure"],
    });
    expect([...byId.keys()]).toEqual(["tower", "floor-unknown", "floor-20", "floor-3", "unclassified"]);
    expect(structure.sources.map(({ id }) => id)).toEqual(["overview", "structure"]);
  });

  it("포함 방향을 통일하고 중복, 순환, 근거가 없는 연결을 제외한다", () => {
    const data = world({
      entities: [entity("root", "world"), entity("floor", "location"), entity("room", "location"),
        entity("branch", "world"), entity("person", "character")],
      relationships: [
        edge("09", "room", "root", "CONTAINS", "cycle-only"),
        edge("03", "branch", "room"),
        edge("01", "root", "floor"),
        edge("02", "room", "floor", "LOCATED_IN", "membership"),
        edge("04", "floor", "room", "CONTAINS", "duplicate-evidence"),
        edge("05", "root", "branch", "CONTAINS", "missing"),
        edge("06", "root", "branch", "ALLY_OF", "other-relation"),
        edge("07", "room", "person", "CONTAINS", "other-relation"),
        edge("08", "room", "hidden", "CONTAINS", "other-relation"),
      ],
      sources: [source("overview"), source("cycle-only"), source("membership"), source("duplicate-evidence"),
        source("other-relation")],
    });
    const structure = buildWorldStructure(data);

    expect(structure.rootIds).toEqual(["root", "branch"]);
    expect(structure.nodes.map(({ id, childIds }) => [id, childIds])).toEqual([
      ["root", ["floor"]], ["floor", ["room"]], ["room", []], ["branch", ["room"]],
    ]);
    expect(structure.nodes[2].sourceIds).toEqual(["overview", "membership", "duplicate-evidence"]);
    expect(structure.sources.map(({ id }) => id)).toEqual(["overview", "membership", "duplicate-evidence"]);
    expect(structure.hasCycle).toBe(true);
    expect(buildWorldStructure({ ...data, relationships: [...data.relationships].reverse() })).toEqual(structure);
  });

  it("일반 작품과 애니판에도 공통 공간 구조를 제공하고 원작에만 층 보기를 연다", () => {
    expect(supportsTowerExplorer("tower-of-god", "original")).toBe(true);
    expect(supportsTowerExplorer("tower-of-god", "animation")).toBe(false);
    const otherWork = world({
      work: { slug: "generic-work", title: "가상 작품", safe_summary: "" },
      entities: [entity("some-world", "world"), entity("some-place", "location")],
      relationships: [edge("01", "some-world", "some-place")],
    });
    expect(supportsTowerExplorer(otherWork.work.slug, otherWork.scope.continuity)).toBe(false);
    expect(buildWorldStructure(otherWork)).toMatchObject({ rootIds: ["some-world"], floorIds: [], hasCycle: false });
  });

  it("응답 계약은 층 번호를 양의 정수로 검증한다", () => {
    const guid = "5ea08e2a-d83d-42eb-b4bf-fa4cc9b68cbd";
    const fact = { ...visibleFact, id: guid, source_id: guid, entity_id: guid, kind: "floor_number" };
    expect(factView.safeParse({ ...fact, value: 3 }).success).toBe(true);
    for (const value of ["3", 0, -1, 3.5]) {
      expect(factView.safeParse({ ...fact, value }).success).toBe(false);
    }
  });
});
