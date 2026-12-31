import type { Metadata } from "next";
import { BranchSelect } from "../../manage/_ui/fields";
import { ActionForm } from "../../manage/_ui/form";
import { getBranches } from "../../manage/data";
import { addDebtor } from "../actions";
import { requireDebts } from "../data";
import { EntryFields, PersonFields } from "../fields";

export const metadata: Metadata = { title: "عميل عليه دين" };

export default async function NewDebtor() {
  const me = await requireDebts();
  const branches = me.role === "owner" ? await getBranches() : [];
  const active = branches.filter((b) => b.active);
  return (
    <ActionForm title="عميل عليه دين" action={addDebtor} back="/debts">
      <PersonFields />
      {me.role === "owner" ? <BranchSelect branches={branches} value={active.length === 1 ? active[0].id : undefined} /> : <input type="hidden" name="branch" value={me.branch.id} />}
      <EntryFields owner={me.role === "owner"} due />
    </ActionForm>
  );
}
