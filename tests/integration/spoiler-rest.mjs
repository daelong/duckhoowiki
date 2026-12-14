import assert from "node:assert/strict";
import test from "node:test";

const origin = new URL(process.env.DUCKHOO_TEST_APP_URL ?? "http://127.0.0.1:3000");
assert.ok(origin.protocol === "http:" && ["localhost", "127.0.0.1", "[::1]"].includes(origin.hostname));

async function world(search = "", status = 200) {
  const response = await fetch(new URL(`/api/works/tower-of-god/world${search}`, origin));
  const body = await response.json();
  assert.equal(response.status, status, `${search}: ${JSON.stringify(body)}`);
  assert.match(response.headers.get("cache-control") ?? "", /\bno-store\b/);
  return body;
}

const secretAlias = "[테스트] 30회차 별명";
const secretEvent = "[테스트] 30회차에 밝혀지는 과거 사건";
const branchEvent = "[테스트] 분기 전용 사건";

function nonSpatialRelations(data) {
  return data.relationships.map((relation) => relation.relation_type)
    .filter((type) => type !== "CONTAINS" && type !== "LOCATED_IN");
}

test("기본과 명시적 0회차는 신의 탑 테스트 개요만 반환한다", async () => {
  const overview = await world();
  assert.deepEqual(overview, await world("?upTo=0"));
  assert.equal(overview.work.title, "신의 탑");
  assert.deepEqual(overview.scope, { continuity: "original", line: "main", upTo: 0 });
  assert.deepEqual(new Set(overview.entities.map((entity) => entity.safe_name)), new Set([
    "[테스트] 소개 장소", "[테스트] 탑 구조", "[테스트] 입구 층",
  ]));
  assert.deepEqual(overview.sources.map((source) => source.reveal_seq), [0]);
  assert.deepEqual(nonSpatialRelations(overview), []);
  assert.deepEqual(overview.events, []);
});

test("10회차에는 동료 관계만 보이고 30회차 정보는 응답에서 제외된다", async () => {
  const midpoint = await world("?upTo=10");
  assert.deepEqual(nonSpatialRelations(midpoint), ["ALLY_OF"]);
  assert.ok(midpoint.entities.every((entity) => entity.reveal_seq <= 10));
  assert.ok(midpoint.sources.every((source) => source.reveal_seq <= 10));
  assert.doesNotMatch(JSON.stringify(midpoint), /30회차|SIBLING_OF|철회 인물|비공개 초안/);
});

test("29회차에는 숨겨진 별명과 과거 사건이 30회차에서 공개된다", async () => {
  const before = await world("?upTo=29");
  assert.ok(!before.facts.some((fact) => fact.value === secretAlias));
  assert.ok(!before.events.some((event) => event.title === secretEvent));

  const after = await world("?upTo=30");
  assert.deepEqual(nonSpatialRelations(after), ["ALLY_OF", "SIBLING_OF"]);
  assert.ok(after.facts.some((fact) => fact.value === secretAlias));
  assert.ok(after.events.some((event) => event.title === secretEvent && event.story_order === -5 && event.reveal_seq === 30));
  assert.ok(after.sources.some((source) => source.safe_label === "[테스트] 30회차 관계 근거"));
});

