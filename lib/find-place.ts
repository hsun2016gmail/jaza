import "server-only";
import { embedOf, mapsUrl, parsePlace, pinInEmbed, placeId, type Place } from "./place.ts";

/** موقع المكان من رابط قوقل ماب. يفتح الرابط القصير لين يوصل للإحداثيات أو رمز المكان، وكل تحويلة لازم تبقى داخل قوقل. */
export async function findPlace(text: string): Promise<Place | null> {
  const direct = parsePlace(text);
  if (direct) return direct;
  const options = { redirect: "manual", signal: AbortSignal.timeout(8000), headers: { "accept-language": "ar", "user-agent": "Mozilla/5.0" } } as const;
  let url = mapsUrl(text);
  try {
    for (let hop = 0; url && hop < 6; hop++) {
      const found = parsePlace(url.href);
      if (found) return found;
      const id = placeId(url.href);
      if (id) {
        const page = await fetch(embedOf(id), options);
        return page.ok ? pinInEmbed(await page.text(), id) : null;
      }
      const next = (await fetch(url, options)).headers.get("location");
      url = next ? mapsUrl(next, url.href) : null;
    }
  } catch (e) {
    console.error("maps link", (e as Error).message);
  }
  return null;
}
