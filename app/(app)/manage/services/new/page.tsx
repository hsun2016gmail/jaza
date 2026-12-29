import { wordsOf } from "@/lib/activity";
import { requireOwner } from "@/lib/auth";
import { saveService } from "../../actions";
import { ActionForm } from "../../_ui/form";
import { getBranches, getServices, optionsReady, stockReady } from "../../data";
import { ServiceFields } from "../fields";

export default async function NewService() {
  const [me, branches, services, ready, photos] = await Promise.all([requireOwner(), getBranches(), getServices(), optionsReady(), stockReady()]);
  const words = wordsOf(me.org);
  return (
    <ActionForm title={words.new} action={saveService.bind(null, null)} back="/manage/services">
      <ServiceFields branches={branches} photos={photos} describe={me.org.menu_on !== undefined} label={words.theItem} others={ready ? services : undefined} />
    </ActionForm>
  );
}
