import { expect, test } from "@playwright/test";

const path = "/works/tower-of-god/relationships";
const list = "관계 목록";

test("작품 상세에서 관계도를 열어 직접 관계, 줌, 관계 필터와 중심 선택을 사용한다", async ({ page }) => {
  await page.goto("/works/tower-of-god");
  await page.getByRole("link", { name: "관계도", exact: true }).click();
  await expect(page.getByRole("heading", { name: "관계도" })).toBeVisible();
  await expect(page.getByText("가상 테스트 자료로 구성한 관계도입니다.")).toBeVisible();
  await expect(page.getByText("원작 설정 기준 · 0회차")).toBeVisible();
  await expect(page.getByRole("main")).not.toContainText("인물 A");

  await page.getByRole("combobox", { name: "읽은 회차" }).selectOption("30");
  await page.getByRole("button", { name: "적용" }).click();
  const canvas = page.getByRole("region", { name: "관계도 캔버스" });
  const viewport = canvas.locator(".react-flow__viewport");
  await expect(canvas.getByText("형제자매", { exact: true })).toBeVisible();
  const transform = await viewport.evaluate((node) => getComputedStyle(node).transform);
  await canvas.getByRole("button", { name: "확대" }).click();
  await expect.poll(() => viewport.evaluate((node) => getComputedStyle(node).transform)).not.toBe(transform);
  const zoomed = await viewport.evaluate((node) => getComputedStyle(node).transform);
  await canvas.getByRole("button", { name: "축소" }).click();
  await expect.poll(() => viewport.evaluate((node) => getComputedStyle(node).transform)).not.toBe(zoomed);
  await canvas.getByRole("button", { name: "맞춤" }).click();

  await page.getByRole("navigation", { name: "관계 필터" }).getByRole("link", { name: "형제자매" }).click();
  const relations = page.getByRole("region", { name: list });
  await expect(relations.getByRole("listitem")).toHaveCount(1);
  await expect(relations).toContainText("30회차 관계 근거");
  await canvas.getByText("[테스트] 인물 B", { exact: true }).click();
  await expect(page.getByRole("heading", { name: "[테스트] 인물 B" })).toBeVisible();
  await expect(relations).toContainText("동료");
  await expect(relations).not.toContainText("은빛 집단");
});

test("320px와 키보드에서 목록을 탐색하고 범위를 낮추면 미래 관계와 선택을 지운다", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 740 });
  await page.goto(`${path}?upTo=0`);
  await page.goto(`${path}?upTo=30`);
  await expect(page.getByRole("region", { name: "관계도 캔버스" })).toHaveCount(0);
  const relations = page.getByRole("region", { name: list });
  const relationship = relations.getByRole("button", { name: /형제자매/ });
  await relationship.focus();
  await page.keyboard.press("Enter");
  await expect(relationship).toHaveAttribute("aria-pressed", "true");
  await expect(page.evaluate(() => document.documentElement.scrollWidth)).resolves.toBe(320);

  await page.getByRole("combobox", { name: "읽은 회차" }).selectOption("10");
  await page.getByRole("button", { name: "적용" }).click();
  await expect(relations).toContainText("동료");
  await expect(relations).not.toContainText(/형제자매|가문|은빛 집단 소속 근거/);
  await expect(relations.getByRole("button", { pressed: true })).toHaveCount(0);
  await page.reload();
  await expect(relations).not.toContainText("30회차 관계 근거");
  await page.goBack();
  await expect(page.getByRole("combobox", { name: "읽은 회차" })).toHaveValue("0");
  await expect(page.getByRole("main")).not.toContainText(/형제자매|30회차 관계 근거/);
  await page.goForward();
  await expect(page.getByRole("combobox", { name: "읽은 회차" })).toHaveValue("10");
  await expect(relations).not.toContainText("형제자매");

  await relations.getByRole("link", { name: "[테스트] 탐사대" }).focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("heading", { name: "[테스트] 탐사대" })).toBeVisible();
  await expect(relations.getByRole("link", { name: "[테스트] 인물 A" })).toBeVisible();
});

test("세계와 사건을 찾을 수 있고 미래 항목과 근거는 HTML에도 없으며 애니판과 분리된다", async ({ page, request }) => {
  const early = await request.get(`${path}?upTo=10`);
  expect(early.ok()).toBe(true);
  expect(early.headers()["cache-control"]).toMatch(/no-store/);
  const html = await early.text();
  const hidden = /SIBLING_OF|30회차 관계 근거|상층 기록실|과거 사건|분기 전용 사건|철회 인물|비공개 초안/;
  expect(html).not.toMatch(hidden);
  expect(html).toMatch(/noindex/);
  const flight = await request.get(`${path}?upTo=10`, { headers: { RSC: "1" } });
  expect(flight.headers()["content-type"]).toContain("text/x-component");
  expect(await flight.text()).not.toMatch(hidden);

  await page.goto(`${path}?upTo=10`);
  await page.getByLabel("이름으로 찾기").fill("탑 구조");
  await page.getByRole("button", { name: "검색" }).click();
  await expect(page.getByRole("heading", { name: "[테스트] 탑 구조" })).toBeVisible();
  await expect(page.getByRole("region", { name: list })).toContainText("포함");
  await expect(page.getByRole("region", { name: list })).not.toContainText("소개 장소");

  await page.getByLabel("이름으로 찾기").fill("10회차 사건");
  await page.getByRole("button", { name: "검색" }).click();
  await expect(page.getByRole("heading", { name: "[테스트] 10회차 사건" })).toBeVisible();
  await expect(page.getByRole("region", { name: list })).toContainText("표시할 직접 관계가 없습니다.");

  await page.getByRole("combobox", { name: "설정 기준", exact: true }).selectOption("anime");
  const progress = page.getByRole("combobox", { name: "읽은 회차" });
  await expect(progress).toHaveValue("0");
  await progress.selectOption("10");
  await page.getByRole("button", { name: "적용" }).click();
  await expect(page.getByText("애니메이션 설정 기준 · 10회차")).toBeVisible();
  await expect(page.getByRole("region", { name: list })).not.toContainText(/동료|탐사대/);
});
