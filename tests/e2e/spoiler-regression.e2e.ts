import { expect, test } from "@playwright/test";

const work = "/works/tower-of-god";
const future = /30회차 별명|30회차 인물 C|30회차 관계 근거|동료 관계 종료|SIBLING_OF|상층 회랑|상층 기록실|후행 층·장소 근거|과거 사건|세계선 이동 근거/;
const unpublished = /비공개 초안|근거 철회 인물|철회된 근거|미공개 전이 근거|미확정 가설/;

test("탐색 화면의 HTML과 RSC는 30회차를 본 뒤에도 10회차 응답과 메타데이터를 분리한다", async ({ request }) => {
  const sections = [
    ["world", "상층 회랑"], ["encyclopedia", "30회차 인물 C"], ["relationships", "형제자매"],
    ["recap", "과거 사건"], ["timeline", "상층 기록실"], ["worldlines", "세계선 이동 근거"],
  ];
  for (const [section, proof] of sections) {
    for (const headers of [undefined, { RSC: "1" }]) {
      for (const upTo of [30, 10]) {
        const url = `${work}/${section}?continuity=original&upTo=${upTo}`;
        const response = await request.get(url, { headers });
        expect(response.status(), url).toBe(200);
        expect(response.headers()["content-type"]).toContain(headers ? "text/x-component" : "text/html");
        expect(response.headers()["cache-control"], url).toContain("no-store");
        const body = await response.text();
        expect(body, url).not.toMatch(unpublished);
        if (upTo === 30) expect(body, url).toContain(proof);
        else expect(body, url).not.toMatch(future);
        if (!headers) {
          const metadata = body.match(/<title>[^<]*<\/title>|<meta\b[^>]*>/gi)?.join("\n") ?? "";
          expect(metadata, url).toMatch(/<title>[^<]+<\/title>/);
          expect(metadata, url).toMatch(/name="robots"[^>]*noindex/);
          expect(metadata, url).not.toMatch(future);
          expect(metadata, url).not.toContain(proof);
        }
      }
    }
  }
});

test("30회차에 알려진 동료 관계 종료는 이전 회차의 관계를 지우거나 미리 노출하지 않는다", async ({ request }) => {
  const end = "인물 A와의 동료 관계 종료";
  const response = await request.get(`/api${work}/world?upTo=30`);
  const full = await response.json();
  const ally = full.relationships.find((row: { relation_type: string }) => row.relation_type === "ALLY_OF");
  expect(ally).toMatchObject({ reveal_seq: 10 });
  const profile = `${work}/encyclopedia?entry=${ally.to_entity_id}`;
  for (const upTo of [30, 29, 10]) {
    const page = await request.get(`${profile}&upTo=${upTo}`);
    expect(page.status()).toBe(200);
    const html = await page.text();
    expect(html).toContain("인물 B");
    if (upTo === 30) {
      expect(html).toContain(end);
      expect(html).toContain("30회차 관계 근거");
    } else {
      expect(html).not.toMatch(future);
      const graph = await request.get(`/api${work}/relationships?focus=${ally.to_entity_id}&upTo=${upTo}`);
      expect((await graph.json()).edges).toContainEqual(expect.objectContaining({ id: ally.id, type: "ALLY_OF" }));
      expect(await graph.text()).not.toMatch(/story_to|동료 관계 종료/);
    }
  }
});

test("320px에서 키보드로 세계선 전환의 근거와 연결된 사건, 해당 층으로 이동한다", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 740 });
  await page.goto(`${work}/worldlines?upTo=30&line=branch`);
  const transition = page.getByRole("article").filter({ hasText: "과거 사건" });
  const eventLink = transition.getByRole("link", { name: /과거 사건/ });
  await eventLink.focus();
  await page.keyboard.press("Tab");
  const summary = transition.getByText("전환과 사건의 출처");
  await expect(summary).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(transition.getByText(/세계선 이동 근거/)).toBeVisible();
  await page.keyboard.press("Shift+Tab");
  await expect(eventLink).toBeFocused();
  await page.keyboard.press("Enter");
  const event = page.locator("article:target");
  await expect(event).toContainText("과거 사건");
  await expect(event).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(event.getByRole("link", { name: /7층/ })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.locator("#space-detail")).toBeFocused();
  await expect(page.locator("#space-detail")).toContainText("상층 회랑");
  await expect(page).toHaveURL(/upTo=30&line=branch/);
});

test("검수본과 가상 자료 사이에서 공개되지 않는 관계도로 이동시키지 않는다", async ({ page }) => {
  test.skip(process.env.DUCKHOO_TEST_RECAP !== "1", "한국어 원작 검수 시드 필요");
  await page.goto(`${work}/recap?continuity=original-kr&upTo=2`);
  const tabs = page.getByRole("navigation", { name: "세계관 탐색" });
  await expect(tabs.getByRole("link", { name: "관계도" })).toHaveCount(0);
  await tabs.getByRole("link", { name: "사건 타임라인" }).click();
  await expect(page.getByRole("article")).toHaveCount(2);
  await expect(page.getByRole("main")).not.toContainText(/포켓|인물 A/);
  await page.goto(`${work}/relationships?continuity=original&upTo=10`);
  const editions = page.getByRole("combobox", { name: "설정 기준" });
  await expect(editions.locator('option[value="original-kr"]')).toHaveCount(0);
  await expect(editions.locator('option[value="anime"]')).toHaveCount(1);
});

test("저장소가 차단된 경우에도 회차를 낮춘 뒤 이전 탭의 미래 내용은 복원하지 않는다", async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, "localStorage", { get() { throw new Error("blocked"); } });
  });
  await page.goto(`${work}/worldlines?upTo=30`);
  await expect(page.getByRole("main")).toContainText("순환 경로");
  await page.getByRole("link", { name: "사건 타임라인" }).click();
  const progress = page.getByRole("combobox", { name: "읽은 회차" });
  await progress.selectOption("10");
  await page.getByRole("button", { name: "적용" }).click();
  await expect(page.getByRole("article")).toHaveCount(1);
  await page.goBack();
  await expect(page).toHaveURL(`${work}/worldlines?continuity=original&upTo=0`);
  await expect(page.getByRole("main")).not.toContainText(/순환 경로|분기|과거 사건/);
});
