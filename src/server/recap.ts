import "server-only";

import { z } from "zod";
import { parseWorldQuery } from "@/lib/world-contract";
import { readRows } from "./postgrest";
import { getWorld } from "./world";

const readingOrder = z.object({ sequence: z.int().positive(), part_episode_no: z.int().nonnegative().nullable() });

export async function findReviewedEdition(slug: string) {
  if (slug !== "tower-of-god") return null;
  const [edition] = await readRows("continuities", z.object({ id: z.guid() }), {
    select: "id,works!inner(slug)", "works.slug": `eq.${slug}`, "works.publication_status": "eq.published",
    slug: "eq.original-kr", publication_status: "eq.published",
  });
  return edition ?? null;
}

export async function getRecap(slug: string, search: URLSearchParams) {
  const query = parseWorldQuery(slug, search);
  if (!query || query.upTo === "all") return null;

  // Keep existing explicit test scopes intact. A fresh visit opens the reviewed edition when available.
  const isEntry = !search.has("continuity") && !search.has("upTo") && !search.has("line");
  const edition = isEntry || query.continuity === "original-kr" ? await findReviewedEdition(slug) : null;
  const continuity = edition ? "original-kr" : query.continuity;
  const result = await getWorld({ ...query, continuity });
  if (result.kind !== "ok") return null;

  const labels = new Map<number, string>([[0, "아직 읽지 않음"]]);
  if (edition) {
    // Never expose chapter titles or unreviewed labels in the progress picker.
    const chapters = await readRows("chapters", readingOrder, {
      select: "sequence,part_episode_no", continuity_id: `eq.${edition.id}`,
      sequence: "gt.0", part_key: "eq.part-1", order: "sequence.asc",
    });
    for (const chapter of chapters) {
      if (chapter.part_episode_no !== null) labels.set(chapter.sequence, `1부 ${chapter.part_episode_no}화`);
      else if (chapter.sequence === 1) labels.set(chapter.sequence, "예고편");
    }
    if (!labels.has(query.upTo)) return null;
  }
  return { data: result.data, upTo: query.upTo, continuity, line: query.line, labels: edition ? labels : null };
}
