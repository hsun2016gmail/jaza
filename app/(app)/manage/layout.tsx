import { requireOwner } from "@/lib/auth";

export default async function ManageLayout({ children }: { children: React.ReactNode }) {
  await requireOwner();
  return children;
}
