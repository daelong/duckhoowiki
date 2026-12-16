import "server-only";

import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { cache } from "react";
import { getAdminAccess } from "@/server/admin";

const readAccess = cache(getAdminAccess);

export async function requireCmsAccess() {
  const access = await readAccess();
  if (access.kind === "anonymous") redirect("/admin/login");
  if (access.kind !== "admin") notFound();
}

export async function cmsMetadata(title: string): Promise<Metadata> {
  const access = await readAccess();
  return { title: access.kind === "admin" ? title : undefined, robots: { index: false, follow: false } };
}
