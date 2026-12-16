export async function sendCmsRequest(path: "/api/admin/content" | "/api/admin/import" | "/api/admin/review", payload: object) {
  const response = await fetch(path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  const result = await response.json().catch(() => null);
  if (response.ok && typeof result?.count === "number") return result.count;

  if (response.status === 401) throw new Error("세션이 만료되었습니다. 관리자 계정으로 다시 로그인해 주세요.");
  if (response.status === 403) throw new Error("관리자 권한이 있어야 진행할 수 있습니다.");
  throw new Error(typeof result?.message === "string" ? result.message : "요청을 처리할 수 없습니다. 잠시 후 다시 시도해 주세요.");
}

export function parseCmsJson(text: string): Record<string, unknown> {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error("JSON 문법을 확인해 주세요.");
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new Error("JSON 객체를 입력해 주세요.");
  }
  return parsed as Record<string, unknown>;
}
