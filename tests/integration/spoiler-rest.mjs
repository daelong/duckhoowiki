import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import test from "node:test";

const origin = new URL(process.env.DUCKHOO_TEST_APP_URL ?? "http://127.0.0.1:3000");
assert.ok(origin.protocol === "http:" && ["localhost", "127.0.0.1", "[::1]"].includes(origin.hostname));

async function world(search = "", status = 200) {
  const response = await fetch(new URL(`/api/works/tower-of-god/world${search}`, origin));
  const body = await response.json();
  assert.equal(response.status, status, `${search}: ${JSON.stringify(body)}`);
  assert.match(response.headers.get("cache-control") ?? "", /\bprivate\b.*\bno-store\b/);
  return body;
}

const secretAlias = "[테스트] 30회차 별명";
const secretEvent = "[테스트] 30회차에 밝혀지는 과거 사건";
const branchEvent = "[테스트] 분기 전용 사건";

function characterRelations(data) {
  const otherRelations = new Set(["CONTAINS", "LOCATED_IN", "MEMBER_OF", "USES_ABILITY"]);
  return data.relationships.map((relation) => relation.relation_type)
    .filter((type) => !otherRelations.has(type));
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
  assert.deepEqual(characterRelations(overview), []);
  assert.deepEqual(overview.events, []);
});

test("10회차에는 인물 간 동료 관계가 보이고 30회차 정보는 응답에서 제외된다", async () => {
  const midpoint = await world("?upTo=10");
  assert.deepEqual(characterRelations(midpoint), ["ALLY_OF"]);
  assert.ok(midpoint.entities.every((entity) => entity.reveal_seq <= 10));
  assert.ok(midpoint.sources.every((source) => source.reveal_seq <= 10));
  assert.doesNotMatch(JSON.stringify(midpoint), /30회차|SIBLING_OF|철회 인물|비공개 초안/);
});

