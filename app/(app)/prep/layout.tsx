import { PlanGate } from "@/app/(app)/plan-gate";

export default function PrepLayout({ children }: { children: React.ReactNode }) {
  return <PlanGate feature="prep">{children}</PlanGate>;
}
