import { describe, expect, it } from "vitest";
import { buildRelationshipGraph, parseGraphQuery } from "../../src/lib/relationship-graph";
import type { WorldData } from "../../src/lib/world-contract";

const id = (number: number) => `00000000-0000-4000-8000-${String(number).padStart(12, "0")}`;
const early = { id: id(1), reveal_seq: 10, safe_label: "가상 10회차 근거", locator: "", url: null };
const late = { ...early, id: id(2), reveal_seq: 30, safe_label: "가상 30회차 근거" };
const evidence = { reveal_seq: 10, source_id: early.id };
const a = { ...evidence, id: id(3), kind: "character", safe_name: "인물 A" };
const b = { ...a, id: id(4), safe_name: "인물 B" };
const family = { ...a, id: id(5), kind: "organization", safe_name: "집단" };
const ally = { ...evidence, id: id(6), relation_type: "ALLY_OF", from_entity_id: b.id, to_entity_id: a.id, worldline_id: null };
const membership = { ...ally, id: id(7), from_entity_id: a.id, to_entity_id: family.id, relation_type: "MEMBER_OF", reveal_seq: 30, source_id: late.id };
const event = { ...evidence, id: id(8), title: "가상 사건", summary: null, story_order: -1, time_precision: "relative" as const, worldline_id: null };

const world: WorldData = {
  work: { slug: "tower-of-god", title: "신의 탑", safe_summary: "[로컬 테스트] 합성 자료" },
  scope: { continuity: "original", upTo: 10, line: "main" }, worldlines: [], entities: [a, b, family],
  facts: [{ ...evidence, id: id(9), entity_id: family.id, kind: "organization_kind", value: "family", reveal_seq: 30, source_id: late.id, worldline_id: null }],
  relationships: [ally, membership], events: [event], sources: [early, late],
};

function query(parameters = "upTo=10") {
  const result = parseGraphQuery("tower-of-god", new URLSearchParams(parameters));
  if (!result) throw new Error("Invalid test query");
  return result;
}

