import { z } from "zod";
import { workView } from "./world-contract";

export const workSlug = workView.shape.slug;
const workType = z.enum(["webtoon", "manga", "anime"]);

export type WorkType = z.output<typeof workType>;

export const workTypeLabels = {
  webtoon: "웹툰",
  manga: "만화",
  anime: "애니메이션",
} satisfies Record<WorkType, string>;

export const workSummary = workView.extend({
  creator_credit: z.string().nullable(),
  safe_aliases: z.array(z.string().nullable()).transform((aliases) =>
    aliases.filter((alias): alias is string => alias !== null && alias.trim() !== ""),
  ),
  type: workType,
});

export type WorkSummary = z.output<typeof workSummary>;

export const catalogQueryLimit = 80;

const catalogQuery = z.object({
  q: z.string().trim().max(catalogQueryLimit).regex(/^[^\u0000-\u001f\u007f]*$/).default(""),
  type: workType.optional(),
  cursor: workSlug.optional(),
});

export type CatalogQuery = z.output<typeof catalogQuery>;

export function parseCatalogQuery(search: URLSearchParams): CatalogQuery | null {
  if (["q", "type", "cursor"].some((key) => search.getAll(key).length > 1)) return null;

  const parsed = catalogQuery.safeParse({
    q: search.get("q") ?? undefined,
    type: search.get("type") || undefined,
    cursor: search.get("cursor") ?? undefined,
  });
  return parsed.success ? parsed.data : null;
}