test("29회차에는 숨겨진 별명과 과거 사건이 30회차에서 공개된다", async () => {
  const before = await world("?upTo=29");
  assert.ok(!before.facts.some((fact) => fact.value === secretAlias));
  assert.ok(!before.events.some((event) => event.title === secretEvent));

  const after = await world("?upTo=30");
  assert.deepEqual(characterRelations(after), ["ALLY_OF", "SIBLING_OF"]);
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

test("백과의 별칭·소속·분류와 각 출처는 정해진 공개 순서에만 응답한다", async () => {
  const [overview, beforeEarly, early, beforeLate, late] = await Promise.all(
    [0, 9, 10, 29, 30].map((sequence) => world(`?upTo=${sequence}`)),
  );
  const entity = (name) => late.entities.find((row) => row.safe_name === `[테스트] ${name}`);
  const explorer = entity("인물 A");
  const team = entity("탐사대");
  const family = entity("은빛 집단");
  const shinsu = entity("신수 기초 규칙");
  const ability = entity("흐름 감지");
  const position = entity("관측 담당");
  assert.ok(explorer && team && family && shinsu && ability && position);

  function fact(data, owner, kind, value) {
    return data.facts.find((row) => row.entity_id === owner.id && row.kind === kind && row.value === value);
  }

  function link(data, from, to, type) {
    return data.relationships.find((row) => row.from_entity_id === from.id && row.to_entity_id === to.id && row.relation_type === type);
  }

  function expectEvidence(data, row, seq, label) {
    assert.equal(row?.reveal_seq, seq);
    const source = data.sources.find((item) => item.id === row.source_id);
    assert.equal(source?.reveal_seq, seq);
    assert.equal(source?.safe_label, `[테스트] ${label}`);
  }

  for (const data of [overview, beforeEarly]) {
    const body = JSON.stringify(data);
    assert.doesNotMatch(body, /길잡이 A|탐사 기록 근거|탐사대 소속 근거|은빛 집단/);
    assert.ok(!body.includes(explorer.id) && !body.includes(team.id));
  }
  expectEvidence(early, fact(early, explorer, "alias", "[테스트] 길잡이 A"), 10, "탐사 기록 근거");
  expectEvidence(early, link(early, explorer, team, "MEMBER_OF"), 10, "탐사대 소속 근거");
  expectEvidence(early, fact(early, team, "organization_kind", "faction"), 10, "탐사 기록 근거");
  expectEvidence(early, fact(early, shinsu, "rule_kind", "shinsu"), 10, "탐사 기록 근거");
  assert.ok(early.entities.some((row) => row.id === family.id));

  const lateMembership = link(late, explorer, family, "MEMBER_OF");
  expectEvidence(late, lateMembership, 30, "은빛 집단 소속 근거");
  for (const data of [early, beforeLate]) {
    const body = JSON.stringify(data);
    assert.doesNotMatch(body, /30회차 별명|30회차 관계 근거|은빛 집단 소속 근거|관측과 감지 근거|흐름 감지|관측 담당/);
    assert.ok(!body.includes(lateMembership.id) && !body.includes(lateMembership.source_id) && !body.includes(ability.id));
    assert.equal(fact(data, family, "organization_kind", "family"), undefined);
    assert.equal(link(data, explorer, family, "MEMBER_OF"), undefined);
  }
  expectEvidence(late, fact(late, explorer, "alias", secretAlias), 30, "30회차 관계 근거");
  expectEvidence(late, fact(late, family, "organization_kind", "family"), 30, "은빛 집단 소속 근거");
  expectEvidence(late, fact(late, explorer, "position", "[테스트] 관측 담당"), 30, "관측과 감지 근거");
  expectEvidence(late, fact(late, position, "rule_kind", "position"), 30, "관측과 감지 근거");
  expectEvidence(late, link(late, explorer, ability, "USES_ABILITY"), 30, "관측과 감지 근거");
});

test("전체 보기도 추론·초안·철회 근거·숨은 관계 끝점을 반환하지 않는다", async () => {
  const complete = await world("?upTo=all");
  assert.equal(complete.scope.upTo, "all");
  assert.ok(complete.facts.some((fact) => fact.value === secretAlias));
  assert.doesNotMatch(JSON.stringify(complete), /미확정 가설|비공개 초안|철회된 근거|철회 인물|숨은 소속 근거/);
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
  assert.deepEqual(anime.entities.map((entity) => entity.safe_name), ["[테스트] 애니판 전용 장소", "[테스트] 인물 A"]);
  const original = await world("?continuity=original&upTo=10");
  const animeCharacter = anime.entities.find((entity) => entity.kind === "character");
  assert.ok(!original.entities.some((entity) => entity.id === animeCharacter.id));
  assert.ok(anime.facts.some((fact) => fact.entity_id === animeCharacter.id && fact.value === "[테스트] 애니판 별칭"));
  assert.doesNotMatch(JSON.stringify(anime), /길잡이 A|탐사대|탐사 기록 근거/);
  assert.doesNotMatch(JSON.stringify(original), /애니판 별칭|애니판 인물 근거/);
  assert.deepEqual(anime.relationships, []);
  assert.deepEqual(await world("?continuity=anime&upTo=30", 400), { error: "INVALID_SCOPE" });
});

test("미등록 회차와 범위 충돌을 전체 공개로 처리하지 않는다", async () => {
  for (const search of ["?upTo=31", "?upTo=", "?upTo=-1", "?upTo=0&upTo=all"]) {
    assert.deepEqual(await world(search, 400), { error: "INVALID_SCOPE" });
  }
});

async function graph(search = "", status = 200) {
  const response = await fetch(new URL(`/api/works/tower-of-god/relationships${search}`, origin));
  const body = await response.json();
  assert.equal(response.status, status, `${search}: ${JSON.stringify(body)}`);
  assert.match(response.headers.get("cache-control") ?? "", /\bprivate\b.*\bno-store\b/);
  return body;
}

test("관계도는 0·10·29·30회차의 직접 연결과 근거만 반환한다", async () => {
  const [zero, early, boundary, late] = await Promise.all([graph(), ...[10, 29, 30].map((n) => graph(`?upTo=${n}`))]);
  assert.equal(zero.scope.upTo, 0);
  assert.doesNotMatch(JSON.stringify(zero), /인물 A|10회차 사건/);
  for (const data of [early, boundary]) {
    assert.deepEqual(new Set(data.edges.map(({ type }) => type)), new Set(["ALLY_OF", "MEMBER_OF"]));
    assert.doesNotMatch(JSON.stringify(data), /SIBLING_OF|30회차 관계 근거|은빛 집단 소속 근거|상층 기록실|과거 사건/);
  }
  assert.ok(late.edges.some(({ type, evidence }) => type === "SIBLING_OF" && evidence.source.safe_label.includes("30회차 관계 근거")));
  assert.ok(late.nodes.some(({ kind }) => kind === "family"));
  assert.ok(late.edges.every(({ from, to }) => late.focus === from || late.focus === to));
  assert.ok(late.edges.every(({ from, to }) => [from, to].every((id) => late.nodes.some((node) => node.id === id))));
  assert.doesNotMatch(JSON.stringify(late), /비공개 초안|근거 철회 인물|숨은 소속 근거|분기 전용 사건/);

  const filtered = await graph(`?upTo=30&focus=${late.focus}&type=SIBLING_OF`);
  assert.deepEqual(filtered.edges.map(({ type }) => type), ["SIBLING_OF"]);
  assert.equal(filtered.nodes.length, 2);
  assert.doesNotMatch(JSON.stringify(await graph("?upTo=10")), /SIBLING_OF|30회차 관계 근거/);
});

test("관계도는 없는 중심과 숨은 중심을 구분하지 않고 설정 기준과 분기를 분리한다", async () => {
  const early = await graph("?upTo=10");
  const late = await graph("?upTo=30");
  const futureEvent = late.choices.find(({ name }) => name === secretEvent);
  assert.ok(futureEvent);
  const missing = await graph("?upTo=10&focus=00000000-0000-4000-8000-000000000000", 404);
  assert.deepEqual(await graph(`?upTo=10&focus=${encodeURIComponent(futureEvent.id)}`, 404), missing);
  assert.deepEqual(await graph(`?continuity=anime&upTo=10&focus=${early.focus}`, 404), missing);
  assert.deepEqual(await graph("?continuity=original-kr", 404), missing);
  assert.deepEqual(await graph("?upTo=19&line=branch", 404), missing);
  const branch = await graph("?upTo=20&line=branch");
  assert.ok(branch.choices.some(({ name }) => name === branchEvent));
  assert.deepEqual((await graph("?continuity=anime&upTo=10")).edges, []);

  for (const invalid of ["?type=UNKNOWN", "?upTo=31", "?upTo=0&upTo=all", "?focus=private"]) {
    assert.deepEqual(await graph(invalid, 400), { error: "INVALID_SCOPE" });
  }
  assert.doesNotMatch(JSON.stringify(await graph("?upTo=all")), /비공개 초안|근거 철회 인물|숨은 소속 근거/);
});

async function timeline(search = "", status = 200) {
  const response = await fetch(new URL(`/api/works/tower-of-god/timeline${search}`, origin));
  assert.equal(response.status, status, search);
  assert.match(response.headers.get("cache-control") ?? "", /\bprivate\b.*\bno-store\b/);
  return response.json();
}

test("사건은 공개 회차로 제한한 뒤 발생순과 공개순으로 정렬하고 나중에 밝혀진 참여를 제외한다", async () => {
  const intro = await timeline();
  assert.equal(intro.scope.upTo, 0);
  assert.deepEqual(intro.events, []);
  assert.deepEqual(intro.characters, []);
  const late = await timeline("?upTo=30");
  assert.deepEqual(late.events.map((row) => row.story_order), [-5, 10]);
  const release = await timeline("?upTo=30&order=release");
  assert.deepEqual(release.events.map((row) => row.story_order), [10, -5]);
  assert.doesNotMatch(JSON.stringify(release), /분기 전용 사건|비공개 초안|근거 철회 인물/);
  const actor = late.events[0].participants[0].id;
  const upper = late.events[0].places[0].floor.id;
  for (const n of [10, 29]) {
    const early = await timeline(`?upTo=${n}`);
    assert.equal(early.events.length, 1);
    assert.deepEqual(early.events[0].participants, []);
    assert.equal(early.events[0].places[0].floor.number, 2);
    assert.doesNotMatch(JSON.stringify(early), /상층|과거 사건|후행 층·장소 근거/);
    assert.ok(!JSON.stringify(early).includes(upper));
    assert.deepEqual((await timeline(`?upTo=${n}&character=${actor}`)).events, []);
    assert.deepEqual(await timeline(`?upTo=${n}&location=${upper}`, 404), { error: "NOT_FOUND" });
  }
  const visits = await timeline(`?upTo=30&character=${actor}`);
  assert.deepEqual(visits.events.map((row) => row.places[0].floor.number), [7, 2]);
  assert.equal(visits.events[1].participants[0].evidence.revealSequence, 30);
  assert.equal((await timeline(`?upTo=30&location=${upper}`)).events.length, 1);
});

test("방문 기록은 설정 기준과 세계선을 섞지 않고 존재하지 않는 선택과 잘못된 범위를 구분한다", async () => {
  const branch = await timeline("?line=branch&upTo=20");
  const actor = branch.events.find((row) => row.title === branchEvent).participants[0].id;
  const visits = await timeline(`?line=branch&upTo=20&character=${actor}`);
  assert.deepEqual(visits.events.map((row) => row.title), [branchEvent]);
  assert.deepEqual((await timeline(`?upTo=20&character=${actor}`)).events, []);
  assert.deepEqual((await timeline("?continuity=anime&upTo=10")).events, []);
  for (const invalid of ["?upTo=31", "?upTo=10&upTo=30", "?order=invalid", "?location=abc"]) {
    assert.deepEqual(await timeline(invalid, 400), { error: "INVALID_SCOPE" });
  }
  for (const missing of ["?line=branch&upTo=19", `?continuity=anime&upTo=10&character=${actor}`, `?character=${actor}`]) {
    assert.deepEqual(await timeline(missing, 404), { error: "NOT_FOUND" });
  }
});

async function worldlines(search = "", status = 200) {
  const response = await fetch(new URL(`/api/works/tower-of-god/worldlines${search}`, origin));
  assert.equal(response.status, status, search);
  assert.match(response.headers.get("cache-control") ?? "", /\bprivate\b.*\bno-store\b/);
  return response.json();
}

test("세계선 전이와 사건 및 순환 경로는 전이 공개 회차부터 보인다", async () => {
  const overview = await worldlines();
  assert.deepEqual(overview.scope, { continuity: "original", upTo: 0, line: null });
  assert.deepEqual(overview.worldlines.map((item) => item.slug), ["main"]);
  const before = await worldlines("?upTo=19");
  assert.deepEqual(before.events, []);
  assert.deepEqual(before.transitions, []);
  assert.deepEqual(before.sources, overview.sources);
  const split = await worldlines("?upTo=20");
  assert.deepEqual(split.worldlines.map((item) => item.slug), ["main", "branch"]);
  assert.equal(split.transitions.length, 1);
  assert.equal(split.transitions[0].transition_type, "branch");
  assert.equal(split.transitions[0].cyclic, false);
  assert.deepEqual(split.events.map((e) => e.title), ["[테스트] 10회차 사건"]);
  assert.equal(split.transitions[0].event_id, split.events[0].id);
  const after = await worldlines("?upTo=30&line=branch");
  assert.equal(after.scope.line, "branch");
  assert.deepEqual(after.transitions.map((edge) => edge.transition_type), ["branch", "travel"]);
  assert.ok(after.transitions.every((edge) => edge.cyclic));
  assert.equal(after.transitions[1].from_line_id, after.transitions[0].to_line_id);
  assert.equal(after.transitions[1].to_line_id, after.transitions[0].from_line_id);
  const serialized = JSON.stringify(await worldlines("?upTo=29"));
  assert.doesNotMatch(serialized, /과거 사건|세계선 이동 근거|travel/);
  assert.ok(!serialized.includes(after.transitions[1].source_id) && !serialized.includes(after.transitions[1].id));
  const all = await worldlines("?upTo=all");
  assert.deepEqual(all.transitions, after.transitions);
  assert.doesNotMatch(JSON.stringify(all), /철회된 근거|미공개 전이 근거|분기 전용 사건|review_note|reset|merge/);
});

test("설정 기준, 미래·없는 세계선, 잘못된 회차와 중복 필터를 분리한다", async () => {
  const anime = await worldlines("?continuity=anime&upTo=all");
  assert.deepEqual(anime.worldlines.map((item) => item.safe_label), ["[테스트] 애니판 세계선"]);
  assert.deepEqual(anime.transitions, []);
  assert.deepEqual(anime.events, []);
  assert.doesNotMatch(JSON.stringify(anime), /분기|세계선 이동|기본 세계선/);
  for (const missing of ["?line=branch&upTo=19", "?line=missing&upTo=all", "?continuity=anime&line=branch&upTo=all", "?continuity=missing"]) {
    assert.deepEqual(await worldlines(missing, 404), { error: "NOT_FOUND" });
  }
  for (const invalid of ["?upTo=31", "?upTo=-1", "?upTo=20&upTo=all", "?line=main&line=branch", "?continuity=anime&upTo=20"]) {
    assert.deepEqual(await worldlines(invalid, 400), { error: "INVALID_SCOPE" });
  }
});

// Match pg_temp.w104_id in tower_of_god_demo.sql, including records no public API should ever return.
function demoId(key) {
  const hex = createHash("md5").update(`duckhoowiki-w104-tower-of-god:${key}`).digest("hex");
  return hex.replace(/^(........)(....)(....)(....)(............)$/, "$1-$2-$3-$4-$5");
}

test("네 API 모두 전체 공개 이후에도 초안·철회 ID와 회차를 낮춘 뒤의 미래 참조를 숨긴다", async () => {
  const hidden = [
    "draft", "withdrawn-entity", "source-archived", "hidden-end", "encycl-draft-team", "encycl-hidden-member",
    "transition-draft", "transition-source-draft", "transition-withdrawn",
  ];
  const future = [
    "tower-late", "tower-archive", "tower-late-30", "alias-30", "alliance-end-30", "c", "siblings", "source-30", "event-30",
    "event-10-participant", "event-30-participant", "event-30-location", "transition-travel", "transition-source-30",
  ];
  for (const read of [world, graph, timeline, worldlines]) {
    const all = JSON.stringify(await read("?upTo=all"));
    assert.ok(all.includes(demoId("event-30")), read.name);
    assert.doesNotMatch(all, /비공개 초안|철회된 근거|근거 철회 인물|숨은 소속 근거|미공개 전이 근거/);
    const reduced = JSON.stringify(await read("?upTo=29"));
    for (const key of hidden) assert.ok(!all.includes(demoId(key)), `${read.name}: ${key}`);
    for (const key of [...hidden, ...future]) assert.ok(!reduced.includes(demoId(key)), `${read.name}: ${key}`);
  }
});

test("관계도 검색의 후보·건수·잘림 표시로 미공개 장소의 존재를 추측할 수 없다", async () => {
  const query = encodeURIComponent("상층 기록실");
  const visible = await graph(`?upTo=30&q=${query}`);
  assert.deepEqual(visible.choices.map(({ id }) => id), [demoId("tower-archive")]);
  for (const upTo of [29, 10, 0]) {
    const hidden = await graph(`?upTo=${upTo}&q=${query}`);
    assert.deepEqual(hidden, await graph(`?upTo=${upTo}&q=no-such-place`));
    assert.deepEqual(hidden.choices, []);
    assert.equal(hidden.moreChoices, false);
    assert.equal(hidden.truncated, false);
  }
});

test("네 API 모두 중복 설정 기준과 부별 표시명을 공개 범위로 받아들이지 않는다", async () => {
  for (const read of [world, graph, timeline, worldlines]) {
    for (const search of ["?continuity=anime&continuity=original&upTo=all", "?upTo=1부%201화"]) {
      assert.deepEqual(await read(search, 400), { error: "INVALID_SCOPE" });
    }
  }
});
