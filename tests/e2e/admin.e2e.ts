import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { existsSync } from "node:fs";
import { expect, test, type BrowserContext, type Page } from "@playwright/test";
import { createServerClient } from "@supabase/ssr";
import { createClient } from "@supabase/supabase-js";

type TestUser = { id: string; email: string; password: string };

let local: { api: URL; origin: string; publishableKey: string; secretKey: string };
let dockerContext: string;
let owner: ReturnType<typeof createLocalFixtureClient> | undefined;
const createdUsers: TestUser[] = [];
let administrator: TestUser;
let regular: TestUser;
const sessionRoute = "/api/admin/session";
const contentRoute = "/api/admin/content";
const importRoute = "/api/admin/import";
const roleError = "로그인할 수 없습니다. 관리자 계정과 비밀번호를 확인해 주세요.";

function loopbackUrl(value: string | undefined) {
  const url = new URL(value ?? "");
  if (url.protocol !== "http:" || !["localhost", "127.0.0.1", "[::1]"].includes(url.hostname) || url.username || url.password) {
    throw new Error("Admin E2E tests require local HTTP endpoints.");
  }
  return url;
}

function createLocalFixtureClient(url: string, key: string) {
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}

function setAdminPermission(userId: string, grant: boolean) {
  if (!/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(userId)) throw new Error("Invalid test user ID.");
  const query = grant
    ? `insert into public.admin_users (user_id, role) values ('${userId}', 'admin')`
    : `delete from public.admin_users where user_id = '${userId}'`;
  execFileSync("docker", [
    "--context", dockerContext, "exec", "supabase_db_duckhoowiki", "psql",
    "-X", "-q", "-U", "postgres", "-d", "postgres", "-v", "ON_ERROR_STOP=1", "-c", query,
  ]);
}

async function createTestUser(userMetadata: Record<string, string> = {}) {
  if (!owner) throw new Error("Local Auth setup did not complete.");
  const email = `duckhoo-admin-test-${randomUUID()}@example.com`;
  const password = `Local-${randomUUID()}!`;
  const { data: { user }, error } = await owner.auth.admin.createUser({
    email, password, email_confirm: true, user_metadata: userMetadata,
  });
  if (error || !user) throw new Error(`Local Auth fixture creation failed (${error?.status ?? "missing ID"}).`);
  const credentials = { id: user.id, email, password };
  createdUsers.push(credentials);
  return credentials;
}

async function installAuthSession(context: BrowserContext, { email, password }: TestUser) {
  const stored = new Map<string, string>();
  const auth = createServerClient(local.api.origin, local.publishableKey, {
    cookieOptions: { name: "duckhoo-auth" },
    cookies: {
      getAll: () => Array.from(stored, ([name, value]) => ({ name, value })),
      setAll(values) {
        for (const { name, value } of values) stored.set(name, value);
      },
    },
  });
  const { data: { session }, error } = await auth.auth.signInWithPassword({ email, password });
  if (error || !session) throw new Error(`Local Auth sign-in failed (${error?.status ?? "missing session"}).`);
  await context.addCookies(Array.from(stored, ([name, value]) => ({
    name, value, url: local.origin, httpOnly: true, sameSite: "Lax" as const,
  })));
  return session.access_token;
}

async function login(page: Page, user: TestUser) {
  await page.goto("/admin/login");
  await page.getByLabel("이메일").fill(user.email);
  await page.getByLabel("비밀번호").fill(user.password);
  await page.getByRole("button", { name: "로그인", exact: true }).click();
}

function testDatabase() {
  if (!owner) throw new Error("Local database setup did not complete.");
  return owner;
}

async function towerScope(continuity = "original") {
  const client = testDatabase();
  const { data: work, error } = await client.from("works").select("id").eq("slug", "tower-of-god").single();
  if (error || !work) throw new Error("Seed the local Tower of God fixture before running CMS E2E tests.");
  const { data: scope } = await client.from("continuities").select("id").eq("work_id", work.id).eq("slug", continuity).single();
  if (!scope) throw new Error("Missing local test continuity.");
  return scope.id as string;
}

