"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireMe, requireOwner } from "@/lib/auth";
import { isDay } from "@/lib/day";
import { notifyMember } from "@/lib/push";
import { saveRpc } from "@/lib/save-rpc";
import type { FormState } from "../manage/_ui/form";

const text = (form: FormData, name: string) => String(form.get(name) ?? "").trim();

export async function addTask(_: FormState, form: FormData): Promise<FormState> {
  const me = await requireOwner();
  const title = text(form, "title");
  if (title.length < 2 || title.length > 120) return { error: "اكتب المهمة، من حرفين إلى 120 حرفاً" };
  const due = text(form, "due");
  if (due && !isDay(due)) return { error: "اختر التاريخ" };
  // الموظف أو الفرع أو الكل، في خانة وحدة
  const [kind, id] = text(form, "who").split(":");
  const assignee = kind === "user" ? id : null;
  const details = text(form, "details").slice(0, 1000);
  const error = await saveRpc(
    "add_task",
    { p_branch_id: kind === "branch" ? id : null, p_assignee: assignee, p_title: title, p_details: details, p_due: due || null, p_request_id: text(form, "request") },
    { invalid_day: "اختر اليوم أو تاريخاً بعده" },
  );
  if (error) return { error };
  if (assignee) notifyMember(assignee, { title: `مهمة جديدة من ${me.name}`, body: title, url: "/tasks", tag: `task-${text(form, "request")}` });
  redirect("/tasks");
}

export async function setTask(id: string, state: "done" | "open" | "cancelled"): Promise<string | null> {
  await requireMe();
  const error = await saveRpc("set_task", { p_id: id, p_state: state });
  if (!error) revalidatePath("/tasks");
  return error;
}
