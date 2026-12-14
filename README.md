# 덕후위키 · DuckhooWiki

> 좋아하는 작품의 모든 세계.

만화·웹툰·애니메이션의 세계관, 세계선, 사건, 등장인물 및 관계를 시각적으로 탐색하는 팬 지식 서비스. 초기 목표는 AI 없이도 유용한 웹 서비스 출시이며, 이후 검증된 지식 기반 AI Q&A로 확장한다.

- 권장 레포명: `duckhoowiki`
- 초기 언어: 한국어
- 목표 일정: 4주 MVP + 4주 AI 확장 (1인 개발, 주당 10~15시간 가정; 데이터 구축은 별도 병행)
- 초기 스택: Next.js App Router, TypeScript, pnpm, Tailwind CSS, shadcn/ui, Supabase Postgres/Auth, React Flow, ELK.js(필요 시), Zod, Vitest, Playwright, Vercel
- AI 확장: OpenAI API, pgvector 기반 RAG, 필요 시 GraphRAG/Neo4j, Langfuse

## 시작하기
1. 새 Git 저장소에 이 문서 묶음을 복사한다. 기존 README나 지침이 있으면 검토 후 병합한다.
2. `AGENTS.md`, `docs/ROADMAP.md`, `docs/CODEX_PROMPTS.md`를 읽는다.
3. `docs/CODEX_PROMPTS.md`의 초기 계획 프롬프트를 Codex에 입력한다. 첫 작업은 W1-01이다.
4. 주차별이 아닌 세부 작업 ID 단위로 계획·구현·테스트·문서화를 진행한다.
5. 첫 출시 전 `docs/TESTING_AND_LAUNCH.md`의 출시 게이트를 검토한다.

이 묶음은 설계 문서와 가상 데이터 예시이며 실행 가능한 앱, 실제 DB 마이그레이션, 확정된 도메인 또는 라이선스는 포함하지 않는다. 앱 설치 명령 및 의존성 버전은 W1-02에서 공식 문서와 실제 환경에 맞게 정한다. 본인 레포에 대한 접근 권한 없이 작성한 계획이다.

## 문서 지도
| 문서 | 역할 |
|---|---|
| AGENTS.md | Codex 상시 개발 지침 |
| docs/PRODUCT.md | 제품 목표, 기능, 페이지, 출시 범위 |
| docs/ARCHITECTURE.md | 기술스택, 보안, API, 폴더 구조 |
| docs/DATA_MODEL.md | 작품·설정 기준·세계선·사건·관계·공개 회차 설계 |
| docs/CONTENT_POLICY.md | 데이터 확보, 편집·검수, 권리 및 스포일러 정책 |
| docs/ROADMAP.md | W1-01~W8-05 작업 및 완료 조건 |
| docs/TESTING_AND_LAUNCH.md | 테스트, CI, SEO, 운영, 출시 게이트 |
| docs/AI_EXPANSION.md | AI 추출, RAG, GraphRAG, Harness, Eval |
| docs/CODEX_PROMPTS.md | 초기 계획 및 세부 구현 프롬프트 |
| docs/PROGRESS.md | 현재 진행 상태·의사결정·테스트 기록 |
| data/examples/demo-world.json | 권리 이슈가 없는 가상 예시 데이터 |

## 공식 참고 문서
- Next.js App Router: https://nextjs.org/docs/app
- Route Handlers: https://nextjs.org/docs/app/getting-started/route-handlers
- Supabase Next.js Auth: https://supabase.com/docs/guides/auth/quickstarts/nextjs
- Supabase RLS: https://supabase.com/docs/guides/database/postgres/row-level-security
- React Flow 레이아웃: https://reactflow.dev/learn/layouting/layouting
- Next.js sitemap: https://nextjs.org/docs/app/api-reference/file-conventions/metadata/sitemap
- Codex AGENTS.md: https://learn.chatgpt.com/docs/agent-configuration/agents-md

위 문서는 기술 선정의 근거이며 설치 시점에 호환성과 최신 공식 지침을 다시 확인한다.
