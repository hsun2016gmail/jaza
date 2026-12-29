import type { Metadata } from "next";
import { wordsOf } from "@/lib/activity";
import { requireMe, requirePlatformAdmin } from "@/lib/auth";
import { Tabs } from "../manage/_ui/tabs";

export const metadata: Metadata = { title: "المشتركون" };

export default async function SubscribersLayout({ children }: { children: React.ReactNode }) {
  await requirePlatformAdmin();
  return (
    <>
      <Tabs admin items={wordsOf((await requireMe()).org).items} />
      <div className="mt-5">{children}</div>
    </>
  );
}
