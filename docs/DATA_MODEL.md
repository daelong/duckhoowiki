# 데이터 모델 · 세계관/세계선/시간/인물

## 가장 중요한 구분
- Work: 작품/프랜차이즈의 식별자
- Continuity: 원작, 애니판, 리메이크처럼 서로 다른 정본/각색 기준
- World: 작품 내 공간·차원(인간계/마계 등). 다른 공간이 곧 다른 역사 분기는 아니다.
- Worldline: 동일 continuity 안의 역사적 분기 또는 단일 시간선. 분기형 작품이 아니면 main 하나만 사용.
- Story time: 세계 내부에서 사건이 발생한 순서/시점
- Revelation order: 독자가 해당 사실을 처음 알 수 있는 회차(스포일러 기준)
- Valid time: 소속/적대/동맹 등의 관계가 세계 내부에서 유효한 기간

시간의 절대값이 없으면 상대 순서, 범위, 미상으로 기록한다. 회차 표시 `1화`, `시즌 2 EP.1`, `외전`은 정렬에 직접 사용하지 않고 continuity마다 정한 정수 `sequence`로 매핑한다. 0은 공개 소개용 sentinel이며 정규 회차는 1부터다.

## 초기 관계형 모델
W1-03 [초기 마이그레이션](../supabase/migrations/20261214090000_initial_content.sql)은 작품부터 사건 참여까지 12개 테이블과 UUID 식별자를 생성한다. 나머지 표의 항목은 후속 작업의 설계 계약이다.

| 테이블 | 주요 필드/역할 |
|---|---|
| works | id, slug(unique), title, creator_credit(optional), safe_summary, type, publication_status, safe_aliases 또는 별도 검색 테이블 |
| continuities | id, work_id, slug, safe_label, publication_status; unique(work_id, slug) |
| chapters | id, continuity_id, sequence, label, part_key(optional), part_episode_no(optional), safe_title(optional), source_id(optional); unique(continuity_id, sequence) |
| sources | id, continuity_id, kind, locator, url(optional), rights_status, safe_label, reveal_seq, status |
| entities | id, continuity_id, kind(character/world/organization/location/race/ability/item/rule), safe_name, reveal_seq, source_id, status, canon_status; safe_name 자체도 최초 공개 기준으로 관리 |
| entity_facts | id, continuity_id, entity_id, kind(alias/description/ability/status/etc), value(jsonb), worldline_id(nullable=공통), reveal_seq, source_id, canon_status, status, optional valid_story_from/to |
| relationships | id, continuity_id, from_entity_id, to_entity_id, relation_type, worldline_id(nullable), story_from/to(nullable), reveal_seq, source_id, canon_status, status, note |
| worldlines | id, continuity_id, slug, safe_label, reveal_seq, source_id, canon_status, status; main 기본 |
| events | id, continuity_id, worldline_id(nullable=공통), title, summary, story_order(nullable), story_time_label, time_precision(exact/estimated/relative/unknown), reveal_seq, source_id, canon_status, status |
| worldline_transitions | id, continuity_id, from_line_id, to_line_id, event_id, transition_type(branch/travel/merge/reset), reveal_seq, source_id, status, canon_status |
| event_links | id, continuity_id, from_event_id, to_event_id, kind(before/causes), reveal_seq, source_id, status, canon_status |
| event_participants | id, continuity_id, event_id, entity_id, role, reveal_seq, source_id, status, canon_status |
| [event_locations](../supabase/migrations/20261217090000_event_locations.sql) | id, continuity_id, event_id, location_id, role (location/origin/destination), reveal_seq, source_id, status, canon_status. 생성 열 entity_kind와 복합 FK로 장소만 허용 |
| admin_users | user_id (verified Auth ID), role; server-maintained only |
| reports | id, target_kind, target_id, sanitized_message, status, reason, handled_by, handled_at, created_at. 접수된 사건·관계 제보를 관리한다. |
| cms_revisions | id, table_name, record_id, before_row, after_row, editor_id, action, reason, created_at. 관리자 전용 변경 이력이다. |
| reading_progress (P1) | user_id, continuity_id, sequence; unique pair, 사용자 본인만 접근 |
| bookmarks (P1) | user_id, work_id, created_at; 사용자 본인만 접근 |

