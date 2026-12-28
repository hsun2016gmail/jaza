import { requireOwner } from "@/lib/auth";
import { Tabs } from "./_ui/tabs";

export default async function ManageLayout({ children }: { children: React.ReactNode }) {
  await requireOwner();
  return (
    <>
      <Tabs />
      <div className="mt-5">{children}</div>
    </>
  );
}
