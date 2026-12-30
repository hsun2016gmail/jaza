import { PlanGate } from "@/app/(app)/plan-gate";

export default function AttendanceLayout({ children }: { children: React.ReactNode }) {
  return <PlanGate feature="attendance">{children}</PlanGate>;
}
