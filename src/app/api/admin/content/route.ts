import { cmsEditRequest, parseCmsValues, usesContinuity } from "@/lib/cms-contract";
import { writeCms } from "@/server/cms";
import { cmsError, cmsRequest, cmsWriteResponse } from "../cms-http";

export function POST(request: Request) {
  return cmsRequest(request, async (body, editor) => {
    const checked = cmsEditRequest.safeParse(body);
    if (!checked.success) return cmsError(422, "INVALID_CONTENT", "초안 항목, 식별자와 요청 형식을 확인해 주세요.");
    const { table, action, id, continuityId } = checked.data;
    const scoped = usesContinuity(table);
    if (scoped && !continuityId) return cmsError(422, "INVALID_SCOPE", "설정 기준을 선택해 주세요.");

    const operation = { table, action, id: id ?? crypto.randomUUID() };
    if (action === "delete") {
      return cmsWriteResponse(await writeCms(editor, scoped ? continuityId : undefined, [operation], false));
    }

    const values = parseCmsValues(table, checked.data.values, action === "update");
    if (!values.success) {
      const field = values.error.issues[0]?.path.join(".");
      return cmsError(422, "INVALID_CONTENT", field ? `'${field}' 값을 확인해 주세요.` : "초안에 허용된 필드를 확인해 주세요.");
    }
    return cmsWriteResponse(await writeCms(editor, scoped ? continuityId : undefined, [{ ...operation, values: values.data }], false));
  });
}
