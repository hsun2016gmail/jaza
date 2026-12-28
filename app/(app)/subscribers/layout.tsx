import type { Metadata } from "next";
import { requirePlatformAdmin } from "@/lib/auth";
import { Tabs } from "../manage/_ui/tabs";

export const metadata: Metadata = { title: "المشتركون" };

export default async function SubscribersLayout({ children }: { children: React.ReactNode }) {
  await requirePlatformAdmin();
  return (
    <>
      <Tabs admin />
      <div className="mt-5">{children}</div>
    </>
  );
}
