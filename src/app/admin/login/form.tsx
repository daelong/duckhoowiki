"use client";

import { useActionState } from "react";
import { signIn } from "./actions";

const inputClassName = "min-h-11 w-full rounded-lg border border-rule bg-surface px-3";

export function AdminLoginForm() {
  const [error, action, pending] = useActionState(signIn, null);

  return (
    <form action={action} className="mt-6 grid gap-4">
      <label className="grid gap-1.5 text-sm font-semibold">
        이메일
        <input name="email" type="email" autoComplete="username" maxLength={254} required className={inputClassName} />
      </label>
      <label className="grid gap-1.5 text-sm font-semibold">
        비밀번호
        <input name="password" type="password" autoComplete="current-password" maxLength={1024} required className={inputClassName} />
      </label>
      {error && <p role="alert" className="text-sm leading-relaxed text-ink">{error}</p>}
      <button type="submit" disabled={pending} className="min-h-11 rounded-lg bg-accent px-4 font-semibold text-white hover:bg-[#44337b] disabled:opacity-70">
        {pending ? "로그인 중…" : "로그인"}
      </button>
    </form>
  );
}