function postCms(page: Page, path: string, data: Record<string, unknown>, origin = local.origin) {
  return page.request.post(path, { headers: { Origin: origin }, data, maxRedirects: 0 });
}

async function readTestRows(table: string, ids: string[]) {
  const { data, error } = await testDatabase().from(table).select("*").in("id", ids);
  if (error) throw new Error(`Could not check local ${table} test rows (${error.code}).`);
  return data;
}

async function deleteTestRows(table: string, ids: string[]) {
  const { error } = await testDatabase().from(table).delete().in("id", ids);
  if (error) throw new Error(`Could not remove local ${table} test rows (${error.code}).`);
}

test.beforeAll(async ({ baseURL }) => {
  if (existsSync(".env.local")) process.loadEnvFile(".env.local");
  const api = loopbackUrl(process.env.NEXT_PUBLIC_SUPABASE_URL);
  const origin = loopbackUrl(baseURL).origin;
  const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  const secretKey = process.env.SUPABASE_SECRET_KEY;
  if (!publishableKey || !secretKey) throw new Error("Set the local Supabase keys before running Admin E2E tests.");
  local = { api, origin, publishableKey, secretKey };

  dockerContext = execFileSync("docker", ["context", "show"], { encoding: "utf8" }).trim();
  const [context] = JSON.parse(execFileSync("docker", ["context", "inspect", dockerContext], { encoding: "utf8" }));
  const host = context?.Endpoints?.docker?.Host ?? "";
  if (!host.startsWith("unix:///") && !host.startsWith("npipe:////./pipe/")) {
    throw new Error("Admin E2E tests require the local Docker context.");
  }

  owner = createLocalFixtureClient(api.origin, secretKey);
  administrator = await createTestUser();
  regular = await createTestUser({ role: "admin" });
  setAdminPermission(administrator.id, true);
});

test.afterAll(async () => {
  if (!owner) return;
  const auth = owner.auth;
  const results = await Promise.all(createdUsers.map(({ id }) => auth.admin.deleteUser(id)));
  if (results.some(({ error }) => error)) throw new Error("Local Auth test user cleanup failed.");
});

test("익명 사용자에게 로그인 화면을 보여주고 관리자 API 조회와 POST를 거부한다", async ({ page }) => {
  const cms = await page.request.get("/admin", { maxRedirects: 0 });
  expect(cms.status()).toBe(307);
  expect(cms.headers().location).toBe("/admin/login");
  await page.goto("/admin");
  await expect(page.getByRole("heading", { name: "관리자 로그인" })).toBeVisible();
  const read = await page.request.get(sessionRoute);
  expect(read.status()).toBe(401);
  expect(await read.json()).toEqual({ error: "AUTH_REQUIRED" });
  expect(read.headers()["cache-control"]).toMatch(/\bprivate\b.*\bno-store\b/);
  const write = await page.request.post(sessionRoute, { headers: { Origin: local.origin }, maxRedirects: 0 });
  expect(write.status()).toBe(401);
  expect((await postCms(page, contentRoute, {})).status()).toBe(401);
  expect((await postCms(page, importRoute, {})).status()).toBe(401);
  expect((await postCms(page, "/api/admin/review", {})).status()).toBe(401);
  expect((await page.request.get("/admin/reports", { maxRedirects: 0 })).status()).toBe(307);
});

