import { wordsOf } from "@/lib/activity";
import { requireOwner } from "@/lib/auth";
import { saveService } from "../../actions";
import { ActiveBox } from "../../_ui/fields";
import { ActionForm } from "../../_ui/form";
import { getBranches, getServices, pick } from "../../data";
import { ServiceFields } from "../fields";

export default async function EditService({ params }: PageProps<"/manage/services/[id]">) {
  const { id } = await params;
  const [me, services, branches] = await Promise.all([requireOwner(), getServices(), getBranches()]);
  const service = pick(services, id);
  const words = wordsOf(me.org);
  return (
    <ActionForm title={words.edit} action={saveService.bind(null, service.id)} back="/manage/services">
      <ServiceFields branches={branches} service={service} photos={service.photo_id !== undefined} describe={service.description !== undefined} label={words.theItem} others={service.category === undefined ? undefined : services} />
      <ActiveBox active={service.active} hint={words.stopped} />
    </ActionForm>
  );
}
