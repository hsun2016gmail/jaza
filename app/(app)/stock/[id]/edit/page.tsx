import { notFound } from "next/navigation";
import { requireOwner } from "@/lib/auth";
import { ActiveBox } from "../../../manage/_ui/fields";
import { ImageInput } from "../../../manage/_ui/image-input";
import { ActionForm } from "../../../manage/_ui/form";
import { saveItem } from "../../actions";
import { readStock } from "../../data";
import { EditItemFields } from "../../fields";

export default async function EditItem({ params }: PageProps<"/stock/[id]/edit">) {
  const [{ id }, items] = await Promise.all([params, readStock(), requireOwner()]);
  const item = items?.find((i) => i.id === id) ?? notFound();
  return (
    <ActionForm title="تعديل الصنف" action={saveItem.bind(null, item.id)} back={`/stock/${item.id}`}>
      <EditItemFields name={item.name} unit={item.unit} low={item.low_level} />
      <ImageInput photo name="photo" what="الصورة" current={item.photo_id && `/photo/${item.photo_id}`} />
      <ActiveBox active={item.active} hint="الصنف الموقوف ما ينقص مع البيع ولا ننبهك عليه." />
    </ActionForm>
  );
}
