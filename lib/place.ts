/** قراءة الموقع من رابط قوقل ماب أو من إحداثيات منسوخة. */
export type Place = { lat: number; lng: number };

const N = String.raw`(-?\d{1,3}(?:\.\d+)?)`;
const SEP = String.raw`\s*(?:,|،)[\s+]*`;
/** الدبوس نفسه */
const PIN = new RegExp(`!3d${N}!4d${N}`, "g");
const QUERY = new RegExp(`[?&](?:q|query|ll|destination|daddr|markers)=(?:loc:)?${N}${SEP}${N}`);
const PATH = new RegExp(`/(?:search|place|dir/)/?${N}${SEP}${N}`);
/** وسط الشاشة، مو الدبوس: آخر خيار، وما نعتمده إذا الرابط فيه رمز المكان */
const VIEW = new RegExp(`@${N},${N}`);
const PAIR = new RegExp(`^\\(?${N}${SEP}${N}\\)?$`);

const valid = (m: RegExpMatchArray | null | undefined): Place | null => {
  if (!m) return null;
  const [lat, lng] = [Number(m[1]), Number(m[2])];
  return Math.abs(lat) <= 90 && Math.abs(lng) <= 180 && (lat || lng) ? { lat, lng } : null;
};

export function parsePlace(text: string): Place | null {
  let t = text.trim();
  try {
    t = decodeURIComponent(t);
  } catch {}
  return valid([...t.matchAll(PIN)].at(-1)) ?? valid(t.match(PAIR)) ?? valid(t.match(QUERY)) ?? valid(t.match(PATH)) ?? (placeId(t) ? null : valid(t.match(VIEW)));
}

/** رمز المكان في قوقل. تطبيق الجوال ينسخ رابطاً فيه الرمز فقط، بدون إحداثيات. */
export function placeId(text: string): string | null {
  return text.replace(/%3A/gi, ":").match(/0x[0-9a-f]{1,16}:0x[0-9a-f]{1,16}/i)?.[0].toLowerCase() ?? null;
}

/** صفحة الخريطة المضمّنة للمكان، وفيها موقعه */
export const embedOf = (id: string) => `https://www.google.com/maps/embed?pb=!1m3!3m2!1m1!1s${id}`;

/** الموقع المكتوب بعد رمز المكان نفسه، فما ناخذ رقماً لمكان ثاني. */
export function pinInEmbed(html: string, id: string): Place | null {
  return valid(html.match(new RegExp(`"${id}","(?:[^"\\\\]|\\\\.)*",\\[${N},${N}\\]`, "i")));
}

const HOSTS = /^(?:maps\.app\.goo\.gl|goo\.gl|consent\.google\.com|(?:www\.|maps\.)?google\.com(?:\.sa)?)$/;

/** رابط قوقل ماب فقط، عشان الخادم ما يفتح أي رابط ثاني. */
export function mapsUrl(text: string, base?: string): URL | null {
  const link = base ? text : text.match(/https?:\/\/\S+/)?.[0]; // المشاركة من الجوال تضيف اسم المكان قبل الرابط
  if (!link) return null;
  try {
    const url = new URL(link, base);
    if (url.protocol === "http:") url.protocol = "https:";
    return HOSTS.test(url.hostname) && !url.port && !url.username ? url : null;
  } catch {
    return null;
  }
}

export const mapLink = ({ lat, lng }: Place) => `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`;
/** العنوان المباشر، لأن ‎output=embed يمر بتحويلة عليها منع العرض داخل المواقع */
export const mapFrame = ({ lat, lng }: Place) => `https://www.google.com/maps/embed?origin=mfe&pb=!1m3!2m1!1s${lat},${lng}!6i17!3m1!1sar`;
