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

## 초기 관계형 모델 (설계 계약, SQL은 W1-03에서 생성)
모든 ID는 UUID 권장. 공통 created_at/updated_at은 필요에 따라 추가한다. 아래 테이블은 전체 목표이고 W1~W3에 나누어 마이그레이션한다. 실제 필드명은 ADR 기록 후 변경 가능하다.

| 테이블 | 주요 필드/역할 |
|---|---|
| works | id, slug(unique), title, safe_summary, type, publication_status, safe_aliases 또는 별도 검색 테이블 |
| continuities | id, work_id, slug, safe_label, publication_status; unique(work_id, slug) |
| chapters | id, continuity_id, sequence, label, safe_title(optional), source reference; unique(continuity_id, sequence) |
| sources | id, continuity_id, kind, locator, url(optional), rights_status, safe_label, reveal_seq, status |
| entities | id, continuity_id, kind(character/world/organization/location/race/ability/item/rule), safe_name, reveal_seq, source_id, status, canon_status; safe_name 자체도 최초 공개 기준으로 관리 |
| entity_facts | id, continuity_id, entity_id, kind(alias/description/ability/status/etc), value, worldline_id(nullable=공통), reveal_seq, source_id, canon_status, status, optional valid_story_from/to |
| relationships | id, continuity_id, from_entity_id, to_entity_id, relation_type, worldline_id(nullable), story_from/to(nullable), reveal_seq, source_id, canon_status, status, note |
| worldlines | id, continuity_id, slug, safe_label, reveal_seq, source_id, canon_status, status; main 기본 |
| events | id, continuity_id, worldline_id(nullable=공통), title, summary, story_order(nullable), story_time_label, time_precision(exact/estimated/relative/unknown), reveal_seq, source_id, canon_status, status |
| worldline_transitions | id, continuity_id, from_line_id, to_line_id, event_id, transition_type(branch/travel/merge/reset), reveal_seq, source_id, status, canon_status |
| event_links | id, continuity_id, from_event_id, to_event_id, kind(before/causes), reveal_seq, source_id, status, canon_status |
| event_participants | id, continuity_id, event_id, entity_id, role, reveal_seq, source_id, status, canon_status |
| admin_users | user_id (verified Auth ID), role; server-maintained only |
| reports | id, target_kind, target_id, sanitized_message, status, created_at; 접수·처리·보존 정책 |
| content_revisions | id, target_kind, target_id, revision snapshot, actor, action, created_at; private audit, 공개 아님 |
| reading_progress (P1) | user_id, continuity_id, sequence; unique pair, 사용자 본인만 접근 |
| bookmarks (P1) | user_id, work_id, created_at; 사용자 본인만 접근 |

세계 계층은 entities(kind=world/location/organization 등)와 relationships(`CONTAINS`, `LOCATED_IN`)로 표현한다. 등장인물 관계는 `ALLY_OF`, `ENEMY_OF`, `SIBLING_OF`, `PARENT_OF`, `MENTOR_OF`, `MEMBER_OF`, `USES_ABILITY` 등을 사용한다. 관계의 방향성과 대칭 여부를 enum 규칙으로 정의한다. 한 쌍에 여러 종류의 관계가 있을 수 있다. 대칭 관계 중복은 정렬한 식별자와 기간/근거 기준으로 방지한다.

### 관계 변화 및 공개 지식
`revealed_at`은 사실을 독자가 알 수 있는 회차이지 관계의 발생 시점이 아니다. 30화에 밝혀진 친남매 사실은 태어날 때부터 유효해도 29화 이전에 표시할 수 없다. 동맹 종료 등 과거 사실의 변경도 기존 공개 행을 덮어쓰지 않는다. 종료 정보가 뒤늦게 밝혀졌다면 그 종료 자체를 별도 공개 회차를 가진 사실/후속 레코드로 관리한다(후속 레코드에 `supersedes_id`를 추가하거나 별도 relationship revision 구조를 선택). 이전 회차 조회에서 당시 알려진 상태를 재구성한다. 현재 공개된 사실의 `valid_to`를 미래 정보를 이용해 노출하거나 필터링하지 않는다.

### 불변식/제약
- continuity가 다른 개체·사건·source·세계선을 연결하지 않는다. composite unique/FK(continuity_id,id)를 활용해 DB 수준에서 강제한다.
- status: draft/review/published/archived. canon_status: confirmed/inference/theory/disputed. 기본 공개는 confirmed만; 추론/이론은 명시적 분리 탭을 구현할 때 허용.
- 공개 facts, 관계, 사건 및 연결은 source_id와 reveal_seq 필수. 공개 시점 불명은 draft 상태로 유지한다. reveal_seq는 0 또는 등록된 chapter sequence만 허용(트리거/FK+sentinel 설계 중 선택). source의 reveal_seq보다 이른 정보는 공개 금지. 모든 의존 엔티티·근거도 해당 시점에 공개 가능해야 한다.
- 설명 하나가 여러 회차 정보를 섞지 않게 원자적 사실 단위로 저장한다. 숨은 정체를 safe_name에 넣지 않는다. 제목·파일명·alt·URL·자료 locator에도 같은 정책. source URL이 미래 내용을 암시하면 후행 회차에서만 표시하거나 중립 locator 사용.
- 세계선이 없는 작품에는 main. 공통 지식과 worldline-specific 지식을 union하되, 다른 분기의 정보를 섞지 않는다. 같은 분기 부모의 사건 상속은 명시적으로 승인된 공통/조상 정보만; 추후 확장. 시간여행·리셋·전환 그래프에는 순환이 가능하므로 일반 세계선 그래프를 무조건 DAG로 가정하지 않는다. 공간 포함 관계의 순환과 confirmed BEFORE의 모순은 검수한다.
- 명시적 story_order가 없는 사건은 '순서 불명'으로 분리. 추정 시간은 명확히 표시. 일부 사건의 상대 선후 관계는 event_links를 사용하되 확정 날짜처럼 표시하지 않는다.
- 공개 여부 변경은 트랜잭션과 의존성 검증 후 반영한다. 초기에는 선행 데이터와 연결 행을 한 번에 공개/철회할 수 있도록 서버 서비스가 검증한다.
- 검색/필터 인덱스 예: continuity_id + status + reveal_seq, events continuity_id/worldline_id/story_order, relationships continuity_id/from_entity_id, to_entity_id; 실제 실행 계획으로 조정. 한국어 작품 제목/별칭은 초기 부분 일치, 필요 시 pg_trgm 검토.

## API DTO와 스포일러 scope
입력: work slug, continuity slug, upTo (정수 또는 명시적 all), line(선택). 미설정은 0. DB 쿼리에서 status=published, canon_status=confirmed, reveal_seq<=scope, work/continuity/line 및 source 공개 여부를 확인한다. 관계는 양 끝 entity와 관련 근거가 허용되어야 한다. 캐릭터 이름/별명·소속/시간·소스 제목도 허용된 facts로 조립한다. 원본 행 전체, 미래 건수, 숨김 노드의 ID를 응답에 넣지 않는다.

스포일러는 독자 경험상의 정책이며 사용자가 명시적으로 `all`을 고를 수 있다. 비공개 초안과 관리자 기능은 실제 접근 통제 대상으로 분리한다.

## 예시 시드
`data/examples/demo-world.json`의 가상 작품 '잊혀진 왕국'은 3화 동료, 30화 친남매, 15화 세계선 분기를 테스트한다. 데이터는 설계 예시이며 현재 SQL seed나 실제 DB에 적용된 것은 아니다. Codex가 W1-04에서 검증된 JSON importer/SQL seed로 변환한다.
