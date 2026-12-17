import { expect, test } from "@playwright/test";

const detailPath = "/works/tower-of-god";
const encyclopediaPath = `${detailPath}/encyclopedia`;
const explorer = "[테스트] 인물 A";
const team = "[테스트] 탐사대";
const family = "[테스트] 은빛 집단";
const futureDetails = /30회차 별명|은빛 집단 소속 근거|관측 담당|관측과 감지 근거|흐름 감지/;

test("320px에서 공개된 인물과 소속을 출처와 함께 양방향으로 탐색한다", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 720 });
  await page.goto(detailPath);
  await page.getByRole("link", { name: "인물·조직·설정 백과" }).click();
  await expect(page.getByRole("heading", { name: "인물·조직·설정 백과", level: 1 })).toBeVisible();
  await expect(page.getByText("현재 공개 범위에서 볼 수 있는 항목이 없습니다.")).toBeVisible();

  await page.getByRole("combobox", { name: "읽은 회차" }).selectOption("10");
  await page.getByRole("button", { name: "적용" }).click();
  const list = page.getByRole("region", { name: "등장인물 목록" });
  await list.getByRole("link", { name: explorer }).press("Enter");

  const profile = page.locator("#entry-detail");
  await expect(profile.getByRole("heading", { name: explorer })).toBeVisible();
  const alias = profile.getByRole("listitem").filter({ hasText: "[테스트] 길잡이 A" });
  await expect(alias).toContainText("10회차 공개");
  await expect(alias).toContainText("[테스트] 탐사 기록 근거");
  await expect(profile).not.toContainText(futureDetails);

  const membership = profile.getByRole("listitem").filter({ has: page.getByRole("link", { name: team, exact: true }) });
  await expect(membership).toContainText("[테스트] 탐사대 소속 근거");
  await membership.getByRole("link", { name: team }).click();
  await expect(profile.getByRole("heading", { name: team })).toBeVisible();
  await expect(profile.getByRole("heading", { name: "구성원" })).toBeVisible();
  expect(new URL(page.url()).searchParams.get("category")).toBe("organizations");
  expect(new URL(page.url()).searchParams.get("upTo")).toBe("10");
  await profile.getByRole("link", { name: explorer }).click();
  await expect(profile.getByRole("heading", { name: explorer })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
});

test("30회차 분류와 상세가 공개되고 회차를 낮추면 이전 상세가 닫힌다", async ({ page }) => {
  await page.goto(`${encyclopediaPath}?category=organizations&upTo=29`);
  const organizations = page.getByRole("region", { name: "조직 목록" });
  await expect(organizations.getByRole("link", { name: family })).toBeVisible();
  await expect(organizations.getByRole("heading", { name: "세력", exact: true })).toBeVisible();
  await expect(organizations.getByRole("heading", { name: "가문", exact: true })).toHaveCount(0);

  const controls = page.getByRole("navigation", { name: "백과 분류" });
  await controls.getByRole("link", { name: "설정", exact: true }).click();
  const settings = page.getByRole("region", { name: "설정 목록" });
  await expect(settings.getByRole("heading", { name: "신수", exact: true })).toBeVisible();
  await expect(settings.getByRole("heading", { name: "능력", exact: true })).toHaveCount(0);

  const progress = page.getByRole("combobox", { name: "읽은 회차" });
  const apply = page.getByRole("button", { name: "적용" });
  await progress.selectOption("30");
  await apply.click();
  for (const category of ["신수", "능력", "포지션"]) {
    await expect(settings.getByRole("heading", { name: category, exact: true })).toBeVisible();
  }
  await controls.getByRole("link", { name: "조직", exact: true }).click();
  await expect(organizations.getByRole("heading", { name: "가문", exact: true })).toBeVisible();
  await organizations.getByRole("link", { name: family }).click();

  const profile = page.locator("#entry-detail");
  await expect(profile.getByRole("heading", { name: family })).toBeVisible();
  await profile.getByRole("link", { name: explorer }).click();
  await expect(profile.getByText("[테스트] 30회차 별명", { exact: true })).toBeVisible();
  await expect(profile.getByText("[테스트] 30회차 관계 근거", { exact: true })).toBeVisible();
  await expect(profile.getByText("[테스트] 관측 담당", { exact: true })).toBeVisible();
  await expect(profile.getByText("[테스트] 은빛 집단 소속 근거", { exact: true })).toBeVisible();
  await profile.getByRole("link", { name: "[테스트] 흐름 감지" }).click();
  await expect(profile.getByRole("heading", { name: "사용 인물" })).toBeVisible();

  await progress.selectOption("10");
  await apply.click();
  await expect(profile).toHaveCount(0);
  await expect(settings.getByRole("link")).toHaveText(["[테스트] 신수 기초 규칙"]);
  expect(new URL(page.url()).searchParams.has("entry")).toBe(false);
  await controls.getByRole("link", { name: "등장인물", exact: true }).click();
  await page.getByRole("region", { name: "등장인물 목록" }).getByRole("link", { name: explorer }).click();
  await expect(profile.getByRole("heading", { name: explorer })).toBeVisible();
  await expect(profile).not.toContainText(futureDetails);
});

test("서버 HTML은 미래 별칭·소속·출처를 제외하고 숨은 항목과 없는 항목에 404를 반환한다", async ({ request }) => {
  const highRange = await request.get("/api/works/tower-of-god/world?upTo=30");
  expect(highRange.status()).toBe(200);
  const { entities } = await highRange.json() as { entities: Array<{ id: string; safe_name: string }> };
  const explorerId = entities.find(({ safe_name }) => safe_name === explorer)?.id;
  const futureId = entities.find(({ safe_name }) => safe_name === "[테스트] 30회차 인물 C")?.id;
  expect(explorerId).toBeTruthy();
  expect(futureId).toBeTruthy();

  const before = await request.get(`${encyclopediaPath}?upTo=29&entry=${explorerId}`);
  expect(before.status()).toBe(200);
  const markup = await before.text();
  expect(markup).toContain("탐사대 소속 근거");
  expect(markup).not.toMatch(futureDetails);
  expect(markup).not.toContain(futureId);

  for (const entry of [futureId, "11111111-1111-4111-8111-111111111111"]) {
    const hidden = await request.get(`${encyclopediaPath}?upTo=10&entry=${entry}`);
    expect(hidden.status()).toBe(404);
    const notFound = await hidden.text();
    expect(notFound).toContain("항목을 찾을 수 없습니다");
    expect(notFound).not.toContain("30회차 인물 C");
  }
});

test("애니판 동명 인물은 자체 별칭과 출처만 표시한다", async ({ page }) => {
  await page.goto(`${encyclopediaPath}?continuity=anime&upTo=10`);
  await page.getByRole("link", { name: explorer }).click();
  const profile = page.locator("#entry-detail");
  await expect(profile.getByText("[테스트] 애니판 별칭", { exact: true })).toBeVisible();
  await expect(profile.getByText("[테스트] 애니판 인물 근거", { exact: true }).first()).toBeVisible();
  await expect(profile).not.toContainText(/길잡이 A|탐사대|탐사 기록 근거/);
  expect(new URL(page.url()).searchParams.get("continuity")).toBe("anime");
});
