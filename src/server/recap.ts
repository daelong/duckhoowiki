import "server-only";

import { parseWorldQuery } from "@/lib/world-contract";
import { getReadingOptions } from "./reading-scope";
import { getWorld } from "./world";

export async function getRecap(slug: string, search: URLSearchParams) {
  const query = parseWorldQuery(slug, search);
  if (!query) return null;

  const editions = await getReadingOptions(slug);
  const reviewed = slug === "tower-of-god" && editions.find((item) => item.slug === "original-kr");
  if (reviewed && !search.has("continuity") && !search.has("upTo") && !search.has("line")) {
    query.continuity = reviewed.slug;
  }
  const result = await getWorld(query);
  if (result.kind !== "ok") return null;

  const labels = reviewed && query.continuity === reviewed.slug
    ? new Map(reviewed.chapters.map((chapter) => [chapter.sequence, chapter.label]))
    : null;
  return { data: result.data, query, labels };
}
