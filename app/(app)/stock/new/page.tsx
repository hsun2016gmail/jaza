import { wordsOf } from "@/lib/activity";
import { requireOwner } from "@/lib/auth";
import { ActionForm } from "../../manage/_ui/form";
import { ImageInput } from "../../manage/_ui/image-input";
import { saveItem } from "../actions";
import { NewItemFields } from "../fields";

export default async function NewItem() {
  const me = await requireOwner();
  return (
    <ActionForm title="صنف جديد" action={saveItem.bind(null, null)} back="/stock">
      <NewItemFields eg={wordsOf(me.org).eg.stock} />
      <ImageInput photo name="photo" what="الصورة" current={null} />
    </ActionForm>
  );
}
