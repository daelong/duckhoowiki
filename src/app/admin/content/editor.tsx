"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import type { CmsRow, CmsTable } from "@/lib/cms-contract";
import type { readRevisions } from "@/server/cms";
import { parseCmsJson, sendCmsRequest } from "../cms-request";

type DraftEditorProps = {
  table: CmsTable;
  scope?: string;
  selected?: CmsRow;
  startValues: Record<string, unknown>;
  listHref: string;
  revisions: Awaited<ReturnType<typeof readRevisions>>;
};

const actions = {
  review: "검수 요청", publish: "승인 및 공개", withdraw: "공개 철회", reopen: "초안으로 전환",
};
const transitions: Record<string, { label: string; choices: (keyof typeof actions)[] }> = {
  draft: { label: "초안", choices: ["review"] },
  review: { label: "검수 중", choices: ["publish", "reopen"] },
  published: { label: "공개 중", choices: ["withdraw"] },
  archived: { label: "철회됨", choices: ["reopen"] },
};
const historyLabels: Record<string, string> = { ...actions, create: "등록", update: "수정", delete: "삭제" };

export function DraftEditor({ table, scope, selected, startValues, listHref, revisions }: DraftEditorProps) {
  const router = useRouter();
  const canEdit = selected?.editable ?? true;
  const awaitingReview = selected?.editable && Object.hasOwn(selected.values, "canon_status") && selected.values.canon_status !== "confirmed";
  const [text, setText] = useState(() => JSON.stringify(selected?.values ?? startValues, null, 2));
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [pending, setPending] = useState(false);
  const state = selected?.status && transitions[selected.status];
  const [reason, setReason] = useState("");
  const [batch, setBatch] = useState("");
  const [dirty, setDirty] = useState(false);

  async function changeStatus(action: keyof typeof actions) {
    if (!selected || pending) return;
    setNotice("");
    setError("");
    setPending(true);
    try {
      const extra: unknown = batch.trim() ? JSON.parse(batch) : [];
      if (!Array.isArray(extra)) throw new Error("추가 항목은 JSON 배열로 입력해 주세요.");
      const count = await sendCmsRequest("/api/admin/review", {
        continuityId: scope, action, reason, records: [{ table, id: selected.id }, ...extra],
      });
      setReason("");
      setBatch("");
      setNotice(`${count}건을 처리했습니다.`);
      router.refresh();
    } catch (failure) {
      setError(failure instanceof SyntaxError ? "추가 항목의 JSON 문법을 확인해 주세요."
        : failure instanceof Error ? failure.message : "처리하지 못했습니다.");
    } finally {
      setPending(false);
    }
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canEdit || pending || confirmDelete) return;
    setError("");
    setNotice("");
    setPending(true);
    try {
      await sendCmsRequest("/api/admin/content", {
        table, continuityId: scope, action: selected ? "update" : "create", id: selected?.id, values: parseCmsJson(text),
      });
      if (!selected) setText(JSON.stringify(startValues, null, 2));
      setDirty(false);
      setNotice("초안을 저장했습니다.");
      router.refresh();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "초안을 저장할 수 없습니다.");
    } finally {
      setPending(false);
    }
  }

  async function remove() {
    if (!selected?.editable || pending || !confirmDelete) return;
    setError("");
    setNotice("");
    setPending(true);
    try {
      await sendCmsRequest("/api/admin/content", { table, continuityId: scope, action: "delete", id: selected.id });
      router.replace(listHref);
      router.refresh();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "초안을 삭제할 수 없습니다.");
      setPending(false);
    }
  }

  return (
    <section className="min-w-0 rounded-2xl border border-rule bg-surface p-4 sm:p-6" aria-labelledby="draft-editor-title">
      <header className="grid gap-1">
        <h2 id="draft-editor-title" tabIndex={-1} className="scroll-mt-6 text-lg font-bold [overflow-wrap:anywhere]">{selected?.label ?? "새 초안 작성"}</h2>
        {selected && <p className="text-xs text-muted [overflow-wrap:anywhere]">ID <code>{selected.id}</code></p>}
        {awaitingReview && <p className="text-sm font-semibold text-accent">검수 대기</p>}
        {!canEdit && <p className="text-sm text-muted">읽기 전용 항목입니다.</p>}
      </header>

      <form onSubmit={save} className="mt-4 grid min-w-0 gap-3">
        <label htmlFor="draft-json" className="text-sm font-semibold">초안 JSON</label>
        <textarea id="draft-json" rows={14} value={text} onChange={(event) => {
          setText(event.target.value);
          setDirty(true);
        }} readOnly={!canEdit} disabled={pending} spellCheck={false} autoCapitalize="off" autoCorrect="off" className="w-full min-w-0 resize-y rounded-lg border border-rule bg-canvas p-3 font-mono text-sm leading-6 focus-visible:outline-2 focus-visible:outline-accent" />

        {error && <p role="alert" className="text-sm font-medium text-ink">{error}</p>}
        {notice && <p role="status" className="text-sm font-medium text-accent">{notice}</p>}

        {canEdit && (
          <div className="flex flex-wrap items-center gap-2">
            <button type="submit" disabled={pending || confirmDelete} className="min-h-11 rounded-lg bg-accent px-4 font-semibold text-white hover:bg-[#44337b] disabled:opacity-60">초안 저장</button>
            {selected && !confirmDelete && <button type="button" disabled={pending} onClick={() => setConfirmDelete(true)} className="min-h-11 rounded-lg border border-rule px-4 font-semibold text-accent hover:bg-canvas disabled:opacity-60">초안 삭제</button>}
          </div>
        )}
        {confirmDelete && (
          <div className="grid gap-2 border-t border-rule pt-3 text-sm">
            <p className="text-muted">선택한 초안을 삭제할까요?</p>
            <div className="flex flex-wrap gap-2">
              <button type="button" disabled={pending} onClick={remove} className="min-h-11 rounded-lg bg-accent px-4 font-semibold text-white hover:bg-[#44337b] disabled:opacity-60">삭제 확인</button>
              <button type="button" disabled={pending} onClick={() => setConfirmDelete(false)} className="min-h-11 rounded-lg border border-rule px-4 font-semibold text-accent hover:bg-canvas disabled:opacity-60">취소</button>
            </div>
          </div>
        )}
      </form>
      {state && !confirmDelete && (
        <section aria-label="검수 및 공개" className="mt-5 grid min-w-0 gap-3 border-t border-rule pt-4">
          <h3 className="font-bold">검수 상태 · {state.label}</h3>
          {dirty && <p className="text-sm text-muted">검수를 요청하려면 먼저 초안을 저장해 주세요.</p>}
          <label className="grid min-w-0 gap-1 text-sm font-semibold">검수·변경 사유
            <input value={reason} onChange={(event) => setReason(event.target.value)} maxLength={500} required
              className="min-h-11 min-w-0 rounded-lg border border-rule px-3 font-normal" />
          </label>
          <details className="min-w-0 text-sm" open={batch ? true : undefined}>
            <summary className="cursor-pointer py-2 text-accent">함께 처리할 항목 추가</summary>
            <p>선택한 항목을 제외하고 같은 설정 기준에서 최대 99건을 추가할 수 있습니다.</p>
            <textarea aria-label="추가 항목 JSON" value={batch} onChange={(event) => setBatch(event.target.value)}
              placeholder={'[{"table":"sources","id":"출처 UUID"}]'} className="mt-2 w-full rounded-lg border border-rule p-2" />
          </details>
          <div className="flex flex-wrap gap-2">
            {state.choices.map((action) => (
              <button type="button" key={action} onClick={() => changeStatus(action)}
                disabled={pending || !reason.trim() || dirty}
                className="min-h-11 rounded-lg bg-accent px-4 font-semibold text-white disabled:opacity-60">{actions[action]}</button>
            ))}
          </div>
        </section>
      )}
      {selected && revisions.length > 0 && (
        <section className="mt-5 min-w-0 border-t border-rule pt-4 text-sm">
          <h3 className="mb-2 font-bold">최근 수정 이력</h3>
          {revisions.map((revision) => (
            <details key={revision.id} className="min-w-0 border-t border-rule py-2 [overflow-wrap:anywhere]">
              <summary className="cursor-pointer py-1">{historyLabels[revision.action]} · {revision.created_at.slice(0, 19).replace("T", " ")} UTC</summary>
              <p>{revision.reason}</p>
              <p className="text-muted">담당자 {revision.editor_id}</p>
              <pre className="my-2 whitespace-pre-wrap text-xs">{JSON.stringify(revision.after_row ?? revision.before_row, null, 2)}</pre>
              {canEdit && revision.after_row && (
                <button type="button" disabled={pending} className="min-h-11 font-semibold text-accent" onClick={() => {
                  const snapshot = Object.keys(selected.values).map((key) => [key, revision.after_row?.[key]]);
                  setText(JSON.stringify(Object.fromEntries(snapshot), null, 2));
                  setDirty(true);
                  setNotice("편집기에 불러왔습니다. 내용을 확인한 뒤 초안을 저장해 주세요.");
                }}>이 버전을 편집기에 불러오기</button>
              )}
            </details>
          ))}
        </section>
      )}
    </section>
  );
}
