# AI 확장 — MVP 이후

## 목표
1. 운영자가 세계관 데이터를 더 빠르고 정확하게 구축하도록 도움.
2. 독자가 정해진 회차까지의 세계관을 자연어로 질문하도록 지원.
3. 근거·설정 기준·시간·세계선에 기반해 복합 관계를 탐색.

초기 AI는 Next.js 서버 모듈/작업으로 충분한지 먼저 검토한다. Python/FastAPI, LangGraph, Neo4j, MCP는 독립적인 AI 처리/복합 실행/성능 병목/재사용 도구라는 필요가 확인될 때만 도입한다. GraphRAG는 그래프 검색과 근거를 결합하는 설계이며 특정 DB 설치만으로 구현되는 것이 아니다.

## AI Knowledge Extraction
입력: 운영자가 작성한 허용된 짧은 메모, continuity, 공개 회차, source ID → structured output(개체·관계·사건·근거 span·확신/불명) → schema 검증 → entity resolution 후보 → 중복/충돌/시간/출처/권리 검증 → 관리자 리뷰 → 승인·DB 반영 → 인덱스 갱신.
- 기존 개체 식별자와 별칭을 제시하되 후행 공개 정보에 대한 정책을 유지한다. 같은 이름을 동일 인물로 자동 단정하지 않는다.
- LLM은 published content를 직접 수정할 수 없다. 검토 전 후보는 draft. 원문 복제 및 불명확한 권리 자료의 외부 모델 전달 금지.
- 각 추출 작업에 실행 ID/입력 해시/모델·프롬프트 버전/결과/오류/비용. 재시도에도 중복 공개 방지. source span은 필요한 짧은 범위만 관리.

## AI Q&A 파이프라인
질문 + work/continuity + upTo + line → 입력 검증/예산 → 질문 유형 및 entity 후보 → 서버 scope filter가 적용된 구조 검색/벡터 검색 → 관계 경로 및 근거 조립 → LLM 답변 → 출처 검증/스포일러 검사 → 응답/feedback.
- 정보 질문: entity facts 조회. 관계 질문: 제한된 graph traversal. 시간 질문: story/reveal 순서 및 사건 links. 세계관 개념: vector/keyword 검색. 복합 질문: hybrid.
- pgvector에 approved atom/chunk, source ID, reveal_seq, continuity, embedding model/version/hash 저장. 같은 임베딩 모델 사용, 철회/수정 시 검색 결과 동기화. 필터는 top-k 결과 뒤에만 적용하지 말고 검색 단계에서 적용하며 recall을 평가한다.
- 초기에는 PostgreSQL recursive CTE/edge query를 활용한다. 복잡한 탐색 성능과 개발 복잡도가 문제일 때 Neo4j projection 검토. DB 2개 도입 시 Postgres를 authoritative source로 두고 outbox/rebuild/삭제 동기화 설계.
- 허용된 evidence ID를 답변에 연결하고 출처를 확인할 수 있게 한다. 없는 근거를 발명하지 않는다. 확인 가능한 근거가 없으면 보류한다. 관계 경로 존재가 인과관계를 의미하지 않는다.
- 모델의 사전 학습 지식 때문에 서버 필터링만으로 유출이 완전히 방지되지는 않는다. 허용 근거를 벗어난 문장 검사, 안전한 짧은 답변 fallback, 고위험 질문에 abstain, 테스트 및 운영 검토. 평가 전 완벽한 스포일러 차단을 약속하지 않는다.
- scope 변경 시 채팅 기록/요약도 폐기하거나 다시 검증한다. AI 도구에는 서버가 고정한 scope를 전달하고 LLM이 변경할 수 없게 한다. SQL은 parameterized; 자유 SQL/쓰기 도구/무단 웹 검색 미허용.

## Harness
질문 분류, retrieval routing, read-only tools, 제한된 실행 루프, timeout/retry/backoff, rate/token/cost budget, trace, output/schema/evidence validation, fallback 및 사용자 피드백. AI 지식 추출의 human approval은 필수. 처음에는 명시적 함수 파이프라인, 복잡한 상태 전이가 필요할 때 LangGraph 등 검토. MCP는 여러 앱에서 동일 지식 도구를 공유해야 할 때 선택.

## Offline Eval
작품별 직접 검수한 질문/기대 근거, 회차별 허용/금지 사실, 관계 경로, 사건 순서, 추출 레이블을 구축한다. 초기 30~50문제, 이후 100문제 이상은 목표. 개발/holdout을 분리하고 질문이 평가 정답을 포함하지 않도록 한다.

| 평가 | 지표 |
|---|---|
| 추출 | Entity/Relation precision, recall, F1; entity resolution accuracy |
| 검색 | Recall@K, MRR, 다단계 경로 정확도 |
| 시간 | 공개순/세계관 순서 정확성, unknown 판단 |
| 답변 | Correctness, groundedness, citation validity, abstention |
| 안전 | 스포일러 유출/다른 continuity 혼동/초안 노출률 |
| 운영 | 비용/질문, p50/p95 지연, 오류율 |

고정 데이터셋으로 LLM only(비교 통제), vector RAG, structured graph, hybrid/temporal retrieval 비교. 동일 문제와 모델/비용 조건에서 비교하고 수치를 만들어내지 않는다. 코드 검증과 사람 검수 병행, LLM judge는 루브릭/보정/오류 검토가 필요.

## Online Eval / LLMOps
실제 공개 AI 베타 요청 중 개인정보 최소화한 trace/feedback 샘플을 검수. 잘못된 답변은 사용자 식별 정보 제거 후 검수된 회귀 케이스로 추가. Langfuse 등에 모델·프롬프트·retrieval trace, 실행 비용·오류·지연을 기록한다. 공개 AI 기능은 feature flag, 이용량/일일 비용 제한, 차단·롤백, 원문 저장 여부 및 보존 정책이 먼저다. 운영 지표는 실제 관측과 가상 실험을 명확히 구분한다.