세계 계층은 entities(kind=world/location/organization 등)와 relationships(`CONTAINS`, `LOCATED_IN`)로 표현한다. 등장인물 관계는 `ALLY_OF`, `ENEMY_OF`, `SIBLING_OF`, `PARENT_OF`, `MENTOR_OF`, `MEMBER_OF`, `USES_ABILITY` 등을 사용한다. 관계의 방향성과 대칭 여부를 enum 규칙으로 정의한다. 한 쌍에 여러 종류의 관계가 있을 수 있다. 대칭 관계 중복은 정렬한 식별자와 기간/근거 기준으로 방지한다.

W2-05에서 인물의 행동을 나타내는 관계로 `SEEKS`(찾는 사람 → 찾는 대상), `TESTS`(시험을 내는 사람 → 시험 대상), `ACCOMPANIES`(동행하는 사람 → 동행 대상)를 추가했다. 동행만으로 동맹이나 소속을 추정하지 않는다.

### 검수와 철회

- [검수 RPC](../supabase/migrations/20261216090000_cms_review.sql)는 `draft → review → published → archived` 순서와 `review/archived → draft` 전환을 지원한다. `cms_write`는 초안 편집에만 쓰고 `cms_review`가 사유와 함께 상태를 변경한다. 두 함수 모두 서버에서만 호출하며 DB가 관리자 역할을 확인한다.
- 작품 및 설정 기준은 상위 항목부터 공개한다. 각 설정 기준 안에서 출처·개체·세계선·사건 및 연결 대상을 일괄 처리한다. 동일 기준은 복합 FK로 보장하고 공개 상태, 정본, 근거 권리, 공개 순서와 연결 대상을 추가 검증한다. 공개 중인 의존 항목을 남기고 선행 항목만 철회할 수 없다.
- 변경 전후 행은 관리자만 열람한다. 검수 RPC와 초안 편집의 변경 이력은 같은 트랜잭션에 남으며 검증용 미리보기와 실패한 요청은 이력을 남기지 않는다. [제보 처리](../supabase/migrations/20261216081000_reports.sql)는 콘텐츠를 변경하지 않는다.

### 부별 회차와 작품별 공간 구조
- `part_key`와 `part_episode_no`는 선택적이며 `label`은 공식 표시명이다. 부와 부별 숫자가 확인된 기본 회차의 중복은 설정 기준과 부 안에서 검사한다. 번호가 없는 특별편도 고유한 `sequence`를 가진다. 실제 회차는 항상 양수 `sequence`를 사용하므로 표시상 0화와 소개용 `sequence=0`을 구분할 수 있다. `upTo`와 `reveal_seq`는 같은 설정 기준의 `sequence`로 비교한다.
- 설정 기준을 등록하면 소개용 `sequence=0` 행을 자동 생성한다. 일반 회차 선택 목록은 `sequence > 0`만 보여준다. 회차의 근거 출처는 같은 설정 기준에 속해야 하며, 출처를 먼저 등록할 수 있도록 회차의 `source_id`는 등록 시 생략할 수 있다.
- 층은 `location` 개체와 별도 분류·번호 사실로 표현한다. 사건 참여와 공개가 검증된 사건-장소 연결을 함께 조회하면 인물의 방문 기록을 구성할 수 있다. 사건과 장소 연결의 공개 회차는 따로 관리한다. 두 연결 대상은 동일한 설정 기준에 속해야 하며, 조회 시 사건·장소·연결·근거에 공통 정책을 적용한다. [《신의 탑》 모델 적용안](works/TOWER_OF_GOD.md)

### 관계 변화 및 공개 지식
`revealed_at`은 사실을 독자가 알 수 있는 회차이지 관계의 발생 시점이 아니다. 30화에 밝혀진 친남매 사실은 태어날 때부터 유효해도 29화 이전에 표시할 수 없다. 동맹 종료 등 과거 사실의 변경도 기존 공개 행을 덮어쓰지 않는다. 종료 정보가 뒤늦게 밝혀졌다면 그 종료 자체를 별도 공개 회차를 가진 사실/후속 레코드로 관리한다(후속 레코드에 `supersedes_id`를 추가하거나 별도 relationship revision 구조를 선택). 이전 회차 조회에서 당시 알려진 상태를 재구성한다. 현재 공개된 사실의 `valid_to`를 미래 정보를 이용해 노출하거나 필터링하지 않는다.

