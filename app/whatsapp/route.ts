import { after } from "next/server";
import { createAdminClient } from "@/lib/admin";
import { formatDay } from "@/lib/day";
import { sendAlert } from "@/lib/push";
import { canReadSheets, readSheet, type ImageType } from "@/lib/read-sheet";
import { sheetChecks, sheetLines, sheetTotals, type SheetRead } from "@/lib/sheet";
import { downloadPhoto, isSigned, isVerifyToken, photosIn, reply, type Photo } from "@/lib/whatsapp-api";

/** Meta تتأكد أن الرابط لنا */
export async function GET(request: Request) {
  const q = new URL(request.url).searchParams;
  const ok = q.get("hub.mode") === "subscribe" && isVerifyToken(q.get("hub.verify_token"));
  return new Response(ok ? q.get("hub.challenge") : null, { status: ok ? 200 : 403, headers: { "content-type": "text/plain" } });
}

type Opened = { unknown: true } | { id: string; barber: string; owner: string; allowed: boolean };

/** صورة ورقة المبيعات من الموظف: نستلمها فوراً، ثم نقرأها ونضيفها بعد الرد. */
export async function POST(request: Request) {
  const body = Buffer.from(await request.arrayBuffer());
  if (!isSigned(body, request.headers.get("x-hub-signature-256"))) return new Response(null, { status: 401 });
  const admin = createAdminClient();
  if (!admin) return new Response(null, { status: 500 });
  let photos: Photo[];
  try {
    photos = photosIn(JSON.parse(body.toString()));
  } catch {
    return new Response(null, { status: 400 });
  }
  for (const photo of photos) {
    // قبل الرد: لو ما انحفظ الاستلام يرجع خطأ، وواتساب يعيد الإرسال
    const { data, error } = await admin.rpc("open_sheet_photo", {
      p_message_id: photo.message,
      p_phone: photo.from,
      p_wa_user: photo.user,
      p_yesterday: /[أا]مس/.test(photo.caption),
      p_sent_at: photo.at.toISOString(),
    });
    if (error) {
      console.error("open_sheet_photo failed", error.code, error.message);
      return new Response(null, { status: 500 });
    }
    if (data) after(() => handle(photo, data as Opened));
  }
  return new Response("ok");
}

async function handle(photo: Photo, opened: Opened) {
  if ("unknown" in opened) return reply(photo, "رقمك غير مربوط في جازة. خلّ المالك يضيفه من: مبيعات اليوم، ثم مبيعات الواتساب.");
  const { id, barber, owner, allowed } = opened;
  let file: { data: string; type: ImageType } | null = null;
  let read: SheetRead | null = null;
  let broken = !allowed || !canReadSheets();
  try {
    file = await downloadPhoto(photo.media);
    if (!broken) read = await readSheet(file.data, file.type);
  } catch (e) {
    broken = true;
    console.error("whatsapp sheet failed", (e as Error).message?.slice(0, 200));
  }
  const lines = read ? sheetLines(read) : [];
  const { data, error } = await createAdminClient()!.rpc("finish_sheet_photo", {
    p_id: id,
    p_photo: file?.data ?? null,
    p_mime: file?.type ?? null,
    p_read: read,
    p_lines: lines,
  });
  if (error) console.error("finish_sheet_photo failed", error.code, error.message);
  const done = error ? null : (data as { state: string; day: string; replaced: boolean });
  const wrong = read ? sheetChecks(read, lines).filter(([ok]) => !ok).map(([, line]) => line) : [];

  let [answer, title] = ["", ""];
  if (done?.state === "added") {
    title = `انضافت مبيعات ${barber}`;
    answer = [`${done.replaced ? "تحدّثت" : "انضافت"} مبيعات ${barber}، ${formatDay(done.day)}.`, `${sheetTotals(lines)}.`, ...(wrong.length ? [`المالك بيراجع: ${wrong.join("، ")}.`] : [])].join("\n");
  } else if (done?.state === "duplicate") answer = "هذه الورقة مسجّلة من قبل، وما انضافت مرة ثانية.";
  else if (done?.state === "review") {
    title = `ورقة ${barber} تنتظرك`;
    answer = `وصلت الورقة، وتنتظر مراجعة المالك لأنها تختلف عن المسجّل. ${sheetTotals(lines)}.`;
  } else {
    title = `ورقة ${barber} ما انقرت`;
    answer = broken ? "وصلت الورقة، لكن القراءة متعطلة الآن. المالك بيسجلها بنفسه." : "ما قدرنا نقرأ المبالغ. صوّر الورقة كاملة من فوق بإضاءة زينة وأرسلها مرة ثانية.";
  }
  await Promise.all([
    reply(photo, answer),
    title && sendAlert({ title, body: lines.length ? sheetTotals(lines) + (wrong.length ? "، وفيها فرق" : "") : "افتحها وسجّلها", url: `/sell/sheet/whatsapp/${id}`, tag: id }, { permission: "any", only: owner }),
  ]);
}
