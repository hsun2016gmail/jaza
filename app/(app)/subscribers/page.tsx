import { List } from "../manage/_ui/list";
import { getSubscribers, type Subscriber } from "./data";

function status(s: Subscriber) {
  if (!s.trial_last_day) return "بدون مدة";
  if (s.today > s.trial_last_day) return "انتهت التجربة";
  return `تجربة حتى ${s.trial_last_day.replaceAll("-", "/")}`;
}

export default async function SubscribersPage() {
  const subscribers = await getSubscribers();
  return (
    <List
      title="المشتركون"
      href="/subscribers"
      add="أضف صالوناً"
      empty="ما فيه مشتركون بعد. أضف أول صالون يجرّب النظام."
      rows={subscribers.map((s) => ({
        id: s.id,
        title: s.name,
        note: `${s.owner_name ?? "بدون مالك"}، الفروع: ${s.branches}${s.phone ? "، سجّل بنفسه" : ""}`,
        side: status(s),
        active: !s.suspended,
      }))}
    />
  );
}
