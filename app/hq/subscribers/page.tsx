import { statusText } from "@/lib/hq";
import { List } from "@/app/(app)/manage/_ui/list";
import { requireHq } from "@/lib/auth";
import { getHq } from "@/app/hq/data";

export default async function SubscribersPage() {
  const [me, { subscribers }] = await Promise.all([requireHq(), getHq()]);
  return (
    <List
      title="المشتركون"
      href="/hq/subscribers"
      add={me.permissions.includes("subscribers") ? "أضف مشتركاً" : undefined}
      empty="ما فيه مشتركون بعد. أضف أول منشأة تجرّب النظام."
      rows={subscribers.map((s) => ({
        id: s.id,
        title: s.name,
        note: `${s.owner_name ?? "بدون مالك"}، الفروع: ${s.branches}${(s.signed_up ?? s.phone) ? "، سجّل بنفسه" : ""}`,
        side: statusText(s),
        active: !s.suspended,
      }))}
    />
  );
}
