import { List } from "../_ui/list";
import { getBarbers } from "../data";

export default async function BarbersPage() {
  const barbers = await getBarbers();
  return (
    <List
      title="الحلاقون"
      href="/manage/barbers"
      add="أضف حلاق"
      empty="أضف حلاقين كل فرع عشان تنسجل المبيعات بأسمائهم."
      rows={barbers.map((b) => ({ id: b.id, title: b.name, note: b.branch.name, active: b.active }))}
    />
  );
}
