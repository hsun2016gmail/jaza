import { wordsOf } from "@/lib/activity";
import type { Me } from "@/lib/auth";
import { guideFor } from "@/lib/guide";
import { can } from "@/lib/permissions";

/** شروحات الأشياء اللي يقدر يسويها هذا المستخدم، بكلمات نشاطه. */
export const guideOf = (me: Me) => guideFor(wordsOf(me.org)).filter((a) => a.who === "all" || (a.who === "owner" ? me.role === "owner" : can(me, a.who)));
