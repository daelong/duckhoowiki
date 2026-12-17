import { expect, test, type Page } from "@playwright/test";

const work = "/works/tower-of-god";
const progress = (page: Page) => page.getByRole("combobox", { name: "읽은 회차", exact: true });
const edition = (page: Page) => page.getByRole("combobox", { name: "설정 기준", exact: true });
const tabs = (page: Page) => page.getByRole("navigation", { name: "세계관 탐색" });

async function apply(page: Page, sequence: string) {
  await progress(page).selectOption(sequence);
  await page.getByRole("button", { name: "적용", exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`[?&]upTo=${sequence}(?:&|$)`));
}

test("작품에서 적용한 범위를 모든 탭과 다음 방문에 유지하고 기준별 진도를 분리한다", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 760 });
  await page.goto(work);
  await expect(progress(page)).toHaveValue("0");
  await expect(tabs(page).getByRole("link", { name: "복귀 요약" })).toHaveAttribute("href", `${work}/recap?continuity=original&upTo=0`);
  await apply(page, "30");
  for (const name of ["세계관 구조", "인물·조직·설정 백과", "관계도", "세계선 탐색", "복귀 요약", "사건 타임라인"]) {
    await tabs(page).getByRole("link", { name, exact: true }).click();
    await expect(page).toHaveURL(/continuity=original&upTo=30/);
    await expect(progress(page)).toHaveValue("30");
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
  }
  await edition(page).selectOption("anime");
  await expect(progress(page)).toHaveValue("0");
  await expect(progress(page).getByRole("option", { name: "1부 30화" })).toHaveCount(0);
  await apply(page, "4");
  await expect(page.getByRole("main")).not.toContainText("과거 사건");
  await page.goto(work);
  await expect(edition(page)).toHaveValue("anime");
  await expect(progress(page)).toHaveValue("4");
  await edition(page).selectOption("original");
  await expect(progress(page)).toHaveValue("30");
  await apply(page, "10");
  await page.goto(`${work}/worldlines?continuity=anime`);
  await expect(progress(page)).toHaveValue("4");
  await page.goto(`${work}/timeline`);
  await expect(progress(page)).toHaveValue("10");
});

test("공유 링크와 0회차가 저장값보다 우선하며 전체 보기는 자동 저장하지 않는다", async ({ page }) => {
  await page.goto(`${work}/worldlines`);
  await apply(page, "10");
  await page.goto(`${work}/worldlines?continuity=original&upTo=0`);
  await expect(progress(page)).toHaveValue("0");
  await expect(page.getByRole("heading", { name: "단일 세계선" })).toBeVisible();
  await page.getByRole("link", { name: /스포일러 포함/ }).click();
  await expect(progress(page)).toHaveValue("all");
  await tabs(page).getByRole("link", { name: "사건 타임라인" }).click();
  await expect(page).toHaveURL(/upTo=all/);
  await expect(page.getByRole("main")).toContainText("과거 사건");
  await page.goto(`${work}/timeline`);
  await expect(progress(page)).toHaveValue("10");
  await expect(page.getByRole("main")).not.toContainText("과거 사건");
});

test("링크 복사는 현재 세계선과 범위를 유지하고 회차를 내리면 분기와 선택을 지운다", async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "clipboard", { value: {
      writeText: async (value: string) => { document.documentElement.dataset.copied = value; },
    } });
  });
  await page.goto(`${work}/worldlines?upTo=30&line=branch`);
  await page.getByRole("button", { name: "링크 복사" }).click();
  await expect(page.getByText("링크를 복사했습니다.")).toBeVisible();
  const copied = new URL((await page.locator("html").getAttribute("data-copied"))!);
  expect(Object.fromEntries(copied.searchParams)).toEqual({ continuity: "original", upTo: "30", line: "branch" });
  await page.goto(copied.href);
  await tabs(page).getByRole("link", { name: "사건 타임라인" }).click();
  await expect(page.getByRole("main")).toContainText("분기 전용 사건");
  await progress(page).selectOption("10");
  await expect(page.getByRole("main")).not.toContainText(/branch|분기 전용 사건|과거 사건/);
  await page.getByRole("button", { name: "적용", exact: true }).click();
  await expect(page).toHaveURL(`${work}/timeline?continuity=original&upTo=10&order=story`);
  expect(new URL(page.url()).searchParams.has("line")).toBe(false);
  await expect(page.getByRole("main")).not.toContainText(/분기 전용 사건|과거 사건/);
  await page.goBack();
  await expect(page).toHaveURL(`${work}/worldlines?continuity=original&upTo=10`);
  await expect(page.getByRole("main")).not.toContainText(/20회차 분기|순환 경로/);
});

test("저장소가 차단되거나 잘못된 진도가 있어도 전체 공개로 넓히지 않는다", async ({ page }) => {
  await page.goto(work);
  await apply(page, "30");
  await page.evaluate(() => localStorage.setItem("duckhoowiki:reading:tower-of-god:original", "all"));
  await page.goto(`${work}/timeline`);
  await expect(progress(page)).toHaveValue("0");
  await page.addInitScript(() => {
    Object.defineProperty(window, "localStorage", { get() { throw new Error("blocked"); } });
  });
  await page.goto(`${work}/timeline`);
  await apply(page, "10");
  await expect(page.getByRole("article")).toContainText("10회차 사건");
  await expect(page.getByRole("main")).not.toContainText("과거 사건");
});

test("늦게 도착하는 범위 요청을 취소하고 마지막으로 적용한 회차만 남긴다", async ({ page }) => {
  const path = `${work}/timeline`;
  await page.goto(`${path}?upTo=30`);
  await expect(page.getByRole("main")).toContainText("과거 사건");
  const slow = /timeline\?.*upTo=29(?:&|$)/;
  const intercepted = page.waitForRequest(slow);
  const next = page.waitForRequest(/timeline\?.*upTo=10(?:&|$)/);
  const cancelled = page.waitForEvent("requestfailed", (request) => slow.test(request.url()));
  await page.route(slow, async (route) => {
    await next;
    await route.continue();
  });
  await progress(page).selectOption("29");
  await expect(page.getByRole("main")).not.toContainText("과거 사건");
  await page.getByRole("button", { name: "적용" }).click({ noWaitAfter: true });
  await intercepted;
  // Locator actions wait for navigation. Use the focused form while the first request is held.
  await page.keyboard.press("Shift+Tab");
  await page.keyboard.press("Home");
  for (let i = 0; i < 10; i++) await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Tab");
  await page.keyboard.press("Enter");
  expect((await cancelled).failure()?.errorText).toContain("ERR_ABORTED");
  await expect(page).toHaveURL(/upTo=10(?:&|$)/);
  await expect(progress(page)).toHaveValue("10");
  await expect(page.getByRole("article")).toHaveCount(1);
});
