import "server-only";

import { z } from "zod";
import { type CatalogQuery, type WorkSummary, workSlug, workSummary } from "@/lib/work-catalog";
import { readRows } from "./postgrest";

const workColumns = "slug,title,creator_credit,safe_summary,safe_aliases,type";
const storedWork = workSummary.extend({ id: z.guid() });
const pageSize = 12;

export async function listWorks(query: CatalogQuery): Promise<{ works: WorkSummary[]; nextCursor: string | null }> {
  const rows = await readRows("rpc/search_works", workSummary, {
    search_query: query.q,
    ...(query.type ? { work_type: query.type } : {}),
    ...(query.cursor ? { after_slug: query.cursor } : {}),
  });

  const works = rows.slice(0, pageSize);
  return { works, nextCursor: rows.length > pageSize ? works[pageSize - 1].slug : null };
}

export async function getPublishedWork(slug: string) {
  if (!workSlug.safeParse(slug).success) return null;

  const [work] = await readRows("works", storedWork, {
    select: `id,${workColumns}`,
    slug: `eq.${slug}`,
    publication_status: "eq.published",
  });

  return work ?? null;
}

export async function getWorkOverview(slug: string): Promise<WorkSummary | null> {
  const work = await getPublishedWork(slug);
  return work ? workSummary.parse(work) : null;
}
