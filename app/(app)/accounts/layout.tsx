import type { Metadata } from "next";
import { requireOwner } from "@/lib/auth";

export const metadata: Metadata = { title: "الحسابات" };

export default async function AccountsLayout({ children }: { children: React.ReactNode }) {
  await requireOwner();
  return children;
}
