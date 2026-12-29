import { ActionForm } from "@/app/(app)/manage/_ui/form";
import { requireHq } from "@/lib/auth";
import { saveMember } from "../../actions";
import { MemberFields } from "../fields";

export default async function NewMember() {
  const me = await requireHq("owner");
  return (
    <ActionForm title="موظف جديد" action={saveMember.bind(null, null)} back="/hq/team">
      <MemberFields known={me.permissions} />
    </ActionForm>
  );
}
