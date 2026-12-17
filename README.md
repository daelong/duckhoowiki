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

`http://localhost:3000`에서 홈을 열 수 있다. 앱은 `.env.local`에 지정한 Supabase에 연결한다. 개발용 Cloud를 쓰면 앱 실행에 Docker가 필요하지 않다. 아래 시드와 DB·관리자 테스트는 로컬 Supabase 전용이다. `.env.example`에서 연결에 필요한 변수 이름을 확인할 수 있다.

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

`supabase status --output env`의 로컬 `API_URL`과 `SERVICE_ROLE_KEY`를 `.env.local`의 `NEXT_PUBLIC_SUPABASE_URL`과 `SUPABASE_SECRET_KEY`에 설정한다. Auth용 `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`에는 `PUBLISHABLE_KEY`를 넣으며, 기존 로컬 스택은 `ANON_KEY`를 사용할 수 있다. 로컬 HTTP 개발에서는 `NEXT_PUBLIC_SITE_URL=http://localhost:3000`을 사용한다.

로컬 Supabase에 연결한 앱을 `pnpm dev`로 실행한 상태에서 `pnpm test:spoilers`로 세계관·관계도·타임라인·세계선 API의 공개 범위를 검증한다. 기존 로컬 DB는 `pnpm db:seed:local`을 다시 실행해 30회차에 공개되는 동료 관계 종료 사실을 추가한다. 10~29회차에는 인물 A와 B의 동료 관계가 유지되고 종료 사실은 보이지 않아야 한다.

