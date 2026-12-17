import "server-only";

import { cache } from "react";
import { z } from "zod";
import { type ReadingEdition, toReadingEdition } from "@/lib/reading-scope";
import { workSlug } from "@/lib/work-catalog";
import { getPublishedWork } from "./catalog";
import { readRows } from "./postgrest";

const editionRow = z.object({ id: z.guid(), slug: workSlug, safe_label: z.string().trim().min(1) });
const chapterRow = z.object({
  sequence: z.int32().positive(),
  part_key: z.string().nullable(),
  part_episode_no: z.int32().nonnegative().nullable(),
});
const pageSize = 1_000;

async function getChapters(continuityId: string) {
  const chapters: z.output<typeof chapterRow>[] = [];
  for (;;) {
    const page = await readRows("chapters", chapterRow, {
      select: "sequence,part_key,part_episode_no", continuity_id: `eq.${continuityId}`,
      sequence: `gt.${chapters.at(-1)?.sequence ?? 0}`, order: "sequence.asc", limit: String(pageSize),
    });
    chapters.push(...page);
    if (page.length < pageSize) return chapters;
  }
}

export const getReadingOptions = cache(async (slug: string): Promise<ReadingEdition[]> => {
  const work = await getPublishedWork(slug);
  if (!work) return [];

  const editions = await readRows("continuities", editionRow, {
    select: "id,slug,safe_label", work_id: `eq.${work.id}`, publication_status: "eq.published", order: "slug.asc",
  });
  return Promise.all(editions.map(async (edition) =>
    toReadingEdition(work, edition, await getChapters(edition.id)),
  ));
});
