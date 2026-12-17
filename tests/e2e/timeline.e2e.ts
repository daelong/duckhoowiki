import { expect, test } from "@playwright/test";

const work = "/works/tower-of-god";
const path = `${work}/timeline`;
const past = "30회차에 밝혀지는 과거 사건";

test("작품에서 타임라인을 열고 발생순·공개순과 사건 출처를 대조한다", async ({ page }) => {
  await page.goto(work);
  await page.getByRole("link", { name: "사건 타임라인" }).click();
  await expect(page.getByText(/공개된 사건이 없습니다/)).toBeVisible();
  await page.getByRole("combobox", { name: "읽은 회차" }).selectOption("30");
  await page.getByRole("button", { name: "적용" }).click();
  const events = page.getByRole("article");
  await expect(events).toHaveCount(2);
  await expect(events.first()).toContainText(past);
  await events.first().getByText("출처와 공개 시점").click();
  await expect(events.first()).toContainText("후행 층·장소 근거");
  await page.getByRole("link", { name: "공개순" }).click();
  await expect(events.first()).toContainText("10회차 사건");
  await expect(events.first()).toContainText("참여는 30회차 공개");
  await expect(events.last()).toContainText(past);
  await events.first().getByRole("link", { name: /인물 A/ }).click();
  await page.getByRole("link", { name: "인물별 방문 기록" }).click();
  await expect(page.getByRole("heading", { name: /인물 A의 방문 기록/ })).toBeVisible();
  await expect(events).toHaveCount(2);
});

test("원작 검수본은 공개 순서를 유지하고 가상 사건과 섞이지 않는다", async ({ page }) => {
  test.skip(process.env.DUCKHOO_TEST_RECAP !== "1", "로컬 한국어 원작 검수본에서만 실행");
  await page.goto(`${work}/recap?continuity=original-kr&upTo=3`);
  await page.getByRole("link", { name: "사건 타임라인" }).click();
  await expect(page.getByRole("article")).toHaveCount(4);
  const main = page.getByRole("main");
  await expect(main).toContainText("순서 불명");
  await expect(main).toContainText("에반이 밤에게 건넨 포켓");
  await expect(main).not.toContainText("[테스트]");
  await page.getByRole("combobox", { name: "읽은 회차" }).selectOption({ label: "1부 1화" });
  await page.getByRole("button", { name: "적용" }).click();
  await expect(page).toHaveURL(/\bupTo=2\b/);
  await expect(page.getByRole("article")).toHaveCount(2);
  await expect(main).not.toContainText(/포켓|유리|에반|2화 중반/);
});

test("320px에서 방문과 층을 탐색하고 회차를 내리면 늦게 드러난 장소와 참여가 사라진다", async ({ page, request }) => {
  await page.setViewportSize({ width: 320, height: 740 });
  await page.goto(`${path}?upTo=30`);
  await page.getByLabel("인물 선택").selectOption({ label: "[테스트] 인물 A" });
  await page.getByRole("button", { name: "보기", exact: true }).click();
  await expect(page.getByRole("heading", { name: /인물 A의 방문 기록/ })).toBeVisible();
  await expect(page.getByRole("article").first()).toContainText("7층");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
  await page.getByRole("link", { name: /7층/ }).click();
  await page.getByRole("link", { name: "이곳의 사건과 방문 기록" }).click();
  await expect(page.getByRole("article")).toHaveCount(1);
  await expect(page.getByRole("article")).toContainText("상층 기록실");
  await page.getByRole("combobox", { name: "읽은 회차" }).selectOption("10");
  await page.getByRole("button", { name: "적용" }).click();
  await expect(page.getByRole("heading", { name: "전체 사건" })).toBeVisible();
  await expect(page.getByRole("article")).not.toContainText(/상층|인물 A|7층/);
  await expect(page.getByRole("article")).toContainText("2층");
  for (const headers of [undefined, { RSC: "1" }]) {
    const response = await request.get(`${path}?upTo=29`, { headers });
    expect(response.ok()).toBe(true);
    expect(await response.text()).not.toMatch(/상층 기록실|후행 층·장소 근거|과거 사건|분기 전용 사건/);
  }
});
