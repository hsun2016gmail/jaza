import { jobOf } from "@/lib/permissions";
import { List } from "../_ui/list";
import { getCashiers } from "../data";

export default async function CashiersPage() {
  const cashiers = await getCashiers();
  return (
    <List
      title="الفريق"
      href="/manage/cashiers"
      add="أضف مستخدماً"
      empty="أضف حساب دخول لكل كاشير أو باريستا أو مشرف أو محاسب، وحدد صلاحياته."
      rows={cashiers.map((c) => ({ id: c.id, title: c.name, note: `${jobOf(c)}، ${c.branch.name}`, active: c.active }))}
    />
  );
}