describe("관계도 공개 DTO", () => {
  it("범위 누락은 0이며 반복된 범위·중심·필터와 잘못된 값은 거부한다", () => {
    expect(query("").world.upTo).toBe(0);
    expect(query("upTo=all").world.upTo).toBe("all");
    for (const parameters of ["upTo=0&upTo=all", "focus=private", `focus=${a.id}&focus=${b.id}`, "type=unknown", "type=ALLY_OF&type=MEMBER_OF"]) {
      expect(parseGraphQuery("tower-of-god", new URLSearchParams(parameters))).toBeNull();
    }
  });

  it("선택한 중심에서 들어오고 나가는 직접 관계만 담고 다른 끝점과 출처를 검증한다", () => {
    const relationships = [ally, membership,
      { ...ally, id: id(10), from_entity_id: family.id, to_entity_id: b.id },
      { ...ally, id: id(11), to_entity_id: id(93), from_entity_id: a.id },
      { ...ally, id: id(12), source_id: id(94) },
      { ...ally, id: id(13), source_id: late.id },
    ];
    const graph = buildRelationshipGraph({ ...world, relationships }, [], query(`upTo=10&focus=${a.id}`));
    expect(graph?.edges.map(({ id, from, to }) => ({ id, from, to }))).toEqual([{ id: ally.id, from: b.id, to: a.id }]);
    expect(graph?.nodes.map(({ id }) => id)).toEqual([a.id, b.id]);
    expect(graph?.types).toEqual(["ALLY_OF"]);
    expect(JSON.stringify(graph)).not.toMatch(/30회차 근거|"kind":"family"/);
    expect(buildRelationshipGraph(world, [], query(`upTo=10&focus=${id(93)}`))).toBeNull();
  });

  it("가문 분류와 소속은 각 근거가 공개된 후 필터에 반영된다", () => {
    const graph = buildRelationshipGraph({ ...world, scope: { ...world.scope, upTo: 30 } }, [], query(`upTo=30&focus=${a.id}&type=MEMBER_OF`));
    expect(graph?.nodes.find(({ id }) => id === family.id)).toMatchObject({ kind: "family", classification: { revealSequence: 30 } });
    expect(graph?.edges.map(({ id }) => id)).toEqual([membership.id]);
    expect(graph?.types).toEqual(["ALLY_OF", "MEMBER_OF"]);
  });

  it("후행 회차의 새 인물이 이름순으로 앞서도 기존 기본 중심을 유지한다", () => {
    const lateCharacter = { ...a, id: id(21), safe_name: "0번 인물", reveal_seq: 30, source_id: late.id };
    const graph = buildRelationshipGraph({ ...world, scope: { ...world.scope, upTo: 30 }, entities: [lateCharacter, ...world.entities] }, [], query("upTo=30"));
    expect(graph?.focus).toBe(a.id);
  });

  it("동명 인물은 공개 전 검색 후보에서 제외하고 공개 후에도 각자의 직접 관계만 표시한다", () => {
    const namesake = { ...a, id: id(22), reveal_seq: 30, source_id: late.id };
    const data = {
      ...world, entities: [namesake, ...world.entities],
      relationships: [ally, { ...membership, from_entity_id: namesake.id }],
    };
    const search = `q=${a.safe_name}`;
    const initial = buildRelationshipGraph(data, [], query(`upTo=10&${search}`))!;
    expect(initial.choices).toEqual([{ id: a.id, name: a.safe_name }]);
    expect(JSON.stringify(initial)).not.toContain(namesake.id);
    expect(buildRelationshipGraph(data, [], query(`upTo=10&${search}&focus=${namesake.id}`))).toBeNull();

    const complete = { ...data, scope: { ...data.scope, upTo: 30 } };
    const selected = buildRelationshipGraph(complete, [], query(`upTo=30&${search}&focus=${namesake.id}`))!;
    expect(selected.choices.map(({ id }) => id)).toEqual([namesake.id, a.id]);
    expect(selected.nodes.map(({ id }) => id)).toEqual([namesake.id, family.id]);
    expect(selected.types).toEqual(["MEMBER_OF"]);
    expect(selected.edges).toMatchObject([{ from: namesake.id, to: family.id, evidence: { source: late } }]);
  });

  it("사건의 직접 참여에는 공개 가능한 사건, 참여자, 연결 근거가 필요하다", () => {
    const participants = [
      { ...evidence, id: id(15), entity_id: a.id, event_id: event.id },
      { ...evidence, id: id(16), entity_id: b.id, event_id: event.id, source_id: late.id },
      { ...evidence, id: id(17), entity_id: a.id, event_id: id(93) },
    ];
    const focus = `event:${event.id}`;
    const graph = buildRelationshipGraph(world, participants, query(`upTo=10&focus=${focus}`));
    expect(graph?.edges).toMatchObject([{ id: `participation:${id(15)}`, from: a.id, to: focus, type: "PARTICIPATES_IN" }]);
    expect(graph?.nodes.map(({ id }) => id)).toEqual([focus, a.id]);
    expect(buildRelationshipGraph({ ...world, events: [] }, participants, query(`upTo=10&focus=${focus}`))).toBeNull();
  });

  it("필터를 표시 한도보다 먼저 적용하며 크기 제한 이후에도 매달린 연결이 없다", () => {
    const entities = Array.from({ length: 60 }, (_, i) => ({ ...b, id: id(100 + i), safe_name: `가상 인물 ${i}` }));
    const relationships = entities.map((node, i) => ({ ...ally, id: id(200 + i), from_entity_id: a.id, to_entity_id: node.id }));
    const graph = buildRelationshipGraph({ ...world, entities: [a, ...entities], relationships }, [], query(`upTo=10&focus=${a.id}`));
    expect(graph?.nodes).toHaveLength(50);
    expect(graph?.edges).toHaveLength(49);
    expect(graph?.choices).toHaveLength(50);
    expect(graph?.moreChoices).toBe(true);
    expect(graph?.truncated).toBe(true);
    expect(graph?.edges.every((edge) => graph.nodes.some(({ id }) => id === edge.to))).toBe(true);

    const parallel = Array.from({ length: 101 }, (_, i) => ({ ...ally, id: id(300 + i) }));
    const crowded = { ...world, scope: { ...world.scope, upTo: 30 }, relationships: [...parallel, membership] };
    expect(buildRelationshipGraph(crowded, [], query(`upTo=30&focus=${a.id}`))?.edges).toHaveLength(100);
    const filtered = buildRelationshipGraph(crowded, [], query(`upTo=30&focus=${a.id}&type=MEMBER_OF`));
    expect(filtered?.edges.map(({ id }) => id)).toEqual([membership.id]);
    expect(filtered?.truncated).toBe(false);
  });
});
