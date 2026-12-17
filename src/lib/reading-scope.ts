export type ReadingEdition = {
  slug: string;
  label: string;
  chapters: { sequence: number; label: string }[];
};

type Chapter = { sequence: number; part_key: string | null; part_episode_no: number | null };

function chapterLabel(chapter: Chapter, reviewed: boolean) {
  const { sequence, part_key, part_episode_no } = chapter;
  const part = part_key?.match(/^(part|season)-([1-9]\d*)$/);
  if (part && part_episode_no !== null) {
    return `${part[2]}${part[1] === "part" ? "부" : "기"} ${part_episode_no}화`;
  }
  if (reviewed && sequence === 1 && part_episode_no === null) return "예고편";
  return `공개 순서 ${sequence}`;
}

export function toReadingEdition(
  work: { slug: string; safe_summary: string },
  edition: { slug: string; safe_label: string },
  chapters: Chapter[],
): ReadingEdition {
  const reviewed = work.slug === "tower-of-god" && edition.slug === "original-kr";
  let label = edition.safe_label;
  if (work.safe_summary.startsWith("[로컬 테스트]")) {
    if (edition.slug === "original") label = "원작 · 가상";
    if (edition.slug === "anime") label = "애니메이션 · 가상";
  }
  return {
    slug: edition.slug,
    label,
    chapters: chapters.filter(({ sequence }) => sequence > 0).map((chapter) => ({
      sequence: chapter.sequence, label: chapterLabel(chapter, reviewed),
    })),
  };
}
