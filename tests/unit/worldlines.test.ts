import { describe, expect, it } from "vitest";
import { buildWorldlines, transitionView } from "../../src/lib/worldlines";

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const source = { id: id(1), safe_label: "공통 근거", reveal_seq: 0, locator: "", url: null };
const later = { ...source, id: id(2), safe_label: "후행 근거", reveal_seq: 30 };
const evidence = { source_id: source.id, reveal_seq: 0 };
const main = { ...evidence, id: id(3), slug: "main", safe_label: "기본" };
const branch = { ...main, id: id(4), slug: "branch", safe_label: "분기", reveal_seq: 20 };
const other = { ...main, id: id(5), slug: "other", safe_label: "다른 세계선" };
const event = {
  ...evidence, id: id(6), title: "공통 사건", summary: null, story_order: null, time_precision: "unknown" as const,
  worldline_id: null,
};
const split = {
  ...evidence, id: id(7), from_line_id: main.id, to_line_id: branch.id, event_id: event.id,
  reveal_seq: 20, transition_type: "branch" as const,
};
const back = {
  ...split, id: id(8), from_line_id: branch.id, to_line_id: main.id, transition_type: "travel" as const,
  reveal_seq: 30, source_id: later.id,
};
const world = {
  work: { slug: "demo", title: "예시", safe_summary: "" }, scope: { continuity: "original", upTo: 30, line: null },
  sources: [source, later], events: [event], worldlines: [main, branch], transitions: [split, back],
};

describe("세계선 전이", () => {
  it("전이 종류와 식별자를 검사하고 검수용 필드를 내보내지 않는다", () => {
    expect(transitionView.parse({ ...split, review_note: "보류" })).toEqual(split);
    expect(transitionView.safeParse({ ...split, transition_type: "unknown" }).success).toBe(false);
    expect(transitionView.safeParse({ ...split, event_id: "bad" }).success).toBe(false);
  });

  it("분기 전에는 단일 세계선만, 귀환이 공개된 뒤에만 순환을 표시한다", () => {
    const at = (upTo: number | "all") => buildWorldlines({ ...world, scope: { ...world.scope, upTo } });
    expect(at(19)).toMatchObject({ worldlines: [main], transitions: [], events: [], sources: [source] });
    expect(at(20).transitions).toEqual([{ ...split, cyclic: false }]);
    expect(JSON.stringify(at(29))).not.toContain(later.safe_label);
    expect(at(30).transitions).toEqual([{ ...split, cyclic: true }, { ...back, cyclic: true }]);
    expect(at("all").events).toEqual([event]);
  });

  it("선택한 세계선의 양방향 전이만 남기고 제외된 경로로 순환을 유추하지 않는다", () => {
    const hidden = { ...event, id: id(10), title: "다른 분기 사건", worldline_id: branch.id, source_id: later.id, reveal_seq: 30 };
    const travel = { ...back, to_line_id: other.id, event_id: hidden.id };
    const merge = { ...split, id: id(9), from_line_id: other.id, to_line_id: main.id, transition_type: "merge" as const };
    const data = { ...world, worldlines: [main, branch, other], events: [event, hidden], transitions: [split, travel, merge] };
    expect(buildWorldlines(data).transitions.map((edge) => edge.cyclic)).toEqual([true, true, true]);
    const selected = buildWorldlines({ ...data, scope: { ...world.scope, line: main.slug } });
    expect(selected.worldlines).toEqual(data.worldlines);
    expect(selected.transitions).toEqual([{ ...split, cyclic: false }, { ...merge, cyclic: false }]);
    expect(selected.events).toEqual([event]);
    expect(selected.sources).toEqual([source]);
  });

  it("자기 자신으로 돌아오는 리셋은 순환이고 거기에 진입하는 분기는 순환이 아니다", () => {
    const reset = { ...back, to_line_id: branch.id, transition_type: "reset" as const };
    const linked = { ...event, worldline_id: branch.id };
    const data = buildWorldlines({ ...world, events: [linked], transitions: [split, reset] });
    expect(data.transitions).toEqual([{ ...split, cyclic: false }, { ...reset, cyclic: true }]);
  });

  it("표시 한도에 닿으면 선택한 세계선을 보존하고 잘린 경로와 근거를 제외한다", () => {
    const edges = Array.from({ length: 100 }, (_, index) => ({ ...split, id: id(100 + index) }));
    const extra = Array.from({ length: 50 }, (_, i) => ({ ...main, id: id(200 + i), slug: `line-${i}` }));
    const result = buildWorldlines({
      ...world, scope: { ...world.scope, line: branch.slug }, worldlines: [...extra, main, branch],
      transitions: [...edges, back],
    });
    expect(result.truncated).toBe(true);
    expect(result.worldlines).toHaveLength(50);
    expect(result.worldlines).toContainEqual(branch);
    expect(result.transitions).toHaveLength(100);
    expect(result.transitions.some((edge) => edge.cyclic)).toBe(false);
    expect(result.sources).toEqual([source]);
  });

  it("누락되거나 전이보다 늦은 근거·양 끝·사건과 무관한 세계선의 사건을 제외한다", () => {
    const data = { ...world, worldlines: [main, branch, other], transitions: [split] };
    for (const changes of [
      { transitions: [{ ...split, from_line_id: id(99) }] },
      { transitions: [{ ...split, to_line_id: id(99) }] },
      { transitions: [{ ...split, source_id: later.id }] },
      { worldlines: [main, { ...branch, reveal_seq: 30 }] },
      { events: [] },
      { events: [{ ...event, source_id: id(99) }] },
      { events: [{ ...event, reveal_seq: 30 }] },
      { events: [{ ...event, worldline_id: other.id }] },
    ]) {
      expect(buildWorldlines({ ...data, ...changes })).toMatchObject({ transitions: [], events: [], sources: [source] });
    }
  });
});
