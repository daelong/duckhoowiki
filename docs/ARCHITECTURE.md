# 아키텍처 및 기술스택

## 기본 결정
1인 운영과 빠른 공개를 위해 하나의 Next.js 애플리케이션 + Supabase를 선택한다. 초기에 백엔드 분리/멀티 DB 동기화/AI 인프라가 필요하지 않다.

| 영역 | 선택 | 이유 |
|---|---|---|
| Web/Backend | Next.js App Router, TypeScript | SSR, 라우팅, 서버 API, 한 코드베이스 |
| 스타일 | Tailwind CSS, shadcn/ui | 일관성, 접근성, 빠른 UI 구성 |
| 관계/세계선 | @xyflow/react(React Flow) | 노드/엣지 인터랙션 |
| Layout | ELK.js (W3에서 필요 시) | 계층/분기 자동 배치; 소규모는 단순 배치 |
| Timeline | React/CSS | 라이브러리 없이 읽기 좋은 카드/목록 |
| DB/Auth | Supabase PostgreSQL/Auth | 관계 데이터, 관리 인증 |
| SQL | Supabase CLI migration | 스키마 버전 관리, 로컬 재현 |
| Validation | Zod | API, 입력, import 계약 |
| Toolchain | pnpm, TypeScript strict, ESLint, Prettier | 재현성, 정적 검증 |
| Testing | Vitest, Playwright, PostgreSQL integration/pgTAP 필요 시 | 단위·통합·E2E |
| CI/Hosting | GitHub Actions, Vercel | PR 검증과 배포 |
| Analytics | PostHog 또는 GA4 중 하나(선택) | 제품 지표; 초기 최소 수집 |
| AI (후속) | OpenAI API, pgvector, Langfuse | 지식 추출·Q&A·Eval |

W1-02에서 Node.js 26.15.0, pnpm 11.25.0, Next.js 16.5.1, React 19.3.1, TypeScript 6.0.3, Tailwind CSS 4.3.5를 로컬에서 검증했다. 실행 환경은 `.node-version`과 `package.json`, 설치 그래프는 `pnpm-lock.yaml`에서 관리한다.

## 데이터 흐름
```mermaid
flowchart TD
  U[독자 브라우저] --> W[Next.js App Router]
  A[관리자] --> AUTH[Supabase Auth]
  AUTH --> W
  W --> S[서버 서비스 및 Scope 정책]
  S --> D[Postgres: 검수된 작품·세계관 데이터]
  W --> C[React Flow / Timeline UI]
  D --> S
  S --> C
  S --> R[공개 DTO / 출처]
```
- Server Components는 동일한 서버 서비스 모듈을 직접 호출한다. 클라이언트 인터랙션이 필요한 부분만 Route Handlers를 사용한다.
- 브라우저에서 콘텐츠 원본 테이블을 직접 조회하지 않는다. 데이터 접근은 `server-only` 모듈로 제한한다.
- 콘텐츠 테이블은 RLS를 활성화하고 anon/authenticated 직접 grants를 제거한다(실제 REST 호출로 검증). 스키마 노출 설정도 검토한다. 서버 전용 Supabase secret/service-role 자격증명은 가장 좁은 모듈에 격리하고 클라이언트 빌드/로그/응답에 절대 포함하지 않는다. 이 역할은 RLS를 우회할 수 있으므로 모든 사용자 조회와 관리자 쓰기에 서버 정책이 필수다. 장기적으로 최소권한 RPC/별도 DB 역할을 고려한다.
- 관리자 세션은 공식 SSR 패턴으로 검증한 사용자 ID + `admin_users` 서버 관리 allowlist로 확인한다. 쓰기/공개/철회마다 검사한다. 공개 제보는 별도 제한된 endpoint이며 임의 콘텐츠 변경 권한이 없다.
- 승인된 데이터만 제공. Scope = work_id + continuity_id + up_to_sequence + optional worldline + canon filter. scope 누락·유효하지 않은 정보는 fail-closed.
- 미래 정보를 전체 조회한 뒤 브라우저에서 숨기지 않는다. 가능한 한 DB 쿼리 단계 필터링 후 DTO에서 재검증한다. 다단계 탐색은 모든 노드/엣지를 검증한다.
- 회차가 낮아지거나 설정 기준이 바뀌면 UI 캐시, 이전 요청, 로컬 상세 정보도 초기화한다. 개인화 응답은 MVP에서 no-store. 캐시 최적화 시 scope와 콘텐츠 revision을 키에 포함하고 공개 철회 시 무효화한다.
- 읽은 회차 선택기에는 공개 설정명과 부·기별 번호, 양수 `sequence`만 전달한다. `upTo=0`은 개요이고 실제 0화는 고유한 양수 순서로 구분한다. 링크에 명시된 범위를 우선하고, 일반 재방문에는 브라우저에 저장한 작품별 마지막 설정과 해당 설정의 검증된 진도를 복원한다. `all`은 저장하지 않는다.
- 범위 변경 시 이전 결과를 즉시 닫고 새 문서로 이동해 진행 중인 탐색을 취소한다. 범위를 좁히거나 설정을 바꿀 때는 현재 방문 기록을 교체하고, 뒤로·앞으로 이동할 때 저장한 범위보다 넓은 과거 화면을 재사용하지 않는다.