관리자 초안 데이터를 쓰는 단계에서는 확인하지 못한 공개 시점과 출처를 빈 값으로 보존한다. 근거가 확인되지 않은 개체·사실·관계·사건·세계선에는 내부 `review_note`를 남길 수 있다. 가져오기에서 `reveal_part`가 주어지면 선택한 설정 기준의 회차표에서 정수 `reveal_seq`를 찾는다.

### 불변식/제약
- continuity가 다른 개체·사건·source·세계선을 연결하지 않는다. composite unique/FK(continuity_id,id)를 활용해 DB 수준에서 강제한다.
- status: draft/review/published/archived. canon_status: confirmed/inference/theory/disputed. 기본 공개는 confirmed만; 추론/이론은 명시적 분리 탭을 구현할 때 허용.
- 공개 facts, 관계, 사건 및 연결은 `source_id`, `reveal_seq`, `canon_status`가 필수다. 복합 FK는 같은 설정 기준의 0번 행 또는 등록된 회차만 허용한다. 미공개 출처와 해당 사실보다 늦게 공개된 출처는 공개 근거로 사용할 수 없다. 서버 조회는 출처 철회 및 연결 대상의 현재 공개 상태를 다시 검사한다.
- 설명 하나가 여러 회차 정보를 섞지 않게 원자적 사실 단위로 저장한다. 숨은 정체를 safe_name에 넣지 않는다. 제목·파일명·alt·URL·자료 locator에도 같은 정책. source URL이 미래 내용을 암시하면 후행 회차에서만 표시하거나 중립 locator 사용.
- 세계선이 없는 작품에는 main. 공통 지식과 worldline-specific 지식을 union하되, 다른 분기의 정보를 섞지 않는다. 같은 분기 부모의 사건 상속은 명시적으로 승인된 공통/조상 정보만; 추후 확장. 시간여행·리셋·전환 그래프에는 순환이 가능하므로 일반 세계선 그래프를 무조건 DAG로 가정하지 않는다. 공간 포함 관계의 순환과 confirmed BEFORE의 모순은 검수한다.
- 명시적 story_order가 없는 사건은 '순서 불명'으로 분리. 추정 시간은 명확히 표시. 일부 사건의 상대 선후 관계는 event_links를 사용하되 확정 날짜처럼 표시하지 않는다.
- 공개 여부 변경은 트랜잭션과 의존성 검증 후 반영한다. 초기에는 선행 데이터와 연결 행을 한 번에 공개/철회할 수 있도록 서버 서비스가 검증한다.
- 검색/필터 인덱스 예: continuity_id + status + reveal_seq, events continuity_id/worldline_id/story_order, relationships continuity_id/from_entity_id, to_entity_id; 실제 실행 계획으로 조정. 한국어 작품 제목/별칭은 초기 부분 일치, 필요 시 pg_trgm 검토.
- 작품 카탈로그는 `search_works`로 공개 작품의 제목·안전한 별칭을 부분 검색한다. 작품 유형 필터와 슬러그 커서를 지원한다. 실행 권한은 `service_role`에만 부여한다. [작품 검색 마이그레이션](../supabase/migrations/20261214093000_work_catalog.sql)

## API DTO와 스포일러 scope
입력: work slug, continuity slug, upTo (정수 또는 명시적 all), line(선택). 미설정은 0. DB 쿼리에서 status=published, canon_status=confirmed, reveal_seq<=scope, work/continuity/line 및 source 공개 여부를 확인한다. 관계는 양 끝 entity와 관련 근거가 허용되어야 한다. 캐릭터 이름/별명·소속/시간·소스 제목도 허용된 facts로 조립한다. 원본 행 전체, 미래 건수, 숨김 노드의 ID를 응답에 넣지 않는다.

스포일러는 독자 경험상의 정책이며 사용자가 명시적으로 `all`을 고를 수 있다. 비공개 초안과 관리자 기능은 실제 접근 통제 대상으로 분리한다.

## 예시 시드
[《신의 탑》 로컬 합성 시드](../supabase/fixtures/tower_of_god_demo.sql)는 0회차 개요, 10회차 동료 관계, 20회차 분기, 30회차 별명·관계·과거 사건을 검증한다. 작품 메타데이터 외 인물·회차·관계는 테스트용으로 표시한다. `pnpm db:seed:local`은 로컬 Docker DB에만 적용하며 실제 작품 데이터와 충돌하면 중단한다.
