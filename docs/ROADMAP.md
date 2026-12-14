# 개발 로드맵 — 4주 MVP + 4주 AI 확장

주당 10~15시간의 1인 개발을 가정한 목표다. 권리 검토와 콘텐츠 구축은 별도 병행 작업이며 4주 내 공개를 보장하지 않는다. W1~W4에서 P0 최소 동작을 구현하고, 실제 사용자 반응/출시 게이트를 충족한 뒤 W5로 넘어간다. 각 ID는 하나의 검증 가능한 작업 단위로 진행한다. 필요하면 주차를 늘린다.

## Week 1 — Foundation & Content Modeling (v0.1.0)
| ID | 작업 | 완료 조건 |
|---|---|---|
| W1-01 | 제품·범위 확정, 작품 선정/권리 검토 계획, 기술 ADR | P0/P1 구분, 초기 가상 작품 및 실제 베타 작품 후보, 안전한 자료 사용 원칙, acceptance 기준 문서화 |
| W1-02 | Next.js + TypeScript + pnpm + Tailwind + 기본 UI 및 CI | 로컬 앱 실행, lint/typecheck/test/build 성공 또는 차단 명시, lockfile/env 예시, CI 설정 |
| W1-03 | Supabase 로컬 구성·마이그레이션·초기 데이터 모델 | works/continuities/chapters/sources/entities/facts 등 기본 스키마, 제약 및 접근 차단 테스트 |
| W1-04 | 가상 데이터 import/seed 및 서버 scope 정책 | demo fixture 재현, 잘못된 참조 거부, 서버 조회에서 0/10/30 회차 구분, 직접 REST 접근 차단 |
| W1-05 | 홈/작품 검색/작품 상세 기본 화면 | 공개 작품 검색·상세 탐색, 안전한 기본 개요, 모바일, E2E |

## Week 2 — World Explorer & Admin CMS (v0.2.0)
| ID | 작업 | 완료 조건 |
|---|---|---|
| W2-01 | 세계관 백과 및 구조도 | 세계/공간/조직 계층 탐색, 항목 상세·근거, 잘못된 순환 검증 |
| W2-02 | 등장인물 및 조직 백과 | 시점별 프로필·별명·소속, 상세 간 링크, 미래 속성 미노출 |
| W2-03 | Supabase Auth 및 관리자 권한 | 검증된 관리자만 CMS/API 접근, 비관리자/익명 쓰기 거부, SSR 인증 테스트 |
| W2-04 | CMS 데이터 편집, 출처 및 JSON import | 초안 CRUD, dry-run 검증, 트랜잭션 import, 출처 필수, 오류 표시 |
| W2-05 | 검수·공개·철회·수정 이력 | 승인된 레코드만 공개, 의존성 검증, 철회 반영, 관리자 미리보기, 제보 관리 기본 |

## Week 3 — Interactive Graph & Timeline (v0.3.0)
| ID | 작업 | 완료 조건 |
|---|---|---|
| W3-01 | 인물 관계도 | React Flow 1-hop, 관계 라벨·필터·줌·선택, 모바일 목록 대체, 서버 양 끝 scope 검증 |
| W3-02 | 사건 타임라인 | story order / revelation order 전환, 추정/불명 별도 표시, 인물/출처 링크 |
| W3-03 | 세계선 탐색 | 단일/분기형, 전이 타입과 사건, 세계선 필터, 전환/분기/순환 사례 표현, 서로 다른 continuity 분리 |
| W3-04 | 회차/설정 기준 전역 scope UI | 기본 0, 선택 및 로컬 저장, 전체 보기 opt-in, 요청 취소/캐시 리셋, URL 공유 시 동일 범위 |
| W3-05 | 스포일러·그래프·시간 회귀 테스트 | 10화/30화 남매 사실, 초안/미공개 별칭, 다른 세계선·설정 기준, SSR/API/SEO/캐시, 접근성 테스트 |

## Week 4 — Public Beta & Operations (v1.0.0-beta)
| ID | 작업 | 완료 조건 |
|---|---|---|
| W4-01 | 콘텐츠 보강 및 품질 검수 | 권리 검토된 공개 작품 1개, 핵심 인물/관계/사건 출처 검증, 저작권 미확인 자료 제외 |
| W4-02 | 모바일 UX 및 SEO | 안전한 작품 메타/OG/sitemap/canonical, 미공개 noindex 및 접근 차단, 모바일/키보드/성능 점검 |
| W4-03 | 제보, 제품 지표, 운영 정책 | 제보 검증·rate limit, 관리자 처리, 최소 분석 이벤트, 개인정보·문의 정책 및 보존 기간 |
| W4-04 | Preview/Production 배포 | Vercel 환경 분리, 운영 Supabase migration 승인, 백업/복구 및 rollback 문서, 비밀 검사, smoke tests |
| W4-05 | 베타 사용성 검증 및 출시 판정 | 자발적 사용자 테스트, blocker 해결, 출시 체크리스트, README/데모/기준선 기록. 미충족 시 공개 연기 |

