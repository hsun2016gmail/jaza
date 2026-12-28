import type { Metadata } from "next";
import { requireMe } from "@/lib/auth";
import { AccountTabs } from "../accounts/_ui/tabs";

export const metadata: Metadata = { title: "المصاريف" };

export default async function ExpensesLayout({ children }: { children: React.ReactNode }) {
  const me = await requireMe();
  return (
    <>
      {me.role === "owner" && <AccountTabs />}
      {children}
    </>
  );
}
