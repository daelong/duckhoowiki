import { getAdminAccess, isSameOrigin } from "@/server/admin";
import { createAuthClient } from "@/server/auth-client";

const headers = { "Cache-Control": "private, no-store" };

async function denyUnlessAdmin() {
  const access = await getAdminAccess();
  if (access.kind === "anonymous") {
    return Response.json({ error: "AUTH_REQUIRED" }, { status: 401, headers });
  }
  if (access.kind === "forbidden") {
    return Response.json({ error: "FORBIDDEN" }, { status: 403, headers });
  }
}

export async function GET() {
  try {
    const denial = await denyUnlessAdmin();
    return denial ?? Response.json({ role: "admin" }, { headers });
  } catch {
    return Response.json({ error: "ADMIN_UNAVAILABLE" }, { status: 503, headers });
  }
}

export async function POST(request: Request) {
  try {
    const denial = await denyUnlessAdmin();
    if (denial) return denial;

    if (!isSameOrigin(request)) {
      return Response.json({ error: "INVALID_ORIGIN" }, { status: 403, headers });
    }

    const auth = await createAuthClient({ writeCookies: true });
    const { error } = await auth.auth.signOut({ scope: "local" });
    if (error) throw error;

    return new Response(null, { status: 303, headers: { ...headers, Location: "/admin/login" } });
  } catch {
    return Response.json({ error: "ADMIN_UNAVAILABLE" }, { status: 503, headers });
  }
}