test("층의 존재·번호·연결·근거는 각각 공개된 회차부터 반환한다", async () => {
  const [overview, beforeNumber, midpoint, beforeLateFloor, after] = await Promise.all(
    [0, 9, 10, 29, 30].map((sequence) => world(`?upTo=${sequence}`)),
  );
  const early = overview.entities.find((entity) => entity.safe_name === "[테스트] 입구 층");
  const entry = overview.entities.find((entity) => entity.safe_name === "[테스트] 소개 장소");
  const late = after.entities.find((entity) => entity.safe_name === "[테스트] 상층 회랑");
  const archive = after.entities.find((entity) => entity.safe_name === "[테스트] 상층 기록실");
  assert.ok(early && entry && late && archive);
  assert.ok(overview.facts.some((fact) => fact.entity_id === early.id && fact.kind === "location_kind" && fact.value === "floor"));
  assert.ok(overview.relationships.some((relation) =>
    relation.from_entity_id === entry.id && relation.to_entity_id === early.id && relation.relation_type === "LOCATED_IN",
  ));

  for (const data of [overview, beforeNumber]) {
    assert.equal(data.facts.some((fact) => fact.kind === "floor_number"), false);
    assert.doesNotMatch(JSON.stringify(data), /층 번호 공개 근거/);
  }

  const earlyNumber = midpoint.facts.find((fact) => fact.entity_id === early.id && fact.kind === "floor_number");
  assert.equal(earlyNumber?.value, 2);
  assert.ok(midpoint.sources.some((source) => source.id === earlyNumber.source_id && source.reveal_seq === 10));
  assert.ok(!midpoint.facts.some((fact) => fact.entity_id === entry.id && fact.kind === "floor_number"));
  for (const data of [overview, beforeNumber, midpoint, beforeLateFloor]) {
    const serialized = JSON.stringify(data);
    assert.ok(!serialized.includes(late.id) && !serialized.includes(archive.id));
    assert.doesNotMatch(serialized, /상층 회랑|상층 기록실|후행 층·장소 근거/);
  }

  const lateNumber = after.facts.find((fact) => fact.entity_id === late.id && fact.kind === "floor_number");
  assert.equal(lateNumber?.value, 7);
  assert.ok(after.sources.some((source) => source.id === lateNumber.source_id && source.reveal_seq === 30));
  assert.ok(after.relationships.some((relation) =>
    relation.from_entity_id === late.id && relation.to_entity_id === archive.id && relation.relation_type === "CONTAINS",
  ));
});

test("전체 보기도 추론·초안·철회 근거·숨은 관계 끝점을 반환하지 않는다", async () => {
  const complete = await world("?upTo=all");
  assert.equal(complete.scope.upTo, "all");
  assert.ok(complete.facts.some((fact) => fact.value === secretAlias));
  assert.doesNotMatch(JSON.stringify(complete), /미확정 가설|비공개 초안|철회된 근거|철회 인물/);
  assert.ok(complete.relationships.every((relation) =>
    complete.entities.some((entity) => entity.id === relation.from_entity_id)
    && complete.entities.some((entity) => entity.id === relation.to_entity_id),
  ));
  assert.doesNotMatch(JSON.stringify(await world("?upTo=0")), /30회차|SIBLING_OF/);
});

test("미공개 분기를 숨기고 공개 뒤에도 선택한 세계선의 사건만 보여준다", async () => {
  assert.deepEqual(await world("?upTo=19&line=branch", 404), { error: "NOT_FOUND" });
  const ordinary = await world("?upTo=30");
  assert.ok(ordinary.worldlines.some((line) => line.slug === "branch"));
  assert.ok(!ordinary.events.some((event) => event.title === branchEvent));
  assert.ok((await world("?upTo=20&line=branch")).events.some((event) => event.title === branchEvent));
});

test("애니판은 자체 데이터와 유효한 회차만 사용한다", async () => {
  const anime = await world("?continuity=anime&upTo=10");
  assert.deepEqual(anime.entities.map((entity) => entity.safe_name), ["[테스트] 애니판 전용 장소"]);
  assert.deepEqual(anime.relationships, []);
  assert.deepEqual(await world("?continuity=anime&upTo=30", 400), { error: "INVALID_SCOPE" });
});

test("미등록 회차와 범위 충돌을 전체 공개로 처리하지 않는다", async () => {
  for (const search of ["?upTo=31", "?upTo=", "?upTo=-1", "?upTo=0&upTo=all"]) {
    assert.deepEqual(await world(search, 400), { error: "INVALID_SCOPE" });
  }
});
