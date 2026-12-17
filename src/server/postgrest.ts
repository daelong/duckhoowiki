import "server-only";

import { z } from "zod";

export class MissingTableError extends Error {}

async function dataRequest(path: string, query: Record<string, string>, payload?: unknown) {
  const baseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const secret = process.env.SUPABASE_SECRET_KEY;
  if (!baseUrl || !secret) throw new Error("Supabase server connection is not configured");

  const url = new URL(`/rest/v1/${path}`, baseUrl);
  url.search = new URLSearchParams(query).toString();
  const headers = new Headers({ apikey: secret });
  if (secret.startsWith("eyJ")) headers.set("Authorization", `Bearer ${secret}`);

  if (payload !== undefined) headers.set("Content-Type", "application/json");
  return fetch(url, {
    headers, cache: "no-store", signal: AbortSignal.timeout(8_000),
    method: payload === undefined ? "GET" : "POST",
    body: payload === undefined ? undefined : JSON.stringify(payload),
  });
}

export async function readRows<Row extends z.ZodType>(
  table: string,
  schema: Row,
  query: Record<string, string>,
): Promise<z.output<Row>[]> {
  const response = await dataRequest(table, query);
  if (response.status === 404 && (await response.json().catch(() => null))?.code === "PGRST205") {
    throw new MissingTableError(table);
  }
  if (!response.ok) throw new Error(`Supabase read failed for ${table} (${response.status})`);
  return z.array(schema).parse(await response.json());
}

export async function runRpc<Result extends z.ZodType>(
  name: string,
  schema: Result,
  payload: Record<string, unknown>,
) {
  const response = await dataRequest(`rpc/${name}`, {}, payload);
  if (!response.ok) {
    const result = z.object({ code: z.string() }).safeParse(await response.json().catch(() => null));
    return { ok: false, code: result.success ? result.data.code : null } as const;
  }
  return { ok: true, data: schema.parse(await response.json()) } as const;
}
