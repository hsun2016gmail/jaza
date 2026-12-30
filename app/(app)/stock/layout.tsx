import type { Metadata } from "next";
import { requireCan } from "@/lib/auth";
import { PlanGate } from "../plan-gate";

export const metadata: Metadata = { title: "المخزون" };

export default async function StockLayout({ children }: { children: React.ReactNode }) {
  await requireCan("stock");
  return <PlanGate feature="stock">{children}</PlanGate>;
}
