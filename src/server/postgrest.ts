import "server-only";

import { z } from "zod";

export async function readRows<Row extends z.ZodType>(
  table: string,
  schema: Row,
  query: Record<string, string>,
): Promise<z.output<Row>[]> {
  const baseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const secret = process.env.SUPABASE_SECRET_KEY;
  if (!baseUrl || !secret) throw new Error("Supabase server connection is not configured");

  const url = new URL(`/rest/v1/${table}`, baseUrl);
  url.search = new URLSearchParams(query).toString();
  const headers = new Headers({ apikey: secret });
  if (secret.startsWith("eyJ")) headers.set("Authorization", `Bearer ${secret}`);

  const response = await fetch(url, { headers, cache: "no-store", signal: AbortSignal.timeout(8_000) });
  if (!response.ok) throw new Error(`Supabase read failed for ${table} (${response.status})`);
  return z.array(schema).parse(await response.json());
}
