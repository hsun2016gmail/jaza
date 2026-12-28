import { isPlatformAdmin, requireOwner } from "@/lib/auth";
import { Tabs } from "./_ui/tabs";

export default async function ManageLayout({ children }: { children: React.ReactNode }) {
  const [, admin] = await Promise.all([requireOwner(), isPlatformAdmin()]);
  return (
    <>
      <Tabs admin={admin} />
      <div className="mt-5">{children}</div>
    </>
  );
}
