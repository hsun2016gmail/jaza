import type { Metadata } from "next";
import { requirePlatformAdmin } from "@/lib/auth";

export const metadata: Metadata = { title: "المشتركون" };

export default async function SubscribersLayout({ children }: { children: React.ReactNode }) {
  await requirePlatformAdmin();
  return children;
}
