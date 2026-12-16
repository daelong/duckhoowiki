import { NextResponse, type NextRequest } from "next/server";
import { createAuthClientWithCookies } from "@/server/auth-client";

export async function proxy(request: NextRequest) {
  let response = NextResponse.next({ request });

  if (request.cookies.has("duckhoo-auth") || request.cookies.has("duckhoo-auth.0")) {
    const auth = createAuthClientWithCookies({
      getAll: () => request.cookies.getAll(),
      setAll(values, headers) {
        for (const { name, value } of values) request.cookies.set(name, value);
        response = NextResponse.next({ request });
        for (const { name, value, options } of values) response.cookies.set(name, value, options);
        for (const [name, value] of Object.entries(headers)) response.headers.set(name, value);
      },
    });
    await auth.auth.getClaims();
  }

  response.headers.set("Cache-Control", "private, no-store");
  return response;
}

export const config = {
  matcher: ["/admin/:path*", "/api/admin/:path*"],
};
