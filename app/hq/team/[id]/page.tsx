import { notFound } from "next/navigation";
import { ActiveBox } from "@/app/(app)/manage/_ui/fields";
import { ActionForm } from "@/app/(app)/manage/_ui/form";
import { requireHq } from "@/lib/auth";
import { saveMember } from "../../actions";
import { getHq } from "../../data";
import { MemberFields } from "../fields";

export default async function EditMember({ params }: PageProps<"/hq/team/[id]">) {
  const me = await requireHq("owner");
  const [{ id }, { members }] = await Promise.all([params, getHq()]);
  const member = members.find((m) => m.id === id);
  if (!member) notFound();
  return (
    <ActionForm title={member.name} action={saveMember.bind(null, member.id)} back="/hq/team">
      <p className="break-all text-muted">{member.email}</p>
      <MemberFields member={member} known={me.permissions} />
      <ActiveBox active={member.active} hint="إيقافه يمنعه من الدخول لإدارة جازة فوراً." />
    </ActionForm>
  );
}
