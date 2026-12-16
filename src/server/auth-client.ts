import "server-only";

import { createServerClient, type CookieMethodsServer } from "@supabase/ssr";
import { cookies } from "next/headers";

export function createAuthClientWithCookies(adapter: CookieMethodsServer) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) throw new Error("Supabase Auth connection is not configured");

  const site = new URL(process.env.NEXT_PUBLIC_SITE_URL ?? "https://localhost");
  const isLocalHttp = site.protocol === "http:" && ["localhost", "127.0.0.1", "[::1]"].includes(site.hostname);
  return createServerClient(url, key, {
    cookieOptions: { name: "duckhoo-auth", path: "/", httpOnly: true, sameSite: "lax", secure: !isLocalHttp },
    cookies: adapter,
    global: {
      fetch: (input, init) => fetch(input, {
        ...init, cache: "no-store", signal: init?.signal ?? AbortSignal.timeout(8_000),
      }),
    },
  });
}

export async function createAuthClient({ writeCookies = false }: { writeCookies?: boolean } = {}) {
  const store = await cookies();
  return createAuthClientWithCookies({
    getAll: () => store.getAll(),
    setAll(values) {
      if (!writeCookies) return;
      for (const { name, value, options } of values) store.set(name, value, options);
    },
  });
}
