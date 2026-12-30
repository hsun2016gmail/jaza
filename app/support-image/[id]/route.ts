import { imageResponse } from "@/lib/image-response";

/** صورة في تذكرة دعم. قاعدة البيانات ترجعها لصاحب التذكرة ومالك منشأته وفريق الدعم فقط. */
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  return imageResponse("support_image", (await params).id);
}
