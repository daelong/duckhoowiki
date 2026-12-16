"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { getAdminAccess } from "@/server/admin";
import { createAuthClient } from "@/server/auth-client";

const credentialsSchema = z.object({
  email: z.string().trim().max(254).pipe(z.email()),
  password: z.string().min(1).max(1024),
});
const loginError = "로그인할 수 없습니다. 관리자 계정과 비밀번호를 확인해 주세요.";

export async function signIn(_error: string | null, formData: FormData): Promise<string> {
  const credentials = credentialsSchema.safeParse({ email: formData.get("email"), password: formData.get("password") });
  if (!credentials.success) return loginError;

  const authClient = await createAuthClient({ writeCookies: true });
  const { error } = await authClient.auth.signInWithPassword(credentials.data);
  if (error) return loginError;

  let isAdmin = false;
  try {
    isAdmin = (await getAdminAccess()).kind === "admin";
  } finally {
    if (!isAdmin) await authClient.auth.signOut({ scope: "local" });
  }
  if (isAdmin) redirect("/admin");
  return loginError;
}
