# 덕후위키 · DuckhooWiki

> 좋아하는 작품의 모든 세계.

만화·웹툰·애니메이션의 세계관, 세계선, 사건, 등장인물 및 관계를 시각적으로 탐색하는 팬 지식 서비스. 초기 목표는 AI 없이도 유용한 웹 서비스 출시이며, 이후 검증된 지식 기반 AI Q&A로 확장한다.

- 권장 레포명: `duckhoowiki`
- 초기 언어: 한국어
- 첫 콘텐츠 작품은 [《신의 탑》 (Tower of God)](docs/works/TOWER_OF_GOD.md)이다. 한국어 원작 웹툰 1부 전체를 초기 구축 범위로 삼는다.
- 목표 일정: 4주 MVP + 4주 AI 확장 (1인 개발, 주당 10~15시간 가정; 데이터 구축은 별도 병행)
- 초기 스택: Next.js App Router, TypeScript, pnpm, Tailwind CSS, shadcn/ui, Supabase Postgres/Auth, React Flow, ELK.js(필요 시), Zod, Vitest, Playwright, Vercel
- AI 확장: OpenAI API, pgvector 기반 RAG, 필요 시 GraphRAG/Neo4j, Langfuse

## 시작하기

Node.js **26.15.0**과 pnpm **11.25.0**을 사용한다. Windows에서는 PowerShell에서 `node --version`과 `pnpm --version`으로 확인한다.

```sh
pnpm install --frozen-lockfile
pnpm dev
```

`http://localhost:3000`에서 홈을 열 수 있다. 작품 목록·검색·상세는 로컬 Supabase에 연결해 조회한다. `.env.example`에 연결에 필요한 변수 이름이 있으며, 로컬 비밀 값은 `.env.local`에 둔다.

```sh
pnpm typecheck
pnpm test
pnpm build
```

### 로컬 Supabase

Docker 호환 런타임을 실행하고 Supabase CLI를 설치한 뒤 저장소 루트에서 실행한다. 초기 마이그레이션은 PostgreSQL 17을 사용하며, 로컬 API는 `127.0.0.1:54321`, DB는 `127.0.0.1:54322`를 사용한다. 로컬 합성 데이터는 아래 명령으로 넣는다.

```sh
supabase start
pnpm db:seed:local
supabase test db supabase/tests/database/initial_content.sql
```

이미 실행 중인 로컬 DB에 새 마이그레이션을 적용하려면 저장소 루트에서 `supabase migration up`을 실행한다.

[로컬 Studio](http://127.0.0.1:54323/project/default/editor)의 `public.works`, `chapters`, `entities`에서 《신의 탑》 테스트 데이터를 확인할 수 있다. 테스트 인물·사건·관계·출처는 합성 자료다.

`supabase status --output env`의 로컬 `API_URL`과 `SERVICE_ROLE_KEY`를 `.env.local`의 `NEXT_PUBLIC_SUPABASE_URL`과 `SUPABASE_SECRET_KEY`에 설정한다. 앱을 `pnpm dev`로 실행한 상태에서 `pnpm test:spoilers`로 `/api/works/tower-of-god/world`의 공개 범위를 검증한다. 기본값은 0회차이고 `?upTo=10`과 `?upTo=30`으로 범위를 지정할 수 있다.

작품 상세에서 [Tower Explorer](http://localhost:3000/works/tower-of-god/world?view=floors)를 열 수 있다. 테스트 데이터의 입구 층은 0회차에 층 번호 미상으로 표시되고, 10회차에 층 번호가 공개된다. 30회차에는 상층과 하위 장소가 추가된다. 기존 로컬 DB에도 `pnpm db:seed:local`을 다시 실행해 층·장소 데이터를 추가할 수 있다.

작품 상세의 [인물·조직·설정 백과](http://localhost:3000/works/tower-of-god/encyclopedia)에서는 10회차부터 가상 인물의 별칭과 탐사대 소속을 볼 수 있다. 30회차에는 추가 별칭·소속과 포지션이 공개된다. 각 항목에서 공개 회차와 출처를 확인할 수 있다.

로컬 시드와 앱 연결을 준비한 뒤 작품 검색·상세와 세계관 탐색 화면을 브라우저에서 검증한다. Playwright가 별도의 로컬 검증 서버를 시작한다.

```sh
pnpm exec playwright install chromium
pnpm build
pnpm test:e2e
```

로컬 Supabase를 통해 익명·일반 인증 역할의 REST 권한을 검사하려면 같은 PowerShell 세션에서 로컬 API 키를 전달한다. 테스트는 임시 Auth 사용자와 초안 행을 만든 뒤 정리한다.

```powershell
supabase status --output env | ForEach-Object {
    if ($_ -match '^(API_URL|ANON_KEY|SERVICE_ROLE_KEY)=(.*)$') {
        Set-Item -Path "Env:$($Matches[1])" -Value $Matches[2].Trim('"')
    }
}
node --test supabase/tests/rest-access.mjs
```

세부 작업 ID와 완료 조건은 [개발 로드맵](docs/ROADMAP.md)을 따른다. 출시 전에는 [테스트·출시 기준](docs/TESTING_AND_LAUNCH.md)을 확인한다.

## 문서 지도
| 문서 | 역할 |
|---|---|
| AGENTS.md | Codex 상시 개발 지침 |
| docs/PRODUCT.md | 제품 목표, 기능, 페이지, 출시 범위 |
| docs/ARCHITECTURE.md | 기술스택, 보안, API, 폴더 구조 |
| docs/DATA_MODEL.md | 작품·설정 기준·세계선·사건·관계·공개 회차 설계 |
| [docs/works/TOWER_OF_GOD.md](docs/works/TOWER_OF_GOD.md) | 첫 작품의 분류 체계, Tower Explorer 및 1부 콘텐츠 구축 계획 |
| docs/CONTENT_POLICY.md | 데이터 확보, 편집·검수, 권리 및 스포일러 정책 |
| docs/ROADMAP.md | W1-01~W8-05 작업 및 완료 조건 |
| docs/TESTING_AND_LAUNCH.md | 테스트, CI, SEO, 운영, 출시 게이트 |
| docs/AI_EXPANSION.md | AI 추출, RAG, GraphRAG, Harness, Eval |
| docs/CODEX_PROMPTS.md | 초기 계획 및 세부 구현 프롬프트 |
| docs/PROGRESS.md | 현재 진행 상태·의사결정·테스트 기록 |
| supabase/fixtures/tower_of_god_demo.sql | 《신의 탑》 로컬 합성 데이터와 공개 범위 검증 사례 |

## 공식 참고 문서
- Next.js App Router: https://nextjs.org/docs/app
- Route Handlers: https://nextjs.org/docs/app/getting-started/route-handlers
- Supabase Next.js Auth: https://supabase.com/docs/guides/auth/quickstarts/nextjs
- Supabase RLS: https://supabase.com/docs/guides/database/postgres/row-level-security
- React Flow 레이아웃: https://reactflow.dev/learn/layouting/layouting
- Next.js sitemap: https://nextjs.org/docs/app/api-reference/file-conventions/metadata/sitemap
- Codex AGENTS.md: https://learn.chatgpt.com/docs/agent-configuration/agents-md

위 문서는 기술 선정의 근거이며 설치 시점에 호환성과 최신 공식 지침을 다시 확인한다.
