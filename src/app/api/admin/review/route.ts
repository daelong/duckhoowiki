import { reviewRequest } from "@/lib/cms-contract";
import { reviewCms } from "@/server/cms";
import { cmsError, cmsRequest, cmsWriteResponse } from "../cms-http";

export function POST(request: Request) {
  return cmsRequest(request, async (body, editor) => {
    const parsed = reviewRequest.safeParse(body);
    if (!parsed.success) return cmsError(422, "INVALID_REVIEW", "작업, 설정 기준, 대상과 사유를 확인해 주세요.");
    const result = await reviewCms(editor, parsed.data);
    if (!result.ok && result.code === "23514") {
      return cmsError(422, "REVIEW_BLOCKED", "검수 상태, 정본 여부, 출처 권리와 공개 회차를 확인해 주세요. 연결된 항목은 함께 처리해야 합니다.");
    }
    return cmsWriteResponse(result);
  });
}
