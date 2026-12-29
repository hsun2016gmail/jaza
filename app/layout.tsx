import type { Metadata, Viewport } from "next";
import { Alexandria } from "next/font/google";
import "./globals.css";
import { ServiceWorker } from "./service-worker";

const alexandria = Alexandria({
  subsets: ["arabic", "latin"],
  variable: "--font-alexandria",
});

export const metadata: Metadata = {
  // عنوان الموقع من Netlify، لصورة المعاينة عند إرسال الرابط
  metadataBase: process.env.URL ? new URL(process.env.URL) : undefined,
  title: { default: "كاشير جازة", template: "%s | كاشير جازة" },
  description: "كاشير للحلاقة والكوفيهات ومحلات الخدمات بأكثر من فرع",
  robots: { index: false },
  appleWebApp: { capable: true, title: "جازة", statusBarStyle: "default" },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = { themeColor: "#ff6b00", viewportFit: "cover" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ar" dir="rtl" className={alexandria.variable}>
      <body className="min-h-dvh">
        {children}
        <ServiceWorker />
      </body>
    </html>
  );
}
