import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ActionForm } from "../../../manage/_ui/form";
import { editDebtor } from "../../actions";
import { readDebts, requireDebts } from "../../data";
import { PersonFields } from "../../fields";

export const metadata: Metadata = { title: "بيانات العميل" };

export default async function EditDebtor({ params }: PageProps<"/debts/[id]/edit">) {
  const [{ id }, , all] = await Promise.all([params, requireDebts(), readDebts()]);
  const d = all?.find((x) => x.id === id) ?? notFound();
  return (
    <ActionForm title="بيانات العميل" action={editDebtor.bind(null, id)} back={`/debts/${id}`}>
      <PersonFields name={d.name} phone={d.phone} />
    </ActionForm>
  );
}
