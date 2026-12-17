import { describe, expect, it } from "vitest";
import { toReadingEdition } from "../../src/lib/reading-scope";
import { buildTimeline, parseTimelineQuery } from "../../src/lib/timeline";
import type { WorldData } from "../../src/lib/world-contract";

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const source = { id: id(1), reveal_seq: 1, safe_label: "첫 출처", locator: "", url: null };
const later = { ...source, id: id(2), reveal_seq: 3, safe_label: "후행 근거" };
const row = { source_id: source.id, reveal_seq: 1 };
const hero = { ...row, id: id(3), kind: "character", safe_name: "주인공" };
const room = { ...row, id: id(4), kind: "location", safe_name: "기록실" };
const visit = {
  ...row, id: id(5), title: "도착", summary: null, story_order: 10, time_precision: "relative" as const, worldline_id: null,
};
const participant = { ...row, id: id(6), event_id: visit.id, entity_id: hero.id };
const place = { ...row, id: id(7), event_id: visit.id, location_id: room.id, role: "destination" as const };
const world: WorldData = {
  work: { slug: "demo", title: "예시", safe_summary: "" }, scope: { continuity: "original", upTo: 2, line: "main" },
  entities: [hero, room], events: [visit], sources: [source, later], facts: [], relationships: [], worldlines: [],
};
const parse = (search: string) => parseTimelineQuery("demo", new URLSearchParams(search));
const query = parse("upTo=2")!;

