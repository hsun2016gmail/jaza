import { addMonths, formatMonth, PERIODS } from "@/lib/accounts";
import { BranchSelect, Field, Select } from "../../../manage/_ui/fields";
import { ActionForm } from "../../../manage/_ui/form";
import { getBranches } from "../../../manage/data";
import { addFixed } from "../../actions";
import { today } from "../../data";

export default async function NewFixed() {
  const branches = await getBranches();
  const now = today().slice(0, 7);
  const active = branches.filter((b) => b.active);
  return (
    <ActionForm title="إيجار أو مبلغ ثابت" action={addFixed} back="/accounts/fixed">
      <Field label="الاسم" name="name" defaultValue="إيجار" />
      <BranchSelect branches={branches} value={active.length === 1 ? active[0].id : undefined} />
      <Field label="المبلغ بالريال" name="amount" inputMode="decimal" />
      <Select label="تدفعه" name="months" defaultValue="12" options={Object.entries(PERIODS)} hint="المبلغ اللي فوق عن هذه المدة كاملة." />
      <Select
        label="بداية المدة"
        name="start"
        defaultValue={now}
        options={Array.from({ length: 14 }, (_, i) => addMonths(now, 1 - i)).map((m) => [m, formatMonth(m)])}
      />
    </ActionForm>
  );
}
