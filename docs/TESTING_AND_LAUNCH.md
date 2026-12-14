# 테스트, 출시 및 운영

## 테스트 피라미드
- Unit (Vitest): scope parser, chapter ordering, relation types, story-order sort, DTO filter, source visibility, Zod import schema.
- DB integration (local Supabase Postgres): composite FK, unique, relation constraints, migrations fresh/reset, draft publication, direct anon/auth denied, admin role, transactional import, rollback.
- API integration: 작품/continuity/세계선 분리, 범위 검증, 승인 상태, 404 일관성, 권한, rate limit, invalid input, response DTO.
- E2E (Playwright): 검색→작품→세계관/타임라인/관계도, 회차 변경 및 새로고침/뒤로 가기, 모바일/키보드, 관리자 CRUD/검수/철회, 제보.
- W1-02 CI는 `pnpm install --frozen-lockfile`, `pnpm typecheck`, `pnpm test`, `pnpm build`를 실행한다. DB 통합 검사와 E2E는 해당 기능 작업에서 추가한다. CI에 운영 DB나 유료 API 사용 금지.

## 필수 스포일러 회귀 시나리오
1. 《신의 탑》 로컬 합성 데이터의 10회차에서 테스트 동료 관계가 표시된다. 30회차에 설정한 테스트 관계는 그 전까지 API·HTML·RSC·검색·그래프·출처에 노출되지 않는다.
2. 미래 세계선과 등장인물: 존재 여부를 노출하는 placeholder/개수도 없어야 한다.
3. 과거 사건이 후행 회차에서 밝혀짐: 사건 발생순이 과거여도 공개순 필터 적용.
4. 다른 continuity의 동명 인물/회차: 조회 및 관계 연결 금지.
5. 관계 종료가 나중에 공개됨: 이전 회차의 관계를 조용히 삭제하거나 종료된 것으로 보여주지 않는다.
6. 높은 회차→낮은 회차: React state/cache/history/network의 이전 범위 결과가 재노출되지 않음.
7. 초안·철회 데이터: 모든 공개 API/페이지/사이트맵 및 직접 DB REST 접근 차단.
8. `all` 명시 선택도 unpublished 레코드에는 접근 불가.
9. 여러 노드 경로: 중간 노드·관계·근거 중 하나라도 허용 범위 밖이면 결과 제외.
10. 관리자 아닌 인증 사용자: ID 변조/직접 API 호출로 수정·발행 불가.
11. AI 후속: 모델 사전 지식, 사용자 프롬프트 인젝션, 자료 내 명령, 미래 정체 추측, 낮은 회차로 변경한 대화 기록을 통한 유출 방지.
12. 부별 표시 번호가 같은 실제 회차는 각자의 `sequence`에 매핑된다. 표시상 0화도 개요 전용 `upTo=0`과 구분한다. 원작의 읽기 범위를 애니판에 적용하지 않는다.
13. Tower Explorer는 공개 가능한 층·장소·방문 기록만 반환한다. 공개 전 층 번호·미래 경유지의 이름·ID·건수·연결과 출처가 새지 않고, 회차를 낮추면 이전 상세가 사라지는지 확인한다. [작품별 검증 조건](works/TOWER_OF_GOD.md)

## SEO/UX
- 공개 작품 개요를 검색에 노출하고, 미래 내용이 포함된 동적 회차 뷰는 안전한 canonical/메타 및 필요시 noindex. robots/noindex는 보안 기능이 아니다.
- 사이트맵에는 공개된 안전한 canonical URL만. 안전한 OG, 검색 제목, 슬러그 사용. 스포일러가 되는 인물 이름/사건 이름을 공개 URL에 넣지 않는다.
- 이미지가 없으면 자체 제작/권리 확보된 아이콘/색상 카드. 반응형, 그래프 범례와 텍스트 목록, 키보드/스크린리더 대응.
- 모바일 기본 성능: 필요한 노드만 로드, 클라이언트 그래프 지연 로드, 큰 페이지네이션 제한. p50/p95와 Web Vitals를 측정하고 베타 기준선을 정한다.

## 운영 / 배포
- 로컬/Preview/Production 별도 환경. 운영 DB migration은 명시적 승인 후 실행한다. 배포마다 smoke test, 롤백 가능한 코드/스키마 전략, DB backup 및 restore 절차를 기록한다. 실제 백업 보존/기능은 선택 요금제 확인.
- 공개 API 입력/크기/빈도 제한, 관리자 Origin/CSRF, 비밀 유출 점검, HTML sanitize. 서버 에러에는 원문/비밀/내부 스택을 보내지 않는다.
- 운영 지표: 에러율, p95 API 지연, 콘텐츠 오류 제보 및 처리, DB/호스팅 사용량. 개인정보/AI 질문 원문 수집은 최소화하고 필요한 동의·보존 기간·삭제 경로를 운영 정책에서 결정.
- 배포 비용은 요금제와 트래픽에 따라 달라짐. Vercel/Supabase의 실제 용도·상업 이용 조건과 한도를 출시 직전에 확인. 유료 전환/도메인 구매는 운영자가 결정.

## Launch gate (모두 충족 또는 출시 보류)
- [ ] 권리/이용약관 검토, 서비스명·도메인·상표 확인, 독립 팬 서비스 표시
- [ ] 《신의 탑》 한국어 원작 1부 회차 검토와 공개 자료의 권리·근거·공개 회차·정본 검수
- [ ] 핵심 사용자 여정 성공, 모바일/키보드 사용 가능
- [ ] 모든 P0 기능 최소 동작, 자동 테스트 성공(미실행 사유 기록)
- [ ] 회차별 spoiler 회귀, 권한/RLS, 비밀/캐시 검사 통과
- [ ] 운영 DB 백업/복구 계획, rollback 및 에러 모니터링
- [ ] 개인정보 안내/이용약관·제보/권리 문의 채널, 분석 수집 정책
- [ ] 5명 내외 사용자 테스트 및 치명적 문제 해결(숫자는 목표)

## Analytics 이벤트 (초기 최소)
work_search, work_open, world_view, worldline_view, timeline_view, character_open, graph_focus, chapter_scope_set, source_open, report_submit. 작품 ID·기능·성공 여부 정도만 수집하고 개인 질문이나 미래 사건명을 이벤트로 남기지 않는다. 사용성 지표는 내부 테스트와 실제 사용 데이터를 구분한다.
