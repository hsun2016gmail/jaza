import type { Metadata, Viewport } from "next";
import { Alexandria } from "next/font/google";
import "./globals.css";

const alexandria = Alexandria({
  subsets: ["arabic", "latin"],
  variable: "--font-alexandria",
});

export const metadata: Metadata = {
  title: { default: "كاشير جازة", template: "%s | كاشير جازة" },
  description: "كاشير لصالونات الحلاقة بأكثر من فرع",
  robots: { index: false },
};

export const viewport: Viewport = { themeColor: "#ff6b00" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ar" dir="rtl" className={alexandria.variable}>
      <body className="min-h-dvh">{children}</body>
    </html>
  );
}
