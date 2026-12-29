import { notFound } from "next/navigation";
import { wordsOf } from "@/lib/activity";
import { requireOwner } from "@/lib/auth";
import { ActiveBox } from "../../../_ui/fields";
import { ActionForm } from "../../../_ui/form";
import { saveReward } from "../../actions";
import { readRewards } from "../data";
import { RewardFields } from "../fields";

export default async function EditReward({ params }: PageProps<"/manage/loyalty/rewards/[id]">) {
  const [{ id }, me, rewards] = await Promise.all([params, requireOwner(), readRewards()]);
  const reward = rewards?.find((r) => r.id === id) ?? notFound();
  return (
    <ActionForm title="تعديل المكافأة" action={saveReward.bind(null, reward.id)} back="/manage/loyalty/rewards">
      <RewardFields reward={reward} example={wordsOf(me.org).eg.reward} />
      <ActiveBox active={reward.active} hint="الموقوفة ما تظهر للعميل ولا للكاشير." />
    </ActionForm>
  );
}
