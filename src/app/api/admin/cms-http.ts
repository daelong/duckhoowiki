import { getAdminAccess, isSameOrigin } from "@/server/admin";
import { writeCms } from "@/server/cms";

const headers = { "Cache-Control": "private, no-store" };
const bodyLimit = 256 * 1024;

export function cmsError(status: number, error: string, message: string) {
  return Response.json({ error, message }, { status, headers });
}

export async function cmsRequest(request: Request, handle: (body: unknown, editor: string) => Promise<Response>) {
  try {
    const access = await getAdminAccess();
    if (access.kind === "anonymous") return cmsError(401, "AUTH_REQUIRED", "관리자로 로그인해 주세요.");
    if (access.kind === "forbidden") return cmsError(403, "FORBIDDEN", "관리자 권한이 필요합니다.");
    if (!isSameOrigin(request)) return cmsError(403, "INVALID_ORIGIN", "관리자 화면에서 다시 시도해 주세요.");
    if (request.headers.get("content-type")?.split(";")[0]?.trim().toLowerCase() !== "application/json" || !request.body) {
      return cmsError(415, "INVALID_CONTENT_TYPE", "JSON 데이터를 보내 주세요.");
    }

    const reader = request.body.getReader();
    const decoder = new TextDecoder("utf-8", { fatal: true });
    let size = 0;
    let data = "";
    let body: unknown;
    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        size += value.byteLength;
        if (size > bodyLimit) {
          await reader.cancel();
          return cmsError(413, "BODY_TOO_LARGE", "JSON 크기는 256KB 이하여야 합니다.");
        }
        data += decoder.decode(value, { stream: true });
      }
      body = JSON.parse(data + decoder.decode());
    } catch {
      return cmsError(400, "INVALID_JSON", "JSON 문법을 확인해 주세요.");
    }
    return await handle(body, access.userId);
  } catch {
    return cmsError(503, "CMS_UNAVAILABLE", "현재 초안을 처리할 수 없습니다. 잠시 후 다시 시도해 주세요.");
  }
}

export function cmsWriteResponse(result: Awaited<ReturnType<typeof writeCms>>) {
  if (result.ok) return Response.json(result.data, { headers });
  switch (result.code) {
    case "42501": return cmsError(403, "FORBIDDEN", "관리자 권한이 필요합니다.");
    case "P0002": return cmsError(404, "DRAFT_NOT_FOUND", "선택한 설정 기준이나 편집할 수 있는 초안을 찾을 수 없습니다.");
    case "23505": return cmsError(409, "DUPLICATE", "이미 쓰인 ID, 슬러그 또는 회차가 있습니다.");
    case "23503": return cmsError(422, "INVALID_REFERENCE", "같은 설정 기준에 있는 회차·출처·참조 항목을 확인해 주세요.");
    case "22023":
    case "23514": return cmsError(422, "INVALID_CONTENT", "부별 회차, 공개 순서, 출처 조건과 초안 상태를 확인해 주세요.");
    default: return cmsError(503, "CMS_UNAVAILABLE", "현재 초안을 처리할 수 없습니다. 잠시 후 다시 시도해 주세요.");
  }
}
