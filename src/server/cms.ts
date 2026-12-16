import "server-only";

import { z } from "zod";
import { cmsId, cmsValues, usesContinuity, type CmsRow, type CmsTable, type reviewRequest } from "@/lib/cms-contract";
import { readRows, runRpc } from "./postgrest";

const work = z.object({ id: cmsId, slug: z.string(), title: z.string() });
const continuity = z.object({ id: cmsId, work_id: cmsId, slug: z.string(), safe_label: z.string() });
const chapter = z.object({
  id: cmsId, sequence: z.int(), label: z.string(),
  part_key: z.string().nullable(), part_episode_no: z.int().nullable(),
});
const rowSchema = z.looseObject({ id: cmsId });
const result = z.object({ count: z.int().positive().max(100) });

export async function readCmsContext(scope?: string) {
  const [works, continuities, chapters] = await Promise.all([
    readRows("works", work, { select: "id,slug,title", order: "title.asc,id.asc" }),
    readRows("continuities", continuity, { select: "id,work_id,slug,safe_label", order: "safe_label.asc,id.asc" }),
    scope
      ? readRows("chapters", chapter, {
          select: "id,sequence,label,part_key,part_episode_no", continuity_id: `eq.${cmsId.parse(scope)}`, order: "sequence.asc",
        })
      : Promise.resolve([]),
  ]);
  return { works, continuities, chapters };
}

export async function readCmsRows(table: CmsTable, scope?: string, offset = 0): Promise<CmsRow[]> {
  if (usesContinuity(table) && !scope) return [];
  const statusField = table === "works" || table === "continuities" ? "publication_status" : "status";
  const fields = Object.keys(cmsValues[table].shape).filter((key) => key !== "reveal_part");
  const scopeId = scope && usesContinuity(table) ? cmsId.parse(scope) : null;
  const rows = await readRows(table, rowSchema, {
    select: ["id", ...fields, ...(table === "chapters" ? [] : [statusField])].join(","),
    order: table === "chapters" ? "sequence.asc" : `${statusField}.asc,id.asc`,
    limit: "51", offset: String(offset),
    ...(scopeId && { continuity_id: `eq.${scopeId}` }),
  });
  const [chapterScope] = table === "chapters" && scopeId
    ? await readRows("continuities", z.object({ publication_status: z.string() }), {
        select: "publication_status", id: `eq.${scopeId}`,
      })
    : [];

  return rows.map((row) => {
    const editable = table === "chapters"
      ? chapterScope?.publication_status === "draft" && row.sequence !== 0
      : row[statusField] === "draft";
    const itemLabel = row.title ?? row.safe_name ?? row.safe_label ?? row.label ?? row.relation_type ?? row.transition_type ?? row.kind ?? row.role;
    const values = Object.fromEntries(fields
      .filter((key) => !(editable && ((table === "chapters" && key === "sequence") || (table === "continuities" && key === "work_id"))))
      .map((key) => [key, row[key]]));
    return {
      id: row.id, editable, values, status: table === "chapters" ? undefined : z.string().parse(row[statusField]),
      label: table === "chapters" ? `${row.sequence} · ${row.label}` : typeof itemLabel === "string" ? itemLabel : row.id,
    };
  });
}

type CmsOperation = {
  table: CmsTable;
  action: "create" | "update" | "delete";
  id: string;
  values?: Record<string, unknown>;
};

export async function writeCms(editor: string, scope: string | undefined, operations: CmsOperation[], dryRun: boolean) {
  return runRpc("cms_write", result, {
    p_editor: editor, p_scope: scope ?? null, p_operations: operations, p_dry_run: dryRun,
  });
}

export async function reviewCms(editor: string, input: z.output<typeof reviewRequest>) {
  return runRpc("cms_review", result, {
    p_editor: editor, p_scope: input.continuityId ?? null, p_action: input.action,
    p_records: input.records, p_reason: input.reason,
  });
}

const revision = z.object({
  id: z.int(), created_at: z.string(), action: z.string(), reason: z.string(), editor_id: cmsId,
  before_row: z.record(z.string(), z.unknown()).nullable(), after_row: z.record(z.string(), z.unknown()).nullable(),
});

export function readRevisions(table: CmsTable, id: string) {
  return readRows("cms_revisions", revision, {
    select: "id,created_at,action,reason,editor_id,before_row,after_row",
    table_name: `eq.${table}`, record_id: `eq.${cmsId.parse(id)}`, order: "id.desc", limit: "20",
  });
}
