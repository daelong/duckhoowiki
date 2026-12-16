"use client";

import { useState, type FormEvent } from "react";
import { parseCmsJson, sendCmsRequest } from "../cms-request";

type Preview = { text: string; continuityId: string; records: unknown[] };

export function ImportForm({ options, initialScope }: { options: { id: string; label: string }[]; initialScope: string }) {
  const [continuityId, setContinuityId] = useState(initialScope);
  const [text, setText] = useState("");
  const [previewed, setPreviewed] = useState<Preview | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [pending, setPending] = useState(false);
  const isPreviewCurrent = previewed && previewed.text === text && previewed.continuityId === continuityId;

  function resetPreview() {
    setPreviewed(null);
    setError("");
    setNotice("");
  }

  function addExample() {
    const example = { records: [{
      table: "sources",
      id: crypto.randomUUID(),
      values: { kind: "local_fixture", locator: "합성 자료", safe_label: "[테스트] 새 출처", rights_status: "original_demo" },
    }] };
    setText(JSON.stringify(example, null, 2));
    resetPreview();
  }

  async function preview(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    resetPreview();
    setPending(true);
    try {
      const parsed = parseCmsJson(text);
      if (Object.keys(parsed).length !== 1 || !Array.isArray(parsed.records)) {
        throw new Error("최상위 JSON에 records 배열을 입력해 주세요.");
      }
      const count = await sendCmsRequest("/api/admin/import", { continuityId, records: parsed.records, dryRun: true });
      setPreviewed({ continuityId, records: parsed.records, text });
      setNotice(`초안 ${count}개를 확인했습니다.`);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "가져오기 미리보기를 확인할 수 없습니다.");
    } finally {
      setPending(false);
    }
  }

  async function apply() {
    if (!previewed || !isPreviewCurrent || pending) return;
    resetPreview();
    setPending(true);
    try {
      const count = await sendCmsRequest("/api/admin/import", {
        continuityId: previewed.continuityId, records: previewed.records, dryRun: false,
      });
      setNotice(`초안 ${count}개를 저장했습니다.`);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "초안을 가져올 수 없습니다.");
    } finally {
      setPending(false);
    }
  }

  return (
    <form onSubmit={preview} className="mt-6 grid max-w-3xl min-w-0 gap-3 rounded-2xl border border-rule bg-surface p-4 sm:p-6">
      <label htmlFor="import-scope" className="text-sm font-semibold">설정 기준</label>
      <select id="import-scope" value={continuityId} onChange={(event) => { setContinuityId(event.target.value); resetPreview(); }} disabled={pending} className="min-h-11 w-full min-w-0 rounded-lg border border-rule bg-surface px-3 text-sm">
        {options.map(({ id, label }) => <option key={id} value={id}>{label}</option>)}
      </select>

      <div className="mt-2 flex flex-wrap items-center justify-between gap-x-3">
        <label htmlFor="import-json" className="text-sm font-semibold">가져올 JSON</label>
        <button type="button" onClick={addExample} disabled={pending || Boolean(text)} className="min-h-11 px-1 text-sm font-semibold text-accent hover:underline disabled:opacity-50">출처 예시 넣기</button>
      </div>
      <textarea id="import-json" rows={15} value={text} onChange={(event) => { setText(event.target.value); resetPreview(); }} aria-describedby="import-help" required disabled={pending} spellCheck={false} autoCapitalize="off" autoCorrect="off" className="w-full min-w-0 resize-y rounded-lg border border-rule bg-canvas p-3 font-mono text-sm leading-6 focus-visible:outline-2 focus-visible:outline-accent" />
      <p id="import-help" className="text-sm leading-6 text-muted">각 레코드에 테이블 이름(<code>table</code>), UUID(<code>id</code>), 필드 값(<code>values</code>)을 입력하세요. 등록된 부·회차는 <code>reveal_part</code>로, 공개 순서는 <code>reveal_seq</code>로 지정할 수 있습니다.</p>

      {error && <p role="alert" className="text-sm font-medium text-ink">{error}</p>}
      {notice && <p role="status" className="text-sm font-medium text-accent">{notice}</p>}
      <div className="mt-2 flex flex-wrap gap-2 border-t border-rule pt-4">
        <button type="submit" disabled={pending} className="min-h-11 rounded-lg border border-rule px-4 font-semibold text-accent hover:bg-canvas disabled:opacity-60">가져오기 미리보기</button>
        {isPreviewCurrent && <button type="button" onClick={apply} disabled={pending} className="min-h-11 rounded-lg bg-accent px-4 font-semibold text-white hover:bg-[#44337b] disabled:opacity-60">초안으로 가져오기</button>}
      </div>
    </form>
  );
}
