import { List } from "../_ui/list";
import { getBarbers } from "../data";

export default async function BarbersPage() {
  const barbers = await getBarbers();
  return (
    <List
      title="العمال"
      href="/manage/barbers"
      add="أضف عاملاً"
      empty="أضف موظفين كل فرع عشان تنسجل المبيعات بأسمائهم، وأي عامل له راتب."
      rows={barbers.map((b) => ({ id: b.id, title: b.name, note: b.sells === false ? `${b.branch.name}، ما يظهر في البيع` : b.branch.name, active: b.active }))}
    />
  );
}
