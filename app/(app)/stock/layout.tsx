import type { Metadata } from "next";
import { requireCan } from "@/lib/auth";

export const metadata: Metadata = { title: "المخزون" };

export default async function StockLayout({ children }: { children: React.ReactNode }) {
  await requireCan("stock");
  return children;
}
