import { expect, test } from "@playwright/test";

const detailPath = "/works/tower-of-god";
const worldPath = `${detailPath}/world`;
const earlyFloor = "[테스트] 입구 층";
const lateFloor = "[테스트] 상층 회랑";

test("모바일에서 작품 상세로 들어가 공개 회차에 맞는 층과 출처를 탐색한다", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 720 });
  await page.goto(detailPath);
  await page.getByRole("link", { name: "Tower Explorer", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Tower Explorer", level: 1 })).toBeVisible();

  const list = page.getByRole("region", { name: "층별 목록" });
  await expect(list.getByRole("link")).toHaveCount(1);
  await expect(list.getByRole("link", { name: `층 번호 미상 ${earlyFloor}` })).toBeVisible();
  await list.getByRole("link", { name: /입구 층/ }).press("Enter");
  const selected = page.locator("#space-detail");
  await expect(selected.getByRole("heading", { name: earlyFloor })).toBeVisible();
  await expect(selected.getByText("[테스트] 소개 근거", { exact: true })).toBeVisible();
  await expect(selected.getByText("[테스트] 층 번호 공개 근거", { exact: true })).toHaveCount(0);

  const progress = page.getByRole("combobox", { name: "읽은 회차" });
  await progress.selectOption("10");
  await page.getByRole("button", { name: "적용" }).click();
  await expect(list.getByRole("link", { name: `2층 ${earlyFloor}` })).toBeVisible();
  expect(new URL(page.url()).searchParams.has("space")).toBe(false);
  await expect(list.getByRole("link")).toHaveCount(1);
  await list.getByRole("link", { name: /입구 층/ }).click();
  await expect(selected.getByText("[테스트] 층 번호 공개 근거", { exact: true })).toBeVisible();
  await selected.getByRole("link", { name: "[테스트] 소개 장소", exact: true }).click();
  await expect(selected.getByRole("heading", { name: "[테스트] 소개 장소" })).toBeVisible();
  await expect(selected.getByText("[테스트] 소개 문장", { exact: true })).toBeVisible();
  expect(new URL(page.url()).searchParams.get("upTo")).toBe("10");

  await progress.selectOption("30");
  await page.getByRole("button", { name: "적용" }).click();
  await expect(list.getByRole("link")).toHaveText([`2층${earlyFloor}`, `7층${lateFloor}`]);
  await list.getByRole("link", { name: `7층 ${lateFloor}` }).click();
  await expect(selected.getByRole("link", { name: "[테스트] 상층 기록실" })).toBeVisible();
  await expect(selected.getByText("[테스트] 후행 층·장소 근거", { exact: true })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
});

test("서버 HTML은 미래 공간을 숨기고 현재 범위 밖의 공간은 404를 반환한다", async ({ request }) => {
  const overview = await request.get(`${worldPath}?view=floors`);
  expect(overview.status()).toBe(200);
  const overviewMarkup = await overview.text();
  expect(overviewMarkup).toContain("층 번호 미상");
  expect(overviewMarkup).not.toMatch(/2층|7층|상층 회랑|상층 기록실|층 번호 공개 근거|후행 층·장소 근거/);

  const fullRange = await request.get("/api/works/tower-of-god/world?upTo=30");
  expect(fullRange.status()).toBe(200);
  const { entities } = await fullRange.json() as { entities: Array<{ id: string; safe_name: string }> };
  const hidden = entities.find((entity) => entity.safe_name === lateFloor);
  expect(hidden?.id).toBeTruthy();

  for (const space of [hidden?.id, "11111111-1111-4111-8111-111111111111"]) {
    const missing = await request.get(`${worldPath}?view=floors&upTo=10&space=${space}`);
    expect(missing.status()).toBe(404);
    const markup = await missing.text();
    expect(markup).toContain("공간을 찾을 수 없습니다");
    expect(markup).not.toMatch(/상층 회랑|상층 기록실|후행 층·장소 근거/);
  }
});

test("기본 구조는 포함 관계를 표시하고 애니판에는 전용 공간만 표시한다", async ({ page }) => {
  await page.goto(detailPath);
  await page.getByRole("link", { name: "세계관 구조", exact: true }).click();
  await expect(page.getByRole("heading", { name: "세계관 구조", level: 1 })).toBeVisible();
  const spaces = page.getByRole("region", { name: "공간 목록" });
  const tower = spaces.getByRole("listitem").filter({ has: page.getByRole("link", { name: "[테스트] 탑 구조", exact: true }) });
  await expect(tower.getByRole("link", { name: "[테스트] 소개 장소", exact: true })).toBeVisible();

  await page.goto(`${worldPath}?view=floors&continuity=anime&upTo=0`);
  await expect(page.getByRole("heading", { name: "세계관 구조", level: 1 })).toBeVisible();
  await expect(spaces.getByRole("link")).toHaveText(["[테스트] 애니판 전용 장소"]);
  await expect(page.getByRole("link", { name: "Tower Explorer", exact: true })).toHaveCount(0);
  await spaces.getByRole("link", { name: "[테스트] 애니판 전용 장소" }).click();
  const location = new URL(page.url());
  expect(location.searchParams.get("continuity")).toBe("anime");
  expect(location.searchParams.get("upTo")).toBe("0");
});
