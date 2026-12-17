import { expect, test } from "@playwright/test";

const work = "/works/tower-of-god";
const path = `${work}/worldlines`;

test("작품에서 세계선 지도를 열고 전환의 방향과 공개 회차가 다른 사건의 근거를 확인한다", async ({ page }) => {
  await page.goto(work);
  await page.getByRole("link", { name: "세계선 탐색" }).click();
  await expect(page.getByRole("heading", { name: "단일 세계선" })).toBeVisible();
  await expect(page.getByRole("main")).not.toContainText(/20회차|순환/);
  await page.getByRole("combobox", { name: "읽은 회차" }).selectOption("20");
  await page.getByRole("button", { name: "적용" }).click();
  const map = page.getByRole("region", { name: "세계선 지도" });
  await expect(map.getByText("분기 · 20")).toBeVisible();
  await map.getByText("분기 · 20").click();
  await expect(page).toHaveURL(/#transition-/);
  const row = page.getByRole("article");
  await expect(row).toHaveCount(1);
  await expect(row).not.toContainText("순환");
  await row.getByText("전환과 사건의 출처").click();
  await expect(row.getByText(/10회차 근거/)).toBeVisible();
  await expect(row.getByText(/20회차 분기 근거/)).toBeVisible();
  await map.getByRole("link", { name: /20회차 분기/ }).click();
  await expect(page).toHaveURL(/line=branch/);
  await row.getByRole("link", { name: /10회차 사건/ }).click();
  await expect(page).toHaveURL(/timeline\?continuity=original&upTo=20&line=branch#event-/);
  await expect(page.locator("article:target")).toContainText("10회차 사건");
  await expect(page.getByRole("main")).toContainText("분기 전용 사건");
  await page.getByRole("link", { name: "세계선 탐색" }).click();
  await expect(page.getByRole("navigation", { name: "세계선 필터" }).locator('[aria-current="page"]')).toContainText("20회차 분기");
});

test("320px 목록에서 순환과 설정 기준 전환을 확인하고 공개 범위를 낮춘다", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 740 });
  await page.goto(`${path}?upTo=29&line=branch`);
  await page.getByRole("link", { name: /스포일러 포함/ }).click();
  const progress = page.getByRole("combobox", { name: "읽은 회차" });
  await expect(progress).toHaveValue("all");
  await expect(page.getByText(/순환 경로/)).toHaveCount(2);
  await expect(page.getByRole("region", { name: "세계선 지도" })).toBeHidden();
  const back = page.getByRole("article").last();
  await expect(back).toContainText(/20회차 분기.*기본 세계선/);
  await back.getByText("전환과 사건의 출처").click();
  await expect(back.getByText(/세계선 이동 근거/)).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
  await progress.selectOption("10");
  await page.getByRole("button", { name: "적용" }).click();
  await expect(page.getByRole("main")).not.toContainText(/분기|과거 사건|순환|이동 근거/);
  await page.getByRole("combobox", { name: "설정 기준" }).selectOption("anime");
  await expect(progress).toHaveValue("0");
  await progress.selectOption("10");
  await page.getByRole("button", { name: "적용" }).click();
  await expect(page.getByRole("main")).toContainText("애니판 세계선");
  await expect(page.getByRole("main")).not.toContainText(/기본 세계선|분기|과거 사건/);
});

test("미래·철회·초안 전이를 HTML과 서버 컴포넌트 응답에서 제외한다", async ({ request }) => {
  for (const headers of [undefined, { RSC: "1" }]) {
    for (const upTo of [19, 29, 30]) {
      const response = await request.get(`${path}?upTo=${upTo}`, { headers });
      expect(response.ok()).toBe(true);
      const body = await response.text();
      expect(body).not.toMatch(/미공개 전이 근거|철회된 근거|분기 전용 사건|00202ec5-84ab|7fdea97a-ac55/);
      if (upTo < 20) expect(body).not.toMatch(/20회차 분기|9072e729-fb72|10회차 사건/);
      if (upTo < 30) expect(body).not.toMatch(/순환 경로|이동 근거|과거 사건|f585d4f8-852e/);
    }
  }
});

test("한국어 검수본에 가상 세계선을 보충하지 않는다", async ({ page }) => {
  test.skip(process.env.DUCKHOO_TEST_RECAP !== "1", "로컬 검수본에서만 실행");
  await page.goto(`${path}?continuity=original-kr&upTo=3`);
  await expect(page.getByRole("main")).toContainText("출처가 확인된 세계선이 없습니다");
  await expect(page.getByRole("main")).not.toContainText(/테스트|기본 세계선|애니판|분기/);
});
