import { wordsOf } from "@/lib/activity";
import { requireOwner } from "@/lib/auth";
import { saveService } from "../../actions";
import { ActionForm } from "../../_ui/form";
import { getBranches } from "../../data";
import { ServiceFields } from "../fields";

export default async function NewService() {
  const [me, branches] = await Promise.all([requireOwner(), getBranches()]);
  const words = wordsOf(me.org);
  return (
    <ActionForm title={words.new} action={saveService.bind(null, null)} back="/manage/services">
      <ServiceFields branches={branches} label={words.theItem} />
    </ActionForm>
  );
}
