import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import HomePage from "../../src/app/page";

describe("기본 홈 화면", () => {
  it("서비스 이름과 첫 작품의 준비 상태를 보여 준다", () => {
    const html = renderToStaticMarkup(<HomePage />);

    expect(html).toMatch(/<h1[^>]*>덕후위키<\/h1>/);
    expect(html).toContain("신의 탑");
    expect(html).toContain("한국어 원작 웹툰 1부를 준비하고 있습니다.");
  });
});
