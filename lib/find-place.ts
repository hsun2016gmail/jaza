import "server-only";
import { mapsUrl, parsePlace, pinInPage, type Place } from "./place";

/** يفتح رابط قوقل ماب القصير لين يوصل للموقع. كل تحويلة لازم تبقى داخل قوقل. */
export async function findPlace(text: string): Promise<Place | null> {
  const direct = parsePlace(text);
  if (direct) return direct;
  let url = mapsUrl(text);
  const signal = AbortSignal.timeout(8000);
  try {
    for (let hop = 0; url && hop < 6; hop++) {
      const r = await fetch(url, { redirect: "manual", signal, headers: { "accept-language": "ar", "user-agent": "Mozilla/5.0" } });
      const next = r.headers.get("location");
      if (!next) return r.ok ? pinInPage(await r.text()) : null;
      url = mapsUrl(next, url.href);
      const found = url && parsePlace(url.href);
      if (found) return found;
    }
  } catch {}
  return null;
}
