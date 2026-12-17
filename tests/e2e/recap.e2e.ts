import { expect, test } from "@playwright/test";

const workPath = "/works/tower-of-god";
const future = /30회차에 밝혀지는 과거 사건|30회차 관계 근거|30회차 인물 C/;

test("복귀 요약은 읽은 회차의 사건과 관계만 출처와 함께 표시한다", async ({ page, request }) => {
  await page.setViewportSize({ width: 320, height: 720 });
  await page.goto(`${workPath}/recap?continuity=original`);
  await expect(page.getByRole("heading", { name: "복귀 요약", level: 1 })).toBeVisible();
  await expect(page.getByText("이 회차까지 등록된 사건이 없습니다.")).toBeVisible();

  const progress = page.getByRole("combobox", { name: "읽은 회차" });
  const apply = page.getByRole("button", { name: "요약 보기" });
  await progress.selectOption("10");
  await apply.click();
  await expect(page.getByText("[테스트] 10회차 사건", { exact: true })).toBeVisible();
  await expect(page.getByText(/인물 A.*동료.*인물 B/)).toBeVisible();

  const before = await request.get(`${workPath}/recap?upTo=29`);
  expect(before.status()).toBe(200);
  expect(await before.text()).not.toMatch(future);

  await progress.selectOption("30");
  await apply.click();
  await expect(page.getByText("[테스트] 30회차에 밝혀지는 과거 사건", { exact: true })).toBeVisible();
  await expect(page.getByText(/인물 A.*형제자매.*인물 B/)).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);

  await progress.selectOption("10");
  await apply.click();
  await expect(page).toHaveURL(/upTo=10/);
  await expect(page.locator("main")).not.toContainText(future);
});

test.describe("신의 탑 한국어 원작 1부 로컬 검수본", () => {
  test.skip(process.env.DUCKHOO_TEST_RECAP !== "1", "별도 로컬 검수 시드가 필요합니다.");
  const first = /라헬|헤돈|SEEKS|TESTS|네이버웹툰 1화|183559&(?:amp;)?no=2/;
  const second = /에반|유리|포켓|ACCOMPANIES|네이버웹툰 2화|183559&(?:amp;)?no=3/;
  const scope = "continuity=original-kr";

  test("읽기 전과 예고편에는 인물이나 사건이 없고 1화 응답에 2화 근거가 없다", async ({ request }) => {
    for (const upTo of [0, 1, 2, 3]) {
      const query = `?${scope}&upTo=${upTo}`;
      const api = await request.get(`/api${workPath}/world${query}`);
      const html = await request.get(`${workPath}/recap${query}`);
      expect(api.status()).toBe(200);
      expect(html.status()).toBe(200);
      expect(api.headers()["cache-control"]).toContain("no-store");
      const data = await api.json();
      expect(data.scope.continuity).toBe("original-kr");
      expect(data.events).toHaveLength([0, 0, 2, 4][upTo]);
      expect(data.relationships).toHaveLength([0, 0, 2, 3][upTo]);
      expect(data.entities).toHaveLength([0, 0, 3, 5][upTo]);
      expect(data.sources).toHaveLength([0, 0, 1, 3][upTo]);
      if (upTo === 3) {
        const source = data.sources.find((row: { locator: string }) => row.locator === "1부 2화 중반");
        expect(source).toBeDefined();
        expect(data.events).toContainEqual(expect.objectContaining({
          title: "에반이 밤에게 건넨 포켓", reveal_seq: 3, source_id: source.id,
        }));
      }
      for (const row of [...data.events, ...data.relationships, ...data.entities]) {
        expect(row.reveal_seq).toBeLessThanOrEqual(upTo);
        expect(data.sources).toContainEqual(expect.objectContaining({
          id: row.source_id, reveal_seq: row.reveal_seq,
          url: `https://comic.naver.com/webtoon/detail?titleId=183559&no=${row.reveal_seq}`,
        }));
      }
      for (const body of [JSON.stringify(data), await html.text()]) {
        if (upTo < 2) expect(body).not.toMatch(first);
        else expect(body).toMatch(first);
        if (upTo < 3) expect(body).not.toMatch(second);
        else expect(body).toMatch(second);
        expect(body).not.toMatch(/\[테스트\]|review_note|로컬 시범 검수/);
      }
    }
    const all = await request.get(`${workPath}/recap?${scope}&upTo=all`);
    expect(all.status()).toBe(200);
    const full = await all.text();
    expect(full).toContain("라헬을 따라 탑에 들어간 밤");
    expect(full).toContain("에반이 밤에게 건넨 포켓");
    expect(full).not.toMatch(/\[테스트\]|review_note|로컬 시범 검수/);
    for (const invalid of ["upTo=4", "upTo=1&upTo=3", "line=branch&upTo=2"]) {
      const response = await request.get(`${workPath}/recap?${scope}&${invalid}`);
      expect(response.status()).toBe(404);
      expect(await response.text()).not.toMatch(second);
    }
    expect(await (await request.get(`${workPath}/recap?continuity=anime&upTo=2`)).text()).not.toMatch(first);
  });

  test("320px에서 작품 상세 → 1화 → 2화 → 1화 → 예고편으로 돌아간다", async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 720 });
    await page.goto(workPath);
    await page.getByRole("link", { name: "한국어 원작 1부 검수본", exact: true }).click();
    const progress = page.getByRole("combobox", { name: "읽은 회차" });
    const main = page.locator("main");
    await expect(progress).toHaveValue("0");
    await expect(main).not.toContainText(first);
    async function read(label: string, sequence: number) {
      await progress.selectOption({ label });
      await page.getByRole("button", { name: "요약 보기" }).click();
      await expect(page).toHaveURL(`${workPath}/recap?${scope}&upTo=${sequence}`);
    }
    await read("1부 1화", 2);
    await expect(main).toContainText("라헬을 따라 탑에 들어간 밤");
    await expect(main).toContainText(/밤.*찾는 대상.*라헬/);
    await expect(main).toContainText(/헤돈.*시험 대상.*밤/);
    await expect(main).not.toContainText(second);
    await read("1부 2화", 3);
    await expect(main).toContainText("최하층으로 향하는 유리");
    await expect(main).toContainText("A급 포켓");
    await expect(page.getByRole("link", { name: "네이버웹툰 2화 중반", exact: true })).toHaveAttribute("href",
      "https://comic.naver.com/webtoon/detail?titleId=183559&no=3");
    await expect(main).toContainText(/에반.*동행.*유리/);
    await expect(page.getByRole("link", { name: "네이버웹툰 2화" }).first()).toHaveAttribute("href",
      "https://comic.naver.com/webtoon/detail?titleId=183559&no=3");
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
    await read("1부 1화", 2);
    await expect(main).not.toContainText(second);
    await read("예고편", 1);
    await expect(main).not.toContainText(first);
    await expect(main).not.toContainText(second);
  });
});