test("일반 인증 세션은 관리자 화면·API와 콘텐츠 및 allowlist 직접 쓰기를 할 수 없다", async ({ page, context }) => {
  await login(page, regular);
  await expect(page.locator("form").getByRole("alert")).toHaveText(roleError);
  expect((await page.request.get(sessionRoute)).status()).toBe(401);

  const accessToken = await installAuthSession(context, regular);
  const cms = await page.request.get("/admin");
  expect(cms.status()).toBe(404);
  expect(await cms.text()).not.toContain("관리자 CMS");
  const read = await page.request.get(sessionRoute);
  expect(read.status()).toBe(403);
  expect(await read.json()).toEqual({ error: "FORBIDDEN" });
  const write = await page.request.post(sessionRoute, { headers: { Origin: local.origin }, maxRedirects: 0 });
  expect(write.status()).toBe(403);
  expect((await postCms(page, contentRoute, {})).status()).toBe(403);
  expect((await postCms(page, importRoute, {})).status()).toBe(403);
  expect((await postCms(page, "/api/admin/review", {})).status()).toBe(403);
  expect((await page.request.get("/admin/reports")).status()).toBe(404);
  expect((await page.request.get("/admin/content")).status()).toBe(404);
  expect((await page.request.get("/admin/import")).status()).toBe(404);

  for (const [token, status] of [[null, 401], [accessToken, 403]] as const) {
    const headers = {
      apikey: local.publishableKey,
      "Content-Type": "application/json",
      ...(token && { Authorization: `Bearer ${token}` }),
    };
    for (const [table, body] of [
      ["admin_users", { user_id: regular.id, role: "admin" }],
      ["works", { slug: `auth-e2e-${randomUUID()}`, title: "로컬 권한 테스트", type: "webtoon" }],
    ] as const) {
      const denied = await fetch(new URL(`/rest/v1/${table}`, local.api), {
        method: "POST", headers, body: JSON.stringify(body),
      });
      expect(denied.status).toBe(status);
      expect(await denied.json()).toMatchObject({ code: "42501" });
    }
  }
});

