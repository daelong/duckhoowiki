import { cmsImportRequest, parseCmsValues, usesContinuity, type CmsTable } from "@/lib/cms-contract";
import { writeCms } from "@/server/cms";
import { cmsError, cmsRequest, cmsWriteResponse } from "../cms-http";

export function POST(request: Request) {
  return cmsRequest(request, async (body, editor) => {
    const checked = cmsImportRequest.safeParse(body);
    if (!checked.success) return cmsError(422, "INVALID_IMPORT", "설정 기준과 올바른 UUID를 포함한 항목 1~100개를 보내 주세요.");
    const { continuityId, records, dryRun } = checked.data;
    const ids = new Set<string>();
    const operations: Array<{ table: CmsTable; action: "create"; id: string; values: Record<string, unknown> }> = [];
    for (const [index, record] of records.entries()) {
      if (!usesContinuity(record.table)) return cmsError(422, "INVALID_IMPORT", "작품과 설정 기준은 초안 편집 화면에서 관리해 주세요.");
      if (ids.has(record.id)) return cmsError(409, "DUPLICATE", `${index + 1}번째 항목의 ID가 중복됩니다.`);
      ids.add(record.id);
      const values = parseCmsValues(record.table, record.values, false);
      if (!values.success) {
        const field = values.error.issues[0]?.path.join(".");
        return cmsError(422, "INVALID_CONTENT", `${index + 1}번째 항목의 ${field ? `'${field}' 값` : "허용된 필드"}를 확인해 주세요.`);
      }
      operations.push({ table: record.table, action: "create", id: record.id, values: values.data });
    }
    return cmsWriteResponse(await writeCms(editor, continuityId, operations, dryRun));
  });
}
