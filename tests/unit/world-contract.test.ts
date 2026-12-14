import { describe, expect, it } from "vitest";
import { parseWorldQuery } from "../../src/lib/world-contract";

describe("공개 회차 입력", () => {
  it("기본은 0이고 명시적인 전체 보기만 허용한다", () => {
    expect(parseWorldQuery("tower-of-god", new URLSearchParams())).toMatchObject({
      continuity: "original", upTo: 0,
    });
    expect(parseWorldQuery("tower-of-god", new URLSearchParams("upTo=all"))?.upTo).toBe("all");
  });

  it.each(["upTo=", "upTo=-1", "upTo=10.5", "upTo=2147483648", "upTo=0&upTo=all", "line=main&line=branch"])(
    "모호하거나 잘못된 요청 %s를 거부한다",
    (query) => expect(parseWorldQuery("tower-of-god", new URLSearchParams(query))).toBeNull(),
  );
});
