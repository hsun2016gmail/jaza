import { List } from "../_ui/list";
import { getCashiers } from "../data";

export default async function CashiersPage() {
  const cashiers = await getCashiers();
  return (
    <List
      title="الكاشيرات"
      href="/manage/cashiers"
      add="أضف كاشير"
      empty="أضف حساب دخول لكاشير كل فرع."
      rows={cashiers.map((c) => ({ id: c.id, title: c.name, note: c.branch.name, active: c.active }))}
    />
  );
}
