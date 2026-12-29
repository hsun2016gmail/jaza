import type { Metadata } from "next";
import Link from "next/link";
import { Qr } from "@/app/qr";
import { requireOwner } from "@/lib/auth";
import { CARD_ACCENT, CARD_COLOR } from "@/lib/card-colors";
import { origin } from "@/lib/origin";
import { NotReady } from "../../../accounts/_ui/parts";
import { readRewards } from "../rewards/data";
import { Designer } from "./designer";

export const metadata: Metadata = { title: "تصميم البطاقة" };

export default async function CardDesign() {
  const [{ org }, rewards, site] = await Promise.all([requireOwner(), readRewards(), origin()]);
  if (org.card_color === undefined) return <NotReady />;
  const every = org.loyalty_every || 8;
  const active = (rewards ?? []).filter((r) => r.active);
  const sample = {
    org: org.name,
    activity: org.activity,
    logo: org.logo_id,
    name: "اسم العميل",
    stamps: Math.floor(every / 2),
    every: org.loyalty_points_per ? 0 : every,
    value: org.loyalty_value || 1500,
    reward: org.loyalty_reward,
    ...(org.loyalty_points_per && { points: Math.ceil((active.at(-1)?.points ?? 80) / 2), per: org.loyalty_points_per, rewards: active }),
  };
  return (
    <>
      <h1 className="mb-4 text-xl font-bold">تصميم البطاقة</h1>
      {!org.logo_id && (
        <p className="mb-4 rounded-2xl border border-line bg-white p-4">
          ما أضفت شعارك بعد، وهو أهم شي في البطاقة.{" "}
          <Link href="/manage/shop" className="font-medium text-action underline">
            أضف الشعار
          </Link>
        </p>
      )}
      <Designer sample={sample} color={org.card_color || CARD_COLOR} accent={org.card_accent || CARD_ACCENT}>
        <Qr text={site} label="مكان رمز العميل" className="mx-auto size-44 rounded-2xl" />
      </Designer>
    </>
  );
}
