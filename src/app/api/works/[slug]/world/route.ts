import { parseWorldQuery } from "@/lib/world-contract";
import { getWorld } from "@/server/world";

const headers = { "Cache-Control": "private, no-store" };

export async function GET(request: Request, context: { params: Promise<{ slug: string }> }) {
  const { slug } = await context.params;
  const query = parseWorldQuery(slug, new URL(request.url).searchParams);
  if (!query) return Response.json({ error: "INVALID_SCOPE" }, { status: 400, headers });

  try {
    const result = await getWorld(query);
    if (result.kind === "invalid") return Response.json({ error: "INVALID_SCOPE" }, { status: 400, headers });
    if (result.kind === "missing") return Response.json({ error: "NOT_FOUND" }, { status: 404, headers });
    return Response.json(result.data, { headers });
  } catch {
    return Response.json({ error: "CONTENT_UNAVAILABLE" }, { status: 503, headers });
  }
}
