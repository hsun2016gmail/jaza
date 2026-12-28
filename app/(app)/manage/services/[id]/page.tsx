import { saveService } from "../../actions";
import { ActiveBox } from "../../_ui/fields";
import { ActionForm } from "../../_ui/form";
import { getBranches, getServices, pick } from "../../data";
import { ServiceFields } from "../fields";

export default async function EditService({ params }: PageProps<"/manage/services/[id]">) {
  const { id } = await params;
  const [services, branches] = await Promise.all([getServices(), getBranches()]);
  const service = pick(services, id);
  return (
    <ActionForm title="تعديل الخدمة" action={saveService.bind(null, service.id)} back="/manage/services">
      <ServiceFields branches={branches} service={service} />
      <ActiveBox active={service.active} hint="الخدمة الموقوفة ما تظهر في شاشة البيع." />
    </ActionForm>
  );
}