describe("사건과 방문 기록", () => {
  it("기본 범위는 0, 발생순이고 모호한 정렬과 범위·선택을 거부한다", () => {
    expect(parse("")).toMatchObject({ world: { upTo: 0 }, order: "story" });
    expect(parse("order=release&upTo=all")).toMatchObject({ order: "release", world: { upTo: "all" } });
    for (const value of ["order=other", "order=story&order=release", "upTo=0&upTo=all", "location=bad",
      `character=${hero.id}&character=${hero.id}`, `character=${hero.id}&location=${room.id}`]) expect(parse(value)).toBeNull();
  });

  it("과거 사건, 추정 시점, 순서 불명을 공개 순서와 따로 정렬한다", () => {
    const past = { ...visit, id: id(8), story_order: -2, reveal_seq: 2, time_precision: "estimated" as const, story_time_label: "약 한 달 전" };
    const unknown = { ...visit, id: id(9), story_order: null, time_precision: "unknown" as const };
    const dataset = { ...world, events: [unknown, past, visit, { ...past, id: id(10), reveal_seq: 3 }] };
    const story = buildTimeline(dataset, [], [], query)!;
    expect(story.events.map((e) => e.story_order)).toEqual([-2, 10, null]);
    expect(story.events[0]).toMatchObject({ story_time_label: "약 한 달 전", time_precision: "estimated" });
    const release = buildTimeline(dataset, [], [], { ...query, order: "release" })!;
    expect(release.events.map((e) => e.story_order)).toEqual([10, null, -2]);
  });

  it("두 부의 1화를 구분하고 2부에서 드러난 과거 사건과 근거를 두 정렬 모두에서 보호한다", () => {
    const edition = toReadingEdition(world.work, { slug: "original", safe_label: "원작" }, [
      { sequence: 1, part_key: "part-1", part_episode_no: 1 },
      { sequence: 3, part_key: "part-2", part_episode_no: 1 },
    ]);
    const past = { ...visit, id: id(14), title: "과거 사건", story_order: -1, reveal_seq: 3, source_id: later.id };
    function timeline(label: string, order: "story" | "release") {
      const upTo = edition.chapters.find((chapter) => chapter.label === label)!.sequence;
      const data = { ...world, scope: { ...world.scope, upTo }, events: [past, visit] };
      return buildTimeline(data, [], [], parse(`upTo=${upTo}&order=${order}`)!)!;
    }
    for (const order of ["story", "release"] as const) {
      const first = timeline("1부 1화", order);
      expect(first.events.map((event) => event.id)).toEqual([visit.id]);
      expect(JSON.stringify(first)).not.toContain(later.safe_label);
      const second = timeline("2부 1화", order);
      expect(second.events.map((event) => event.id)).toEqual(order === "story" ? [past.id, visit.id] : [visit.id, past.id]);
      expect(second.events.find((event) => event.id === past.id)?.evidence.source).toEqual(later);
    }
  });

  it("사건이 보여도 장소·참여·근거가 하나라도 공개되지 않으면 방문을 만들지 않는다", () => {
    const mine = { ...query, character: hero.id };
    const hidden = { ...place, reveal_seq: 3, source_id: later.id };
    const early = buildTimeline(world, [participant], [hidden], query)!;
    expect(early.events[0].places).toEqual([]);
    expect(JSON.stringify(early)).not.toMatch(/기록실|후행 근거/);
    expect(buildTimeline(world, [participant], [hidden], mine)?.events).toEqual([]);
    expect(buildTimeline(world, [{ ...participant, source_id: later.id }], [place], mine)?.events).toEqual([]);
    expect(buildTimeline(world, [participant], [{ ...place, location_id: hero.id }], mine)?.events).toEqual([]);
    expect(buildTimeline({ ...world, entities: [hero] }, [participant], [place], mine)?.events).toEqual([]);
    expect(buildTimeline(world, [participant], [place], mine)?.events[0].places[0]).toMatchObject({ name: "기록실", role: "destination" });
    expect(buildTimeline(world, [], null, query)).toMatchObject({ locationsAvailable: false, events: [{ places: [] }] });
  });

  it("미래의 층 번호와 숨은 인물의 식별자, 필터를 노출하지 않는다", () => {
    const other = { ...hero, id: id(11), reveal_seq: 3, safe_name: "미래 인물" };
    const dataset: WorldData = { ...world, entities: [...world.entities, other], facts: [
      { ...row, id: id(12), entity_id: room.id, kind: "location_kind", value: "floor", worldline_id: null },
      { ...row, id: id(13), entity_id: room.id, kind: "floor_number", value: 99, reveal_seq: 3, worldline_id: null },
    ] };
    const result = buildTimeline(dataset, [{ ...participant, entity_id: other.id }], [place], query)!;
    expect(result.events[0].places[0].floor?.number).toBeNull();
    expect(JSON.stringify(result)).not.toContain(other.id);
    expect(buildTimeline(dataset, [], [], { ...query, character: other.id })).toBeNull();
    expect(buildTimeline(dataset, [], [], { ...query, location: hero.id })).toBeNull();
  });

  it("방문 장소에서 층까지 공개된 경로가 하나로 확인될 때만 층별 사건에 포함한다", () => {
    const floor = { ...room, id: id(15), safe_name: "공개 층" };
    const hall = { ...room, id: id(16), safe_name: "중간 통로" };
    const upper = { ...row, id: id(17), from_entity_id: floor.id, to_entity_id: hall.id, relation_type: "CONTAINS", worldline_id: null };
    const lower = { ...upper, id: id(18), from_entity_id: hall.id, to_entity_id: room.id };
    const data: WorldData = {
      ...world, entities: [hero, floor, hall, room], relationships: [upper, lower],
      facts: [{ ...row, id: id(19), entity_id: floor.id, kind: "location_kind", value: "floor", worldline_id: null }],
    };
    const onFloor = { ...query, location: floor.id };
    const visible = buildTimeline(data, [participant], [place], onFloor)!;
    expect(visible.events[0].places[0].floor?.id).toBe(floor.id);

    for (const changes of [
      { entities: [hero, floor, { ...hall, reveal_seq: 3 }, room] },
      { relationships: [{ ...upper, reveal_seq: 3 }, lower] },
      { relationships: [upper, { ...lower, source_id: id(99) }] },
      {
        entities: [...data.entities, { ...floor, id: id(20), safe_name: "다른 층" }],
        facts: [...data.facts, { ...data.facts[0], id: id(21), entity_id: id(20) }],
        relationships: [upper, lower, { ...upper, id: id(22), from_entity_id: id(20) }],
      },
    ]) {
      const blocked = { ...data, ...changes };
      const visits = buildTimeline(blocked, [participant], [place], { ...query, character: hero.id })!;
      expect(visits.events[0].places).toMatchObject([{ id: room.id, floor: null }]);
      expect(buildTimeline(blocked, [participant], [place], onFloor)?.events).toEqual([]);
    }
  });
});
