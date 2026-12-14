import { getWorkOverview } from "@/server/catalog";

const headers = { "Cache-Control": "private, no-store" };

export async function GET(_request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;

  try {
    const work = await getWorkOverview(slug);
    if (!work) return Response.json({ error: "NOT_FOUND" }, { status: 404, headers });
    return Response.json({ work }, { headers });
  } catch {
    return Response.json({ error: "CONTENT_UNAVAILABLE" }, { status: 503, headers });
  }
}
