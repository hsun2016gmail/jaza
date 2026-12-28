import { saveService } from "../../actions";
import { ActionForm } from "../../_ui/form";
import { getBranches } from "../../data";
import { ServiceFields } from "../fields";

export default async function NewService() {
  return (
    <ActionForm title="خدمة جديدة" action={saveService.bind(null, null)} back="/manage/services">
      <ServiceFields branches={await getBranches()} />
    </ActionForm>
  );
}
