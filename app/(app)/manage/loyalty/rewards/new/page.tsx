import { wordsOf } from "@/lib/activity";
import { requireOwner } from "@/lib/auth";
import { ActionForm } from "../../../_ui/form";
import { saveReward } from "../../actions";
import { RewardFields } from "../fields";

export default async function NewReward() {
  const me = await requireOwner();
  return (
    <ActionForm title="مكافأة جديدة" action={saveReward.bind(null, null)} back="/manage/loyalty/rewards">
      <RewardFields example={wordsOf(me.org).eg.reward} />
    </ActionForm>
  );
}