test("관리자 로그인은 SSR과 API를 열고 같은 출처에서 로그아웃한다", async ({ page, context }) => {
  await page.setViewportSize({ width: 320, height: 720 });
  await login(page, administrator);
  await expect(page.getByRole("heading", { name: "관리자 CMS" })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
  const cookies = (await context.cookies()).filter(({ name }) => name.startsWith("duckhoo-auth"));
  expect(cookies.length).toBeGreaterThan(0);
  expect(cookies.every(({ httpOnly, sameSite }) => httpOnly && sameSite === "Lax")).toBe(true);

  const cms = await page.request.get("/admin", { maxRedirects: 0 });
  expect(cms.status()).toBe(200);
  expect(cms.headers()["cache-control"]).toMatch(/\bprivate\b.*\bno-store\b/);
  expect(await cms.text()).toContain("관리자 CMS");
  const read = await page.request.get(sessionRoute);
  expect(read.status()).toBe(200);
  expect(await read.json()).toEqual({ role: "admin" });

  const invalidOrigin = await page.request.post(sessionRoute, {
    headers: { Origin: "http://localhost:4321" }, maxRedirects: 0,
  });
  expect(invalidOrigin.status()).toBe(403);
  expect(await invalidOrigin.json()).toEqual({ error: "INVALID_ORIGIN" });
  expect((await page.request.get(sessionRoute)).status()).toBe(200);

  await page.getByRole("button", { name: "로그아웃", exact: true }).click();
  await expect(page.getByRole("heading", { name: "관리자 로그인" })).toBeVisible();
  expect((await page.request.get(sessionRoute)).status()).toBe(401);
});

test("관리자 역할을 회수하면 기존 인증 세션에서도 CMS와 API가 즉시 닫힌다", async ({ page, context }) => {
  await installAuthSession(context, administrator);
  expect((await page.request.get(sessionRoute)).status()).toBe(200);
  try {
    setAdminPermission(administrator.id, false);
    expect((await page.request.get("/admin")).status()).toBe(404);
    expect((await page.request.get(sessionRoute)).status()).toBe(403);
    expect((await page.request.post(sessionRoute, { headers: { Origin: local.origin }, maxRedirects: 0 })).status()).toBe(403);
  } finally {
    setAdminPermission(administrator.id, true);
  }
});

test("검수한 사건만 공개하고 회차별 미리보기·철회·이력 복원을 확인한다", async ({ page, context }) => {
  const continuityId = await towerScope();
  const id = randomUUID();
  const title = `[테스트] 검수 사건 ${id}`;
  const { data: source } = await testDatabase().from("sources").select("id")
    .eq("continuity_id", continuityId).eq("safe_label", "[테스트] 10회차 근거").single();
  const values = { title, reveal_seq: 10, canon_status: "confirmed", source_id: source?.id, review_note: "내부 대조 메모" };
  const payload = { continuityId, records: [{ table: "events", id }], action: "publish", reason: "공개 확인" };
  const recap = async (upTo: number) => {
    const result = await page.request.get(`/works/tower-of-god/recap?continuity=original&upTo=${upTo}`);
    expect(result.status()).toBe(200);
    return result.text();
  };
  await installAuthSession(context, administrator);
  await page.setViewportSize({ width: 320, height: 720 });
  try {
    expect((await postCms(page, contentRoute, { table: "events", action: "create", id, continuityId, values })).status()).toBe(200);
    expect((await postCms(page, "/api/admin/review", payload, "http://localhost:4321")).status()).toBe(403);
    expect((await postCms(page, "/api/admin/review", payload)).status()).toBe(422);
    expect((await postCms(page, "/api/admin/review", { ...payload, action: "review", reason: "  " })).status()).toBe(422);
    await page.goto(`/admin/content?table=events&continuityId=${continuityId}&id=${id}`);
    const reason = page.getByLabel("검수·변경 사유");
    async function change(action: string, state: string) {
      await reason.fill("자동화 검수 근거");
      await page.getByRole("button", { name: action, exact: true }).click();
      await expect(page.getByRole("heading", { name: `검수 상태 · ${state}` })).toBeVisible();
    }
    await change("검수 요청", "검수 중");
    expect(await recap(10)).not.toContain(title);
    await change("승인 및 공개", "공개 중");
    expect(await recap(9)).not.toContain(title);
    const published = await recap(10);
    expect(published).toContain(title);
    expect(published).not.toContain("내부 대조 메모");
    await page.getByLabel(/독자 화면/).selectOption("10");
    const opened = page.waitForEvent("popup");
    await page.getByRole("button", { name: "공개된 복귀 요약 미리보기" }).click();
    const preview = await opened;
    await expect(preview.getByText(title, { exact: true })).toBeVisible();
    await preview.close();
    await change("공개 철회", "철회됨");
    expect(await recap(10)).not.toContain(title);
    await change("초안으로 전환", "초안");
    const json = page.getByLabel("초안 JSON");
    await json.fill(JSON.stringify({ ...values, title: "변경된 제목" }));
    await page.getByRole("button", { name: "초안 저장" }).click();
    await expect(page.getByRole("heading", { name: "변경된 제목" })).toBeVisible();
    await page.locator("summary").filter({ hasText: /^등록 ·/ }).click();
    await page.getByRole("button", { name: "이 버전을 편집기에 불러오기" }).click();
    expect(JSON.parse(await json.inputValue()).title).toBe(title);
    await page.getByRole("button", { name: "초안 저장" }).click();
    await expect(page.getByRole("heading", { name: title })).toBeVisible();
    await expect(page.getByRole("heading", { name: "검수 상태 · 초안" })).toBeVisible();
    expect(await recap(10)).not.toContain(title);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
  } finally {
    await deleteTestRows("events", [id]);
  }
});

test("관리자가 제보에 처리 사유를 남기면 접수 목록에서 빠진다", async ({ context, page }) => {
  const id = randomUUID();
  const message = `테스트 제보 ${id}`;
  const runSql = (statement: string) => execFileSync("docker", [
    "--context", dockerContext, "exec", "supabase_db_duckhoowiki", "psql",
    "-X", "-q", "-U", "postgres", "-d", "postgres", "-v", "ON_ERROR_STOP=1", "-c", statement,
  ]);
  runSql(`insert into public.reports (id,target_kind,target_id,sanitized_message)
    values ('${id}','events','${randomUUID()}','${message}')`);
  try {
    await installAuthSession(context, administrator);
    await page.setViewportSize({ width: 320, height: 720 });
    await page.goto("/admin/reports");
    const row = page.getByRole("listitem").filter({ hasText: id });
    await row.getByLabel("처리 사유").fill("테스트 원작 대조 완료");
    await row.getByRole("button", { name: "수정 완료" }).click();
    await expect(page.getByRole("status")).toHaveText("처리 결과를 저장했습니다.");
    await expect(row).toHaveCount(0);
    await page.getByRole("link", { name: "수정 완료" }).click();
    await expect(row).toContainText("테스트 원작 대조 완료");
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
  } finally {
    runSql(`delete from public.reports where id='${id}'`);
  }
});

test("관리자가 화면에서 출처 초안을 만들고 수정하고 삭제한다", async ({ context, page }) => {
  const scope = await towerScope();
  const title = `[테스트] CMS 출처 ${randomUUID()}`;
  const updatedTitle = `${title} 수정`;
  await installAuthSession(context, administrator);
  await page.setViewportSize({ width: 320, height: 720 });
  await page.goto("/admin");
  await page.getByRole("link", { name: "초안·출처 편집" }).click();
  await expect(page.getByRole("heading", { name: "초안·출처 편집", level: 1 })).toBeVisible();
  await page.getByLabel("설정 기준", { exact: true }).selectOption(scope);
  await page.getByLabel("편집 항목", { exact: true }).selectOption("sources");
  await page.getByRole("button", { name: "목록 보기" }).click();
  await expect(page.getByRole("heading", { name: "출처 목록", exact: true })).toBeVisible();
  await page.getByRole("link", { name: "새 초안" }).click();
  const editor = page.getByRole("textbox", { name: "초안 JSON" });
  const source = { kind: "note", safe_label: title, locator: "자동화 가상 메모", rights_status: "unknown", reveal_seq: 10 };

  try {
    await editor.fill(JSON.stringify(source));
    await page.getByRole("button", { name: "초안 저장" }).click();
    await page.getByRole("link", { name: title, exact: true }).click();
    await expect(page.getByRole("heading", { name: title, exact: true })).toBeVisible();
    await expect(editor).toHaveValue(/"unknown"/);
    const id = new URL(page.url()).searchParams.get("id");
    if (!id) throw new Error("The selected source must have an ID in the URL.");
    await editor.fill(JSON.stringify({ ...source, safe_label: updatedTitle, rights_status: "original_demo" }));
    await page.getByRole("button", { name: "초안 저장" }).click();
    await expect(page.getByRole("link", { name: updatedTitle, exact: true })).toBeVisible();
    await expect(editor).toHaveValue(/"original_demo"/);
    expect(await readTestRows("sources", [id])).toMatchObject([{ safe_label: updatedTitle, rights_status: "original_demo" }]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);

    await page.getByRole("button", { name: "초안 삭제" }).click();
    await page.getByRole("button", { name: "삭제 확인" }).click();
    await expect(page.getByRole("link", { name: updatedTitle, exact: true })).toHaveCount(0);
    expect(await readTestRows("sources", [id])).toEqual([]);
  } finally {
    const { error } = await testDatabase().from("sources").delete().in("safe_label", [title, updatedTitle]);
    if (error) throw new Error("Local CMS source cleanup failed.");
  }
});

test("가져오기 미리보기는 저장하지 않고 명시적으로 적용한 뒤에도 검수 초안은 공개되지 않는다", async ({ context, page }) => {
  const scope = await towerScope();
  const source = randomUUID();
  const entity = randomUUID();
  const entityName = `[테스트] 비공개 초안 ${entity}`;
  const reviewNote = "합성 자료에서 확인되지 않아 검수 대기 중";
  await installAuthSession(context, administrator);
  await page.goto("/admin");
  await page.getByRole("link", { name: "JSON 가져오기" }).click();
  await page.getByLabel("설정 기준").selectOption(scope);
  const json = page.getByRole("textbox", { name: "가져올 JSON" });
  const input = JSON.stringify({ records: [
    { table: "entities", id: entity, values: { kind: "character", safe_name: entityName, canon_status: "theory", source_id: source, reveal_part: { part_key: "part-1", part_episode_no: 10 }, review_note: reviewNote } },
    { table: "sources", id: source, values: { kind: "note", safe_label: "[테스트] 가져오기 출처", rights_status: "original_demo", locator: "가상 공개 순서 10", reveal_seq: 10 } },
  ] });
  try {
    await json.fill(input);
    await page.getByRole("button", { name: "가져오기 미리보기" }).click();
    await expect(page.getByText("초안 2개를 확인했습니다.", { exact: true })).toBeVisible();
    expect(await readTestRows("entities", [entity])).toEqual([]);
    expect(await readTestRows("sources", [source])).toEqual([]);
    await json.fill(input + "\n");
    await expect(page.getByRole("button", { name: "초안으로 가져오기" })).toHaveCount(0);
    await page.getByRole("button", { name: "가져오기 미리보기" }).click();
    await page.getByRole("button", { name: "초안으로 가져오기" }).click();
    await expect(page.getByText("초안 2개를 저장했습니다.", { exact: true })).toBeVisible();
    expect(await readTestRows("entities", [entity])).toMatchObject([
      { status: "draft", continuity_id: scope, source_id: source, reveal_seq: 10, canon_status: "theory", review_note: reviewNote },
    ]);
    expect(await readTestRows("sources", [source])).toMatchObject([{ status: "draft" }]);
    const read = await page.request.get("/api/works/tower-of-god/world?upTo=all");
    expect(read.status()).toBe(200);
    expect(await read.text()).not.toContain(entityName);
  } finally {
    await deleteTestRows("entities", [entity]);
    await deleteTestRows("sources", [source]);
  }
});

test("CMS API는 잘못된 부·회차·권리와 교차 기준을 거부하고 일괄 쓰기를 되돌린다", async ({ page, context }) => {
  const scope = await towerScope();
  const anime = await towerScope("anime");
  const source = randomUUID();
  const invalid = randomUUID();
  const values = { kind: "note", safe_label: "[테스트] 원자성 출처", locator: "검증 전용", rights_status: "original_demo", reveal_seq: 30 };
  const sourceRow = { table: "sources", id: source, values };
  await installAuthSession(context, administrator);
  try {
    const foreignOrigin = await postCms(page, importRoute, { continuityId: scope, records: [sourceRow], dryRun: true }, "http://localhost:4321");
    expect(foreignOrigin.status()).toBe(403);

    const rejected = await postCms(page, importRoute, { continuityId: scope, dryRun: false, records: [
      sourceRow,
      { table: "entities", id: invalid, values: { kind: "character", safe_name: "[테스트] 시점 오류", reveal_seq: 10, source_id: source } },
    ] });
    expect(rejected.status()).toBe(422);
    expect(await readTestRows("sources", [source])).toEqual([]);
    expect(await readTestRows("entities", [invalid])).toEqual([]);

    for (const [input, status] of [
      [{ ...sourceRow, values: { ...values, rights_status: "invalid-rights" } }, 422],
      [{ ...sourceRow, values: { ...values, reveal_seq: 31 } }, 422],
      [{ ...sourceRow, values: { ...values, reveal_seq: null, reveal_part: { part_key: "not-registered", part_episode_no: 1 } } }, 422],
      [{ ...sourceRow, values: { ...values, status: "published" } }, 422],
    ] as const) {
      expect((await postCms(page, importRoute, { continuityId: scope, dryRun: true, records: [input] })).status()).toBe(status);
    }
    expect((await postCms(page, importRoute, { continuityId: scope, dryRun: true, records: [sourceRow, sourceRow] })).status()).toBe(409);

    const created = await postCms(page, importRoute, { continuityId: scope, dryRun: false, records: [sourceRow] });
    expect(created.status()).toBe(200);
    const cross = await postCms(page, contentRoute, {
      table: "entities", action: "create", id: invalid, continuityId: anime,
      values: { kind: "character", safe_name: "[테스트] 교차 기준 오류", reveal_seq: 10, source_id: source },
    });
    expect(cross.status()).toBe(422);
    expect(await readTestRows("entities", [invalid])).toEqual([]);
  } finally {
    await deleteTestRows("entities", [invalid]);
    await deleteTestRows("sources", [source]);
  }
});
