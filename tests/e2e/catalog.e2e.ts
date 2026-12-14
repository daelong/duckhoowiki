import { expect, test } from "@playwright/test";

test("홈에서 한국어 작품명을 검색하고 스포일러 없는 상세를 연다", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "덕후위키", level: 1 })).toBeVisible();
  await page.getByRole("searchbox", { name: "작품 검색" }).fill("신의");
  await page.getByRole("button", { name: "검색", exact: true }).click();

  await expect(page).toHaveURL(/\/search\?/);
  expect(new URL(page.url()).searchParams.get("q")).toBe("신의");
  await page.getByRole("link", { name: "신의 탑", exact: true }).click();

  await expect(page).toHaveURL(/\/works\/tower-of-god$/);
  await expect(page.getByRole("heading", { name: "신의 탑", level: 1 })).toBeVisible();
  await expect(page.getByText(/0회차/).first()).toBeVisible();
  await expect(page.getByText("SIU", { exact: true })).toBeVisible();
  await expect(page).toHaveTitle(/신의 탑/);
});

test("영문 별칭을 키보드로 검색하고 목록에서 같은 작품을 찾는다", async ({ page }) => {
  await page.goto("/search");
  const term = page.getByRole("searchbox", { name: "작품 검색" });
  await term.fill("tOwEr of");
  await term.press("Enter");

  await expect(page.getByRole("link", { name: "신의 탑", exact: true })).toBeVisible();
  await page.goto("/works");
  await expect(page.getByRole("link", { name: "신의 탑", exact: true })).toBeVisible();
});

test("320px에서 검색 결과가 없어도 작품 목록과 상세로 이동할 수 있다", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 720 });
  await page.goto("/");
  await page.getByRole("searchbox", { name: "작품 검색" }).fill("등록되지 않은 작품");
  await page.getByRole("button", { name: "검색", exact: true }).click();
  await expect(page.getByRole("heading", { name: "검색 결과가 없습니다" })).toBeVisible();
  await page.getByRole("link", { name: "전체 작품 보기", exact: true }).click();
  await page.getByRole("link", { name: "신의 탑", exact: true }).click();
  await expect(page.getByRole("heading", { name: "신의 탑", level: 1 })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
});

test("상세 HTML은 쿼리로 공개 범위를 올려도 30회차 테스트 정보를 노출하지 않는다", async ({ request }) => {
  const detail = await request.get("/works/tower-of-god?upTo=30");
  expect(detail.status()).toBe(200);
  const html = await detail.text();
  expect(html).toContain("0회차");
  expect(html).not.toMatch(/30회차 별명|30회차에 밝혀지는 과거 사건|SIBLING_OF|비공개 초안 인물/);

  const missing = await request.get("/works/not-a-registered-work");
  expect(missing.status()).toBe(404);
});

test("작품 API는 유형 필터와 입력 오류를 처리하고 공개 필드만 반환한다", async ({ request }) => {
  const matches = await request.get("/api/works?q=Tower%20of&type=webtoon");
  expect(matches.status()).toBe(200);
  const listing = await matches.json();
  expect(listing.works).toEqual([expect.objectContaining({ slug: "tower-of-god", type: "webtoon" })]);
  expect(listing.works[0]).not.toHaveProperty("id");
  expect(listing.works[0]).not.toHaveProperty("publication_status");

  const wrongType = await request.get("/api/works?q=Tower%20of&type=anime");
  expect(wrongType.status()).toBe(200);
  expect((await wrongType.json()).works).toEqual([]);
  expect((await request.get("/api/works?q=Tower&q=God")).status()).toBe(400);

  const overview = await request.get("/api/works/tower-of-god");
  expect(overview.status()).toBe(200);
  const { work } = await overview.json();
  expect(work.title).toBe("신의 탑");
  expect(work).not.toHaveProperty("id");
  expect((await request.get("/api/works/not-a-registered-work")).status()).toBe(404);
});
