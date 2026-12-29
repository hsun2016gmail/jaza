import { ActionForm } from "@/app/(app)/manage/_ui/form";
import { requireHq } from "@/lib/auth";
import { saveMarketer } from "../../actions";
import { MarketerFields } from "../fields";

export default async function NewMarketer() {
  await requireHq("marketing");
  return (
    <ActionForm title="مسوّق جديد" action={saveMarketer.bind(null, null)} back="/hq/marketers">
      <MarketerFields />
    </ActionForm>
  );
}
