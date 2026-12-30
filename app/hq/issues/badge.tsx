import { PRIORITIES, ticketStatus, type Ticket } from "@/lib/hq";

/** حالة التذكرة لفريق الدعم، ومعها الأولوية إذا كانت مهمة. */
export function TicketBadge({ ticket: t }: { ticket: Ticket }) {
  const urgent = !t.closed && (t.priority === "critical" || t.priority === "high");
  return (
    <span className="shrink-0 text-end text-sm font-medium">
      {urgent && <span className={`me-2 rounded-lg px-2 py-0.5 ${t.priority === "critical" ? "bg-red-700 text-white" : "bg-[#f6e4d8] text-action"}`}>{PRIORITIES[t.priority!]}</span>}
      <span className={t.closed ? "text-green-800" : t.answered ? "text-muted" : "text-red-700"}>{ticketStatus(t, true)}</span>
    </span>
  );
}
