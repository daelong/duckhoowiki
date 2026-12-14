import { renderToReadableStream } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import HomePage from "../../src/app/page";

vi.mock("../../src/server/catalog", () => ({
  listWorks: async () => ({
    works: [{
      slug: "tower-of-god",
      title: "신의 탑",
      creator_credit: "SIU",
      safe_summary: "",
      safe_aliases: ["Tower of God"],
      type: "webtoon",
    }],
    nextCursor: null,
  }),
}));

describe("기본 홈 화면", () => {
  it("작품 검색 폼과 공개 작품 상세 링크를 보여 준다", async () => {
    const stream = await renderToReadableStream(<HomePage />);
    await stream.allReady;
    const html = await new Response(stream).text();

    expect(html).toMatch(/<h1[^>]*>덕후위키<\/h1>/);
    expect(html).toContain('action="/search"');
    expect(html).toContain('href="/works/tower-of-god"');
    expect(html).toContain("Tower of God");
  });
});
