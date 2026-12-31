import { sendDueReminders } from "@/lib/push";

/**
 * تناديه قاعدة البيانات لما يحين وقت تذكير. بدون سر عمداً: ما يقرأ شيئاً من الطلب، وما يرجع شيئاً،
 * وكل تذكير حان وقته ينرسل لصاحبه مرة وحدة مهما تكرر النداء.
 */
export async function POST() {
  await sendDueReminders();
  return new Response(null, { status: 204 });
}