## 작품별 탐색 화면

작품·설정 기준별 서버 화면 설정에 지원하는 보기와 표시 명칭을 등록한다. 《신의 탑》의 Tower Explorer는 공통 작품 상세의 `/world?view=floors` 보기에서 제공하며, 기본 세계관 보기와 같은 범위 정책·공개 DTO를 사용한다. 다른 작품도 등록한 보기만 노출되고, 별도 보기가 없는 작품은 기본 세계관 화면을 사용한다. 층 상세와 인물 방문 경로는 근거가 허용된 장소·사건·관계를 조합한다. [Tower Explorer 설계](works/TOWER_OF_GOD.md)

## API 계약 (예시)
모든 작품 지식 조회는 동일한 `resolveScope` 정책을 사용한다. `upTo` 기본은 0, `all`만 명시적 전체 열람. `continuity`는 작품 내 등록된 slug만, `line`은 해당 continuity에 속한 공개 가능한 세계선만 허용한다. `all`도 draft는 제외한다.

| Method | Path | 역할 |
|---|---|---|
| GET | /api/works?q=&type=&cursor= | 공개 작품 목록/검색 |
| GET | /api/works/:slug | 안전한 작품 개요 |
| GET | /api/works/:slug/world | 세계관 노드/사실 |
| GET | /api/works/:slug/worldlines | 설정 기준·회차 안에서 공개된 세계선과 전이, 연결된 사건과 근거. `line`을 생략하면 전체 지도, 지정하면 해당 세계선에서 출발하거나 도착하는 전이만 표시 |
| GET | /api/works/:slug/timeline?order=story | 공통 공개 범위에서 발생순(`story`)·공개순(`release`) 정렬. `character`로 방문 기록, `location`으로 장소·층의 사건 필터. 두 필터 중 하나만 지정 |
| GET | /api/works/:slug/characters | 공개 인물 목록 |
| GET | /api/works/:slug/characters/:id | 시점별 인물 상세 |
| GET | /api/works/:slug/relationships?focus=&type= | 제한된 관계 그래프 |
| GET | /api/works/:slug/organizations | 조직과 구성원 |
| GET | /api/works/:slug/sources | 공개된 근거 자료 |
| POST | /api/reports | 오류 제보, rate limit 및 크기 제한 |
| POST/PATCH | /api/admin/... | 관리자 초안 CRUD, import, 검수, 발행 |
| POST | /api/works/:slug/ask | P1 AI 질의 |

정상 DTO에는 scope 및 실제 공개 정보만 포함한다. 비공개/없는 객체는 동일한 404 형태(존재 여부 누출 방지). 잘못된 입력 400, 권한 401/403, 한도 429. 그래프 최대 50 노드/100 엣지 초기 제한(제품 사용성 검증 후 조정), 조회 페이지네이션 및 정렬 안정성. 관리자 API는 CSRF/Origin 검증, 입력 검증, audit 및 트랜잭션을 고려한다.

세계선 지도는 `resolveWorldScope`로 세계관·타임라인과 같은 공개 범위를 확인한다. 전이 시점에 양 끝 세계선과 사건, 각각의 근거가 공개됐어야 한다. 공통 사건 또는 양 끝 중 하나에 속한 사건만 연결한다. 필터와 표시 한도를 적용한 뒤 남은 방향 그래프에서 출발점까지 돌아갈 수 있는 전이에만 `cyclic`을 표시한다. 한도 초과 여부는 `truncated`로 알린다.

## 목표 폴더 구조 (필요한 시점에 생성)
```text
duckhoowiki/
├── AGENTS.md
├── README.md
├── docs/
├── src/
│   ├── app/                 # App Router, layouts, pages, API
│   │   ├── works/[slug]/
│   │   ├── api/
│   │   └── admin/
│   ├── components/
│   │   ├── ui/
│   │   ├── graph/
│   │   ├── timeline/
│   │   └── world/
│   ├── features/
│   │   ├── works/
│   │   ├── knowledge/
│   │   ├── worldlines/
│   │   ├── characters/
│   │   └── admin/
│   ├── server/
│   │   ├── db/
│   │   ├── auth/
│   │   ├── repositories/
│   │   ├── services/
│   │   └── policy/          # spoiler, canon, publication
│   └── lib/                 # 공유 Zod schema/DTO 및 유틸
├── supabase/
│   ├── migrations/
│   ├── seed.sql
│   └── tests/
├── data/examples/
├── tests/{unit,integration,e2e}/
├── evals/                   # W5 이후 필요 시
├── .github/workflows/
├── .env.example
├── package.json
└── pnpm-lock.yaml
```

## 환경 변수 예시 (실제 값 없이)
- `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`: 공개 클라이언트용 프로젝트 연결 정보.
- `SUPABASE_SECRET_KEY`: 서버 전용. 프로젝트에서 발급한 실제 키 유형에 맞게 조정; 레거시 service-role 키를 선택한 경우 명칭도 명확하게 한다.
- `NEXT_PUBLIC_SITE_URL`: 승인된 서비스 URL.
- `OPENAI_API_KEY`, Langfuse 연결 정보: AI 단계에서만.
- `.env.local` 커밋 금지, Vercel 환경별 비밀 분리. 운영 DB와 preview/local DB 분리.
