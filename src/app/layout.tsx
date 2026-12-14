import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "덕후위키", template: "%s | 덕후위키" },
  description: "만화·웹툰·애니메이션의 세계관, 사건과 인물 관계를 탐색하는 위키입니다.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="ko">
      <body className="bg-canvas font-sans text-ink antialiased">
        <header className="border-b border-rule bg-surface">
          <div className="catalog-container flex min-h-16 flex-wrap items-center justify-between gap-x-4 py-2">
            <Link href="/" className="inline-flex min-h-11 items-center gap-2.5 rounded-sm font-bold tracking-tight">
              <span aria-hidden="true" className="grid size-7 place-items-center rounded-sm bg-accent">
                <span className="h-3 w-3 rounded-[1px] border-2 border-white" />
              </span>
              덕후위키
            </Link>
            <nav aria-label="주요 메뉴">
              <Link href="/works" className="inline-flex min-h-11 items-center rounded-sm px-2 text-sm font-semibold text-accent hover:underline">
                작품 목록
              </Link>
            </nav>
          </div>
        </header>
        {children}
      </body>
    </html>
  );
}
