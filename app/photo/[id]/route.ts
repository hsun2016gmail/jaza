import { imageResponse } from "@/lib/image-response";

export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  return imageResponse("get_photo", (await params).id);
}