## Week 5 — AI Knowledge Ingestion (v1.1.0)
| ID | 작업 | 완료 조건 |
|---|---|---|
| W5-01 | AI 확장 범위·LLM provider·예산 및 평가 설계 | 수작업 비용/오류 baseline, 스키마, 예산, 권리·개인정보 원칙 |
| W5-02 | 근거 기반 구조화 추출 | 허용된 메모에서 개체/관계/사건 후보, source span/회차, Zod 검증, 오류 처리 |
| W5-03 | Entity Resolution | 이름·별칭 후보 매칭, 동명이인·다른 continuity 혼동 방지, 낮은 확신은 수동 검토 |
| W5-04 | 관리자 승인·재시도·idempotency | AI 초안만 생성, 승인 후 트랜잭션 공개, 중복 작업 방지, 비용/토큰 제한 |
| W5-05 | Extraction Offline Eval | entity/relation F1, 근거 정확성, 수작업 대비 시간, 실패 사례 기록 |

## Week 6 — Spoiler-aware RAG & AI Q&A (v1.2.0)
| ID | 작업 | 완료 조건 |
|---|---|---|
| W6-01 | Q&A 데이터 및 pgvector | 승인된 원자적 자료 chunk, 임베딩 버전/해시/출처/회차, 철회 시 재색인 |
| W6-02 | 검색 및 Context Assembly | 키워드/벡터 검색, scope 사전 필터, 토큰 예산, 근거 ID |
| W6-03 | 출처 기반 AI 질문 API | grounded answer/abstain, 인용 검증, timeout/limit, prompt injection 대응 |
| W6-04 | AI 질문 화면 | 작품 및 회차 고정, 인용 이동, 질문당 제한, 회차 전환 시 대화 리셋/재검증 |
| W6-05 | Q&A Offline Eval | 정확성/근거/스포일러 누출/비용 측정, 실패 시 공개하지 않음 |

## Week 7 — Graph Retrieval & Harness (v1.3.0)
| ID | 작업 | 완료 조건 |
|---|---|---|
| W7-01 | 구조화 검색 도구 | parameterized graph query, 관계 1~3-hop 제한, SQL recursive CTE 등 비교 |
| W7-02 | GraphRAG 비교 | vector vs graph vs hybrid, 고정 평가셋, Neo4j 도입 여부 ADR(필요할 때만) |
| W7-03 | 질문 라우팅/Harness | 정보/관계/시간 질문별 read-only tool 선택, 실행 횟수 제한, 상태 및 실패 처리 |
| W7-04 | 복선 및 추론 답변 | 공식·추론·가설 구분, 근거 부족 시 보류, 인과관계 과잉 추론 금지 |
| W7-05 | 안전 및 경로 평가 | 모든 노드/관계 scope 검사, 미래 별칭/미공개 경로 차단, 비용·지연·품질 비교 |

## Week 8 — AI Evaluation & LLMOps (v1.4.0)
| ID | 작업 | 완료 조건 |
|---|---|---|
| W8-01 | Langfuse 또는 동급 tracing | 입력 최소화, tool/retrieval/latency/cost trace, 보존·접근 정책 |
| W8-02 | Online Eval 및 사용자 피드백 | 자발적 피드백 및 샘플 검토, 오류 유형·스포일러 탐지, 개인정보 최소화 |
| W8-03 | Regression & 개선 | 검수된 실제 실패→offline dataset, 이전 버전 비교, holdout 분리 |
| W8-04 | 제한적 AI 베타 운영 | 사용자/일일 비용 한도, 장애 fallback, feature flag/rollback, 공개 게이트 |
| W8-05 | 제품 및 기술 성과 정리 | 실제 사용 지표·정확도·비용·학습 내용, 포트폴리오, 다음 기능 우선순위 |

## 주차와 별개로 진행할 콘텐츠 트랙
- C01: 대상 선정, 정본/권리 자료 목록.
- C02: 작품 기본·세계관/세력 분류 및 초기 10~20회차 메모.
- C03: 인물·관계·사건·세계선의 원자적 사실과 근거 입력.
- C04: 교차 검수, 스포일러·정본/추론 확인, 공개/수정 이력.
- C05: 실제 오류 제보·신규 회차 반영. 필요한 경우 출시를 늦추고 내용 품질을 확보한다.
