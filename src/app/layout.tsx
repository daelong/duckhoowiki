import type { Metadata } from "next";
import type { ReactNode } from "react";
import "./globals.css";

export const metadata: Metadata = {
  title: "덕후위키",
  description: "만화·웹툰·애니메이션의 세계관, 사건과 인물 관계를 탐색하는 위키입니다.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="ko">
      <body className="bg-canvas font-sans text-ink antialiased">{children}</body>
    </html>
  );
}
