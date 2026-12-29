import { randomUUID } from "node:crypto";
import { CATEGORIES } from "@/lib/accounts";
import { wordsOf } from "@/lib/activity";
import { requireCan } from "@/lib/auth";
import { BranchSelect, Field, Select } from "../../manage/_ui/fields";
import { ActionForm } from "../../manage/_ui/form";
import { getBranches } from "../../manage/data";
import { addExpense } from "../../accounts/actions";
import { today } from "../../accounts/data";

export default async function NewExpense() {
  const me = await requireCan("expenses");
  const branches = me.role === "owner" ? await getBranches() : [];
  const active = branches.filter((b) => b.active);
  return (
    <ActionForm title="مصروف جديد" action={addExpense} back="/expenses">
      <input type="hidden" name="request" value={randomUUID()} />
      <Field label="المبلغ بالريال" name="amount" inputMode="decimal" />
      <Select label="النوع" name="category" defaultValue="supplies" options={Object.entries(CATEGORIES)} />
      <Field label="ملاحظة" name="note" maxLength={200} hint={`مثل: ${wordsOf(me.org).eg.supplies}.`} />
      {me.role === "owner" ? (
        <>
          <BranchSelect branches={branches} value={active.length === 1 ? active[0].id : undefined} />
          <Field label="التاريخ" name="day" type="date" max={today()} defaultValue={today()} />
          <p className="text-sm leading-6 text-muted">
            كاشير الفرع يشوف هذا المصروف. الراتب والإيجار لهم شاشاتهم، فلا تسجّلهم هنا عشان ما ينحسبون مرتين.
          </p>
        </>
      ) : (
        <>
          <input type="hidden" name="branch" value={me.branch.id} />
          <input type="hidden" name="day" value={today()} />
        </>
      )}
    </ActionForm>
  );
}
