import "server-only";

import { z } from "zod";
import { readRows, runRpc } from "./postgrest";

export const reportStatus = z.enum(["open", "resolved", "dismissed"]);
const report = z.object({
  id: z.guid(), target_id: z.guid(), target_kind: z.enum(["events", "relationships"]),
  sanitized_message: z.string(), reason: z.string().nullable(), created_at: z.iso.datetime({ offset: true }),
});

export function readReports(status: z.output<typeof reportStatus>, page: number) {
  return readRows("reports", report, {
    select: "id,target_kind,target_id,sanitized_message,reason,created_at",
    status: `eq.${status}`, order: "created_at.desc,id.asc", limit: "21", offset: String((page - 1) * 20),
  });
}

export async function handleReport(editor: string, form: FormData) {
  const input = z.object({
    id: z.guid(), status: reportStatus.exclude(["open"]), reason: z.string().trim().min(1).max(500),
  }).safeParse({ id: form.get("id"), status: form.get("status"), reason: form.get("reason") });
  if (!input.success) return false;
  const { id, status, reason } = input.data;
  const result = await runRpc("cms_handle_report", z.object({ count: z.literal(1) }), {
    p_editor: editor, p_id: id, p_status: status, p_reason: reason,
  });
  return result.ok;
}
