import { List } from "../_ui/list";
import { getBranches } from "../data";

export default async function BranchesPage() {
  const branches = await getBranches();
  return (
    <List
      title="الفروع"
      href="/manage/branches"
      add="أضف فرع"
      empty="ما فيه فروع بعد."
      rows={branches.map((b) => ({ id: b.id, title: b.name, active: b.active }))}
    />
  );
}
