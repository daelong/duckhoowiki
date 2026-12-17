import { describe, expect, it } from "vitest";
import { toReadingEdition } from "../../src/lib/reading-scope";

const demo = { slug: "tower-of-god", safe_summary: "[로컬 테스트] 가상 설정" };
const original = { slug: "original", safe_label: "[테스트] 원작 기준" };
const reviewed = { slug: "original-kr", safe_label: "한국어 원작 웹툰 1부" };

describe("읽은 회차 선택지", () => {
  it("개요를 제외하고 표시상 0화와 부마다 반복되는 1화를 고유한 공개 순서에 연결한다", () => {
    expect(toReadingEdition(demo, original, [
      { sequence: 0, part_key: null, part_episode_no: null },
      { sequence: 1, part_key: "part-1", part_episode_no: 0 },
      { sequence: 2, part_key: "part-1", part_episode_no: 1 },
      { sequence: 9, part_key: "part-2", part_episode_no: 1 },
    ])).toEqual({
      slug: "original", label: "원작 · 가상",
      chapters: [
        { sequence: 1, label: "1부 0화" },
        { sequence: 2, label: "1부 1화" },
        { sequence: 9, label: "2부 1화" },
      ],
    });
  });

  it("가상 애니메이션은 기별 번호를 표시한다", () => {
    const anime = { slug: "anime", safe_label: "[테스트] 애니판 기준" };
    expect(toReadingEdition(demo, anime, [{ sequence: 1, part_key: "season-1", part_episode_no: 1 }]))
      .toEqual({ slug: "anime", label: "애니메이션 · 가상", chapters: [{ sequence: 1, label: "1기 1화" }] });
  });

  it("신의 탑 한국어 원작에만 예고편을 표시하고 1화의 공개 순서 2를 유지한다", () => {
    const chapters = [
      { sequence: 1, part_key: "part-1", part_episode_no: null },
      { sequence: 2, part_key: "part-1", part_episode_no: 1 },
    ];
    expect(toReadingEdition(demo, reviewed, chapters)).toEqual({
      slug: "original-kr", label: "한국어 원작 웹툰 1부",
      chapters: [{ sequence: 1, label: "예고편" }, { sequence: 2, label: "1부 1화" }],
    });
    expect(toReadingEdition({ ...demo, slug: "other" }, reviewed, chapters).chapters[0].label).toBe("공개 순서 1");
    expect(toReadingEdition(demo, original, chapters).chapters[0].label).toBe("공개 순서 1");
  });

  it("일반 작품의 공개 설정명만 사용하고 특별편 제목, 알 수 없는 부 정보, 내부 ID를 제외한다", () => {
    const work = { slug: "other", safe_summary: "작품 소개" };
    const edition = { id: "private", slug: "original", safe_label: "정식 연재판" };
    const chapters = [
      { sequence: 3, part_key: null, part_episode_no: null, label: "미검수 특별편" },
      { sequence: 4, part_key: "future-arc", part_episode_no: 1, safe_title: "미래 인물" },
    ];
    expect(toReadingEdition(work, edition, chapters)).toEqual({
      slug: "original", label: "정식 연재판",
      chapters: [{ sequence: 3, label: "공개 순서 3" }, { sequence: 4, label: "공개 순서 4" }],
    });
  });
});
