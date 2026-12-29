import type { Metadata } from "next";
import { List } from "@/app/(app)/manage/_ui/list";
import { NotReady } from "@/app/(app)/accounts/_ui/parts";
import { requireHq } from "@/lib/auth";
import { HQ_PERMISSIONS } from "@/lib/hq";
import { getHq } from "../data";

export const metadata: Metadata = { title: "فريق جازة" };

export default async function Team() {
  await requireHq("owner");
  const { ready, members } = await getHq();
  if (!ready) return <NotReady />;
  return (
    <List
      title="فريق جازة"
      href="/hq/team"
      add="أضف موظفاً"
      empty="أضف موظف دعم أو مبيعات بحساب مستقل، وحدد وش يقدر يسوي. ما يدخل على محلك ولا مبيعاتك."
      rows={members.map((m) => ({ id: m.id, title: m.name, note: m.permissions.map((p) => HQ_PERMISSIONS[p].split(":")[0]).join("، "), active: m.active }))}
    />
  );
}
