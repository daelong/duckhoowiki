import "server-only";

import { z } from "zod";
import { createAuthClient } from "./auth-client";
import { readRows } from "./postgrest";

const adminRole = z.object({ role: z.literal("admin") });
const userIdSchema = z.guid();

export function isSameOrigin(request: Request) {
  const origin = request.headers.get("origin");
  const host = request.headers.get("host");
  return Boolean(origin && host && origin === `${new URL(request.url).protocol}//${host}`);
}

export async function getAdminAccess() {
  const auth = await createAuthClient();
  const { data: { user }, error } = await auth.auth.getUser();
  if (error && (error.status === undefined || error.status >= 500)) {
    throw new Error("Supabase Auth is unavailable");
  }
  const userId = userIdSchema.safeParse(user?.id);
  if (error || !userId.success || user?.is_anonymous) return { kind: "anonymous" } as const;

  const [entry] = await readRows("admin_users", adminRole, {
    select: "role", user_id: `eq.${userId.data}`, limit: "1",
  });
  if (!entry) return { kind: "forbidden" } as const;

  return { kind: "admin", userId: userId.data } as const;
}
