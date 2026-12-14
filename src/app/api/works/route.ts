import { parseCatalogQuery } from "@/lib/work-catalog";
import { listWorks } from "@/server/catalog";

const headers = { "Cache-Control": "private, no-store" };

export async function GET(request: Request) {
  const query = parseCatalogQuery(new URL(request.url).searchParams);
  if (!query) return Response.json({ error: "INVALID_SEARCH" }, { status: 400, headers });

  try {
    return Response.json(await listWorks(query), { headers });
  } catch {
    return Response.json({ error: "CONTENT_UNAVAILABLE" }, { status: 503, headers });
  }
}
