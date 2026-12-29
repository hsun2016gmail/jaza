import type { Metadata } from "next";
import { requireCan } from "@/lib/auth";

export const metadata: Metadata = { title: "المصاريف" };

export default async function ExpensesLayout({ children }: { children: React.ReactNode }) {
  await requireCan("expenses");
  return children;
}