작품 상세에서 [Tower Explorer](http://localhost:3000/works/tower-of-god/world?view=floors)를 열 수 있다. 테스트 데이터의 입구 층은 0회차에 층 번호 미상으로 표시되고, 10회차에 층 번호가 공개된다. 30회차에는 상층과 하위 장소가 추가된다. 기존 로컬 DB에도 `pnpm db:seed:local`을 다시 실행해 층·장소 데이터를 추가할 수 있다.

작품 상세의 [인물·조직·설정 백과](http://localhost:3000/works/tower-of-god/encyclopedia)에서는 10회차부터 가상 인물의 별칭과 탐사대 소속을 볼 수 있다. 30회차에는 추가 별칭·소속과 포지션이 공개된다. 각 항목에서 공개 회차와 출처를 확인할 수 있다.

로컬 시드와 앱 연결을 준비한 뒤 작품 검색·상세와 세계관 탐색 화면을 브라우저에서 검증한다. Playwright가 별도의 로컬 검증 서버를 시작한다. 같은 DB에서 관리자 테스트가 임시 사건을 공개하는 동안 타임라인 검사가 실행되지 않도록 전체 검사는 순차 실행한다.

```sh
pnpm exec playwright install chromium
pnpm build
pnpm test:e2e --workers=1
```

### 읽은 회차와 공유 링크

[작품 상세](http://localhost:3000/works/tower-of-god)와 각 탐색 화면에서 **설정 기준**과 **읽은 회차**를 고르고 **적용**을 누른다. 복귀 요약에서는 **요약 보기**를 누른다. 처음에는 스포일러 없는 **아직 읽지 않음**으로 시작한다. 원작과 애니메이션의 진도는 작품별로 이 브라우저에만 저장되므로 다른 기기에서는 **링크 복사**로 같은 범위를 열 수 있다.

탭을 옮겨도 설정 기준·회차·세계선을 유지한다. 공유 링크에 지정한 회차는 저장한 진도보다 우선하며, 링크를 여는 것만으로 기존 진도가 바뀌지 않는다. **전체 보기 (스포일러 포함)**는 다음 방문의 기본값으로 저장하지 않는다. 회차나 기준을 바꾸면 이전의 세계선과 상세 선택은 해제된다.

브라우저가 로컬 저장소 접근을 차단하면 뒤로·앞으로 이동할 때 저장한 진도를 확인할 수 없어 개요로 돌아간다. 《신의 탑》 한국어 원작 검수본에서는 복귀 요약으로 관계를 확인할 수 있다. 이 작품의 관계도 탭은 가상 원작과 애니메이션에서만 제공한다.

### 사건 타임라인과 방문 기록

기존 로컬 개발 DB는 `supabase migration up`으로 W3-02까지 적용한 뒤 `pnpm db:seed:local`로 합성 사례를 추가한다. 이 시드는 로컬 Docker 전용이다. 앱의 `.env.local`이 Cloud를 가리키면 로컬 시드 결과는 그 앱에 보이지 않는다.

작품 상세의 [사건 타임라인](http://localhost:3000/works/tower-of-god/timeline?upTo=30)에서 발생순과 공개순을 비교한다. 가상 원작의 10회차 사건은 2층에서 일어난다. 인물 A의 참여와 7층에서 일어난 과거 사건은 30회차에 공개된다. 인물 백과에서는 인물별 방문 기록을, Tower Explorer에서는 층과 장소별 사건을 열 수 있다. 방문 순서만으로 이동 경로를 추정하지 않는다.

Cloud에서 방문 기록을 사용하려면 [사건·장소 마이그레이션](supabase/migrations/20261217090000_event_locations.sql)과 해당 환경에서 검토한 참여·장소 자료가 필요하다. 테이블이 아직 없으면 사건은 표시하고 방문 기록에는 안내를 표시한다.

### 세계선 탐색

작품 상세의 [세계선 탐색](http://localhost:3000/works/tower-of-god/worldlines)에서 읽은 회차를 지정한다. 세계선을 선택하면 그곳에서 출발하거나 도착하는 전환을 볼 수 있다. 지도에서 전환을 누르면 해당 설명으로, 목록에서 사건을 누르면 같은 설정 기준과 회차의 타임라인으로 이동한다. 모바일에서는 전환 목록과 출처를 제공한다.

로컬 합성 시드의 원작 기준은 19회차까지 단일 세계선이다. [20회차](http://localhost:3000/works/tower-of-god/worldlines?upTo=20)에서 분기가, [30회차](http://localhost:3000/works/tower-of-god/worldlines?upTo=30)에서 돌아오는 이동과 순환이 공개된다. 이 사례는 가상 자료이며 한국어 원작 검수본과 별개다. 개발용 Cloud에는 이 시드를 넣지 않았다.

### 신의 탑 1부 복귀 요약 시범

기본 합성 시드를 준비한 뒤 `node scripts/seed-local.mjs --recap`을 실행한다. 이 명령은 로컬 Docker DB에서만 동작한다. [복귀 요약](http://127.0.0.1:3000/works/tower-of-god/recap?continuity=original-kr)에서 **아직 읽지 않음 → 예고편 → 1부 1화 → 1부 2화**를 선택해 비교할 수 있다. [원작 대조 기록](docs/works/TOWER_OF_GOD_PART_1_REVIEW.md)에 따라 2화 중반까지 일부 장면을 다뤘다.

로컬 검수본의 설정 기준은 `original-kr`이다. 예고편은 공개 순서 1이고 1부 1화는 공개 순서 2다. 합성 테스트의 `original`과 `anime`는 기존 회차를 유지한다. 검수 시드는 한 트랜잭션 안에서만 임시 관리자 역할을 사용하며, 이미 등록된 검수본은 다시 쓰지 않는다. 운영 콘텐츠 승인이나 공개 이용 권리 확인은 별도로 진행한다.

기본 브라우저 테스트에는 합성 자료를 사용한다. 검수 시드를 포함한 테스트는 빌드 후 PowerShell에서 실행한다.

```powershell
$env:DUCKHOO_TEST_RECAP = "1"
pnpm test:e2e --workers=1
```

### 로컬 관리자 CMS

로컬 Studio의 **Authentication → Users**에서 이메일이 확인된 사용자를 만든다. 사용자의 Auth UUID를 복사해 로컬 **SQL Editor**에서 권한을 등록한다.

```sql
insert into public.admin_users (user_id, role)
values ('사용자의 Auth UUID'::uuid, 'admin');
```

등록한 계정으로 [관리자 로그인](http://localhost:3000/admin/login)을 열면 CMS에 들어갈 수 있다. `GET /api/admin/session`은 관리자 권한 확인에, 같은 출처의 `POST /api/admin/session`은 로그아웃에 사용한다.

**초안·출처 편집**에서 작품과 설정 기준을 등록하고, 선택한 기준의 회차·출처·콘텐츠를 편집한다. 기존 공개 항목은 읽기 전용이다. 출처와 공개 시점이 확인되기 전에는 값을 비워 둘 수 있고, 미확정 설정은 `canon_status`와 `review_note`를 포함한 내부 초안으로 관리한다.

항목을 선택한 뒤 사유를 입력하고 **검수 요청 → 승인 및 공개** 순서로 처리한다. 공개된 항목은 **공개 철회 → 초안으로 전환** 후 편집한다. **최근 수정 이력**에서 이전 버전을 편집기로 불러와 저장할 수 있다. 저장 후 다시 검수한다. 회차 정의는 설정 기준에 속하며 개별 공개 상태가 없다.

출처나 인물 등 연결된 기록을 함께 처리할 때는 **함께 처리할 항목 추가**에 선택한 항목을 뺀 JSON 배열을 입력한다. 각 원소는 `table`과 `id`를 갖고, 같은 설정 기준 안에서 선택한 항목을 포함해 최대 100건까지 처리한다. 관리자 미리보기는 선택한 회차의 공개 복귀 요약을 새 탭에 연다. [오류 제보](http://127.0.0.1:3000/admin/reports)에서는 접수된 사건·관계 제보에 수정 완료 또는 반려 사유를 남긴다. 독자용 접수는 W4-03 범위다.

**JSON 가져오기**에서 설정 기준을 선택하고 **출처 예시 넣기**로 입력 형태를 확인할 수 있다. `records` 배열의 각 항목은 `table`, UUID인 `id`, `values`를 포함한다. 회차는 `reveal_seq` 또는 `reveal_part`의 `part_key`와 `part_episode_no`로 지정한다. 한 번에 최대 100개를 확인할 수 있다. 미리보기 이후 **초안으로 가져오기**를 누르면 입력과 의존성을 다시 확인한 뒤 일괄 저장한다. 가져오기로 만든 회차를 같은 요청의 출처와 콘텐츠가 참조할 수 있으며, 회차 자체의 `source_id`는 먼저 등록된 출처를 사용한다.

Playwright 관리자 테스트는 로컬 Docker와 위 Auth 설정을 사용한다. 일회용 관리자·일반 계정을 생성해 권한을 검증한 뒤 삭제한다. Windows에서 로컬 Docker 엔진이 `desktop-linux` 컨텍스트에 있으면 해당 컨텍스트에서 테스트를 실행한다.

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
