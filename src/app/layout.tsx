import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Test Keeper",
  description: "테스트 케이스 관리 도구",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ko">
      <body className="min-h-screen bg-background text-foreground antialiased">
        {children}
      </body>
    </html>
  );
}
