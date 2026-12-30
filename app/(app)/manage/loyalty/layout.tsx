import { PlanGate } from "@/app/(app)/plan-gate";

export default function LoyaltyLayout({ children }: { children: React.ReactNode }) {
  return <PlanGate feature="loyalty">{children}</PlanGate>;
}
