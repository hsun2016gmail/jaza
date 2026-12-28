import type { Metadata } from "next";
import { requireOwner } from "@/lib/auth";
import { AccountTabs } from "./_ui/tabs";

export const metadata: Metadata = { title: "الحسابات" };

export default async function AccountsLayout({ children }: { children: React.ReactNode }) {
  await requireOwner();
  return (
    <>
      <AccountTabs />
      {children}
    </>
  );
}
